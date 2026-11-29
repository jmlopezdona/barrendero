//! Windows: each directory is opened once and read in batches with
//! `GetFileInformationByHandleEx(FileIdExtdDirectoryInfo)`, which returns, for every entry, the
//! allocated size, the attributes, the reparse tag and the 128-bit `FileId` without opening the
//! files. File systems without file ids (FAT32, exFAT) fall back to `FileFullDirectoryInfo`.
//!
//! The batch reading ([`read_handle`]) is apart from opening the folder, so that the permanent
//! deletion reads folders it opened itself without following links (harden-permanent-delete).
#![allow(unsafe_code)]

use std::ffi::OsString;
use std::io;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use windows::Win32::Foundation::{
    CloseHandle, ERROR_INVALID_PARAMETER, ERROR_NO_MORE_FILES, HANDLE,
};
use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_REPARSE_POINT,
    FILE_FLAG_BACKUP_SEMANTICS, FILE_FULL_DIR_INFO, FILE_ID_EXTD_DIR_INFO,
    FILE_INFO_BY_HANDLE_CLASS, FILE_LIST_DIRECTORY, FILE_SHARE_DELETE, FILE_SHARE_READ,
    FILE_SHARE_WRITE, FileFullDirectoryInfo, FileIdExtdDirectoryInfo, GetFileInformationByHandleEx,
    OPEN_EXISTING,
};
use windows::core::PCWSTR;

use crate::scanner::{DirSource, EntryKind, RawEntry};

// Reparse tags (winnt.h). Cloud files (OneDrive and other sync providers) use
// `IO_REPARSE_TAG_CLOUD` with a provider number in bits 12..15.
pub(crate) const IO_REPARSE_TAG_MOUNT_POINT: u32 = 0xA000_0003;
const IO_REPARSE_TAG_SYMLINK: u32 = 0xA000_000C;
const IO_REPARSE_TAG_CLOUD: u32 = 0x9000_001A;
const IO_REPARSE_TAG_CLOUD_MASK: u32 = 0x0000_F000;

/// Size of the batch buffer, in `u64` so that entries are 8-byte aligned as the API requires.
const BUFFER_WORDS: usize = 64 * 1024 / 8;

/// Reads directories from the real file system.
#[derive(Debug, Default)]
pub struct OsDirSource {
    /// Set once a volume rejects `FileIdExtdDirectoryInfo`; scans stay on one volume.
    no_file_ids: AtomicBool,
}

