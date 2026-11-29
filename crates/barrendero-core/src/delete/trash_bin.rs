//! The Trash of a whole drive (RF-DEL-10; add-empty-trash): where it is, how big it is and
//! emptying it.
//!
//! - **Where** ([`trash_location`], D1): computed here from the drive, never taken from the UI.
//!   On macOS, a folder whose contents are the Trash (`~/.Trash` on the boot volume,
//!   `<mount>/.Trashes/<uid>` elsewhere); on Windows, the Recycle Bin of the drive's root, which
//!   only the shell knows how to read and empty.
//! - **Is it really the Trash?** ([`judge_trash_dir`], D4): a real folder, not a link, on the
//!   same volume as the drive and owned by the user. Pure, tested with synthetic facts.
//! - **How big** ([`measure_folder`], D2) with the scanner (size on disk, hard links once,
//!   never crossing volumes), and **emptying** ([`empty_folder`], D3) with the permanent walk on
//!   each entry, relative to the open Trash folder and never following links (also those that
//!   appear while it is emptied; harden-permanent-delete): a link is deleted as a link, another
//!   volume is never entered, and the Trash folder itself stays.
//!
//! The protected-path guard is not used here: it refuses everything inside `.Trashes` and
//! `$Recycle.Bin`, which is exactly what is emptied. Safety comes from the location being
//! computed here and checked by [`judge_trash_dir`] right before touching anything.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;

use serde::Serialize;

use super::{DeleteFs, FailedEntry, MAX_ERRORS, OsDeleteFs, Removal, io_failure};
use crate::drives::{Drive, DriveKind};
use crate::kind::Os;
use crate::protected::normalize;
use crate::scanner::{
    DirSource, NoProgress, OsDirSource, RawEntry, ScanError, ScanOptions, Scanner, WalkScanner,
};

/// What [`trash_location`] needs to know about the user.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TrashEnv {
    pub os: Os,
    /// The user's home folder.
    pub home: Option<PathBuf>,
    /// The user's id (macOS), which names their Trash on other volumes.
    pub uid: Option<u32>,
}

impl TrashEnv {
    /// The user running Barrendero.
    pub fn current() -> Self {
        Self {
            os: Os::current(),
            home: std::env::home_dir(),
            uid: super::sys::current_uid(),
        }
    }
}

/// Where the Trash of a drive is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TrashLocation {
    /// macOS: everything inside `path` is the Trash. `anchor` is on the same volume as the Trash
    /// (the home folder for the boot volume, whose root is another APFS volume; the mount point
    /// otherwise).
    Folder { path: PathBuf, anchor: PathBuf },
    /// Windows: the Recycle Bin of the drive whose root is `root`.
    RecycleBin { root: PathBuf },
    /// The drive has no Trash (network drives; removable drives on Windows).
    None,
}

/// Where the Trash of `drive` is (D1).
pub fn trash_location(drive: &Drive, env: &TrashEnv) -> TrashLocation {
    if drive.kind == DriveKind::Network {
        return TrashLocation::None;
    }
    let mount = PathBuf::from(&drive.mount_point);
    match env.os {
        Os::MacOs if drive.is_boot => {
            env.home
                .as_ref()
                .map_or(TrashLocation::None, |home| TrashLocation::Folder {
                    path: home.join(".Trash"),
                    anchor: home.clone(),
                })
        }
        Os::MacOs => env
            .uid
            .map_or(TrashLocation::None, |uid| TrashLocation::Folder {
                path: mount.join(".Trashes").join(uid.to_string()),
                anchor: mount,
            }),
        Os::Windows if drive.kind == DriveKind::Removable => TrashLocation::None,
        Os::Windows => TrashLocation::RecycleBin { root: mount },
    }
}

/// How the Trash of a drive is, for the UI (D2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum TrashState {
    /// Its size on disk and how many items it has (at its top level).
    #[serde(rename_all = "camelCase")]
    Available {
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        total_bytes: u64,
        #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
        items: u64,
    },
    /// The system does not let Barrendero read it (macOS without Full Disk Access).
    NoAccess,
    /// The drive has no Trash, or it is turned off.
    NoTrash,
}

