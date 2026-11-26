//! Pure drive model: turns what the OS reports into [`Drive`]s. No OS calls here, so every rule
//! (filtering, classification, file system names, used space, order) is tested on any machine
//! with synthetic volumes from both platforms (add-drive-listing, D3).

use serde::{Deserialize, Serialize};

/// Where a drive lives, as shown in the card subtitle («SSD interno», «Unidad de red»…).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub enum DriveKind {
    Internal,
    External,
    Removable,
    Network,
}

/// Storage medium, when the OS reports it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub enum DriveMedia {
    Ssd,
    Hdd,
    Unknown,
}

/// Space reported by the OS, in bytes. `used = total - available`, like Finder and Explorer.
///
/// Byte counts cross IPC as plain `number`s (exact up to 2^53 bytes, 9 PB): TypeScript has no
/// `u64`, and `bigint` would leak into every size the UI formats (D3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct DriveSpace {
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub total_bytes: u64,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub used_bytes: u64,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub available_bytes: u64,
}

/// A mounted drive the user can choose to analyse.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct Drive {
    /// Stable while the drive stays mounted at the same place: the mount point (D4).
    pub id: String,
    /// Volume name or label («Macintosh HD», «Windows»). `None` when the volume has none; the UI
    /// then shows a generic name («Disco local (D:)»), since that text depends on the language.
    pub label: Option<String>,
    /// `/`, `/Volumes/Samsung T7`, `C:\`.
    pub mount_point: String,
    pub kind: DriveKind,
    pub media: DriveMedia,
    /// Display name of the file system: `APFS`, `NTFS`, `exFAT`, `SMB`…
    pub file_system: String,
    /// The drive the OS booted from (listed first).
    pub is_boot: bool,
    /// `None` when the drive did not report its space in time («No responde», D5).
    pub space: Option<DriveSpace>,
    /// The volume behind the drive, to find its saved scan wherever it is mounted
    /// (add-scan-cache, D3): `uuid:<id>` when the OS gives an identifier, `mount:<mount point>`
    /// otherwise (network). Backend only: it never reaches the UI.
    #[serde(skip)]
    #[cfg_attr(feature = "specta", specta(skip))]
    pub volume_key: String,
}

/// The key of a volume for its saved scan (add-scan-cache, D3).
pub fn volume_key(volume_id: Option<&str>, mount_point: &str) -> String {
    match volume_id.map(str::trim).filter(|id| !id.is_empty()) {
        Some(id) => format!("uuid:{}", id.to_ascii_uppercase()),
        None => format!("mount:{mount_point}"),
    }
}

/// One entry of the mount table. Cheap to read: building it never touches the volume, so a hung
/// network share cannot block it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MountEntry {
    pub mount_point: String,
    /// File system type as the mount table names it (`apfs`, `smbfs`), if known without I/O.
    pub fs_type: Option<String>,
    pub network: bool,
    pub is_boot: bool,
    /// Volumes the user never chooses: APFS system volumes (`nobrowse`), pseudo file systems.
    pub hidden: bool,
}

/// What the OS says about a volume once it is asked (may block on a dead network share).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VolumeDetails {
    pub label: Option<String>,
    /// File system type as the volume reports it (`apfs`, `NTFS`, `FAT32`).
    pub fs_type: Option<String>,
    pub removable: bool,
    /// `Some(false)` for a drive on an external bus (USB, Thunderbolt, SD); `None` if unknown.
    pub internal: Option<bool>,
    pub media: DriveMedia,
    pub total_bytes: u64,
    pub available_bytes: u64,
    /// The identifier of the volume (`NSURLVolumeUUIDStringKey`, the volume GUID on Windows),
    /// if the OS gives one.
    pub volume_id: Option<String>,
}

/// Result of asking a volume for its details.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Probe {
    Ready(VolumeDetails),
    /// No medium inserted (empty card reader, optical drive): not listed.
    NoMedia,
    /// Did not answer in time: listed as «No responde».
    TimedOut,
}

