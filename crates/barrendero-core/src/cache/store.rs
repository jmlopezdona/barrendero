//! The folder of saved scans (add-scan-cache, design D2): one file per volume, written
//! atomically, in the app's data folder (the app gives it; tests use `tempfile`).

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use super::format::{self, CacheError, Encoded, PREFIX, SavedMeta};
use crate::tree::Tree;

const EXTENSION: &str = "bzscan";
const TMP_MARK: &str = ".tmp-";

/// The saved scans in one folder.
#[derive(Debug, Clone)]
pub struct ScanStore {
    dir: PathBuf,
}

/// FNV-1a, 64 bits: a stable file name for a volume key (the header keeps the whole key).
pub(crate) fn fnv1a(key: &str) -> u64 {
    key.bytes().fold(0xcbf2_9ce4_8422_2325, |hash, byte| {
        (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3)
    })
}

impl ScanStore {
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self { dir: dir.into() }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// The file of the saved scan of `volume_key`.
    pub fn file_for(&self, volume_key: &str) -> PathBuf {
        self.dir
            .join(format!("{:016x}.{EXTENSION}", fnv1a(volume_key)))
    }

    /// Saves `encoded` as the scan of its volume, replacing the previous one only once the new
    /// file is whole on disk: if anything fails, the previous one is still there.
    ///
    /// # Errors
    ///
    /// If the folder cannot be created or the file cannot be written.
    pub fn save(&self, encoded: &Encoded) -> io::Result<()> {
        let bytes = encoded.to_file_bytes()?;
        fs::create_dir_all(&self.dir)?;
        let target = self.file_for(&encoded.meta.volume_key);
        let tmp = target.with_extension(format!("{EXTENSION}{TMP_MARK}{}", std::process::id()));
        let written = (|| {
            let mut file = File::create(&tmp)?;
            file.write_all(&bytes)?;
            file.sync_all()?;
            drop(file);
            fs::rename(&tmp, &target)
        })();
        if written.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        written
    }

    /// The header of the saved scan of `volume_key`.
    ///
    /// # Errors
    ///
    /// [`CacheError::NotFound`] if there is none (or the file belongs to another key),
    /// [`CacheError::OtherVersion`], [`CacheError::Damaged`] or [`CacheError::Io`].
    pub fn meta(&self, volume_key: &str) -> Result<SavedMeta, CacheError> {
        let meta = read_header(&self.file_for(volume_key))?;
        if meta.volume_key == volume_key {
            Ok(meta)
        } else {
            Err(CacheError::NotFound)
        }
    }

    /// The saved scan of `volume_key`, rebuilt under `root_path` (where the drive is now).
    ///
    /// # Errors
    ///
    /// As [`ScanStore::meta`], and [`CacheError::Damaged`] if the tree does not check out.
    pub fn open(
        &self,
        volume_key: &str,
        root_path: &Path,
    ) -> Result<(SavedMeta, Tree), CacheError> {
        let bytes = fs::read(self.file_for(volume_key))?;
        let (meta, tree) = format::decode(&bytes, root_path)?;
        if meta.volume_key == volume_key {
            Ok((meta, tree))
        } else {
            Err(CacheError::NotFound)
        }
    }

    /// Deletes the saved scan of `volume_key` (a damaged one: it is the app's own file).
    pub fn remove(&self, volume_key: &str) {
        let _ = fs::remove_file(self.file_for(volume_key));
    }

    /// The headers of every usable saved scan, reading only the headers. Removes what a save
    /// cut short by another process left behind (`*.tmp-<pid>`).
    pub fn list(&self) -> Vec<SavedMeta> {
        let Ok(entries) = fs::read_dir(&self.dir) else {
            return Vec::new();
        };
        let own_tmp = format!("{TMP_MARK}{}", std::process::id());
        let mut saved = Vec::new();
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.contains(TMP_MARK) {
                if !name.ends_with(&own_tmp) {
                    let _ = fs::remove_file(&path);
                }
                continue;
            }
            if path.extension().is_some_and(|ext| ext == EXTENSION)
                && let Ok(meta) = read_header(&path)
                && self.file_for(&meta.volume_key) == path
            {
                saved.push(meta);
            }
        }
        saved.sort_by(|a, b| a.volume_key.cmp(&b.volume_key));
        saved
    }
}

