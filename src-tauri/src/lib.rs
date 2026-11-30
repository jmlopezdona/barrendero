//! Tauri layer: exposes `barrendero-core` as IPC commands. No business logic lives here.

pub mod ai;
pub mod delete;
pub mod menu;
pub mod permissions;
pub mod rescan;
pub mod saved;
pub mod scan;
pub mod settings;
pub mod suggest;
pub mod theme;

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use barrendero_core::AppInfo;
use barrendero_core::cache::ScanStore;
use barrendero_core::children::FolderChildren;
use barrendero_core::delete::{
    DeleteMode, SystemTrash, SystemTrashes, TrashEnv, TrashLocation, trash_location,
};
use barrendero_core::drives::{self, Drive};
use barrendero_core::kind::{Classifier, Os};
use barrendero_core::language::{Language, pick_language};
use barrendero_core::protected::{ProtectedInputs, Protector, app_dir_of};
use barrendero_core::tree::NodeId;
use barrendero_core::view::View;
use delete::{
    DeleteError, DeleteProgress, DeleteReport, DeleteState, EmptyTrashError, EmptyTrashReport,
    TrashInfo, UndoError, UndoReport,
};
use rescan::{RescanError, RescanProgress, RescanReport, RescanState};
use saved::{OpenSavedScanError, SavedScan, Saver};
use scan::{
    ActionError, Fraction, NodeDetail, ScanDrift, ScanEvent, ScanState, StartScanError, TreeError,
    TreeSummary,
};
use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri::ipc::Channel;
use tauri_plugin_clipboard_manager::ClipboardExt;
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

/// Environment variable that forces the interface language in debug builds (`es` or `en`).
/// Release builds ignore it.
#[cfg(debug_assertions)]
pub const LANGUAGE_OVERRIDE_VAR: &str = "BARRENDERO_LANG";

/// The language forced by [`LANGUAGE_OVERRIDE_VAR`], if its value is a supported one.
#[cfg(debug_assertions)]
fn language_override(value: Option<&str>) -> Option<Language> {
    match value?.trim() {
        "es" => Some(Language::Es),
        "en" => Some(Language::En),
        _ => None,
    }
}

