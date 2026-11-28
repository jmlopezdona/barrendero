//! `barrendero-cli ai-digest`, `ai-status` and `ai-explain` (add-ai-folder-explain, design D12),
//! with the same code as the app.
//!
//! - `ai-digest` scans a folder (read-only) and prints what «¿Qué es esto?» would send to
//!   Claude. No network, no Claude Code.
//! - `ai-status` says where Claude Code is and whether it is signed in, without using the
//!   subscription.
//! - `ai-explain` asks the user's Claude Code about a folder, as the app does (it uses the
//!   subscription; only by hand). Nothing is marked, deleted or saved.

use std::path::Path;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use barrendero_core::ai::{
    self, Budget, Digest, DigestInput, FOLDER_TIMEOUT_SECS, FolderReport, RunEnd, SystemEnv,
    TreeContext,
};
use barrendero_core::kind::{Classifier, Os};
use barrendero_core::language::Language;
use barrendero_core::protected::{ProtectedNodes, Protector};
use barrendero_core::scanner::{self, NoProgress, ScanOptions};
use barrendero_core::settings::AiModel;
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

fn digest_of(scanned: &Scanned, home: Option<&Path>) -> Option<Digest> {
    let input = DigestInput {
        tree: &scanned.tree,
        classifier: &scanned.classifier,
        protected: &scanned.protected,
        os: Os::current(),
        home,
        budget: Budget::FOLDER,
    };
    ai::digest(&input, scanned.tree.root())
}

fn count(entry: &ai::Entry) -> usize {
    1 + entry.children.iter().map(count).sum::<usize>()
}

pub fn digest(path: &Path, json: bool) -> ExitCode {
    cancel_on_ctrl_c();
    let scanned = match scan(path) {
        Ok(scanned) => scanned,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::FAILURE;
        }
    };
    let home = std::env::home_dir();
    let Some(digest) = digest_of(&scanned, home.as_deref()) else {
        eprintln!("error: {} is not a folder", path.display());
        return ExitCode::FAILURE;
    };
    let text = serde_json::to_string_pretty(&digest).unwrap_or_default();
    if json {
        println!("{text}");
        return ExitCode::SUCCESS;
    }
    println!(
        "Digest of {} ({})",
        digest.focus.path,
        gb(digest.focus.bytes)
    );
    println!(
        "{} entries listed (budget: depth {}, {} per folder, {} in total), {} left out ({})",
        count(&digest.tree),
        Budget::FOLDER.max_depth,
        Budget::FOLDER.per_folder,
        Budget::FOLDER.max_entries,
        digest.truncated.count,
        gb(digest.truncated.bytes)
    );
    for child in &digest.tree.children {
        println!("  {:>10}  {}", gb(child.bytes), child.name);
    }
    for file in digest.largest_files.iter().take(5) {
        println!("  file {:>10}  {}", gb(file.bytes), file.path);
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

pub fn explain(path: &Path, model: AiModel, language: Language) -> ExitCode {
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
    let Some(digest) = digest_of(&scanned, home.as_deref()) else {
        eprintln!("error: {} is not a folder", path.display());
        return ExitCode::FAILURE;
    };
    eprintln!("Asking Claude ({}) with {program}…", model.alias());
    let call = ai::explain_folder_call(&digest, language, model);
    let tick = |secs: u32| {
        if secs.is_multiple_of(10) {
            eprintln!("  {secs} s");
        }
    };
    let timeout = Duration::from_secs(FOLDER_TIMEOUT_SECS);
    let stdout = match ai::run_claude(&program, &call, timeout, &CANCEL, &tick) {
        RunEnd::Output(stdout) => stdout,
        RunEnd::NotStarted(detail) => {
            eprintln!("error: Claude Code did not start: {detail}");
            return ExitCode::FAILURE;
        }
        RunEnd::Timeout => {
            eprintln!("error: no answer in {FOLDER_TIMEOUT_SECS} s");
            return ExitCode::FAILURE;
        }
        RunEnd::Cancelled => {
            eprintln!("cancelled");
            return ExitCode::from(130);
        }
    };
    let answer = match ai::classify(ai::parse_output::<FolderReport>(&stdout), || {
        ai::auth_status(&program)
    }) {
        Ok(answer) => answer,
        Err(error) => {
            eprintln!("error: {error:?}");
            return ExitCode::FAILURE;
        }
    };
    let ctx = TreeContext {
        tree: &scanned.tree,
        protected: &scanned.protected,
        os: Os::current(),
        home: home.as_deref(),
    };
    let checked = ai::reconcile(&ctx, scanned.tree.root(), &answer.report.recommendations);
    println!("{} — {}\n", digest.focus.path, answer.model);
    println!("{}\n", answer.report.summary);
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
    ExitCode::SUCCESS
}
