//! OS bindings: translate the mount table and volume properties into [`MountEntry`] and
//! [`Probe`] without deciding anything. The only place in the core allowed to use `unsafe`.

use std::sync::Arc;

use super::probe::VolumeSource;
#[cfg(not(any(target_os = "macos", windows)))]
use super::{DriveError, MountEntry, Probe};

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

pub fn source() -> Arc<dyn VolumeSource> {
    #[cfg(target_os = "macos")]
    return Arc::new(macos::MacSource);
    #[cfg(windows)]
    return Arc::new(windows::WindowsSource);
    #[cfg(not(any(target_os = "macos", windows)))]
    return Arc::new(Unsupported);
}

/// Barrendero targets macOS and Windows 11 only (RNF-8).
#[cfg(not(any(target_os = "macos", windows)))]
struct Unsupported;

#[cfg(not(any(target_os = "macos", windows)))]
impl VolumeSource for Unsupported {
    fn mounts(&self) -> Result<Vec<MountEntry>, DriveError> {
        Err(DriveError(
            "listing drives is only supported on macOS and Windows".to_owned(),
        ))
    }

    fn probe(&self, _: &MountEntry) -> Probe {
        Probe::NoMedia
    }
}
