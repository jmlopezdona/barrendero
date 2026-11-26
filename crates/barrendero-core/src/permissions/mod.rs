//! Permissions of the running process (add-permissions-onboarding, RF-PER-1, RF-PER-2).
//!
//! - macOS: whether Barrendero has Full Disk Access, found by trying to read folders that
//!   macOS hides from apps without it ([`full_disk_access`], pure).
//! - Windows: whether the process runs elevated, and relaunching it elevated.
//!
//! `sys` only translates what the OS says; every decision is here, tested on any machine.

mod sys;

use std::io;
use std::path::{Path, PathBuf};

use serde::Serialize;

/// Why Barrendero could not relaunch itself as administrator.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum RelaunchError {
    /// The user declined the UAC prompt: nothing changed.
    Cancelled,
    /// Already elevated: nothing to do.
    AlreadyElevated,
    /// Not on Windows.
    NotSupported,
    /// The system refused for another reason.
    Failed { detail: String },
}

/// Starts this program again as administrator (Windows, `runas`). Only returns `Ok` once the
/// elevated copy has started: the caller then exits. On any error nothing changed.
///
/// # Errors
///
/// See [`RelaunchError`].
pub fn relaunch_elevated() -> Result<(), RelaunchError> {
    if !cfg!(windows) {
        return Err(RelaunchError::NotSupported);
    }
    if sys::is_elevated() {
        return Err(RelaunchError::AlreadyElevated);
    }
    let exe = std::env::current_exe().map_err(|error| RelaunchError::Failed {
        detail: error.to_string(),
    })?;
    sys::launch_elevated(&exe)
}

/// Whether Barrendero can read the folders macOS hides behind Full Disk Access.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub enum FullDiskAccess {
    Granted,
    Missing,
    /// None of the folders used to tell exists: treated as granted (no banner).
    Unknown,
}

/// The permissions of the running process.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "os")]
pub enum PermissionStatus {
    #[serde(rename = "macos", rename_all = "camelCase")]
    MacOs { full_disk_access: FullDiskAccess },
    #[serde(rename = "windows")]
    Windows { elevated: bool },
}

/// What reading one probe folder gave.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProbeOutcome {
    Readable,
    NotFound,
    /// `EPERM`: macOS hid it.
    Restricted,
    /// Any other error, which says nothing about Full Disk Access.
    Failed,
}

impl ProbeOutcome {
    /// The outcome of trying to read a folder.
    pub fn of(result: &io::Result<()>) -> Self {
        match result {
            Ok(()) => Self::Readable,
            Err(error) if error.kind() == io::ErrorKind::NotFound => Self::NotFound,
            Err(error) if error.raw_os_error() == Some(EPERM) => Self::Restricted,
            Err(_) => Self::Failed,
        }
    }
}

const EPERM: i32 = 1;

/// Folders protected by the privacy rules of macOS (TCC): readable only with Full Disk
/// Access. Relative paths are under the home folder.
pub const PROBES: [&str; 5] = [
    "Library/Mail",
    "Library/Safari",
    "Library/Messages",
    "Library/Containers/com.apple.stocks",
    "/Library/Application Support/com.apple.TCC",
];

/// The probe folders for a home folder, in the order of [`PROBES`].
pub fn probe_paths(home: Option<&Path>) -> Vec<PathBuf> {
    PROBES
        .iter()
        .filter_map(|probe| {
            // macOS paths: a leading `/` is absolute (also when tested on Windows).
            if probe.starts_with('/') {
                Some(PathBuf::from(probe))
            } else {
                home.map(|home| home.join(probe))
            }
        })
        .collect()
}

/// Full Disk Access from the probes: any readable folder means granted; otherwise any folder
/// macOS hid means missing; otherwise there is nothing to tell.
pub fn full_disk_access(outcomes: impl IntoIterator<Item = ProbeOutcome>) -> FullDiskAccess {
    let mut restricted = false;
    for outcome in outcomes {
        match outcome {
            ProbeOutcome::Readable => return FullDiskAccess::Granted,
            ProbeOutcome::Restricted => restricted = true,
            ProbeOutcome::NotFound | ProbeOutcome::Failed => {}
        }
    }
    if restricted {
        FullDiskAccess::Missing
    } else {
        FullDiskAccess::Unknown
    }
}

