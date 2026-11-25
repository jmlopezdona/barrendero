//! Mounted drives and the space the OS reports for them, without analysing anything (RF-DRV-1, 2).
//!
//! - `sys`: the only code that talks to the OS (and the only `unsafe` in the core).
//! - [`probe`]: asks every volume in parallel with a time limit.
//! - [`model`]: pure rules (filtering, classification, order), tested on any machine.

pub mod model;
pub mod probe;
mod sys;

use std::fmt;
use std::sync::{Arc, OnceLock};

pub use model::{Drive, DriveKind, DriveMedia, DriveSpace, MountEntry, Probe, VolumeDetails};
use probe::{PROBE_TIMEOUT, Prober, VolumeSource};

/// The OS could not list the mounted drives.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DriveError(pub String);

impl fmt::Display for DriveError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for DriveError {}

impl From<std::io::Error> for DriveError {
    fn from(error: std::io::Error) -> Self {
        Self(error.to_string())
    }
}

fn source() -> &'static Arc<dyn VolumeSource> {
    static SOURCE: OnceLock<Arc<dyn VolumeSource>> = OnceLock::new();
    SOURCE.get_or_init(sys::source)
}

fn prober() -> &'static Prober {
    static PROBER: OnceLock<Prober> = OnceLock::new();
    PROBER.get_or_init(Prober::new)
}

/// Lists the drives the user can analyse, boot drive first. Read-only: nothing is written to
/// the drives. A drive that does not report its space within [`PROBE_TIMEOUT`] is listed with
/// `space: None`.
///
/// # Errors
///
/// Returns an error if the OS cannot list the mounted volumes.
pub fn list_drives() -> Result<Vec<Drive>, DriveError> {
    Ok(model::build_drives(list_volumes()?))
}

/// Every entry of the mount table with what each volume reported, before filtering. For
/// `barrendero-cli drives --raw`.
///
/// # Errors
///
/// Returns an error if the OS cannot list the mounted volumes.
pub fn list_volumes() -> Result<Vec<(MountEntry, Probe)>, DriveError> {
    prober().probe_all(source(), PROBE_TIMEOUT)
}