/// What emptying a Trash did.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct EmptyOutcome {
    pub freed_bytes: u64,
    /// What is still in the Trash.
    pub remaining_bytes: u64,
    /// Every error, counted.
    pub error_count: u32,
    /// The first [`MAX_ERRORS`].
    pub errors: Vec<FailedEntry>,
}

/// Why a Trash was not emptied. Nothing was touched.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EmptyError {
    NoTrash,
    NoAccess,
    /// Its location is not a real Trash of that drive (a link, another volume, another user's).
    NotATrash,
    /// The system refused, with its own message.
    Failed(String),
}

/// What is known about the Trash folder before trusting it (D4).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TrashDirFacts {
    pub is_symlink: bool,
    pub is_dir: bool,
    /// Whether the folder that holds it (`.Trashes`, or the home folder) is a link.
    pub parent_is_symlink: bool,
    /// Volume of the Trash folder and of its anchor (`None` where the system does not say).
    pub volume: Option<u64>,
    pub anchor_volume: Option<u64>,
    /// Owner of the Trash folder (`None` where the system does not say).
    pub owner: Option<u32>,
}

/// Whether a folder with these facts can be trusted as the user's Trash of that drive (D4).
pub fn judge_trash_dir(facts: &TrashDirFacts, uid: Option<u32>) -> bool {
    let same_volume = match (facts.volume, facts.anchor_volume) {
        (Some(a), Some(b)) => a == b,
        _ => true,
    };
    let owned = match (facts.owner, uid) {
        (Some(owner), Some(uid)) => owner == uid,
        _ => true,
    };
    !facts.is_symlink && facts.is_dir && !facts.parent_is_symlink && same_volume && owned
}

/// The Trash folder, as far as it can be read ([`check_folder`]).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FolderCheck {
    /// It does not exist: nothing was ever thrown away on that volume.
    Missing,
    NoAccess,
    NotATrash,
    Trusted,
}

/// Whether the Trash folder at `path` exists, can be read and is trusted ([`judge_trash_dir`]).
pub fn check_folder(path: &Path, anchor: &Path, uid: Option<u32>) -> FolderCheck {
    let meta = match std::fs::symlink_metadata(path) {
        Ok(meta) => meta,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            // A `.Trashes` that is a link must not be trusted even before it has a Trash.
            return match path.parent().map(std::fs::symlink_metadata) {
                Some(Ok(parent)) if parent.file_type().is_symlink() => FolderCheck::NotATrash,
                _ => FolderCheck::Missing,
            };
        }
        Err(error) if error.kind() == io::ErrorKind::PermissionDenied => {
            return FolderCheck::NoAccess;
        }
        Err(_) => return FolderCheck::NotATrash,
    };
    let parent_is_symlink = path
        .parent()
        .and_then(|parent| std::fs::symlink_metadata(parent).ok())
        .is_some_and(|parent| parent.file_type().is_symlink());
    let anchor_meta = std::fs::metadata(anchor).ok();
    let facts = TrashDirFacts {
        is_symlink: meta.file_type().is_symlink(),
        is_dir: meta.is_dir(),
        parent_is_symlink,
        volume: volume_of(&meta),
        anchor_volume: anchor_meta.as_ref().and_then(volume_of),
        owner: owner_of(&meta),
    };
    if judge_trash_dir(&facts, uid) {
        FolderCheck::Trusted
    } else {
        FolderCheck::NotATrash
    }
}

#[cfg(unix)]
#[allow(
    clippy::unnecessary_wraps,
    reason = "same signature as on Windows, where the system does not say"
)]
fn volume_of(meta: &std::fs::Metadata) -> Option<u64> {
    use std::os::unix::fs::MetadataExt;
    Some(meta.dev())
}

#[cfg(not(unix))]
fn volume_of(_: &std::fs::Metadata) -> Option<u64> {
    None
}

#[cfg(unix)]
#[allow(
    clippy::unnecessary_wraps,
    reason = "same signature as on Windows, where the system does not say"
)]
fn owner_of(meta: &std::fs::Metadata) -> Option<u32> {
    use std::os::unix::fs::MetadataExt;
    Some(meta.uid())
}

