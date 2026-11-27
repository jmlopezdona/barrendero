//! Scanning one folder of the open scan again (RF-SYN-1; add-folder-rescan, D2): only that
//! folder, with the scan's options, grafted into the tree without scanning anything else. One
//! change to the tree at a time: it shares `running` with deletions, undos and emptying a Trash.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use barrendero_core::fs_sync::{self, RescanChange};
use barrendero_core::scanner::{Progress, ScanOptions};
use barrendero_core::tree::{Flags, NodeId};
use serde::{Deserialize, Serialize};

use crate::delete::{self, DeleteState};
use crate::scan::{self, ScanState};

/// Why `rescan_folder` did not change the tree. A code, not a text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum RescanError {
    /// The scan was closed, replaced by another one, or has not finished.
    ScanNotOpen,
    /// The node is not in the scan's tree.
    NoSuchNode,
    /// The node is a large file, or something other than a folder is at its path now.
    NotAFolder,
    /// A deletion, an undo, emptying a Trash or another rescan is running.
    Busy,
    /// Cancelled with `cancel_rescan`: nothing changed.
    Cancelled,
    /// It stopped unexpectedly (a bug), with what the system said.
    Failed { detail: String },
}

/// What has been counted so far.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct RescanProgress {
    #[specta(type = specta_typescript::Number)]
    pub files: u64,
    #[specta(type = specta_typescript::Number)]
    pub dirs: u64,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
}

/// What scanning the folder again did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct RescanReport {
    /// Version of the tree after the change.
    #[specta(type = specta_typescript::Number)]
    pub generation: u64,
    /// Size of the folder in the tree before, and now (0 if it is gone).
    #[specta(type = specta_typescript::Number)]
    pub before_bytes: u64,
    #[specta(type = specta_typescript::Number)]
    pub after_bytes: u64,
    /// The folder no longer existed and was taken out of the tree.
    pub gone: bool,
}

/// The rescan that can be cancelled: of which scan, and its flag.
#[derive(Debug, Default)]
pub struct RescanState {
    current: Option<(u32, Arc<AtomicBool>)>,
}

fn lock(state: &Mutex<RescanState>) -> std::sync::MutexGuard<'_, RescanState> {
    state.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Cancels the rescan of scan `scan_id`, if one is running; it ends with
/// [`RescanError::Cancelled`] within a second.
pub fn cancel(state: &Mutex<RescanState>, scan_id: u32) {
    if let Some((id, cancel)) = &lock(state).current
        && *id == scan_id
    {
        cancel.store(true, Ordering::SeqCst);
    }
}

/// Forgets the cancel flag however the rescan ends.
struct Current<'a>(&'a Mutex<RescanState>);

impl Drop for Current<'_> {
    fn drop(&mut self) {
        lock(self.0).current = None;
    }
}

