//! Folders opened without following links on Windows (harden-permanent-delete, D3), as the fix
//! of `std` for CVE-2022-21658 does:
//!
//! - **Opening relative to the parent**: `NtCreateFile` with the parent's handle as
//!   `RootDirectory` and the name as it is (no `\\?\`, no Win32 normalization, so `cache.` and
//!   `cache` are never confused), with `FILE_OPEN_REPARSE_POINT`: a symbolic link or a junction is
//!   opened itself, never its target.
//! - **What it is**: `FileAttributeTagInfo` of the open handle. A reparse point is a link, except
//!   cloud-synced folders, walked like any folder as the scanner does; a junction that
//!   targets a whole volume (`\??\Volume{…}`) is a volume mount point, never entered nor deleted.
//! - **Listing**: the scanner's batch reading of an open handle ([`read_handle`]).
//! - **Deleting by handle**: `FileDispositionInfoEx` with POSIX semantics and ignoring the
//!   read-only attribute; where the file system does not have it (FAT32, exFAT),
//!   `FileDispositionInfo`, clearing the read-only attribute first if needed.
//! - **Volume**: `dwVolumeSerialNumber`; **real path**: `GetFinalPathNameByHandleW`.
//!
//! Only translations of the system's calls; the rules of the walk live in `delete/permanent.rs`.

#![allow(unsafe_code)]

use std::ffi::{OsStr, OsString};
use std::io;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;

use windows::Wdk::Foundation::OBJECT_ATTRIBUTES;
use windows::Wdk::Storage::FileSystem::{
    FILE_OPEN, FILE_OPEN_REPARSE_POINT, FILE_SYNCHRONOUS_IO_NONALERT, NtCreateFile,
};
use windows::Win32::Foundation::{
    CloseHandle, ERROR_ACCESS_DENIED, ERROR_INVALID_FUNCTION, ERROR_INVALID_PARAMETER,
    ERROR_NOT_SUPPORTED, HANDLE, RtlNtStatusToDosError, UNICODE_STRING,
};
use windows::Win32::Storage::FileSystem::{
    BY_HANDLE_FILE_INFORMATION, CreateFileW, DELETE, FILE_ACCESS_RIGHTS, FILE_ATTRIBUTE_READONLY,
    FILE_ATTRIBUTE_TAG_INFO, FILE_BASIC_INFO, FILE_DISPOSITION_FLAG_DELETE,
    FILE_DISPOSITION_FLAG_IGNORE_READONLY_ATTRIBUTE, FILE_DISPOSITION_FLAG_POSIX_SEMANTICS,
    FILE_DISPOSITION_INFO, FILE_DISPOSITION_INFO_EX, FILE_DISPOSITION_INFO_EX_FLAGS,
    FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAGS_AND_ATTRIBUTES, FILE_INFO_BY_HANDLE_CLASS,
    FILE_LIST_DIRECTORY, FILE_NAME_NORMALIZED, FILE_READ_ATTRIBUTES, FILE_SHARE_DELETE,
    FILE_SHARE_MODE, FILE_SHARE_READ, FILE_SHARE_WRITE, FILE_WRITE_ATTRIBUTES,
    FileAttributeTagInfo, FileBasicInfo, FileDispositionInfo, FileDispositionInfoEx,
    GetFileInformationByHandle, GetFileInformationByHandleEx, GetFinalPathNameByHandleW,
    OPEN_EXISTING, SYNCHRONIZE, SetFileInformationByHandle,
};
use windows::Win32::System::IO::{DeviceIoControl, IO_STATUS_BLOCK};
use windows::Win32::System::Ioctl::FSCTL_GET_REPARSE_POINT;
use windows::core::{PCWSTR, PWSTR};

use crate::delete::{AtEntry, AtKind, NoFollowFs, Opened};
use crate::scanner::EntryKind;
use crate::scanner::sys::windows::{
    IO_REPARSE_TAG_MOUNT_POINT, kind_of, read_handle, to_io, wide_path,
};

/// The real file system.
#[derive(Debug, Clone, Copy, Default)]
pub struct OsDeleteFs;

/// An open handle, closed once when dropped.
#[derive(Debug)]
pub struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: the handle was returned by `CreateFileW` or `NtCreateFile` and is closed
        // exactly once, here.
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

const SHARE_ALL: FILE_SHARE_MODE =
    FILE_SHARE_MODE(FILE_SHARE_READ.0 | FILE_SHARE_WRITE.0 | FILE_SHARE_DELETE.0);