#[cfg(not(unix))]
fn owner_of(_: &std::fs::Metadata) -> Option<u32> {
    None
}

/// Size on disk of what is inside `path`, without crossing volumes. `Err` if it cannot be read.
fn folder_bytes(source: &dyn DirSource, path: &Path) -> Result<u64, ScanError> {
    struct Shared<'a>(&'a dyn DirSource);
    impl DirSource for Shared<'_> {
        fn dir_volume(&self, path: &Path) -> io::Result<u64> {
            self.0.dir_volume(path)
        }
        fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()> {
            self.0.read_dir(path, entries)
        }
    }
    let tree = WalkScanner::new(Shared(source)).scan(
        path,
        &ScanOptions::default(),
        &NoProgress,
        &AtomicBool::new(false),
    )?;
    Ok(tree.total_bytes(tree.root()))
}

/// Entries at the top of the Trash, to count them. Finder's `.DS_Store` is not an item.
fn top_entries(source: &dyn DirSource, path: &Path) -> io::Result<Vec<RawEntry>> {
    let mut entries = Vec::new();
    source.read_dir(path, &mut entries)?;
    Ok(entries)
}

fn is_item(entry: &RawEntry) -> bool {
    entry.name != ".DS_Store"
}

/// How the Trash folder at `path` is (D2).
pub fn measure_folder(
    source: &dyn DirSource,
    path: &Path,
    anchor: &Path,
    uid: Option<u32>,
) -> TrashState {
    match check_folder(path, anchor, uid) {
        FolderCheck::Missing => {
            return TrashState::Available {
                total_bytes: 0,
                items: 0,
            };
        }
        FolderCheck::NoAccess => return TrashState::NoAccess,
        FolderCheck::NotATrash => return TrashState::NoTrash,
        FolderCheck::Trusted => {}
    }
    let entries = match top_entries(source, path) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::PermissionDenied => {
            return TrashState::NoAccess;
        }
        Err(_) => return TrashState::NoTrash,
    };
    match folder_bytes(source, path) {
        Ok(total_bytes) => TrashState::Available {
            total_bytes,
            items: entries.iter().filter(|e| is_item(e)).count() as u64,
        },
        Err(ScanError::Unreadable(_)) => TrashState::NoAccess,
        Err(_) => TrashState::NoTrash,
    }
}

/// Deletes everything inside the Trash folder at `path`, leaving the folder (D3).
///
/// # Errors
///
/// Without touching anything: [`EmptyError::NoAccess`] if it cannot be read,
/// [`EmptyError::NotATrash`] if [`judge_trash_dir`] does not trust it.
pub fn empty_folder(
    source: &dyn DirSource,
    path: &Path,
    anchor: &Path,
    uid: Option<u32>,
) -> Result<EmptyOutcome, EmptyError> {
    match check_folder(path, anchor, uid) {
        FolderCheck::Missing => return Ok(EmptyOutcome::default()),
        FolderCheck::NoAccess => return Err(EmptyError::NoAccess),
        FolderCheck::NotATrash => return Err(EmptyError::NotATrash),
        FolderCheck::Trusted => {}
    }
    // Where the trusted folder really is, to check that the one opened is the same.
    let real = std::fs::canonicalize(path).map_err(|error| match error.kind() {
        io::ErrorKind::PermissionDenied => EmptyError::NoAccess,
        _ => EmptyError::Failed(error.to_string()),
    })?;
    empty_trusted(source, &OsDeleteFs, path, &real)
}

