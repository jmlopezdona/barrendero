//! The Trash on macOS: `NSFileManager.trashItemAtURL:resultingItemURL:error:`, which moves the
//! item to the Trash of its volume and says where it ended up (for undoing, 2.4). A volume
//! without a Trash returns an error and nothing is touched. No `unsafe` needed.

use std::path::{Path, PathBuf};

use objc2_foundation::{NSError, NSFileManager, NSString, NSURL};

use crate::delete::{TrashBin, TrashError};

/// `NSCocoaErrorDomain` codes (FoundationErrors.h).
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
