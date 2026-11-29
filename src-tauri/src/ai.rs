//! «¿Qué es esto?» with the user's Claude Code (add-ai-folder-explain, design D1–D3, D7, D8).
//! This module only runs processes and reads the open scan: what is sent, how the answer is read
//! and checked, and where reports are kept live in `barrendero_core::ai`.
//!
//! Barrendero never reads, stores or sends Claude credentials: it runs the Claude Code the user
//! installed, which uses the session the user signed in with.
//!
//! «Analizar la unidad con Claude» (add-ai-drive-analysis, D5) uses the same Claude Code, one
//! query at a time with «¿Qué es esto?», and is cancelled when its scan is closed.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use barrendero_core::ai::{
    self, AiError, AiReportRef, AiStatus, Budget, DRIVE_TIMEOUT_SECS, DigestInput, DriveFacts,
    DriveReport, FOLDER_TIMEOUT_SECS, FolderReport, PROMPT_VERSION, REPORT_VERSION, Recommendation,
    ReportStore, RuleSuggestion, RunEnd, SavedDriveReport, SavedReport, SystemEnv, TreeContext,
    Vouched,
};
use barrendero_core::kind::Os;
use barrendero_core::language::Language;
use barrendero_core::settings::AiModel;
use barrendero_core::suggest::Suggestion;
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

/// The analysis of the whole drive as the UI shows it (D5 of add-ai-drive-analysis), checked
/// against the open tree and without what the rules suggest now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct DriveReportView {
    pub overview: String,
    pub recommendations: Vec<Recommendation>,
    /// The model that answered, as Claude Code names it (`claude-opus-5-5`).
    pub model: String,
    /// The language it was asked in.
    pub language: Language,
    /// When Claude answered, in ms since 1970.
    #[specta(type = specta_typescript::Number)]
    pub created_at: u64,
    /// Space used on the drive when asking, and now (`null` if the drive does not say).
    #[specta(type = specta_typescript::Number)]
    pub used_at_ask: u64,
    #[specta(type = Option<specta_typescript::Number>)]
    pub used_now: Option<u64>,
    /// How much the space used changed since, only if it changed a lot (> 5 % or > 10 GB).
    #[specta(type = Option<specta_typescript::Number>)]
    pub drift_bytes: Option<i64>,
    /// Recommendations not shown: not in the scan (or repeated), and already in a suggestion of
    /// the rules.
    pub dropped_not_in_scan: u32,
    pub dropped_rule_overlap: u32,
}

/// What the analysis of a drive needs from outside the tree: the drive now, as the OS reports it,
/// and the suggestions of the rules (the same function as `get_suggestions`).
pub struct DriveNow<'a> {
    pub free: u64,
    pub used: Option<u64>,
    /// Bytes in the Trash of the drive; `None` when unknown.
    pub trash_bytes: Option<u64>,
    pub rules: &'a dyn Fn() -> Result<Vec<Suggestion>, AiError>,
}

impl std::fmt::Debug for DriveNow<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DriveNow")
            .field("free", &self.free)
            .field("used", &self.used)
            .field("trash_bytes", &self.trash_bytes)
            .finish_non_exhaustive()
    }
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
    /// The scan the running analysis of a drive belongs to: closing it cancels the query.
    running_scan: Option<u32>,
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

    /// Cancels the analysis of a drive of scan `scan_id`, if it is running: the scan is being
    /// closed (back to Drives), and nothing of it is saved.
    pub fn cancel_scan(&self, scan_id: u32) {
        let inner = self.lock();
        if inner.running_scan == Some(scan_id)
            && let Some(cancel) = &inner.running
        {
            cancel.store(true, Ordering::SeqCst);
        }
    }

    fn begin(&self, scan: Option<u32>) -> Result<Running<'_>, AiError> {
        let mut inner = self.lock();
        if inner.running.is_some() {
            return Err(AiError::Busy);
        }
        let cancel = Arc::new(AtomicBool::new(false));
        inner.running = Some(Arc::clone(&cancel));
        inner.running_scan = scan;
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
        let mut inner = self.state.lock();
        inner.running = None;
        inner.running_scan = None;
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

/// The suggestions of the rules now, to vouch for Claude's «safe» (D1 of harden-ai-explain):
/// empty if they fail or do not end in time, and then only a cache backs «safe».
pub type RulesNow<'a> = &'a dyn Fn() -> Vec<Suggestion>;

