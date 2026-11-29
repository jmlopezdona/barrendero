//! Permanent deletion with a walk of its own (D4 of add-folder-deletion): unlike
//! `std::fs::remove_dir_all`, it goes on after an error so that it can say everything that was
//! left (RF-DEL-7).
//!
//! The walk works on **open folders, never on paths** (harden-permanent-delete, D1): each folder
//! is opened relative to the handle of its parent without following links ([`NoFollowFs`]),
//! listed from that handle, and each entry is deleted relative to it. What a folder turns out to
//! be is decided when it is opened, not when its parent was listed: if a subfolder is replaced by
//! a link or a junction meanwhile, the link is deleted and never its target. Another volume is
//! never entered (the volume of each opened folder is compared with the item's).
//!
//! The rules live here, in pure code tested with a fake file system; `sys/` only implements the
//! primitives of each system (`rustix` on macOS, `NtCreateFile` on Windows).

use std::ffi::{OsStr, OsString};
use std::io;
use std::path::{Path, PathBuf};

use super::{DeleteFailure, FailedEntry, MAX_ERRORS, io_failure};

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

/// What an entry is, seen without following links.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AtKind {
    /// A file, or anything that is neither a folder nor a link.
    File,
    Dir,
    /// A symbolic link, a junction or another reparse point that is not followed.
    Link,
    /// Windows: a volume mount point. Never entered nor deleted: another volume.
    Mount,
}

/// One entry of an open folder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AtEntry {
    pub name: OsString,
    pub kind: AtKind,
}

/// What was found when opening an entry as a folder, without following links.
#[derive(Debug)]
pub enum Opened<D> {
    Dir(D),
    /// It is a link (or a junction) now, whatever the listing said.
    Link,
    /// Windows: a volume mount point.
    Mount,
    /// It is a file now.
    NotADir,
}

/// The primitives of the walk: folders opened relative to their parent, never following links
/// (D1). Implemented by `sys/` for each system and, in the tests, by a fake file system that can
/// replace a folder by a link at the exact moment that matters.
pub trait NoFollowFs: Send + Sync {
    /// An open folder.
    type Dir;

    /// Opens the folder at `path` (the folder that holds an item). The path is resolved by the
    /// system; [`Self::real_path`] says where it really led.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if there is nothing there.
    fn open_dir(&self, path: &Path) -> io::Result<Self::Dir>;

    /// Opens `name`, inside `dir`, as a folder, without following it if it is a link.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if it is gone.
    fn open_dir_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<Opened<Self::Dir>>;

    /// What `name`, inside `dir`, is now.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if it is gone.
    fn kind_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<AtKind>;

    /// Appends the entries of `dir` (without `.` and `..`) to `out`.
    ///
    /// # Errors
    ///
    /// Any I/O error reading the folder.
    fn list(&self, dir: &Self::Dir, out: &mut Vec<AtEntry>) -> io::Result<()>;

    /// Deletes the file `name` inside `dir` (on Windows, also when it is read-only: the user
    /// confirmed the whole folder, as File Explorer does).
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if it is already gone.
    fn remove_file_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()>;

    /// Deletes the empty folder `name` inside `dir`.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if it is already gone.
    fn remove_dir_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()>;

    /// Deletes the link `name` inside `dir`, never its target.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if it is already gone.
    fn remove_link_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()>;

    /// The volume `dir` is on.
    ///
    /// # Errors
    ///
    /// Any I/O error.
    fn volume(&self, dir: &Self::Dir) -> io::Result<u64>;

    /// Where `dir` really is, according to its handle.
    ///
    /// # Errors
    ///
    /// Any I/O error.
    fn real_path(&self, dir: &Self::Dir) -> io::Result<PathBuf>;
}

/// The folder that holds an item, already open ([`DeleteFs::open_parent`]). Everything done
/// through it is relative to that handle: the path it was opened with is not used again.
pub trait OpenParent {
    /// Where the folder really is, according to its handle.
    ///
    /// # Errors
    ///
    /// Any I/O error.
    fn real_path(&self) -> io::Result<PathBuf>;

