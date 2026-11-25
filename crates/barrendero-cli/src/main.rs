//! Debugging CLI for Barrendero. More subcommands (`scan`, `dump`, `bench`) arrive with later changes.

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
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    match cli.command {
        Command::Version => {
            let info = barrendero_core::app_info();
            println!("{} {} ({}/{})", info.name, info.version, info.os, info.arch);
            ExitCode::SUCCESS
        }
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
fn gb(bytes: u64) -> String {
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
        "{}{}\t{}\t{:?} {:?}\t{}\t{}",
        if drive.is_boot { "* " } else { "  " },
        drive.mount_point,
        drive.label.as_deref().unwrap_or("-"),
        drive.kind,
        drive.media,
        drive.file_system,
        space
    );
}

fn print_volume((entry, probe): &(drives::MountEntry, Probe)) {
    println!("{entry:?}\n    {probe:?}");
}
