//! Scan sessions (design D4 and D5 of `add-scan-progress`): one scan at a time, its events
//! sent through a channel of its own, and the resulting tree kept in memory for the explorer,
//! which reads it through summaries, views and node details (design D3 of `add-folder-views`)
//! and the lists of the panel, and acts on its paths (design D3 of `add-folder-panel`).
//! No scan or view logic lives here: that is `barrendero_core::{scanner, view, children, kind}`.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

use barrendero_core::cache;

use barrendero_core::children::{self, ChildrenError, ChildrenRequest, FolderChildren};
use barrendero_core::drives::{self, Drive};
use barrendero_core::kind::{Classifier, Kind};
use barrendero_core::protected::{ProtectedNodes, Protector};
use barrendero_core::scanner::{self, Progress, ScanError, ScanOptions};
use barrendero_core::tree::{Flags, NodeId, Tree, UnreadableCounts, UnreadableReason};
use barrendero_core::unreadable::{self, InvalidLimit};
use barrendero_core::view::{self, View, ViewError, ViewRequest};
use serde::{Deserialize, Serialize};

use crate::delete::DeleteState;
use crate::saved::Saver;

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
    /// Content type, for the colour of its bar (RF-SCN-3, RF-EXP-3).
    pub kind: Kind,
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
    /// Unreadable folders found since the previous message, with their reason.
    pub new_unreadable: Vec<UnreadableFolder>,
    #[specta(type = specta_typescript::Number)]
    pub unreadable: u64,
    /// The unreadable folders so far, by reason (add-permissions-onboarding).
    pub unreadable_by_reason: UnreadableCounts,
}

/// An unreadable folder and why (RF-SCN-7).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct UnreadableFolder {
    pub path: String,
    pub reason: UnreadableReason,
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
    /// The same, by reason.
    pub unreadable_by_reason: UnreadableCounts,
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

/// Why the tree of a scan cannot be read. A code, not a text: the UI says it in the active
/// language.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum TreeError {
    /// The scan was closed, replaced by another one, or has not finished.
    ScanNotOpen,
    /// The node is not in the scan's tree.
    NoSuchNode,
    /// The view depth is not 2 to 5.
    InvalidDepth,
    /// The view's narrowest block is not 0.003 to 1 of the focus.
    InvalidFraction,
    /// A view or a list of children was asked for a large file.
    NotAFolder,
    /// A list (of children or of unreadable folders) asked for fewer than 1 or more than 1 000
    /// items (add-folder-panel, add-explorer-scan-notices).
    InvalidLimit,
}

impl From<InvalidLimit> for TreeError {
    fn from(_: InvalidLimit) -> Self {
        Self::InvalidLimit
    }
}

impl From<ViewError> for TreeError {
    fn from(error: ViewError) -> Self {
        match error {
            ViewError::Depth => Self::InvalidDepth,
            ViewError::Fraction => Self::InvalidFraction,
            ViewError::NotAFolder => Self::NotAFolder,
            ViewError::NoSuchNode => Self::NoSuchNode,
        }
    }
}

impl From<ChildrenError> for TreeError {
    fn from(error: ChildrenError) -> Self {
        match error {
            ChildrenError::Limit => Self::InvalidLimit,
            ChildrenError::NotAFolder => Self::NotAFolder,
            ChildrenError::NoSuchNode => Self::NoSuchNode,
        }
    }
}

/// Why «Show in Finder / File Explorer» or «Copy path» failed (add-folder-panel, D3). A code,
/// not a text; only `Failed` carries the system's own message, shown as it comes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum ActionError {
    /// The scan was closed, replaced by another one, or has not finished.
    ScanNotOpen,
    /// The node is not in the scan's tree.
    NoSuchNode,
    /// The path is no longer on the disk: moved or deleted from outside since the scan.
    PathGone,
    /// The system refused: the file manager or the clipboard is not available.
    Failed { detail: String },
}

impl From<TreeError> for ActionError {
    fn from(error: TreeError) -> Self {
        match error {
            TreeError::ScanNotOpen => Self::ScanNotOpen,
            _ => Self::NoSuchNode,
        }
    }
}

/// The narrowest block of a view, as a fraction of its focus. A plain `number` in TypeScript
/// (a bare `f64` argument would be `number | null`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, specta::Type)]
#[serde(transparent)]
pub struct Fraction(#[specta(type = specta_typescript::Number)] pub f64);

/// The scanned tree as a whole (`get_tree_summary`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TreeSummary {
    pub root: NodeId,
    /// The folder scanned: the drive's mount point.
    pub root_path: String,
    /// `false` when the scan was stopped.
    pub complete: bool,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
    #[specta(type = specta_typescript::Number)]
    pub files: u64,
    #[specta(type = specta_typescript::Number)]
    pub dirs: u64,
    #[specta(type = specta_typescript::Number)]
    pub unreadable: u64,
    /// The same, by reason (add-explorer-scan-notices, D2).
    pub unreadable_by_reason: UnreadableCounts,
    /// Version of the tree; views carry the one they were computed from.
    #[specta(type = specta_typescript::Number)]
    pub generation: u64,
    /// Bytes Barrendero has moved to the Trash from this drive while the app is open
    /// (RF-DEL-9, add-folder-deletion).
    #[specta(type = specta_typescript::Number)]
    pub trashed_bytes: u64,
    /// When the scan ended, in milliseconds since 1970, also for a scan opened again from its
    /// saved copy (RF-CCH-2, add-scan-cache).
    #[specta(type = specta_typescript::Number)]
    pub scanned_at: u64,
}

/// One folder or large file (`get_node`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct NodeDetail {
    pub id: NodeId,
    pub name: String,
    /// Full path on disk.
    pub path: String,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
    #[specta(type = specta_typescript::Number)]
    pub files: u64,
    #[specta(type = specta_typescript::Number)]
    pub dirs: u64,
    pub kind: Kind,
    pub is_file: bool,
    pub unreadable: bool,
    /// Barrendero never deletes it (RF-PRT-1).
    pub protected: bool,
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
    drive_id: String,
    /// How the drive is scanned; a partial deletion scans what is left the same way.
    options: ScanOptions,
    /// Rules for the content type of its folders, kept with its tree.
    classifier: Classifier,
    /// Rules for the protected paths, resolved against its tree when it ends.
    protector: Arc<Protector>,
    cancel: Arc<AtomicBool>,
    unmounted: Arc<AtomicBool>,
    discard: Arc<AtomicBool>,
    /// The volume of the drive, for its saved scan (add-scan-cache, D3). `mount:<drive>` until
    /// the caller sets the drive's own.
    pub(crate) volume_key: String,
}

