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
    AUTH_STATUS_ARGS, ClaudeCall, FOLDER_TIMEOUT_SECS, REMOVED_ENV, SYSTEM_PROMPT_FILE,
    VERSION_ARGS, explain_folder_call,
};
pub use digest::{
    Budget, Digest, DigestInput, Entry, ExtensionBytes, FileBytes, Focus, Rest, digest,
};
pub use locate::{LocateEnv, locate};
pub use outcome::{
    AiError, Answer, AuthStatus, MIN_VERSION, Run, classify, parse_auth_status, parse_output,
    parse_version,
};
pub use paths::display_path;
pub use process::{AiStatus, RunEnd, SystemEnv, auth_status, quick, run_claude, status_of};
pub use prompt::{PROMPT_VERSION, SYSTEM_PROMPT};
pub use reconcile::{Recommendation, Reconciled, TreeContext, reconcile};
pub use report::{
    Action, FolderReport, MAX_FOLDER_RECOMMENDATIONS, RawRecommendation, Safety, folder_schema,
};
pub use store::{AiReportRef, REPORT_VERSION, ReportStore, SavedReport, find_rel, root_rel_path};