    /// What `name` is now, without following links.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if it is gone.
    fn kind(&self, name: &OsStr) -> io::Result<AtKind>;

    /// The entries of the folder.
    ///
    /// # Errors
    ///
    /// Any I/O error reading it.
    fn list(&self) -> io::Result<Vec<AtEntry>>;

    /// Deletes `name` for good, as the `kind` it was seen as: a file or a link, or a folder with
    /// everything inside that can be deleted. Never follows a link and never enters another
    /// volume. `shown` is its path for the report.
    fn remove(&self, name: &OsStr, kind: AtKind, shown: &Path) -> Removal;
}

/// What deleting needs from the file system, usable behind `&dyn` (D1). Every [`NoFollowFs`] is
/// one.
pub trait DeleteFs: Send + Sync {
    /// Opens the folder at `path`, the one that holds the item to delete.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotFound` if there is nothing there.
    fn open_parent(&self, path: &Path) -> io::Result<Box<dyn OpenParent + '_>>;
}

impl<F: NoFollowFs> DeleteFs for F {
    fn open_parent(&self, path: &Path) -> io::Result<Box<dyn OpenParent + '_>> {
        let dir = self.open_dir(path)?;
        Ok(Box::new(Parent { fs: self, dir }))
    }
}

struct Parent<'a, F: NoFollowFs> {
    fs: &'a F,
    dir: F::Dir,
}

impl<F: NoFollowFs> OpenParent for Parent<'_, F> {
    fn real_path(&self) -> io::Result<PathBuf> {
        self.fs.real_path(&self.dir)
    }

    fn kind(&self, name: &OsStr) -> io::Result<AtKind> {
        self.fs.kind_at(&self.dir, name)
    }

    fn list(&self) -> io::Result<Vec<AtEntry>> {
        let mut entries = Vec::new();
        self.fs.list(&self.dir, &mut entries)?;
        Ok(entries)
    }

    fn remove(&self, name: &OsStr, kind: AtKind, shown: &Path) -> Removal {
        let mut removal = Removal::default();
        match step(self.fs, &self.dir, name, kind) {
            Step::Done(None) => {}
            Step::Done(Some(reason)) => removal.push(shown, reason),
            Step::Enter(opened) => walk(self.fs, &self.dir, name, opened, shown, &mut removal),
        }
        removal
    }
}