/// A finished scan whose tree can be read.
#[derive(Debug)]
pub(crate) struct Open {
    id: u32,
    pub(crate) drive_id: String,
    pub(crate) tree: Tree,
    pub(crate) classifier: Classifier,
    pub(crate) protected: ProtectedNodes,
    /// The rules of the guard, checked again by every deletion (add-folder-deletion).
    pub(crate) protector: Arc<Protector>,
    pub(crate) options: ScanOptions,
    /// How to undo the last deletion to the Trash of this scan (add-undo-delete, D4).
    pub(crate) undo: Option<crate::delete::PendingUndo>,
    /// The volume it is saved for, when it ended (ms since 1970) and the version of the tree
    /// last saved (add-scan-cache, D4).
    pub(crate) volume_key: String,
    pub(crate) scanned_at: u64,
    saved_generation: Option<u64>,
    /// The space the OS should report in use on the drive if nothing changed outside
    /// Barrendero: what it reported when the scan ended, moved by what the app changed since
    /// (RF-SYN-2; add-folder-rescan, D4). `None` if unknown.
    pub(crate) expected_used: Option<u64>,
}

impl Open {
    /// Resolves the protected nodes again after a graft gave the tree nodes the previous
    /// resolution does not know (add-folder-rescan, D1).
    pub(crate) fn refresh_protected(&mut self) {
        self.protected = ProtectedNodes::resolve(&self.protector, &self.tree);
    }

    /// Moves the expected space in use by `change` bytes (negative: freed by the app).
    pub(crate) fn adjust_expected_used(&mut self, change: i128) {
        self.expected_used = barrendero_core::fs_sync::adjust_expected(self.expected_used, change);
    }
}

/// The scan sessions of the app: at most one running, and the tree of the last one.
#[derive(Debug, Default)]
pub struct ScanState {
    next_id: u32,
    running: Option<Running>,
    last: Option<Open>,
    /// Writes the open scan after it ends and after each change (add-scan-cache, D4); `None`
    /// saves nothing (tests, or no data folder).
    saver: Option<Saver>,
}

/// Now, in milliseconds since 1970.
fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

impl ScanState {
    /// Scan sessions whose scans are saved by `saver`.
    pub fn with_saver(saver: Saver) -> Self {
        Self {
            saver: Some(saver),
            ..Self::default()
        }
    }

    /// Queues the open scan `id` to be saved if its tree changed since it was last saved: after
    /// it ends, and after a deletion, an undo or emptying the Trash (add-scan-cache, D4).
    /// Encoding reads the tree, so it happens here, under the lock; writing does not.
    pub(crate) fn save(&mut self, id: u32) {
        let Some(saver) = &self.saver else { return };
        let Some(open) = self.last.as_mut().filter(|open| open.id == id) else {
            return;
        };
        let generation = open.tree.generation();
        if open.saved_generation == Some(generation) {
            return;
        }
        open.saved_generation = Some(generation);
        saver.enqueue(cache::encode(
            &open.tree,
            &open.volume_key,
            open.scanned_at,
            open.expected_used,
        ));
    }

    /// Installs `tree`, read back from the saved scan of `drive`, as the open scan in place of
    /// the previous one (add-scan-cache, D5), with the content types and protected paths of
    /// today's rules and the space in use it expects. Its id, or `None` if a scan is running.
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn install_saved(
        &mut self,
        drive: &Drive,
        tree: Tree,
        scanned_at: u64,
        expected_used: Option<u64>,
        classifier: Classifier,
        protector: Arc<Protector>,
    ) -> Option<u32> {
        if self.running.is_some() {
            return None;
        }
        self.next_id += 1;
        self.last = Some(Open {
            id: self.next_id,
            drive_id: drive.id.clone(),
            protected: ProtectedNodes::resolve(&protector, &tree),
            saved_generation: Some(tree.generation()),
            tree,
            classifier,
            protector,
            options: ScanOptions::default(),
            undo: None,
            volume_key: drive.volume_key.clone(),
            scanned_at,
            expected_used,
        });
        Some(self.next_id)
    }

