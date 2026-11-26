//! Deleting folders and large files of a scanned tree (RF-DEL-3, 4, 7, 9; add-folder-deletion).
//!
//! The path through here is always the same, for the app and the CLI:
//!
//! 1. [`plan`] checks the whole request before touching anything (D6): every node exists, none
//!    is protected (by the tree's marks and by the guard on its real path), none has a name
//!    that could not be read. One failure refuses the whole request.
//! 2. [`execute`] deletes item by item (D5): the guard again right before each one, then the
//!    Trash ([`TrashBin`], never a permanent deletion) or the permanent walk
//!    ([`remove_permanently`]); after an error the path is looked at again and, if part of it
//!    is still there, only that is scanned again.
//! 3. [`apply`] brings the tree up to date without scanning the disk ([`Tree::remove`] or
//!    [`Tree::replace_contents`]).
//!
//! A deletion to the Trash can be undone ([`undo`], add-undo-delete): [`undo_record`] keeps where
//! each item went, [`undo`] moves them back without ever overwriting, and [`apply_undo`] puts them
//! back in the tree ([`Tree::restore`]).
//!
//! The Trash of a whole drive is measured and emptied in [`trash_bin`] (add-empty-trash).

mod permanent;
mod sys;
#[cfg(test)]
mod tests;
mod trash_bin;
mod undo;

use std::collections::HashSet;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;

use serde::{Deserialize, Serialize};

pub use permanent::{Removal, remove_permanently};
pub use sys::SystemTrash;
pub use trash_bin::{
    DriveTrashes, EmptyError, EmptyOutcome, FolderCheck, SystemTrashes, TrashDirFacts, TrashEnv,
    TrashLocation, TrashState, check_folder, empty_folder, judge_trash_dir, measure_folder,
    trash_location,
};
pub use undo::{
    RestoreError, UndoFailure, UndoItem, UndoOutcome, UndoRecord, UndoneItem, apply_undo, undo,
    undo_record,
};

use crate::protected::{ProtectedNodes, Protection, Protector};
use crate::scanner::{self, DirSource, NoProgress, ScanOptions};
use crate::tree::{Flags, NodeId, Tree};

/// How to delete. There is no default in the backend: the Trash is the option the
/// confirmation dialog selects first (2.3b).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub enum DeleteMode {
    /// Move to the Trash (Recycle Bin on Windows). Never deletes permanently.
    Trash,
    /// Delete for good, freeing the space at once.
    Permanent,
}

/// Why an item, or something inside it, was not deleted. A code, not a text: the UI says it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum DeleteFailure {
    /// The drive has no Trash (or it is turned off, or the item does not fit): nothing was
    /// touched.
    NoTrash,
    /// The path is a different kind of thing than in the scan (a folder that is now a file, or
    /// a link).
    Changed,
    /// A file is open in another program.
    InUse,
    /// The system does not let Barrendero delete it.
    PermissionDenied,
    /// Another volume is mounted there: it was left alone.
    OtherVolume,
    /// The guard refused it right before deleting.
    Protected { protection: Protection },
    /// Anything else, with the system's own message (shown as it comes).
    Failed { detail: String },
}

/// A file or folder that could not be deleted, with its full path.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct FailedEntry {
    pub path: String,
    pub reason: DeleteFailure,
}

/// At most this many [`FailedEntry`] are kept per item; the rest are only counted.
pub const MAX_ERRORS: usize = 20;

/// What happened to one item (D5).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum Outcome {
    /// Deleted whole: `bytes` were freed (or moved to the Trash).
    Deleted {
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        bytes: u64,
    },
    /// It was no longer on the disk: taken out of the tree, not counted as freed.
    Gone {
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        bytes: u64,
    },
    /// Only part of it was deleted (RF-DEL-7).
    #[serde(rename_all = "camelCase")]
    Partial {
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        freed_bytes: u64,
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        remaining_bytes: u64,
        error_count: u32,
        /// The first [`MAX_ERRORS`] errors.
        errors: Vec<FailedEntry>,
    },
    /// Nothing was deleted.
    Failed { reason: DeleteFailure },
}

impl Outcome {
    /// Bytes this outcome freed or moved to the Trash.
    pub fn freed_bytes(&self) -> u64 {
        match *self {
            Self::Deleted { bytes } => bytes,
            Self::Partial { freed_bytes, .. } => freed_bytes,
            Self::Gone { .. } | Self::Failed { .. } => 0,
        }
    }
}

/// One item of a deletion and what happened to it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct DeletedItem {
    pub node: NodeId,
    pub name: String,
    /// Full path on disk.
    pub path: String,
    pub outcome: Outcome,
}