/// The language the system gives (RNF-9): the first of the OS's preferred languages that is
/// Spanish or English, or English. Debug builds take `BARRENDERO_LANG` as the system's language
/// (add-language-setting, D4), so a language chosen in Settings still wins over it.
fn system_language() -> Language {
    #[cfg(debug_assertions)]
    if let Some(forced) = language_override(std::env::var(LANGUAGE_OVERRIDE_VAR).ok().as_deref()) {
        return forced;
    }
    let preferred: Vec<String> = sys_locale::get_locales().collect();
    pick_language(preferred.iter().map(String::as_str))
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

/// The protected paths of this machine (design D2 of `add-protected-paths`): the standard
/// folders come from Tauri, which on Windows reads the Known Folders, so a Desktop moved to
/// `OneDrive` is protected where it really is.
fn protector(app: &tauri::AppHandle) -> Protector {
    let paths = app.path();
    let standard_dirs = [
        paths.desktop_dir(),
        paths.document_dir(),
        paths.download_dir(),
        paths.picture_dir(),
        paths.audio_dir(),
        paths.video_dir(),
        paths.public_dir(),
    ]
    .into_iter()
    .filter_map(Result::ok)
    .collect();
    let inputs = ProtectedInputs {
        home: paths.home_dir().ok(),
        standard_dirs,
        app_dir: std::env::current_exe()
            .ok()
            .map(|exe| app_dir_of(Os::current(), &exe)),
        ..ProtectedInputs::from_env()
    };
    Protector::new(Os::current(), &inputs)
}

/// Starts scanning a drive (RF-SCN-2..4). Returns the scan id at once; the scan runs on a thread
/// of its own and sends its events through `on_event`: `started`, `progress`…, then one
/// `finished` or `failed`. Rejects with a [`StartScanError`] code if the drive is gone, does not
/// respond, or another scan is running.
#[tauri::command]
#[specta::specta]
async fn start_scan(
    app: tauri::AppHandle,
    drive_id: String,
    on_event: Channel<ScanEvent>,
) -> Result<u32, StartScanError> {
    let unavailable = |detail: String| StartScanError::DrivesUnavailable { detail };
    let drives = tauri::async_runtime::spawn_blocking(drives::list_drives)
        .await
        .map_err(|error| unavailable(error.to_string()))?
        .map_err(|error| unavailable(error.to_string()))?;
    let target = scan::target(&drives, &drive_id)?;
    let classifier = Classifier::for_scan(&target.root, target.is_boot);
    let protector = Arc::new(protector(&app));
    let mut begun =
        scan::lock(&app.state::<Mutex<ScanState>>()).begin(&drive_id, classifier, protector)?;
    begun.volume_key.clone_from(&target.volume_key);
    let id = begun.id;
    thread::spawn(move || {
        let state = app.state::<Mutex<ScanState>>();
        let root = target.root;
        let still_mounted = || root.exists();
        let used_now = || scan::used_bytes_of(&drive_id);
        scan::run(
            &state,
            &begun,
            &root,
            target.used_bytes,
            &still_mounted,
            &used_now,
            &|event| {
                // The UI may have gone away; the scan still ends and records its result.
                let _ = on_event.send(event);
            },
        );
    });
    Ok(id)
}

/// The saved scan of each mounted drive that has one (RF-DRV-5, RF-CCH-1; add-scan-cache):
/// when it ended and whether it is complete. Reads only the headers of the saved files.
#[tauri::command]
#[specta::specta]
async fn list_saved_scans(app: tauri::AppHandle) -> Result<Vec<SavedScan>, String> {
    let Some(saver) = app.try_state::<Saver>().map(|s| s.inner().clone()) else {
        return Ok(Vec::new());
    };
    tauri::async_runtime::spawn_blocking(move || {
        let drives = drives::list_drives().map_err(|error| error.to_string())?;
        Ok(saved::list(saver.store(), &drives))
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Opens the saved scan of a drive without scanning it (RF-CCH-1; add-scan-cache), in place of
/// the open one, and returns its scan id, as `start_scan` does. Rejects with an
/// [`OpenSavedScanError`] code; a damaged saved scan is deleted.
#[tauri::command]
#[specta::specta]
async fn open_saved_scan(
    app: tauri::AppHandle,
    drive_id: String,
) -> Result<u32, OpenSavedScanError> {
    let Some(saver) = app.try_state::<Saver>().map(|s| s.inner().clone()) else {
        return Err(OpenSavedScanError::NoSavedScan);
    };
    let protector = Arc::new(protector(&app));
    tauri::async_runtime::spawn_blocking(move || {
        let drives = drives::list_drives().map_err(|_| OpenSavedScanError::DriveGone)?;
        saved::open(
            &app.state::<Mutex<ScanState>>(),
            saver.store(),
            &drives,
            &drive_id,
            protector,
        )
    })
    .await
    .map_err(|_| OpenSavedScanError::NoSavedScan)?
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
fn close_scan(
    state: tauri::State<'_, Mutex<ScanState>>,
    ai: tauri::State<'_, ai::AiState>,
    scan_id: u32,
) {
    // The analysis of its drive with Claude stops and saves nothing (add-ai-drive-analysis).
    ai.cancel_scan(scan_id);
    scan::lock(&state).close(scan_id);
}

/// Totals of the tree of a finished scan. Rejects with `scanNotOpen` if the scan is running,
/// closed or replaced.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn get_tree_summary(
    state: tauri::State<'_, Mutex<ScanState>>,
    deletions: tauri::State<'_, Mutex<DeleteState>>,
    scan_id: u32,
) -> Result<TreeSummary, TreeError> {
    scan::tree_summary(&scan::lock(&state), scan_id, &delete::lock(&deletions))
}

/// The visible blocks from `focus` down, `depth` levels (2 to 8), leaving out the ones narrower
/// than `min_fraction` of the focus (at least 0.003) (RF-EXP-1, 3, 10). Rejects with a
/// [`TreeError`] code.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn get_view(
    state: tauri::State<'_, Mutex<ScanState>>,
    scan_id: u32,
    focus: NodeId,
    depth: u8,
    min_fraction: Fraction,
) -> Result<View, TreeError> {
    scan::view(&scan::lock(&state), scan_id, focus, depth, min_fraction.0)
}

/// Details of one folder or large file. Rejects with `scanNotOpen` or `noSuchNode`.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn get_node(
    state: tauri::State<'_, Mutex<ScanState>>,
    scan_id: u32,
    node: NodeId,
) -> Result<NodeDetail, TreeError> {
    scan::node_detail(&scan::lock(&state), scan_id, node)
}

/// The largest children of a folder, for the panel's list (RF-EXP-4, add-folder-panel). Rejects
/// with `scanNotOpen`, `noSuchNode`, `notAFolder` or `invalidLimit` (1 to 1 000).
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn get_children(
    state: tauri::State<'_, Mutex<ScanState>>,
    scan_id: u32,
    node: NodeId,
    limit: u32,
) -> Result<FolderChildren, TreeError> {
    scan::children(&scan::lock(&state), scan_id, node, limit)
}

/// The unreadable folders of a finished scan, sorted by path, and how many there are, for the
/// Explorer's notices (RF-SCN-7, add-explorer-scan-notices). Rejects with `scanNotOpen` or
/// `invalidLimit` (1 to 1 000).
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn get_unreadable_folders(
    state: tauri::State<'_, Mutex<ScanState>>,
    scan_id: u32,
    limit: u32,
) -> Result<scan::UnreadableList, TreeError> {
    scan::unreadable_folders(&scan::lock(&state), scan_id, limit)
}

/// The cleanup suggestions of a finished scan, largest first (RF-SUG-1, 2, 4;
/// add-suggestion-rules): what the built-in rules find in its tree, never anything protected,
/// with the nodes `delete_nodes` would delete. Only the candidates of the rules with conditions
/// are checked on disk, without the scan's lock and with a time limit; not at all on a network
/// drive. Rejects with `scanNotOpen`, or `failed` if the rules cannot be read.
#[tauri::command]
#[specta::specta]
async fn get_suggestions(
    app: tauri::AppHandle,
    scan_id: u32,
) -> Result<suggest::SuggestionList, suggest::SuggestError> {
    let failed = |detail: String| suggest::SuggestError::Failed { detail };
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Mutex<ScanState>>();
        let drive_id = scan::lock(&state).open(scan_id)?.drive_id.clone();
        // Not on a network drive, nor on one no longer listed: a `stat` there can hang.
        let check_disk = drives::list_drives().is_ok_and(|list| {
            list.iter()
                .any(|d| d.id == drive_id && d.kind != drives::DriveKind::Network)
        });
        let ctx = barrendero_core::suggest::SuggestCtx {
            os: Os::current(),
            home: app.path().home_dir().ok(),
        };
        suggest::suggestions(
            &state,
            scan_id,
            &ctx,
            &Arc::new(barrendero_core::suggest::OsProbe),
            check_disk,
            suggest::CHECK_LIMIT,
        )
    })
    .await
    .map_err(|error| failed(error.to_string()))?
}