/// Empties the Trash folder at `path`, already trusted and whose real path is `real`: it is
/// opened once, and everything inside is deleted relative to that handle without following
/// links (harden-permanent-delete).
fn empty_trusted(
    source: &dyn DirSource,
    fs: &dyn DeleteFs,
    path: &Path,
    real: &Path,
) -> Result<EmptyOutcome, EmptyError> {
    let access = |error: io::Error| match error.kind() {
        io::ErrorKind::PermissionDenied => EmptyError::NoAccess,
        _ => EmptyError::Failed(error.to_string()),
    };
    let dir = fs.open_parent(path).map_err(access)?;
    // Replaced by a link since it was checked: not the Trash any more.
    let opened = dir.real_path().map_err(access)?;
    let os = Os::current();
    if normalize(os, &opened) != normalize(os, real) {
        return Err(EmptyError::NotATrash);
    }
    let entries = dir.list().map_err(access)?;
    let before = folder_bytes(source, path).unwrap_or(0);
    let mut outcome = EmptyOutcome::default();
    for entry in entries {
        let removal = dir.remove(&entry.name, entry.kind, &path.join(&entry.name));
        merge(&mut outcome, removal);
    }
    drop(dir);
    let after = match folder_bytes(source, path) {
        Ok(bytes) => bytes,
        Err(error) => {
            // Rare: the folder went away or became unreadable meanwhile.
            let error = io::Error::other(error.to_string());
            merge(&mut outcome, Removal::one(path, io_failure(&error)));
            0
        }
    };
    outcome.remaining_bytes = after;
    outcome.freed_bytes = before.saturating_sub(after);
    Ok(outcome)
}

fn merge(outcome: &mut EmptyOutcome, removal: Removal) {
    outcome.error_count = outcome.error_count.saturating_add(removal.error_count);
    let room = MAX_ERRORS.saturating_sub(outcome.errors.len());
    outcome.errors.extend(removal.errors.into_iter().take(room));
}

/// The Trash of each drive: the real one in the app, a fake one in the app's tests.
pub trait DriveTrashes: Send + Sync {
    /// How the Trash of `drive` is.
    fn state(&self, drive: &Drive) -> TrashState;

    /// Empties the Trash of `drive`.
    ///
    /// # Errors
    ///
    /// See [`EmptyError`]; nothing was touched then.
    fn empty(&self, drive: &Drive) -> Result<EmptyOutcome, EmptyError>;

    /// The folder of the Trash as it would appear in a scan of `drive`, to update the tree
    /// after emptying it (macOS: the Trash folder; Windows: `<root>\$Recycle.Bin`).
    fn tree_folder(&self, drive: &Drive) -> Option<PathBuf>;
}

/// The Trash of the system.
#[derive(Debug, Clone)]
pub struct SystemTrashes {
    env: TrashEnv,
}

impl SystemTrashes {
    pub fn new(env: TrashEnv) -> Self {
        Self { env }
    }
}

impl Default for SystemTrashes {
    fn default() -> Self {
        Self::new(TrashEnv::current())
    }
}

impl DriveTrashes for SystemTrashes {
    fn state(&self, drive: &Drive) -> TrashState {
        match trash_location(drive, &self.env) {
            TrashLocation::Folder { path, anchor } => {
                measure_folder(&OsDirSource::new(), &path, &anchor, self.env.uid)
            }
            TrashLocation::RecycleBin { root } => match super::sys::query_recycle_bin(&root) {
                Some((total_bytes, items)) => TrashState::Available { total_bytes, items },
                None => TrashState::NoTrash,
            },
            TrashLocation::None => TrashState::NoTrash,
        }
    }

    fn empty(&self, drive: &Drive) -> Result<EmptyOutcome, EmptyError> {
        match trash_location(drive, &self.env) {
            TrashLocation::Folder { path, anchor } => {
                empty_folder(&OsDirSource::new(), &path, &anchor, self.env.uid)
            }
            TrashLocation::RecycleBin { root } => empty_recycle_bin(&root),
            TrashLocation::None => Err(EmptyError::NoTrash),
        }
    }

    fn tree_folder(&self, drive: &Drive) -> Option<PathBuf> {
        match trash_location(drive, &self.env) {
            TrashLocation::Folder { path, .. } => Some(path),
            TrashLocation::RecycleBin { root } => Some(root.join("$Recycle.Bin")),
            TrashLocation::None => None,
        }
    }
}

