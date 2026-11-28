//! Barrendero core: pure Rust logic with no dependency on Tauri or the UI.

pub mod ai;
pub mod cache;
pub mod children;
pub mod delete;
pub mod drives;
pub mod fs_sync;
pub mod kind;
pub mod language;
pub mod permissions;
pub mod protected;
pub mod scanner;
pub mod settings;
pub mod suggest;
pub mod tree;
pub mod unreadable;
pub mod view;

use serde::{Deserialize, Serialize};

/// Basic information about the application build and the platform it runs on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    /// Human-readable application name.
    pub name: String,
    /// Semantic version of the build (`CARGO_PKG_VERSION`).
    pub version: String,
    /// Operating system, as reported by `std::env::consts::OS` (e.g. `macos`, `windows`).
    pub os: String,
    /// CPU architecture, as reported by `std::env::consts::ARCH` (e.g. `aarch64`, `x86_64`).
    pub arch: String,
    /// The user's home folder, to show paths under it as `~/…` on macOS. `None` if unknown.
    pub home_dir: Option<String>,
}

/// Application name shown to the user.
pub const APP_NAME: &str = "Barrendero";

/// Returns the application name, version and current platform.
pub fn app_info() -> AppInfo {
    AppInfo {
        name: APP_NAME.to_owned(),
        version: env!("CARGO_PKG_VERSION").to_owned(),
        os: std::env::consts::OS.to_owned(),
        arch: std::env::consts::ARCH.to_owned(),
        home_dir: std::env::home_dir().map(|home| home.to_string_lossy().into_owned()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_reports_name_version_and_platform() {
        let info = app_info();
        assert_eq!(info.name, "Barrendero");
        assert_eq!(info.version, env!("CARGO_PKG_VERSION"));
        assert_eq!(info.os, std::env::consts::OS);
        assert_eq!(info.arch, std::env::consts::ARCH);
        assert_ne!(info.version, "");
    }

    #[test]
    fn app_info_serializes_with_expected_fields() {
        let json = serde_json::to_value(app_info()).unwrap();
        let keys: Vec<&str> = json
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        assert_eq!(keys.len(), 5);
        for key in ["name", "version", "os", "arch", "homeDir"] {
            assert!(keys.contains(&key), "missing key {key}");
        }
    }
}