/// Deletes folders and large files of a finished scan (RF-DEL-3, 4, 7, 9; add-folder-deletion):
/// to the Trash (never for good) or for good, as `mode` says, with no default. Checks the whole
/// request first (protected paths always, RF-PRT-2) and refuses it with a [`DeleteError`] code
/// without touching anything; then deletes item by item, sending a [`DeleteProgress`] after each
/// one, and updates the tree without scanning the disk again. One deletion at a time; views
/// keep answering meanwhile.
#[tauri::command]
#[specta::specta]
async fn delete_nodes(
    app: tauri::AppHandle,
    scan_id: u32,
    nodes: Vec<NodeId>,
    mode: DeleteMode,
    on_progress: Channel<DeleteProgress>,
) -> Result<DeleteReport, DeleteError> {
    tauri::async_runtime::spawn_blocking(move || {
        delete::delete(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<Mutex<DeleteState>>(),
            scan_id,
            &nodes,
            mode,
            &SystemTrash,
            &|progress| {
                // The UI may have gone away; the deletion still ends and updates the tree.
                let _ = on_progress.send(progress);
            },
        )
    })
    .await
    .map_err(|error| DeleteError::Failed {
        detail: error.to_string(),
    })?
}

/// Whether the open scan still matches its drive (RF-SYN-2; add-folder-rescan, D4): the space
/// in use the OS reports now against what the scan expects. Reads the drives, as `list_drives`.
#[tauri::command]
#[specta::specta]
async fn get_scan_drift(app: tauri::AppHandle, scan_id: u32) -> Result<ScanDrift, TreeError> {
    tauri::async_runtime::spawn_blocking(move || {
        let drives = drives::list_drives().unwrap_or_default();
        scan::scan_drift(
            &scan::lock(&app.state::<Mutex<ScanState>>()),
            scan_id,
            &drives,
        )
    })
    .await
    .map_err(|_| TreeError::ScanNotOpen)?
}

