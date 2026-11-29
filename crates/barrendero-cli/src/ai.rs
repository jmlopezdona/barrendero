//! `barrendero-cli ai-digest`, `ai-status` and `ai-explain` (add-ai-folder-explain, design D12),
//! with the same code as the app.
//!
//! - `ai-digest` scans a folder (read-only) and prints what «¿Qué es esto?» would send to
//!   Claude. No network, no Claude Code.
//! - `ai-status` says where Claude Code is and whether it is signed in, without using the
//!   subscription.
//! - `ai-explain` asks the user's Claude Code about a folder, as the app does (it uses the
//!   subscription; only by hand). Nothing is marked, deleted or saved.
//!
//! With `--drive` (add-ai-drive-analysis, D9), `ai-digest` and `ai-explain` treat the folder as
//! the root of a drive: the digest of the whole drive, with the free space and the Trash of the
//! drive that holds it and the suggestions of the rules, and «Analizar la unidad con Claude».

use std::path::Path;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use barrendero_core::ai::{
    self, Budget, DRIVE_TIMEOUT_SECS, Digest, DigestInput, DriveFacts, DriveReport,
    FOLDER_TIMEOUT_SECS, FolderReport, RawRecommendation, RuleSuggestion, RunEnd, SystemEnv,
    TreeContext, Vouched,
};
use barrendero_core::delete::{DriveTrashes, SystemTrashes, TrashEnv, TrashState};
use barrendero_core::drives::{self, Drive, DriveKind};
use barrendero_core::kind::{Classifier, Os};
use barrendero_core::language::Language;
use barrendero_core::protected::{ProtectedNodes, Protector};
use barrendero_core::scanner::{self, NoProgress, ScanOptions};
use barrendero_core::settings::AiModel;
use barrendero_core::suggest::{self, SuggestCtx, Suggestion};
use barrendero_core::tree::Tree;

use crate::gb;

static CANCEL: AtomicBool = AtomicBool::new(false);

fn cancel_on_ctrl_c() {
    let _ = ctrlc::set_handler(|| {
        if CANCEL.swap(true, Ordering::SeqCst) {
            std::process::exit(130);
        }
    });
}

/// The scanned folder, with the rules of this machine.
struct Scanned {
    tree: Tree,
    classifier: Classifier,
    protected: ProtectedNodes,
}

fn scan(path: &Path) -> Result<Scanned, String> {
    // The rules of the protected paths compare absolute paths, as the app always scans. Not
    // `canonicalize`: on Windows it adds `\\?\`, which no rule of the protected paths knows.
    let path =
        &std::path::absolute(path).map_err(|error| format!("{}: {error}", path.display()))?;
    let tree = scanner::scan(path, &ScanOptions::default(), &NoProgress, &CANCEL)
        .map_err(|error| error.to_string())?;
    let protected = ProtectedNodes::resolve(&Protector::for_this_machine(), &tree);
    Ok(Scanned {
        classifier: Classifier::for_scan(path, false),
        protected,
        tree,
    })
}

/// The drive that holds `path`: the one with the longest mount point that starts it.
fn drive_of(path: &Path) -> Option<Drive> {
    let path = std::path::absolute(path).ok()?;
    drives::list_drives()
        .ok()?
        .into_iter()
        .filter(|d| path.starts_with(&d.mount_point))
        .max_by_key(|d| d.mount_point.len())
}

/// What the digest of a drive adds (D1), as the app gets it: free space and Trash of the drive
/// that holds `path`, and the suggestions of the rules on the scanned tree.
fn drive_facts(
    path: &Path,
    scanned: &Scanned,
    home: Option<&Path>,
) -> (DriveFacts, Vec<Suggestion>) {
    let drive = drive_of(path);
    let found = rule_suggestions(drive.as_ref(), scanned, home);
    let trash_bytes =
        drive
            .as_ref()
            .and_then(|d| match SystemTrashes::new(TrashEnv::current()).state(d) {
                TrashState::Available { total_bytes, .. } => Some(total_bytes),
                TrashState::NoAccess | TrashState::NoTrash => None,
            });
    let facts = DriveFacts {
        drive_free: drive
            .as_ref()
            .and_then(|d| d.space.map(|s| s.available_bytes))
            .unwrap_or(0),
        trash_bytes,
        rule_suggestions: RuleSuggestion::from_suggestions(
            &scanned.tree,
            Os::current(),
            home,
            &found,
        ),
    };
    (facts, found)
}

