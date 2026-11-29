//! Debugging CLI for Barrendero. More subcommands (`dump`) arrive with later changes.

mod ai;
mod bench;
mod delete_demo;
mod permissions;
mod protected;
mod saved;
mod scan;
mod suggest;
mod trash;

use std::path::PathBuf;
use std::process::ExitCode;

use barrendero_core::drives::{self, Drive, Probe};
use clap::{Parser, Subcommand};

#[derive(Debug, Parser)]
#[command(name = "barrendero-cli", about = "Barrendero debugging CLI")]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// Print the application name, version and platform.
    Version,
    /// List the mounted drives with the space the OS reports (read-only).
    Drives {
        /// Print every mount table entry and what each volume reported, before filtering.
        #[arg(long)]
        raw: bool,
    },
    /// Scan a folder (read-only) and print its size on disk, its largest folders and files,
    /// and the folders that could not be read. Ctrl+C cancels and prints what was counted.
    Scan {
        /// Folder to scan, e.g. `/` or `C:\`.
        path: PathBuf,
        /// Files at least this big (bytes on disk) are listed as large files.
        #[arg(long, default_value_t = barrendero_core::scanner::DEFAULT_LARGE_FILE_THRESHOLD)]
        threshold: u64,
        /// Largest folders to print per level.
        #[arg(long, default_value_t = 10)]
        top: usize,
        /// Levels of folders to print below the root.
        #[arg(long, default_value_t = 2)]
        depth: usize,
    },
    /// Say whether each path is protected (never deleted by Barrendero) and why, with the rules
    /// of this machine, and what the deletion guard would answer. Read-only.
    Protected {
        /// Paths to check, e.g. `/System/Library` or `C:\Windows\System32`.
        #[arg(required = true)]
        paths: Vec<PathBuf>,
    },
    /// Scan a folder (read-only) and print the cleanup suggestions of the built-in rules
    /// (add-suggestion-rules), with the same code as the app. Nothing is deleted.
    Suggest {
        /// Folder to scan, e.g. `/`, `~` or `C:\`.
        #[arg(required_unless_present = "list_rules")]
        path: Option<PathBuf>,
        /// Print the id, system, group and safety of every rule instead.
        #[arg(long)]
        list_rules: bool,
        /// Home folder for the rules under `~` (by default, the user's).
        #[arg(long)]
        home: Option<PathBuf>,
    },
    /// Measure the scan (RNF-1), the memory of the tree (RNF-3) and the views (RNF-2).
    #[command(subcommand)]
    Bench(bench::Bench),
    /// Show a deletion with the same code as the app, on a tree created in a temporary folder
    /// (`~/Library/Caches` on macOS, `%TEMP%` on Windows) that must pass the real guard: the
    /// scanned root refused, a folder, a large file and a partial deletion. Never touches
    /// anything outside that folder; in the Trash mode, what is moved starts with
    /// `barrendero-demo`. With `--undo`, it then moves it back, with one item's place taken.
    DeleteDemo {
        #[arg(long, value_enum)]
        mode: delete_demo::Mode,
        /// Then undo it, as the app does (only with --mode trash).
        #[arg(long)]
        undo: bool,
        /// Also create `barrendero-demo-many/` with this many small files (100 per folder) and
        /// print how long the deletion took: to measure the permanent walk.
        #[arg(long, default_value_t = 0)]
        files: usize,
    },
    /// List the saved scans (add-scan-cache) and the mounted drive each belongs to. Read-only.
    Saved {
        /// Folder of the saved scans; by default the app's
        /// (`~/Library/Application Support/com.barrendero.desktop/scans`,
        /// `%APPDATA%\com.barrendero.desktop\scans`).
        #[arg(long)]
        dir: Option<PathBuf>,
    },
    /// Say whether this process has Full Disk Access (macOS, with what each probe folder gave)
    /// or runs as administrator (Windows). Read-only.
    Permissions,
    /// Say where the Trash of a drive is, whether Barrendero trusts it and how big it is (or
    /// why that is not known). Read-only: it never empties anything.
    Trash {
        /// The drive's mount point, e.g. `/`, `/Volumes/T7` or `C:\`.
        drive: String,
    },
    /// Scan a folder (read-only) and print what «¿Qué es esto?» would send to Claude
    /// (add-ai-folder-explain), with the same code as the app. No network, no Claude Code.
    AiDigest {
        /// Folder to scan and describe, e.g. `~/Library`.
        path: PathBuf,
        /// Print the whole digest as JSON.
        #[arg(long)]
        json: bool,
        /// The digest of the whole drive («Analizar la unidad con Claude», add-ai-drive-analysis):
        /// the folder is its root, with the free space and Trash of its drive and the
        /// suggestions of the rules.
        #[arg(long)]
        drive: bool,
    },
    /// Say where Claude Code is and whether it is signed in, without using the subscription.
    AiStatus,
    /// Ask the user's Claude Code about a folder, as «¿Qué es esto?» does: uses the
    /// subscription, so only by hand. Nothing is marked, deleted or saved.
    AiExplain {
        /// Folder to scan and ask about.
        path: PathBuf,
        /// Claude model (Claude Code alias).
        #[arg(long, default_value = "opus", value_parser = ["fable", "opus", "sonnet", "haiku"])]
        model: String,
        /// Language of the answer.
        #[arg(long, default_value = "es", value_parser = ["es", "en"])]
        lang: String,
        /// Analyze the whole drive («Analizar la unidad con Claude», add-ai-drive-analysis): the
        /// folder is its root, and the answer leaves out what the rules already suggest.
        #[arg(long)]
        drive: bool,
        /// Write Claude Code's output, as it is, to this file (to record a test fixture).
        #[arg(long)]
        save_output: Option<PathBuf>,
    },
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    match cli.command {
        Command::Version => {
            let info = barrendero_core::app_info();
            println!("{} {} ({}/{})", info.name, info.version, info.os, info.arch);
            ExitCode::SUCCESS
        }
        Command::Scan {
            path,
            threshold,
            top,
            depth,
        } => scan::run(&path, threshold, top, depth),
        Command::Suggest {
            path,
            list_rules,
            home,
        } => suggest::run(path.as_deref(), list_rules, home),
        Command::Bench(bench) => bench::run(&bench),
        Command::Protected { paths } => protected::run(&paths),
        Command::DeleteDemo { mode, undo, files } => delete_demo::run(mode, undo, files),
        Command::Trash { drive } => trash::run(&drive),
        Command::AiDigest { path, json, drive } => ai::digest(&path, json, drive),
        Command::AiStatus => ai::status(),
        Command::AiExplain {
            path,
            model,
            lang,
            drive,
            save_output,
        } => {
            let model = match model.as_str() {
                "fable" => barrendero_core::settings::AiModel::Fable,
                "sonnet" => barrendero_core::settings::AiModel::Sonnet,
                "haiku" => barrendero_core::settings::AiModel::Haiku,
                _ => barrendero_core::settings::AiModel::Opus,
            };
            let language = if lang == "en" {
                barrendero_core::language::Language::En
            } else {
                barrendero_core::language::Language::Es
            };
            ai::explain(
                &path,
                &ai::ExplainOptions {
                    model,
                    language,
                    drive,
                    save_output: save_output.as_deref(),
                },
            )
        }
        Command::Permissions => permissions::run(),
        Command::Saved { dir } => saved::run(dir.as_deref()),
        Command::Drives { raw } => {
            let result = if raw {
                drives::list_volumes().map(|volumes| volumes.iter().for_each(print_volume))
            } else {
                drives::list_drives().map(|drives| drives.iter().for_each(print_drive))
            };
            match result {
                Ok(()) => ExitCode::SUCCESS,
                Err(error) => {
                    eprintln!("error: {error}");
                    ExitCode::FAILURE
                }
            }
        }
    }
}

/// Decimal gigabytes, as Finder and Explorer show them.
#[allow(clippy::cast_precision_loss)]
pub(crate) fn gb(bytes: u64) -> String {
    format!("{:.1} GB", bytes as f64 / 1e9)
}

fn print_drive(drive: &Drive) {
    let space = drive.space.map_or_else(
        || "no responde".to_owned(),
        |s| {
            format!(
                "{} used / {} total, {} free",
                gb(s.used_bytes),
                gb(s.total_bytes),
                gb(s.available_bytes)
            )
        },
    );
    println!(
        "{}{}\t{}\t{:?} {:?}\t{}\t{}\t{}",
        if drive.is_boot { "* " } else { "  " },
        drive.mount_point,
        drive.label.as_deref().unwrap_or("-"),
        drive.kind,
        drive.media,
        drive.file_system,
        space,
        drive.volume_key
    );
}

fn print_volume((entry, probe): &(drives::MountEntry, Probe)) {
    println!("{entry:?}\n    {probe:?}");
}
