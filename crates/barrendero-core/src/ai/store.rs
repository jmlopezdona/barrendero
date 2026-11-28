//! Saved reports (design D7, RF-AI-4): the last report of each folder, by volume, in
//! `<app_data_dir>/ai/<hash of the volume key>/<hash of the folder>.json`. The same volume key
//! as the saved scans (`cache::ScanStore`), so another drive mounted at the same place does not
//! see them. Readable JSON, written atomically; a damaged file or one of another version is
//! ignored and replaced by the next report.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::digest::Digest;
use super::report::FolderReport;
use crate::cache::fnv1a;
use crate::language::Language;
use crate::tree::{NodeId, Tree};

/// Version of the shape of a saved report.
pub const REPORT_VERSION: u32 = 1;

const TMP_MARK: &str = ".tmp-";

/// One saved report of a folder.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedReport {
    pub version: u32,
    /// `folder` (4.4b adds `drive`).
    pub kind: String,
    /// The folder, as the names from the root of the scan joined with `/` (empty for the root),
    /// so that it is found again in a later scan of the same drive.
    pub root_rel_path: String,
    /// When Claude answered, in ms since the Unix epoch.
    pub created_at: u64,
    /// The model that answered, as Claude Code names it.
    pub model: String,
    pub language: Language,
    pub prompt_version: u32,
    /// When the scan the digest came from ended, in ms since the Unix epoch.
    pub scanned_at: u64,
    /// The size of the folder when it was asked about.
    pub bytes_at_ask: u64,
    /// Exactly what was sent («Ver lo que se envió»).
    pub digest: Digest,
    /// Claude's answer before checking it against the tree: it is checked again every time it
    /// is opened, so that what was deleted since does not show up.
    pub report: FolderReport,
}

/// The fields read to list the reports without reading each one whole.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Header {
    version: u32,
    kind: String,
    root_rel_path: String,
    created_at: u64,
}

/// A saved report of a folder of the open tree.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct AiReportRef {
    pub node: NodeId,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub created_at: u64,
}

/// The folder of a node relative to the root of its tree (see [`SavedReport::root_rel_path`]).
pub fn root_rel_path(tree: &Tree, id: NodeId) -> String {
    let mut names = Vec::new();
    let mut current = id;
    while let Some(parent) = tree.parent(current) {
        names.push(tree.name(current));
        current = parent;
    }
    names.reverse();
    names.join("/")
}

/// The node of a relative path in `tree`, if it is there.
pub fn find_rel(tree: &Tree, rel: &str) -> Option<NodeId> {
    let mut id = tree.root();
    for name in rel.split('/').filter(|n| !n.is_empty()) {
        id = tree.children(id).find(|&c| tree.name(c) == name)?;
    }
    Some(id)
}

/// The saved reports of every drive.
#[derive(Debug, Clone)]
pub struct ReportStore {
    dir: PathBuf,
}

impl ReportStore {
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self { dir: dir.into() }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn volume_dir(&self, volume_key: &str) -> PathBuf {
        self.dir.join(format!("{:016x}", fnv1a(volume_key)))
    }

    /// The file of the report of the folder `rel` of the drive `volume_key`.
    pub fn file_for(&self, volume_key: &str, rel: &str) -> PathBuf {
        self.volume_dir(volume_key)
            .join(format!("{:016x}.json", fnv1a(rel)))
    }

    /// Saves `report`, replacing the one of the same folder only once the new one is whole.
    ///
    /// # Errors
    ///
    /// If the folder cannot be created or the file cannot be written.
    pub fn save(&self, volume_key: &str, report: &SavedReport) -> io::Result<()> {
        let bytes = serde_json::to_vec_pretty(report).map_err(io::Error::other)?;
        let target = self.file_for(volume_key, &report.root_rel_path);
        let dir = self.volume_dir(volume_key);
        fs::create_dir_all(&dir)?;
        let name = target
            .file_name()
            .map_or_else(String::new, |n| n.to_string_lossy().into_owned());
        let tmp = dir.join(format!("{name}{TMP_MARK}{}", std::process::id()));
        let written = (|| {
            let mut file = File::create(&tmp)?;
            file.write_all(&bytes)?;
            file.write_all(b"\n")?;
            file.sync_all()?;
            drop(file);
            fs::rename(&tmp, &target)
        })();
        if written.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        written
    }