/// Opens `name`, inside the folder `parent`, without following it if it is a reparse point.
fn open_at(parent: &Handle, name: &OsStr, access: FILE_ACCESS_RIGHTS) -> io::Result<Handle> {
    let mut wide: Vec<u16> = name.encode_wide().collect();
    // Only one name, never a path: nothing else is ever resolved.
    if wide.is_empty()
        || wide
            .iter()
            .any(|&c| c == u16::from(b'\\') || c == u16::from(b'/'))
    {
        return Err(io::Error::from(io::ErrorKind::InvalidFilename));
    }
    let bytes = u16::try_from(wide.len() * 2)
        .map_err(|_| io::Error::from(io::ErrorKind::InvalidFilename))?;
    let object_name = UNICODE_STRING {
        Length: bytes,
        MaximumLength: bytes,
        Buffer: PWSTR(wide.as_mut_ptr()),
    };
    let attributes = OBJECT_ATTRIBUTES {
        Length: u32::try_from(size_of::<OBJECT_ATTRIBUTES>()).unwrap_or(u32::MAX),
        RootDirectory: parent.0,
        ObjectName: &raw const object_name,
        ..OBJECT_ATTRIBUTES::default()
    };
    let mut handle = HANDLE::default();
    let mut status_block = IO_STATUS_BLOCK::default();
    // SAFETY: every pointer is to a local that outlives the call: the name (`wide`, its length
    // in bytes in `object_name`), the object attributes, the handle and the status block. The
    // root directory is an open folder handle. No allocation size and no extended attributes.
    let status = unsafe {
        NtCreateFile(
            &raw mut handle,
            access | SYNCHRONIZE,
            &raw const attributes,
            &raw mut status_block,
            None,
            FILE_FLAGS_AND_ATTRIBUTES(0),
            SHARE_ALL,
            FILE_OPEN,
            FILE_OPEN_REPARSE_POINT | FILE_SYNCHRONOUS_IO_NONALERT,
            None,
            0,
        )
    };
    // An `NTSTATUS` below zero is an error.
    if status.0 < 0 {
        // SAFETY: a plain conversion of a status code; it touches no memory of ours.
        let code = unsafe { RtlNtStatusToDosError(status) };
        return Err(io::Error::from_raw_os_error(code.cast_signed()));
    }
    Ok(Handle(handle))
}

fn info<T: Default>(handle: &Handle, class: FILE_INFO_BY_HANDLE_CLASS) -> io::Result<T> {
    let mut value = T::default();
    // SAFETY: `value` is a writable `T`, the structure the class asks for, of the size passed.
    unsafe {
        GetFileInformationByHandleEx(
            handle.0,
            class,
            (&raw mut value).cast(),
            u32::try_from(size_of::<T>()).unwrap_or(u32::MAX),
        )
    }
    .map_err(|error| to_io(&error))?;
    Ok(value)
}

fn set_info<T>(handle: &Handle, class: FILE_INFO_BY_HANDLE_CLASS, value: &T) -> io::Result<()> {
    // SAFETY: `value` is the structure the class asks for, of the size passed, alive during the
    // call.
    unsafe {
        SetFileInformationByHandle(
            handle.0,
            class,
            std::ptr::from_ref(value).cast(),
            u32::try_from(size_of::<T>()).unwrap_or(u32::MAX),
        )
    }
    .map_err(|error| to_io(&error))
}

