//! Deletion sessions (design D7 of `add-folder-deletion`): one deletion at a time, planned
//! with the scan's lock, run on the disk **without** it (views keep answering with the tree as it
//! was), and applied to the tree at the end if the scan is still open. Also the bytes moved to
//! the Trash per drive while the app is open (RF-DEL-9), and undoing the last deletion to the
//! Trash of the open scan (RF-DEL-6, add-undo-delete D4, D5), which counts as a deletion: it never
//! runs at the same time as one. No deleting logic lives here: that is `barrendero_core::delete`.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

use barrendero_core::delete::{
    self, Context, DeleteMode, DeletedItem, PlanError, TrashBin, UndoOutcome, UndoRecord,
    UndoneItem,
};
use barrendero_core::protected::Protection;
use barrendero_core::scanner::OsDirSource;
use barrendero_core::tree::NodeId;
use serde::{Deserialize, Serialize};

use crate::scan::{ScanState, TreeError};

/// Why `delete_nodes` refused the whole request, before touching the disk. A code, not a text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum DeleteError {
    /// The scan was closed, replaced by another one, or has not finished.
    ScanNotOpen,
    /// Another deletion is running.
    AlreadyDeleting,
    /// No nodes to delete.
    Empty,
    /// A node is not in the tree, or was already deleted.
    NoSuchNode { node: NodeId },
    /// A node is protected (RF-PRT-1, 2), including the scanned root.
    Protected {
        node: NodeId,
        protection: Protection,
    },
    /// The name of a node, or of a folder above it, could not be read without loss.
    UnreadableName { node: NodeId },
    /// The deletion stopped unexpectedly (a bug), with what the system said.
    Failed { detail: String },
}

impl From<PlanError> for DeleteError {
    fn from(error: PlanError) -> Self {
        match error {
            PlanError::Empty => Self::Empty,
            PlanError::NoSuchNode { node } => Self::NoSuchNode { node },
            PlanError::Protected { node, protection } => Self::Protected { node, protection },
            PlanError::UnreadableName { node } => Self::UnreadableName { node },
        }
    }
}

impl From<TreeError> for DeleteError {
    fn from(_: TreeError) -> Self {
        Self::ScanNotOpen
    }
}

/// After each item: how many are done, of how many, and the bytes of those done.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct DeleteProgress {
    pub done: u32,
    pub total: u32,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
}

/// What a deletion did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct DeleteReport {
    pub mode: DeleteMode,
    /// Version of the tree after the deletion; `null` if the scan was closed meanwhile and the
    /// tree was not updated.
    #[specta(type = Option<specta_typescript::Number>)]
    pub generation: Option<u64>,
    /// Bytes freed or moved to the Trash by this deletion.
    #[specta(type = specta_typescript::Number)]
    pub freed_bytes: u64,
    /// Bytes moved to the Trash from this drive so far, this deletion included (RF-DEL-9).
    #[specta(type = specta_typescript::Number)]
    pub trashed_bytes: u64,
    /// One per item deleted, in the order asked (items inside another one are left out).
    pub items: Vec<DeletedItem>,
    /// To undo this deletion with `undo_delete`; `null` if it cannot be undone: for good, nothing
    /// moved, something moved in part, or the system did not say where an item went
    /// (add-undo-delete).
    pub undo_id: Option<u32>,
}

/// Why `undo_delete` refused, before touching the disk. A code, not a text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum UndoError {
    /// The scan was closed or replaced by another one.
    ScanNotOpen,
    /// A deletion (or another undo) is running.
    AlreadyDeleting,
    /// The id is not the last deletion to the Trash of the open scan, it was already undone, or
    /// the tree changed since.
    NothingToUndo,
    /// It stopped unexpectedly (a bug), with what the system said.
    Failed { detail: String },
}