    /// The report of the folder `rel`, or `None` if there is none or it cannot be read.
    pub fn load(&self, volume_key: &str, rel: &str) -> Option<SavedReport> {
        let bytes = fs::read(self.file_for(volume_key, rel)).ok()?;
        let report: SavedReport = serde_json::from_slice(&bytes).ok()?;
        (report.version == REPORT_VERSION && report.kind == "folder" && report.root_rel_path == rel)
            .then_some(report)
    }

    /// The folders of `tree` that have a report, without reading the reports whole.
    pub fn list(&self, volume_key: &str, tree: &Tree) -> Vec<AiReportRef> {
        let Ok(entries) = fs::read_dir(self.volume_dir(volume_key)) else {
            return Vec::new();
        };
        let mut out: Vec<AiReportRef> = entries
            .filter_map(Result::ok)
            .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
            .filter_map(|e| {
                let header: Header = serde_json::from_slice(&fs::read(e.path()).ok()?).ok()?;
                let ok = header.version == REPORT_VERSION
                    && header.kind == "folder"
                    && e.path() == self.file_for(volume_key, &header.root_rel_path);
                let node = ok
                    .then(|| find_rel(tree, &header.root_rel_path))
                    .flatten()?;
                Some(AiReportRef {
                    node,
                    created_at: header.created_at,
                })
            })
            .collect();
        out.sort_by_key(|r| r.node.index());
        out
    }
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;

    use super::*;
    use crate::ai::digest::{Entry, Focus, Rest};
    use crate::ai::report::{Action, RawRecommendation, Safety};
    use crate::kind::Kind;
    use crate::tree::TreeBuilder;

    fn tree() -> (Tree, NodeId, NodeId) {
        let mut b = TreeBuilder::new(Path::new("/"));
        let users = b.add_dir(b.root(), OsStr::new("Users"));
        let ana = b.add_dir(users, OsStr::new("ana"));
        let library = b.add_dir(ana, OsStr::new("Library"));
        let caches = b.add_dir(library, OsStr::new("Caches"));
        b.add_loose(caches, 1_000, 1);
        (b.finish(true), library, caches)
    }

    fn saved(rel: &str, created_at: u64) -> SavedReport {
        let entry = Entry {
            name: "Library".to_owned(),
            bytes: 1_000,
            files: 1,
            dirs: 1,
            kind: Kind::Cache,
            file: false,
            protected: true,
            unreadable: false,
            other_files_bytes: None,
            children: Vec::new(),
            rest: None,
        };
        SavedReport {
            version: REPORT_VERSION,
            kind: "folder".to_owned(),
            root_rel_path: rel.to_owned(),
            created_at,
            model: "claude-opus-5-5".to_owned(),
            language: Language::Es,
            prompt_version: 1,
            scanned_at: 1,
            bytes_at_ask: 1_000,
            digest: Digest {
                os: "macos".to_owned(),
                focus: Focus {
                    path: "~/Library".to_owned(),
                    bytes: 1_000,
                    files: 1,
                    dirs: 1,
                    kind: Kind::Cache,
                    protected: true,
                },
                tree: entry,
                largest_files: Vec::new(),
                extensions: Vec::new(),
                extensions_from: "largeFiles".to_owned(),
                truncated: Rest::default(),
            },
            report: FolderReport {
                summary: "Datos de las apps.".to_owned(),
                recommendations: vec![RawRecommendation {
                    path: "~/Library/Caches".to_owned(),
                    action: Action::DeleteContents,
                    safety: Safety::Safe,
                    reason: "Se regenera.".to_owned(),
                    estimated_bytes: 1_000,
                }],
            },
        }
    }