/// The permissions of this process, read-only and without network. On macOS, five folder
/// reads; on Windows, the elevation of the process token.
pub fn check() -> PermissionStatus {
    if cfg!(windows) {
        PermissionStatus::Windows {
            elevated: sys::is_elevated(),
        }
    } else {
        let home = std::env::home_dir();
        let probes = probe_paths(home.as_deref());
        PermissionStatus::MacOs {
            full_disk_access: full_disk_access(
                probes
                    .iter()
                    .map(|path| ProbeOutcome::of(&sys::try_read(path))),
            ),
        }
    }
}

/// Each probe folder and what reading it gave, for `barrendero-cli permissions`.
pub fn probes() -> Vec<(PathBuf, ProbeOutcome)> {
    let home = std::env::home_dir();
    probe_paths(home.as_deref())
        .into_iter()
        .map(|path| {
            let outcome = ProbeOutcome::of(&sys::try_read(&path));
            (path, outcome)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use ProbeOutcome::{Failed, NotFound, Readable, Restricted};

    #[test]
    fn one_readable_probe_means_granted() {
        assert_eq!(
            full_disk_access([Restricted, NotFound, Readable]),
            FullDiskAccess::Granted
        );
        assert_eq!(full_disk_access([Readable]), FullDiskAccess::Granted);
    }

    #[test]
    fn hidden_probes_and_none_readable_mean_missing() {
        assert_eq!(
            full_disk_access([NotFound, Restricted, Failed]),
            FullDiskAccess::Missing
        );
    }

    #[test]
    fn nothing_to_probe_is_unknown() {
        assert_eq!(full_disk_access([]), FullDiskAccess::Unknown);
        assert_eq!(
            full_disk_access([NotFound, NotFound]),
            FullDiskAccess::Unknown
        );
        // Other errors (EACCES, EIO) say nothing about Full Disk Access.
        assert_eq!(
            full_disk_access([Failed, NotFound]),
            FullDiskAccess::Unknown
        );
    }

    #[test]
    fn outcomes_come_from_the_error() {
        assert_eq!(ProbeOutcome::of(&Ok(())), Readable);
        assert_eq!(
            ProbeOutcome::of(&Err(io::ErrorKind::NotFound.into())),
            NotFound
        );
        assert_eq!(
            ProbeOutcome::of(&Err(io::Error::from_raw_os_error(EPERM))),
            Restricted
        );
        assert_eq!(
            ProbeOutcome::of(&Err(io::Error::from_raw_os_error(13))),
            Failed
        );
    }

    #[test]
    fn probe_paths_are_under_the_home_folder_or_absolute() {
        let paths = probe_paths(Some(Path::new("/Users/ana")));
        assert_eq!(paths.len(), PROBES.len());
        assert_eq!(paths[0], Path::new("/Users/ana/Library/Mail"));
        assert_eq!(
            paths[4],
            Path::new("/Library/Application Support/com.apple.TCC")
        );
        // Without a home folder, only the absolute one is left.
        assert_eq!(
            probe_paths(None),
            [PathBuf::from("/Library/Application Support/com.apple.TCC")]
        );
    }

    #[test]
    fn the_status_serializes_with_the_os_as_tag() {
        let mac = PermissionStatus::MacOs {
            full_disk_access: FullDiskAccess::Missing,
        };
        assert_eq!(
            serde_json::to_value(mac).unwrap(),
            serde_json::json!({ "os": "macos", "fullDiskAccess": "missing" })
        );
        let windows = PermissionStatus::Windows { elevated: true };
        assert_eq!(
            serde_json::to_value(windows).unwrap(),
            serde_json::json!({ "os": "windows", "elevated": true })
        );
    }

    /// Read-only, on the real machine: the check answers, whatever the permission is.
    #[test]
    fn the_real_check_answers_quickly() {
        let started = std::time::Instant::now();
        let status = check();
        assert!(started.elapsed() < std::time::Duration::from_secs(1));
        if cfg!(windows) {
            assert!(matches!(status, PermissionStatus::Windows { .. }));
        } else {
            assert!(matches!(status, PermissionStatus::MacOs { .. }));
        }
        assert_eq!(
            probes().len(),
            probe_paths(std::env::home_dir().as_deref()).len()
        );
    }
}
