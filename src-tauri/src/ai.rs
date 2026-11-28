//! «¿Qué es esto?» with the user's Claude Code (add-ai-folder-explain, design D1–D3, D7, D8).
//! This module only runs processes and reads the open scan: what is sent, how the answer is read
//! and checked, and where reports are kept live in `barrendero_core::ai`.
//!
//! Barrendero never reads, stores or sends Claude credentials: it runs the Claude Code the user
//! installed, which uses the session the user signed in with.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use barrendero_core::ai::{
    self, AiError, AiReportRef, AiStatus, Budget, DigestInput, FOLDER_TIMEOUT_SECS, FolderReport,
    PROMPT_VERSION, REPORT_VERSION, Recommendation, ReportStore, RunEnd, SavedReport, SystemEnv,
    TreeContext,
};
use barrendero_core::kind::Os;
use barrendero_core::language::Language;
use barrendero_core::settings::AiModel;
use barrendero_core::tree::{Flags, NodeId};
use serde::{Deserialize, Serialize};

use crate::scan::{self, ScanState};

/// The progress of a query: the model it started with, then the seconds elapsed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AiProgress {
    Started { model: AiModel },
    Elapsed { secs: u32 },
}

/// A report of a folder as the UI shows it, checked against the open tree.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct FolderReportView {
    pub summary: String,
    pub recommendations: Vec<Recommendation>,
    /// Recommendations not shown: not in the scan, outside the folder or repeated.
    pub dropped: u32,
    /// The model that answered, as Claude Code names it (`claude-opus-5-5`).
    pub model: String,
    /// The language it was asked in.
    pub language: Language,
    /// When Claude answered and when the scan it was asked about ended, in ms since 1970.
    #[specta(type = specta_typescript::Number)]
    pub created_at: u64,
    #[specta(type = specta_typescript::Number)]
    pub scanned_at: u64,
    /// The size of the folder when it was asked about, and in the open tree.
    #[specta(type = specta_typescript::Number)]
    pub bytes_at_ask: u64,
    #[specta(type = specta_typescript::Number)]
    pub bytes_now: u64,
}

/// Where Claude Code is, as far as the app knows.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
enum Located {
    #[default]
    NotLookedFor,
    Found(String),
    Missing,
}

/// The query running, if any, and where Claude Code was found.
#[derive(Debug, Default)]
struct Inner {
    running: Option<Arc<AtomicBool>>,
    program: Located,
}

/// The AI of the app: one query at a time, and the saved reports.
#[derive(Debug, Default)]
pub struct AiState {
    inner: Mutex<Inner>,
    store: Option<ReportStore>,
}

impl AiState {
    /// Reports saved in `dir` (`<app_data_dir>/ai`).
    pub fn with_store(dir: PathBuf) -> Self {
        Self {
            store: Some(ReportStore::new(dir)),
            ..Self::default()
        }
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Uses `program` as Claude Code instead of looking for it (tests).
    #[cfg(all(test, unix))]
    fn set_program(&self, program: Option<String>) {
        self.lock().program = program.map_or(Located::Missing, Located::Found);
    }

    /// Claude Code's program, looked for once (or again with `refresh`).
    fn program(&self, refresh: bool) -> Option<String> {
        if !refresh {
            match self.lock().program.clone() {
                Located::Found(program) => return Some(program),
                Located::Missing => return None,
                Located::NotLookedFor => {}
            }
        }
        let found = ai::locate(Os::current(), &SystemEnv);
        self.lock().program = found.clone().map_or(Located::Missing, Located::Found);
        found
    }

    /// Forgets where Claude Code was, so that the next query looks for it again.
    fn forget_program(&self) {
        self.lock().program = Located::NotLookedFor;
    }

    /// Cancels the running query, if any: it ends with [`AiError::Cancelled`] within a moment.
    pub fn cancel(&self) {
        if let Some(cancel) = &self.lock().running {
            cancel.store(true, Ordering::SeqCst);
        }
    }

    fn begin(&self) -> Result<Running<'_>, AiError> {
        let mut inner = self.lock();
        if inner.running.is_some() {
            return Err(AiError::Busy);
        }
        let cancel = Arc::new(AtomicBool::new(false));
        inner.running = Some(Arc::clone(&cancel));
        Ok(Running {
            state: self,
            cancel,
        })
    }
}

