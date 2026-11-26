//! The Trash on macOS: `NSFileManager.trashItemAtURL:resultingItemURL:error:`, which moves the
//! item to the Trash of its volume and says where it ended up, and
//! `moveItemAtURL:toURL:error:` to move it back (add-undo-delete, D1), which fails if something
//! is at the destination: never `rename`, which replaces a file or an empty folder silently. A
//! volume without a Trash returns an error and nothing is touched. The only `unsafe` is
//! `getuid`, the id that names the user's Trash on other volumes (add-empty-trash, D1).

#![allow(unsafe_code)]

use std::path::{Path, PathBuf};

use objc2_foundation::{NSError, NSFileManager, NSString, NSURL};

use crate::delete::{RestoreError, TrashBin, TrashError};

/// `NSCocoaErrorDomain` codes (FoundationErrors.h).
const FILE_NO_SUCH_FILE: isize = 4;
const FILE_READ_NO_SUCH_FILE: isize = 260;
const FILE_WRITE_FILE_EXISTS: isize = 516;
const FEATURE_UNSUPPORTED: isize = 3328;
const FILE_LOCKING: isize = 255;
const READ_NO_PERMISSION: isize = 257;
const WRITE_NO_PERMISSION: isize = 513;
const WRITE_VOLUME_READ_ONLY: isize = 642;
/// POSIX codes: `EPERM`, `EACCES`, `EBUSY`, `ETXTBSY`.
const EPERM: isize = 1;
const EACCES: isize = 13;
const EBUSY: isize = 16;
const ETXTBSY: isize = 26;

/// The Trash of the system.
#[derive(Debug, Clone, Copy, Default)]
pub struct SystemTrash;

impl TrashBin for SystemTrash {
    fn trash(&self, path: &Path) -> Result<Option<PathBuf>, TrashError> {
        let Some(text) = path.to_str() else {
            return Err(TrashError::Other(
                "the path is not valid Unicode".to_owned(),
            ));
        };
        let url = NSURL::fileURLWithPath(&NSString::from_str(text));
        let mut resulting = None;
        NSFileManager::defaultManager()
            .trashItemAtURL_resultingItemURL_error(&url, Some(&mut resulting))
            .map_err(|error| trash_error(&error))?;
        Ok(resulting
            .and_then(|url| url.path())
            .map(|path| PathBuf::from(path.to_string())))
    }

    fn restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError> {
        let (Some(from_text), Some(to_text)) = (from.to_str(), to.to_str()) else {
            return Err(RestoreError::Other(
                "the path is not valid Unicode".to_owned(),
            ));
        };
        let from_url = NSURL::fileURLWithPath(&NSString::from_str(from_text));
        let to_url = NSURL::fileURLWithPath(&NSString::from_str(to_text));
        NSFileManager::defaultManager()
            .moveItemAtURL_toURL_error(&from_url, &to_url)
            .map_err(|error| restore_error(&error))
    }
}

fn restore_error(error: &NSError) -> RestoreError {
    let domain = error.domain().to_string();
    match (domain.as_str(), error.code()) {
        ("NSCocoaErrorDomain", FILE_WRITE_FILE_EXISTS) => RestoreError::Occupied,
        ("NSCocoaErrorDomain", FILE_NO_SUCH_FILE | FILE_READ_NO_SUCH_FILE) => {
            RestoreError::NotInTrash
        }
        _ => match trash_error(error) {
            TrashError::InUse => RestoreError::InUse,
            TrashError::PermissionDenied => RestoreError::PermissionDenied,
            TrashError::NoTrash => RestoreError::Other(error.localizedDescription().to_string()),
            TrashError::Other(detail) => RestoreError::Other(detail),
        },
    }
}

fn trash_error(error: &NSError) -> TrashError {
    let domain = error.domain().to_string();
    let code = error.code();
    match (domain.as_str(), code) {
        ("NSCocoaErrorDomain", FEATURE_UNSUPPORTED) => TrashError::NoTrash,
        ("NSCocoaErrorDomain", FILE_LOCKING) | ("NSPOSIXErrorDomain", EBUSY | ETXTBSY) => {
            TrashError::InUse
        }
        (
            "NSCocoaErrorDomain",
            READ_NO_PERMISSION | WRITE_NO_PERMISSION | WRITE_VOLUME_READ_ONLY,
        )
        | ("NSPOSIXErrorDomain", EPERM | EACCES) => TrashError::PermissionDenied,
        _ => TrashError::Other(error.localizedDescription().to_string()),
    }
}

/// The id of the user running Barrendero.
#[allow(
    clippy::unnecessary_wraps,
    reason = "same signature as on Windows, which has no user id for the Trash"
)]
pub fn current_uid() -> Option<u32> {
    // SAFETY: `getuid` takes no arguments, touches no memory of ours and cannot fail.
    Some(unsafe { libc::getuid() })
}
