//! `barrendero-cli saved`: the saved scans (add-scan-cache) and the mounted drive each belongs
//! to. Read-only, except that listing removes what an interrupted save left behind, as the app
//! does.

use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use barrendero_core::cache::{self, ScanStore};
use barrendero_core::drives;

/// The folder the app saves its scans in: Tauri's `app_data_dir()` for the identifier
/// `com.barrendero.desktop`, plus `scans`.
pub fn default_dir() -> Option<PathBuf> {
    const ID: &str = "com.barrendero.desktop";
    let base = if cfg!(windows) {
        PathBuf::from(std::env::var_os("APPDATA")?)
    } else {
        std::env::home_dir()?.join("Library/Application Support")
    };
    Some(base.join(ID).join("scans"))
}

fn age(scanned_at: u64) -> String {
    let then = UNIX_EPOCH + Duration::from_millis(scanned_at);
    let secs = SystemTime::now()
        .duration_since(then)
        .map_or(0, |d| d.as_secs());
    match secs {
        0..3_600 => format!("{} min ago", secs / 60),
        3_600..86_400 => format!("{} h ago", secs / 3_600),
        _ => format!("{} days ago", secs / 86_400),
    }
}

#[allow(clippy::cast_precision_loss)]
pub fn run(dir: Option<&Path>) -> ExitCode {
    let Some(dir) = dir.map(Path::to_path_buf).or_else(default_dir) else {
        eprintln!("error: no data folder; pass --dir");
        return ExitCode::FAILURE;
    };
    let store = ScanStore::new(&dir);
    let saved = store.list();
    println!("{} saved scan(s) in {}", saved.len(), dir.display());
    let drives = drives::list_drives().unwrap_or_default();
    let mounted = cache::for_drives(&drives, &saved);
    for meta in &saved {
        let file = store.file_for(&meta.volume_key);
        let size = std::fs::metadata(&file).map_or(0, |m| m.len());
        let drive = mounted
            .iter()
            .find(|(_, m)| m.volume_key == meta.volume_key)
            .map_or_else(
                || "not mounted".to_owned(),
                |(d, _)| format!("drive {}", d.id),
            );
        println!(
            "  {}\n    {} · {} · {} · {} nodes · {} files · {} · file {:.1} MB · {drive}",
            meta.volume_key,
            meta.root_path,
            age(meta.scanned_at),
            if meta.complete { "complete" } else { "partial" },
            meta.nodes,
            meta.files,
            crate::gb(meta.bytes),
            size as f64 / 1e6,
        );
    }
    ExitCode::SUCCESS
}