    /// Starts a scan of `drive_id`, releasing the tree of the previous one. `classifier` gives
    /// the content type of its folders (`Classifier::for_scan` of the drive) and `protector`
    /// the paths Barrendero never deletes.
    ///
    /// # Errors
    ///
    /// [`StartScanError::AlreadyRunning`] while another scan is running.
    pub fn begin(
        &mut self,
        drive_id: &str,
        classifier: Classifier,
        protector: Arc<Protector>,
    ) -> Result<Begun, StartScanError> {
        if self.running.is_some() {
            return Err(StartScanError::AlreadyRunning);
        }
        self.last = None;
        self.next_id += 1;
        let begun = Begun {
            id: self.next_id,
            drive_id: drive_id.to_owned(),
            options: ScanOptions::default(),
            classifier,
            protector,
            cancel: Arc::new(AtomicBool::new(false)),
            unmounted: Arc::new(AtomicBool::new(false)),
            discard: Arc::new(AtomicBool::new(false)),
            volume_key: format!("mount:{drive_id}"),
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
        if self.last.as_ref().is_some_and(|open| open.id == id) {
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

    /// Records the end of scan `begun`, keeping `tree` if there is one with its protected nodes
    /// (design D5 of `add-protected-paths`) and `used_bytes`, the space the OS reported in use
    /// when it ended (add-folder-rescan, D4).
    fn finish(&mut self, begun: &Begun, tree: Option<Tree>, used_bytes: Option<u64>) {
        if self.running.as_ref().is_some_and(|r| r.id == begun.id) {
            self.running = None;
        }
        self.last = tree.map(|tree| Open {
            id: begun.id,
            drive_id: begun.drive_id.clone(),
            protected: ProtectedNodes::resolve(&begun.protector, &tree),
            tree,
            classifier: begun.classifier.clone(),
            protector: Arc::clone(&begun.protector),
            options: begun.options,
            undo: None,
            volume_key: begun.volume_key.clone(),
            scanned_at: now_ms(),
            saved_generation: None,
            expected_used: used_bytes,
        });
        // Partial ones too (decision of the user); a failed or discarded scan has no tree and
        // leaves the saved one as it was.
        self.save(begun.id);
    }

    /// [`ScanState::finish`], for the tests of other modules.
    #[cfg(test)]
    pub(crate) fn finish_for_test(&mut self, begun: &Begun, tree: Option<Tree>) {
        self.finish(begun, tree, None);
    }

    /// Whether a scan is running.
    pub fn is_running(&self) -> bool {
        self.running.is_some()
    }

    /// The tree of scan `id`, once it has finished and until it is closed.
    pub fn tree(&self, id: u32) -> Option<&Tree> {
        self.open(id).ok().map(|open| &open.tree)
    }

    /// The open scan `id`, to delete from its tree (add-folder-deletion).
    pub(crate) fn open_mut(&mut self, id: u32) -> Result<&mut Open, TreeError> {
        self.last
            .as_mut()
            .filter(|open| open.id == id)
            .ok_or(TreeError::ScanNotOpen)
    }

    /// The open scan, whichever it is: emptying a Trash invalidates the undo of a deletion from
    /// that drive (add-empty-trash).
    pub(crate) fn last_open_mut(&mut self) -> Option<&mut Open> {
        self.last.as_mut()
    }

    pub(crate) fn open(&self, id: u32) -> Result<&Open, TreeError> {
        self.last
            .as_ref()
            .filter(|open| open.id == id)
            .ok_or(TreeError::ScanNotOpen)
    }
}

/// The totals of the tree of scan `scan_id`, with the bytes moved to the Trash from its drive
/// according to `deletions`.
///
/// # Errors
///
/// [`TreeError::ScanNotOpen`] if the scan is running, closed or replaced.
pub fn tree_summary(
    state: &ScanState,
    scan_id: u32,
    deletions: &DeleteState,
) -> Result<TreeSummary, TreeError> {
    let open = state.open(scan_id)?;
    let tree = &open.tree;
    let root = tree.node(tree.root());
    Ok(TreeSummary {
        root: tree.root(),
        root_path: text(tree.root_path()),
        complete: tree.is_complete(),
        bytes: root.total_bytes,
        files: u64::from(root.files),
        dirs: u64::from(root.dirs),
        unreadable: tree.unreadable().len() as u64,
        unreadable_by_reason: tree.unreadable_counts(),
        generation: tree.generation(),
        trashed_bytes: deletions.trashed_bytes(&open.drive_id),
        scanned_at: open.scanned_at,
    })
}

/// The view of the tree of scan `scan_id` from `focus` (design D2 of `add-folder-views`).
///
/// # Errors
///
/// [`TreeError::ScanNotOpen`], or the reason the core refused the request.
pub fn view(
    state: &ScanState,
    scan_id: u32,
    focus: NodeId,
    depth: u8,
    min_fraction: f64,
) -> Result<View, TreeError> {
    let open = state.open(scan_id)?;
    let request = ViewRequest {
        focus,
        depth,
        min_fraction,
    };
    Ok(view::view(
        &open.tree,
        &open.classifier,
        &open.protected,
        &request,
    )?)
}

/// The details of `node` in the tree of scan `scan_id`.
///
/// # Errors
///
/// [`TreeError::ScanNotOpen`], or [`TreeError::NoSuchNode`] if `node` is not in the tree.
pub fn node_detail(state: &ScanState, scan_id: u32, node: NodeId) -> Result<NodeDetail, TreeError> {
    let open = state.open(scan_id)?;
    let tree = &open.tree;
    let kind = view::node_kind(tree, &open.classifier, node).ok_or(TreeError::NoSuchNode)?;
    let info = tree.node(node);
    Ok(NodeDetail {
        id: node,
        name: info.name.to_owned(),
        path: text(&tree.path(node)),
        bytes: info.total_bytes,
        files: u64::from(info.files),
        dirs: u64::from(info.dirs),
        kind,
        is_file: info.flags.contains(Flags::FILE),
        unreadable: info.flags.contains(Flags::UNREADABLE),
        protected: open.protected.is_protected(tree, node),
    })
}

/// The largest children of `node` in the tree of scan `scan_id` (design D2 of
/// `add-folder-panel`).
///
/// # Errors
///
/// [`TreeError::ScanNotOpen`], or the reason the core refused the request.
pub fn children(
    state: &ScanState,
    scan_id: u32,
    node: NodeId,
    limit: u32,
) -> Result<FolderChildren, TreeError> {
    let open = state.open(scan_id)?;
    let request = ChildrenRequest { node, limit };
    Ok(children::children_by_size(
        &open.tree,
        &open.classifier,
        &open.protected,
        request,
    )?)
}

/// The unreadable folders of a finished scan (`get_unreadable_folders`): up to `limit`, sorted
/// by path, with the total (RF-SCN-7, add-explorer-scan-notices).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct UnreadableList {
    /// Version of the tree the list was computed from.
    #[specta(type = specta_typescript::Number)]
    pub generation: u64,
    pub folders: Vec<UnreadableFolder>,
    /// Every unreadable folder, the ones left out by the limit included.
    pub total: u32,
}

/// Up to `limit` unreadable folders of scan `scan_id`, sorted by path (design D1 of
/// `add-explorer-scan-notices`).
///
/// # Errors
///
/// [`TreeError::ScanNotOpen`] or [`TreeError::InvalidLimit`] (1 to 1 000).
pub fn unreadable_folders(
    state: &ScanState,
    scan_id: u32,
    limit: u32,
) -> Result<UnreadableList, TreeError> {
    let tree = &state.open(scan_id)?.tree;
    let page = unreadable::unreadable_folders(tree, limit)?;
    Ok(UnreadableList {
        generation: tree.generation(),
        folders: page
            .folders
            .into_iter()
            .map(|f| UnreadableFolder {
                path: text(&f.path),
                reason: f.reason,
            })
            .collect(),
        total: page.total,
    })
}

/// The full path of `node` in the tree of scan `scan_id`, built from the tree: the UI never
/// sends a path (design D3 of `add-folder-panel`).
///
/// # Errors
///
/// [`ActionError::ScanNotOpen`] or [`ActionError::NoSuchNode`].
pub fn node_path(state: &ScanState, scan_id: u32, node: NodeId) -> Result<PathBuf, ActionError> {
    let tree = &state.open(scan_id)?.tree;
    if !tree.contains(node) {
        return Err(ActionError::NoSuchNode);
    }
    Ok(tree.path(node))
}

/// `path` if it is still on the disk (without following a final symlink).
///
/// # Errors
///
/// [`ActionError::PathGone`] if it no longer exists. Any other error (no permission to look)
/// lets the file manager try and say so itself.
pub fn still_there(path: PathBuf) -> Result<PathBuf, ActionError> {
    match std::fs::symlink_metadata(&path) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Err(ActionError::PathGone),
        _ => Ok(path),
    }
}

/// Whether the drive `id` is still in the list of mounted drives.
pub fn drive_still_mounted(drives: &[Drive], id: &str) -> bool {
    drives.iter().any(|drive| drive.id == id)
}

/// The drive to scan: its folder, the used space to measure against, and whether it is the
/// boot drive (for the content types).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Target {
    pub root: PathBuf,
    pub used_bytes: u64,
    pub is_boot: bool,
    /// For its saved scan (add-scan-cache, D3).
    pub volume_key: String,
}