/// The running query; forgets itself however it ends.
struct Running<'a> {
    state: &'a AiState,
    cancel: Arc<AtomicBool>,
}

impl Drop for Running<'_> {
    fn drop(&mut self) {
        self.state.lock().running = None;
    }
}

/// What Settings shows about Claude Code (design D3), without using the subscription.
pub fn status(state: &AiState, refresh: bool) -> AiStatus {
    let program = state.program(refresh);
    let status = ai::status_of(program.as_deref());
    if program.is_some() && status == AiStatus::NotInstalled {
        // It was there and no longer starts: look for it again next time.
        state.forget_program();
    }
    status
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

fn home() -> Option<PathBuf> {
    std::env::home_dir()
}

/// What a query needs from Settings.
#[derive(Debug, Clone, Copy)]
pub struct Ask {
    pub enabled: bool,
    pub model: AiModel,
    pub language: Language,
}

/// The view of `saved` against the open tree: its recommendations checked again (D6, D7).
fn view_of(open: &scan::Open, node: NodeId, saved: &SavedReport) -> FolderReportView {
    let home = home();
    let ctx = TreeContext {
        tree: &open.tree,
        protected: &open.protected,
        os: Os::current(),
        home: home.as_deref(),
    };
    let checked = ai::reconcile(&ctx, node, &saved.report.recommendations);
    FolderReportView {
        summary: saved.report.summary.clone(),
        recommendations: checked.recommendations,
        dropped: checked.dropped,
        model: saved.model.clone(),
        language: saved.language,
        created_at: saved.created_at,
        scanned_at: saved.scanned_at,
        bytes_at_ask: saved.bytes_at_ask,
        bytes_now: open.tree.total_bytes(node),
    }
}

/// A folder of the open scan, or why not.
fn folder(open: &scan::Open, node: NodeId) -> Result<(), AiError> {
    if !open.tree.contains(node) || open.tree.flags(node).contains(Flags::FILE) {
        return Err(AiError::NotAFolder);
    }
    Ok(())
}

/// Asks Claude about folder `node` of scan `scan_id` (RF-AI-1..4): sends the digest, reads the
/// answer, saves it and returns it checked against the tree. Nothing is marked or deleted.
///
/// # Errors
///
/// [`AiError`]: off, busy, not a folder, Claude Code missing or not signed in, its errors, a
/// bad answer, the time limit or a cancellation. Nothing is saved then.
pub fn explain(
    scans: &Mutex<ScanState>,
    state: &AiState,
    ask: Ask,
    scan_id: u32,
    node: NodeId,
    progress: &dyn Fn(AiProgress),
) -> Result<FolderReportView, AiError> {
    explain_with(
        scans,
        state,
        ask,
        scan_id,
        node,
        Duration::from_secs(FOLDER_TIMEOUT_SECS),
        progress,
    )
}

fn explain_with(
    scans: &Mutex<ScanState>,
    state: &AiState,
    ask: Ask,
    scan_id: u32,
    node: NodeId,
    timeout: Duration,
    progress: &dyn Fn(AiProgress),
) -> Result<FolderReportView, AiError> {
    if !ask.enabled {
        return Err(AiError::Disabled);
    }
    let running = state.begin()?;
    let home = home();
    let (digest, rel, volume_key, scanned_at, bytes_at_ask) = {
        let scans = scan::lock(scans);
        let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
        folder(open, node)?;
        let input = DigestInput {
            tree: &open.tree,
            classifier: &open.classifier,
            protected: &open.protected,
            os: Os::current(),
            home: home.as_deref(),
            budget: Budget::FOLDER,
        };
        let digest = ai::digest(&input, node).ok_or(AiError::NotAFolder)?;
        (
            digest,
            ai::root_rel_path(&open.tree, node),
            open.volume_key.clone(),
            open.scanned_at,
            open.tree.total_bytes(node),
        )
    };
    let program = state.program(false).ok_or(AiError::NotInstalled)?;
    progress(AiProgress::Started { model: ask.model });
    let call = ai::explain_folder_call(&digest, ask.language, ask.model);
    let tick = |secs| progress(AiProgress::Elapsed { secs });
    let stdout = match ai::run_claude(&program, &call, timeout, &running.cancel, &tick) {
        RunEnd::Output(stdout) => stdout,
        RunEnd::NotStarted(_) => {
            state.forget_program();
            return Err(AiError::NotInstalled);
        }
        RunEnd::Timeout => return Err(AiError::Timeout),
        RunEnd::Cancelled => return Err(AiError::Cancelled),
    };
    let auth = || ai::auth_status(&program);
    let answer = ai::classify(ai::parse_output::<FolderReport>(&stdout), auth)?;
    let saved = SavedReport {
        version: REPORT_VERSION,
        kind: "folder".to_owned(),
        root_rel_path: rel,
        created_at: now_ms(),
        model: answer.model,
        language: ask.language,
        prompt_version: PROMPT_VERSION,
        scanned_at,
        bytes_at_ask,
        digest,
        report: answer.report,
    };
    if let Some(store) = &state.store {
        // Not being able to save does not hide the answer: it is shown, just not kept.
        let _ = store.save(&volume_key, &saved);
    }
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    folder(open, node)?;
    Ok(view_of(open, node, &saved))
}

/// The saved report of folder `node`, checked against the open tree, without running Claude Code.
///
/// # Errors
///
/// [`AiError::ScanNotOpen`] or [`AiError::NotAFolder`].
pub fn saved_report(
    scans: &Mutex<ScanState>,
    state: &AiState,
    scan_id: u32,
    node: NodeId,
) -> Result<Option<FolderReportView>, AiError> {
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    folder(open, node)?;
    let Some(store) = &state.store else {
        return Ok(None);
    };
    let rel = ai::root_rel_path(&open.tree, node);
    Ok(store
        .load(&open.volume_key, &rel)
        .map(|saved| view_of(open, node, &saved)))
}

/// Exactly what was sent for folder `node`'s saved report, as indented JSON («Ver lo que se
/// envió»).
///
/// # Errors
///
/// [`AiError::ScanNotOpen`] or [`AiError::NotAFolder`].
pub fn saved_digest(
    scans: &Mutex<ScanState>,
    state: &AiState,
    scan_id: u32,
    node: NodeId,
) -> Result<Option<String>, AiError> {
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    folder(open, node)?;
    let Some(store) = &state.store else {
        return Ok(None);
    };
    let rel = ai::root_rel_path(&open.tree, node);
    Ok(store.load(&open.volume_key, &rel).and_then(|saved| {
        let call = ai::explain_folder_call(&saved.digest, saved.language, AiModel::default());
        let message: serde_json::Value = serde_json::from_str(&call.stdin).ok()?;
        serde_json::to_string_pretty(&message).ok()
    }))
}

/// The folders of the open scan that have a saved report.
///
/// # Errors
///
/// [`AiError::ScanNotOpen`].
pub fn reports(
    scans: &Mutex<ScanState>,
    state: &AiState,
    scan_id: u32,
) -> Result<Vec<AiReportRef>, AiError> {
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    Ok(state
        .store
        .as_ref()
        .map_or_else(Vec::new, |store| store.list(&open.volume_key, &open.tree)))
}

// ---------------------------------------------------------------------------------------------
// Commands (design D8).

fn ask_of(app: &tauri::AppHandle) -> Ask {
    use tauri::Manager;
    let settings = app.state::<Mutex<crate::settings::SettingsState>>();
    let settings = crate::settings::lock(&settings);
    let ai = settings.ai();
    Ask {
        enabled: ai.enabled,
        model: ai.model,
        language: settings.active(),
    }
}

/// What Settings shows about Claude Code: found or not, its version and whether it is signed
/// in. Uses no subscription. `refresh` looks for Claude Code again («Comprobar de nuevo»).
#[tauri::command]
#[specta::specta]
pub(crate) async fn get_ai_status(
    app: tauri::AppHandle,
    refresh: bool,
) -> Result<AiStatus, AiError> {
    use tauri::Manager;
    if !ask_of(&app).enabled {
        return Err(AiError::Disabled);
    }
    tauri::async_runtime::spawn_blocking(move || status(&app.state::<AiState>(), refresh))
        .await
        .map_err(|error| AiError::ServiceError {
            detail: error.to_string(),
        })
}

/// «¿Qué es esto?» (RF-AI-1..4): asks the user's Claude Code about a folder of the open scan,
/// sending an [`AiProgress`] each second, and saves the report. Marks and deletes nothing.
#[tauri::command]
#[specta::specta]
pub(crate) async fn explain_folder(
    app: tauri::AppHandle,
    scan_id: u32,
    node: NodeId,
    on_progress: tauri::ipc::Channel<AiProgress>,
) -> Result<FolderReportView, AiError> {
    use tauri::Manager;
    let ask = ask_of(&app);
    tauri::async_runtime::spawn_blocking(move || {
        explain(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<AiState>(),
            ask,
            scan_id,
            node,
            &|progress| {
                // The UI may have gone away; the query still ends and its report is saved.
                let _ = on_progress.send(progress);
            },
        )
    })
    .await
    .map_err(|error| AiError::ServiceError {
        detail: error.to_string(),
    })?
}

/// Cancels the running query, if any: it ends with the code `cancelled` and nothing is saved.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn cancel_ai(state: tauri::State<'_, AiState>) {
    state.cancel();
}

