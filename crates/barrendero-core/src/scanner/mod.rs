//! Disk scan: walks a folder in parallel, read-only, and builds the tree of folder sizes
//! (RF-SCN-1, 5, 6, 7, 9).
//!
//! - `sys`: reads one directory with the OS API ([`DirSource`]); nothing else.
//! - `walk`: the parallel walk, pure and tested with synthetic directories of both OSes.

pub mod largest;
mod sys;
mod walk;

use std::ffi::OsString;
use std::fmt;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::time::Duration;

pub use sys::OsDirSource;
pub use walk::WalkScanner;

use crate::tree::Tree;

/// What a directory entry is, as far as the scan cares.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryKind {
    /// A directory to walk (if it is on the same volume).
    Dir,
    /// A regular file.
    File,
    /// A symbolic link, junction or mount point: never followed, never counted, not a node.
    Link,
    /// Anything else (sockets, pipes, devices): counted as a loose file.
    Other,
}

/// One entry of a directory, as the OS reports it, without following links.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RawEntry {
    pub name: OsString,
    pub kind: EntryKind,
    /// Allocated size on disk; 0 for directories and links.
    pub disk_bytes: u64,
    /// Volume the entry is on, when the OS listing says so (`None`: same as its directory).
    pub volume: Option<u64>,
    /// Identity of a file that may have other hard links, to count it only once.
    pub file_id: Option<u128>,
}

/// Where the scan reads directories from: the real file system ([`OsDirSource`]) or, in tests,
/// a synthetic tree.
pub trait DirSource: Send + Sync {
    /// Volume id of a directory, or an error if it does not exist or is not a directory.
    ///
    /// # Errors
    ///
    /// Any I/O error; `NotADirectory` if `path` is not a directory.
    fn dir_volume(&self, path: &Path) -> io::Result<u64>;

    /// Appends the entries of one directory (without `.` and `..`) to `entries`. Never
    /// recurses and never follows links.
    ///
    /// # Errors
    ///
    /// Any I/O error opening or reading the directory.
    fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()>;
}

/// Files at least this big on disk are nodes of their own by default (RF-SCN-9): 1 GB.
pub const DEFAULT_LARGE_FILE_THRESHOLD: u64 = 1_000_000_000;

/// How to scan.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScanOptions {
    /// Files whose size on disk is equal to or greater than this are nodes of their own.
    pub large_file_threshold: u64,
}

impl Default for ScanOptions {
    fn default() -> Self {
        Self {
            large_file_threshold: DEFAULT_LARGE_FILE_THRESHOLD,
        }
    }
}

/// The scan could not start. Errors below the root never abort the scan (RF-SCN-7).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScanError {
    NotFound(PathBuf),
    NotADirectory(PathBuf),
    Unreadable(PathBuf),
}

impl fmt::Display for ScanError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotFound(path) => write!(f, "{} does not exist", path.display()),
            Self::NotADirectory(path) => write!(f, "{} is not a folder", path.display()),
            Self::Unreadable(path) => write!(f, "{} cannot be read", path.display()),
        }
    }
}

impl std::error::Error for ScanError {}

/// A folder among the largest found so far, with its size counted so far (RF-SCN-3).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LiveFolder {
    pub path: PathBuf,
    pub bytes: u64,
}

/// How many unreadable folders are reported by path in the progress of one scan; the rest are
/// only counted. The full list is [`Tree::unreadable`].
pub const MAX_REPORTED_UNREADABLE: usize = 200;

/// How far the scan has got (RF-SCN-2, 3, 7).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Progress {
    /// Size on disk counted so far.
    pub bytes: u64,
    pub files: u64,
    pub dirs: u64,
    /// The folder being read.
    pub current_path: PathBuf,
    /// Time since the scan started.
    pub elapsed: Duration,
    /// The largest folders so far ([`largest`]), largest first. In the last report, with
    /// the totals of the resulting tree.
    pub largest: Vec<LiveFolder>,
    /// Unreadable folders found since the previous report (each one is reported once; at
    /// most [`MAX_REPORTED_UNREADABLE`] per scan).
    pub new_unreadable: Vec<PathBuf>,
    /// Unreadable folders found so far, reported by path or not.
    pub unreadable: u64,
    /// `true` only in the last report, whose totals are those of the resulting tree.
    pub done: bool,
}

/// Receives the progress of a scan, at most 10 times per second and once more at the end.
/// Called from a thread of its own: it never blocks the walk, but should return quickly.
pub trait ProgressSink: Sync {
    fn progress(&self, progress: &Progress);
}

/// A sink that ignores the progress.
#[derive(Debug, Default, Clone, Copy)]
pub struct NoProgress;

impl ProgressSink for NoProgress {
    fn progress(&self, _: &Progress) {}
}

impl<F: Fn(&Progress) + Sync> ProgressSink for F {
    fn progress(&self, progress: &Progress) {
        self(progress);
    }
}

/// A way of scanning a folder into a [`Tree`]. Today, [`WalkScanner`]; later, reading the NTFS
/// MFT (RF-SCN-8).
pub trait Scanner {
    /// Scans `root`, read-only. When `cancel` becomes `true`, stops within a second and returns
    /// what was counted, with [`Tree::is_complete`] `false`.
    ///
    /// # Errors
    ///
    /// Only if `root` does not exist, is not a folder or cannot be read.
    fn scan(
        &self,
        root: &Path,
        options: &ScanOptions,
        sink: &dyn ProgressSink,
        cancel: &AtomicBool,
    ) -> Result<Tree, ScanError>;
}

/// Scans `root` on the real file system. See [`Scanner::scan`].
///
/// # Errors
///
/// Only if `root` does not exist, is not a folder or cannot be read.
pub fn scan(
    root: &Path,
    options: &ScanOptions,
    sink: &dyn ProgressSink,
    cancel: &AtomicBool,
) -> Result<Tree, ScanError> {
    WalkScanner::new(OsDirSource::new()).scan(root, options, sink, cancel)
}