/// The suggestions of the rules on the scanned tree, as the app computes them.
fn rule_suggestions(
    drive: Option<&Drive>,
    scanned: &Scanned,
    home: Option<&Path>,
) -> Vec<Suggestion> {
    let rules = suggest::builtin().unwrap_or_default();
    let ctx = SuggestCtx {
        os: Os::current(),
        home: home.map(Path::to_path_buf),
    };
    // As the app: no checks on disk on a network drive.
    let network = drive.is_some_and(|d| d.kind == DriveKind::Network);
    crate::suggest::suggestions(&scanned.tree, &ctx, rules, !network)
}

fn digest_of(
    path: &Path,
    scanned: &Scanned,
    home: Option<&Path>,
    drive: bool,
) -> Option<(Digest, Vec<Suggestion>)> {
    let input = DigestInput {
        tree: &scanned.tree,
        classifier: &scanned.classifier,
        protected: &scanned.protected,
        os: Os::current(),
        home,
        budget: if drive { Budget::DRIVE } else { Budget::FOLDER },
    };
    if drive {
        let (facts, found) = drive_facts(path, scanned, home);
        ai::drive_digest(&input, facts).map(|d| (d, found))
    } else {
        ai::digest(&input, scanned.tree.root()).map(|d| (d, Vec::new()))
    }
}

fn count(entry: &ai::Entry) -> usize {
    1 + entry.children.iter().map(count).sum::<usize>()
}

pub fn digest(path: &Path, json: bool, drive: bool) -> ExitCode {
    cancel_on_ctrl_c();
    let scanned = match scan(path) {
        Ok(scanned) => scanned,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::FAILURE;
        }
    };
    let home = std::env::home_dir();
    let Some((digest, _)) = digest_of(path, &scanned, home.as_deref(), drive) else {
        eprintln!("error: {} is not a folder", path.display());
        return ExitCode::FAILURE;
    };
    let budget = if drive { Budget::DRIVE } else { Budget::FOLDER };
    let text = serde_json::to_string_pretty(&digest).unwrap_or_default();
    if json {
        println!("{text}");
        return ExitCode::SUCCESS;
    }
    println!(
        "{} of {} ({})",
        if drive { "Drive digest" } else { "Digest" },
        digest.focus.path,
        gb(digest.focus.bytes)
    );
    println!(
        "{} entries listed (budget: depth {}, {} per folder, {} in total), {} left out ({})",
        count(&digest.tree),
        budget.max_depth,
        budget.per_folder,
        budget.max_entries,
        digest.truncated.count,
        gb(digest.truncated.bytes)
    );
    for child in &digest.tree.children {
        println!("  {:>10}  {}", gb(child.bytes), child.name);
    }
    for file in digest.largest_files.iter().take(5) {
        println!("  file {:>10}  {}", gb(file.bytes), file.path);
    }
    if let Some(facts) = &digest.drive {
        println!(
            "Free: {} · Trash: {}",
            gb(facts.drive_free),
            facts.trash_bytes.map_or_else(|| "unknown".to_owned(), gb)
        );
        for rule in &facts.rule_suggestions {
            println!(
                "  rule {:>10}  {} ({} folders)",
                gb(rule.bytes),
                rule.rule,
                rule.count
            );
        }
    }
    println!(
        "{} bytes of JSON; nothing was sent (use --json to see it)",
        text.len()
    );
    ExitCode::SUCCESS
}

pub fn status() -> ExitCode {
    let program = ai::locate(Os::current(), &SystemEnv);
    match &program {
        Some(path) => println!("Claude Code: {path}"),
        None => println!("Claude Code: not found"),
    }
    println!("{:?}", ai::status_of(program.as_deref()));
    ExitCode::SUCCESS
}

/// How `ai-explain` runs.
pub struct ExplainOptions<'a> {
    pub model: AiModel,
    pub language: Language,
    /// The whole drive (`analyzeDrive`) instead of one folder.
    pub drive: bool,
    /// Where to write Claude Code's output as it is (to record a fixture).
    pub save_output: Option<&'a Path>,
}