/// The folders of scan `scan_id` with a saved report (for the selection card).
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn list_ai_reports(
    scans: tauri::State<'_, Mutex<ScanState>>,
    state: tauri::State<'_, AiState>,
    scan_id: u32,
) -> Result<Vec<AiReportRef>, AiError> {
    reports(&scans, &state, scan_id)
}

/// The saved report of a folder, checked against the open tree, or `null`. Never runs Claude
/// Code.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_ai_report(
    scans: tauri::State<'_, Mutex<ScanState>>,
    state: tauri::State<'_, AiState>,
    scan_id: u32,
    node: NodeId,
) -> Result<Option<FolderReportView>, AiError> {
    saved_report(&scans, &state, scan_id, node)
}

/// Exactly what was sent for a folder's saved report, as indented JSON, or `null`.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_ai_report_digest(
    scans: tauri::State<'_, Mutex<ScanState>>,
    state: tauri::State<'_, AiState>,
    scan_id: u32,
    node: NodeId,
) -> Result<Option<String>, AiError> {
    saved_digest(&scans, &state, scan_id, node)
}

#[cfg(all(test, unix))]
mod tests {
    //! With a fake `claude`: a shell script in a temporary folder that answers with a prepared
    //! output, sleeps or fails. Everything happens inside temporary folders.

    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    use std::thread;
    use std::time::Instant;

