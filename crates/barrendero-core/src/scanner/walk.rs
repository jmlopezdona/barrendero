//! Parallel walk over a [`DirSource`]: one `rayon` task per directory (design D2, D4–D6).

use std::collections::HashSet;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use super::{
    DirSource, EntryKind, Progress, ProgressSink, RawEntry, ScanError, ScanOptions, Scanner,
};
use crate::tree::{Flags, NodeId, Tree, TreeBuilder};

/// Interval between progress reports: at most 10 per second.
const PROGRESS_INTERVAL: Duration = Duration::from_millis(100);

/// On macOS, the data volume of APFS. Its content is reached from `/` through the firmlinks
/// (`/Users`, `/Applications`…), so it is skipped to count it only once (RF-SCN-5).
const DATA_VOLUME: &str = "/System/Volumes/Data";

/// Scans with a parallel walk over a [`DirSource`].
#[derive(Debug, Clone)]
pub struct WalkScanner<S> {
    source: S,
}

impl<S: DirSource> WalkScanner<S> {
    pub fn new(source: S) -> Self {
        Self { source }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// State shared by every task of one scan.
struct Walk<'a> {
    source: &'a dyn DirSource,
    threshold: u64,
    cancel: &'a AtomicBool,
    /// Volumes the walk may enter: the root's and, for `/` on macOS, the data volume.
    volumes: Vec<u64>,
    /// Path that is never entered (the APFS data volume, when scanning `/`).
    skip: Option<PathBuf>,
    builder: Mutex<TreeBuilder>,
    /// Identities of the files with several hard links already counted.
    seen: Mutex<HashSet<u128>>,
    bytes: AtomicU64,
    files: AtomicU64,
    dirs: AtomicU64,
    current: Mutex<PathBuf>,
}

impl<S: DirSource> Scanner for WalkScanner<S> {
    fn scan(
        &self,
        root: &Path,
        options: &ScanOptions,
        sink: &dyn ProgressSink,
        cancel: &AtomicBool,
    ) -> Result<Tree, ScanError> {
        let volume = self
            .source
            .dir_volume(root)
            .map_err(|error| match error.kind() {
                io::ErrorKind::NotFound => ScanError::NotFound(root.to_path_buf()),
                io::ErrorKind::NotADirectory => ScanError::NotADirectory(root.to_path_buf()),
                _ => ScanError::Unreadable(root.to_path_buf()),
            })?;
        let mut volumes = vec![volume];
        let mut skip = None;
        // The data volume can report the same `st_dev` as `/` (it does on macOS 15) or a
        // different one: either way it is entered through the firmlinks and skipped by path.
        if root == Path::new("/")
            && let Ok(data) = self.source.dir_volume(Path::new(DATA_VOLUME))
        {
            if data != volume {
                volumes.push(data);
            }
            skip = Some(PathBuf::from(DATA_VOLUME));
        }

        let walk = Walk {
            source: &self.source,
            threshold: options.large_file_threshold,
            cancel,
            volumes,
            skip,
            builder: Mutex::new(TreeBuilder::new(root)),
            seen: Mutex::new(HashSet::new()),
            bytes: AtomicU64::new(0),
            files: AtomicU64::new(0),
            dirs: AtomicU64::new(0),
            current: Mutex::new(root.to_path_buf()),
        };

        let (stop, stopped) = mpsc::channel::<()>();
        std::thread::scope(|threads| {
            let walk = &walk;
            threads.spawn(move || {
                while let Err(RecvTimeoutError::Timeout) = stopped.recv_timeout(PROGRESS_INTERVAL) {
                    sink.progress(&walk.progress());
                }
            });
            let root_id = lock(&walk.builder).root();
            rayon::scope(|scope| walk.visit(scope, root_id, root));
            let _ = stop.send(());
        });

        let builder = walk
            .builder
            .into_inner()
            .unwrap_or_else(PoisonError::into_inner);
        let tree = builder.finish(!cancel.load(Ordering::Relaxed));
        let root_info = tree.node(tree.root());
        if root_info.flags.contains(Flags::UNREADABLE) {
            return Err(ScanError::Unreadable(root.to_path_buf()));
        }
        sink.progress(&Progress {
            bytes: root_info.total_bytes,
            files: u64::from(root_info.files),
            dirs: u64::from(root_info.dirs),
            current_path: root.to_path_buf(),
            done: true,
        });
        Ok(tree)
    }
}

/// What one directory adds to the tree, gathered before taking the tree lock.
#[derive(Default)]
struct Listing {
    loose_bytes: u64,
    loose_files: u32,
    large: Vec<RawEntry>,
    dirs: Vec<RawEntry>,
}

impl<'w> Walk<'w> {
    fn progress(&self) -> Progress {
        Progress {
            bytes: self.bytes.load(Ordering::Relaxed),
            files: self.files.load(Ordering::Relaxed),
            dirs: self.dirs.load(Ordering::Relaxed),
            current_path: lock(&self.current).clone(),
            done: false,
        }
    }

