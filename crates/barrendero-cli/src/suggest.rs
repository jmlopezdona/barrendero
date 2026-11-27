//! `barrendero-cli suggest`: scans a folder (read-only) and prints the cleanup suggestions of
//! the built-in rules (add-suggestion-rules), with the same code as the app. `--list-rules`
//! prints the ids of the rules, which the UI must have texts for.

use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime};

use barrendero_core::drives::{self, DriveKind};
use barrendero_core::kind::Os;
use barrendero_core::protected::{ProtectedNodes, Protector};
use barrendero_core::scanner::{self, NoProgress, ScanOptions};
use barrendero_core::suggest::{self, OsProbe, Rule, SuggestCtx, Suggestion};
use barrendero_core::tree::Tree;

use crate::gb;

static CANCEL: AtomicBool = AtomicBool::new(false);

/// Time for every check on disk together, as in the app.
const CHECK_LIMIT: Duration = Duration::from_secs(2);

pub fn run(path: Option<&Path>, list_rules: bool, home: Option<PathBuf>) -> ExitCode {
    let rules = match suggest::builtin() {
        Ok(rules) => rules,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::FAILURE;
        }
    };
    if list_rules {
        for rule in rules {
            println!("{}", rule_line(rule));
        }
        return ExitCode::SUCCESS;
    }
    let Some(path) = path else {
        eprintln!("error: a folder to scan is needed");
        return ExitCode::FAILURE;
    };
    let _ = ctrlc::set_handler(|| {
        if CANCEL.swap(true, Ordering::SeqCst) {
            std::process::exit(130);
        }
    });
    let start = Instant::now();
    let tree = match scanner::scan(path, &ScanOptions::default(), &NoProgress, &CANCEL) {
        Ok(tree) => tree,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::FAILURE;
        }
    };
    println!(
        "Scanned {} in {:.1} s{}",
        path.display(),
        start.elapsed().as_secs_f64(),
        if tree.is_complete() { "" } else { " (partial)" }
    );
    // As the app: no checks on disk on a network drive.
    let network = drives::list_drives().is_ok_and(|list| {
        list.iter()
            .any(|d| Path::new(&d.mount_point) == path && d.kind == DriveKind::Network)
    });
    let ctx = SuggestCtx {
        os: Os::current(),
        home: home.or_else(std::env::home_dir),
    };
    let start = Instant::now();
    let list = suggestions(&tree, &ctx, rules, !network);
    println!(
        "{} suggestions, {} in total, in {:.0} ms{}",
        list.len(),
        gb(list.iter().map(|s| s.bytes).sum()),
        start.elapsed().as_secs_f64() * 1000.0,
        if network {
            " (network drive: no checks on disk)"
        } else {
            ""
        }
    );
    for s in &list {
        println!("{}", suggestion_line(s));
    }
    ExitCode::SUCCESS
}

/// The suggestions of `tree` with the protected paths of this machine.
fn suggestions(tree: &Tree, ctx: &SuggestCtx, rules: &[Rule], check_disk: bool) -> Vec<Suggestion> {
    let protected = ProtectedNodes::resolve(&Protector::for_this_machine(), tree);
    let plan = suggest::plan(tree, &protected, ctx, rules);
    let passed = if check_disk {
        suggest::run_checks(
            plan.checks(),
            &OsProbe,
            SystemTime::now(),
            Instant::now() + CHECK_LIMIT,
        )
    } else {
        vec![false; plan.checks().len()]
    };
    suggest::finish(tree, rules, &plan, &passed, ctx.os)
}

fn rule_line(rule: &Rule) -> String {
    format!(
        "{}\t{:?}\t{:?}\t{:?}",
        rule.id, rule.os, rule.group, rule.safety
    )
    .to_lowercase()
}

fn suggestion_line(s: &Suggestion) -> String {
    let folders = if s.folders == 1 {
        "1 folder".to_owned()
    } else {
        format!("{} folders", s.folders)
    };
    let age = s
        .older_than_days
        .map_or_else(String::new, |days| format!("\tunchanged for {days} days"));
    format!(
        "{:>9}\t{}\t{:?}\t{folders}, {} nodes\t{}{age}",
        gb(s.bytes),
        s.rule,
        s.safety,
        s.nodes.len(),
        s.common_path
    )
}

#[cfg(test)]
mod tests {
    use std::fs;

    use clap::Parser;

    use super::*;
    use crate::{Cli, Command};

    #[test]
    fn parses_the_folder_or_the_list_of_rules() {
        let cli = Cli::try_parse_from(["barrendero-cli", "suggest", "/"]).unwrap();
        assert!(matches!(
            cli.command,
            Command::Suggest {
                path: Some(_),
                list_rules: false,
                ..
            }
        ));
        let cli = Cli::try_parse_from(["barrendero-cli", "suggest", "--list-rules"]).unwrap();
        assert!(matches!(
            cli.command,
            Command::Suggest {
                path: None,
                list_rules: true,
                ..
            }
        ));
        assert!(Cli::try_parse_from(["barrendero-cli", "suggest"]).is_err());
    }

    #[test]
    fn every_rule_is_listed() {
        let rules = suggest::builtin().unwrap();
        let lines: Vec<String> = rules.iter().map(rule_line).collect();
        assert!(
            lines
                .iter()
                .any(|l| l.starts_with("node-modules\tany\tdev\tsafe"))
        );
        assert_eq!(lines.len(), rules.len());
    }

    /// An old `node_modules` in a temporary home folder is suggested; nothing is deleted.
    #[test]
    fn suggests_an_old_node_modules_in_a_temporary_folder() {
        // Not in the system's temporary folder: on macOS it is inside `/private`, protected with
        // everything in it, so nothing there is ever suggested (the same place as `delete-demo`).
        let home = tempfile::Builder::new()
            .prefix("barrendero-suggest-")
            .tempdir_in(crate::delete_demo::base_dir().unwrap())
            .unwrap();
        let project = home.path().join("web");
        let modules = project.join("node_modules");
        fs::create_dir_all(modules.join("pkg")).unwrap();
        fs::write(modules.join("pkg").join("blob"), vec![1u8; 60_000_000]).unwrap();
        fs::write(project.join("package.json"), "{}").unwrap();
        let old = SystemTime::now() - Duration::from_hours(24 * 90);
        suggest::set_modified(&modules.join("pkg"), old).unwrap();
        suggest::set_modified(&modules, old).unwrap();

        let tree = scanner::scan(
            home.path(),
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(false),
        )
        .unwrap();
        let ctx = SuggestCtx {
            os: Os::current(),
            home: Some(home.path().to_path_buf()),
        };
        let list = suggestions(&tree, &ctx, suggest::builtin().unwrap(), true);
        let s = list.iter().find(|s| s.rule == "node-modules").unwrap();
        assert_eq!(tree.path(s.nodes[0]), modules);
        let line = suggestion_line(s);
        assert!(
            line.contains("node-modules\tSafe\t1 folder, 1 nodes"),
            "{line}"
        );
        assert!(line.ends_with("unchanged for 60 days"), "{line}");
        assert!(modules.join("pkg").join("blob").exists());
    }
}
