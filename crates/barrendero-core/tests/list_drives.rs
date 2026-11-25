//! Lists the real drives of the machine running the tests (macOS or Windows). Read-only.

use barrendero_core::drives::list_drives;

#[test]
fn lists_the_boot_drive_with_its_space() {
    let drives = list_drives().expect("the OS lists its drives");
    let boot: Vec<_> = drives.iter().filter(|d| d.is_boot).collect();
    assert_eq!(boot.len(), 1, "exactly one boot drive in {drives:#?}");
    assert_eq!(drives[0].id, boot[0].id, "the boot drive is listed first");

    let space = boot[0].space.expect("the boot drive answers in time");
    assert!(space.total_bytes > 0);
    assert!(space.used_bytes + space.available_bytes <= space.total_bytes);
    assert_ne!(boot[0].file_system, "—");
}

#[test]
fn ids_are_unique_and_equal_to_mount_points() {
    let drives = list_drives().unwrap();
    let mut ids: Vec<_> = drives.iter().map(|d| d.id.as_str()).collect();
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), drives.len());
    assert!(drives.iter().all(|d| d.id == d.mount_point));
}

#[cfg(target_os = "macos")]
#[test]
fn macos_hides_the_apfs_system_volumes() {
    let drives = list_drives().unwrap();
    assert!(
        drives
            .iter()
            .all(|d| !d.mount_point.starts_with("/System/Volumes")),
        "{drives:#?}"
    );
}