/// Whether the open scan still matches its drive (RF-SYN-2; add-folder-rescan, D4).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum DriftState {
    /// Nothing to compare: a scan saved with the previous format, or a drive that does not
    /// report its space.
    Unknown,
    /// The space in use is within the threshold of what the scan expects.
    Current,
    /// It moved by the threshold or more, either way: the scan is stale.
    Stale,
}

/// How far the space in use of the drive is from what the scan expects.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ScanDrift {
    pub state: DriftState,
    /// In use now minus expected: positive if the drive holds more than the scan expects; 0 when
    /// unknown.
    #[specta(type = specta_typescript::Number)]
    pub delta_bytes: i64,
}

/// The drift of scan `scan_id` against its drive in `drives` (the drives now).
///
/// # Errors
///
/// [`TreeError::ScanNotOpen`] if the scan is running, closed or replaced.
pub fn scan_drift(
    state: &ScanState,
    scan_id: u32,
    drives: &[Drive],
) -> Result<ScanDrift, TreeError> {
    use barrendero_core::fs_sync::{Drift, drift};
    let open = state.open(scan_id)?;
    let space = drives
        .iter()
        .find(|drive| drive.id == open.drive_id)
        .and_then(|drive| drive.space.as_ref());
    Ok(match drift(open.expected_used, space) {
        Drift::Unknown => ScanDrift {
            state: DriftState::Unknown,
            delta_bytes: 0,
        },
        Drift::Current { delta } => ScanDrift {
            state: DriftState::Current,
            delta_bytes: delta,
        },
        Drift::Stale { delta } => ScanDrift {
            state: DriftState::Stale,
            delta_bytes: delta,
        },
    })
}

/// The space in use of drive `drive_id` now, as the OS reports it; `None` if it is gone or does
/// not respond (add-folder-rescan, D4).
pub fn used_bytes_of(drive_id: &str) -> Option<u64> {
    used_bytes_in(&drives::list_drives().ok()?, drive_id)
}

/// [`used_bytes_of`] in a list of drives.
pub fn used_bytes_in(drives: &[Drive], drive_id: &str) -> Option<u64> {
    drives
        .iter()
        .find(|drive| drive.id == drive_id)?
        .space
        .as_ref()
        .map(|space| space.used_bytes)
}

/// The drive `drive_id` to scan.
///
/// # Errors
///
/// [`StartScanError::DriveGone`] if `drive_id` is not listed;
/// [`StartScanError::DriveUnresponsive`] if it has no space.
pub fn target(drives: &[Drive], drive_id: &str) -> Result<Target, StartScanError> {
    let drive = drives
        .iter()
        .find(|d| d.id == drive_id)
        .ok_or(StartScanError::DriveGone)?;
    let space = drive
        .space
        .as_ref()
        .ok_or(StartScanError::DriveUnresponsive)?;
    Ok(Target {
        root: PathBuf::from(&drive.mount_point),
        used_bytes: space.used_bytes,
        is_boot: drive.is_boot,
        volume_key: drive.volume_key.clone(),
    })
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

fn progress_event(progress: &Progress, root: &Path, classifier: &Classifier) -> ScanProgress {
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
                kind: classifier.of_path(root, &f.path),
            })
            .collect(),
        new_unreadable: progress
            .new_unreadable
            .iter()
            .map(|f| UnreadableFolder {
                path: text(&f.path),
                reason: f.reason,
            })
            .collect(),
        unreadable: progress.unreadable,
        unreadable_by_reason: progress.unreadable_by_reason,
    }
}