    fn visit(&'w self, scope: &rayon::Scope<'w>, id: NodeId, path: &Path) {
        if self.cancel.load(Ordering::Relaxed) {
            return;
        }
        if let Ok(mut current) = self.current.try_lock() {
            path.clone_into(&mut current);
        }
        let mut entries = Vec::new();
        if let Err(error) = self.source.read_dir(path, &mut entries) {
            // A folder deleted while scanning is simply not there; anything else is reported
            // as unreadable, with what could be counted (nothing), and the walk goes on.
            if error.kind() != io::ErrorKind::NotFound {
                lock(&self.builder).mark_unreadable(id);
            }
            return;
        }

        let listing = self.sort_entries(path, entries);
        let large_bytes: u64 = listing.large.iter().map(|e| e.disk_bytes).sum();
        let large_files = listing.large.len() as u64;
        let children: Vec<(NodeId, RawEntry)> = {
            let mut builder = lock(&self.builder);
            builder.add_loose(id, listing.loose_bytes, listing.loose_files);
            for entry in &listing.large {
                builder.add_file(id, &entry.name, entry.disk_bytes);
            }
            listing
                .dirs
                .into_iter()
                .map(|entry| (builder.add_dir(id, &entry.name), entry))
                .collect()
        };
        self.bytes
            .fetch_add(listing.loose_bytes + large_bytes, Ordering::Relaxed);
        self.files.fetch_add(
            u64::from(listing.loose_files) + large_files,
            Ordering::Relaxed,
        );
        self.dirs
            .fetch_add(children.len() as u64, Ordering::Relaxed);

        for (child, entry) in children {
            let child_path = path.join(&entry.name);
            scope.spawn(move |scope| self.visit(scope, child, &child_path));
        }
    }