/// Empties a Recycle Bin, measuring it before and after: the shell does not say per item what
/// it could not delete, so a leftover is one error without a path of its own (D3).
fn empty_recycle_bin(root: &Path) -> Result<EmptyOutcome, EmptyError> {
    let Some((before, _)) = super::sys::query_recycle_bin(root) else {
        return Err(EmptyError::NoTrash);
    };
    let result = super::sys::empty_recycle_bin(root);
    let after = super::sys::query_recycle_bin(root).map_or(0, |(bytes, _)| bytes);
    let mut outcome = EmptyOutcome {
        freed_bytes: before.saturating_sub(after),
        remaining_bytes: after,
        ..EmptyOutcome::default()
    };
    match result {
        Ok(()) if after == 0 => {}
        // Nothing went away: the request failed as a whole.
        Err(detail) if outcome.freed_bytes == 0 => return Err(EmptyError::Failed(detail)),
        Ok(()) => merge(
            &mut outcome,
            Removal::one(
                root,
                io_failure(&io::Error::other("still in the Recycle Bin")),
            ),
        ),
        Err(detail) => merge(
            &mut outcome,
            Removal::one(root, io_failure(&io::Error::other(detail))),
        ),
    }
    Ok(outcome)
}

#[cfg(test)]
mod tests {
    //! Everything that touches the disk does it inside `tempfile` folders.

    use std::fs;

    use super::*;
    use crate::drives::DriveMedia;

    fn drive(mount: &str, kind: DriveKind, is_boot: bool) -> Drive {
        Drive {
            id: mount.to_owned(),
            label: None,
            mount_point: mount.to_owned(),
            kind,
            media: DriveMedia::Unknown,
            file_system: "apfs".to_owned(),
            is_boot,
            space: None,
            volume_key: format!("mount:{mount}"),
        }
    }

    fn mac() -> TrashEnv {
        TrashEnv {
            os: Os::MacOs,
            home: Some(PathBuf::from("/Users/ana")),
            uid: Some(501),
        }
    }

