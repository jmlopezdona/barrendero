//! Saved scans (add-scan-cache): the thread that writes them (design D4) and the commands that
//! list and open them (D5). The format, the folder and which scan belongs to which drive are
//! `barrendero_core::cache`.

use std::sync::{Arc, Condvar, Mutex, PoisonError};
use std::thread;

use barrendero_core::cache::{CacheError, Encoded, SavedMeta, ScanStore};
use barrendero_core::drives::Drive;
use barrendero_core::kind::Classifier;
use barrendero_core::protected::Protector;
use serde::{Deserialize, Serialize};

use crate::scan::ScanState;

/// The saved scan of a mounted drive (`list_saved_scans`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SavedScan {
    pub drive_id: String,
    /// When the scan ended, in milliseconds since 1970.
    #[specta(type = specta_typescript::Number)]
    pub scanned_at: u64,
    pub complete: bool,
}

/// Why `open_saved_scan` refused. A code, not a text: the UI says it in the active language.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum OpenSavedScanError {
    /// The drive has no saved scan (or one of another version of the format).
    NoSavedScan,
    /// The drive is no longer mounted.
    DriveGone,
    /// A scan is running.
    AlreadyRunning,
    /// The saved scan was damaged; it has been deleted.
    Damaged,
}

#[derive(Debug, Default)]
struct Slot {
    /// The last scan waiting to be written: a newer one replaces it.
    job: Option<Encoded>,
    /// A scan is being written.
    busy: bool,
}

#[derive(Debug)]
struct Inner {
    store: ScanStore,
    slot: Mutex<Slot>,
    changed: Condvar,
}

/// Writes saved scans on a thread of its own, the last one first: compressing and writing never
/// hold the lock of the scans (D4).
#[derive(Debug, Clone)]
pub struct Saver {
    inner: Arc<Inner>,
}

impl Saver {
    /// Starts the writer thread for `store`.
    ///
    /// # Panics
    ///
    /// If the OS cannot start a thread.
    pub fn start(store: ScanStore) -> Self {
        let inner = Arc::new(Inner {
            store,
            slot: Mutex::new(Slot::default()),
            changed: Condvar::new(),
        });
        let worker = Arc::clone(&inner);
        thread::Builder::new()
            .name("saved-scans".to_owned())
            .spawn(move || write_loop(&worker))
            .expect("the writer thread starts");
        Self { inner }
    }

    pub fn store(&self) -> &ScanStore {
        &self.inner.store
    }

    /// Queues `encoded`, replacing a scan still waiting.
    pub fn enqueue(&self, encoded: Encoded) {
        let mut slot = self.lock();
        slot.job = Some(encoded);
        self.inner.changed.notify_all();
    }

