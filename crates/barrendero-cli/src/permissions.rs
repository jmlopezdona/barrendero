//! `barrendero-cli permissions`: the permissions of this process (add-permissions-onboarding,
//! RF-PER-1, RF-PER-2). Read-only. On macOS the answer is about the program that runs it: in a
//! terminal, the terminal's Full Disk Access.

use std::process::ExitCode;

use barrendero_core::permissions::{self, FullDiskAccess, PermissionStatus, ProbeOutcome};

pub fn run() -> ExitCode {
    match permissions::check() {
        PermissionStatus::MacOs { full_disk_access } => {
            let answer = match full_disk_access {
                FullDiskAccess::Granted => "granted",
                FullDiskAccess::Missing => "missing",
                FullDiskAccess::Unknown => "unknown (no folder to tell)",
            };
            println!("Full Disk Access: {answer}");
            println!("\nProbes:");
            for (path, outcome) in permissions::probes() {
                let outcome = match outcome {
                    ProbeOutcome::Readable => "readable",
                    ProbeOutcome::NotFound => "not found",
                    ProbeOutcome::Restricted => "hidden by macOS (EPERM)",
                    ProbeOutcome::Failed => "other error",
                };
                println!("  {:<24} {}", outcome, path.display());
            }
        }
        PermissionStatus::Windows { elevated } => {
            println!(
                "Elevated (administrator): {}",
                if elevated { "yes" } else { "no" }
            );
        }
    }
    ExitCode::SUCCESS
}