pub fn explain(path: &Path, options: &ExplainOptions<'_>) -> ExitCode {
    let ExplainOptions {
        model,
        language,
        drive,
        save_output,
    } = *options;
    cancel_on_ctrl_c();
    let Some(program) = ai::locate(Os::current(), &SystemEnv) else {
        eprintln!("error: Claude Code not found");
        return ExitCode::FAILURE;
    };
    let scanned = match scan(path) {
        Ok(scanned) => scanned,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::FAILURE;
        }
    };
    let home = std::env::home_dir();
    let Some((digest, found)) = digest_of(path, &scanned, home.as_deref(), drive) else {
        eprintln!("error: {} is not a folder", path.display());
        return ExitCode::FAILURE;
    };
    eprintln!("Asking Claude ({}) with {program}…", model.alias());
    let (call, timeout_secs) = if drive {
        (
            ai::analyze_drive_call(&digest, language, model),
            DRIVE_TIMEOUT_SECS,
        )
    } else {
        (
            ai::explain_folder_call(&digest, language, model),
            FOLDER_TIMEOUT_SECS,
        )
    };
    let tick = |secs: u32| {
        if secs.is_multiple_of(10) {
            eprintln!("  {secs} s");
        }
    };
    let timeout = Duration::from_secs(timeout_secs);
    let end = ai::run_claude(&program, &call, timeout, &CANCEL, &tick);
    let stdout = match output_of(end, timeout_secs) {
        Ok(stdout) => stdout,
        Err(code) => return code,
    };
    if let Some(file) = save_output {
        if let Err(error) = std::fs::write(file, &stdout) {
            eprintln!("error: {}: {error}", file.display());
        } else {
            eprintln!("Claude Code's output saved in {}", file.display());
        }
    }
    let auth = || ai::auth_status(&program);
    let (text, recommendations, model_name): (String, Vec<RawRecommendation>, String) = if drive {
        match ai::classify(ai::parse_output::<DriveReport>(&stdout), auth) {
            Ok(a) => (a.report.overview, a.report.recommendations, a.model),
            Err(error) => {
                eprintln!("error: {error:?}");
                return ExitCode::FAILURE;
            }
        }
    } else {
        match ai::classify(ai::parse_output::<FolderReport>(&stdout), auth) {
            Ok(a) => (a.report.summary, a.report.recommendations, a.model),
            Err(error) => {
                eprintln!("error: {error:?}");
                return ExitCode::FAILURE;
            }
        }
    };
    println!("{} — {model_name}\n", digest.focus.path);
    println!("{text}\n");
    // For a folder too, the safe suggestions of the rules vouch for Claude's «safe» (D1 of
    // harden-ai-explain); only the report of a drive drops what they already suggest.
    let vouching = if drive {
        found.clone()
    } else {
        rule_suggestions(drive_of(path).as_ref(), &scanned, home.as_deref())
    };
    print_checked(
        &scanned,
        home.as_deref(),
        &recommendations,
        &vouching,
        &found,
    );
    ExitCode::SUCCESS
}

/// Claude Code's output, or the exit code after saying why there is none.
fn output_of(end: RunEnd, timeout_secs: u64) -> Result<String, ExitCode> {
    match end {
        RunEnd::Output(stdout) => Ok(stdout),
        RunEnd::NotStarted(detail) => {
            eprintln!("error: Claude Code did not start: {detail}");
            Err(ExitCode::FAILURE)
        }
        RunEnd::Timeout => {
            eprintln!("error: no answer in {timeout_secs} s");
            Err(ExitCode::FAILURE)
        }
        RunEnd::TooLarge => {
            eprintln!(
                "error: Claude Code wrote more than {} bytes (bad answer)",
                ai::MAX_OUTPUT_BYTES
            );
            Err(ExitCode::FAILURE)
        }
        RunEnd::Cancelled => {
            eprintln!("cancelled");
            Err(ExitCode::from(130))
        }
    }
}

