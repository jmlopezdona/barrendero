//! The system's Trash (D3): Foundation's `trashItemAtURL` on macOS and `IFileOperation` on
//! Windows. These files only translate what the OS says; the rules live in `delete/mod.rs`.
//! With `drives/sys/` and `scanner/sys/`, the only places in the core allowed to use `unsafe`.

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "macos")]
pub use macos::SystemTrash;
#[cfg(windows)]
pub use windows::SystemTrash;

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