    /// Waits until nothing is waiting or being written.
    pub fn flush(&self) {
        let mut slot = self.lock();
        while slot.job.is_some() || slot.busy {
            slot = self
                .inner
                .changed
                .wait(slot)
                .unwrap_or_else(PoisonError::into_inner);
        }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Slot> {
        self.inner
            .slot
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

fn write_loop(inner: &Inner) {
    loop {
        let job = {
            let mut slot = inner.slot.lock().unwrap_or_else(PoisonError::into_inner);
            while slot.job.is_none() {
                slot = inner
                    .changed
                    .wait(slot)
                    .unwrap_or_else(PoisonError::into_inner);
            }
            slot.busy = true;
            slot.job.take()
        };
        if let Some(job) = job
            && let Err(error) = inner.store.save(&job)
        {
            // The previous file is still there; nothing to tell the user (spec `scan-cache`).
            eprintln!("barrendero: could not save the scan: {error}");
        }
        let mut slot = inner.slot.lock().unwrap_or_else(PoisonError::into_inner);
        slot.busy = false;
        inner.changed.notify_all();
    }
}

/// The saved scans of the mounted `drives` (D5). Reads only the headers.
pub fn list(store: &ScanStore, drives: &[Drive]) -> Vec<SavedScan> {
    barrendero_core::cache::for_drives(drives, &store.list())
        .into_iter()
        .map(|(drive, meta)| SavedScan {
            drive_id: drive.id.clone(),
            scanned_at: meta.scanned_at,
            complete: meta.complete,
        })
        .collect()
}

/// Opens the saved scan of `drive_id` as the open scan of `state` (D5): its tree is read and
/// rebuilt without the lock, then installed in place of the open one. A damaged file is deleted.
/// Returns the scan id.
///
/// # Errors
///
/// An [`OpenSavedScanError`] code; the open scan is left as it was.
pub fn open(
    state: &Mutex<ScanState>,
    store: &ScanStore,
    drives: &[Drive],
    drive_id: &str,
    protector: Arc<Protector>,
) -> Result<u32, OpenSavedScanError> {
    let drive = drives
        .iter()
        .find(|d| d.id == drive_id)
        .ok_or(OpenSavedScanError::DriveGone)?;
    if crate::scan::lock(state).is_running() {
        return Err(OpenSavedScanError::AlreadyRunning);
    }
    let root = std::path::PathBuf::from(&drive.mount_point);
    let (meta, tree): (SavedMeta, _) = match store.open(&drive.volume_key, &root) {
        Ok(opened) => opened,
        Err(CacheError::Damaged(reason)) => {
            eprintln!("barrendero: the saved scan of {drive_id} was damaged ({reason})");
            store.remove(&drive.volume_key);
            return Err(OpenSavedScanError::Damaged);
        }
        Err(CacheError::Io(error)) => {
            eprintln!("barrendero: could not read the saved scan: {error}");
            return Err(OpenSavedScanError::NoSavedScan);
        }
        Err(CacheError::NotFound | CacheError::OtherVersion) => {
            return Err(OpenSavedScanError::NoSavedScan);
        }
    };
    let classifier = Classifier::for_scan(&root, drive.is_boot);
    crate::scan::lock(state)
        .install_saved(
            drive,
            tree,
            meta.scanned_at,
            meta.expected_used,
            classifier,
            protector,
        )
        .ok_or(OpenSavedScanError::AlreadyRunning)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};

    use barrendero_core::drives::{DriveKind, DriveMedia};
    use barrendero_core::kind::Os;
    use barrendero_core::tree::{Tree, TreeBuilder};

    use super::*;
    use crate::delete::DeleteState;
    use crate::scan::{self, tree_summary};

    fn drive(mount: &Path, key: &str) -> Drive {
        Drive {
            id: mount.to_string_lossy().into_owned(),
            label: None,
            mount_point: mount.to_string_lossy().into_owned(),
            kind: DriveKind::External,
            media: DriveMedia::Ssd,
            file_system: "apfs".to_owned(),
            is_boot: false,
            space: None,
            volume_key: key.to_owned(),
        }
    }

    fn protector() -> Arc<Protector> {
        Arc::new(Protector::only(Os::current(), &[]))
    }

    fn tree(root: &Path, bytes: u64) -> Tree {
        let mut b = TreeBuilder::new(root);
        let r = b.root();
        let a = b.add_dir(r, std::ffi::OsStr::new("a"));
        b.add_loose(a, bytes, 1);
        b.finish(true)
    }

    struct Fixture {
        _dir: tempfile::TempDir,
        root: PathBuf,
        saver: Saver,
        scans: Mutex<ScanState>,
    }

    fn fixture() -> Fixture {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("T7");
        let saver = Saver::start(ScanStore::new(dir.path().join("scans")));
        Fixture {
            root,
            scans: Mutex::new(ScanState::with_saver(saver.clone())),
            saver,
            _dir: dir,
        }
    }

    /// Ends a scan of drive `key` with `tree` (or none: failed or discarded).
    fn finish(f: &Fixture, key: &str, tree: Option<Tree>) -> u32 {
        let mut scans = scan::lock(&f.scans);
        let mut begun = scans
            .begin(
                &f.root.to_string_lossy(),
                Classifier::new(Os::current(), None, false),
                protector(),
            )
            .unwrap();
        begun.volume_key = key.to_owned();
        scans.finish_for_test(&begun, tree);
        begun.id
    }

    #[test]
    fn a_finished_scan_is_saved_and_a_failed_one_does_not_replace_it() {
        let f = fixture();
        finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        f.saver.flush();
        let meta = f.saver.store().meta("uuid:T7").unwrap();
        assert_eq!(meta.bytes, 10);
        assert!(meta.complete);
        // A failed or discarded scan of the same drive leaves it as it was.
        finish(&f, "uuid:T7", None);
        f.saver.flush();
        assert_eq!(f.saver.store().meta("uuid:T7").unwrap().bytes, 10);
        // A partial one replaces it, marked partial.
        let mut partial = TreeBuilder::new(&f.root);
        let root = partial.root();
        partial.add_loose(root, 3, 1);
        finish(&f, "uuid:T7", Some(partial.finish(false)));
        f.saver.flush();
        let meta = f.saver.store().meta("uuid:T7").unwrap();
        assert_eq!(meta.bytes, 3);
        assert!(!meta.complete);
    }

    #[test]
    fn several_changes_in_a_row_leave_the_last_state() {
        let f = fixture();
        let id = finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        for _ in 0..5 {
            let mut scans = scan::lock(&f.scans);
            let open = scans.open_mut(id).unwrap();
            let a = open.tree.children(open.tree.root()).next();
            if let Some(a) = a {
                open.tree.remove(a);
            }
            scans.save(id);
        }
        f.saver.flush();
        let meta = f.saver.store().meta("uuid:T7").unwrap();
        assert_eq!((meta.bytes, meta.nodes), (0, 1));
    }

    #[test]
    fn a_save_that_fails_keeps_the_app_going() {
        let dir = tempfile::tempdir().unwrap();
        // The folder of the scans is a file: nothing can be written there.
        let blocked = dir.path().join("scans");
        fs::write(&blocked, b"").unwrap();
        let saver = Saver::start(ScanStore::new(&blocked));
        let scans = Mutex::new(ScanState::with_saver(saver.clone()));
        let f = Fixture {
            root: dir.path().join("T7"),
            saver,
            scans,
            _dir: dir,
        };
        let id = finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        f.saver.flush();
        assert!(scan::lock(&f.scans).tree(id).is_some());
        assert_eq!(f.saver.store().list(), Vec::<SavedMeta>::new());
    }

    #[test]
    fn listing_matches_the_mounted_drives_by_volume() {
        let f = fixture();
        finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        f.saver.flush();
        // Mounted elsewhere with the same volume: found; another volume at the same place: not.
        let elsewhere = drive(Path::new("/Volumes/T7 1"), "uuid:T7");
        let other = drive(&f.root, "uuid:OTHER");
        let listed = list(f.saver.store(), &[elsewhere, other]);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].drive_id, "/Volumes/T7 1");
        assert!(listed[0].complete);
        assert!(listed[0].scanned_at > 0);
    }