/// Builds the drive list from the mount table and each volume's probe, filtered and sorted.
pub fn build_drives(volumes: Vec<(MountEntry, Probe)>) -> Vec<Drive> {
    let mut drives: Vec<Drive> = volumes
        .into_iter()
        .filter_map(|(entry, probe)| to_drive(entry, probe))
        .collect();
    sort_drives(&mut drives);
    drives
}

fn to_drive(entry: MountEntry, probe: Probe) -> Option<Drive> {
    if entry.hidden {
        return None;
    }
    match probe {
        Probe::NoMedia => None,
        Probe::TimedOut => Some(Drive {
            id: entry.mount_point.clone(),
            label: fallback_label(&entry.mount_point),
            kind: if entry.network {
                DriveKind::Network
            } else {
                DriveKind::External
            },
            media: DriveMedia::Unknown,
            file_system: file_system_name(entry.fs_type.as_deref()),
            is_boot: entry.is_boot,
            space: None,
            volume_key: volume_key(None, &entry.mount_point),
            mount_point: entry.mount_point,
        }),
        Probe::Ready(details) => Some(Drive {
            id: entry.mount_point.clone(),
            label: details
                .label
                .clone()
                .filter(|l| !l.trim().is_empty())
                .or_else(|| fallback_label(&entry.mount_point)),
            kind: classify(entry.network, &details),
            media: details.media,
            // The mount table names network protocols (`smbfs`); the volume reports the remote
            // file system, which says less to the user.
            file_system: {
                let from_table = entry.fs_type.as_deref().filter(|f| !f.is_empty());
                let from_volume = details.fs_type.as_deref().filter(|f| !f.is_empty());
                file_system_name(if entry.network {
                    from_table.or(from_volume)
                } else {
                    from_volume.or(from_table)
                })
            },
            is_boot: entry.is_boot,
            space: Some(space(details.total_bytes, details.available_bytes)),
            volume_key: volume_key(details.volume_id.as_deref(), &entry.mount_point),
            mount_point: entry.mount_point,
        }),
    }
}

/// Network first (it may also report itself as removable), then removable media, then the bus.
pub fn classify(network: bool, details: &VolumeDetails) -> DriveKind {
    if network {
        DriveKind::Network
    } else if details.removable {
        DriveKind::Removable
    } else if details.internal == Some(false) {
        DriveKind::External
    } else {
        DriveKind::Internal
    }
}

/// `used = total - available`, never negative.
pub fn space(total_bytes: u64, available_bytes: u64) -> DriveSpace {
    let available_bytes = available_bytes.min(total_bytes);
    DriveSpace {
        total_bytes,
        used_bytes: total_bytes - available_bytes,
        available_bytes,
    }
}

