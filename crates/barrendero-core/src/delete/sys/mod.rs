//! The system's Trash (D3): Foundation's `trashItemAtURL` on macOS and `IFileOperation` on
//! Windows; the Recycle Bin of a drive and the user's id for the Trash of a drive
//! (add-empty-trash); and the folders opened without following links of the permanent walk
//! ([`OsDeleteFs`], harden-permanent-delete): `rustix` on macOS (`macos_fs.rs`, without
//! `unsafe`), `NtCreateFile` on Windows (`windows_fs.rs`). These files only translate what the OS
//! says; the rules live in `delete/mod.rs` and `delete/permanent.rs`. With `drives/sys/`,
//! `scanner/sys/` and `permissions/sys/`, the only places in the core allowed to use `unsafe`.

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
mod macos_fs;
#[cfg(windows)]
mod windows;
#[cfg(windows)]
mod windows_fs;

#[cfg(target_os = "macos")]
pub use macos::{SystemTrash, current_uid};
#[cfg(target_os = "macos")]
pub use macos_fs::OsDeleteFs;
#[cfg(windows)]
pub use windows::{SystemTrash, empty_recycle_bin, query_recycle_bin};
#[cfg(windows)]
pub use windows_fs::OsDeleteFs;

/// Only macOS names the Trash of other volumes after the user's id.
#[cfg(not(target_os = "macos"))]
pub fn current_uid() -> Option<u32> {
    None
}

/// Only Windows has a Recycle Bin per drive (add-empty-trash).
#[cfg(not(windows))]
pub fn query_recycle_bin(_root: &std::path::Path) -> Option<(u64, u64)> {
    None
}

/// Only Windows has a Recycle Bin per drive (add-empty-trash).
///
/// # Errors
///
/// Always: there is none on this system.
#[cfg(not(windows))]
pub fn empty_recycle_bin(_root: &std::path::Path) -> Result<(), String> {
    Err("no Recycle Bin on this system".to_owned())
}

/// Other systems are not supported: nothing is opened, so nothing is deleted.
#[cfg(not(any(target_os = "macos", windows)))]
#[derive(Debug, Clone, Copy, Default)]
pub struct OsDeleteFs;

#[cfg(not(any(target_os = "macos", windows)))]
impl super::DeleteFs for OsDeleteFs {
    fn open_parent(
        &self,
        _path: &std::path::Path,
    ) -> std::io::Result<Box<dyn super::OpenParent + '_>> {
        Err(std::io::Error::from(std::io::ErrorKind::Unsupported))
    }
}

/// Other systems are not supported: nothing goes to a Trash, so nothing is touched.
#[cfg(not(any(target_os = "macos", windows)))]
#[derive(Debug, Clone, Copy, Default)]
pub struct SystemTrash;

#[cfg(not(any(target_os = "macos", windows)))]
impl super::TrashBin for SystemTrash {
    fn trash(
        &self,
        _path: &std::path::Path,
    ) -> Result<Option<std::path::PathBuf>, super::TrashError> {
        Err(super::TrashError::NoTrash)
    }

    fn restore(
        &self,
        _from: &std::path::Path,
        _to: &std::path::Path,
    ) -> Result<(), super::RestoreError> {
        Err(super::RestoreError::Other(
            "no Trash on this system".to_owned(),
        ))
    }
}