/// The view of `saved` against the open tree: its recommendations checked again (D6, D7), with
/// «safe» only where a cache or a safe suggestion of `rules` backs it.
fn view_of(
    open: &scan::Open,
    node: NodeId,
    saved: &SavedReport,
    rules: &[Suggestion],
) -> FolderReportView {
    let home = home();
    let vouched = Vouched::from_rules(&open.tree, rules);
    let ctx = TreeContext {
        tree: &open.tree,
        protected: &open.protected,
        classifier: &open.classifier,
        vouched: &vouched,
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
    rules: RulesNow<'_>,
    progress: &dyn Fn(AiProgress),
) -> Result<FolderReportView, AiError> {
    explain_with(
        scans,
        state,
        ask,
        scan_id,
        node,
        rules,
        Duration::from_secs(FOLDER_TIMEOUT_SECS),
        progress,
    )
}

#[expect(
    clippy::too_many_arguments,
    reason = "the state of the app and of the query"
)]
fn explain_with(
    scans: &Mutex<ScanState>,
    state: &AiState,
    ask: Ask,
    scan_id: u32,
    node: NodeId,
    rules: RulesNow<'_>,
    timeout: Duration,
    progress: &dyn Fn(AiProgress),
) -> Result<FolderReportView, AiError> {
    if !ask.enabled {
        return Err(AiError::Disabled);
    }
    let running = state.begin(None)?;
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
        RunEnd::TooLarge => return Err(too_large()),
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
    // Without the scan's lock: the rules may look at the disk.
    let rules = rules();
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    folder(open, node)?;
    Ok(view_of(open, node, &saved, &rules))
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
    rules: RulesNow<'_>,
) -> Result<Option<FolderReportView>, AiError> {
    let saved = {
        let scans = scan::lock(scans);
        let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
        folder(open, node)?;
        let Some(store) = &state.store else {
            return Ok(None);
        };
        store.load(&open.volume_key, &ai::root_rel_path(&open.tree, node))
    };
    let Some(saved) = saved else {
        return Ok(None);
    };
    // Without the scan's lock: the rules may look at the disk.
    let rules = rules();
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    folder(open, node)?;
    Ok(Some(view_of(open, node, &saved, &rules)))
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

/// The view of a saved drive analysis against the open tree and the rules now (D4): what was
/// deleted since, or what a rule now covers, is gone.
fn drive_view(
    open: &scan::Open,
    saved: &SavedDriveReport,
    rules: &[Suggestion],
    used_now: Option<u64>,
) -> DriveReportView {
    let home = home();
    let vouched = Vouched::from_rules(&open.tree, rules);
    let ctx = TreeContext {
        tree: &open.tree,
        protected: &open.protected,
        classifier: &open.classifier,
        vouched: &vouched,
        os: Os::current(),
        home: home.as_deref(),
    };
    let mut checked = ai::reconcile(&ctx, open.tree.root(), &saved.report.recommendations);
    let overlaps = ai::drop_rule_overlaps(&open.tree, &mut checked.recommendations, rules);
    DriveReportView {
        overview: saved.report.overview.clone(),
        recommendations: checked.recommendations,
        model: saved.model.clone(),
        language: saved.language,
        created_at: saved.created_at,
        used_at_ask: saved.used_at_ask,
        used_now,
        drift_bytes: used_now.and_then(|now| ai::drive_drift(saved.used_at_ask, now)),
        dropped_not_in_scan: checked.dropped,
        dropped_rule_overlap: overlaps,
    }
}

/// Analyzes the whole drive of scan `scan_id` with Claude (RF-AI-5): sends the digest of the
/// drive with the suggestions of the rules, reads the answer, saves it and returns it checked
/// against the tree and the rules. Nothing is selected, marked or deleted.
///
/// # Errors
///
/// [`AiError`]: off, busy, Claude Code missing or not signed in, its errors, a bad answer, the
/// time limit, a cancellation (also by closing the scan) or the scan closed meanwhile. Nothing
/// is saved then.
pub fn analyze(
    scans: &Mutex<ScanState>,
    state: &AiState,
    ask: Ask,
    scan_id: u32,
    drive: &DriveNow<'_>,
    progress: &dyn Fn(AiProgress),
) -> Result<DriveReportView, AiError> {
    analyze_with(
        scans,
        state,
        ask,
        scan_id,
        drive,
        Duration::from_secs(DRIVE_TIMEOUT_SECS),
        progress,
    )
}

fn analyze_with(
    scans: &Mutex<ScanState>,
    state: &AiState,
    ask: Ask,
    scan_id: u32,
    drive: &DriveNow<'_>,
    timeout: Duration,
    progress: &dyn Fn(AiProgress),
) -> Result<DriveReportView, AiError> {
    if !ask.enabled {
        return Err(AiError::Disabled);
    }
    let running = state.begin(Some(scan_id))?;
    scan::lock(scans)
        .open(scan_id)
        .map_err(|_| AiError::ScanNotOpen)?;
    // Without the scan's lock: the rules may look at the disk.
    let rules = (drive.rules)()?;
    let home = home();
    let (digest, volume_key, scanned_at, generation) = {
        let scans = scan::lock(scans);
        let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
        let input = DigestInput {
            tree: &open.tree,
            classifier: &open.classifier,
            protected: &open.protected,
            os: Os::current(),
            home: home.as_deref(),
            budget: Budget::DRIVE,
        };
        let facts = DriveFacts {
            drive_free: drive.free,
            trash_bytes: drive.trash_bytes,
            rule_suggestions: RuleSuggestion::from_suggestions(
                &open.tree,
                Os::current(),
                home.as_deref(),
                &rules,
            ),
        };
        let digest = ai::drive_digest(&input, facts).ok_or(AiError::NotAFolder)?;
        (
            digest,
            open.volume_key.clone(),
            open.scanned_at,
            open.tree.generation(),
        )
    };
    let program = state.program(false).ok_or(AiError::NotInstalled)?;
    progress(AiProgress::Started { model: ask.model });
    let call = ai::analyze_drive_call(&digest, ask.language, ask.model);
    let tick = |secs| progress(AiProgress::Elapsed { secs });
    let stdout = match ai::run_claude(&program, &call, timeout, &running.cancel, &tick) {
        RunEnd::Output(stdout) => stdout,
        RunEnd::NotStarted(_) => {
            state.forget_program();
            return Err(AiError::NotInstalled);
        }
        RunEnd::Timeout => return Err(AiError::Timeout),
        RunEnd::Cancelled => return Err(AiError::Cancelled),
        RunEnd::TooLarge => return Err(too_large()),
    };
    let auth = || ai::auth_status(&program);
    let answer = ai::classify(ai::parse_output::<DriveReport>(&stdout), auth)?;
    let saved = SavedDriveReport {
        version: REPORT_VERSION,
        kind: "drive".to_owned(),
        created_at: now_ms(),
        model: answer.model,
        language: ask.language,
        prompt_version: PROMPT_VERSION,
        scanned_at,
        used_at_ask: drive.used.unwrap_or(0),
        generation_at_ask: generation,
        digest,
        report: answer.report,
    };
    let scans = scan::lock(scans);
    // Closed meanwhile (back to Drives): nothing is saved.
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    if running.cancel.load(Ordering::SeqCst) {
        return Err(AiError::Cancelled);
    }
    if let Some(store) = &state.store {
        // Not being able to save does not hide the answer: it is shown, just not kept.
        let _ = store.save_drive(&volume_key, &saved);
    }
    Ok(drive_view(open, &saved, &rules, drive.used))
}

/// The saved analysis of the drive of scan `scan_id`, checked against the open tree and the
/// rules now, without running Claude Code. `rules` and `used_now` are only read if there is one.
///
/// # Errors
///
/// [`AiError::ScanNotOpen`], or the error of `rules`.
pub fn saved_drive_report(
    scans: &Mutex<ScanState>,
    state: &AiState,
    scan_id: u32,
    rules: &dyn Fn() -> Result<Vec<Suggestion>, AiError>,
    used_now: &dyn Fn() -> Option<u64>,
) -> Result<Option<DriveReportView>, AiError> {
    let saved = {
        let scans = scan::lock(scans);
        let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
        state
            .store
            .as_ref()
            .and_then(|store| store.load_drive(&open.volume_key))
    };
    let Some(saved) = saved else {
        return Ok(None);
    };
    let rules = rules()?;
    let used = used_now();
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    Ok(Some(drive_view(open, &saved, &rules, used)))
}

/// Exactly what was sent for the drive's saved analysis, as indented JSON («Ver lo que se
/// envió»), or `None`.
///
/// # Errors
///
/// [`AiError::ScanNotOpen`].
pub fn saved_drive_digest(
    scans: &Mutex<ScanState>,
    state: &AiState,
    scan_id: u32,
) -> Result<Option<String>, AiError> {
    let scans = scan::lock(scans);
    let open = scans.open(scan_id).map_err(|_| AiError::ScanNotOpen)?;
    Ok(state
        .store
        .as_ref()
        .and_then(|store| store.load_drive(&open.volume_key))
        .and_then(|saved| {
            let call = ai::analyze_drive_call(&saved.digest, saved.language, AiModel::default());
            let message: serde_json::Value = serde_json::from_str(&call.stdin).ok()?;
            serde_json::to_string_pretty(&message).ok()
        }))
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

/// The suggestions of the rules of scan `scan_id` now, as `get_suggestions` computes them.
fn rules_now(app: &tauri::AppHandle, scan_id: u32) -> Result<Vec<Suggestion>, AiError> {
    use barrendero_core::drives;
    use tauri::Manager;
    let scans = app.state::<Mutex<ScanState>>();
    let drive_id = scan::lock(&scans)
        .open(scan_id)
        .map_err(|_| AiError::ScanNotOpen)?
        .drive_id
        .clone();
    // As `get_suggestions`: no checks on disk on a network drive, nor on one no longer listed.
    let check_disk = drives::list_drives().is_ok_and(|list| {
        list.iter()
            .any(|d| d.id == drive_id && d.kind != drives::DriveKind::Network)
    });
    let ctx = barrendero_core::suggest::SuggestCtx {
        os: Os::current(),
        home: app.path().home_dir().ok(),
    };
    crate::suggest::core_suggestions(
        &scans,
        scan_id,
        &ctx,
        &Arc::new(barrendero_core::suggest::OsProbe),
        check_disk,
        crate::suggest::CHECK_LIMIT,
    )
    .map(|(_, items)| items)
    .map_err(|error| match error {
        crate::suggest::SuggestError::ScanNotOpen => AiError::ScanNotOpen,
        crate::suggest::SuggestError::Failed { detail } => AiError::ServiceError { detail },
    })
}

/// The drive of scan `scan_id` now: free and used space and the bytes in its Trash.
fn drive_space_now(
    app: &tauri::AppHandle,
    scan_id: u32,
) -> Result<(u64, Option<u64>, Option<u64>), AiError> {
    use barrendero_core::delete::{DriveTrashes, SystemTrashes, TrashState};
    use barrendero_core::drives;
    use tauri::Manager;
    let drive_id = scan::lock(&app.state::<Mutex<ScanState>>())
        .open(scan_id)
        .map_err(|_| AiError::ScanNotOpen)?
        .drive_id
        .clone();
    let list = drives::list_drives().unwrap_or_default();
    let Some(drive) = list.iter().find(|d| d.id == drive_id) else {
        return Ok((0, None, None));
    };
    let trash = match SystemTrashes::default().state(drive) {
        TrashState::Available { total_bytes, .. } => Some(total_bytes),
        TrashState::NoAccess | TrashState::NoTrash => None,
    };
    Ok((
        drive.space.as_ref().map_or(0, |s| s.available_bytes),
        drive.space.as_ref().map(|s| s.used_bytes),
        trash,
    ))
}

/// Claude Code wrote more than [`ai::MAX_OUTPUT_BYTES`]: a bad answer, and nothing is saved
/// (harden-ai-explain D4).
fn too_large() -> AiError {
    AiError::BadResponse {
        detail: format!("output too large: more than {} bytes", ai::MAX_OUTPUT_BYTES),
    }
}

fn join_error(error: impl std::fmt::Display) -> AiError {
    AiError::ServiceError {
        detail: error.to_string(),
    }
}

/// «Analizar la unidad con Claude» (RF-AI-5): asks the user's Claude Code about the whole drive
/// of the open scan, with the suggestions of the rules, sending an [`AiProgress`] each second,
/// and saves the analysis. Selects, marks and deletes nothing. Closing the scan cancels it.
#[tauri::command]
#[specta::specta]
pub(crate) async fn analyze_drive(
    app: tauri::AppHandle,
    scan_id: u32,
    on_progress: tauri::ipc::Channel<AiProgress>,
) -> Result<DriveReportView, AiError> {
    let ask = ask_of(&app);
    tauri::async_runtime::spawn_blocking(move || {
        if !ask.enabled {
            return Err(AiError::Disabled);
        }
        let (free, used, trash_bytes) = drive_space_now(&app, scan_id)?;
        let rules = || rules_now(&app, scan_id);
        let drive = DriveNow {
            free,
            used,
            trash_bytes,
            rules: &rules,
        };
        analyze_drive_impl(&app, ask, scan_id, &drive, &on_progress)
    })
    .await
    .map_err(join_error)?
}

fn analyze_drive_impl(
    app: &tauri::AppHandle,
    ask: Ask,
    scan_id: u32,
    drive: &DriveNow<'_>,
    on_progress: &tauri::ipc::Channel<AiProgress>,
) -> Result<DriveReportView, AiError> {
    use tauri::Manager;
    analyze(
        &app.state::<Mutex<ScanState>>(),
        &app.state::<AiState>(),
        ask,
        scan_id,
        drive,
        &|progress| {
            // The UI may have left the screen; the query still ends and its analysis is saved.
            let _ = on_progress.send(progress);
        },
    )
}

/// The saved analysis of the drive of the open scan, checked against the tree and the rules
/// now, or `null`. Never runs Claude Code (also with the AI off).
#[tauri::command]
#[specta::specta]
pub(crate) async fn get_drive_report(
    app: tauri::AppHandle,
    scan_id: u32,
) -> Result<Option<DriveReportView>, AiError> {
    use tauri::Manager;
    tauri::async_runtime::spawn_blocking(move || {
        let rules = || rules_now(&app, scan_id);
        let used = || {
            drive_space_now(&app, scan_id)
                .ok()
                .and_then(|(_, used, _)| used)
        };
        saved_drive_report(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<AiState>(),
            scan_id,
            &rules,
            &used,
        )
    })
    .await
    .map_err(join_error)?
}

/// Exactly what was sent for the drive's saved analysis, as indented JSON, or `null`.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_drive_report_digest(
    scans: tauri::State<'_, Mutex<ScanState>>,
    state: tauri::State<'_, AiState>,
    scan_id: u32,
) -> Result<Option<String>, AiError> {
    saved_drive_digest(&scans, &state, scan_id)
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
        let rules = || rules_now(&app, scan_id).unwrap_or_default();
        explain(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<AiState>(),
            ask,
            scan_id,
            node,
            &rules,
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

/// The saved report of a folder, checked against the open tree and the rules now, or `null`.
/// Never runs Claude Code.
#[tauri::command]
#[specta::specta]
pub(crate) async fn get_ai_report(
    app: tauri::AppHandle,
    scan_id: u32,
    node: NodeId,
) -> Result<Option<FolderReportView>, AiError> {
    use tauri::Manager;
    tauri::async_runtime::spawn_blocking(move || {
        let rules = || rules_now(&app, scan_id).unwrap_or_default();
        saved_report(
            &app.state::<Mutex<ScanState>>(),
            &app.state::<AiState>(),
            scan_id,
            node,
            &rules,
        )
    })
    .await
    .map_err(join_error)?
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

    fn no_rules() -> Vec<Suggestion> {
        Vec::new()
    }

    /// A scanned temporary folder `analizada/{web/{node_modules, index.js}, privada, otra}`, with
    /// `privada` protected, and reports kept in a temporary store.
    fn fixture() -> Fixture {
        fixture_with(Classifier::new(Os::current(), None, false))
    }

    fn fixture_with(classifier: Classifier) -> Fixture {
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
                classifier,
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
        let view = explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|p| {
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
        let again = saved_report(&f.scans, &f.state, f.id, web, &no_rules)
            .unwrap()
            .unwrap();
        assert_eq!(again.recommendations, view.recommendations);
        let digest = saved_digest(&f.scans, &f.state, f.id, web)
            .unwrap()
            .unwrap();
        assert!(digest.contains("\"explainFolder\""));
        assert!(
            saved_report(&f.scans, &f.state, f.id, node(&f, "otra"), &no_rules)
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
            let query = s.spawn(|| explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}));
            thread::sleep(Duration::from_millis(400));
            // One query at a time.
            assert_eq!(
                explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}).unwrap_err(),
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
        assert!(explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}).is_ok());
    }

    /// harden-ai-explain D1: a saved report with «safe» on a folder nothing vouches for comes out
    /// as «review»; with a safe rule on it, «safe».
    #[test]
    fn a_saved_safe_without_backing_comes_out_as_review() {
        // The temporary folder is a cache for macOS (`/private/var/folders`) or Linux (`/tmp`),
        // which would back everything: the rules of Windows do not see it as one.
        let classifier = Classifier::new(Os::Windows, None, false);
        let f = fixture_with(classifier.clone());
        assert!(!classifier.is_strict_cache(&f.root.join("web/node_modules")));
        let body = answer(&f);
        fake_claude(&f, &body);
        let web = node(&f, "web");
        let modules = node(&f, "web/node_modules");
        let safety = |view: &FolderReportView| {
            view.recommendations
                .iter()
                .find(|r| r.node == modules)
                .map(|r| (r.action, r.safety))
        };
        // Claude said «safe»; no rule backs it now.
        let view = explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}).unwrap();
        let review = Some((ai::Action::DeleteContents, ai::Safety::Review));
        assert_eq!(safety(&view), review);
        // The saved report keeps Claude's word, and is checked again when opened.
        fake_claude(&f, "exit 99");
        let again = saved_report(&f.scans, &f.state, f.id, web, &no_rules)
            .unwrap()
            .unwrap();
        assert_eq!(safety(&again), review);
        let rules = || rule_on_node_modules(&f);
        let vouched = saved_report(&f.scans, &f.state, f.id, web, &rules)
            .unwrap()
            .unwrap();
        assert_eq!(
            safety(&vouched),
            Some((ai::Action::DeleteContents, ai::Safety::Safe))
        );
    }

    /// harden-ai-explain D4: a flood of output is a bad answer, and nothing is saved.
    #[test]
    fn an_output_over_the_limit_is_a_bad_answer() {
        let f = fixture();
        fake_claude(&f, "yes '{\"type\": \"result\"}'");
        let web = node(&f, "web");
        let error = explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}).unwrap_err();
        assert!(
            matches!(&error, AiError::BadResponse { detail } if detail.contains("too large")),
            "{error:?}"
        );
        assert_eq!(reports(&f.scans, &f.state, f.id).unwrap(), []);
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
            &no_rules,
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
            explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}),
            Err(AiError::NotLoggedIn { .. })
        ));
        fake_claude(&f, "echo 'not json'");
        assert!(matches!(
            explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}),
            Err(AiError::BadResponse { .. })
        ));
        f.state
            .set_program(Some(f.base.join("no-such-claude").display().to_string()));
        assert_eq!(
            explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}).unwrap_err(),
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
            explain(&f.scans, &f.state, off, f.id, web, &no_rules, &|_| {}).unwrap_err(),
            AiError::Disabled
        );
        // Small files are not nodes (only those of 1 GB or more): a node that is not in the tree.
        let file = NodeId::from_index(999_999);
        assert_eq!(
            explain(&f.scans, &f.state, ASK, f.id, file, &no_rules, &|_| {}).unwrap_err(),
            AiError::NotAFolder
        );
        assert_eq!(
            explain(&f.scans, &f.state, ASK, f.id + 1, web, &no_rules, &|_| {}).unwrap_err(),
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

    // --- The analysis of a drive (add-ai-drive-analysis, D5) ---

    /// What the rules suggest in the fixture: `web/node_modules`.
    fn rule_on_node_modules(f: &Fixture) -> Vec<Suggestion> {
        let modules = node(f, "web/node_modules");
        vec![Suggestion {
            rule: "node-modules".to_owned(),
            group: barrendero_core::suggest::Group::Dev,
            safety: barrendero_core::suggest::Safety::Safe,
            nodes: vec![modules],
            bytes: 400_000,
            folders: 1,
            common_path: String::new(),
            older_than_days: Some(60),
            excluded: barrendero_core::suggest::Excluded::default(),
        }]
    }

    /// A fake answer about the drive: `node_modules` (the rules suggest it), the protected
    /// folder (delete: must come out as review), `otra` and a path that is not in the scan.
    fn drive_answer(f: &Fixture) -> String {
        let root = f.root.display().to_string();
        let output = serde_json::json!({
            "type": "result",
            "is_error": false,
            "result": "",
            "modelUsage": { "claude-haiku-5-5": { "outputTokens": 120 } },
            "structured_output": {
                "overview": "Casi todo es un proyecto web.",
                "recommendations": [
                    { "path": format!("{root}/web/node_modules"), "action": "deleteContents", "safety": "safe", "reason": "Repite la regla.", "estimatedBytes": 1 },
                    { "path": format!("{root}/web/privada"), "action": "delete", "safety": "safe", "reason": "No.", "estimatedBytes": 1 },
                    { "path": format!("{root}/otra"), "action": "move", "safety": "review", "reason": "Muévela.", "estimatedBytes": 1 },
                    { "path": format!("{root}/no-existe"), "action": "delete", "safety": "safe", "reason": "Inventada.", "estimatedBytes": 1 }
                ]
            }
        });
        let file = f.base.join("drive-answer.json");
        fs::write(&file, output.to_string()).unwrap();
        format!("cat '{}'", file.display())
    }

    fn analyze_fixture(
        f: &Fixture,
        used: Option<u64>,
        rules: &dyn Fn() -> Result<Vec<Suggestion>, AiError>,
    ) -> Result<DriveReportView, AiError> {
        let drive = DriveNow {
            free: 212,
            used,
            trash_bytes: None,
            rules,
        };
        analyze(&f.scans, &f.state, ASK, f.id, &drive, &|_| {})
    }

    #[test]
    fn a_drive_analysis_is_saved_and_leaves_out_what_the_rules_suggest() {
        let f = fixture();
        let body = drive_answer(&f);
        fake_claude(&f, &body);
        let rules = || Ok(rule_on_node_modules(&f));
        let view = analyze_fixture(&f, Some(1_000_000_000_000), &rules).unwrap();
        assert_eq!(view.overview, "Casi todo es un proyecto web.");
        assert_eq!(view.model, "claude-haiku-5-5");
        assert_eq!(
            (view.dropped_not_in_scan, view.dropped_rule_overlap),
            (1, 1)
        );
        let kept: Vec<NodeId> = view.recommendations.iter().map(|r| r.node).collect();
        assert_eq!(kept, [node(&f, "web/privada"), node(&f, "otra")]);
        // RF-PRT-1: the protected folder never comes out as «delete».
        assert!(view.recommendations[0].protected);
        assert_eq!(view.recommendations[0].action, ai::Action::Review);
        assert_eq!(view.used_at_ask, 1_000_000_000_000);
        assert_eq!(view.drift_bytes, None);

        // What was sent: the drive's task, schema and digest, with the rules and the Trash.
        let sent: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(f.base.join("sent.json")).unwrap()).unwrap();
        assert_eq!(sent["task"], "analyzeDrive");
        assert_eq!(sent["digest"]["driveFree"], 212);
        assert_eq!(sent["digest"]["trashBytes"], serde_json::Value::Null);
        assert_eq!(sent["digest"]["ruleSuggestions"][0]["rule"], "node-modules");
        assert_eq!(sent["digest"]["ruleSuggestions"][0]["count"], 1);
        let args = fs::read_to_string(f.base.join("args.txt")).unwrap();
        assert!(args.contains("\"overview\""));

        // Saved: reopened without Claude Code, with the drift, and what was sent.
        fake_claude(&f, "exit 99");
        let used_now = || Some(900_000_000_000);
        let again = saved_drive_report(&f.scans, &f.state, f.id, &rules, &used_now)
            .unwrap()
            .unwrap();
        assert_eq!(again.recommendations, view.recommendations);
        assert_eq!(again.drift_bytes, Some(-100_000_000_000));
        assert_eq!(again.used_now, Some(900_000_000_000));
        let digest = saved_drive_digest(&f.scans, &f.state, f.id)
            .unwrap()
            .unwrap();
        assert!(digest.contains("\"analyzeDrive\""));
        // A folder report at the root is another thing: the drive's does not show up as one.
        assert!(
            saved_report(&f.scans, &f.state, f.id, node(&f, "web"), &no_rules)
                .unwrap()
                .is_none()
        );
        // Without rules now, `node_modules` shows up again on reopening (checked again).
        let none = || Ok(Vec::new());
        let without = saved_drive_report(&f.scans, &f.state, f.id, &none, &used_now)
            .unwrap()
            .unwrap();
        assert_eq!(without.recommendations.len(), 3);
        assert_eq!(without.dropped_rule_overlap, 0);
    }

    #[test]
    fn without_a_saved_analysis_nothing_is_read_or_run() {
        let f = fixture();
        fake_claude(&f, "touch ran; exit 1");
        let rules = || -> Result<Vec<Suggestion>, AiError> { panic!("no rules without a report") };
        let used = || -> Option<u64> { panic!("no drive without a report") };
        assert_eq!(
            saved_drive_report(&f.scans, &f.state, f.id, &rules, &used).unwrap(),
            None
        );
        assert_eq!(saved_drive_digest(&f.scans, &f.state, f.id).unwrap(), None);
        assert!(!f.base.join("args.txt").exists());
    }

    #[test]
    fn the_drive_analysis_and_what_is_this_never_run_together() {
        let f = fixture();
        fake_claude(&f, "sleep 30");
        let web = node(&f, "web");
        let rules = || Ok(Vec::new());
        let result = thread::scope(|s| {
            let query = s.spawn(|| analyze_fixture(&f, Some(1), &rules));
            thread::sleep(Duration::from_millis(400));
            assert_eq!(
                explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}).unwrap_err(),
                AiError::Busy
            );
            f.state.cancel();
            query.join().unwrap()
        });
        assert_eq!(result.unwrap_err(), AiError::Cancelled);
        assert!(
            f.state
                .store
                .as_ref()
                .unwrap()
                .load_drive("uuid:T7")
                .is_none()
        );
        // And the other way round.
        let result = thread::scope(|s| {
            let query = s.spawn(|| explain(&f.scans, &f.state, ASK, f.id, web, &no_rules, &|_| {}));
            thread::sleep(Duration::from_millis(400));
            assert_eq!(
                analyze_fixture(&f, Some(1), &rules).unwrap_err(),
                AiError::Busy
            );
            f.state.cancel();
            query.join().unwrap()
        });
        assert_eq!(result.unwrap_err(), AiError::Cancelled);
    }

    #[test]
    fn closing_the_scan_cancels_the_drive_analysis_and_saves_nothing() {
        let f = fixture();
        fake_claude(&f, "sleep 30");
        let rules = || Ok(Vec::new());
        let started = Instant::now();
        let result = thread::scope(|s| {
            let query = s.spawn(|| analyze_fixture(&f, Some(1), &rules));
            thread::sleep(Duration::from_millis(400));
            // Another scan's closing does not touch it.
            f.state.cancel_scan(f.id + 1);
            thread::sleep(Duration::from_millis(200));
            assert!(!query.is_finished());
            // As `close_scan`: cancel, then close.
            f.state.cancel_scan(f.id);
            scan::lock(&f.scans).close(f.id);
            query.join().unwrap()
        });
        assert!(matches!(
            result.unwrap_err(),
            AiError::Cancelled | AiError::ScanNotOpen
        ));
        assert!(started.elapsed() < Duration::from_secs(5));
        assert!(
            f.state
                .store
                .as_ref()
                .unwrap()
                .load_drive("uuid:T7")
                .is_none()
        );
    }

    #[test]
    fn a_scan_closed_while_claude_answers_saves_nothing() {
        let f = fixture();
        // Claude answers after the scan was closed (without the cancel of `close_scan`).
        let body = format!("sleep 1; {}", drive_answer(&f));
        fake_claude(&f, &body);
        let rules = || Ok(Vec::new());
        let result = thread::scope(|s| {
            let query = s.spawn(|| analyze_fixture(&f, Some(1), &rules));
            thread::sleep(Duration::from_millis(300));
            scan::lock(&f.scans).close(f.id);
            query.join().unwrap()
        });
        assert_eq!(result.unwrap_err(), AiError::ScanNotOpen);
        assert!(
            f.state
                .store
                .as_ref()
                .unwrap()
                .load_drive("uuid:T7")
                .is_none()
        );
    }

    #[test]
    fn the_drive_analysis_has_its_own_time_limit_and_errors() {
        let f = fixture();
        fake_claude(&f, "sleep 30");
        let rules = || Ok(Vec::new());
        let drive = DriveNow {
            free: 1,
            used: Some(1),
            trash_bytes: None,
            rules: &rules,
        };
        assert_eq!(
            analyze_with(
                &f.scans,
                &f.state,
                ASK,
                f.id,
                &drive,
                Duration::from_secs(1),
                &|_| {}
            )
            .unwrap_err(),
            AiError::Timeout
        );
        // A folder's answer is not a drive's.
        let body = answer(&f);
        fake_claude(&f, &body);
        assert!(matches!(
            analyze_fixture(&f, Some(1), &rules),
            Err(AiError::BadResponse { .. })
        ));
        let off = Ask {
            enabled: false,
            ..ASK
        };
        assert_eq!(
            analyze(&f.scans, &f.state, off, f.id, &drive, &|_| {}).unwrap_err(),
            AiError::Disabled
        );
        assert_eq!(
            analyze(&f.scans, &f.state, ASK, f.id + 1, &drive, &|_| {}).unwrap_err(),
            AiError::ScanNotOpen
        );
        // The rules failing stops it before Claude Code runs.
        fake_claude(&f, "exit 1");
        let _ = fs::remove_file(f.base.join("args.txt"));
        let failing = || {
            Err(AiError::ServiceError {
                detail: "rules".to_owned(),
            })
        };
        assert!(matches!(
            analyze_fixture(&f, Some(1), &failing),
            Err(AiError::ServiceError { .. })
        ));
        assert!(!f.base.join("args.txt").exists());
    }
}