pub(crate) fn wide_path(path: &Path) -> Vec<u16> {
    // `\\?\` lifts the 260-character limit; it needs an absolute path with backslashes.
    let mut wide: Vec<u16> = Vec::new();
    let raw: Vec<u16> = path.as_os_str().encode_wide().collect();
    let absolute = raw.len() >= 3 && raw[1] == u16::from(b':');
    if absolute && !raw.starts_with(&[92, 92]) {
        wide.extend(r"\\?\".encode_utf16());
    }
    wide.extend(
        raw.iter()
            .map(|&c| if c == u16::from(b'/') { 92 } else { c }),
    );
    wide.push(0);
    wide
}

struct DirHandle(HANDLE);

impl Drop for DirHandle {
    fn drop(&mut self) {
        // SAFETY: the handle was returned by `CreateFileW` and is closed exactly once, here.
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

fn open_dir(path: &Path) -> io::Result<DirHandle> {
    let wide = wide_path(path);
    // SAFETY: `wide` is a NUL-terminated UTF-16 path that outlives the call; no security
    // attributes or template handle are passed. `FILE_FLAG_BACKUP_SEMANTICS` is what lets
    // `CreateFileW` open a directory, and `FILE_LIST_DIRECTORY` is the only access requested
    // (read-only).
    let handle = unsafe {
        CreateFileW(
            PCWSTR(wide.as_ptr()),
            FILE_LIST_DIRECTORY.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            None,
            OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS,
            None,
        )
    }
    .map_err(|error| to_io(&error))?;
    Ok(DirHandle(handle))
}

pub(crate) fn to_io(error: &windows::core::Error) -> io::Error {
    // `HRESULT_FROM_WIN32` keeps the Win32 code in the low 16 bits.
    let code = (error.code().0.cast_unsigned() & 0xFFFF).cast_signed();
    io::Error::from_raw_os_error(code)
}

/// The fields both information classes share, read from one entry of the batch.
pub(crate) struct Fields {
    next: u32,
    allocation: i64,
    pub(crate) attributes: u32,
    pub(crate) reparse_tag: u32,
    file_id: Option<u128>,
    pub(crate) name: OsString,
}

/// Reads one entry of a `FILE_ID_EXTD_DIR_INFO` batch.
///
/// # Safety
///
/// `entry` must point to a complete entry inside a buffer filled by
/// `GetFileInformationByHandleEx(FileIdExtdDirectoryInfo)`.
// Entries are 8-byte aligned: the buffer is a `Vec<u64>` and the API aligns `NextEntryOffset`.
#[allow(clippy::cast_ptr_alignment)]
unsafe fn read_extd(entry: *const u8) -> Fields {
    let info = entry.cast::<FILE_ID_EXTD_DIR_INFO>();
    // SAFETY: the caller guarantees a complete, 8-byte aligned entry; the name has
    // `FileNameLength` bytes starting at `FileName`.
    unsafe {
        let name = std::slice::from_raw_parts(
            (&raw const (*info).FileName).cast::<u16>(),
            (*info).FileNameLength as usize / 2,
        );
        Fields {
            next: (*info).NextEntryOffset,
            allocation: (*info).AllocationSize,
            attributes: (*info).FileAttributes,
            reparse_tag: (*info).ReparsePointTag,
            file_id: Some(u128::from_le_bytes((*info).FileId.Identifier)),
            name: OsString::from_wide(name),
        }
    }
}

/// Reads one entry of a `FILE_FULL_DIR_INFO` batch.
///
/// # Safety
///
/// `entry` must point to a complete entry inside a buffer filled by
/// `GetFileInformationByHandleEx(FileFullDirectoryInfo)`.
#[allow(clippy::cast_ptr_alignment)]
unsafe fn read_full(entry: *const u8) -> Fields {
    let info = entry.cast::<FILE_FULL_DIR_INFO>();
    // SAFETY: as in `read_extd`. For reparse points, `EaSize` holds the reparse tag.
    unsafe {
        let name = std::slice::from_raw_parts(
            (&raw const (*info).FileName).cast::<u16>(),
            (*info).FileNameLength as usize / 2,
        );
        Fields {
            next: (*info).NextEntryOffset,
            allocation: (*info).AllocationSize,
            attributes: (*info).FileAttributes,
            reparse_tag: (*info).EaSize,
            file_id: None,
            name: OsString::from_wide(name),
        }
    }
}

/// What an entry with these attributes and reparse tag is.
pub(crate) fn kind_of(attributes: u32, reparse_tag: u32) -> EntryKind {
    let is_dir = attributes & FILE_ATTRIBUTE_DIRECTORY.0 != 0;
    let reparse = attributes & FILE_ATTRIBUTE_REPARSE_POINT.0 != 0;
    let cloud = reparse_tag & !IO_REPARSE_TAG_CLOUD_MASK == IO_REPARSE_TAG_CLOUD;
    if reparse
        && (reparse_tag == IO_REPARSE_TAG_SYMLINK
            || reparse_tag == IO_REPARSE_TAG_MOUNT_POINT
            || (is_dir && !cloud))
    {
        // Symbolic links, junctions, volume mount points and other directory reparse points
        // are never followed. Cloud-synced folders (OneDrive) are walked like any folder.
        EntryKind::Link
    } else if is_dir {
        EntryKind::Dir
    } else {
        EntryKind::File
    }
}

fn to_entry(fields: Fields) -> Option<RawEntry> {
    if fields.name == "." || fields.name == ".." {
        return None;
    }
    let kind = kind_of(fields.attributes, fields.reparse_tag);
    let disk_bytes = if kind == EntryKind::File {
        u64::try_from(fields.allocation).unwrap_or(0)
    } else {
        0
    };
    Some(RawEntry {
        name: fields.name,
        kind,
        disk_bytes,
        // The listing does not say which volume an entry is on; other volumes can only be
        // reached through mount points, which are `Link`.
        volume: None,
        // The link count is not in the listing: every file with data is a candidate.
        file_id: fields
            .file_id
            .filter(|_| kind == EntryKind::File && disk_bytes > 0),
    })
}

impl OsDirSource {
    pub fn new() -> Self {
        Self::default()
    }
}

impl DirSource for OsDirSource {
    fn dir_volume(&self, path: &Path) -> io::Result<u64> {
        // A junction is not a folder for the scanner (it is never followed).
        let metadata = std::fs::symlink_metadata(path)?;
        if metadata.is_dir() && !metadata.file_type().is_symlink() {
            Ok(0)
        } else {
            Err(io::Error::new(
                io::ErrorKind::NotADirectory,
                "not a directory",
            ))
        }
    }

    fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()> {
        let handle = open_dir(path)?;
        read_handle(handle.0, &self.no_file_ids, |fields| {
            entries.extend(to_entry(fields));
        })
    }
}

/// Reads the open folder `handle` in batches and gives each entry (with `.` and `..`) to `each`.
/// `no_file_ids` is set once the volume rejects `FileIdExtdDirectoryInfo`; set it beforehand to
/// read only `FileFullDirectoryInfo`.
pub(crate) fn read_handle(
    handle: HANDLE,
    no_file_ids: &AtomicBool,
    mut each: impl FnMut(Fields),
) -> io::Result<()> {
    let mut buffer = vec![0u64; BUFFER_WORDS];
    let mut class: FILE_INFO_BY_HANDLE_CLASS = if no_file_ids.load(Ordering::Relaxed) {
        FileFullDirectoryInfo
    } else {
        FileIdExtdDirectoryInfo
    };
    loop {
        // SAFETY: the handle is an open directory and the buffer is valid and writable for
        // the byte length passed.
        let result = unsafe {
            GetFileInformationByHandleEx(
                handle,
                class,
                buffer.as_mut_ptr().cast(),
                u32::try_from(BUFFER_WORDS * 8).unwrap_or(u32::MAX),
            )
        };
        if let Err(error) = result {
            let error = to_io(&error);
            if error.raw_os_error() == Some(ERROR_NO_MORE_FILES.0.cast_signed()) {
                return Ok(());
            }
            if class == FileIdExtdDirectoryInfo
                && error.raw_os_error() == Some(ERROR_INVALID_PARAMETER.0.cast_signed())
            {
                // FAT32 / exFAT: no file ids (and no hard links).
                no_file_ids.store(true, Ordering::Relaxed);
                class = FileFullDirectoryInfo;
                continue;
            }
            return Err(error);
        }
        let base = buffer.as_ptr().cast::<u8>();
        let mut offset = 0usize;
        loop {
            // SAFETY: `offset` is 0 or the sum of `NextEntryOffset`s the API wrote, so it
            // points to the start of a complete entry inside the filled buffer.
            let fields = unsafe {
                let entry = base.add(offset);
                if class == FileIdExtdDirectoryInfo {
                    read_extd(entry)
                } else {
                    read_full(entry)
                }
            };
            let next = fields.next as usize;
            each(fields);
            if next == 0 {
                break;
            }
            offset += next;
        }
    }
}