    /// Decides what each entry is: a folder to walk, a large file, a loose file or nothing.
    fn sort_entries(&self, path: &Path, entries: Vec<RawEntry>) -> Listing {
        let mut listing = Listing::default();
        for entry in entries {
            match entry.kind {
                EntryKind::Dir => {
                    let other_volume = entry.volume.is_some_and(|v| !self.volumes.contains(&v));
                    let skipped = self
                        .skip
                        .as_deref()
                        .is_some_and(|skip| path.join(&entry.name) == skip);
                    if !other_volume && !skipped {
                        listing.dirs.push(entry);
                    }
                }
                EntryKind::File | EntryKind::Other => {
                    if let Some(id) = entry.file_id
                        && !lock(&self.seen).insert(id)
                    {
                        // Another hard link to a file already counted (RF-SCN-6).
                        continue;
                    }
                    if entry.kind == EntryKind::File && entry.disk_bytes >= self.threshold {
                        listing.large.push(entry);
                    } else {
                        listing.loose_bytes += entry.disk_bytes;
                        listing.loose_files += 1;
                    }
                }
                EntryKind::Link => {}
            }
        }
        listing
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::ffi::OsString;
    use std::sync::Arc;
    use std::sync::atomic::AtomicUsize;
    use std::time::Instant;

    use proptest::prelude::*;

    use super::super::NoProgress;
    use super::*;

    /// A synthetic file system: directories by path, with their entries or the error reading
    /// them returns.
    #[derive(Default)]
    struct FakeFs {
        dirs: HashMap<PathBuf, Result<Vec<RawEntry>, io::ErrorKind>>,
        volumes: HashMap<PathBuf, u64>,
        delay: Duration,
        reads: AtomicUsize,
        /// Sets the flag after this many reads.
        cancel_after: Option<(usize, Arc<AtomicBool>)>,
    }

    impl FakeFs {
        fn dir(&mut self, path: &str, entries: Vec<RawEntry>) -> &mut Self {
            self.dirs.insert(PathBuf::from(path), Ok(entries));
            self
        }

        fn failing(&mut self, path: &str, kind: io::ErrorKind) -> &mut Self {
            self.dirs.insert(PathBuf::from(path), Err(kind));
            self
        }

        fn volume(&mut self, path: &str, volume: u64) -> &mut Self {
            self.volumes.insert(PathBuf::from(path), volume);
            self
        }
    }

    impl DirSource for FakeFs {
        fn dir_volume(&self, path: &Path) -> io::Result<u64> {
            match self.dirs.get(path) {
                None => Err(io::ErrorKind::NotFound.into()),
                Some(_) => Ok(self.volumes.get(path).copied().unwrap_or(1)),
            }
        }

        fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()> {
            let reads = self.reads.fetch_add(1, Ordering::SeqCst) + 1;
            if let Some((after, flag)) = &self.cancel_after
                && reads >= *after
            {
                flag.store(true, Ordering::SeqCst);
            }
            std::thread::sleep(self.delay);
            match self.dirs.get(path) {
                None => Err(io::ErrorKind::NotFound.into()),
                Some(Err(kind)) => Err((*kind).into()),
                Some(Ok(list)) => {
                    entries.extend(list.iter().cloned());
                    Ok(())
                }
            }
        }
    }

    fn entry(name: &str, kind: EntryKind, disk_bytes: u64) -> RawEntry {
        RawEntry {
            name: OsString::from(name),
            kind,
            disk_bytes,
            volume: None,
            file_id: None,
        }
    }

    fn dir(name: &str) -> RawEntry {
        entry(name, EntryKind::Dir, 0)
    }

    fn file(name: &str, bytes: u64) -> RawEntry {
        entry(name, EntryKind::File, bytes)
    }

    fn link(name: &str) -> RawEntry {
        entry(name, EntryKind::Link, 0)
    }

    fn hard_link(name: &str, bytes: u64, id: u128) -> RawEntry {
        RawEntry {
            file_id: Some(id),
            ..file(name, bytes)
        }
    }

    fn on_volume(mut entry: RawEntry, volume: u64) -> RawEntry {
        entry.volume = Some(volume);
        entry
    }

    fn scan_with(fs: FakeFs, root: &str, options: ScanOptions) -> Result<Tree, ScanError> {
        WalkScanner::new(fs).scan(
            Path::new(root),
            &options,
            &NoProgress,
            &AtomicBool::new(false),
        )
    }

    fn scan_fs(fs: FakeFs, root: &str) -> Tree {
        scan_with(fs, root, ScanOptions::default()).expect("scan")
    }

    /// Finds a node by its path relative to the root (`a/b`).
    fn find(tree: &Tree, relative: &str) -> Option<NodeId> {
        let mut current = tree.root();
        for name in relative.split('/').filter(|n| !n.is_empty()) {
            current = tree.children(current).find(|&c| tree.name(c) == name)?;
        }
        Some(current)
    }

    const KB4: u64 = 4096;

    #[test]
    fn builds_the_tree_with_aggregated_sizes() {
        let mut fs = FakeFs::default();
        fs.dir(
            "/proyecto",
            vec![file("a.txt", KB4), dir("src"), dir("build")],
        )
        .dir(
            "/proyecto/src",
            vec![file("main.rs", KB4), file("lib.rs", KB4)],
        )
        .dir("/proyecto/build", vec![dir("out")])
        .dir("/proyecto/build/out", vec![file("app.bin", 3 * KB4)]);
        let tree = scan_fs(fs, "/proyecto");

        assert_eq!(tree.len(), 4);
        let root = tree.node(tree.root());
        assert_eq!((root.files, root.dirs, root.total_bytes), (4, 3, 6 * KB4));
        let build = tree.node(find(&tree, "build").unwrap());
        assert_eq!(
            (build.files, build.dirs, build.total_bytes),
            (1, 1, 3 * KB4)
        );
        assert!(tree.is_complete());
        assert_eq!(tree.unreadable(), &[] as &[NodeId]);
        assert_consistent(&tree);
    }

    #[test]
    fn empty_folder_is_a_node() {
        let mut fs = FakeFs::default();
        fs.dir("/r", vec![dir("vacia")]).dir("/r/vacia", vec![]);
        let tree = scan_fs(fs, "/r");
        let empty = tree.node(find(&tree, "vacia").unwrap());
        assert_eq!((empty.files, empty.total_bytes), (0, 0));
        assert_eq!(tree.node(tree.root()).dirs, 1);
    }

    #[test]
    fn missing_root_or_file_root_is_an_error() {
        struct FileRoot;
        impl DirSource for FileRoot {
            fn dir_volume(&self, _: &Path) -> io::Result<u64> {
                Err(io::ErrorKind::NotADirectory.into())
            }
            fn read_dir(&self, _: &Path, _: &mut Vec<RawEntry>) -> io::Result<()> {
                unreachable!()
            }
        }

        let mut fs = FakeFs::default();
        fs.dir("/r", vec![]);
        assert_eq!(
            scan_with(fs, "/no", ScanOptions::default()).unwrap_err(),
            ScanError::NotFound(PathBuf::from("/no"))
        );

        let result = WalkScanner::new(FileRoot).scan(
            Path::new("/f.txt"),
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(false),
        );
        assert_eq!(
            result.unwrap_err(),
            ScanError::NotADirectory(PathBuf::from("/f.txt"))
        );
    }

    #[test]
    fn unreadable_root_is_an_error() {
        let mut fs = FakeFs::default();
        fs.failing("/r", io::ErrorKind::PermissionDenied);
        assert_eq!(
            scan_with(fs, "/r", ScanOptions::default()).unwrap_err(),
            ScanError::Unreadable(PathBuf::from("/r"))
        );
    }

    #[test]
    fn large_files_are_nodes_from_the_threshold_on() {
        let mut fs = FakeFs::default();
        fs.dir(
            "/r",
            vec![
                file("video.mov", 4_200_000_000),
                file("notas.txt", 12_288),
                file("exacto.bin", 1_000_000_000),
                file("casi.bin", 999_999_999),
            ],
        );
        let tree = scan_fs(fs, "/r");
        let video = tree.node(find(&tree, "video.mov").unwrap());
        assert!(video.flags.contains(Flags::FILE));
        assert_eq!(video.total_bytes, 4_200_000_000);
        assert!(find(&tree, "exacto.bin").is_some());
        assert!(find(&tree, "casi.bin").is_none());
        assert!(find(&tree, "notas.txt").is_none());
        let root = tree.node(tree.root());
        assert_eq!(root.files, 4);
        assert_eq!(root.own_bytes, 12_288 + 999_999_999);
        assert_eq!(root.own_files, 2);
    }

    #[test]
    fn threshold_is_configurable() {
        let mut fs = FakeFs::default();
        fs.dir("/r", vec![file("medio.bin", 250_000_000)]);
        let options = ScanOptions {
            large_file_threshold: 100_000_000,
        };
        let tree = scan_with(fs, "/r", options).unwrap();
        assert!(find(&tree, "medio.bin").is_some());
    }

    #[test]
    fn unreadable_folders_are_flagged_and_the_scan_goes_on() {
        // macOS: ~/Library/Mail without Full Disk Access.
        let mut fs = FakeFs::default();
        fs.dir("/Users/ana/Library", vec![dir("Mail"), dir("Caches")])
            .failing("/Users/ana/Library/Mail", io::ErrorKind::PermissionDenied)
            .dir("/Users/ana/Library/Caches", vec![file("c", KB4)]);
        let tree = scan_fs(fs, "/Users/ana/Library");
        let mail = find(&tree, "Mail").unwrap();
        assert!(tree.node(mail).flags.contains(Flags::UNREADABLE));
        assert_eq!(tree.node(mail).total_bytes, 0);
        assert_eq!(tree.unreadable(), [mail]);
        assert_eq!(tree.path(mail), Path::new("/Users/ana/Library/Mail"));
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);

        // Windows: C:\System Volume Information without elevation.
        let mut fs = FakeFs::default();
        fs.dir("C:/", vec![dir("System Volume Information"), dir("Users")])
            .failing(
                "C:/System Volume Information",
                io::ErrorKind::PermissionDenied,
            )
            .dir("C:/Users", vec![file("x", KB4)]);
        let tree = scan_fs(fs, "C:/");
        let svi = find(&tree, "System Volume Information").unwrap();
        assert_eq!(tree.unreadable(), [svi]);
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);
    }