/// Claude's recommendations as the app shows them: checked against the tree, «safe» only where
/// a cache or `vouching` backs it, and, for a drive, without what the rules already suggest
/// (`found` is empty for a folder).
fn print_checked(
    scanned: &Scanned,
    home: Option<&Path>,
    recommendations: &[RawRecommendation],
    vouching: &[Suggestion],
    found: &[Suggestion],
) {
    let vouched = Vouched::from_rules(&scanned.tree, vouching);
    let ctx = TreeContext {
        tree: &scanned.tree,
        protected: &scanned.protected,
        classifier: &scanned.classifier,
        vouched: &vouched,
        os: Os::current(),
        home,
    };
    let mut checked = ai::reconcile(&ctx, scanned.tree.root(), recommendations);
    let overlaps = ai::drop_rule_overlaps(&scanned.tree, &mut checked.recommendations, found);
    for rec in &checked.recommendations {
        println!(
            "{:>10}  {:?}/{:?}{}  {}\n            {}",
            gb(rec.bytes),
            rec.action,
            rec.safety,
            if rec.protected { " (protected)" } else { "" },
            rec.path,
            rec.reason
        );
    }
    if checked.dropped > 0 {
        println!(
            "\n{} recommendations dropped (not in the scan)",
            checked.dropped
        );
    }
    if overlaps > 0 {
        println!("{overlaps} recommendations dropped (the rules already suggest them)");
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::time::SystemTime;

    use clap::Parser;

    use super::*;
    use crate::{Cli, Command};

    #[test]
    fn parses_drive_and_save_output() {
        let cli = Cli::parse_from(["barrendero-cli", "ai-digest", "/", "--drive", "--json"]);
        assert!(matches!(
            cli.command,
            Command::AiDigest {
                drive: true,
                json: true,
                ..
            }
        ));
        let cli = Cli::parse_from([
            "barrendero-cli",
            "ai-explain",
            "/",
            "--drive",
            "--model",
            "haiku",
            "--save-output",
            "out.json",
        ]);
        assert!(matches!(
            cli.command,
            Command::AiExplain {
                drive: true,
                save_output: Some(_),
                ..
            }
        ));
    }

    /// `ai-digest --drive` on a temporary folder: the digest of the whole «drive», with the
    /// suggestions of the rules and `~`, without network nor Claude Code. Nothing is deleted.
    #[test]
    fn the_drive_digest_of_a_temporary_folder_has_the_rules_and_no_user_name() {
        // Not in the system's temporary folder: on macOS it is inside `/private`, protected with
        // everything in it, so the rules would suggest nothing there.
        let home = tempfile::Builder::new()
            .prefix("barrendero-ai-digest-")
            .tempdir_in(crate::delete_demo::base_dir().unwrap())
            .unwrap();
        let project = home.path().join("web");
        let modules = project.join("node_modules");
        fs::create_dir_all(modules.join("pkg")).unwrap();
        fs::write(modules.join("pkg").join("blob"), vec![1u8; 60_000_000]).unwrap();
        fs::write(project.join("package.json"), "{}").unwrap();
        fs::create_dir_all(home.path().join("docs")).unwrap();
        fs::write(home.path().join("docs").join("a.txt"), "hola").unwrap();
        let old = SystemTime::now() - Duration::from_hours(24 * 90);
        suggest::set_modified(&modules.join("pkg"), old).unwrap();
        suggest::set_modified(&modules, old).unwrap();

        let scanned = scan(home.path()).unwrap();
        let (digest, found) = digest_of(home.path(), &scanned, Some(home.path()), true).unwrap();
        assert_eq!(digest.focus.path, "~");
        let facts = digest.drive.as_ref().unwrap();
        let rule = facts
            .rule_suggestions
            .iter()
            .find(|r| r.rule == "node-modules")
            .unwrap();
        let sep = std::path::MAIN_SEPARATOR;
        assert_eq!(rule.paths, [format!("~{sep}web{sep}node_modules")]);
        assert_eq!(rule.count, 1);
        assert!(found.iter().any(|s| s.rule == "node-modules"));
        // The folder's digest has none of the drive's fields.
        let (folder, none) = digest_of(home.path(), &scanned, Some(home.path()), false).unwrap();
        assert!(folder.drive.is_none());
        assert_eq!(none.len(), 0);
        // The JSON never names the temporary home folder.
        let json = serde_json::to_string(&digest).unwrap();
        assert!(!json.contains(&home.path().display().to_string()));
        assert!(modules.join("pkg").join("blob").exists());
    }
}