/// Why a whole request is refused before touching the disk (D6).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum PlanError {
    /// No nodes to delete.
    Empty,
    /// The node is not in the tree, or was already deleted.
    NoSuchNode { node: NodeId },
    /// The node is protected (RF-PRT-1, 2), including the scanned root.
    Protected {
        node: NodeId,
        protection: Protection,
    },
    /// The name of the node, or of a folder above it, was not valid Unicode: the path of the
    /// tree is not the real one.
    UnreadableName { node: NodeId },
}

/// One item to delete, with what the tree knows about it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlanItem {
    pub node: NodeId,
    pub name: String,
    pub path: PathBuf,
    pub is_file: bool,
    /// Size on disk according to the tree.
    pub bytes: u64,
}

/// Checks the whole request against the tree, the protected nodes and the guard, before
/// anything is touched (D6). Nodes inside another node of the request are dropped (deleting
/// the outer one deletes them); the rest keep the order of the request.
///
/// # Errors
///
/// The first [`PlanError`] found; nothing is touched.
pub fn plan(
    tree: &Tree,
    protected: &ProtectedNodes,
    protector: &Protector,
    nodes: &[NodeId],
) -> Result<Vec<PlanItem>, PlanError> {
    if nodes.is_empty() {
        return Err(PlanError::Empty);
    }
    if let Some(&node) = nodes.iter().find(|&&node| !tree.contains(node)) {
        return Err(PlanError::NoSuchNode { node });
    }
    let requested: HashSet<NodeId> = nodes.iter().copied().collect();
    let mut seen = HashSet::new();
    let mut items = Vec::new();
    for &node in nodes {
        let inside_another = std::iter::successors(tree.parent(node), |&n| tree.parent(n))
            .any(|ancestor| requested.contains(&ancestor));
        if inside_another || !seen.insert(node) {
            continue;
        }
        if std::iter::successors(Some(node), |&n| tree.parent(n))
            .any(|n| tree.flags(n).contains(Flags::LOSSY_NAME))
        {
            return Err(PlanError::UnreadableName { node });
        }
        let path = tree.path(node);
        if protected.is_protected(tree, node) {
            let protection = protector.check(&path).unwrap_or(Protection::Itself);
            return Err(PlanError::Protected { node, protection });
        }
        if let Err(error) = protector.guard(&path) {
            return Err(PlanError::Protected {
                node,
                protection: error.protection,
            });
        }
        let info = tree.node(node);
        items.push(PlanItem {
            node,
            name: info.name.to_owned(),
            path,
            is_file: info.flags.contains(Flags::FILE),
            bytes: info.total_bytes,
        });
    }
    Ok(items)
}

/// What the Trash of the system said (only the codes the UI tells apart).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TrashError {
    /// No Trash for that item: nothing was touched.
    NoTrash,
    InUse,
    PermissionDenied,
    Other(String),
}

/// Moves items to the Trash. [`SystemTrash`] in the app; a fake one in the tests, so that they
/// never fill the user's Trash.
pub trait TrashBin: Send + Sync {
    /// Moves `path` to the Trash of its volume, never deleting it for good. Returns where it is
    /// now in the Trash, when the system says (for undoing, add-undo-delete).
    ///
    /// # Errors
    ///
    /// [`TrashError::NoTrash`] if it would not go to a Trash, without touching it.
    fn trash(&self, path: &Path) -> Result<Option<PathBuf>, TrashError>;

    /// Moves `from`, an item in the Trash, back to `to`, its original path. It never overwrites
    /// nor merges with anything at `to`, and never deletes anything.
    ///
    /// # Errors
    ///
    /// [`RestoreError::Occupied`] if something is at `to`; the others with the system's reason.
    /// Nothing is touched then.
    fn restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError>;
}

/// What a deletion does to the tree, applied later with [`apply`].
#[derive(Debug, Clone)]
pub enum TreeChange {
    /// Nothing changed for this item.
    None,
    /// The item is gone: [`Tree::remove`]. `trashed_at`: where it is now in the Trash, when it
    /// went there whole and the system said where (to undo it).
    Remove { trashed_at: Option<PathBuf> },
    /// Part of it is left: [`Tree::replace_contents`] with a new scan of its path.
    Replace(Box<Tree>),
}

/// Everything [`execute`] needs besides the items.
#[derive(Clone, Copy)]
pub struct Context<'a> {
    pub mode: DeleteMode,
    pub protector: &'a Protector,
    pub trash: &'a dyn TrashBin,
    pub source: &'a dyn DirSource,
    /// The options of the scan, to scan again what is left after a partial deletion.
    pub options: &'a ScanOptions,
}

impl std::fmt::Debug for Context<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Context")
            .field("mode", &self.mode)
            .finish_non_exhaustive()
    }
}

