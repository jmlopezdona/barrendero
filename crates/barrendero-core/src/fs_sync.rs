//! Keeping a scan up to date with what changed outside Barrendero, without watching the file
//! system (RF-SYN-1, RF-SYN-2; add-folder-rescan, design D1 and D4):
//!
//! - [`rescan_folder`] scans one folder of the tree again and says what to do with the tree:
//!   graft the new scan ([`crate::tree::Tree::replace_contents`]), remove the folder because it
//!   is gone, or refuse because it is no longer a folder.
//! - [`drift`] compares the space the OS says is in use with the space the scan expects.

use std::io;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use crate::drives::DriveSpace;
use crate::scanner::{self, ProgressSink, ScanError, ScanOptions, Scanner, WalkScanner};
use crate::tree::{Tree, TreeBuilder, UnreadableReason};

/// What scanning a folder again means for the tree.
#[derive(Debug)]
pub enum RescanChange {
    /// Its new contents, to graft with [`Tree::replace_contents`].
    Replace(Box<Tree>),
    /// The folder no longer exists: remove it from the tree, like a `gone` of a deletion.
    Gone,
    /// Something else is at its path now (a file or a link): the tree is not touched, since
    /// removing the folder would hide what takes up that space.
    NotAFolder,
    /// The scan was cancelled: the tree is not touched (a partial scan would make the folder
    /// look smaller than it is).
    Cancelled,
}

/// Scans the folder at `path` again with the scan's `options`, read-only, never following links
/// or crossing into another volume. `cancel` stops it within a second.
pub fn rescan_folder(
    path: &Path,
    options: &ScanOptions,
    sink: &dyn ProgressSink,
    cancel: &AtomicBool,
) -> RescanChange {
    // `lstat` first: a link where the folder was is not followed (on Windows, the scanner's
    // check of the root follows junctions).
    match std::fs::symlink_metadata(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return RescanChange::Gone,
        Ok(metadata) if metadata.file_type().is_symlink() || !metadata.is_dir() => {
            return RescanChange::NotAFolder;
        }
        _ => {}
    }
    rescan_with(
        &WalkScanner::new(scanner::OsDirSource::new()),
        path,
        options,
        sink,
        cancel,
    )
}

/// [`rescan_folder`] with any scanner, for tests with synthetic directories.
pub fn rescan_with(
    scanner: &dyn Scanner,
    path: &Path,
    options: &ScanOptions,
    sink: &dyn ProgressSink,
    cancel: &AtomicBool,
) -> RescanChange {
    match scanner.scan(path, options, sink, cancel) {
        Ok(_) if cancel.load(Ordering::Relaxed) => RescanChange::Cancelled,
        Ok(tree) if !tree.is_complete() => RescanChange::Cancelled,
        Ok(tree) => RescanChange::Replace(Box::new(tree)),
        Err(ScanError::NotFound(_)) => RescanChange::Gone,
        Err(ScanError::NotADirectory(_)) => RescanChange::NotAFolder,
        // It exists but cannot even be looked at: an empty folder that could not be read, as the
        // scan marks any folder it cannot open.
        Err(ScanError::Unreadable(_)) => {
            let mut builder = TreeBuilder::new(path);
            let root = builder.root();
            builder.mark_unreadable_for(root, UnreadableReason::Other);
            RescanChange::Replace(Box::new(builder.finish(true)))
        }
    }
}

/// 1 GB, the smallest change of the space in use that makes a scan stale (D4).
pub const DRIFT_MIN_BYTES: u64 = 1_000_000_000;

/// How far the space in use of the drive is from what the scan expects (RF-SYN-2, D4).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Drift {
    /// There is nothing to compare: the scan does not know what to expect (saved with an older
    /// format) or the drive does not report its space.
    Unknown,
    /// Within the threshold. `delta`: in use now minus expected.
    Current { delta: i64 },
    /// At or beyond the threshold, either way.
    Stale { delta: i64 },
}

/// The threshold for a drive of `total` bytes: the larger of 1 GB and 1 % of it.
pub fn drift_threshold(total: u64) -> u64 {
    DRIFT_MIN_BYTES.max(total / 100)
}

/// Compares the space in use now (`space`) with the space the scan expects (`expected`).
pub fn drift(expected: Option<u64>, space: Option<&DriveSpace>) -> Drift {
    let (Some(expected), Some(space)) = (expected, space) else {
        return Drift::Unknown;
    };
    let delta = i128::from(space.used_bytes) - i128::from(expected);
    let delta = i64::try_from(delta).unwrap_or(if delta < 0 { i64::MIN } else { i64::MAX });
    if delta.unsigned_abs() >= drift_threshold(space.total_bytes) {
        Drift::Stale { delta }
    } else {
        Drift::Current { delta }
    }
}

