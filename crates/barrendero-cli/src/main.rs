//! Debugging CLI for Barrendero. More subcommands (`scan`, `dump`, `bench`) arrive with later changes.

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
}

fn main() {
    let cli = Cli::parse();
    match cli.command {
        Command::Version => {
            let info = barrendero_core::app_info();
            println!("{} {} ({}/{})", info.name, info.version, info.os, info.arch);
        }
    }
}