/// What undoing did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct UndoReport {
    /// Version of the tree after undoing; `null` if the scan was closed meanwhile.
    #[specta(type = Option<specta_typescript::Number>)]
    pub generation: Option<u64>,
    /// Bytes back in their place.
    #[specta(type = specta_typescript::Number)]
    pub restored_bytes: u64,
    /// Bytes moved to the Trash from this drive that are still there (RF-DEL-9).
    #[specta(type = specta_typescript::Number)]
    pub trashed_bytes: u64,
    /// One per item of the deletion, in its order.
    pub items: Vec<UndoneItem>,
}

/// The record to undo the last deletion to the Trash of a scan, valid while its tree stays at
/// `generation` (D4).
#[derive(Debug, Clone)]
pub struct PendingUndo {
    id: u32,
    generation: u64,
    record: UndoRecord,
}

/// The deletions of the app: at most one running, and what went to the Trash per drive.
#[derive(Debug, Default)]
pub struct DeleteState {
    running: bool,
    trashed: HashMap<String, u64>,
    /// The last id given to undo a deletion.
    last_undo_id: u32,
}

impl DeleteState {
    /// Bytes moved to the Trash from drive `drive_id` while the app is open.
    pub fn trashed_bytes(&self, drive_id: &str) -> u64 {
        self.trashed.get(drive_id).copied().unwrap_or(0)
    }
}

/// Locks the deletion state, recovering it if a thread panicked while holding it.
pub fn lock(state: &Mutex<DeleteState>) -> MutexGuard<'_, DeleteState> {
    state.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Clears `running` however the deletion ends, panics included.
struct Running<'a>(&'a Mutex<DeleteState>);

impl Drop for Running<'_> {
    fn drop(&mut self) {
        lock(self.0).running = false;
    }
}

/// Deletes `nodes` of scan `scan_id` (D7): plan with the scan's lock, delete on this thread
/// without it, sending `progress` after each item, then update the tree if the scan is still
/// open and add what went to the Trash to its drive.
///
/// # Errors
///
/// [`DeleteError`] if the whole request is refused; nothing is touched then.
pub fn delete(
    scans: &Mutex<ScanState>,
    deletions: &Mutex<DeleteState>,
    scan_id: u32,
    nodes: &[NodeId],
    mode: DeleteMode,
    trash: &dyn TrashBin,
    progress: &dyn Fn(DeleteProgress),
) -> Result<DeleteReport, DeleteError> {
    {
        let mut state = lock(deletions);
        if state.running {
            return Err(DeleteError::AlreadyDeleting);
        }
        state.running = true;
    }
    let _running = Running(deletions);

    let (items, drive_id, protector, options) = {
        let mut scans = crate::scan::lock(scans);
        let open = scans.open_mut(scan_id)?;
        let items = delete::plan(&open.tree, &open.protected, &open.protector, nodes)?;
        // Another deletion: the previous one can no longer be undone (D4). A refused request
        // leaves it as it was.
        open.undo = None;
        (
            items,
            open.drive_id.clone(),
            std::sync::Arc::clone(&open.protector),
            open.options,
        )
    };

    let source = OsDirSource::new();
    let ctx = Context {
        mode,
        protector: &protector,
        trash,
        source: &source,
        options: &options,
    };
    let results = delete::execute(&items, ctx, |done, total, bytes| {
        progress(DeleteProgress {
            done: u32::try_from(done).unwrap_or(u32::MAX),
            total: u32::try_from(total).unwrap_or(u32::MAX),
            bytes,
        });
    });

    let mut undo_id = None;
    let generation = {
        let mut scans = crate::scan::lock(scans);
        scans.open_mut(scan_id).ok().map(|open| {
            let forgotten = delete::apply(&mut open.tree, &results);
            if let Some(record) = delete::undo_record(mode, &results, forgotten) {
                let id = {
                    let mut state = lock(deletions);
                    state.last_undo_id += 1;
                    state.last_undo_id
                };
                undo_id = Some(id);
                open.undo = Some(PendingUndo {
                    id,
                    generation: open.tree.generation(),
                    record,
                });
            }
            open.tree.generation()
        })
    };
    let freed_bytes = results
        .iter()
        .map(|(item, _)| item.outcome.freed_bytes())
        .sum();
    let trashed_bytes = {
        let mut state = lock(deletions);
        let trashed = state.trashed.entry(drive_id).or_default();
        if mode == DeleteMode::Trash {
            *trashed += freed_bytes;
        }
        *trashed
    };
    Ok(DeleteReport {
        mode,
        generation,
        freed_bytes,
        trashed_bytes,
        items: results.into_iter().map(|(item, _)| item).collect(),
        undo_id,
    })
}