/// Whether the junction open in `handle` targets a whole volume (`\??\Volume{…}\`): a volume
/// mount point.
fn targets_volume(handle: &Handle) -> bool {
    // MAXIMUM_REPARSE_DATA_BUFFER_SIZE, in `u32` for the alignment of the header.
    let mut buffer = vec![0u32; 16 * 1024 / 4];
    let mut returned = 0u32;
    // SAFETY: no input; the output buffer is writable for the length passed and `returned` is a
    // local. The call is synchronous (no `OVERLAPPED`).
    let read = unsafe {
        DeviceIoControl(
            handle.0,
            FSCTL_GET_REPARSE_POINT,
            None,
            0,
            Some(buffer.as_mut_ptr().cast()),
            u32::try_from(buffer.len() * 4).unwrap_or(u32::MAX),
            Some(&raw mut returned),
            None,
        )
    };
    if read.is_err() {
        return false;
    }
    let words: Vec<u16> = buffer
        .iter()
        .flat_map(|w| {
            let [a, b, c, d] = w.to_le_bytes();
            [u16::from_le_bytes([a, b]), u16::from_le_bytes([c, d])]
        })
        .collect();
    // REPARSE_DATA_BUFFER: tag (2 words), length and reserved (2), then the mount point's
    // SubstituteNameOffset and SubstituteNameLength in bytes (words 4 and 5), and the path
    // buffer from word 8.
    let tag = u32::from(words[0]) | (u32::from(words[1]) << 16);
    if tag != IO_REPARSE_TAG_MOUNT_POINT {
        return false;
    }
    let start = 8 + usize::from(words[4]) / 2;
    let end = start + usize::from(words[5]) / 2;
    let Some(name) = words.get(start..end) else {
        return false;
    };
    let name = String::from_utf16_lossy(name);
    let name = name.trim_start_matches(r"\??\").trim_start_matches(r"\\?\");
    name.get(..7)
        .is_some_and(|start| start.eq_ignore_ascii_case("Volume{"))
}

/// The attributes and the reparse tag of the entry open in `handle`. FAT32 and exFAT do not
/// have `FileAttributeTagInfo` (nor reparse points): there, the attributes alone.
fn attributes_and_tag(handle: &Handle) -> io::Result<FILE_ATTRIBUTE_TAG_INFO> {
    match info::<FILE_ATTRIBUTE_TAG_INFO>(handle, FileAttributeTagInfo) {
        Err(error) if unsupported(&error) => {
            let mut file = BY_HANDLE_FILE_INFORMATION::default();
            // SAFETY: `file` is a writable local; the handle is open.
            unsafe { GetFileInformationByHandle(handle.0, &raw mut file) }
                .map_err(|error| to_io(&error))?;
            Ok(FILE_ATTRIBUTE_TAG_INFO {
                FileAttributes: file.dwFileAttributes,
                ReparseTag: 0,
            })
        }
        result => result,
    }
}

/// Whether the file system does not have an information class (FAT32, exFAT).
fn unsupported(error: &io::Error) -> bool {
    matches!(
        error.raw_os_error().map(i32::cast_unsigned),
        Some(code) if code == ERROR_NOT_SUPPORTED.0
            || code == ERROR_INVALID_PARAMETER.0
            || code == ERROR_INVALID_FUNCTION.0
    )
}

/// What the entry open in `handle` is.
fn kind_of_handle(handle: &Handle) -> io::Result<AtKind> {
    let tag = attributes_and_tag(handle)?;
    Ok(match kind_of(tag.FileAttributes, tag.ReparseTag) {
        EntryKind::Link
            if tag.ReparseTag == IO_REPARSE_TAG_MOUNT_POINT && targets_volume(handle) =>
        {
            AtKind::Mount
        }
        EntryKind::Link => AtKind::Link,
        EntryKind::Dir => AtKind::Dir,
        EntryKind::File | EntryKind::Other => AtKind::File,
    })
}

/// Deletes the entry open in `handle` (with `DELETE` access); `parent` and `name` to open it
/// again if the read-only attribute must be cleared first.
fn delete_handle(handle: &Handle, parent: &Handle, name: &OsStr) -> io::Result<()> {
    let posix = FILE_DISPOSITION_INFO_EX {
        Flags: FILE_DISPOSITION_INFO_EX_FLAGS(
            FILE_DISPOSITION_FLAG_DELETE.0
                | FILE_DISPOSITION_FLAG_POSIX_SEMANTICS.0
                | FILE_DISPOSITION_FLAG_IGNORE_READONLY_ATTRIBUTE.0,
        ),
    };
    match set_info(handle, FileDispositionInfoEx, &posix) {
        Ok(()) => return Ok(()),
        Err(error) if unsupported(&error) => {}
        Err(error) => return Err(error),
    }
    // FAT32, exFAT: the classic disposition, which refuses read-only files.
    let classic = FILE_DISPOSITION_INFO { DeleteFile: true };
    match set_info(handle, FileDispositionInfo, &classic) {
        Err(error) if error.raw_os_error() == Some(ERROR_ACCESS_DENIED.0.cast_signed()) => {
            let attributes = open_at(parent, name, FILE_READ_ATTRIBUTES | FILE_WRITE_ATTRIBUTES)?;
            let mut basic: FILE_BASIC_INFO = info(&attributes, FileBasicInfo)?;
            if basic.FileAttributes & FILE_ATTRIBUTE_READONLY.0 == 0 {
                return Err(error);
            }
            basic.FileAttributes &= !FILE_ATTRIBUTE_READONLY.0;
            set_info(&attributes, FileBasicInfo, &basic)?;
            set_info(handle, FileDispositionInfo, &classic)
        }
        result => result,
    }
}

/// Deletes `name` inside `parent` by its own handle: a file, an empty folder or a reparse point
/// itself (never its target).
fn remove_at(parent: &Handle, name: &OsStr) -> io::Result<()> {
    let handle = open_at(parent, name, DELETE | FILE_READ_ATTRIBUTES)?;
    delete_handle(&handle, parent, name)
}

impl NoFollowFs for OsDeleteFs {
    type Dir = Handle;

    fn open_dir(&self, path: &Path) -> io::Result<Handle> {
        let wide = wide_path(path);
        // SAFETY: `wide` is a NUL-terminated UTF-16 path that outlives the call; no security
        // attributes or template. `FILE_FLAG_BACKUP_SEMANTICS` lets it open a folder. The path
        // is resolved by the system: the caller checks where it led with `real_path`.
        let handle = unsafe {
            CreateFileW(
                PCWSTR(wide.as_ptr()),
                (FILE_LIST_DIRECTORY | FILE_READ_ATTRIBUTES | SYNCHRONIZE).0,
                SHARE_ALL,
                None,
                OPEN_EXISTING,
                FILE_FLAG_BACKUP_SEMANTICS,
                None,
            )
        }
        .map_err(|error| to_io(&error))?;
        let handle = Handle(handle);
        if kind_of_handle(&handle)? == AtKind::Dir {
            Ok(handle)
        } else {
            Err(io::Error::from(io::ErrorKind::NotADirectory))
        }
    }

    fn open_dir_at(&self, dir: &Handle, name: &OsStr) -> io::Result<Opened<Handle>> {
        let handle = open_at(dir, name, FILE_LIST_DIRECTORY | FILE_READ_ATTRIBUTES)?;
        Ok(match kind_of_handle(&handle)? {
            AtKind::Dir => Opened::Dir(handle),
            AtKind::Link => Opened::Link,
            AtKind::Mount => Opened::Mount,
            AtKind::File => Opened::NotADir,
        })
    }

    fn kind_at(&self, dir: &Handle, name: &OsStr) -> io::Result<AtKind> {
        kind_of_handle(&open_at(dir, name, FILE_READ_ATTRIBUTES)?)
    }

    fn list(&self, dir: &Handle, out: &mut Vec<AtEntry>) -> io::Result<()> {
        // `FileFullDirectoryInfo` only: file ids are not needed to delete.
        let mut junctions: Vec<usize> = Vec::new();
        read_handle(dir.0, &AtomicBool::new(true), |fields| {
            if fields.name == "." || fields.name == ".." {
                return;
            }
            let kind = match kind_of(fields.attributes, fields.reparse_tag) {
                EntryKind::Link => {
                    if fields.reparse_tag == IO_REPARSE_TAG_MOUNT_POINT {
                        junctions.push(out.len());
                    }
                    AtKind::Link
                }
                EntryKind::Dir => AtKind::Dir,
                EntryKind::File | EntryKind::Other => AtKind::File,
            };
            out.push(AtEntry {
                name: fields.name,
                kind,
            });
        })?;
        // A junction to a whole volume is a mount point: only reading its target says so.
        for index in junctions {
            let entry = &mut out[index];
            if let Ok(handle) = open_at(dir, &entry.name, FILE_READ_ATTRIBUTES)
                && targets_volume(&handle)
            {
                entry.kind = AtKind::Mount;
            }
        }
        Ok(())
    }

    fn remove_file_at(&self, dir: &Handle, name: &OsStr) -> io::Result<()> {
        remove_at(dir, name)
    }

    fn remove_dir_at(&self, dir: &Handle, name: &OsStr) -> io::Result<()> {
        remove_at(dir, name)
    }

    fn remove_link_at(&self, dir: &Handle, name: &OsStr) -> io::Result<()> {
        remove_at(dir, name)
    }

    fn volume(&self, dir: &Handle) -> io::Result<u64> {
        let mut file = BY_HANDLE_FILE_INFORMATION::default();
        // SAFETY: `file` is a writable local; the handle is open.
        unsafe { GetFileInformationByHandle(dir.0, &raw mut file) }
            .map_err(|error| to_io(&error))?;
        Ok(u64::from(file.dwVolumeSerialNumber))
    }

    fn real_path(&self, dir: &Handle) -> io::Result<PathBuf> {
        let mut buffer = vec![0u16; 512];
        loop {
            // SAFETY: the buffer is writable for its length; the handle is open.
            let length =
                unsafe { GetFinalPathNameByHandleW(dir.0, &mut buffer, FILE_NAME_NORMALIZED) };
            let length = length as usize;
            if length == 0 {
                return Err(io::Error::last_os_error());
            }
            if length < buffer.len() {
                buffer.truncate(length);
                return Ok(PathBuf::from(OsString::from_wide(&buffer)));
            }
            // Too short: `length` is the size needed, with the final NUL.
            buffer.resize(length, 0);
        }
    }
}
