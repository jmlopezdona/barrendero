//! Scan sessions (design D4 and D5 of `add-scan-progress`): one scan at a time, its events
//! sent through a channel of its own, and the resulting tree kept in memory for the explorer.
//! No scan logic lives here: the walk is `barrendero_core::scanner`.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use barrendero_core::drives::Drive;
use barrendero_core::scanner::{self, Progress, ScanError, ScanOptions};
use barrendero_core::tree::Tree;
use serde::{Deserialize, Serialize};

/// Why `start_scan` refused to start a scan. A code, not a text: the UI says it in the active
/// language (add-i18n-foundation, D6).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum StartScanError {
    /// Another scan is running.
    AlreadyRunning,
    /// The drive to scan is no longer mounted.
    DriveGone,
    /// The drive did not report its space in time.
    DriveUnresponsive,
    /// The drives could not be listed. `detail` is the OS's technical message, untranslated.
    DrivesUnavailable { detail: String },
}

/// Everything a scan sends through its channel, in order: one `started`, any number of
/// `progress`, and one `finished` or `failed`, then nothing else.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ScanEvent {
    Started(ScanStarted),
    Progress(ScanProgress),
    Finished(ScanFinished),
    Failed(ScanFailed),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanStarted {
    pub scan_id: u32,
    /// The folder scanned: the drive's mount point.
    pub root: String,
    /// Used space the OS reported when the scan started, base of the percentage.
    #[specta(type = specta_typescript::Number)]
    pub used_bytes: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanFolder {
    pub path: String,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
    #[specta(type = specta_typescript::Number)]
    pub files: u64,
    #[specta(type = specta_typescript::Number)]
    pub dirs: u64,
    pub current_path: String,
    #[specta(type = specta_typescript::Number)]
    pub elapsed_ms: u64,
    /// The largest folders so far, largest first.
    pub largest: Vec<ScanFolder>,
    /// Unreadable folders found since the previous message.
    pub new_unreadable: Vec<String>,
    #[specta(type = specta_typescript::Number)]
    pub unreadable: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanFinished {
    /// `false` when the scan was stopped: the tree holds what was counted until then.
    pub complete: bool,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
    #[specta(type = specta_typescript::Number)]
    pub files: u64,
    #[specta(type = specta_typescript::Number)]
    pub dirs: u64,
    #[specta(type = specta_typescript::Number)]
    pub unreadable: u64,
    #[specta(type = specta_typescript::Number)]
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum ScanFailure {
    /// The drive's folder does not exist (any more).
    NotFound,
    /// The drive's folder cannot be read.
    Unreadable,
    /// The drive was unmounted while it was being scanned.
    Unmounted,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanFailed {
    pub reason: ScanFailure,
    /// Technical detail, for diagnosis.
    pub message: String,
}

/// The scan that is running.
#[derive(Debug)]
struct Running {
    id: u32,
    drive_id: String,
    cancel: Arc<AtomicBool>,
    unmounted: Arc<AtomicBool>,
    /// Closed while running: its tree is not kept.
    discard: Arc<AtomicBool>,
}

/// What a scan that may start needs.
#[derive(Debug, Clone)]
pub struct Begun {
    pub id: u32,
    cancel: Arc<AtomicBool>,
    unmounted: Arc<AtomicBool>,
    discard: Arc<AtomicBool>,
}

/// The scan sessions of the app: at most one running, and the tree of the last one.
#[derive(Debug, Default)]
pub struct ScanState {
    next_id: u32,
    running: Option<Running>,
    last: Option<(u32, Tree)>,
}

impl ScanState {
    /// Starts a scan of `drive_id`, releasing the tree of the previous one.
    ///
    /// # Errors
    ///
    /// [`StartScanError::AlreadyRunning`] while another scan is running.
    pub fn begin(&mut self, drive_id: &str) -> Result<Begun, StartScanError> {
        if self.running.is_some() {
            return Err(StartScanError::AlreadyRunning);
        }
        self.last = None;
        self.next_id += 1;
        let begun = Begun {
            id: self.next_id,
            cancel: Arc::new(AtomicBool::new(false)),
            unmounted: Arc::new(AtomicBool::new(false)),
            discard: Arc::new(AtomicBool::new(false)),
        };
        self.running = Some(Running {
            id: begun.id,
            drive_id: drive_id.to_owned(),
            cancel: Arc::clone(&begun.cancel),
            unmounted: Arc::clone(&begun.unmounted),
            discard: Arc::clone(&begun.discard),
        });
        Ok(begun)
    }

    /// Stops the running scan `id`; it ends with its partial tree. Nothing happens for a scan
    /// that is not running.
    pub fn cancel(&self, id: u32) {
        if let Some(running) = self.running.as_ref().filter(|r| r.id == id) {
            running.cancel.store(true, Ordering::SeqCst);
        }
    }

    /// Releases the tree of scan `id`; if it is still running, stops it and its tree is not
    /// kept. An unknown id is ignored.
    pub fn close(&mut self, id: u32) {
        if let Some(running) = self.running.as_ref().filter(|r| r.id == id) {
            running.discard.store(true, Ordering::SeqCst);
            running.cancel.store(true, Ordering::SeqCst);
        }
        if self.last.as_ref().is_some_and(|(last, _)| *last == id) {
            self.last = None;
        }
    }

    /// Stops the running scan if its drive is not in `drives` (D5).
    pub fn check_mounted(&self, drives: &[Drive]) {
        if let Some(running) = &self.running
            && !drive_still_mounted(drives, &running.drive_id)
        {
            running.unmounted.store(true, Ordering::SeqCst);
            running.cancel.store(true, Ordering::SeqCst);
        }
    }

    /// Records the end of scan `id`, keeping `tree` if there is one.
    fn finish(&mut self, id: u32, tree: Option<Tree>) {
        if self.running.as_ref().is_some_and(|r| r.id == id) {
            self.running = None;
        }
        self.last = tree.map(|tree| (id, tree));
    }

    /// Whether a scan is running.
    pub fn is_running(&self) -> bool {
        self.running.is_some()
    }

    /// The tree of scan `id`, once it has finished and until it is closed (for 1.4).
    pub fn tree(&self, id: u32) -> Option<&Tree> {
        self.last
            .as_ref()
            .filter(|(last, _)| *last == id)
            .map(|(_, tree)| tree)
    }
}

/// Whether the drive `id` is still in the list of mounted drives.
pub fn drive_still_mounted(drives: &[Drive], id: &str) -> bool {
    drives.iter().any(|drive| drive.id == id)
}

/// The drive to scan and the used space to measure against.
///
/// # Errors
///
/// [`StartScanError::DriveGone`] if `drive_id` is not listed;
/// [`StartScanError::DriveUnresponsive`] if it has no space.
pub fn target(drives: &[Drive], drive_id: &str) -> Result<(PathBuf, u64), StartScanError> {
    let drive = drives
        .iter()
        .find(|d| d.id == drive_id)
        .ok_or(StartScanError::DriveGone)?;
    let space = drive
        .space
        .as_ref()
        .ok_or(StartScanError::DriveUnresponsive)?;
    Ok((PathBuf::from(&drive.mount_point), space.used_bytes))
}

pub fn lock(state: &Mutex<ScanState>) -> MutexGuard<'_, ScanState> {
    state.lock().unwrap_or_else(PoisonError::into_inner)
}

fn text(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

fn millis(progress: &Progress) -> u64 {
    u64::try_from(progress.elapsed.as_millis()).unwrap_or(u64::MAX)
}

fn progress_event(progress: &Progress) -> ScanProgress {
    ScanProgress {
        bytes: progress.bytes,
        files: progress.files,
        dirs: progress.dirs,
        current_path: text(&progress.current_path),
        elapsed_ms: millis(progress),
        largest: progress
            .largest
            .iter()
            .map(|f| ScanFolder {
                path: text(&f.path),
                bytes: f.bytes,
            })
            .collect(),
        new_unreadable: progress.new_unreadable.iter().map(|p| text(p)).collect(),
        unreadable: progress.unreadable,
    }
}

/// Runs scan `begun` of `root` to the end on this thread, sending its events to `send`, and
/// records the result in `state`. `still_mounted` is asked when the walk ends: a drive pulled
/// out mid-scan makes its folders vanish and the walk end early, maybe before the drive poller
/// notices (D5), so the scan fails as unmounted instead of finishing «complete».
pub fn run(
    state: &Mutex<ScanState>,
    begun: &Begun,
    root: &Path,
    used_bytes: u64,
    still_mounted: &dyn Fn() -> bool,
    send: &(dyn Fn(ScanEvent) + Sync),
) {
    send(ScanEvent::Started(ScanStarted {
        scan_id: begun.id,
        root: text(root),
        used_bytes,
    }));
    let last = Mutex::new(None::<Progress>);
    let sink = |progress: &Progress| {
        send(ScanEvent::Progress(progress_event(progress)));
        if progress.done {
            *last.lock().unwrap_or_else(PoisonError::into_inner) = Some(progress.clone());
        }
    };
    let result = scanner::scan(root, &ScanOptions::default(), &sink, &begun.cancel);

    let unmounted = begun.unmounted.load(Ordering::SeqCst) || !still_mounted();
    let failure = |reason, message: String| ScanEvent::Failed(ScanFailed { reason, message });
    let (event, tree) = match result {
        _ if unmounted => (
            failure(
                ScanFailure::Unmounted,
                format!("{} was unmounted", root.display()),
            ),
            None,
        ),
        Ok(tree) => {
            let done = last
                .into_inner()
                .unwrap_or_else(PoisonError::into_inner)
                .unwrap_or_else(|| Progress {
                    bytes: 0,
                    files: 0,
                    dirs: 0,
                    current_path: root.to_path_buf(),
                    elapsed: std::time::Duration::ZERO,
                    largest: Vec::new(),
                    new_unreadable: Vec::new(),
                    unreadable: 0,
                    done: true,
                });
            let event = ScanEvent::Finished(ScanFinished {
                complete: tree.is_complete(),
                bytes: done.bytes,
                files: done.files,
                dirs: done.dirs,
                unreadable: done.unreadable,
                elapsed_ms: millis(&done),
            });
            let keep = !begun.discard.load(Ordering::SeqCst);
            (event, keep.then_some(tree))
        }
        Err(error @ ScanError::NotFound(_)) => {
            (failure(ScanFailure::NotFound, error.to_string()), None)
        }
        Err(error) => (failure(ScanFailure::Unreadable, error.to_string()), None),
    };
    // Record first, so the tree is there when the UI reacts to the last message.
    lock(state).finish(begun.id, tree);
    send(event);
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::time::{Duration, Instant};

    use barrendero_core::drives::{self, DriveKind, DriveMedia};

    use super::*;

    fn drive(id: &str) -> Drive {
        Drive {
            id: id.to_owned(),
            label: None,
            mount_point: id.to_owned(),
            kind: DriveKind::External,
            media: DriveMedia::Ssd,
            file_system: "exFAT".to_owned(),
            is_boot: false,
            space: Some(drives::model::space(1_000, 400)),
        }
    }

    #[test]
    fn a_second_scan_is_refused_while_one_runs() {
        let mut state = ScanState::default();
        let first = state.begin("/").unwrap();
        assert_eq!(
            state.begin("/Volumes/T7").unwrap_err(),
            StartScanError::AlreadyRunning
        );
        assert!(state.is_running());
        state.finish(first.id, None);
        assert!(state.begin("/Volumes/T7").is_ok());
    }

    #[test]
    fn cancelling_a_finished_scan_does_nothing() {
        let mut state = ScanState::default();
        let begun = state.begin("/").unwrap();
        state.finish(begun.id, None);
        state.cancel(begun.id);
        assert!(!begun.cancel.load(Ordering::SeqCst));
    }

    #[test]
    fn closing_releases_the_tree_and_unknown_ids_are_ignored() {
        let dir = tempfile::tempdir().unwrap();
        let tree = scanner::scan(
            dir.path(),
            &ScanOptions::default(),
            &scanner::NoProgress,
            &AtomicBool::new(false),
        )
        .unwrap();
        let mut state = ScanState::default();
        let begun = state.begin("/").unwrap();
        state.finish(begun.id, Some(tree));
        assert!(state.tree(begun.id).is_some());
        state.close(999);
        assert!(state.tree(begun.id).is_some());
        state.close(begun.id);
        assert!(state.tree(begun.id).is_none());
    }

    #[test]
    fn a_new_scan_releases_the_previous_tree() {
        let dir = tempfile::tempdir().unwrap();
        let tree = scanner::scan(
            dir.path(),
            &ScanOptions::default(),
            &scanner::NoProgress,
            &AtomicBool::new(false),
        )
        .unwrap();
        let mut state = ScanState::default();
        let first = state.begin("/").unwrap();
        state.finish(first.id, Some(tree));
        let second = state.begin("/").unwrap();
        assert!(state.tree(first.id).is_none());
        assert_ne!(first.id, second.id);
    }

    #[test]
    fn the_drive_must_be_listed_and_respond() {
        let mut silent = drive("/Volumes/NAS");
        silent.space = None;
        let drives = [drive("/Volumes/T7"), silent];
        assert_eq!(
            target(&drives, "/Volumes/T7").unwrap(),
            (PathBuf::from("/Volumes/T7"), 600)
        );
        assert_eq!(
            target(&drives, "/Volumes/NAS").unwrap_err(),
            StartScanError::DriveUnresponsive
        );
        assert_eq!(
            target(&drives, "E:\\").unwrap_err(),
            StartScanError::DriveGone
        );
    }

    #[test]
    fn still_mounted_checks_the_id() {
        let drives = [drive("/"), drive("C:\\")];
        assert!(drive_still_mounted(&drives, "C:\\"));
        assert!(!drive_still_mounted(&drives, "/Volumes/T7"));
        assert!(!drive_still_mounted(&[], "/"));
    }

    /// A small temporary folder: 3 folders and 5 files.
    fn sample_dir() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        for sub in ["a", "a/b", "c"] {
            fs::create_dir(dir.path().join(sub)).unwrap();
        }
        for (file, size) in [
            ("x", 10_000),
            ("a/y", 20_000),
            ("a/b/z", 30_000),
            ("c/w", 5_000),
            ("c/v", 1),
        ] {
            fs::write(dir.path().join(file), vec![7u8; size]).unwrap();
        }
        dir
    }

    fn run_with(
        state: &Mutex<ScanState>,
        begun: &Begun,
        root: &Path,
        mounted: &dyn Fn() -> bool,
        send: &(dyn Fn(ScanEvent) + Sync),
    ) {
        run(state, begun, root, 1_000_000, mounted, send);
    }

    fn run_and_record(state: &Mutex<ScanState>, begun: &Begun, root: &Path) -> Vec<ScanEvent> {
        let events = Mutex::new(Vec::new());
        run_with(state, begun, root, &|| true, &|event| {
            events.lock().unwrap().push(event);
        });
        events.into_inner().unwrap()
    }

    #[test]
    fn a_scan_sends_started_progress_and_one_finished_message() {
        let dir = sample_dir();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/").unwrap();
        let events = run_and_record(&state, &begun, dir.path());

        let ScanEvent::Started(started) = &events[0] else {
            panic!("first message is {:?}", events[0]);
        };
        assert_eq!(started.scan_id, begun.id);
        assert_eq!(started.root, text(dir.path()));
        assert_eq!(started.used_bytes, 1_000_000);

        let progress: Vec<&ScanProgress> = events
            .iter()
            .filter_map(|e| match e {
                ScanEvent::Progress(p) => Some(p),
                _ => None,
            })
            .collect();
        assert_ne!(progress.len(), 0);
        for pair in progress.windows(2) {
            assert!(pair[1].bytes >= pair[0].bytes && pair[1].files >= pair[0].files);
        }
        let last_progress = progress.last().unwrap();

        let ScanEvent::Finished(finished) = events.last().unwrap() else {
            panic!("last message is {:?}", events.last());
        };
        assert_eq!(
            events
                .iter()
                .filter(|e| matches!(e, ScanEvent::Finished(_) | ScanEvent::Failed(_)))
                .count(),
            1
        );
        assert!(finished.complete);
        assert_eq!(finished.files, 5);
        assert_eq!(finished.dirs, 3);
        assert_eq!(
            (finished.bytes, finished.files, finished.dirs),
            (last_progress.bytes, last_progress.files, last_progress.dirs)
        );

        let state = lock(&state);
        assert!(!state.is_running());
        let tree = state.tree(begun.id).unwrap();
        assert_eq!(tree.node(tree.root()).total_bytes, finished.bytes);
    }

    #[test]
    fn a_cancelled_scan_ends_quickly_and_keeps_its_partial_tree() {
        let dir = sample_dir();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/").unwrap();
        lock(&state).cancel(begun.id);
        let start = Instant::now();
        let events = run_and_record(&state, &begun, dir.path());
        assert!(start.elapsed() < Duration::from_secs(1));
        let ScanEvent::Finished(finished) = events.last().unwrap() else {
            panic!("last message is {:?}", events.last());
        };
        assert!(!finished.complete);
        let state = lock(&state);
        assert!(!state.tree(begun.id).unwrap().is_complete());
    }

    #[test]
    fn an_unmounted_drive_fails_and_keeps_no_tree() {
        let dir = sample_dir();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/Volumes/T7").unwrap();
        lock(&state).check_mounted(&[drive("/")]);
        let events = run_and_record(&state, &begun, dir.path());
        let ScanEvent::Failed(failed) = events.last().unwrap() else {
            panic!("last message is {:?}", events.last());
        };
        assert_eq!(failed.reason, ScanFailure::Unmounted);
        let state = lock(&state);
        assert!(state.tree(begun.id).is_none());
        assert!(!state.is_running());
    }

    #[test]
    fn a_drive_gone_when_the_walk_ends_fails_as_unmounted() {
        let dir = sample_dir();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/Volumes/T7").unwrap();
        let events = Mutex::new(Vec::new());
        run_with(&state, &begun, dir.path(), &|| false, &|event| {
            events.lock().unwrap().push(event);
        });
        let events = events.into_inner().unwrap();
        let ScanEvent::Failed(failed) = events.last().unwrap() else {
            panic!("last message is {:?}", events.last());
        };
        assert_eq!(failed.reason, ScanFailure::Unmounted);
        assert!(lock(&state).tree(begun.id).is_none());
    }

    #[test]
    fn a_mounted_drive_is_not_stopped() {
        let mut state = ScanState::default();
        let begun = state.begin("/Volumes/T7").unwrap();
        state.check_mounted(&[drive("/"), drive("/Volumes/T7")]);
        assert!(!begun.cancel.load(Ordering::SeqCst));
    }

    #[test]
    fn a_missing_root_fails_without_a_tree() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("gone");
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/").unwrap();
        let events = run_and_record(&state, &begun, &missing);
        assert_eq!(events.len(), 2);
        let ScanEvent::Failed(failed) = &events[1] else {
            panic!("last message is {:?}", events[1]);
        };
        assert_eq!(failed.reason, ScanFailure::NotFound);
        assert!(lock(&state).tree(begun.id).is_none());
    }

    #[test]
    fn a_scan_closed_while_running_keeps_no_tree() {
        let dir = sample_dir();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/").unwrap();
        lock(&state).close(begun.id);
        let events = run_and_record(&state, &begun, dir.path());
        assert!(matches!(events.last(), Some(ScanEvent::Finished(_))));
        assert!(lock(&state).tree(begun.id).is_none());
    }

    #[test]
    fn events_serialize_with_a_kind_tag_in_camel_case() {
        let event = ScanEvent::Started(ScanStarted {
            scan_id: 1,
            root: "/".to_owned(),
            used_bytes: 5,
        });
        assert_eq!(
            serde_json::to_string(&event).unwrap(),
            r#"{"kind":"started","scanId":1,"root":"/","usedBytes":5}"#
        );
    }
}
