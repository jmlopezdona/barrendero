//! Claude through the user's own Claude Code (add-ai-folder-explain, `docs/02-arquitectura.md`
//! §4 `ai`): what is sent about a folder, how Claude Code is run and read, how its answer is
//! checked against the tree and where reports are kept.
//!
//! Everything here is pure and tested with synthetic trees and recorded outputs of Claude Code
//! (`tests/fixtures/ai/`). Running the process lives in `src-tauri` (and the CLI). Barrendero
//! never reads, stores or sends Claude credentials: Claude Code uses the session the user signed
//! in with.

mod command;
mod digest;
mod locate;
mod outcome;
mod paths;
mod process;
mod prompt;
mod reconcile;
mod report;
mod store;

pub use command::{
    AUTH_STATUS_ARGS, ClaudeCall, DRIVE_TIMEOUT_SECS, FOLDER_TIMEOUT_SECS, REMOVED_ENV,
    SYSTEM_PROMPT_FILE, VERSION_ARGS, analyze_drive_call, explain_folder_call,
};
pub use digest::{
    Budget, Digest, DigestInput, DriveFacts, Entry, ExtensionBytes, FileBytes, Focus,
    MAX_RULE_PATHS, Rest, RuleSuggestion, digest, drive_digest,
};
pub use locate::{LocateEnv, locate};
pub use outcome::{
    AiError, Answer, AuthStatus, MIN_VERSION, Run, classify, parse_auth_status, parse_output,
    parse_version,
};
pub use paths::display_path;
pub use process::{
    AiStatus, MAX_OUTPUT_BYTES, MAX_QUICK_OUTPUT_BYTES, RunEnd, SystemEnv, auth_status,
    in_windows_dir, quick, run_claude, status_of, system32,
};
pub use prompt::{PROMPT_VERSION, SYSTEM_PROMPT};
pub use reconcile::{
    Recommendation, Reconciled, TreeContext, Vouched, drop_rule_overlaps, reconcile,
};
pub use report::{
    Action, Capped, DriveReport, FolderReport, MAX_DRIVE_RECOMMENDATIONS,
    MAX_FOLDER_RECOMMENDATIONS, MAX_REASON_CHARS, MAX_TEXT_CHARS, RawRecommendation, Safety,
    drive_schema, folder_schema,
};
pub use store::{
    AiReportRef, DRIVE_DRIFT_BYTES, DRIVE_DRIFT_SHARE, DRIVE_FILE, REPORT_VERSION, ReportStore,
    SavedDriveReport, SavedReport, drive_drift, find_rel, root_rel_path,
};