/// Scans one folder of a finished scan again (RF-SYN-1; add-folder-rescan): only that folder,
/// with the scan's options, sending a [`RescanProgress`] as it counts, then grafts it into the
/// tree (its ancestors follow, nothing else is read) and saves the scan. A folder that is gone is
/// taken out of the tree. Refuses with a [`RescanError`] code without changing the tree; one
/// change to the tree at a time.
#[tauri::command]
#[specta::specta]
async fn rescan_folder(
    app: tauri::AppHandle,
    scan_id: u32,
    node: NodeId,
    on_progress: Channel<RescanProgress>,
) -> Result<RescanReport, RescanError> {
    tauri::async_runtime::spawn_blocking(move || {
        rescan::rescan(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<Mutex<DeleteState>>(),
            &app.state::<Mutex<RescanState>>(),
            scan_id,
            node,
            &|progress| {
                // The UI may have gone away; the rescan still ends and updates the tree.
                let _ = on_progress.send(progress);
            },
        )
    })
    .await
    .map_err(|error| RescanError::Failed {
        detail: error.to_string(),
    })?
}

/// Cancels the rescan of a folder of scan `scan_id`, if one is running: it ends with the code
/// `cancelled` and the tree as it was.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn cancel_rescan(state: tauri::State<'_, Mutex<RescanState>>, scan_id: u32) {
    rescan::cancel(&state, scan_id);
}

/// Undoes the last deletion to the Trash of a scan (RF-DEL-6; add-undo-delete): moves each item
/// back to its place, never over something that took it (that one stays in the Trash), and puts
/// it back in the tree without scanning. `undo_id` is the one `delete_nodes` gave; the paths come
/// from the backend, never from the UI. Refuses with an [`UndoError`] code without touching
/// anything.
#[tauri::command]
#[specta::specta]
async fn undo_delete(
    app: tauri::AppHandle,
    scan_id: u32,
    undo_id: u32,
) -> Result<UndoReport, UndoError> {
    tauri::async_runtime::spawn_blocking(move || {
        delete::undo(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<Mutex<DeleteState>>(),
            scan_id,
            undo_id,
            &SystemTrash,
        )
    })
    .await
    .map_err(|error| UndoError::Failed {
        detail: error.to_string(),
    })?
}

/// The drives of the system, for the Trash commands.
fn drives_for_trash() -> Result<Vec<Drive>, EmptyTrashError> {
    drives::list_drives().map_err(|error| EmptyTrashError::Failed {
        detail: error.to_string(),
    })
}

/// How the Trash of a drive is (RF-DEL-10; add-empty-trash): its total size and items, or that
/// it cannot be read (macOS without Full Disk Access) or does not exist, with what Barrendero
/// moved to it. The location comes from the backend, never from the UI.
#[tauri::command]
#[specta::specta]
async fn get_trash_info(
    app: tauri::AppHandle,
    drive_id: String,
) -> Result<TrashInfo, EmptyTrashError> {
    tauri::async_runtime::spawn_blocking(move || {
        delete::trash_info(
            &app.state::<Mutex<DeleteState>>(),
            &drives_for_trash()?,
            &drive_id,
            &SystemTrashes::default(),
        )
    })
    .await
    .map_err(|error| EmptyTrashError::Failed {
        detail: error.to_string(),
    })?
}