/// Undoes deletion `undo_id` of scan `scan_id` (D5): takes its record with the scan's lock (so it
/// is undone only once), moves the items back without it, then puts them back in the tree if the
/// scan is still open and takes what came back off the drive's bytes in the Trash.
///
/// # Errors
///
/// [`UndoError`] if refused; nothing is touched then.
pub fn undo(
    scans: &Mutex<ScanState>,
    deletions: &Mutex<DeleteState>,
    scan_id: u32,
    undo_id: u32,
    trash: &dyn TrashBin,
) -> Result<UndoReport, UndoError> {
    {
        let mut state = lock(deletions);
        if state.running {
            return Err(UndoError::AlreadyDeleting);
        }
        state.running = true;
    }
    let _running = Running(deletions);

    let (pending, drive_id) = {
        let mut scans = crate::scan::lock(scans);
        let open = scans
            .open_mut(scan_id)
            .map_err(|_| UndoError::ScanNotOpen)?;
        let valid = open
            .undo
            .as_ref()
            .is_some_and(|p| p.id == undo_id && p.generation == open.tree.generation());
        if !valid {
            return Err(UndoError::NothingToUndo);
        }
        (open.undo.take(), open.drive_id.clone())
    };
    let pending = pending.ok_or(UndoError::NothingToUndo)?;

    let items = delete::undo(&pending.record, trash);

    let generation = {
        let mut scans = crate::scan::lock(scans);
        scans.open_mut(scan_id).ok().map(|open| {
            delete::apply_undo(&mut open.tree, &pending.record, &items);
            open.tree.generation()
        })
    };
    let restored_bytes = items
        .iter()
        .map(|item| match item.outcome {
            UndoOutcome::Restored { bytes } => bytes,
            UndoOutcome::Failed { .. } => 0,
        })
        .sum();
    let trashed_bytes = {
        let mut state = lock(deletions);
        let trashed = state.trashed.entry(drive_id).or_default();
        *trashed = trashed.saturating_sub(restored_bytes);
        *trashed
    };
    Ok(UndoReport {
        generation,
        restored_bytes,
        trashed_bytes,
        items,
    })
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::mpsc::{Receiver, Sender, channel};
    use std::sync::{Arc, Mutex};

    use barrendero_core::delete::{Outcome, RestoreError, TrashError, UndoFailure};
    use barrendero_core::kind::{Classifier, Os};
    use barrendero_core::protected::Protector;
    use barrendero_core::tree::Tree;

    use super::*;
    use crate::scan::{self, tree_summary, view};

    /// Where the fake Trash tells it has been entered, and where it waits before moving.
    type Gate = (Mutex<Sender<()>>, Mutex<Receiver<()>>);

    /// Moves items into a folder of its own. With `gate`, tells `entered` and waits for a
    /// message before moving each item.
    struct FakeTrash {
        bin: PathBuf,
        gate: Option<Gate>,
    }

    impl TrashBin for FakeTrash {
        fn trash(&self, path: &Path) -> Result<Option<PathBuf>, TrashError> {
            if let Some((entered, go)) = &self.gate {
                entered.lock().unwrap().send(()).unwrap();
                go.lock().unwrap().recv().unwrap();
            }
            let target = self.bin.join(path.file_name().unwrap());
            fs::rename(path, &target).unwrap();
            Ok(Some(target))
        }

        fn restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError> {
            if let Some((entered, go)) = &self.gate {
                entered.lock().unwrap().send(()).unwrap();
                go.lock().unwrap().recv().unwrap();
            }
            if to.exists() {
                return Err(RestoreError::Occupied);
            }
            fs::rename(from, to).map_err(|e| RestoreError::Other(e.to_string()))
        }
    }

    struct Fixture {
        _dir: tempfile::TempDir,
        root: PathBuf,
        trash: FakeTrash,
        scans: Mutex<ScanState>,
        deletions: Mutex<DeleteState>,
    }

    /// A scanned temporary folder `analizada/{a, b, c}` of drive `drive`, with a guard with no
    /// rules (the real ones protect the temporary folders of macOS).
    fn fixture(drive: &str) -> (Fixture, u32) {
        let dir = tempfile::tempdir().unwrap();
        let base = fs::canonicalize(dir.path()).unwrap();
        let root = base.join("analizada");
        for (name, bytes) in [("a", 8192), ("b", 4096), ("c", 4096)] {
            fs::create_dir_all(root.join(name)).unwrap();
            fs::write(root.join(name).join("x.bin"), vec![1u8; bytes]).unwrap();
        }
        fs::create_dir_all(base.join("papelera")).unwrap();
        let f = Fixture {
            _dir: dir,
            trash: FakeTrash {
                bin: base.join("papelera"),
                gate: None,
            },
            root,
            scans: Mutex::new(ScanState::default()),
            deletions: Mutex::new(DeleteState::default()),
        };
        let id = rescan(&f, drive);
        (f, id)
    }

    fn rescan(f: &Fixture, drive: &str) -> u32 {
        let protector = Arc::new(Protector::only(Os::current(), &[]));
        let classifier = Classifier::new(Os::current(), None, false);
        let begun = scan::lock(&f.scans)
            .begin(drive, classifier, protector)
            .unwrap();
        scan::run(&f.scans, &begun, &f.root, 0, &|| true, &|_| {});
        begun.id
    }

    fn node(f: &Fixture, id: u32, name: &str) -> NodeId {
        let scans = scan::lock(&f.scans);
        let tree: &Tree = &scans.open(id).unwrap().tree;
        tree.children(tree.root())
            .find(|&c| tree.name(c) == name)
            .unwrap()
    }

    fn run(f: &Fixture, id: u32, nodes: &[NodeId], mode: DeleteMode) -> DeleteReport {
        delete(&f.scans, &f.deletions, id, nodes, mode, &f.trash, &|_| {}).unwrap()
    }

    fn summary(f: &Fixture, id: u32) -> scan::TreeSummary {
        tree_summary(&scan::lock(&f.scans), id, &lock(&f.deletions)).unwrap()
    }

    #[test]
    fn the_report_and_the_tree_after_deleting() {
        let (f, id) = fixture("/Volumes/T7");
        let before = summary(&f, id);
        let a = node(&f, id, "a");
        let report = run(&f, id, &[a], DeleteMode::Trash);
        let Outcome::Deleted { bytes } = report.items[0].outcome else {
            panic!("{report:?}")
        };
        assert!(bytes > 0);
        assert_eq!(report.mode, DeleteMode::Trash);
        assert_eq!(report.generation, Some(1));
        assert_eq!(report.freed_bytes, bytes);
        assert_eq!(report.trashed_bytes, bytes);
        assert_eq!(report.items[0].name, "a");
        assert!(!f.root.join("a").exists());
        let after = summary(&f, id);
        assert_eq!(after.bytes, before.bytes - bytes);
        assert_eq!(after.generation, 1);
        assert_eq!(after.trashed_bytes, bytes);
        let v = view(&scan::lock(&f.scans), id, after.root, 3, 0.003).unwrap();
        assert_eq!(v.generation, 1);
        assert!(v.nodes.iter().all(|n| n.name != "a"));
    }

    #[test]
    fn the_trash_adds_up_per_drive_and_outlives_the_scan() {
        let (f, id) = fixture("/Volumes/T7");
        let a_bytes = run(&f, id, &[node(&f, id, "a")], DeleteMode::Trash).freed_bytes;
        let b = run(&f, id, &[node(&f, id, "b")], DeleteMode::Trash);
        assert_eq!(b.trashed_bytes, a_bytes + b.freed_bytes);
        // For good does not count.
        let c = run(&f, id, &[node(&f, id, "c")], DeleteMode::Permanent);
        assert!(c.freed_bytes > 0);
        assert_eq!(c.trashed_bytes, a_bytes + b.freed_bytes);
        // A new scan of the same drive keeps it; another drive starts at 0.
        let again = rescan(&f, "/Volumes/T7");
        assert_eq!(summary(&f, again).trashed_bytes, a_bytes + b.freed_bytes);
        let other = rescan(&f, "/Volumes/Otra");
        assert_eq!(summary(&f, other).trashed_bytes, 0);
    }

    #[test]
    fn a_protected_node_refuses_the_request_and_nothing_is_touched() {
        let (f, id) = fixture("/Volumes/T7");
        let root = summary(&f, id).root;
        let a = node(&f, id, "a");
        let error = delete(
            &f.scans,
            &f.deletions,
            id,
            &[a, root],
            DeleteMode::Permanent,
            &f.trash,
            &|_| {},
        )
        .unwrap_err();
        assert!(matches!(error, DeleteError::Protected { node, .. } if node == root));
        assert!(f.root.join("a/x.bin").exists());
        assert_eq!(summary(&f, id).generation, 0);
        // The next deletion is not blocked by the refused one.
        assert!(
            delete(
                &f.scans,
                &f.deletions,
                id,
                &[a],
                DeleteMode::Permanent,
                &f.trash,
                &|_| {}
            )
            .is_ok()
        );
    }

    #[test]
    fn a_closed_scan_or_an_unknown_node_is_refused() {
        let (f, id) = fixture("/Volumes/T7");
        let missing = NodeId::from_index(999);
        let error = delete(
            &f.scans,
            &f.deletions,
            id,
            &[missing],
            DeleteMode::Trash,
            &f.trash,
            &|_| {},
        );
        assert_eq!(error, Err(DeleteError::NoSuchNode { node: missing }));
        let error = delete(
            &f.scans,
            &f.deletions,
            id,
            &[],
            DeleteMode::Trash,
            &f.trash,
            &|_| {},
        );
        assert_eq!(error, Err(DeleteError::Empty));
        scan::lock(&f.scans).close(id);
        let error = delete(
            &f.scans,
            &f.deletions,
            id,
            &[missing],
            DeleteMode::Trash,
            &f.trash,
            &|_| {},
        );
        assert_eq!(error, Err(DeleteError::ScanNotOpen));
    }

    #[test]
    fn three_items_send_three_progress_messages() {
        let (f, id) = fixture("/Volumes/T7");
        let nodes = [node(&f, id, "a"), node(&f, id, "b"), node(&f, id, "c")];
        let seen = Mutex::new(Vec::new());
        delete(
            &f.scans,
            &f.deletions,
            id,
            &nodes,
            DeleteMode::Trash,
            &f.trash,
            &|p| {
                seen.lock().unwrap().push((p.done, p.total));
            },
        )
        .unwrap();
        assert_eq!(seen.into_inner().unwrap(), [(1, 3), (2, 3), (3, 3)]);
    }

    /// While a deletion waits inside the Trash: another one is refused, views answer with the
    /// tree as it was, and closing the scan lets it end without updating any tree.
    #[test]
    fn while_deleting() {
        let (mut f, id) = fixture("/Volumes/T7");
        let (entered_tx, entered) = channel();
        let (go, go_rx) = channel();
        f.trash.gate = Some((Mutex::new(entered_tx), Mutex::new(go_rx)));
        let a = node(&f, id, "a");
        let root = summary(&f, id).root;
        std::thread::scope(|scope| {
            let running = scope.spawn(|| run(&f, id, &[a], DeleteMode::Trash));
            entered.recv().unwrap();
            let second = delete(
                &f.scans,
                &f.deletions,
                id,
                &[a],
                DeleteMode::Trash,
                &f.trash,
                &|_| {},
            );
            assert_eq!(second, Err(DeleteError::AlreadyDeleting));
            let v = view(&scan::lock(&f.scans), id, root, 3, 0.003).unwrap();
            assert_eq!(v.generation, 0);
            assert!(v.nodes.iter().any(|n| n.name == "a"));
            scan::lock(&f.scans).close(id);
            go.send(()).unwrap();
            let report = running.join().unwrap();
            assert_eq!(report.generation, None);
            assert!(matches!(report.items[0].outcome, Outcome::Deleted { .. }));
            assert_eq!(report.trashed_bytes, report.freed_bytes);
        });
        // What went to the Trash counts although the scan was closed.
        assert!(lock(&f.deletions).trashed_bytes("/Volumes/T7") > 0);
        assert!(!lock(&f.deletions).running);
    }

    fn undo_it(f: &Fixture, id: u32, undo_id: u32) -> Result<UndoReport, UndoError> {
        undo(&f.scans, &f.deletions, id, undo_id, &f.trash)
    }

    #[test]
    fn undo_puts_back_the_last_deletion_to_the_trash() {
        let (f, id) = fixture("/Volumes/T7");
        let before = summary(&f, id);
        let (a, b) = (node(&f, id, "a"), node(&f, id, "b"));
        let report = run(&f, id, &[a, b], DeleteMode::Trash);
        let undo_id = report
            .undo_id
            .expect("a deletion to the Trash can be undone");
        assert_eq!(summary(&f, id).trashed_bytes, report.freed_bytes);

        let undone = undo_it(&f, id, undo_id).unwrap();
        assert_eq!(undone.restored_bytes, report.freed_bytes);
        assert_eq!(undone.trashed_bytes, 0);
        // Two items out, two back.
        assert_eq!(undone.generation, Some(4));
        assert!(
            undone
                .items
                .iter()
                .all(|i| matches!(i.outcome, UndoOutcome::Restored { .. }))
        );
        assert!(f.root.join("a/x.bin").exists() && f.root.join("b/x.bin").exists());
        let after = summary(&f, id);
        assert_eq!(after.bytes, before.bytes);
        assert_eq!((after.generation, after.trashed_bytes), (4, 0));
        let v = view(&scan::lock(&f.scans), id, after.root, 3, 0.003).unwrap();
        assert!(v.nodes.iter().any(|n| n.name == "a"));
        // Only once.
        assert_eq!(undo_it(&f, id, undo_id), Err(UndoError::NothingToUndo));
    }

    #[test]
    fn only_the_last_deletion_to_the_trash_can_be_undone() {
        let (f, id) = fixture("/Volumes/T7");
        let first = run(&f, id, &[node(&f, id, "a")], DeleteMode::Trash);
        // A refused request leaves the record as it was.
        let root = summary(&f, id).root;
        assert!(
            delete(
                &f.scans,
                &f.deletions,
                id,
                &[root],
                DeleteMode::Trash,
                &f.trash,
                &|_| {}
            )
            .is_err()
        );
        let first_id = first.undo_id.unwrap();
        assert_eq!(undo_it(&f, id, first_id + 7), Err(UndoError::NothingToUndo));
        // Another deletion replaces it; one for good leaves nothing to undo.
        let second = run(&f, id, &[node(&f, id, "b")], DeleteMode::Trash);
        assert_ne!(second.undo_id, Some(first_id));
        assert_eq!(undo_it(&f, id, first_id), Err(UndoError::NothingToUndo));
        let third = run(&f, id, &[node(&f, id, "c")], DeleteMode::Permanent);
        assert_eq!(third.undo_id, None);
        assert_eq!(
            undo_it(&f, id, second.undo_id.unwrap()),
            Err(UndoError::NothingToUndo)
        );
        assert!(!f.root.join("a").exists() && !f.root.join("b").exists());
    }

    #[test]
    fn undo_after_closing_or_replacing_the_scan_is_refused() {
        let (f, id) = fixture("/Volumes/T7");
        let report = run(&f, id, &[node(&f, id, "a")], DeleteMode::Trash);
        let again = rescan(&f, "/Volumes/T7");
        assert_eq!(
            undo_it(&f, id, report.undo_id.unwrap()),
            Err(UndoError::ScanNotOpen)
        );
        assert_eq!(
            undo_it(&f, again, report.undo_id.unwrap()),
            Err(UndoError::NothingToUndo)
        );
        assert!(!f.root.join("a").exists());
    }

    #[test]
    fn an_occupied_place_stays_in_the_trash_and_the_rest_comes_back() {
        let (f, id) = fixture("/Volumes/T7");
        let (a, b) = (node(&f, id, "a"), node(&f, id, "b"));
        let report = run(&f, id, &[a, b], DeleteMode::Trash);
        fs::create_dir(f.root.join("b")).unwrap();
        let undone = undo_it(&f, id, report.undo_id.unwrap()).unwrap();
        let b_item = undone.items.iter().find(|i| i.name == "b").unwrap();
        assert_eq!(
            b_item.outcome,
            UndoOutcome::Failed {
                reason: UndoFailure::Occupied
            }
        );
        let Outcome::Deleted { bytes: b_bytes } = report.items[1].outcome else {
            panic!("{report:?}")
        };
        assert_eq!(undone.restored_bytes, report.freed_bytes - b_bytes);
        assert_eq!(undone.trashed_bytes, b_bytes);
        assert_eq!(summary(&f, id).trashed_bytes, b_bytes);
        assert!(f.trash.bin.join("b/x.bin").exists());
    }

    /// Undoing counts as a deletion: neither runs while the other does.
    #[test]
    fn undo_and_delete_never_overlap() {
        let (mut f, id) = fixture("/Volumes/T7");
        let report = run(&f, id, &[node(&f, id, "a")], DeleteMode::Trash);
        let (entered_tx, entered) = channel();
        let (go, go_rx) = channel();
        f.trash.gate = Some((Mutex::new(entered_tx), Mutex::new(go_rx)));
        let b = node(&f, id, "b");
        std::thread::scope(|scope| {
            let undoing = scope.spawn(|| undo_it(&f, id, report.undo_id.unwrap()));
            entered.recv().unwrap();
            let deleting = delete(
                &f.scans,
                &f.deletions,
                id,
                &[b],
                DeleteMode::Trash,
                &f.trash,
                &|_| {},
            );
            assert_eq!(deleting, Err(DeleteError::AlreadyDeleting));
            go.send(()).unwrap();
            assert!(undoing.join().unwrap().is_ok());
        });
        // And undoing while deleting.
        std::thread::scope(|scope| {
            let deleting = scope.spawn(|| run(&f, id, &[b], DeleteMode::Trash));
            entered.recv().unwrap();
            assert_eq!(undo_it(&f, id, 99), Err(UndoError::AlreadyDeleting));
            go.send(()).unwrap();
            deleting.join().unwrap();
        });
    }

    #[test]
    fn errors_are_codes() {
        assert_eq!(
            serde_json::to_string(&UndoError::NothingToUndo).unwrap(),
            r#"{"code":"nothingToUndo"}"#
        );
        let error = DeleteError::Protected {
            node: NodeId::from_index(0),
            protection: Protection::Itself,
        };
        assert_eq!(
            serde_json::to_string(&error).unwrap(),
            r#"{"code":"protected","node":0,"protection":{"code":"itself"}}"#
        );
        assert_eq!(
            serde_json::to_string(&DeleteError::AlreadyDeleting).unwrap(),
            r#"{"code":"alreadyDeleting"}"#
        );
    }
}