/// A name for volumes without a label: the last component of a macOS mount point
/// (`/Volumes/Samsung T7` → `Samsung T7`). Windows drive roots have none (the UI says «Disco
/// local»).
fn fallback_label(mount_point: &str) -> Option<String> {
    let trimmed = mount_point.trim_end_matches(['/', '\\']);
    if trimmed.is_empty() || trimmed.ends_with(':') {
        return None;
    }
    trimmed
        .rsplit(['/', '\\'])
        .next()
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

/// Display name of a file system type as macOS or Windows reports it.
pub fn file_system_name(fs_type: Option<&str>) -> String {
    let Some(raw) = fs_type.map(str::trim).filter(|s| !s.is_empty()) else {
        return "—".to_owned();
    };
    let name = match raw.to_ascii_lowercase().as_str() {
        "apfs" => "APFS",
        "hfs" | "hfs+" => "HFS+",
        "exfat" => "exFAT",
        "msdos" | "fat" | "fat12" | "fat16" => "FAT",
        "fat32" => "FAT32",
        "ntfs" => "NTFS",
        "refs" => "ReFS",
        "smbfs" | "smb" | "cifs" => "SMB",
        "afpfs" => "AFP",
        "nfs" => "NFS",
        "webdav" => "WebDAV",
        "udf" => "UDF",
        "cdfs" | "cd9660" => "CDFS",
        _ => return raw.to_owned(),
    };
    name.to_owned()
}

fn kind_rank(kind: DriveKind) -> u8 {
    match kind {
        DriveKind::Internal => 0,
        DriveKind::External => 1,
        DriveKind::Removable => 2,
        DriveKind::Network => 3,
    }
}

/// Boot drive first, then internal, external, removable and network; by name inside each group.
pub fn sort_drives(drives: &mut [Drive]) {
    drives.sort_by_cached_key(|d| {
        (
            !d.is_boot,
            kind_rank(d.kind),
            // Unlabelled drives sort by their letter or mount point.
            d.label.as_deref().unwrap_or(&d.mount_point).to_lowercase(),
            d.mount_point.to_lowercase(),
        )
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const GB: u64 = 1_000_000_000;

    fn mount(mount_point: &str, fs: &str) -> MountEntry {
        MountEntry {
            mount_point: mount_point.to_owned(),
            fs_type: Some(fs.to_owned()),
            network: false,
            is_boot: false,
            hidden: false,
        }
    }

    fn details(label: &str, fs: &str, total_gb: f64, free_gb: f64) -> VolumeDetails {
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let bytes = |gb: f64| (gb * 1e9) as u64;
        VolumeDetails {
            label: (!label.is_empty()).then(|| label.to_owned()),
            fs_type: Some(fs.to_owned()),
            removable: false,
            internal: Some(true),
            media: DriveMedia::Ssd,
            total_bytes: bytes(total_gb),
            available_bytes: bytes(free_gb),
            volume_id: None,
        }
    }

    /// The mount table of a Mac with an external SSD and an SMB share (design `Main.dc.html`).
    fn macos_volumes() -> Vec<(MountEntry, Probe)> {
        let hidden = |p: &str| MountEntry {
            hidden: true,
            ..mount(p, "apfs")
        };
        vec![
            (
                MountEntry {
                    is_boot: true,
                    ..mount("/", "apfs")
                },
                Probe::Ready(details("Macintosh HD", "apfs", 994.7, 212.4)),
            ),
            (hidden("/System/Volumes/Data"), Probe::TimedOut),
            (hidden("/System/Volumes/VM"), Probe::TimedOut),
            (hidden("/System/Volumes/Preboot"), Probe::TimedOut),
            (hidden("/System/Volumes/Update"), Probe::TimedOut),
            (
                MountEntry {
                    hidden: true,
                    ..mount("/dev", "devfs")
                },
                Probe::TimedOut,
            ),
            (
                MountEntry {
                    network: true,
                    ..mount("/Volumes/Backups", "smbfs")
                },
                Probe::Ready(VolumeDetails {
                    internal: None,
                    ..details("Backups", "smbfs", 3998.0, 1288.0)
                }),
            ),
            (
                mount("/Volumes/Samsung T7", "exfat"),
                Probe::Ready(VolumeDetails {
                    internal: Some(false),
                    ..details("Samsung T7", "exfat", 1000.2, 359.7)
                }),
            ),
        ]
    }

    /// The drives of the Windows design (`C:` boot SSD, `D:` hard disk, `E:` USB stick) plus a
    /// mapped network drive, an empty card reader and a drive without a label.
    fn windows_volumes() -> Vec<(MountEntry, Probe)> {
        vec![
            (
                MountEntry {
                    network: true,
                    ..mount("Z:\\", "")
                },
                Probe::Ready(VolumeDetails {
                    internal: None,
                    ..details("Compartida", "NTFS", 2000.0, 500.0)
                }),
            ),
            (
                mount("E:\\", ""),
                Probe::Ready(VolumeDetails {
                    removable: true,
                    media: DriveMedia::Unknown,
                    ..details("USB", "FAT32", 57.6, 45.5)
                }),
            ),
            (mount("F:\\", ""), Probe::NoMedia),
            (
                mount("G:\\", ""),
                Probe::Ready(details("", "NTFS", 500.0, 100.0)),
            ),
            (
                mount("D:\\", ""),
                Probe::Ready(VolumeDetails {
                    media: DriveMedia::Hdd,
                    ..details("Datos", "NTFS", 1863.0, 759.0)
                }),
            ),
            (
                MountEntry {
                    is_boot: true,
                    ..mount("C:\\", "")
                },
                Probe::Ready(details("Windows", "NTFS", 476.3, 44.5)),
            ),
        ]
    }

    fn ids(drives: &[Drive]) -> Vec<&str> {
        drives.iter().map(|d| d.id.as_str()).collect()
    }

    #[test]
    fn macos_lists_one_macintosh_hd_and_no_system_volumes() {
        let drives = build_drives(macos_volumes());
        assert_eq!(
            ids(&drives),
            ["/", "/Volumes/Samsung T7", "/Volumes/Backups"]
        );
        assert!(drives.iter().all(|d| !d.id.starts_with("/System/Volumes")));
        let hd = &drives[0];
        assert_eq!(hd.label.as_deref(), Some("Macintosh HD"));
        assert_eq!(hd.file_system, "APFS");
        assert_eq!(hd.kind, DriveKind::Internal);
        assert!(hd.is_boot);
    }

    #[test]
    fn macos_classifies_external_and_network() {
        let drives = build_drives(macos_volumes());
        let t7 = &drives[1];
        assert_eq!(
            (t7.kind, t7.file_system.as_str()),
            (DriveKind::External, "exFAT")
        );
        let backups = &drives[2];
        assert_eq!(
            (backups.kind, backups.file_system.as_str()),
            (DriveKind::Network, "SMB")
        );
    }

    #[test]
    fn windows_skips_drives_without_media_and_sorts_by_group() {
        let drives = build_drives(windows_volumes());
        assert_eq!(ids(&drives), ["C:\\", "D:\\", "G:\\", "E:\\", "Z:\\"]);
        assert!(!ids(&drives).contains(&"F:\\"));
    }

    #[test]
    fn windows_classification_and_labels() {
        let drives = build_drives(windows_volumes());
        let by_id = |id: &str| drives.iter().find(|d| d.id == id).unwrap();
        assert_eq!(by_id("C:\\").label.as_deref(), Some("Windows"));
        assert_eq!(
            by_id("G:\\").label,
            None,
            "no label: the UI shows «Disco local (G:)»"
        );
        assert_eq!(by_id("D:\\").media, DriveMedia::Hdd);
        assert_eq!(by_id("E:\\").kind, DriveKind::Removable);
        assert_eq!(by_id("E:\\").file_system, "FAT32");
        assert_eq!(by_id("Z:\\").kind, DriveKind::Network);
        assert_eq!(
            by_id("Z:\\").file_system,
            "NTFS",
            "Windows does not name the protocol"
        );
    }

    #[test]
    fn used_is_total_minus_available() {
        let drives = build_drives(macos_volumes());
        let space = drives[0].space.unwrap();
        assert_eq!(space.total_bytes, 994_700_000_000);
        assert_eq!(space.available_bytes, 212_400_000_000);
        assert_eq!(space.used_bytes, 782_300_000_000);
    }

    #[test]
    fn used_never_goes_negative() {
        assert_eq!(
            space(10 * GB, 12 * GB),
            DriveSpace {
                total_bytes: 10 * GB,
                used_bytes: 0,
                available_bytes: 10 * GB,
            }
        );
        assert_eq!(space(0, 0).used_bytes, 0);
    }

    #[test]
    fn timed_out_drive_is_listed_without_space() {
        let entry = MountEntry {
            network: true,
            ..mount("/Volumes/Backups", "smbfs")
        };
        let drives = build_drives(vec![(entry, Probe::TimedOut)]);
        let backups = &drives[0];
        assert_eq!(backups.space, None);
        assert_eq!(backups.kind, DriveKind::Network);
        assert_eq!(backups.label.as_deref(), Some("Backups"));
        assert_eq!(backups.file_system, "SMB");
    }

    #[test]
    fn unknown_bus_is_internal() {
        let d = VolumeDetails {
            internal: None,
            ..details("X", "apfs", 1.0, 1.0)
        };
        assert_eq!(classify(false, &d), DriveKind::Internal);
    }

    #[test]
    fn file_system_names() {
        let cases = [
            ("apfs", "APFS"),
            ("hfs", "HFS+"),
            ("exfat", "exFAT"),
            ("msdos", "FAT"),
            ("FAT32", "FAT32"),
            ("NTFS", "NTFS"),
            ("smbfs", "SMB"),
            ("ReFS", "ReFS"),
            ("zfs", "zfs"),
        ];
        for (raw, shown) in cases {
            assert_eq!(file_system_name(Some(raw)), shown, "{raw}");
        }
        assert_eq!(file_system_name(None), "—");
    }

    #[test]
    fn order_boot_internal_external_removable_network_then_name() {
        let drive = |id: &str, label: &str, kind, is_boot| Drive {
            id: id.into(),
            label: Some(label.into()),
            mount_point: id.into(),
            kind,
            media: DriveMedia::Unknown,
            file_system: "NTFS".into(),
            is_boot,
            space: None,
            volume_key: format!("mount:{id}"),
        };
        let mut drives = vec![
            drive("Z:\\", "red", DriveKind::Network, false),
            drive("E:\\", "usb", DriveKind::Removable, false),
            drive("F:\\", "b", DriveKind::Internal, false),
            drive("D:\\", "A", DriveKind::Internal, false),
            drive("X:\\", "ext", DriveKind::External, false),
            drive("C:\\", "zzz", DriveKind::Internal, true),
        ];
        sort_drives(&mut drives);
        assert_eq!(
            ids(&drives),
            ["C:\\", "D:\\", "F:\\", "X:\\", "E:\\", "Z:\\"]
        );
    }

    #[test]
    fn fallback_labels() {
        assert_eq!(
            fallback_label("/Volumes/Samsung T7").as_deref(),
            Some("Samsung T7")
        );
        assert_eq!(fallback_label("/"), None);
        assert_eq!(fallback_label("C:\\"), None);
    }

    #[test]
    fn drive_serializes_with_camel_case_fields() {
        let json = serde_json::to_value(&build_drives(macos_volumes())[0]).unwrap();
        assert_eq!(json["mountPoint"], "/");
        assert_eq!(json["isBoot"], true);
        assert_eq!(json["kind"], "internal");
        assert_eq!(json["space"]["usedBytes"], 782_300_000_000_u64);
        // The volume key is for the backend only.
        assert!(json.get("volumeKey").is_none());
    }

    #[test]
    fn volume_keys_prefer_the_volume_id() {
        assert_eq!(
            volume_key(Some("1a2b-3c"), "/Volumes/Samsung T7"),
            "uuid:1A2B-3C"
        );
        assert_eq!(volume_key(Some("{abc-123}"), "E:\\"), "uuid:{ABC-123}");
        assert_eq!(
            volume_key(Some("  "), "/Volumes/Backups"),
            "mount:/Volumes/Backups"
        );
        assert_eq!(volume_key(None, "Z:\\"), "mount:Z:\\");
    }

    #[test]
    fn drives_carry_their_volume_key() {
        let mut volumes = macos_volumes();
        for (entry, probe) in &mut volumes {
            if let Probe::Ready(details) = probe
                && !entry.network
            {
                details.volume_id = Some(format!("id-{}", entry.mount_point));
            }
        }
        let drives = build_drives(volumes);
        let key = |mount: &str| {
            drives
                .iter()
                .find(|d| d.mount_point == mount)
                .map(|d| d.volume_key.clone())
                .unwrap()
        };
        assert_eq!(key("/"), "uuid:ID-/");
        assert!(
            drives
                .iter()
                .filter(|d| d.kind == DriveKind::Network)
                .all(|d| d.volume_key == format!("mount:{}", d.mount_point))
        );
    }
}