/// Deletes the item at `item` for good: a file, or a folder with everything inside that can be
/// deleted. The folder that holds it is opened by path; from there on, everything is relative to
/// that handle. Never follows a link and never enters another volume.
pub fn remove_permanently(fs: &dyn DeleteFs, item: &Path, is_file: bool) -> Removal {
    let (Some(parent), Some(name)) = (item.parent(), item.file_name()) else {
        return Removal::one(
            item,
            DeleteFailure::Failed {
                detail: "not an item inside a folder".to_owned(),
            },
        );
    };
    match fs.open_parent(parent) {
        Ok(parent) => {
            let kind = if is_file { AtKind::File } else { AtKind::Dir };
            parent.remove(name, kind, item)
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => Removal::default(),
        Err(error) => Removal::one(item, io_failure(&error)),
    }
}

/// Already gone counts as removed.
fn gone_ok(result: io::Result<()>) -> Option<DeleteFailure> {
    match result {
        Ok(()) => None,
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => Some(io_failure(&error)),
    }
}

/// What to do with one entry once looked at.
enum Step<D> {
    /// Deleted, already gone, or left with this reason.
    Done(Option<DeleteFailure>),
    /// A real folder, now open: walk into it.
    Enter(D),
}

/// Deletes one entry of `dir` as the `kind` it was seen as, or opens it if it is still a real
/// folder. What it is decides when it is opened, not when it was listed (D1).
fn step<F: NoFollowFs>(fs: &F, dir: &F::Dir, name: &OsStr, kind: AtKind) -> Step<F::Dir> {
    let done = Step::Done;
    match kind {
        AtKind::File => done(gone_ok(fs.remove_file_at(dir, name))),
        AtKind::Link => done(gone_ok(fs.remove_link_at(dir, name))),
        AtKind::Mount => done(Some(DeleteFailure::OtherVolume)),
        AtKind::Dir => match fs.open_dir_at(dir, name) {
            Ok(Opened::Dir(opened)) => Step::Enter(opened),
            Ok(Opened::Link) => done(gone_ok(fs.remove_link_at(dir, name))),
            Ok(Opened::Mount) => done(Some(DeleteFailure::OtherVolume)),
            Ok(Opened::NotADir) => done(gone_ok(fs.remove_file_at(dir, name))),
            Err(error) if error.kind() == io::ErrorKind::NotFound => done(None),
            Err(error) => done(Some(io_failure(&error))),
        },
    }
}

/// One open folder of the walk, with what is left to delete in it.
struct Frame<D> {
    dir: D,
    name: OsString,
    path: PathBuf,
    entries: Vec<AtEntry>,
    /// Something inside could not be deleted: the folder cannot be removed.
    dirty: bool,
}

impl<D> Frame<D> {
    fn new<F: NoFollowFs<Dir = D>>(
        fs: &F,
        dir: D,
        name: OsString,
        path: PathBuf,
        removal: &mut Removal,
    ) -> Self {
        let mut entries = Vec::new();
        let dirty = match fs.list(&dir, &mut entries) {
            Ok(()) => false,
            Err(error) => {
                removal.push(&path, io_failure(&error));
                true
            }
        };
        Self {
            dir,
            name,
            path,
            entries,
            dirty,
        }
    }
}

/// Deletes everything inside `root` (the folder `name` of `parent`, already open) and then the
/// folder itself, in post-order without recursion. Each subfolder is opened relative to its
/// parent's handle without following links (D1).
fn walk<F: NoFollowFs>(
    fs: &F,
    parent: &F::Dir,
    name: &OsStr,
    root: F::Dir,
    shown: &Path,
    removal: &mut Removal,
) {
    let volume = match fs.volume(&root) {
        Ok(volume) => volume,
        Err(error) => {
            removal.push(shown, io_failure(&error));
            return;
        }
    };
    let mut stack = vec![Frame::new(
        fs,
        root,
        name.to_owned(),
        shown.to_path_buf(),
        removal,
    )];
    while let Some(top) = stack.last_mut() {
        let Some(entry) = top.entries.pop() else {
            // Everything inside was tried: the folder goes, unless something is left.
            let Frame {
                dir,
                name,
                path,
                dirty,
                ..
            } = stack
                .pop()
                .unwrap_or_else(|| unreachable!("the top was just seen"));
            // Closed before removing it (Windows does not delete a folder that is open).
            drop(dir);
            let failure = if dirty {
                None
            } else {
                let holder = stack.last().map_or(parent, |up| &up.dir);
                gone_ok(fs.remove_dir_at(holder, &name))
            };
            if let Some(reason) = &failure {
                removal.push(&path, reason.clone());
            }
            if (dirty || failure.is_some())
                && let Some(up) = stack.last_mut()
            {
                up.dirty = true;
            }
            continue;
        };
        let path = top.path.join(&entry.name);
        let failure = match step(fs, &top.dir, &entry.name, entry.kind) {
            Step::Done(failure) => failure,
            Step::Enter(opened) => match fs.volume(&opened) {
                Ok(v) if v == volume => {
                    let frame = Frame::new(fs, opened, entry.name, path, removal);
                    stack.push(frame);
                    continue;
                }
                Ok(_) => Some(DeleteFailure::OtherVolume),
                Err(error) => Some(io_failure(&error)),
            },
        };
        if let Some(reason) = failure {
            removal.push(&path, reason);
            if let Some(top) = stack.last_mut() {
                top.dirty = true;
            }
        }
    }
}