    #[test]
    fn where_the_trash_of_each_drive_is() {
        let boot = drive("/", DriveKind::Internal, true);
        assert_eq!(
            trash_location(&boot, &mac()),
            TrashLocation::Folder {
                path: PathBuf::from("/Users/ana/.Trash"),
                anchor: PathBuf::from("/Users/ana"),
            }
        );
        let t7 = drive("/Volumes/T7", DriveKind::External, false);
        assert_eq!(
            trash_location(&t7, &mac()),
            TrashLocation::Folder {
                path: PathBuf::from("/Volumes/T7/.Trashes/501"),
                anchor: PathBuf::from("/Volumes/T7"),
            }
        );
        let nas = drive("/Volumes/NAS", DriveKind::Network, false);
        assert_eq!(trash_location(&nas, &mac()), TrashLocation::None);
        let no_uid = TrashEnv { uid: None, ..mac() };
        assert_eq!(trash_location(&t7, &no_uid), TrashLocation::None);

        let win = TrashEnv {
            os: Os::Windows,
            home: Some(PathBuf::from(r"C:\Users\ana")),
            uid: None,
        };
        let c = drive(r"C:\", DriveKind::Internal, true);
        assert_eq!(
            trash_location(&c, &win),
            TrashLocation::RecycleBin {
                root: PathBuf::from(r"C:\")
            }
        );
        let usb = drive(r"E:\", DriveKind::Removable, false);
        assert_eq!(trash_location(&usb, &win), TrashLocation::None);
        let share = drive(r"Z:\", DriveKind::Network, false);
        assert_eq!(trash_location(&share, &win), TrashLocation::None);
    }

    #[test]
    fn only_a_real_folder_of_the_user_on_that_volume_is_trusted() {
        let good = TrashDirFacts {
            is_symlink: false,
            is_dir: true,
            parent_is_symlink: false,
            volume: Some(7),
            anchor_volume: Some(7),
            owner: Some(501),
        };
        assert!(judge_trash_dir(&good, Some(501)));
        assert!(!judge_trash_dir(
            &TrashDirFacts {
                is_symlink: true,
                ..good
            },
            Some(501)
        ));
        assert!(!judge_trash_dir(
            &TrashDirFacts {
                is_dir: false,
                ..good
            },
            Some(501)
        ));
        assert!(!judge_trash_dir(
            &TrashDirFacts {
                parent_is_symlink: true,
                ..good
            },
            Some(501)
        ));
        assert!(!judge_trash_dir(
            &TrashDirFacts {
                volume: Some(8),
                ..good
            },
            Some(501)
        ));
        assert!(!judge_trash_dir(&good, Some(502)));
        // Where the system does not say (Windows), only the shape counts.
        let unknown = TrashDirFacts {
            volume: None,
            anchor_volume: None,
            owner: None,
            ..good
        };
        assert!(judge_trash_dir(&unknown, None));
    }

    /// A drive in a temporary folder with the user's Trash at `.Trashes/<uid>`.
    struct Volume {
        dir: tempfile::TempDir,
        uid: Option<u32>,
    }

    impl Volume {
        fn new() -> Self {
            let dir = tempfile::tempdir().unwrap();
            let uid = owner_of(&fs::metadata(dir.path()).unwrap());
            Self { dir, uid }
        }

        fn anchor(&self) -> &Path {
            self.dir.path()
        }

        fn trash(&self) -> PathBuf {
            self.dir.path().join(".Trashes").join("501")
        }

        fn with_trash(self) -> Self {
            fs::create_dir_all(self.trash()).unwrap();
            self
        }

        fn measure(&self) -> TrashState {
            measure_folder(&OsDirSource::new(), &self.trash(), self.anchor(), self.uid)
        }

        fn empty(&self) -> Result<EmptyOutcome, EmptyError> {
            empty_folder(&OsDirSource::new(), &self.trash(), self.anchor(), self.uid)
        }
    }

    fn write(path: &Path, bytes: usize) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, vec![7u8; bytes]).unwrap();
    }

    fn total(state: TrashState) -> u64 {
        match state {
            TrashState::Available { total_bytes, .. } => total_bytes,
            other => panic!("not available: {other:?}"),
        }
    }

    #[test]
    fn a_volume_where_nothing_was_thrown_away_has_an_empty_trash() {
        let volume = Volume::new();
        assert_eq!(
            volume.measure(),
            TrashState::Available {
                total_bytes: 0,
                items: 0
            }
        );
        assert_eq!(volume.empty(), Ok(EmptyOutcome::default()));
    }

    #[test]
    fn the_trash_is_measured_on_disk_with_its_top_level_items() {
        let volume = Volume::new().with_trash();
        write(&volume.trash().join("Old project/a.bin"), 64 * 1024);
        write(&volume.trash().join("Old project/deep/b.bin"), 64 * 1024);
        write(&volume.trash().join("movie.mov"), 128 * 1024);
        write(&volume.trash().join(".DS_Store"), 10);
        let state = volume.measure();
        let TrashState::Available { total_bytes, items } = state else {
            panic!("{state:?}");
        };
        assert_eq!(items, 2, "two items: .DS_Store is not one");
        assert!(total_bytes >= 256 * 1024, "{total_bytes}");
    }

    #[cfg(unix)]
    #[test]
    fn a_hard_link_is_counted_once() {
        let one = Volume::new().with_trash();
        write(&one.trash().join("a.bin"), 256 * 1024);
        let single = total(one.measure());
        fs::hard_link(one.trash().join("a.bin"), one.trash().join("b.bin")).unwrap();
        assert_eq!(total(one.measure()), single);
    }

    #[cfg(unix)]
    #[test]
    fn a_trash_that_cannot_be_read_says_so() {
        use std::os::unix::fs::PermissionsExt;
        let volume = Volume::new().with_trash();
        write(&volume.trash().join("a.bin"), 4096);
        fs::set_permissions(volume.trash(), fs::Permissions::from_mode(0o000)).unwrap();
        let state = volume.measure();
        let emptied = volume.empty();
        fs::set_permissions(volume.trash(), fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(state, TrashState::NoAccess);
        assert_eq!(emptied, Err(EmptyError::NoAccess));
        assert!(volume.trash().join("a.bin").exists(), "nothing was touched");
    }

    #[test]
    fn emptying_deletes_what_is_inside_and_keeps_the_trash() {
        let volume = Volume::new().with_trash();
        write(&volume.trash().join("Old project/deep/a.bin"), 64 * 1024);
        write(&volume.trash().join("movie.mov"), 128 * 1024);
        let before = total(volume.measure());
        let outside = volume.anchor().join("keep.txt");
        write(&outside, 100);

        let outcome = volume.empty().unwrap();

        assert_eq!(outcome.freed_bytes, before);
        assert_eq!((outcome.remaining_bytes, outcome.error_count), (0, 0));
        assert!(volume.trash().is_dir(), "the Trash itself stays");
        assert_eq!(fs::read_dir(volume.trash()).unwrap().count(), 0);
        assert!(outside.exists(), "nothing outside the Trash is touched");
        assert_eq!(
            volume.measure(),
            TrashState::Available {
                total_bytes: 0,
                items: 0
            }
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_link_inside_the_trash_is_deleted_as_a_link() {
        let volume = Volume::new().with_trash();
        let precious = volume.anchor().join("Precious");
        write(&precious.join("photo.jpg"), 4096);
        std::os::unix::fs::symlink(&precious, volume.trash().join("link to Precious")).unwrap();

        let outcome = volume.empty().unwrap();

        assert_eq!(outcome.error_count, 0);
        assert!(!volume.trash().join("link to Precious").exists());
        assert!(precious.join("photo.jpg").exists(), "the target is intact");
    }

    #[cfg(unix)]
    #[test]
    fn a_trash_that_is_a_link_to_a_protected_folder_is_refused() {
        // The Trash points to a folder standing in for `/System`: nothing there is touched.
        let volume = Volume::new();
        let system = volume.anchor().join("System");
        write(&system.join("Library/kernel"), 4096);
        fs::create_dir_all(volume.trash().parent().unwrap()).unwrap();
        std::os::unix::fs::symlink(&system, volume.trash()).unwrap();

        assert_eq!(volume.empty(), Err(EmptyError::NotATrash));
        assert_eq!(volume.measure(), TrashState::NoTrash);
        assert!(system.join("Library/kernel").exists());
    }

    #[cfg(unix)]
    #[test]
    fn a_trashes_folder_that_is_a_link_is_refused() {
        let volume = Volume::new();
        let elsewhere = volume.anchor().join("Elsewhere");
        write(&elsewhere.join("501/doc.txt"), 4096);
        std::os::unix::fs::symlink(&elsewhere, volume.anchor().join(".Trashes")).unwrap();

        assert_eq!(volume.empty(), Err(EmptyError::NotATrash));
        assert!(elsewhere.join("501/doc.txt").exists());
    }

    #[cfg(unix)]
    #[test]
    fn a_trash_of_another_user_is_refused() {
        let volume = Volume::new().with_trash();
        write(&volume.trash().join("doc.txt"), 4096);
        let other = volume.uid.map(|uid| uid + 1);
        let emptied = empty_folder(&OsDirSource::new(), &volume.trash(), volume.anchor(), other);
        assert_eq!(emptied, Err(EmptyError::NotATrash));
        assert!(volume.trash().join("doc.txt").exists());
    }

    #[test]
    fn a_trash_that_is_a_file_is_refused() {
        let volume = Volume::new();
        write(&volume.trash(), 10);
        assert_eq!(volume.empty(), Err(EmptyError::NotATrash));
        assert!(volume.trash().is_file());
    }

    #[cfg(unix)]
    #[test]
    fn what_cannot_be_deleted_is_reported_and_the_rest_goes() {
        use std::os::unix::fs::PermissionsExt;
        let volume = Volume::new().with_trash();
        let locked = volume.trash().join("Locked");
        write(&locked.join("stuck.bin"), 64 * 1024);
        write(&volume.trash().join("movie.mov"), 128 * 1024);
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o555)).unwrap();

        let outcome = volume.empty();
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o755)).unwrap();
        let outcome = outcome.unwrap();

        assert!(!volume.trash().join("movie.mov").exists());
        assert!(locked.join("stuck.bin").exists());
        assert_eq!(outcome.error_count, 1);
        assert_eq!(
            outcome.errors[0].reason,
            super::super::DeleteFailure::PermissionDenied
        );
        assert!(outcome.errors[0].path.ends_with("stuck.bin"));
        assert!(outcome.remaining_bytes >= 64 * 1024);
        assert!(outcome.freed_bytes >= 128 * 1024);
    }
    #[test]
    fn a_folder_of_the_trash_that_becomes_a_link_while_emptying_keeps_its_target() {
        use super::super::fake_fs::FakeFs;
        let fs = FakeFs::new();
        fs.file("/v/.Trashes/501/Old/pkg/a.bin", 100)
            .file("/v/.Trashes/501/movie.mov", 200)
            .file("/v/Precious/photo.jpg", 50)
            .file("/v/Precious/sub/b.jpg", 50)
            // Right after `Old` is listed, `pkg` becomes a link to the user's photos.
            .swap_after_listing("/v/.Trashes/501/Old", "pkg", "/v/Precious");
        let trash = Path::new("/v/.Trashes/501");
        let outcome = empty_trusted(&fs, &fs, trash, trash).unwrap();
        assert_eq!(fs.files_under("/v/Precious"), 2, "the target is intact");
        assert_eq!((outcome.error_count, outcome.remaining_bytes), (0, 0));
        assert_eq!(outcome.freed_bytes, 300);
        assert!(fs.exists("/v/.Trashes/501"), "the Trash itself stays");
        assert_eq!(fs.files_under("/v/.Trashes/501"), 0);
    }

    #[test]
    fn a_trash_replaced_by_a_link_after_the_check_is_refused() {
        use super::super::fake_fs::FakeFs;
        let fs = FakeFs::new();
        fs.file("/v/.Trashes/501/movie.mov", 200)
            .file("/v/Precious/photo.jpg", 50);
        fs.swap_now("/v/.Trashes/501", "/v/Precious");
        let trash = Path::new("/v/.Trashes/501");
        assert_eq!(
            empty_trusted(&fs, &fs, trash, trash),
            Err(EmptyError::NotATrash)
        );
        assert_eq!(fs.files_under("/v/Precious"), 1);
    }

    /// The real Trash of a drive made for the test, never one of the user's: the drive in
    /// `BARRENDERO_EMPTY_TRASH_DRIVE` (a disk image mounted with `hdiutil` on macOS, a VHD on
    /// Windows), refusing the boot drive. Without it, it does nothing.
    #[test]
    #[ignore = "empties the real Trash of the drive in BARRENDERO_EMPTY_TRASH_DRIVE"]
    fn trash_of_the_test_drive_is_measured_and_emptied() {
        let Ok(mount) = std::env::var("BARRENDERO_EMPTY_TRASH_DRIVE") else {
            eprintln!("BARRENDERO_EMPTY_TRASH_DRIVE is not set: nothing to do");
            return;
        };
        let same = |a: &str, b: &str| {
            let trim = |s: &str| s.trim_end_matches(['/', '\\']).to_lowercase();
            trim(a) == trim(b)
        };
        let drive = crate::drives::list_drives()
            .unwrap()
            .into_iter()
            .find(|d| same(&d.mount_point, &mount))
            .expect("BARRENDERO_EMPTY_TRASH_DRIVE must be a listed drive");
        assert!(!drive.is_boot, "never the boot drive");

        let work = tempfile::tempdir_in(&drive.mount_point).unwrap();
        write(&work.path().join("Old project/deep/a.bin"), 256 * 1024);
        write(&work.path().join("movie.mov"), 512 * 1024);
        let bin = super::super::SystemTrash;
        for name in ["Old project", "movie.mov"] {
            super::super::TrashBin::trash(&bin, &work.path().join(name)).unwrap();
        }

        let trashes = SystemTrashes::default();
        let before = trashes.state(&drive);
        eprintln!("before: {before:?}");
        assert!(total(before) >= 768 * 1024, "{before:?}");

        let outcome = trashes.empty(&drive).unwrap();
        eprintln!("emptied: {outcome:?}");
        assert_eq!((outcome.remaining_bytes, outcome.error_count), (0, 0));
        assert!(outcome.freed_bytes >= 768 * 1024);
        assert_eq!(total(trashes.state(&drive)), 0);
    }
}