    #[test]
    fn relative_paths_go_and_come_back() {
        let (tree, library, _) = tree();
        assert_eq!(root_rel_path(&tree, library), "Users/ana/Library");
        assert_eq!(root_rel_path(&tree, tree.root()), "");
        assert_eq!(find_rel(&tree, "Users/ana/Library"), Some(library));
        assert_eq!(find_rel(&tree, ""), Some(tree.root()));
        assert_eq!(find_rel(&tree, "Users/luis"), None);
    }

    #[test]
    fn save_and_load() {
        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path().join("ai"));
        let report = saved("Users/ana/Library", 10);
        store.save("vol-A", &report).unwrap();
        assert_eq!(store.load("vol-A", "Users/ana/Library"), Some(report));
        assert_eq!(store.load("vol-A", "Users/ana"), None);
    }

    #[test]
    fn a_new_report_replaces_the_previous_one_and_leaves_no_temporary_file() {
        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path());
        store
            .save("vol-A", &saved("Users/ana/Library", 10))
            .unwrap();
        store
            .save("vol-A", &saved("Users/ana/Library", 20))
            .unwrap();
        assert_eq!(
            store.load("vol-A", "Users/ana/Library").unwrap().created_at,
            20
        );
        let files: Vec<_> = fs::read_dir(store.volume_dir("vol-A")).unwrap().collect();
        assert_eq!(files.len(), 1);
    }

    #[test]
    fn another_volume_does_not_see_the_reports() {
        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path());
        let (tree, _, _) = tree();
        store
            .save("vol-A", &saved("Users/ana/Library", 10))
            .unwrap();
        assert_eq!(store.load("vol-B", "Users/ana/Library"), None);
        assert_eq!(store.list("vol-B", &tree), []);
    }

    #[test]
    fn damaged_files_and_other_versions_are_ignored() {
        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path());
        let (tree, _, caches) = tree();
        store
            .save("vol-A", &saved("Users/ana/Library", 10))
            .unwrap();
        fs::write(store.file_for("vol-A", "Users/ana/Library"), b"{ broken").unwrap();
        assert_eq!(store.load("vol-A", "Users/ana/Library"), None);
        let mut other = saved("Users/ana/Library/Caches", 10);
        other.version = REPORT_VERSION + 1;
        store.save("vol-A", &other).unwrap();
        assert_eq!(store.load("vol-A", "Users/ana/Library/Caches"), None);
        assert_eq!(store.list("vol-A", &tree), []);
        // The next report repairs it.
        store
            .save("vol-A", &saved("Users/ana/Library/Caches", 30))
            .unwrap();
        assert_eq!(
            store.list("vol-A", &tree),
            [AiReportRef {
                node: caches,
                created_at: 30
            }]
        );
    }

    #[test]
    fn the_list_only_has_folders_of_the_tree() {
        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path());
        let (tree, library, _) = tree();
        store
            .save("vol-A", &saved("Users/ana/Library", 10))
            .unwrap();
        store
            .save("vol-A", &saved("Users/luis/Library", 11))
            .unwrap();
        assert_eq!(
            store.list("vol-A", &tree),
            [AiReportRef {
                node: library,
                created_at: 10
            }]
        );
    }

    #[test]
    fn a_missing_store_lists_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path().join("nothing-here"));
        let (tree, _, _) = tree();
        assert_eq!(store.list("vol-A", &tree), []);
        assert_eq!(store.load("vol-A", ""), None);
    }

    #[cfg(unix)]
    #[test]
    fn a_folder_that_cannot_be_written_fails_and_keeps_the_previous_report() {
        use std::os::unix::fs::PermissionsExt;

        let dir = tempfile::tempdir().unwrap();
        let store = ReportStore::new(dir.path());
        store
            .save("vol-A", &saved("Users/ana/Library", 10))
            .unwrap();
        let vol = store.volume_dir("vol-A");
        fs::set_permissions(&vol, fs::Permissions::from_mode(0o555)).unwrap();
        let result = store.save("vol-A", &saved("Users/ana/Library", 20));
        fs::set_permissions(&vol, fs::Permissions::from_mode(0o755)).unwrap();
        assert!(result.is_err());
        assert_eq!(
            store.load("vol-A", "Users/ana/Library").unwrap().created_at,
            10
        );
    }
}