    use barrendero_core::cache::ScanStore;
    use barrendero_core::kind::Classifier;
    use barrendero_core::protected::Protector;

    use super::*;
    use crate::saved::Saver;

    struct Fixture {
        _dir: tempfile::TempDir,
        base: PathBuf,
        root: PathBuf,
        scans: Mutex<ScanState>,
        state: AiState,
        id: u32,
    }

    const ASK: Ask = Ask {
        enabled: true,
        model: AiModel::Haiku,
        language: Language::Es,
    };

    /// A scanned temporary folder `analizada/{web/{node_modules, index.js}, privada, otra}`, with
    /// `privada` protected, and reports kept in a temporary store.
    fn fixture() -> Fixture {
        let dir = tempfile::tempdir().unwrap();
        let base = fs::canonicalize(dir.path()).unwrap();
        let root = base.join("analizada");
        fs::create_dir_all(root.join("web/node_modules/a")).unwrap();
        fs::write(root.join("web/node_modules/a/big.js"), vec![1u8; 400_000]).unwrap();
        fs::write(root.join("web/index.js"), vec![1u8; 10_000]).unwrap();
        fs::create_dir_all(root.join("web/privada")).unwrap();
        fs::write(root.join("web/privada/x"), vec![1u8; 30_000]).unwrap();
        fs::create_dir_all(root.join("otra")).unwrap();
        let saver = Saver::start(ScanStore::new(base.join("scans")));
        let scans = Mutex::new(ScanState::with_saver(saver));
        let privada = root.join("web/privada");
        let mut begun = scan::lock(&scans)
            .begin(
                "/Volumes/T7",
                Classifier::new(Os::current(), None, false),
                Arc::new(Protector::only(Os::current(), &[privada.as_path()])),
            )
            .unwrap();
        "uuid:T7".clone_into(&mut begun.volume_key);
        scan::run(&scans, &begun, &root, 0, &|| true, &|| Some(1), &|_| {});
        Fixture {
            _dir: dir,
            state: AiState::with_store(base.join("ai")),
            base,
            root,
            scans,
            id: begun.id,
        }
    }

    fn node(f: &Fixture, relative: &str) -> NodeId {
        let scans = scan::lock(&f.scans);
        let tree = &scans.open(f.id).unwrap().tree;
        tree.find_path(&f.root.join(relative)).unwrap()
    }

