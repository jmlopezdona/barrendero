//! Saved scans (add-scan-cache, `docs/02-arquitectura.md` §4.8): the last scan of each drive,
//! kept in the app's data folder to open it again without scanning (RF-CCH-1).

mod format;
mod store;

pub use format::{CacheError, Encoded, FORMAT_VERSION, SavedMeta, decode, encode, read_meta};
pub use store::ScanStore;
pub(crate) use store::fnv1a;

use crate::drives::Drive;

/// The saved scan of each mounted drive that has one, matched by its volume (design D3): a USB
/// drive mounted elsewhere finds its scan; another drive mounted at the same place does not.
pub fn for_drives<'a>(drives: &'a [Drive], saved: &[SavedMeta]) -> Vec<(&'a Drive, SavedMeta)> {
    drives
        .iter()
        .filter_map(|drive| {
            saved
                .iter()
                .find(|meta| meta.volume_key == drive.volume_key)
                .map(|meta| (drive, meta.clone()))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drives::{DriveKind, DriveMedia};

    fn drive(mount: &str, key: &str) -> Drive {
        Drive {
            id: mount.to_owned(),
            label: None,
            mount_point: mount.to_owned(),
            kind: DriveKind::External,
            media: DriveMedia::Unknown,
            file_system: "exFAT".to_owned(),
            is_boot: false,
            space: None,
            volume_key: key.to_owned(),
        }
    }

    fn saved(key: &str, root: &str) -> SavedMeta {
        SavedMeta {
            volume_key: key.to_owned(),
            root_path: root.to_owned(),
            scanned_at: 1,
            complete: true,
            bytes: 0,
            files: 0,
            dirs: 0,
            nodes: 1,
            body_len: 0,
            expected_used: None,
        }
    }

    #[test]
    fn drives_find_their_scan_by_volume() {
        let saved = [
            saved("uuid:USB", "E:\\"),
            saved("uuid:OLD", "/Volumes/Untitled"),
            saved("mount:/Volumes/Backups", "/Volumes/Backups"),
            saved("uuid:GONE", "/Volumes/T7"),
        ];
        let drives = [
            // The USB drive scanned as E: is now F:.
            drive("F:\\", "uuid:USB"),
            // Another disk mounted where the old one was.
            drive("/Volumes/Untitled", "uuid:NEW"),
            // A network share, by its mount point.
            drive("/Volumes/Backups", "mount:/Volumes/Backups"),
        ];
        let found: Vec<(&str, String)> = for_drives(&drives, &saved)
            .into_iter()
            .map(|(d, m)| (d.id.as_str(), m.root_path))
            .collect();
        assert_eq!(
            found,
            [
                ("F:\\", "E:\\".to_owned()),
                ("/Volumes/Backups", "/Volumes/Backups".to_owned())
            ]
        );
    }
}
