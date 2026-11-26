//! Permanent deletion with a walk of its own (D4): unlike `std::fs::remove_dir_all`, it goes on
//! after an error so that it can say everything that was left (RF-DEL-7). It lists with the
//! scanner's [`DirSource`], which never follows links, junctions or mount points: a link is
//! deleted as a link, never its target, and another volume is never entered.

use std::collections::HashSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use super::{DeleteFailure, FailedEntry, MAX_ERRORS, io_failure};
use crate::scanner::{DirSource, EntryKind, RawEntry};

/// What a permanent deletion could not delete.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Removal {
    /// Every error, counted.
    pub error_count: u32,
    /// The first [`MAX_ERRORS`].
    pub errors: Vec<FailedEntry>,
}

impl Removal {
    /// One error on `path`.
    pub(crate) fn one(path: &Path, reason: DeleteFailure) -> Self {
        let mut removal = Self::default();
        removal.push(path, reason);
        removal
    }

    fn push(&mut self, path: &Path, reason: DeleteFailure) {
        self.error_count = self.error_count.saturating_add(1);
        if self.errors.len() < MAX_ERRORS {
            self.errors.push(FailedEntry {
                path: path.to_string_lossy().into_owned(),
                reason,
            });
        }
    }
}

/// Deletes `item` for good: a file, or a folder with everything inside that can be deleted.
/// Never follows a link and never enters another volume.
pub fn remove_permanently(source: &dyn DirSource, item: &Path, is_file: bool) -> Removal {
    let mut walk = Walk {
        item,
        removal: Removal::default(),
        dirty: HashSet::new(),
    };
    if is_file {
        if let Err(error) = remove_file(item) {
            walk.fail(item, io_failure(&error));
        }
        return walk.removal;
    }
    let volume = match source.dir_volume(item) {
        Ok(volume) => volume,
        Err(error) => {
            walk.fail(item, io_failure(&error));
            return walk.removal;
        }
    };
    // Post-order without recursion: a folder is removed after everything inside it.
    let mut stack = vec![(item.to_path_buf(), false)];
    let mut entries = Vec::new();
    while let Some((dir, listed)) = stack.pop() {
        if listed {
            // A folder with something left inside cannot be removed: its errors are enough.
            if !walk.dirty.contains(&dir)
                && let Err(error) = remove_dir(&dir)
            {
                walk.fail(&dir, io_failure(&error));
            }
            continue;
        }
        stack.push((dir.clone(), true));
        entries.clear();
        match source.read_dir(&dir, &mut entries) {
            Ok(()) => {}
            // Gone meanwhile: nothing left to delete there.
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                stack.pop();
                continue;
            }
            Err(error) => {
                walk.fail(&dir, io_failure(&error));
                continue;
            }
        }
        for RawEntry {
            name,
            kind,
            volume: entry_volume,
            ..
        } in entries.drain(..)
        {
            let path = dir.join(&name);
            match kind {
                EntryKind::Dir if entry_volume.is_some_and(|v| v != volume) => {
                    walk.fail(&path, DeleteFailure::OtherVolume);
                }
                EntryKind::Dir => stack.push((path, false)),
                EntryKind::Link => walk.remove_link(&path),
                EntryKind::File | EntryKind::Other => {
                    if let Err(error) = remove_file(&path) {
                        walk.fail(&path, io_failure(&error));
                    }
                }
            }
        }
    }
    walk.removal
}

struct Walk<'a> {
    item: &'a Path,
    removal: Removal,
    /// Folders with something left inside.
    dirty: HashSet<PathBuf>,
}

impl Walk<'_> {
    /// Records an error on `path` and marks every folder above it, up to the item, as dirty.
    fn fail(&mut self, path: &Path, reason: DeleteFailure) {
        self.removal.push(path, reason);
        let mut current = path.parent();
        while let Some(dir) = current {
            if !dir.starts_with(self.item) || !self.dirty.insert(dir.to_path_buf()) {
                break;
            }
            current = dir.parent();
        }
    }

    /// Deletes a link itself. On Windows a link to a folder or a junction is a directory entry
    /// (`remove_dir` takes it away without touching its target), and a volume mount point is
    /// left alone.
    fn remove_link(&mut self, path: &Path) {
        #[cfg(windows)]
        if fs::read_link(path).is_ok_and(|target| is_volume(&target)) {
            self.fail(path, DeleteFailure::OtherVolume);
            return;
        }
        let result = fs::remove_file(path).or_else(|_| fs::remove_dir(path));
        if let Err(error) = result.or_else(|e| match e.kind() {
            io::ErrorKind::NotFound => Ok(()),
            _ => Err(e),
        }) {
            self.fail(path, io_failure(&error));
        }
    }
}

/// Whether a reparse point targets a whole volume (`\\?\Volume{…}\`): a volume mount point.
#[cfg(windows)]
fn is_volume(target: &Path) -> bool {
    let text = target.to_string_lossy();
    let text = text.trim_start_matches(r"\\?\").trim_start_matches(r"\??\");
    text.len() >= 7 && text[..7].eq_ignore_ascii_case("Volume{")
}

/// `fs::remove_file`; on Windows, a read-only file is made writable and tried again: the user
/// confirmed the whole folder, as File Explorer does (D4).
fn remove_file(path: &Path) -> io::Result<()> {
    retry_read_only(path, |p| fs::remove_file(p))
}

/// `fs::remove_dir`, with the same retry as [`remove_file`].
fn remove_dir(path: &Path) -> io::Result<()> {
    retry_read_only(path, |p| fs::remove_dir(p))
}

/// Removes `path` with `remove`; already gone counts as removed.
fn retry_read_only(path: &Path, remove: fn(&Path) -> io::Result<()>) -> io::Result<()> {
    match remove(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        #[cfg(windows)]
        Err(error) if error.kind() == io::ErrorKind::PermissionDenied => {
            let Ok(meta) = fs::symlink_metadata(path) else {
                return Err(error);
            };
            let mut permissions = meta.permissions();
            if !permissions.readonly() {
                return Err(error);
            }
            // Only on Windows, where it clears FILE_ATTRIBUTE_READONLY.
            #[allow(clippy::permissions_set_readonly_false)]
            permissions.set_readonly(false);
            fs::set_permissions(path, permissions)?;
            remove(path)
        }
        result => result,
    }
}