    /// A fake `claude` that saves its arguments and standard input next to it and then runs
    /// `body` (for `-p`); `--version` and `auth status` answer as a signed-in Claude Code.
    fn fake_claude(f: &Fixture, body: &str) -> String {
        let path = f.base.join("claude");
        let script = format!(
            "#!/bin/sh\n\
             if [ \"$1\" = \"--version\" ]; then echo '2.1.332 (Claude Code)'; exit 0; fi\n\
             if [ \"$1\" = \"auth\" ]; then echo '{{\"loggedIn\": true, \"subscriptionType\": \"max\", \"email\": \"ana@example.com\"}}'; exit 0; fi\n\
             printf '%s\\n' \"$@\" > '{base}/args.txt'\n\
             cat > '{base}/sent.json'\n\
             ls > '{base}/cwd.txt'\n\
             {body}\n",
            base = f.base.display()
        );
        fs::write(&path, script).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
        let program = path.to_string_lossy().into_owned();
        f.state.set_program(Some(program.clone()));
        program
    }

    /// A fake answer about `web`: `node_modules` (delete its contents), the protected folder
    /// (delete: must come out as review) and a path that is not in the scan.
    fn answer(f: &Fixture) -> String {
        let web = f.root.join("web").display().to_string();
        let output = serde_json::json!({
            "type": "result",
            "is_error": false,
            "result": "",
            "modelUsage": { "claude-haiku-5-5": { "outputTokens": 120 } },
            "structured_output": {
                "summary": "Un proyecto web.",
                "recommendations": [
                    { "path": format!("{web}/node_modules"), "action": "deleteContents", "safety": "safe", "reason": "Se regenera con npm install.", "estimatedBytes": 1 },
                    { "path": format!("{web}/privada"), "action": "delete", "safety": "safe", "reason": "No.", "estimatedBytes": 1 },
                    { "path": format!("{web}/no-existe"), "action": "delete", "safety": "safe", "reason": "Inventada.", "estimatedBytes": 1 }
                ]
            }
        });
        let file = f.base.join("answer.json");
        fs::write(&file, output.to_string()).unwrap();
        format!("cat '{}'", file.display())
    }

    #[test]
    fn a_query_saves_the_report_and_checks_it_against_the_tree() {
        let f = fixture();
        let body = answer(&f);
        fake_claude(&f, &body);
        let web = node(&f, "web");
        let seen = Mutex::new(Vec::new());
        let view = explain(&f.scans, &f.state, ASK, f.id, web, &|p| {
            seen.lock().unwrap().push(p);
        })
        .unwrap();
        assert_eq!(view.summary, "Un proyecto web.");
        assert_eq!(view.model, "claude-haiku-5-5");
        assert_eq!(view.dropped, 1);
        assert_eq!(view.recommendations.len(), 2);
        assert_eq!(view.recommendations[0].node, node(&f, "web/node_modules"));
        assert_eq!(view.recommendations[0].action, ai::Action::DeleteContents);
        // RF-PRT-1: the protected folder never comes out as «delete».
        assert!(view.recommendations[1].protected);
        assert_eq!(view.recommendations[1].action, ai::Action::Review);
        assert_eq!(view.bytes_now, view.bytes_at_ask);
        assert_eq!(
            seen.lock().unwrap().first(),
            Some(&AiProgress::Started {
                model: AiModel::Haiku
            })
        );

        // What was sent: the digest, in Spanish, with no tools and the prompt in a file.
        let sent: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(f.base.join("sent.json")).unwrap()).unwrap();
        assert_eq!(sent["task"], "explainFolder");
        assert_eq!(sent["language"], "es");
        assert_eq!(sent["digest"]["focus"]["bytes"], view.bytes_at_ask);
        let args = fs::read_to_string(f.base.join("args.txt")).unwrap();
        assert!(args.lines().any(|l| l == "--tools"));
        assert!(args.lines().any(|l| l == "haiku"));
        let cwd = fs::read_to_string(f.base.join("cwd.txt")).unwrap();
        assert!(cwd.contains(ai::SYSTEM_PROMPT_FILE));

