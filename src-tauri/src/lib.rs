//! Tauri layer: exposes `barrendero-core` as IPC commands. No business logic lives here.

pub mod scan;

use std::path::PathBuf;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use barrendero_core::AppInfo;
use barrendero_core::drives::{self, Drive};
use scan::{ScanEvent, ScanState};
use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri::ipc::Channel;
use tauri_specta::{Builder, Event, collect_commands, collect_events};

/// Generated TypeScript bindings consumed by the UI (`ui/src/lib/ipc/bindings.ts`).
pub const BINDINGS_PATH: &str =
    concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/lib/ipc/bindings.ts");

/// Diagnostic command: application name, version and platform.
#[tauri::command]
#[specta::specta]
fn app_info() -> AppInfo {
    barrendero_core::app_info()
}

/// Mounted drives with the space the OS reports (RF-DRV-1, 2). Runs off the main thread: a
/// network drive may take up to the probe timeout (2 s) to answer.
#[tauri::command]
#[specta::specta]
async fn list_drives() -> Result<Vec<Drive>, String> {
    tauri::async_runtime::spawn_blocking(drives::list_drives)
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// Starts scanning a drive (RF-SCN-2..4). Returns the scan id at once; the scan runs on a thread
/// of its own and sends its events through `on_event`: `started`, `progress`…, then one
/// `finished` or `failed`. Rejects if the drive is gone, does not respond, or another scan is
/// running.
#[tauri::command]
#[specta::specta]
async fn start_scan(
    app: tauri::AppHandle,
    drive_id: String,
    on_event: Channel<ScanEvent>,
) -> Result<u32, String> {
    let drives = tauri::async_runtime::spawn_blocking(drives::list_drives)
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())?;
    let (root, used): (PathBuf, u64) = scan::target(&drives, &drive_id)?;
    let begun = scan::lock(&app.state::<Mutex<ScanState>>()).begin(&drive_id)?;
    let id = begun.id;
    thread::spawn(move || {
        let state = app.state::<Mutex<ScanState>>();
        let still_mounted = || root.exists();
        scan::run(&state, &begun, &root, used, &still_mounted, &|event| {
            // The UI may have gone away; the scan still ends and records its result.
            let _ = on_event.send(event);
        });
    });
    Ok(id)
}

/// Stops a running scan; it ends with a partial tree (`finished` with `complete: false`).
/// Nothing happens if it is not running.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn cancel_scan(state: tauri::State<'_, Mutex<ScanState>>, scan_id: u32) {
    scan::lock(&state).cancel(scan_id);
}

/// Releases the tree of a scan (and stops it if it is still running).
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn close_scan(state: tauri::State<'_, Mutex<ScanState>>, scan_id: u32) {
    scan::lock(&state).close(scan_id);
}

/// The drive list changed: a drive was mounted or unmounted, or its space changed (RF-DRV-4).
/// Carries the whole new list.
#[derive(
    Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type, tauri_specta::Event,
)]
#[tauri_specta(event_name = "drives://changed")]
pub struct DrivesChanged(pub Vec<Drive>);

/// How often the drive list is polled (docs/02-arquitectura.md §4.1; native mount notifications
/// may replace it later).
pub const DRIVE_POLL_INTERVAL: Duration = Duration::from_secs(5);

/// Whether a freshly polled list must be announced: always the first time, then on any change.
fn drives_changed(last: Option<&[Drive]>, next: &[Drive]) -> bool {
    last != Some(next)
}

/// Polls the drive list and emits [`DrivesChanged`] when it differs from the last one.
fn spawn_drive_watcher(app: tauri::AppHandle) {
    thread::spawn(move || {
        let mut last: Option<Vec<Drive>> = None;
        loop {
            if let Ok(list) = drives::list_drives() {
                // A scan whose drive is gone is stopped (D5 of add-scan-progress).
                scan::lock(&app.state::<Mutex<ScanState>>()).check_mounted(&list);
                if drives_changed(last.as_deref(), &list) {
                    // Emitting only fails if the app is shutting down.
                    let _ = DrivesChanged(list.clone()).emit(&app);
                    last = Some(list);
                }
            }
            thread::sleep(DRIVE_POLL_INTERVAL);
        }
    });
}

/// Registers every IPC command and event. Single source for the invoke handler and the generated
/// types.
pub fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            app_info,
            list_drives,
            start_scan,
            cancel_scan,
            close_scan
        ])
        .events(collect_events![DrivesChanged])
}

/// Exports the TypeScript bindings for the registered commands to `path`.
///
/// # Errors
///
/// Returns an error if the types cannot be rendered or the file cannot be written.
pub fn export_bindings(
    builder: &Builder<tauri::Wry>,
    path: impl AsRef<std::path::Path>,
) -> Result<(), specta_typescript::Error> {
    builder.export(specta_typescript::Typescript::default(), path)
}

/// Starts the desktop application.
///
/// # Panics
///
/// Panics if the bindings cannot be exported (debug builds) or the Tauri runtime fails to start.
pub fn run() {
    let builder = specta_builder();

    // Debug builds refresh the generated bindings on start-up (design D4).
    #[cfg(debug_assertions)]
    export_bindings(&builder, BINDINGS_PATH).expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .manage(Mutex::new(ScanState::default()))
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);
            spawn_drive_watcher(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the Barrendero application");
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Fails when `bindings.ts` is out of date. Regenerate with `pnpm bindings`.
    #[test]
    fn bindings_are_up_to_date() {
        let dir = tempfile::tempdir().unwrap();
        let fresh = dir.path().join("bindings.ts");
        export_bindings(&specta_builder(), &fresh).unwrap();

        let expected = std::fs::read_to_string(fresh).unwrap();
        let actual = std::fs::read_to_string(BINDINGS_PATH).unwrap_or_default();
        assert!(
            expected == actual,
            "ui/src/lib/ipc/bindings.ts is out of date; regenerate it with `pnpm bindings`"
        );
    }

    fn drive(id: &str, available: u64) -> Drive {
        Drive {
            id: id.to_owned(),
            label: None,
            mount_point: id.to_owned(),
            kind: drives::DriveKind::Internal,
            media: drives::DriveMedia::Ssd,
            file_system: "APFS".to_owned(),
            is_boot: id == "/",
            space: Some(drives::model::space(100, available)),
        }
    }

    #[test]
    fn the_first_poll_is_always_announced() {
        assert!(drives_changed(None, &[]));
        assert!(drives_changed(None, &[drive("/", 10)]));
    }

    #[test]
    fn mounting_unmounting_and_space_changes_are_announced() {
        let before = [drive("/", 10)];
        assert!(!drives_changed(Some(&before), &before.clone()));
        assert!(drives_changed(
            Some(&before),
            &[drive("/", 10), drive("/Volumes/T7", 5)]
        ));
        assert!(drives_changed(
            Some(&[drive("/", 10), drive("/Volumes/T7", 5)]),
            &before
        ));
        assert!(drives_changed(Some(&before), &[drive("/", 9)]));
    }

    #[test]
    fn the_event_keeps_the_documented_name() {
        assert_eq!(
            <DrivesChanged as tauri_specta::Event>::NAME,
            "drives://changed"
        );
    }

    /// Writes `bindings.ts`. Ignored by default; run through `pnpm bindings`.
    #[test]
    #[ignore = "writes ui/src/lib/ipc/bindings.ts; run with `pnpm bindings`"]
    fn write_bindings() {
        export_bindings(&specta_builder(), BINDINGS_PATH).unwrap();
    }
}
