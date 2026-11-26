//! OS bindings of the permissions: read a folder, read the elevation of the process token and
//! start a program as administrator. Nothing is decided here.

use std::io;
use std::path::Path;

#[cfg(windows)]
mod windows;

#[cfg(windows)]
pub use windows::{is_elevated, launch_elevated};

/// Tries to list a folder, without following a link at its end (`read_dir` opens the folder
/// itself, which on macOS is what TCC checks).
pub fn try_read(path: &Path) -> io::Result<()> {
    let metadata = std::fs::symlink_metadata(path)?;
    if !metadata.is_dir() {
        return Err(io::ErrorKind::NotADirectory.into());
    }
    std::fs::read_dir(path).map(|_| ())
}

/// Only Windows has an elevated process.
#[cfg(not(windows))]
pub fn is_elevated() -> bool {
    false
}

/// Only Windows relaunches as administrator.
#[cfg(not(windows))]
pub fn launch_elevated(_exe: &Path) -> Result<(), super::RelaunchError> {
    Err(super::RelaunchError::NotSupported)
}
