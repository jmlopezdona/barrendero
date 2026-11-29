//! Undoing a deletion to the Trash (RF-DEL-6; add-undo-delete, D1–D3).
//!
//! [`undo_record`] keeps, after a deletion to the Trash, where each item went. [`undo`] moves them
//! back to their place, never overwriting nor deleting anything: an item that cannot go back stays
//! in the Trash, untouched, with its reason. [`apply_undo`] puts what came back into the tree again
//! ([`Tree::restore`]), without scanning the disk.

use std::io;
use std::path::{Path, PathBuf};

use serde::Serialize;

use super::{DeleteMode, DeletedItem, Outcome, TrashBin, TreeChange};
use crate::kind::Os;
use crate::protected::normalize;
use crate::tree::{NodeId, Tree};

/// What the Trash of the system said when moving an item back.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RestoreError {
    /// Something is already at the original path: it was not touched.
    Occupied,
    /// The item is no longer in the Trash (emptied, or moved by someone else).
    NotInTrash,
    /// The folder the item was in no longer exists.
    ParentGone,
    InUse,
    PermissionDenied,
    Other(String),
}

/// Why an item was not restored. A code, not a text: the UI says it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum UndoFailure {
    /// Something with that name is already in its place. It stays in the Trash.
    Occupied,
    /// It is no longer in the Trash.
    NotInTrash,
    /// The folder it was in no longer exists. It stays in the Trash.
    ParentGone,
    InUse,
    PermissionDenied,
    /// Anything else, with the system's own message.
    Failed {
        detail: String,
    },
}

/// What happened to one item when undoing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum UndoOutcome {
    /// Back in its place, with the `bytes` it had in the tree.
    Restored {
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        bytes: u64,
    },
    /// Still in the Trash (or no longer anywhere Barrendero knows).
    Failed { reason: UndoFailure },
}

/// One item of an undo and what happened to it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct UndoneItem {
    pub node: NodeId,
    pub name: String,
    /// Original full path on disk.
    pub path: String,
    pub outcome: UndoOutcome,
}

/// One item moved to the Trash whole, and where it went.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UndoItem {
    pub node: NodeId,
    pub name: String,
    /// Where it was.
    pub path: PathBuf,
    /// The real path of the folder it was in, as checked when it was moved: undoing never puts
    /// it back anywhere else (harden-permanent-delete, D5).
    pub real_parent: PathBuf,
    /// Where it is in the Trash.
    pub trashed_at: PathBuf,
    /// Its size in the tree.
    pub bytes: u64,
}

/// What a deletion to the Trash needs to be undone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UndoRecord {
    pub items: Vec<UndoItem>,
    /// The unreadable folders the tree forgot when the items were removed ([`super::apply`]).
    pub unreadable: Vec<NodeId>,
}

/// The record to undo a deletion (D2), or `None` if it cannot be undone: a permanent deletion,
/// nothing moved, an item moved only in part, or an item moved whole whose place in the Trash the
/// system did not give. Items that were already gone are left out (nothing was moved).
pub fn undo_record(
    mode: DeleteMode,
    results: &[(DeletedItem, TreeChange)],
    unreadable: Vec<NodeId>,
) -> Option<UndoRecord> {
    if mode != DeleteMode::Trash {
        return None;
    }
    let mut items = Vec::new();
    for (item, change) in results {
        match (&item.outcome, change) {
            (
                Outcome::Deleted { bytes },
                TreeChange::Remove {
                    trashed_at,
                    real_path,
                },
            ) => {
                items.push(UndoItem {
                    node: item.node,
                    name: item.name.clone(),
                    path: PathBuf::from(&item.path),
                    real_parent: real_path.as_deref().and_then(Path::parent)?.to_path_buf(),
                    trashed_at: trashed_at.clone()?,
                    bytes: *bytes,
                });
            }
            (Outcome::Partial { .. }, _) => return None,
            _ => {}
        }
    }
    (!items.is_empty()).then_some(UndoRecord { items, unreadable })
}

/// Moves each item of `record` back from the Trash (D1, D3), in order, and says what happened to
/// each one. It touches the disk, not the tree: see [`apply_undo`].
pub fn undo(record: &UndoRecord, trash: &dyn TrashBin) -> Vec<UndoneItem> {
    record
        .items
        .iter()
        .map(|item| UndoneItem {
            node: item.node,
            name: item.name.clone(),
            path: item.path.to_string_lossy().into_owned(),
            outcome: match restore_item(item, trash) {
                Ok(()) => UndoOutcome::Restored { bytes: item.bytes },
                Err(reason) => UndoOutcome::Failed { reason },
            },
        })
        .collect()
}

/// Puts back in `tree` what [`undo`] restored, without scanning the disk. Returns the bytes put
/// back.
pub fn apply_undo(tree: &mut Tree, record: &UndoRecord, results: &[UndoneItem]) -> u64 {
    results
        .iter()
        .filter_map(|item| match item.outcome {
            UndoOutcome::Restored { .. } => tree.restore(item.node, &record.unreadable),
            UndoOutcome::Failed { .. } => None,
        })
        .map(|restored| restored.bytes)
        .sum()
}

/// Checks first, to give the exact reason; the system's move is still what guarantees nothing is
/// overwritten (something may appear between the check and the move).
fn restore_item(item: &UndoItem, trash: &dyn TrashBin) -> Result<(), UndoFailure> {
    if !exists(&item.trashed_at) {
        return Err(UndoFailure::NotInTrash);
    }
    let Some(target) = checked_target(item) else {
        return Err(UndoFailure::ParentGone);
    };
    if exists(&target) {
        return Err(UndoFailure::Occupied);
    }
    trash
        .restore(&item.trashed_at, &target)
        .map_err(|error| match error {
            RestoreError::Occupied => UndoFailure::Occupied,
            RestoreError::NotInTrash => UndoFailure::NotInTrash,
            RestoreError::ParentGone => UndoFailure::ParentGone,
            RestoreError::InUse => UndoFailure::InUse,
            RestoreError::PermissionDenied => UndoFailure::PermissionDenied,
            RestoreError::Other(detail) => UndoFailure::Failed { detail },
        })?;
    if exists(&target) {
        Ok(())
    } else {
        Err(UndoFailure::Failed {
            detail: "not back in its place".to_owned(),
        })
    }
}

/// Where to put the item back: its folder must still be a real folder (not a link nor a
/// junction) whose real path is the one it was moved from (D5). For the user, a folder that leads
/// somewhere else is a folder that no longer exists.
fn checked_target(item: &UndoItem) -> Option<PathBuf> {
    let parent = item.path.parent()?;
    let name = item.path.file_name()?;
    let meta = std::fs::symlink_metadata(parent).ok()?;
    if meta.file_type().is_symlink() || !meta.is_dir() {
        return None;
    }
    let real = std::fs::canonicalize(parent).ok()?;
    let os = Os::current();
    (normalize(os, &real) == normalize(os, &item.real_parent)).then(|| real.join(name))
}

/// Whether something is at `path`, without following a final link.
fn exists(path: &Path) -> bool {
    !matches!(std::fs::symlink_metadata(path), Err(e) if e.kind() == io::ErrorKind::NotFound)
}