        // Saved: listed for the card, reopened without Claude Code, and what was sent.
        assert_eq!(reports(&f.scans, &f.state, f.id).unwrap()[0].node, web);
        fake_claude(&f, "exit 99");
        let again = saved_report(&f.scans, &f.state, f.id, web)
            .unwrap()
            .unwrap();
        assert_eq!(again.recommendations, view.recommendations);
        let digest = saved_digest(&f.scans, &f.state, f.id, web)
            .unwrap()
            .unwrap();
        assert!(digest.contains("\"explainFolder\""));
        assert!(
            saved_report(&f.scans, &f.state, f.id, node(&f, "otra"))
                .unwrap()
                .is_none()
        );
    }

    #[test]
    fn cancelling_stops_claude_code_and_saves_nothing() {
        let f = fixture();
        fake_claude(&f, "sleep 30");
        let web = node(&f, "web");
        let started = Instant::now();
        let result = thread::scope(|s| {
            let query = s.spawn(|| explain(&f.scans, &f.state, ASK, f.id, web, &|_| {}));
            thread::sleep(Duration::from_millis(400));
            // One query at a time.
            assert_eq!(
                explain(&f.scans, &f.state, ASK, f.id, web, &|_| {}).unwrap_err(),
                AiError::Busy
            );
            f.state.cancel();
            query.join().unwrap()
        });
        assert_eq!(result.unwrap_err(), AiError::Cancelled);
        assert!(started.elapsed() < Duration::from_secs(5));
        assert_eq!(reports(&f.scans, &f.state, f.id).unwrap(), []);
        // And the next query can start.
        let body = answer(&f);
        fake_claude(&f, &body);
        assert!(explain(&f.scans, &f.state, ASK, f.id, web, &|_| {}).is_ok());
    }

    #[test]
    fn the_time_limit_stops_claude_code() {
        let f = fixture();
        fake_claude(&f, "sleep 30");
        let web = node(&f, "web");
        let result = explain_with(
            &f.scans,
            &f.state,
            ASK,
            f.id,
            web,
            Duration::from_secs(1),
            &|_| {},
        );
        assert_eq!(result.unwrap_err(), AiError::Timeout);
    }

    #[test]
    fn errors_of_claude_code_are_classified() {
        let f = fixture();
        let web = node(&f, "web");
        let not_logged = format!(
            "cat '{}/../crates/barrendero-core/tests/fixtures/ai/not-logged-in.json'",
            env!("CARGO_MANIFEST_DIR")
        );
        fake_claude(&f, &not_logged);
        assert!(matches!(
            explain(&f.scans, &f.state, ASK, f.id, web, &|_| {}),
            Err(AiError::NotLoggedIn { .. })
        ));
        fake_claude(&f, "echo 'not json'");
        assert!(matches!(
            explain(&f.scans, &f.state, ASK, f.id, web, &|_| {}),
            Err(AiError::BadResponse { .. })
        ));
        f.state
            .set_program(Some(f.base.join("no-such-claude").display().to_string()));
        assert_eq!(
            explain(&f.scans, &f.state, ASK, f.id, web, &|_| {}).unwrap_err(),
            AiError::NotInstalled
        );
        assert_eq!(reports(&f.scans, &f.state, f.id).unwrap(), []);
    }

    #[test]
    fn off_a_file_or_a_closed_scan_are_refused_without_running_anything() {
        let f = fixture();
        fake_claude(&f, "touch ran; exit 1");
        let web = node(&f, "web");
        let off = Ask {
            enabled: false,
            ..ASK
        };
        assert_eq!(
            explain(&f.scans, &f.state, off, f.id, web, &|_| {}).unwrap_err(),
            AiError::Disabled
        );
        // Small files are not nodes (only those of 1 GB or more): a node that is not in the tree.
        let file = NodeId::from_index(999_999);
        assert_eq!(
            explain(&f.scans, &f.state, ASK, f.id, file, &|_| {}).unwrap_err(),
            AiError::NotAFolder
        );
        assert_eq!(
            explain(&f.scans, &f.state, ASK, f.id + 1, web, &|_| {}).unwrap_err(),
            AiError::ScanNotOpen
        );
        assert!(!f.base.join("args.txt").exists());
    }

    #[test]
    fn the_status_reads_version_and_session_without_the_account() {
        let f = fixture();
        fake_claude(&f, "exit 1");
        assert_eq!(
            status(&f.state, false),
            AiStatus::Ready {
                version: "2.1.332".to_owned(),
                subscription: Some("max".to_owned())
            }
        );
        assert!(!format!("{:?}", status(&f.state, false)).contains("example.com"));
        f.state.set_program(None);
        assert_eq!(status(&f.state, false), AiStatus::NotInstalled);
    }
}