/// `expected` moved by `change` bytes (negative: freed), never below 0 nor above `u64::MAX`.
pub fn adjust_expected(expected: Option<u64>, change: i128) -> Option<u64> {
    expected.map(|bytes| {
        let moved = i128::from(bytes) + change;
        u64::try_from(moved.max(0)).unwrap_or(u64::MAX)
    })
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::ffi::OsString;
    use std::fs;
    use std::path::PathBuf;

    use super::*;
    use crate::drives::model::space;
    use crate::scanner::{DirSource, EntryKind, NoProgress, RawEntry};

    const GB: u64 = 1_000_000_000;

    fn rescan(path: &Path) -> RescanChange {
        rescan_folder(
            path,
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(false),
        )
    }

    fn write(path: &Path, bytes: usize) {
        fs::write(path, vec![7u8; bytes]).unwrap();
    }

    #[test]
    fn a_folder_that_shrank_or_grew_is_replaced_with_its_new_contents() {
        let temp = tempfile::tempdir().unwrap();
        let web = temp.path().join("web");
        fs::create_dir_all(web.join("node_modules/a")).unwrap();
        write(&web.join("node_modules/a/big.js"), 400_000);
        write(&web.join("index.js"), 10_000);
        let RescanChange::Replace(before) = rescan(&web) else {
            panic!("expected a new tree");
        };

        fs::remove_dir_all(web.join("node_modules/a")).unwrap();
        let RescanChange::Replace(after) = rescan(&web) else {
            panic!("expected a new tree");
        };
        assert!(after.total_bytes(after.root()) < before.total_bytes(before.root()));
        assert_eq!(after.root_path(), web);
        assert!(after.is_complete());

        write(&web.join("dist.bin"), 2_000_000);
        let RescanChange::Replace(grown) = rescan(&web) else {
            panic!("expected a new tree");
        };
        assert!(grown.total_bytes(grown.root()) >= after.total_bytes(after.root()) + 2_000_000);
    }

    #[test]
    fn a_folder_that_is_gone_is_removed() {
        let temp = tempfile::tempdir().unwrap();
        assert!(matches!(
            rescan(&temp.path().join("viejo")),
            RescanChange::Gone
        ));
    }

    #[test]
    fn a_file_where_the_folder_was_is_not_a_folder() {
        let temp = tempfile::tempdir().unwrap();
        let datos = temp.path().join("datos");
        write(&datos, 100);
        assert!(matches!(rescan(&datos), RescanChange::NotAFolder));
    }

    #[cfg(unix)]
    #[test]
    fn a_link_where_the_folder_was_is_not_followed() {
        let temp = tempfile::tempdir().unwrap();
        let target = temp.path().join("target");
        fs::create_dir(&target).unwrap();
        write(&target.join("f"), 100);
        let link = temp.path().join("link");
        std::os::unix::fs::symlink(&target, &link).unwrap();
        assert!(matches!(rescan(&link), RescanChange::NotAFolder));
    }

    #[test]
    fn a_cancelled_rescan_changes_nothing() {
        let temp = tempfile::tempdir().unwrap();
        let change = rescan_folder(
            temp.path(),
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(true),
        );
        assert!(matches!(change, RescanChange::Cancelled));
    }

    /// Directories with the volume each one is on.
    #[derive(Default)]
    struct Fake {
        dirs: HashMap<PathBuf, (u64, Vec<RawEntry>)>,
    }

    impl DirSource for Fake {
        fn dir_volume(&self, path: &Path) -> io::Result<u64> {
            self.dirs
                .get(path)
                .map(|(volume, _)| *volume)
                .ok_or_else(|| io::Error::from(io::ErrorKind::NotFound))
        }

        fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()> {
            let (_, list) = self
                .dirs
                .get(path)
                .ok_or_else(|| io::Error::from(io::ErrorKind::NotFound))?;
            entries.extend(list.iter().cloned());
            Ok(())
        }
    }

    fn entry(name: &str, kind: EntryKind, bytes: u64, volume: u64) -> RawEntry {
        RawEntry {
            name: OsString::from(name),
            kind,
            disk_bytes: bytes,
            volume: Some(volume),
            file_id: None,
        }
    }

    #[test]
    fn a_volume_mounted_inside_is_not_crossed() {
        let mut fake = Fake::default();
        fake.dirs.insert(
            PathBuf::from("/Volumes/Datos/fotos"),
            (
                1,
                vec![
                    entry("a.jpg", EntryKind::File, 4_096, 1),
                    entry("montada", EntryKind::Dir, 0, 2),
                ],
            ),
        );
        fake.dirs.insert(
            PathBuf::from("/Volumes/Datos/fotos/montada"),
            (2, vec![entry("enorme", EntryKind::File, 500 * GB, 2)]),
        );
        let change = rescan_with(
            &WalkScanner::new(fake),
            Path::new("/Volumes/Datos/fotos"),
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(false),
        );
        let RescanChange::Replace(tree) = change else {
            panic!("expected a new tree");
        };
        assert_eq!(tree.total_bytes(tree.root()), 4_096);
    }

    #[test]
    fn the_threshold_is_1_gb_or_1_percent() {
        assert_eq!(drift_threshold(32 * GB), GB);
        assert_eq!(drift_threshold(100 * GB), GB);
        assert_eq!(drift_threshold(500 * GB), 5 * GB);
    }

    #[test]
    fn drift_compares_the_space_in_use_with_what_the_scan_expects() {
        let disk = |total: u64, used: u64| space(total, total - used);
        let big = disk(500 * GB, 312_400_000_000);
        assert_eq!(
            drift(Some(300 * GB), Some(&big)),
            Drift::Stale {
                delta: 12_400_000_000
            }
        );
        // 3 GB on 500 GB: below 5 GB.
        assert_eq!(
            drift(Some(300 * GB), Some(&disk(500 * GB, 303 * GB))),
            Drift::Current {
                delta: 3_000_000_000
            }
        );
        // Exactly at the threshold, and just below it.
        assert!(matches!(
            drift(Some(300 * GB), Some(&disk(500 * GB, 305 * GB))),
            Drift::Stale { .. }
        ));
        assert!(matches!(
            drift(Some(300 * GB), Some(&disk(500 * GB, 305 * GB - 1))),
            Drift::Current { .. }
        ));
        // A 32 GB USB stick with 1.2 GB less in use.
        assert_eq!(
            drift(Some(20 * GB), Some(&disk(32 * GB, 18_800_000_000))),
            Drift::Stale {
                delta: -1_200_000_000
            }
        );
    }

    #[test]
    fn drift_is_unknown_without_something_to_compare() {
        let disk = space(500 * GB, 200 * GB);
        assert_eq!(drift(None, Some(&disk)), Drift::Unknown);
        assert_eq!(drift(Some(300 * GB), None), Drift::Unknown);
    }

    #[test]
    fn the_expected_space_moves_without_going_below_zero() {
        assert_eq!(
            adjust_expected(Some(300 * GB), -10 * i128::from(GB)),
            Some(290 * GB)
        );
        assert_eq!(adjust_expected(Some(GB), 2 * i128::from(GB)), Some(3 * GB));
        assert_eq!(adjust_expected(Some(GB), -2 * i128::from(GB)), Some(0));
        assert_eq!(adjust_expected(None, -1), None);
    }

    /// A folder of `n` subfolders with one loose file each, as a scan of `path` would give.
    fn wide(path: &Path, n: usize) -> Tree {
        let mut b = TreeBuilder::new(path);
        for i in 0..n {
            let dir = b.add_dir(b.root(), std::ffi::OsStr::new(&format!("d{i}")));
            b.add_loose(dir, 4_096, 1);
        }
        b.finish(true)
    }

    /// The arena keeps what a graft replaced (design D1, risk): how much it grows after three
    /// rescans of a folder of 1 M nodes. `cargo test --release -p barrendero-core --lib --
    /// --ignored arena_after_rescans --nocapture`; the numbers go to 02-arquitectura §7.
    #[test]
    #[ignore = "measurement: 1 M nodes, run in --release"]
    fn arena_after_rescans() {
        const N: usize = 1_000_000;
        let mut b = TreeBuilder::new(Path::new("/Users/ana"));
        let library = b.add_dir(b.root(), std::ffi::OsStr::new("Library"));
        let mut tree = b.finish(true);
        assert!(tree.replace_contents(library, &wide(Path::new("/Users/ana/Library"), N)));
        let (nodes, bytes) = (tree.len(), tree.heap_bytes());
        for _ in 0..3 {
            assert!(tree.replace_contents(library, &wide(Path::new("/Users/ana/Library"), N)));
        }
        println!(
            "1 M nodes: {nodes} nodes, {} MB; after 3 rescans: {} nodes, {} MB",
            bytes / 1_000_000,
            tree.len(),
            tree.heap_bytes() / 1_000_000
        );
        // Every graft appends its nodes; the ones it replaced stay as removed.
        assert_eq!(tree.len(), nodes + 3 * N);
    }
}