/// Scans folder `node` of scan `scan_id` again (D2): checks it with the scan's lock, scans
/// without it (views keep answering), then grafts the result if the scan is still open, resolves
/// the protected nodes again, moves the space the scan expects in use and saves it.
///
/// # Errors
///
/// [`RescanError`]; the tree is not changed then.
pub fn rescan(
    scans: &Mutex<ScanState>,
    deletions: &Mutex<DeleteState>,
    rescans: &Mutex<RescanState>,
    scan_id: u32,
    node: NodeId,
    progress: &(dyn Fn(RescanProgress) + Sync),
) -> Result<RescanReport, RescanError> {
    let (path, options, generation): (PathBuf, ScanOptions, u64) = {
        let scans = scan::lock(scans);
        let open = scans.open(scan_id).map_err(|_| RescanError::ScanNotOpen)?;
        if !open.tree.contains(node) {
            return Err(RescanError::NoSuchNode);
        }
        if open.tree.node(node).flags.contains(Flags::FILE) {
            return Err(RescanError::NotAFolder);
        }
        (open.tree.path(node), open.options, open.tree.generation())
    };
    let _running = delete::try_begin(deletions).ok_or(RescanError::Busy)?;
    let cancel = Arc::new(AtomicBool::new(false));
    lock(rescans).current = Some((scan_id, Arc::clone(&cancel)));
    let _current = Current(rescans);

    let sink = |p: &Progress| {
        progress(RescanProgress {
            files: p.files,
            dirs: p.dirs,
            bytes: p.bytes,
        });
    };
    let change = fs_sync::rescan_folder(&path, &options, &sink, &cancel);

    let mut scans = scan::lock(scans);
    let open = scans
        .open_mut(scan_id)
        .map_err(|_| RescanError::ScanNotOpen)?;
    // The tree cannot have changed: every other change waits for `running`. Checked anyway, so
    // that a graft never lands on a node that moved.
    if open.tree.generation() != generation || !open.tree.contains(node) {
        return Err(RescanError::Failed {
            detail: "the tree changed during the rescan".to_owned(),
        });
    }
    let before_bytes = open.tree.total_bytes(node);
    let (after_bytes, gone) = match change {
        RescanChange::Cancelled => return Err(RescanError::Cancelled),
        RescanChange::NotAFolder => return Err(RescanError::NotAFolder),
        RescanChange::Gone => {
            // The root is never removed: gone, the drive is unmounted.
            if open.tree.remove(node).is_none() {
                return Err(RescanError::Failed {
                    detail: format!("{} is gone", path.display()),
                });
            }
            (0, true)
        }
        RescanChange::Replace(fresh) => {
            open.tree.replace_contents(node, &fresh);
            (open.tree.total_bytes(node), false)
        }
    };
    open.refresh_protected();
    open.adjust_expected_used(i128::from(after_bytes) - i128::from(before_bytes));
    let generation = open.tree.generation();
    scans.save(scan_id);
    Ok(RescanReport {
        generation,
        before_bytes,
        after_bytes,
        gone,
    })
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use barrendero_core::cache::ScanStore;
    use barrendero_core::delete::{DeleteMode, RestoreError, TrashBin, TrashError};
    use barrendero_core::kind::{Classifier, Os};
    use barrendero_core::protected::Protector;
    use barrendero_core::tree::Tree;

    use super::*;
    use crate::delete::{DeleteError, UndoError};
    use crate::saved::Saver;

    /// What the fake drive says is in use when the scan ends.
    const USED: u64 = 1_000_000_000;

    /// A scanned temporary folder `analizada/{web/{node_modules, index.js}, otra}`, saved in a
    /// temporary store. Everything happens inside the temporary folder.
    struct Fixture {
        _dir: tempfile::TempDir,
        root: PathBuf,
        trash: PathBuf,
        saver: Saver,
        scans: Mutex<ScanState>,
        deletions: Mutex<DeleteState>,
        rescans: Mutex<RescanState>,
        id: u32,
    }

    fn fixture() -> Fixture {
        fixture_protecting(&[])
    }

    /// [`fixture`] with a guard that protects `protected` (relative to `analizada`) with
    /// everything inside.
    fn fixture_protecting(protected: &[&str]) -> Fixture {
        let dir = tempfile::tempdir().unwrap();
        let base = fs::canonicalize(dir.path()).unwrap();
        let root = base.join("analizada");
        fs::create_dir_all(root.join("web/node_modules/a")).unwrap();
        fs::write(root.join("web/node_modules/a/big.js"), vec![1u8; 400_000]).unwrap();
        fs::write(root.join("web/index.js"), vec![1u8; 10_000]).unwrap();
        fs::create_dir_all(root.join("otra")).unwrap();
        fs::write(root.join("otra/x.bin"), vec![1u8; 20_000]).unwrap();
        fs::create_dir_all(base.join("papelera")).unwrap();
        let saver = Saver::start(ScanStore::new(base.join("scans")));
        let scans = Mutex::new(ScanState::with_saver(saver.clone()));
        let mut begun = scan::lock(&scans)
            .begin(
                "/Volumes/T7",
                Classifier::new(Os::current(), None, false),
                Arc::new(Protector::only(
                    Os::current(),
                    &protected
                        .iter()
                        .map(|p| root.join(p))
                        .collect::<Vec<_>>()
                        .iter()
                        .map(PathBuf::as_path)
                        .collect::<Vec<_>>(),
                )),
            )
            .unwrap();
        begun.volume_key = "uuid:T7".to_owned();
        scan::run(&scans, &begun, &root, 0, &|| true, &|| Some(USED), &|_| {});
        Fixture {
            _dir: dir,
            trash: base.join("papelera"),
            root,
            saver,
            scans,
            deletions: Mutex::new(DeleteState::default()),
            rescans: Mutex::new(RescanState::default()),
            id: begun.id,
        }
    }

    fn with_tree<T>(f: &Fixture, read: impl FnOnce(&Tree) -> T) -> T {
        read(&scan::lock(&f.scans).open(f.id).unwrap().tree)
    }

    fn node(f: &Fixture, relative: &str) -> NodeId {
        with_tree(f, |tree| tree.find_path(&f.root.join(relative)).unwrap())
    }

    fn total(f: &Fixture, relative: &str) -> u64 {
        with_tree(f, |tree| {
            tree.total_bytes(tree.find_path(&f.root.join(relative)).unwrap())
        })
    }

    fn rescan_with(
        f: &Fixture,
        node: NodeId,
        progress: &(dyn Fn(RescanProgress) + Sync),
    ) -> Result<RescanReport, RescanError> {
        rescan(&f.scans, &f.deletions, &f.rescans, f.id, node, progress)
    }

    fn rescan_of(f: &Fixture, node: NodeId) -> Result<RescanReport, RescanError> {
        rescan_with(f, node, &|_| {})
    }

    fn expected_used(f: &Fixture) -> Option<u64> {
        scan::lock(&f.scans).open(f.id).unwrap().expected_used
    }

    /// Moves items into a folder of its own and back.
    struct FakeTrash(PathBuf);

    impl TrashBin for FakeTrash {
        fn trash(&self, path: &Path) -> Result<Option<PathBuf>, TrashError> {
            let target = self.0.join(path.file_name().unwrap());
            fs::rename(path, &target).unwrap();
            Ok(Some(target))
        }

        fn restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError> {
            fs::rename(from, to).map_err(|e| RestoreError::Other(e.to_string()))
        }
    }

    #[test]
    fn a_folder_that_shrank_is_grafted_and_its_ancestors_follow() {
        let f = fixture();
        let web = node(&f, "web");
        let (root_before, web_before, otra) = (total(&f, ""), total(&f, "web"), total(&f, "otra"));
        fs::remove_dir_all(f.root.join("web/node_modules/a")).unwrap();

        let report = rescan_of(&f, web).unwrap();
        assert!(!report.gone);
        assert_eq!(report.before_bytes, web_before);
        assert!(report.after_bytes < web_before);
        assert_eq!(report.generation, 1);
        let shrank = web_before - report.after_bytes;
        assert_eq!(total(&f, ""), root_before - shrank);
        assert_eq!(total(&f, "web"), report.after_bytes);
        assert_eq!(total(&f, "otra"), otra);
        assert!(with_tree(&f, |t| t
            .find_path(&f.root.join("web/node_modules/a"))
            .is_none()));
        assert_eq!(expected_used(&f), Some(USED - shrank));
        // Saved again, with the space it expects.
        f.saver.flush();
        let meta = f.saver.store().meta("uuid:T7").unwrap();
        assert_eq!(meta.bytes, root_before - shrank);
        assert_eq!(meta.expected_used, Some(USED - shrank));
    }

    #[test]
    fn a_folder_that_grew_adds_to_its_ancestors() {
        let f = fixture();
        let root_before = total(&f, "");
        fs::write(f.root.join("otra/nuevo.bin"), vec![1u8; 2_000_000]).unwrap();
        let report = rescan_of(&f, node(&f, "otra")).unwrap();
        let grew = report.after_bytes - report.before_bytes;
        assert!(grew >= 2_000_000);
        assert_eq!(total(&f, ""), root_before + grew);
        assert_eq!(expected_used(&f), Some(USED + grew));
    }

    #[test]
    fn a_folder_that_is_gone_is_taken_out() {
        let f = fixture();
        let (web, web_bytes, root_before) = (node(&f, "web"), total(&f, "web"), total(&f, ""));
        fs::remove_dir_all(f.root.join("web")).unwrap();
        let report = rescan_of(&f, web).unwrap();
        assert!(report.gone);
        assert_eq!((report.before_bytes, report.after_bytes), (web_bytes, 0));
        assert!(with_tree(&f, |t| !t.contains(web)));
        assert_eq!(total(&f, ""), root_before - web_bytes);
    }

    #[test]
    fn only_folders_of_the_tree() {
        let f = fixture();
        assert_eq!(
            rescan_of(&f, NodeId::from_index(10_000)),
            Err(RescanError::NoSuchNode)
        );
        // Something else at its path now: refused, the tree as it was.
        fs::remove_dir_all(f.root.join("otra")).unwrap();
        fs::write(f.root.join("otra"), b"ya no es carpeta").unwrap();
        assert_eq!(
            rescan_of(&f, node(&f, "otra")),
            Err(RescanError::NotAFolder)
        );
        assert_eq!(with_tree(&f, Tree::generation), 0);
        // A closed scan.
        let web = node(&f, "web");
        scan::lock(&f.scans).close(f.id);
        assert_eq!(rescan_of(&f, web), Err(RescanError::ScanNotOpen));
    }

    #[test]
    fn a_large_file_is_not_a_folder() {
        let mut b = barrendero_core::tree::TreeBuilder::new(Path::new("/r"));
        let file = b.add_file(b.root(), std::ffi::OsStr::new("video.mov"), 2_000_000_000);
        let tree = b.finish(true);
        let scans = Mutex::new(ScanState::default());
        let begun = scan::lock(&scans)
            .begin(
                "/r",
                Classifier::new(Os::current(), None, false),
                Arc::new(Protector::only(Os::current(), &[])),
            )
            .unwrap();
        scan::lock(&scans).finish_for_test(&begun, Some(tree));
        let result = rescan(
            &scans,
            &Mutex::new(DeleteState::default()),
            &Mutex::new(RescanState::default()),
            begun.id,
            file,
            &|_| {},
        );
        assert_eq!(result, Err(RescanError::NotAFolder));
    }

    #[test]
    fn one_change_to_the_tree_at_a_time() {
        let f = fixture();
        let web = node(&f, "web");
        {
            let _deleting = delete::try_begin(&f.deletions).unwrap();
            assert_eq!(rescan_of(&f, web), Err(RescanError::Busy));
        }
        // A deletion while the rescan counts is refused, and the rescan ends.
        let refused = Mutex::new(None);
        let report = rescan_with(&f, web, &|_| {
            let result = delete::delete(
                &f.scans,
                &f.deletions,
                f.id,
                &[node(&f, "otra")],
                DeleteMode::Permanent,
                &FakeTrash(f.trash.clone()),
                &|_| {},
            );
            *refused.lock().unwrap() = Some(result);
        });
        assert!(report.is_ok());
        assert_eq!(
            refused.into_inner().unwrap().unwrap(),
            Err(DeleteError::AlreadyDeleting)
        );
        assert!(f.root.join("otra/x.bin").exists());
    }

    #[test]
    fn cancelling_changes_nothing() {
        let f = fixture();
        let web = node(&f, "web");
        f.saver.flush();
        let saved = fs::read(f.saver.store().file_for("uuid:T7")).unwrap();
        fs::remove_dir_all(f.root.join("web/node_modules")).unwrap();
        let before = total(&f, "web");
        let result = rescan_with(&f, web, &|_| cancel(&f.rescans, f.id));
        assert_eq!(result, Err(RescanError::Cancelled));
        assert_eq!(total(&f, "web"), before);
        assert_eq!(with_tree(&f, Tree::generation), 0);
        assert_eq!(expected_used(&f), Some(USED));
        f.saver.flush();
        assert_eq!(
            fs::read(f.saver.store().file_for("uuid:T7")).unwrap(),
            saved
        );
        // The flag goes with it: the next rescan runs.
        assert!(rescan_of(&f, web).is_ok());
    }

    #[test]
    fn a_scan_closed_during_the_rescan_is_left_alone() {
        let f = fixture();
        let web = node(&f, "web");
        let result = rescan_with(&f, web, &|_| scan::lock(&f.scans).close(f.id));
        assert_eq!(result, Err(RescanError::ScanNotOpen));
    }

    #[test]
    fn a_rescan_ends_the_pending_undo() {
        let f = fixture();
        let trash = FakeTrash(f.trash.clone());
        let report = delete::delete(
            &f.scans,
            &f.deletions,
            f.id,
            &[node(&f, "otra")],
            DeleteMode::Trash,
            &trash,
            &|_| {},
        )
        .unwrap();
        rescan_of(&f, node(&f, "web")).unwrap();
        assert_eq!(
            delete::undo(
                &f.scans,
                &f.deletions,
                f.id,
                report.undo_id.unwrap(),
                &trash
            ),
            Err(UndoError::NothingToUndo)
        );
        assert!(f.trash.join("otra").exists());
    }

    #[test]
    fn progress_tells_what_was_counted() {
        let f = fixture();
        let seen = Mutex::new(Vec::new());
        rescan_with(&f, node(&f, "web"), &|p| seen.lock().unwrap().push(p)).unwrap();
        let last = *seen.into_inner().unwrap().last().unwrap();
        assert!(
            last.files >= 2 && last.bytes >= 410_000 && last.dirs >= 2,
            "{last:?}"
        );
    }

    #[test]
    fn a_protected_folder_inside_keeps_its_lock_and_is_refused() {
        let f = fixture_protecting(&["web/node_modules"]);
        let web = node(&f, "web");
        // Reading it again is allowed: it deletes nothing.
        rescan_of(&f, web).unwrap();
        let modules = node(&f, "web/node_modules");
        let listed = scan::children(&scan::lock(&f.scans), f.id, web, 10).unwrap();
        let row = listed.items.iter().find(|c| c.id == modules).unwrap();
        assert!(row.protected, "{row:?}");
        let refused = delete::delete(
            &f.scans,
            &f.deletions,
            f.id,
            &[modules],
            DeleteMode::Permanent,
            &FakeTrash(f.trash.clone()),
            &|_| {},
        );
        assert!(
            matches!(refused, Err(DeleteError::Protected { .. })),
            "{refused:?}"
        );
        assert!(f.root.join("web/node_modules/a/big.js").exists());
    }

    fn drive(used: u64, total: u64) -> barrendero_core::drives::Drive {
        barrendero_core::drives::Drive {
            id: "/Volumes/T7".to_owned(),
            label: None,
            mount_point: "/Volumes/T7".to_owned(),
            kind: barrendero_core::drives::DriveKind::External,
            media: barrendero_core::drives::DriveMedia::Ssd,
            file_system: "apfs".to_owned(),
            is_boot: false,
            space: Some(barrendero_core::drives::model::space(total, total - used)),
            volume_key: "uuid:T7".to_owned(),
        }
    }

    #[test]
    fn the_drift_compares_the_drive_with_what_the_scan_expects() {
        use crate::scan::{DriftState, ScanDrift, scan_drift};
        const GB: u64 = 1_000_000_000;
        let f = fixture();
        let drift = |drives: &[barrendero_core::drives::Drive]| {
            scan_drift(&scan::lock(&f.scans), f.id, drives)
        };
        // Expects 1 GB in use on a 32 GB drive: the threshold is 1 GB.
        assert_eq!(
            drift(&[drive(USED + 1_200_000_000, 32 * GB)]),
            Ok(ScanDrift {
                state: DriftState::Stale,
                delta_bytes: 1_200_000_000
            })
        );
        assert_eq!(
            drift(&[drive(USED + 300_000_000, 32 * GB)]),
            Ok(ScanDrift {
                state: DriftState::Current,
                delta_bytes: 300_000_000
            })
        );
        let unknown = ScanDrift {
            state: DriftState::Unknown,
            delta_bytes: 0,
        };
        // The drive is not there, or does not report its space.
        assert_eq!(drift(&[]), Ok(unknown));
        let mut silent = drive(USED, 32 * GB);
        silent.space = None;
        assert_eq!(drift(&[silent]), Ok(unknown));
        // A scan without the expected space (saved with the previous format).
        scan::lock(&f.scans).open_mut(f.id).unwrap().expected_used = None;
        assert_eq!(drift(&[drive(5 * GB, 32 * GB)]), Ok(unknown));
        scan::lock(&f.scans).close(f.id);
        assert_eq!(drift(&[]), Err(crate::scan::TreeError::ScanNotOpen));
        assert_eq!(
            serde_json::to_value(ScanDrift {
                state: DriftState::Stale,
                delta_bytes: -8
            })
            .unwrap(),
            serde_json::json!({ "state": "stale", "deltaBytes": -8 })
        );
    }

    #[test]
    fn codes_cross_as_json() {
        assert_eq!(
            serde_json::to_value(RescanError::Busy).unwrap(),
            serde_json::json!({ "code": "busy" })
        );
        assert_eq!(
            serde_json::to_value(RescanError::NotAFolder).unwrap(),
            serde_json::json!({ "code": "notAFolder" })
        );
        let report = RescanReport {
            generation: 2,
            before_bytes: 3,
            after_bytes: 1,
            gone: false,
        };
        assert_eq!(
            serde_json::to_value(report).unwrap(),
            serde_json::json!({ "generation": 2, "beforeBytes": 3, "afterBytes": 1, "gone": false })
        );
    }
}