fn read_header(path: &Path) -> Result<SavedMeta, CacheError> {
    let mut file = File::open(path)?;
    let mut prefix = [0u8; PREFIX];
    file.read_exact(&mut prefix)?;
    let (len, version) = format::header_len(&prefix)?;
    let mut header = vec![0u8; len];
    file.read_exact(&mut header)?;
    format::parse_meta(&header, version)
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;

    use super::*;
    use crate::cache::encode;
    use crate::tree::TreeBuilder;

    fn tree(root: &str, bytes: u64) -> Tree {
        let mut b = TreeBuilder::new(Path::new(root));
        let root = b.root();
        let a = b.add_dir(root, OsStr::new("a"));
        b.add_loose(a, bytes, 1);
        b.finish(true)
    }

    #[test]
    fn save_replaces_and_open_reads_it_back() {
        let dir = tempfile::tempdir().unwrap();
        let store = ScanStore::new(dir.path().join("scans"));
        assert!(matches!(store.meta("uuid:A"), Err(CacheError::NotFound)));
        store
            .save(&encode(&tree("/v", 10), "uuid:A", 1, None))
            .unwrap();
        store
            .save(&encode(&tree("/v", 20), "uuid:A", 2, None))
            .unwrap();
        let meta = store.meta("uuid:A").unwrap();
        assert_eq!((meta.scanned_at, meta.bytes), (2, 20));
        let (_, back) = store.open("uuid:A", Path::new("/v")).unwrap();
        assert_eq!(back.total_bytes(back.root()), 20);
        assert_eq!(store.list().len(), 1);
        // Only the final file is left.
        assert_eq!(fs::read_dir(store.dir()).unwrap().count(), 1);
    }

    #[test]
    fn a_save_cut_short_leaves_the_previous_one() {
        let dir = tempfile::tempdir().unwrap();
        let store = ScanStore::new(dir.path());
        store
            .save(&encode(&tree("/v", 10), "uuid:A", 1, None))
            .unwrap();
        // What a process killed while writing leaves: a half temporary file.
        let tmp = store.file_for("uuid:A").with_extension("bzscan.tmp-999999");
        fs::write(&tmp, b"BZSCAN").unwrap();
        assert_eq!(store.meta("uuid:A").unwrap().bytes, 10);
        let listed = store.list();
        assert_eq!(listed.len(), 1);
        assert!(!tmp.exists(), "orphan temporary files are removed");
    }

    #[test]
    fn a_failed_save_keeps_the_previous_one() {
        let dir = tempfile::tempdir().unwrap();
        let store = ScanStore::new(dir.path());
        store
            .save(&encode(&tree("/v", 10), "uuid:A", 1, None))
            .unwrap();
        // The temporary file cannot be created: a folder is in its place.
        let tmp = store
            .file_for("uuid:A")
            .with_extension(format!("bzscan.tmp-{}", std::process::id()));
        fs::create_dir(&tmp).unwrap();
        assert!(
            store
                .save(&encode(&tree("/v", 20), "uuid:A", 2, None))
                .is_err()
        );
        assert_eq!(store.meta("uuid:A").unwrap().bytes, 10);
    }

    #[test]
    fn several_volumes_and_damaged_files() {
        let dir = tempfile::tempdir().unwrap();
        let store = ScanStore::new(dir.path());
        store
            .save(&encode(&tree("/", 1), "uuid:A", 1, None))
            .unwrap();
        store
            .save(&encode(&tree("/Volumes/B", 2), "uuid:B", 1, None))
            .unwrap();
        store
            .save(&encode(
                &tree("/Volumes/Backups", 3),
                "mount:/Volumes/Backups",
                1,
                None,
            ))
            .unwrap();
        // Truncate B's body: its header still lists, opening it says damaged.
        let b = store.file_for("uuid:B");
        let bytes = fs::read(&b).unwrap();
        fs::write(&b, &bytes[..bytes.len() - 3]).unwrap();
        let keys: Vec<String> = store.list().into_iter().map(|m| m.volume_key).collect();
        assert_eq!(keys, ["mount:/Volumes/Backups", "uuid:A", "uuid:B"]);
        assert!(matches!(
            store.open("uuid:B", Path::new("/Volumes/B")),
            Err(CacheError::Damaged(_))
        ));
        store.remove("uuid:B");
        assert!(matches!(store.meta("uuid:B"), Err(CacheError::NotFound)));
        // A file whose header is unreadable is not listed.
        fs::write(store.file_for("uuid:C"), b"nonsense").unwrap();
        assert_eq!(store.list().len(), 2);
    }

    #[test]
    fn a_file_of_another_key_is_not_its_scan() {
        let dir = tempfile::tempdir().unwrap();
        let store = ScanStore::new(dir.path());
        store
            .save(&encode(&tree("/v", 1), "uuid:A", 1, None))
            .unwrap();
        // As if two keys had the same hash: B's file holds A's scan.
        fs::copy(store.file_for("uuid:A"), store.file_for("uuid:B")).unwrap();
        assert!(matches!(store.meta("uuid:B"), Err(CacheError::NotFound)));
        assert!(matches!(
            store.open("uuid:B", Path::new("/v")),
            Err(CacheError::NotFound)
        ));
        // And the copy is not listed twice.
        assert_eq!(store.list().len(), 1);
    }
}
