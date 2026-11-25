//! macOS (and any Unix): `readdir` plus `lstat` per entry through `std`. Size on disk is
//! `st_blocks * 512`; identity is `(st_dev, st_ino)`, reported only when `st_nlink > 1`.

use std::io;
use std::os::unix::fs::MetadataExt;
use std::path::Path;

use crate::scanner::{DirSource, EntryKind, RawEntry};

/// Reads directories from the real file system.
#[derive(Debug, Default, Clone, Copy)]
pub struct OsDirSource;

impl OsDirSource {
    pub fn new() -> Self {
        Self
    }
}

impl DirSource for OsDirSource {
    fn dir_volume(&self, path: &Path) -> io::Result<u64> {
        let metadata = std::fs::symlink_metadata(path)?;
        if metadata.is_dir() {
            Ok(metadata.dev())
        } else {
            Err(io::Error::new(
                io::ErrorKind::NotADirectory,
                "not a directory",
            ))
        }
    }

    fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()> {
        for entry in std::fs::read_dir(path)? {
            let Ok(entry) = entry else { continue };
            // `DirEntry::metadata` is an `lstat`: links are never followed.
            // Gone since the directory was read, or unreadable: nothing to count.
            let Ok(metadata) = entry.metadata() else {
                continue;
            };
            let file_type = metadata.file_type();
            let kind = if file_type.is_symlink() {
                EntryKind::Link
            } else if file_type.is_dir() {
                EntryKind::Dir
            } else if file_type.is_file() {
                EntryKind::File
            } else {
                EntryKind::Other
            };
            let counts_bytes = matches!(kind, EntryKind::File | EntryKind::Other);
            entries.push(RawEntry {
                name: entry.file_name(),
                kind,
                disk_bytes: if counts_bytes {
                    metadata.blocks() * 512
                } else {
                    0
                },
                volume: Some(metadata.dev()),
                file_id: (kind == EntryKind::File && metadata.nlink() > 1)
                    .then(|| (u128::from(metadata.dev()) << 64) | u128::from(metadata.ino())),
            });
        }
        Ok(())
    }
}