/// Empties the Trash of a drive for good, after the UI's confirmation (RF-DEL-10;
/// add-empty-trash): only what is inside the Trash of that drive, never following links nor
/// entering another volume. Counts as a deletion. If scan `scan_id` is open and holds the Trash
/// folder, only that folder is read again. Refuses with an [`EmptyTrashError`] code without
/// touching anything.
#[tauri::command]
#[specta::specta]
async fn empty_trash(
    app: tauri::AppHandle,
    drive_id: String,
    scan_id: Option<u32>,
) -> Result<EmptyTrashReport, EmptyTrashError> {
    tauri::async_runtime::spawn_blocking(move || {
        delete::empty_trash(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<Mutex<DeleteState>>(),
            &drives_for_trash()?,
            &drive_id,
            scan_id,
            &SystemTrashes::default(),
        )
    })
    .await
    .map_err(|error| EmptyTrashError::Failed {
        detail: error.to_string(),
    })?
}

/// Opens the Trash of a drive in Finder or File Explorer, to empty it there when Barrendero
/// cannot read it (macOS without Full Disk Access; add-empty-trash D5).
#[tauri::command]
#[specta::specta]
async fn open_trash(drive_id: String) -> Result<(), EmptyTrashError> {
    let drives = tauri::async_runtime::spawn_blocking(drives_for_trash)
        .await
        .map_err(|error| EmptyTrashError::Failed {
            detail: error.to_string(),
        })??;
    let drive = drives
        .iter()
        .find(|d| d.id == drive_id)
        .ok_or(EmptyTrashError::NotADrive)?;
    let failed = |error: &dyn std::fmt::Display| EmptyTrashError::Failed {
        detail: error.to_string(),
    };
    match trash_location(drive, &TrashEnv::current()) {
        TrashLocation::Folder { path, .. } => {
            tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|e| failed(&e))
        }
        // By its full path, never looked for in the `PATH` (harden-ai-explain D5).
        TrashLocation::RecycleBin { .. } => {
            std::process::Command::new(barrendero_core::ai::in_windows_dir(
                std::env::var("SystemRoot").ok().as_deref(),
                "explorer.exe",
            ))
            .arg("shell:RecycleBinFolder")
            .spawn()
            .map(drop)
            .map_err(|e| failed(&e))
        }
        TrashLocation::None => Err(EmptyTrashError::NoTrash),
    }
}

/// Opens Finder or File Explorer with the node selected (RF-EXP-6). The path comes from the
/// tree, never from the UI. Rejects with an [`ActionError`] code (`pathGone` if it is no longer
/// on the disk). Synchronous, so it runs on the main thread, as `AppKit` expects.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
fn reveal_in_file_manager(
    state: tauri::State<'_, Mutex<ScanState>>,
    scan_id: u32,
    node: NodeId,
) -> Result<(), ActionError> {
    let path = scan::node_path(&scan::lock(&state), scan_id, node)?;
    let path = scan::still_there(path)?;
    tauri_plugin_opener::reveal_item_in_dir(&path).map_err(|error| ActionError::Failed {
        detail: error.to_string(),
    })
}