    #[test]
    fn folders_that_vanish_are_skipped_silently() {
        let mut fs = FakeFs::default();
        fs.dir("/r", vec![dir("se-fue"), file("f", KB4)]);
        let tree = scan_fs(fs, "/r");
        assert_eq!(tree.unreadable(), &[] as &[NodeId]);
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);
    }

    #[test]
    fn other_volumes_are_not_entered() {
        // macOS: an external disk under /Volumes while scanning /.
        let mut fs = FakeFs::default();
        fs.dir(
            "/",
            vec![on_volume(dir("Volumes"), 1), on_volume(dir("Users"), 1)],
        )
        .dir("/Volumes", vec![on_volume(dir("Samsung T7"), 9)])
        .dir("/Volumes/Samsung T7", vec![file("big", 5_000_000_000)])
        .dir("/Users", vec![file("u", KB4)]);
        let tree = scan_fs(fs, "/");
        assert!(find(&tree, "Volumes/Samsung T7").is_none());
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);
    }

    #[test]
    fn links_junctions_and_mount_points_are_not_followed() {
        // Windows: a junction and a volume mounted in C:\Montajes\Datos are `Link`.
        let mut fs = FakeFs::default();
        fs.dir("C:/", vec![dir("Montajes"), dir("Datos"), link("Enlace")])
            .dir("C:/Montajes", vec![link("Datos")])
            .dir("C:/Datos", vec![file("d", KB4)])
            .dir("C:/Enlace", vec![file("never", 1_000)])
            .dir("C:/Montajes/Datos", vec![file("never", 1_000)]);
        let tree = scan_fs(fs, "C:/");
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);
        assert!(find(&tree, "Enlace").is_none());
        assert!(find(&tree, "Montajes/Datos").is_none());
    }

    #[test]
    fn firmlinks_count_the_data_volume_once() {
        // macOS: / is the system volume (1); /Users and /Applications are firmlinks into the
        // data volume (2), which is also mounted at /System/Volumes/Data.
        let mut fs = FakeFs::default();
        fs.dir(
            "/",
            vec![
                on_volume(dir("System"), 1),
                on_volume(dir("Users"), 2),
                on_volume(dir("Applications"), 2),
                on_volume(dir("dev"), 3),
            ],
        )
        .dir(
            "/System",
            vec![on_volume(dir("Volumes"), 1), file("kernel", KB4)],
        )
        .dir(
            "/System/Volumes",
            vec![on_volume(dir("Data"), 2), on_volume(dir("VM"), 4)],
        )
        .dir(
            "/System/Volumes/Data",
            vec![dir("Users"), dir("Applications")],
        )
        .dir("/System/Volumes/VM", vec![file("swap", 2_000_000_000)])
        .dir("/Users", vec![file("u", 10 * KB4)])
        .dir("/Applications", vec![file("a", 20 * KB4)])
        .dir("/dev", vec![file("disk0", 1)])
        .volume("/", 1)
        .volume("/System/Volumes/Data", 2);
        let tree = scan_fs(fs, "/");
        assert!(find(&tree, "Users").is_some());
        assert!(find(&tree, "Applications").is_some());
        assert!(find(&tree, "System/Volumes/Data").is_none());
        assert!(find(&tree, "System/Volumes/VM").is_none());
        assert!(find(&tree, "dev").is_none());
        assert_eq!(tree.node(tree.root()).total_bytes, 31 * KB4);
    }

    #[test]
    fn firmlinks_count_the_data_volume_once_when_it_shares_the_device() {
        // macOS 15 reports the same st_dev for / and /System/Volumes/Data.
        let mut fs = FakeFs::default();
        fs.dir("/", vec![dir("System"), dir("Users")])
            .dir("/System", vec![dir("Volumes")])
            .dir("/System/Volumes", vec![dir("Data")])
            .dir("/System/Volumes/Data", vec![dir("Users")])
            .dir("/System/Volumes/Data/Users", vec![file("u", KB4)])
            .dir("/Users", vec![file("u", KB4)]);
        let tree = scan_fs(fs, "/");
        assert!(find(&tree, "System/Volumes/Data").is_none());
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);
    }

    #[test]
    fn data_volume_is_scanned_when_it_is_the_root() {
        let mut fs = FakeFs::default();
        fs.dir("/System/Volumes/Data", vec![dir("Users")])
            .dir("/System/Volumes/Data/Users", vec![file("u", KB4)]);
        let tree = scan_fs(fs, "/System/Volumes/Data");
        assert_eq!(tree.node(tree.root()).total_bytes, KB4);
    }

    #[test]
    fn cloud_folders_are_walked() {
        // Windows: OneDrive folders are walked (the OS binding reports them as `Dir`); files
        // only in the cloud take 0 bytes on disk.
        let mut fs = FakeFs::default();
        fs.dir("C:/Users/ana", vec![dir("OneDrive")]).dir(
            "C:/Users/ana/OneDrive",
            vec![file("local.docx", KB4), file("cloud.mp4", 0)],
        );
        let tree = scan_fs(fs, "C:/Users/ana");
        let onedrive = tree.node(find(&tree, "OneDrive").unwrap());
        assert_eq!((onedrive.total_bytes, onedrive.files), (KB4, 2));
    }

    #[test]
    fn hard_links_are_counted_once() {
        // macOS and Windows: a/datos.bin and b/datos.bin are the same file.
        let mut fs = FakeFs::default();
        fs.dir("/r", vec![dir("a"), dir("b")])
            .dir("/r/a", vec![hard_link("datos.bin", 10_000_000, 7)])
            .dir("/r/b", vec![hard_link("datos.bin", 10_000_000, 7)]);
        let tree = scan_fs(fs, "/r");
        let root = tree.node(tree.root());
        assert_eq!((root.total_bytes, root.files), (10_000_000, 1));
        let a = tree.node(find(&tree, "a").unwrap()).total_bytes;
        let b = tree.node(find(&tree, "b").unwrap()).total_bytes;
        assert_eq!(a + b, 10_000_000);
    }

    #[test]
    fn winsxs_hard_links_are_counted_once() {
        let mut fs = FakeFs::default();
        let shared: Vec<RawEntry> = (0..50)
            .map(|i| hard_link(&format!("f{i}.dll"), 1_000_000, 1000 + i))
            .collect();
        fs.dir("C:/", vec![dir("Windows")])
            .dir("C:/Windows", vec![dir("WinSxS"), dir("System32")])
            .dir("C:/Windows/WinSxS", shared.clone())
            .dir("C:/Windows/System32", shared);
        let tree = scan_fs(fs, "C:/");
        let windows = tree.node(find(&tree, "Windows").unwrap());
        assert_eq!((windows.total_bytes, windows.files), (50_000_000, 50));
    }

    #[test]
    fn large_hard_linked_file_is_one_node() {
        let mut fs = FakeFs::default();
        fs.dir(
            "/r",
            vec![
                hard_link("a.iso", 2_000_000_000, 1),
                hard_link("b.iso", 2_000_000_000, 1),
            ],
        );
        let tree = scan_fs(fs, "/r");
        assert_eq!(tree.len(), 2);
        assert_eq!(tree.node(tree.root()).total_bytes, 2_000_000_000);
    }

    /// A wide tree: `fan` folders per level, `depth` levels, 3 files of 4 KB per folder.
    fn wide_fs(fan: usize, depth: usize) -> FakeFs {
        fn fill(fs: &mut FakeFs, path: &str, fan: usize, depth: usize) {
            let mut entries: Vec<RawEntry> = (0..3).map(|i| file(&format!("f{i}"), KB4)).collect();
            if depth > 0 {
                for i in 0..fan {
                    entries.push(dir(&format!("d{i}")));
                    fill(fs, &format!("{path}/d{i}"), fan, depth - 1);
                }
            }
            fs.dir(path, entries);
        }
        let mut fs = FakeFs::default();
        fill(&mut fs, "/r", fan, depth);
        fs
    }

    #[derive(Default)]
    struct Recorder(Mutex<Vec<Progress>>);

    impl ProgressSink for Recorder {
        fn progress(&self, progress: &Progress) {
            lock(&self.0).push(progress.clone());
        }
    }

    #[test]
    fn progress_is_throttled_monotonic_and_ends_with_the_tree_totals() {
        let mut fs = wide_fs(3, 5); // 364 folders
        fs.delay = Duration::from_millis(8);
        let recorder = Recorder::default();
        let start = Instant::now();
        let tree = WalkScanner::new(fs)
            .scan(
                Path::new("/r"),
                &ScanOptions::default(),
                &recorder,
                &AtomicBool::new(false),
            )
            .unwrap();
        let elapsed = start.elapsed();
        let reports = recorder.0.into_inner().unwrap();

        let allowed = usize::try_from(elapsed.as_millis() / 100).unwrap() + 1;
        assert!(reports.len() >= 2, "some intermediate reports");
        assert!(
            reports.len() <= allowed,
            "{} reports in {elapsed:?}",
            reports.len()
        );
        for pair in reports.windows(2) {
            let (a, b) = (&pair[0], &pair[1]);
            assert!(b.bytes >= a.bytes && b.files >= a.files && b.dirs >= a.dirs);
        }
        let last = reports.last().unwrap();
        let root = tree.node(tree.root());
        assert!(last.done);
        assert_eq!(
            (last.bytes, last.files, last.dirs),
            (
                root.total_bytes,
                u64::from(root.files),
                u64::from(root.dirs)
            )
        );
        assert!(reports[..reports.len() - 1].iter().all(|p| !p.done));
    }

    #[test]
    fn cancelling_returns_quickly_with_a_partial_consistent_tree() {
        let mut fs = wide_fs(4, 6); // 5461 folders, ~55 s if read one by one
        fs.delay = Duration::from_millis(10);
        let cancel = Arc::new(AtomicBool::new(false));
        fs.cancel_after = Some((50, Arc::clone(&cancel)));
        let start = Instant::now();
        let tree = WalkScanner::new(fs)
            .scan(
                Path::new("/r"),
                &ScanOptions::default(),
                &NoProgress,
                &cancel,
            )
            .unwrap();
        assert!(
            start.elapsed() < Duration::from_secs(1),
            "{:?}",
            start.elapsed()
        );
        assert!(!tree.is_complete());
        assert!(tree.len() < 5461);
        assert_consistent(&tree);
    }

    /// total = own + Σ children, for bytes, files and folders, at every node.
    fn assert_consistent(tree: &Tree) {
        for index in 0..tree.len() {
            let id = NodeId::from_index(index);
            let info = tree.node(id);
            let (bytes, files, dirs) = tree.children(id).fold((0, 0, 0), |acc, c| {
                let child = tree.node(c);
                let is_dir = u32::from(!child.flags.contains(Flags::FILE));
                (
                    acc.0 + child.total_bytes,
                    acc.1 + child.files,
                    acc.2 + child.dirs + is_dir,
                )
            });
            assert_eq!(info.total_bytes, info.own_bytes + bytes);
            assert_eq!(info.files, info.own_files + files);
            assert_eq!(info.dirs, dirs);
        }
    }

    /// A random file system as (parent folder, kind, bytes, hard link id) items: kind 0 is a
    /// folder, anything else a file; files with an id are hard links to a small pool.
    fn random_fs() -> impl Strategy<Value = Vec<(usize, u8, u64, Option<u8>)>> {
        prop::collection::vec(
            (
                any::<usize>(),
                0..3u8,
                0..3_000_000_000u64,
                prop::option::of(0..8u8),
            ),
            0..200,
        )
    }

    proptest! {
        #[test]
        fn random_trees_are_consistent_and_count_each_file_once(spec in random_fs()) {
            let mut dirs = vec![PathBuf::from("/r")];
            let mut lists: Vec<Vec<RawEntry>> = vec![Vec::new()];
            // Expected totals: plain files always; hard links once per id.
            let mut expected_bytes = 0u64;
            let mut expected_files = 0u32;
            let mut seen_ids = HashSet::new();
            for (n, (parent, kind, bytes, link_id)) in spec.into_iter().enumerate() {
                let parent = parent % dirs.len();
                if kind == 0 {
                    let name = format!("d{n}");
                    dirs.push(dirs[parent].join(&name));
                    lists.push(Vec::new());
                    lists[parent].push(dir(&name));
                } else {
                    let name = format!("f{n}");
                    // The same id is the same file, so it has the same size.
                    let bytes = link_id.map_or(bytes, |id| u64::from(id) * 300_000_000);
                    let entry = match link_id {
                        Some(id) => hard_link(&name, bytes, u128::from(id)),
                        None => file(&name, bytes),
                    };
                    if link_id.is_none_or(|id| seen_ids.insert(id)) {
                        expected_bytes += bytes;
                        expected_files += 1;
                    }
                    lists[parent].push(entry);
                }
            }
            let mut fs = FakeFs::default();
            for (path, list) in dirs.iter().zip(lists) {
                fs.dirs.insert(path.clone(), Ok(list));
            }
            let tree = scan_fs(fs, "/r");
            assert_consistent(&tree);
            let root = tree.node(tree.root());
            prop_assert_eq!(root.total_bytes, expected_bytes);
            prop_assert_eq!(root.files, expected_files);
            prop_assert_eq!(root.dirs as usize, dirs.len() - 1);
        }
    }
}
