//! Permissions of the process (add-permissions-onboarding, RF-PER-1, RF-PER-2): what the UI
//! asks and the actions that grant them. The decisions live in `barrendero_core::permissions`.

use barrendero_core::permissions::{self, PermissionStatus, RelaunchError};
use serde::{Deserialize, Serialize};

/// Privacy & Security › Full Disk Access in System Settings (macOS 13+).
pub const FULL_DISK_ACCESS_URL: &str =
    "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles";

/// Why an action on the permissions failed. A code: the UI writes the text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum PermissionError {
    /// Not on this system (System Settings exists only on macOS).
    NotSupported,
    /// The system refused to open it.
    Failed { detail: String },
}

/// The permissions of this process, read-only and without network (D2).
#[tauri::command]
#[specta::specta]
pub(crate) async fn check_permissions() -> PermissionStatus {
    tauri::async_runtime::spawn_blocking(permissions::check)
        .await
        .unwrap_or(PermissionStatus::MacOs {
            full_disk_access: permissions::FullDiskAccess::Unknown,
        })
}

/// Opens System Settings at Full Disk Access (macOS). `notSupported` elsewhere.
#[tauri::command]
#[specta::specta]
pub(crate) fn open_permission_settings() -> Result<(), PermissionError> {
    if !cfg!(target_os = "macos") {
        return Err(PermissionError::NotSupported);
    }
    tauri_plugin_opener::open_url(FULL_DISK_ACCESS_URL, None::<&str>).map_err(|error| {
        PermissionError::Failed {
            detail: error.to_string(),
        }
    })
}

/// Quits Barrendero and opens it again, so that a permission granted meanwhile applies
/// (macOS: Full Disk Access is read when the process starts). Never returns.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects the AppHandle by value"
)]
pub(crate) fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

/// Starts Barrendero again as administrator (Windows) and, once it has started, quits this
/// one. Declining the UAC prompt gives `cancelled` and changes nothing: a scan in progress
/// goes on. Runs off the main thread, which the UAC prompt would otherwise block.
#[tauri::command]
#[specta::specta]
pub(crate) async fn relaunch_elevated(app: tauri::AppHandle) -> Result<(), RelaunchError> {
    tauri::async_runtime::spawn_blocking(permissions::relaunch_elevated)
        .await
        .map_err(|error| RelaunchError::Failed {
            detail: error.to_string(),
        })??;
    // Saved scans are written atomically (add-scan-cache, D2): quitting mid-write leaves the
    // previous file.
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn errors_are_codes() {
        assert_eq!(
            serde_json::to_value(PermissionError::NotSupported).unwrap(),
            serde_json::json!({ "code": "notSupported" })
        );
        assert_eq!(
            serde_json::to_value(RelaunchError::Cancelled).unwrap(),
            serde_json::json!({ "code": "cancelled" })
        );
        assert_eq!(
            serde_json::to_value(RelaunchError::AlreadyElevated).unwrap(),
            serde_json::json!({ "code": "alreadyElevated" })
        );
    }

    #[test]
    fn the_settings_pane_is_full_disk_access() {
        assert!(FULL_DISK_ACCESS_URL.starts_with("x-apple.systempreferences:"));
        assert!(FULL_DISK_ACCESS_URL.ends_with("Privacy_AllFiles"));
    }

    /// Only Windows relaunches as administrator; there, an elevated process is refused.
    #[test]
    fn relaunching_is_only_offered_where_it_can_work() {
        let result = permissions::relaunch_elevated();
        if cfg!(windows) {
            if permissions::check() == (PermissionStatus::Windows { elevated: true }) {
                assert_eq!(result, Err(RelaunchError::AlreadyElevated));
            }
        } else {
            assert_eq!(result, Err(RelaunchError::NotSupported));
            assert_eq!(open_permission_settings_on_windows(), None);
        }
    }

    /// On Windows `open_permission_settings` must refuse without opening anything; elsewhere
    /// there is nothing to check here (calling it would open System Settings).
    fn open_permission_settings_on_windows() -> Option<Result<(), PermissionError>> {
        cfg!(windows).then(open_permission_settings)
    }
}
