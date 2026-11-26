//! Deletion sessions (design D7 of `add-folder-deletion`): one deletion at a time, planned
//! with the scan's lock, run on the disk **without** it (views keep answering with the tree as it
//! was), and applied to the tree at the end if the scan is still open. Also the bytes moved to
//! the Trash per drive while the app is open (RF-DEL-9). No deleting logic lives here: that is
//! `barrendero_core::delete`.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

use barrendero_core::delete::{self, Context, DeleteMode, DeletedItem, PlanError, TrashBin};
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
}

/// The deletions of the app: at most one running, and what went to the Trash per drive.
#[derive(Debug, Default)]
pub struct DeleteState {
    running: bool,
    trashed: HashMap<String, u64>,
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

    let generation = {
        let mut scans = crate::scan::lock(scans);
        scans.open_mut(scan_id).ok().map(|open| {
            delete::apply(&mut open.tree, &results);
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
    })
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::mpsc::{Receiver, Sender, channel};
    use std::sync::{Arc, Mutex};

    use barrendero_core::delete::{Outcome, TrashError};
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

    #[test]
    fn errors_are_codes() {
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
