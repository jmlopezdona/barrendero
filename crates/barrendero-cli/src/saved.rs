//! `barrendero-cli saved`: the saved scans (add-scan-cache) and the mounted drive each belongs
//! to, with the version of their format and the space in use they expect, against the drive's
//! now (add-folder-rescan). Read-only, except that listing removes what an interrupted save left behind, as the app
//! does.

use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use barrendero_core::cache::{self, ScanStore};
use barrendero_core::drives::{self, Drive};
use barrendero_core::fs_sync::{self, Drift};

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

/// The version of the format of a saved scan, from bytes 8–11 of its file.
fn format_version(file: &Path) -> Option<u32> {
    use std::io::Read;
    let mut prefix = [0u8; 12];
    std::fs::File::open(file)
        .ok()?
        .read_exact(&mut prefix)
        .ok()?;
    Some(u32::from_le_bytes(prefix[8..12].try_into().ok()?))
}

/// «expects 300.0 GB in use · 312.4 GB now: stale (+12.4 GB)», or why there is nothing to
/// compare.
fn expected(expected: Option<u64>, drive: Option<&Drive>) -> String {
    let Some(bytes) = expected else {
        // Saved with format 1, or opened from one and saved again: only a new scan of the drive
        // gives it (add-folder-rescan, D4). Also when the drive did not report its space.
        return "no expected space in use: scan the drive again (saved before format 2, or the drive \
                did not report its space)"
            .to_owned();
    };
    let head = format!("expects {} in use", crate::gb(bytes));
    let Some(space) = drive.and_then(|d| d.space.as_ref()) else {
        return format!("{head} · drive space unknown");
    };
    let now = crate::gb(space.used_bytes);
    let signed = |delta: i64| {
        let sign = if delta < 0 { "-" } else { "+" };
        format!("{sign}{}", crate::gb(delta.unsigned_abs()))
    };
    match fs_sync::drift(Some(bytes), Some(space)) {
        Drift::Stale { delta } => format!("{head} · {now} now: stale ({})", signed(delta)),
        Drift::Current { delta } => format!("{head} · {now} now: current ({})", signed(delta)),
        Drift::Unknown => head,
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
            .map(|(d, _)| *d);
        let version = format_version(&file).map_or_else(|| "?".to_owned(), |v| v.to_string());
        println!(
            "  {}\n    {} · {} · {} · {} nodes · {} files · {} · file {:.1} MB (format {version}) · {}\n    {}",
            meta.volume_key,
            meta.root_path,
            age(meta.scanned_at),
            if meta.complete { "complete" } else { "partial" },
            meta.nodes,
            meta.files,
            crate::gb(meta.bytes),
            size as f64 / 1e6,
            drive.map_or_else(|| "not mounted".to_owned(), |d| format!("drive {}", d.id)),
            expected(meta.expected_used, drive),
        );
    }
    ExitCode::SUCCESS
}