/// Copies the full path of the node to the system clipboard (RF-EXP-9). The path comes from the
/// tree, never from the UI.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State and AppHandle by value"
)]
fn copy_path(
    app: tauri::AppHandle,
    state: tauri::State<'_, Mutex<ScanState>>,
    scan_id: u32,
    node: NodeId,
) -> Result<(), ActionError> {
    let path = scan::node_path(&scan::lock(&state), scan_id, node)?;
    app.clipboard()
        .write_text(path.to_string_lossy())
        .map_err(|error| ActionError::Failed {
            detail: error.to_string(),
        })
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
            settings::get_language,
            settings::get_language_setting,
            settings::set_language_choice,
            settings::get_appearance_setting,
            settings::set_appearance_choice,
            settings::get_ai_settings,
            settings::set_ai_enabled,
            settings::set_ai_model,
            ai::get_ai_status,
            ai::explain_folder,
            ai::cancel_ai,
            ai::list_ai_reports,
            ai::get_ai_report,
            ai::get_ai_report_digest,
            ai::analyze_drive,
            ai::get_drive_report,
            ai::get_drive_report_digest,
            list_drives,
            start_scan,
            list_saved_scans,
            open_saved_scan,
            cancel_scan,
            close_scan,
            get_tree_summary,
            get_view,
            get_node,
            get_children,
            get_unreadable_folders,
            get_suggestions,
            get_scan_drift,
            rescan_folder,
            cancel_rescan,
            delete_nodes,
            undo_delete,
            get_trash_info,
            empty_trash,
            open_trash,
            reveal_in_file_manager,
            copy_path,
            permissions::check_permissions,
            permissions::open_permission_settings,
            permissions::restart_app,
            permissions::relaunch_elevated
        ])
        .events(collect_events![DrivesChanged, menu::OpenSettings])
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
        // Used only from Rust (`copy_path`): the window's capability grants it nothing (RNF-6).
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(Mutex::new(DeleteState::default()))
        .manage(Mutex::new(RescanState::default()))
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);
            // Settings live in the app's config folder (add-language-setting, D3); the menu of
            // macOS is built in the chosen language before the window shows anything.
            let settings =
                settings::SettingsState::load(app.path().app_config_dir().ok(), system_language());
            menu::install(app.handle(), settings.active());
            // add-light-theme (D4): the window is created hidden and shown once it has the theme
            // and background of the chosen appearance, so it never flashes the other theme.
            if let Some(window) = app.get_webview_window("main") {
                theme::apply(&window, settings.appearance());
                let _ = window.show();
                // With «Igual que el sistema», the background follows the system when it changes
                // (the webview repaints itself through prefers-color-scheme).
                let handle = app.handle().clone();
                let follower = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::ThemeChanged(system) = event {
                        let state = handle.state::<Mutex<settings::SettingsState>>();
                        let choice = settings::lock(&state).appearance();
                        let shown = barrendero_core::settings::effective_theme(
                            choice,
                            theme::from_tauri(*system),
                        );
                        let _ = follower.set_background_color(Some(theme::background(shown)));
                    }
                });
            }
            app.manage(Mutex::new(settings));
            app.on_menu_event(|app, event| {
                if event.id() == menu::SETTINGS_ITEM_ID {
                    // Emitting only fails if the app is shutting down.
                    let _ = menu::OpenSettings.emit(app);
                }
            });
            // Saved scans live in the app's data folder (add-scan-cache, D2): without one,
            // nothing is saved and no drive offers its last scan.
            let scans = match app.path().app_data_dir() {
                Ok(dir) => {
                    let saver = Saver::start(ScanStore::new(dir.join("scans")));
                    app.manage(saver.clone());
                    ScanState::with_saver(saver)
                }
                Err(_) => ScanState::default(),
            };
            app.manage(Mutex::new(scans));
            // The reports of the AI live next to the saved scans (add-ai-folder-explain, D7).
            app.manage(match app.path().app_data_dir() {
                Ok(dir) => ai::AiState::with_store(dir.join("ai")),
                Err(_) => ai::AiState::default(),
            });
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
            volume_key: format!("uuid:{id}"),
        }
    }

    #[test]
    #[cfg(debug_assertions)]
    fn the_override_accepts_only_supported_languages() {
        assert_eq!(language_override(Some("es")), Some(Language::Es));
        assert_eq!(language_override(Some("en")), Some(Language::En));
        assert_eq!(language_override(Some(" en ")), Some(Language::En));
        assert_eq!(language_override(Some("de")), None);
        assert_eq!(language_override(Some("")), None);
        assert_eq!(language_override(None), None);
    }

    #[test]
    fn start_scan_errors_are_codes() {
        let json = |error: &StartScanError| serde_json::to_value(error).unwrap();
        assert_eq!(
            json(&StartScanError::AlreadyRunning),
            serde_json::json!({ "code": "alreadyRunning" })
        );
        assert_eq!(
            json(&StartScanError::DrivesUnavailable {
                detail: "denied".to_owned()
            }),
            serde_json::json!({ "code": "drivesUnavailable", "detail": "denied" })
        );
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
