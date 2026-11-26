//! `barrendero-cli trash`: where the Trash of a drive is, whether Barrendero trusts it, and how
//! big it is or why that is not known (RF-DEL-10; add-empty-trash, D8). Read-only: there is no
//! emptying here, because emptying the real Trash of a user's drive cannot be undone.

use std::process::ExitCode;

use barrendero_core::delete::{
    DriveTrashes, FolderCheck, SystemTrashes, TrashEnv, TrashLocation, TrashState, check_folder,
    trash_location,
};
use barrendero_core::drives::{self, Drive};

use crate::gb;

pub fn run(drive: &str) -> ExitCode {
    let drives = match drives::list_drives() {
        Ok(drives) => drives,
        Err(error) => {
            eprintln!("error: {error}");
            return ExitCode::FAILURE;
        }
    };
    let Some(drive) = drives.iter().find(|d| same_drive(&d.mount_point, drive)) else {
        eprintln!("error: {drive} is not a drive of the list; these are:");
        for d in &drives {
            eprintln!("  {}", d.mount_point);
        }
        return ExitCode::FAILURE;
    };
    let env = TrashEnv::current();
    for line in describe(drive, &env, SystemTrashes::new(env.clone()).state(drive)) {
        println!("{line}");
    }
    ExitCode::SUCCESS
}

/// `/Volumes/T7/` and `/Volumes/T7`, or `c:` and `C:\`, are the same drive.
fn same_drive(a: &str, b: &str) -> bool {
    let trim = |s: &str| s.trim_end_matches(['/', '\\']).to_lowercase();
    trim(a) == trim(b)
}

fn describe(drive: &Drive, env: &TrashEnv, state: TrashState) -> Vec<String> {
    let mut lines = vec![format!("drive: {}", drive.mount_point)];
    match trash_location(drive, env) {
        TrashLocation::Folder { path, anchor } => {
            lines.push(format!("trash: {}", path.display()));
            let check = match check_folder(&path, &anchor, env.uid) {
                FolderCheck::Missing => "missing (nothing was ever thrown away here)",
                FolderCheck::NoAccess => "cannot be read",
                FolderCheck::NotATrash => "NOT trusted (a link, another volume or user)",
                FolderCheck::Trusted => "trusted",
            };
            lines.push(format!("folder: {check}"));
        }
        TrashLocation::RecycleBin { root } => {
            lines.push(format!("trash: the Recycle Bin of {}", root.display()));
        }
        TrashLocation::None => lines.push("trash: none for this drive".to_owned()),
    }
    lines.push(match state {
        TrashState::Available { total_bytes, items } => {
            format!("state: available, {} in {items} items", gb(total_bytes))
        }
        TrashState::NoAccess => {
            "state: no access (macOS: Barrendero needs Full Disk Access)".to_owned()
        }
        TrashState::NoTrash => "state: no Trash".to_owned(),
    });
    lines
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use barrendero_core::drives::{DriveKind, DriveMedia};
    use barrendero_core::kind::Os;

    use super::*;

    #[test]
    fn a_drive_is_found_with_or_without_its_trailing_separator() {
        assert!(same_drive("/Volumes/T7", "/Volumes/T7/"));
        assert!(same_drive(r"C:\", "c:"));
        assert!(!same_drive("/Volumes/T7", "/Volumes/T"));
    }

    #[test]
    fn a_network_drive_has_no_trash() {
        let nas = Drive {
            id: "/Volumes/NAS".to_owned(),
            label: None,
            mount_point: "/Volumes/NAS".to_owned(),
            kind: DriveKind::Network,
            media: DriveMedia::Unknown,
            file_system: "smbfs".to_owned(),
            is_boot: false,
            space: None,
            volume_key: "mount:/Volumes/NAS".to_owned(),
        };
        let env = TrashEnv {
            os: Os::MacOs,
            home: Some(PathBuf::from("/Users/ana")),
            uid: Some(501),
        };
        assert_eq!(
            describe(&nas, &env, TrashState::NoTrash),
            [
                "drive: /Volumes/NAS",
                "trash: none for this drive",
                "state: no Trash"
            ]
        );
    }
}