/// Runs scan `begun` of `root` to the end on this thread, sending its events to `send`, and
/// records the result in `state`. `still_mounted` is asked when the walk ends: a drive pulled
/// out mid-scan makes its folders vanish and the walk end early, maybe before the drive poller
/// notices (D5), so the scan fails as unmounted instead of finishing «complete». `used_now` gives
/// the space in use of the drive when the walk ends, which the scan expects from then on
/// (add-folder-rescan, D4).
#[allow(clippy::too_many_arguments)]
pub fn run(
    state: &Mutex<ScanState>,
    begun: &Begun,
    root: &Path,
    used_bytes: u64,
    still_mounted: &dyn Fn() -> bool,
    used_now: &dyn Fn() -> Option<u64>,
    send: &(dyn Fn(ScanEvent) + Sync),
) {
    send(ScanEvent::Started(ScanStarted {
        scan_id: begun.id,
        root: text(root),
        used_bytes,
    }));
    let last = Mutex::new(None::<Progress>);
    let sink = |progress: &Progress| {
        send(ScanEvent::Progress(progress_event(
            progress,
            root,
            &begun.classifier,
        )));
        if progress.done {
            *last.lock().unwrap_or_else(PoisonError::into_inner) = Some(progress.clone());
        }
    };
    let result = scanner::scan(root, &begun.options, &sink, &begun.cancel);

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
                    unreadable_by_reason: UnreadableCounts::default(),
                    done: true,
                });
            let event = ScanEvent::Finished(ScanFinished {
                complete: tree.is_complete(),
                bytes: done.bytes,
                files: done.files,
                dirs: done.dirs,
                unreadable: done.unreadable,
                unreadable_by_reason: done.unreadable_by_reason,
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
    let used_bytes = tree.as_ref().and_then(|_| used_now());
    // Record first, so the tree is there when the UI reacts to the last message.
    lock(state).finish(begun, tree, used_bytes);
    send(event);
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::time::{Duration, Instant};

    use barrendero_core::drives::{self, DriveKind, DriveMedia};
    use barrendero_core::kind::Os;
    use barrendero_core::tree::TreeBuilder;

    use barrendero_core::protected::ProtectedInputs;

    use super::*;

    /// The rules of this system for a drive that is not the boot one: the root is Documents.
    fn classifier() -> Classifier {
        Classifier::new(Os::current(), None, false)
    }

    /// The rules of this system with nothing of this machine: only drive roots and system
    /// folders.
    fn protector() -> Arc<Protector> {
        Arc::new(Protector::new(Os::current(), &ProtectedInputs::default()))
    }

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
            volume_key: format!("uuid:{id}"),
        }
    }

    #[test]
    fn a_second_scan_is_refused_while_one_runs() {
        let mut state = ScanState::default();
        let first = state.begin("/", classifier(), protector()).unwrap();
        assert_eq!(
            state
                .begin("/Volumes/T7", classifier(), protector())
                .unwrap_err(),
            StartScanError::AlreadyRunning
        );
        assert!(state.is_running());
        state.finish(&first, None, None);
        assert!(
            state
                .begin("/Volumes/T7", classifier(), protector())
                .is_ok()
        );
    }

    #[test]
    fn the_summary_says_when_the_scan_ended() {
        let mut state = ScanState::default();
        let before = now_ms();
        let begun = state.begin("/", classifier(), protector()).unwrap();
        state.finish(
            &begun,
            Some(TreeBuilder::new(Path::new("/")).finish(true)),
            None,
        );
        let summary = tree_summary(&state, begun.id, &DeleteState::default()).unwrap();
        assert!(summary.scanned_at >= before && summary.scanned_at <= now_ms());
        let json = serde_json::to_value(&summary).unwrap();
        assert!(json.get("scannedAt").is_some());
    }

    #[test]
    fn cancelling_a_finished_scan_does_nothing() {
        let mut state = ScanState::default();
        let begun = state.begin("/", classifier(), protector()).unwrap();
        state.finish(&begun, None, None);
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
        let begun = state.begin("/", classifier(), protector()).unwrap();
        state.finish(&begun, Some(tree), None);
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
        let first = state.begin("/", classifier(), protector()).unwrap();
        state.finish(&first, Some(tree), None);
        let second = state.begin("/", classifier(), protector()).unwrap();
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
            Target {
                root: PathBuf::from("/Volumes/T7"),
                used_bytes: 600,
                is_boot: false,
                volume_key: "uuid:/Volumes/T7".to_owned(),
            }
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
        run(state, begun, root, 1_000_000, mounted, &|| Some(400), send);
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
        let begun = lock(&state).begin("/", classifier(), protector()).unwrap();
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

    /// `chmod 000` gives EACCES: the folder travels with the reason `denied`, once, and the
    /// final message counts it by reason. `restricted` (EPERM) cannot be made in a temporary
    /// folder; the core tests it with synthetic errors.
    #[cfg(unix)]
    #[test]
    fn unreadable_folders_travel_with_their_reason() {
        use std::os::unix::fs::PermissionsExt;

        let dir = sample_dir();
        let locked = dir.path().join("c");
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o000)).unwrap();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/", classifier(), protector()).unwrap();
        let events = run_and_record(&state, &begun, dir.path());
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o755)).unwrap();

        let reported: Vec<&UnreadableFolder> = events
            .iter()
            .filter_map(|e| match e {
                ScanEvent::Progress(p) => Some(p.new_unreadable.iter()),
                _ => None,
            })
            .flatten()
            .collect();
        assert_eq!(
            reported,
            [&UnreadableFolder {
                path: text(&locked),
                reason: UnreadableReason::Denied,
            }]
        );
        let ScanEvent::Finished(finished) = events.last().unwrap() else {
            panic!("last message is {:?}", events.last());
        };
        let denied = UnreadableCounts {
            restricted: 0,
            denied: 1,
            other: 0,
        };
        assert_eq!(finished.unreadable, 1);
        assert_eq!(finished.unreadable_by_reason, denied);
        let json = serde_json::to_value(finished).unwrap();
        assert_eq!(
            json["unreadableByReason"],
            serde_json::json!({ "restricted": 0, "denied": 1, "other": 0 })
        );
        let progress = serde_json::to_value(
            events
                .iter()
                .rev()
                .find_map(|e| match e {
                    ScanEvent::Progress(p) => Some(p),
                    _ => None,
                })
                .unwrap(),
        )
        .unwrap();
        assert_eq!(progress["unreadableByReason"]["denied"], 1);
    }

    #[test]
    fn a_cancelled_scan_ends_quickly_and_keeps_its_partial_tree() {
        let dir = sample_dir();
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/", classifier(), protector()).unwrap();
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
        let begun = lock(&state)
            .begin("/Volumes/T7", classifier(), protector())
            .unwrap();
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
        let begun = lock(&state)
            .begin("/Volumes/T7", classifier(), protector())
            .unwrap();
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
        let begun = state
            .begin("/Volumes/T7", classifier(), protector())
            .unwrap();
        state.check_mounted(&[drive("/"), drive("/Volumes/T7")]);
        assert!(!begun.cancel.load(Ordering::SeqCst));
    }

    #[test]
    fn a_missing_root_fails_without_a_tree() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("gone");
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/", classifier(), protector()).unwrap();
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
        let begun = lock(&state).begin("/", classifier(), protector()).unwrap();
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

    /// Scans `dir` to the end and returns the state, the scan and its messages.
    fn scanned(dir: &Path) -> (Mutex<ScanState>, Begun, Vec<ScanEvent>) {
        let state = Mutex::new(ScanState::default());
        let begun = lock(&state).begin("/", classifier(), protector()).unwrap();
        let events = run_and_record(&state, &begun, dir);
        (state, begun, events)
    }

    fn finished(events: &[ScanEvent]) -> &ScanFinished {
        match events.last() {
            Some(ScanEvent::Finished(finished)) => finished,
            other => panic!("last message is {other:?}"),
        }
    }

    #[test]
    fn the_summary_has_the_totals_of_the_finished_message() {
        let dir = sample_dir();
        let (state, begun, events) = scanned(dir.path());
        let done = finished(&events);
        let summary = tree_summary(&lock(&state), begun.id, &DeleteState::default()).unwrap();
        assert_eq!(summary.root, NodeId::from_index(0));
        assert_eq!(summary.root_path, text(dir.path()));
        assert!(summary.complete);
        assert_eq!(
            (
                summary.bytes,
                summary.files,
                summary.dirs,
                summary.unreadable
            ),
            (done.bytes, done.files, done.dirs, done.unreadable)
        );
        assert_eq!(summary.generation, 0);
    }

    #[test]
    fn the_view_of_the_root_and_the_detail_of_a_folder() {
        let dir = sample_dir();
        let (state, begun, _) = scanned(dir.path());
        let state = lock(&state);
        let summary = tree_summary(&state, begun.id, &DeleteState::default()).unwrap();
        let root_view = view(&state, begun.id, summary.root, 4, 0.003).unwrap();
        assert_eq!(root_view.nodes[0].id, Some(summary.root));
        assert_eq!(root_view.nodes[0].bytes, summary.bytes);
        assert_eq!(root_view.generation, summary.generation);
        assert_eq!(root_view.ancestors.len(), 1);
        let a = root_view
            .nodes
            .iter()
            .find(|n| n.name == "a")
            .expect("folder a is visible");
        assert_eq!(a.level, 1);
        let b = root_view
            .nodes
            .iter()
            .find(|n| n.name == "b")
            .expect("folder a/b is visible");

        let detail = node_detail(&state, begun.id, b.id.unwrap()).unwrap();
        assert_eq!(detail.name, "b");
        assert_eq!(detail.path, text(&dir.path().join("a").join("b")));
        assert_eq!((detail.files, detail.dirs), (1, 0));
        assert!(!detail.is_file && !detail.unreadable);
        assert_eq!(detail.kind, b.kind);
    }

    #[test]
    fn a_closed_replaced_or_running_scan_is_not_open() {
        let dir = sample_dir();
        let (state, begun, _) = scanned(dir.path());
        let root = NodeId::from_index(0);
        {
            let mut state = lock(&state);
            state.close(begun.id);
            assert_eq!(
                tree_summary(&state, begun.id, &DeleteState::default()),
                Err(TreeError::ScanNotOpen)
            );
            assert_eq!(
                view(&state, begun.id, root, 4, 0.003),
                Err(TreeError::ScanNotOpen)
            );
            assert_eq!(
                node_detail(&state, begun.id, root),
                Err(TreeError::ScanNotOpen)
            );
        }

        let (state, first, _) = scanned(dir.path());
        let second = lock(&state).begin("/", classifier(), protector()).unwrap();
        let state = lock(&state);
        // Replaced by a new scan, which is still running.
        assert_eq!(
            tree_summary(&state, first.id, &DeleteState::default()),
            Err(TreeError::ScanNotOpen)
        );
        assert_eq!(
            tree_summary(&state, second.id, &DeleteState::default()),
            Err(TreeError::ScanNotOpen)
        );
        assert_eq!(
            tree_summary(&state, 999, &DeleteState::default()),
            Err(TreeError::ScanNotOpen)
        );
    }

    #[test]
    fn unknown_nodes_and_bad_views_are_refused_with_codes() {
        let mut builder = TreeBuilder::new(Path::new("/Volumes/T7"));
        let root = builder.root();
        builder.add_loose(root, 1_000, 1);
        let film = builder.add_file(root, std::ffi::OsStr::new("film.mov"), 5_000_000_000);
        let mut state = ScanState::default();
        let begun = state
            .begin("/Volumes/T7", classifier(), protector())
            .unwrap();
        state.finish(&begun, Some(builder.finish(true)), None);

        let missing = NodeId::from_index(10);
        assert_eq!(
            node_detail(&state, begun.id, missing),
            Err(TreeError::NoSuchNode)
        );
        assert_eq!(
            view(&state, begun.id, missing, 4, 0.003),
            Err(TreeError::NoSuchNode)
        );
        assert_eq!(
            view(&state, begun.id, root, 1, 0.003),
            Err(TreeError::InvalidDepth)
        );
        assert_eq!(
            view(&state, begun.id, root, 6, 0.003),
            Err(TreeError::InvalidDepth)
        );
        assert_eq!(
            view(&state, begun.id, root, 4, 0.001),
            Err(TreeError::InvalidFraction)
        );
        assert_eq!(
            view(&state, begun.id, film, 4, 0.003),
            Err(TreeError::NotAFolder)
        );

        let detail = node_detail(&state, begun.id, film).unwrap();
        assert!(detail.is_file);
        assert_eq!(detail.kind, Kind::Media);
        assert_eq!(
            detail.path,
            text(&Path::new("/Volumes/T7").join("film.mov"))
        );
        assert_eq!(
            node_detail(&state, begun.id, root).unwrap().kind,
            Kind::Docs
        );
    }

    #[test]
    fn protected_nodes_in_the_detail_the_view_and_the_children() {
        // A Windows tree read with the Windows rules, on any machine.
        let mut builder = TreeBuilder::new(Path::new(r"C:\"));
        let root = builder.root();
        let windows = builder.add_dir(root, std::ffi::OsStr::new("Windows"));
        let winsxs = builder.add_dir(windows, std::ffi::OsStr::new("WinSxS"));
        builder.add_loose(winsxs, 9_000_000_000, 10);
        let games = builder.add_dir(root, std::ffi::OsStr::new("Games"));
        builder.add_loose(games, 5_000_000_000, 10);
        let protector = Arc::new(Protector::new(
            Os::Windows,
            &ProtectedInputs {
                system_drive: "C:".to_owned(),
                ..ProtectedInputs::default()
            },
        ));
        let mut state = ScanState::default();
        let begun = state.begin(r"C:\", classifier(), protector).unwrap();
        state.finish(&begun, Some(builder.finish(true)), None);

        let detail = |node| node_detail(&state, begun.id, node).unwrap().protected;
        assert!(detail(root) && detail(windows) && detail(winsxs));
        assert!(!detail(games));
        let blocks = view(&state, begun.id, root, 3, 0.003).unwrap().nodes;
        let block = |name: &str| blocks.iter().find(|b| b.name == name).unwrap().protected;
        assert!(block("WinSxS") && !block("Games"));
        let list = children(&state, begun.id, root, 200).unwrap().items;
        let row = |name: &str| list.iter().find(|c| c.name == name).unwrap().protected;
        assert!(row("Windows") && !row("Games"));
    }

    #[test]
    fn the_children_of_a_folder_and_their_errors() {
        let dir = sample_dir();
        let (state, begun, _) = scanned(dir.path());
        let state = lock(&state);
        let root = NodeId::from_index(0);
        let list = children(&state, begun.id, root, 200).unwrap();
        assert_eq!(list.node, root);
        assert_eq!(
            list.generation,
            tree_summary(&state, begun.id, &DeleteState::default())
                .unwrap()
                .generation
        );
        let a = list.items.iter().find(|item| item.name == "a").unwrap();
        assert!(a.has_children);
        assert_eq!(
            children(&state, begun.id, root, 0),
            Err(TreeError::InvalidLimit)
        );
        assert_eq!(
            children(&state, begun.id, NodeId::from_index(9_999), 10),
            Err(TreeError::NoSuchNode)
        );
        assert_eq!(children(&state, 999, root, 10), Err(TreeError::ScanNotOpen));
    }

    #[test]
    fn paths_are_built_from_the_tree() {
        let mut builder = TreeBuilder::new(Path::new("/Users/ana/Library"));
        let root = builder.root();
        let developer = builder.add_dir(root, std::ffi::OsStr::new("Developer"));
        let derived = builder.add_dir(developer, std::ffi::OsStr::new("DerivedData"));
        let mut state = ScanState::default();
        let begun = state
            .begin("/Users/ana/Library", classifier(), protector())
            .unwrap();
        state.finish(&begun, Some(builder.finish(true)), None);
        assert_eq!(
            node_path(&state, begun.id, derived).unwrap(),
            Path::new("/Users/ana/Library")
                .join("Developer")
                .join("DerivedData")
        );
        assert_eq!(
            node_path(&state, begun.id, root).unwrap(),
            Path::new("/Users/ana/Library")
        );
        assert_eq!(
            node_path(&state, begun.id, NodeId::from_index(99)),
            Err(ActionError::NoSuchNode)
        );
        state.close(begun.id);
        assert_eq!(
            node_path(&state, begun.id, derived),
            Err(ActionError::ScanNotOpen)
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_paths_use_backslashes() {
        let mut builder = TreeBuilder::new(Path::new("C:\\"));
        let root = builder.root();
        let users = builder.add_dir(root, std::ffi::OsStr::new("Users"));
        let ana = builder.add_dir(users, std::ffi::OsStr::new("ana"));
        let app_data = builder.add_dir(ana, std::ffi::OsStr::new("AppData"));
        let mut state = ScanState::default();
        let begun = state.begin("C:\\", classifier(), protector()).unwrap();
        state.finish(&begun, Some(builder.finish(true)), None);
        assert_eq!(
            text(&node_path(&state, begun.id, app_data).unwrap()),
            "C:\\Users\\ana\\AppData"
        );
    }

    #[test]
    fn a_folder_deleted_after_the_scan_is_gone() {
        // Only inside a temporary folder of the test (AGENTS.md: never real user paths).
        let dir = sample_dir();
        let (state, begun, _) = scanned(dir.path());
        let state = lock(&state);
        let list = children(&state, begun.id, NodeId::from_index(0), 200).unwrap();
        let a = list.items.iter().find(|item| item.name == "a").unwrap();
        let path = node_path(&state, begun.id, a.id).unwrap();
        assert_eq!(still_there(path.clone()), Ok(path.clone()));
        fs::remove_dir_all(&path).unwrap();
        assert_eq!(still_there(path), Err(ActionError::PathGone));
    }

    #[test]
    fn action_errors_serialize_as_codes() {
        let json = |error: ActionError| serde_json::to_value(error).unwrap();
        assert_eq!(
            json(ActionError::PathGone),
            serde_json::json!({ "code": "pathGone" })
        );
        assert_eq!(
            json(ActionError::Failed {
                detail: "no".to_owned()
            }),
            serde_json::json!({ "code": "failed", "detail": "no" })
        );
        assert_eq!(
            ActionError::from(TreeError::ScanNotOpen),
            ActionError::ScanNotOpen
        );
    }

    #[test]
    fn tree_errors_serialize_as_codes() {
        let json = |error: TreeError| serde_json::to_value(error).unwrap();
        for (error, code) in [
            (TreeError::ScanNotOpen, "scanNotOpen"),
            (TreeError::NoSuchNode, "noSuchNode"),
            (TreeError::InvalidDepth, "invalidDepth"),
            (TreeError::InvalidFraction, "invalidFraction"),
            (TreeError::NotAFolder, "notAFolder"),
            (TreeError::InvalidLimit, "invalidLimit"),
        ] {
            assert_eq!(json(error), serde_json::json!({ "code": code }));
        }
    }

    #[test]
    fn the_largest_folders_carry_their_kind() {
        let dir = sample_dir();
        fs::create_dir_all(dir.path().join("web/node_modules")).unwrap();
        fs::write(dir.path().join("web/node_modules/big"), vec![1u8; 400_000]).unwrap();
        let (_, _, events) = scanned(dir.path());
        let last = events
            .iter()
            .rev()
            .find_map(|e| match e {
                ScanEvent::Progress(p) => Some(p),
                _ => None,
            })
            .unwrap();
        assert_ne!(last.largest.len(), 0);
        let modules = last
            .largest
            .iter()
            .find(|f| f.path.ends_with("node_modules"))
            .expect("node_modules is among the largest");
        assert_eq!(modules.kind, Kind::Dev);
        let json = serde_json::to_value(modules).unwrap();
        assert_eq!(json["kind"], "dev");
    }

    /// /Volumes/T7/{Library/{Mail (restricted), Messages (restricted)}, other (denied), zeta
    /// (other)}, finished in `state`.
    fn with_unreadable(state: &mut ScanState) -> (Begun, NodeId) {
        let os = std::ffi::OsStr::new;
        let mut b = TreeBuilder::new(Path::new("/Volumes/T7"));
        let root = b.root();
        let library = b.add_dir(root, os("Library"));
        let mail = b.add_dir(library, os("Mail"));
        b.mark_unreadable_for(mail, UnreadableReason::Restricted);
        let messages = b.add_dir(library, os("Messages"));
        b.mark_unreadable_for(messages, UnreadableReason::Restricted);
        let other = b.add_dir(root, os("other"));
        b.mark_unreadable_for(other, UnreadableReason::Denied);
        let zeta = b.add_dir(root, os("zeta"));
        b.mark_unreadable(zeta);
        let begun = state
            .begin("/Volumes/T7", classifier(), protector())
            .unwrap();
        state.finish(&begun, Some(b.finish(true)), None);
        (begun, library)
    }

    /// `rel` (with `/`) below `root`, joined name by name like `Tree::path`: with backslashes on
    /// Windows, where these macOS trees are also tested.
    fn native(root: &str, rel: &str) -> String {
        let mut path = std::path::PathBuf::from(root);
        path.extend(rel.split('/'));
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn the_summary_and_the_list_of_unreadable_folders_by_reason() {
        let mut state = ScanState::default();
        let (begun, library) = with_unreadable(&mut state);
        let summary = tree_summary(&state, begun.id, &DeleteState::default()).unwrap();
        assert_eq!(summary.unreadable, 4);
        assert_eq!(
            summary.unreadable_by_reason,
            UnreadableCounts {
                restricted: 2,
                denied: 1,
                other: 1
            }
        );
        let json = serde_json::to_value(&summary).unwrap();
        assert_eq!(json["unreadableByReason"]["restricted"], 2);

        let list = unreadable_folders(&state, begun.id, 3).unwrap();
        assert_eq!(list.total, 4);
        assert_eq!(list.generation, summary.generation);
        assert_eq!(
            list.folders,
            [
                UnreadableFolder {
                    path: native("/Volumes/T7", "Library/Mail"),
                    reason: UnreadableReason::Restricted
                },
                UnreadableFolder {
                    path: native("/Volumes/T7", "Library/Messages"),
                    reason: UnreadableReason::Restricted
                },
                UnreadableFolder {
                    path: native("/Volumes/T7", "other"),
                    reason: UnreadableReason::Denied
                },
            ]
        );
        let json = serde_json::to_value(&list).unwrap();
        assert_eq!(json["folders"][0]["reason"], "restricted");
        assert_eq!(json["total"], 4);

        // A deletion (in memory: nothing on disk) takes the two in Library with it.
        assert!(
            state
                .open_mut(begun.id)
                .unwrap()
                .tree
                .remove(library)
                .is_some()
        );
        let summary = tree_summary(&state, begun.id, &DeleteState::default()).unwrap();
        assert_eq!(summary.unreadable, 2);
        assert_eq!(summary.unreadable_by_reason.restricted, 0);
        let list = unreadable_folders(&state, begun.id, 200).unwrap();
        assert_eq!(list.total, 2);
        assert_eq!(list.generation, summary.generation);
    }

    #[test]
    fn the_list_of_unreadable_folders_refuses_bad_limits_and_closed_scans() {
        let mut state = ScanState::default();
        let (begun, _) = with_unreadable(&mut state);
        assert_eq!(
            unreadable_folders(&state, begun.id, 0),
            Err(TreeError::InvalidLimit)
        );
        assert_eq!(
            unreadable_folders(&state, begun.id, 1_001),
            Err(TreeError::InvalidLimit)
        );
        assert!(unreadable_folders(&state, begun.id, 1_000).is_ok());
        // Still running: a new scan replaces it.
        let running = state
            .begin("/Volumes/T7", classifier(), protector())
            .unwrap();
        assert_eq!(
            unreadable_folders(&state, running.id, 10),
            Err(TreeError::ScanNotOpen)
        );
        assert_eq!(
            unreadable_folders(&state, begun.id, 10),
            Err(TreeError::ScanNotOpen)
        );
        state.close(running.id);
        assert_eq!(
            unreadable_folders(&state, running.id, 10),
            Err(TreeError::ScanNotOpen)
        );
    }

    #[cfg(windows)]
    #[test]
    fn unreadable_folders_use_backslashes_on_windows() {
        let mut builder = TreeBuilder::new(Path::new("C:\\"));
        let root = builder.root();
        let svi = builder.add_dir(root, std::ffi::OsStr::new("System Volume Information"));
        builder.mark_unreadable_for(svi, UnreadableReason::Denied);
        let mut state = ScanState::default();
        let begun = state.begin("C:\\", classifier(), protector()).unwrap();
        state.finish(&begun, Some(builder.finish(true)), None);
        let list = unreadable_folders(&state, begun.id, 10).unwrap();
        assert_eq!(list.folders[0].path, "C:\\System Volume Information");
    }
}