    #[test]
    fn opening_replaces_the_open_scan_and_keeps_the_date() {
        let f = fixture();
        let first = finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        f.saver.flush();
        let saved_at = f.saver.store().meta("uuid:T7").unwrap().scanned_at;
        let drives = [drive(&f.root, "uuid:T7")];
        let id = open(
            &f.scans,
            f.saver.store(),
            &drives,
            &drives[0].id,
            protector(),
        )
        .unwrap();
        assert_ne!(id, first);
        let scans = scan::lock(&f.scans);
        assert!(scans.tree(first).is_none(), "the previous scan is closed");
        let summary = tree_summary(&scans, id, &DeleteState::default()).unwrap();
        assert_eq!(summary.bytes, 10);
        assert_eq!(summary.scanned_at, saved_at);
        assert_eq!(summary.generation, 0);
    }

    #[test]
    fn opening_is_refused_while_a_scan_runs_or_without_a_saved_scan() {
        let f = fixture();
        finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        f.saver.flush();
        let drives = [drive(&f.root, "uuid:T7"), drive(Path::new("/x"), "uuid:X")];
        assert_eq!(
            open(&f.scans, f.saver.store(), &drives, "/x", protector()),
            Err(OpenSavedScanError::NoSavedScan)
        );
        assert_eq!(
            open(&f.scans, f.saver.store(), &drives, "/gone", protector()),
            Err(OpenSavedScanError::DriveGone)
        );
        let running = scan::lock(&f.scans)
            .begin(
                "/x",
                Classifier::new(Os::current(), None, false),
                protector(),
            )
            .unwrap();
        assert_eq!(
            open(
                &f.scans,
                f.saver.store(),
                &drives,
                &drives[0].id,
                protector()
            ),
            Err(OpenSavedScanError::AlreadyRunning)
        );
        scan::lock(&f.scans).finish_for_test(&running, None);
    }

    #[test]
    fn a_damaged_saved_scan_is_refused_and_deleted() {
        let f = fixture();
        finish(&f, "uuid:T7", Some(tree(&f.root, 10)));
        f.saver.flush();
        let file = f.saver.store().file_for("uuid:T7");
        let bytes = fs::read(&file).unwrap();
        fs::write(&file, &bytes[..bytes.len() - 4]).unwrap();
        let drives = [drive(&f.root, "uuid:T7")];
        assert_eq!(
            open(
                &f.scans,
                f.saver.store(),
                &drives,
                &drives[0].id,
                protector()
            ),
            Err(OpenSavedScanError::Damaged)
        );
        assert!(!file.exists());
        assert_eq!(list(f.saver.store(), &drives), Vec::<SavedScan>::new());
    }
}