/// Deletes the items one by one and calls `progress(done, total, bytes)` after each one, with
/// the bytes of the items done so far according to the tree.
pub fn execute(
    items: &[PlanItem],
    ctx: Context<'_>,
    mut progress: impl FnMut(usize, usize, u64),
) -> Vec<(DeletedItem, TreeChange)> {
    let mut done_bytes = 0;
    items
        .iter()
        .enumerate()
        .map(|(index, item)| {
            let (outcome, change) = delete_item(item, ctx);
            done_bytes += item.bytes;
            progress(index + 1, items.len(), done_bytes);
            let deleted = DeletedItem {
                node: item.node,
                name: item.name.clone(),
                path: item.path.to_string_lossy().into_owned(),
                outcome,
            };
            (deleted, change)
        })
        .collect()
}

/// Brings `tree` up to date with what [`execute`] did, without scanning the disk. Returns the
/// unreadable folders the tree no longer lists, for [`undo_record`].
pub fn apply(tree: &mut Tree, results: &[(DeletedItem, TreeChange)]) -> Vec<NodeId> {
    let before = tree.unreadable().to_vec();
    for (item, change) in results {
        match change {
            TreeChange::None => {}
            TreeChange::Remove { .. } => {
                tree.remove(item.node);
            }
            TreeChange::Replace(fresh) => {
                tree.replace_contents(item.node, fresh);
            }
        }
    }
    before
        .into_iter()
        .filter(|n| !tree.unreadable().contains(n))
        .collect()
}

/// Deletes one item (D5, D6).
fn delete_item(item: &PlanItem, ctx: Context<'_>) -> (Outcome, TreeChange) {
    let failed = |reason| (Outcome::Failed { reason }, TreeChange::None);
    if let Err(error) = ctx.protector.guard(&item.path) {
        return failed(DeleteFailure::Protected {
            protection: error.protection,
        });
    }
    match std::fs::symlink_metadata(&item.path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return (
                Outcome::Gone { bytes: item.bytes },
                TreeChange::Remove { trashed_at: None },
            );
        }
        Ok(meta) if meta.file_type().is_symlink() || meta.is_dir() == item.is_file => {
            return failed(DeleteFailure::Changed);
        }
        _ => {}
    }
    let mut trashed_at = None;
    let errors = match ctx.mode {
        DeleteMode::Trash => match ctx.trash.trash(&item.path) {
            Ok(at) => {
                trashed_at = at;
                Removal::default()
            }
            Err(TrashError::NoTrash) => return failed(DeleteFailure::NoTrash),
            Err(error) => Removal::one(&item.path, trash_failure(error)),
        },
        DeleteMode::Permanent => remove_permanently(ctx.source, &item.path, item.is_file),
    };
    if !exists(&item.path) {
        return (
            Outcome::Deleted { bytes: item.bytes },
            TreeChange::Remove { trashed_at },
        );
    }
    let reason = errors.errors.first().map_or_else(
        || DeleteFailure::Failed {
            detail: "still on the disk".to_owned(),
        },
        |first| first.reason.clone(),
    );
    if item.is_file {
        return failed(reason);
    }
    let fresh = scanner::scan(
        &item.path,
        ctx.options,
        &NoProgress,
        &AtomicBool::new(false),
    );
    match fresh {
        Ok(fresh) if fresh.total_bytes(fresh.root()) < item.bytes => {
            let remaining_bytes = fresh.total_bytes(fresh.root());
            (
                Outcome::Partial {
                    freed_bytes: item.bytes - remaining_bytes,
                    remaining_bytes,
                    error_count: errors.error_count.max(1),
                    errors: errors.errors,
                },
                TreeChange::Replace(Box::new(fresh)),
            )
        }
        _ => failed(reason),
    }
}

/// Whether something is at `path`, without following a final link.
fn exists(path: &Path) -> bool {
    !matches!(std::fs::symlink_metadata(path), Err(e) if e.kind() == io::ErrorKind::NotFound)
}

fn trash_failure(error: TrashError) -> DeleteFailure {
    match error {
        TrashError::NoTrash => DeleteFailure::NoTrash,
        TrashError::InUse => DeleteFailure::InUse,
        TrashError::PermissionDenied => DeleteFailure::PermissionDenied,
        TrashError::Other(detail) => DeleteFailure::Failed { detail },
    }
}

/// The code of an I/O error while deleting.
pub(crate) fn io_failure(error: &io::Error) -> DeleteFailure {
    // Windows: ERROR_SHARING_VIOLATION (32), ERROR_LOCK_VIOLATION (33).
    #[cfg(windows)]
    let in_use = matches!(error.raw_os_error(), Some(32 | 33));
    // macOS: EBUSY (16), ETXTBSY (26).
    #[cfg(unix)]
    let in_use = matches!(error.raw_os_error(), Some(16 | 26));
    if in_use || error.kind() == io::ErrorKind::ResourceBusy {
        DeleteFailure::InUse
    } else if error.kind() == io::ErrorKind::PermissionDenied {
        DeleteFailure::PermissionDenied
    } else {
        DeleteFailure::Failed {
            detail: error.to_string(),
        }
    }
}
