//! `get_suggestions` (add-suggestion-rules, D4 and D5): the cleanup suggestions of the open
//! scan. The rules read the tree with the scan's lock; the disk is checked without it, on a
//! thread of its own with a time limit, so that views keep answering meanwhile.

use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

use barrendero_core::suggest::{self, Check, DiskProbe, Group, Plan, Rule, Safety, SuggestCtx};
use barrendero_core::tree::NodeId;
use serde::{Deserialize, Serialize};

use crate::scan::{ScanState, TreeError, lock};

/// Why the suggestions cannot be computed. A code, not a text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum SuggestError {
    /// The scan was closed, replaced by another one, or has not finished.
    ScanNotOpen,
    /// Something unexpected (the rules file cannot be read), with the technical detail.
    Failed { detail: String },
}

impl From<TreeError> for SuggestError {
    fn from(_: TreeError) -> Self {
        // `open` only fails with `scanNotOpen`.
        Self::ScanNotOpen
    }
}

/// Time for every check on disk together (D4).
pub const CHECK_LIMIT: Duration = Duration::from_secs(2);

/// The suggestions of a scan, largest first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SuggestionList {
    /// Version of the tree the suggestions were computed from.
    #[specta(type = specta_typescript::Number)]
    pub generation: u64,
    pub items: Vec<Suggestion>,
}

/// One suggestion: what one rule found, to delete with `delete_nodes`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    /// The id of the rule (`suggest.rule.<id>` in the UI).
    pub rule: String,
    pub group: Group,
    pub safety: Safety,
    /// What would be deleted, largest first.
    pub nodes: Vec<NodeId>,
    #[specta(type = specta_typescript::Number)]
    pub bytes: u64,
    /// Folders found (for a `contents` rule, the one whose contents these are).
    pub folders: u32,
    /// The deepest folder holding every folder found, with the separator of the system.
    pub common_path: String,
    /// The age the rule asks for, to explain it.
    pub older_than_days: Option<u32>,
    /// What the rule left out for being unreadable or protected (add-suggestion-exclusions).
    /// With no `nodes` and 0 `bytes`, the suggestion only says this.
    pub excluded: Excluded,
}

/// What a rule left out: unreadable folders (size unknown) and protected ones with their bytes.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Excluded {
    pub unreadable: u32,
    pub protected: u32,
    #[specta(type = specta_typescript::Number)]
    pub protected_bytes: u64,
}

impl From<suggest::Excluded> for Excluded {
    fn from(e: suggest::Excluded) -> Self {
        Self {
            unreadable: e.unreadable,
            protected: e.protected,
            protected_bytes: e.protected_bytes,
        }
    }
}

impl From<suggest::Suggestion> for Suggestion {
    fn from(s: suggest::Suggestion) -> Self {
        Self {
            rule: s.rule,
            group: s.group,
            safety: s.safety,
            nodes: s.nodes,
            bytes: s.bytes,
            folders: s.folders,
            common_path: s.common_path,
            older_than_days: s.older_than_days,
            excluded: s.excluded.into(),
        }
    }
}

/// The suggestions of scan `scan_id` with the built-in rules.
///
/// `check_disk` is `false` on a network drive: there the rules with conditions find nothing,
/// because a `stat` on a drive that stopped answering can hang.
///
/// # Errors
///
/// [`SuggestError::ScanNotOpen`] if the scan is closed, running or replaced;
/// [`SuggestError::Failed`] if the rules file cannot be read.
pub fn suggestions<P>(
    state: &Mutex<ScanState>,
    scan_id: u32,
    ctx: &SuggestCtx,
    probe: &Arc<P>,
    check_disk: bool,
    limit: Duration,
) -> Result<SuggestionList, SuggestError>
where
    P: DiskProbe + Send + Sync + 'static,
{
    let (generation, items) = core_suggestions(state, scan_id, ctx, probe, check_disk, limit)?;
    Ok(SuggestionList {
        generation,
        items: items.into_iter().map(Suggestion::from).collect(),
    })
}

/// [`suggestions`] as the core gives them, with the version of the tree they were computed on:
/// what the analysis of a drive sends to Claude and leaves out of its answer
/// (add-ai-drive-analysis, D1 and D3).
///
/// # Errors
///
/// As [`suggestions`].
pub fn core_suggestions<P>(
    state: &Mutex<ScanState>,
    scan_id: u32,
    ctx: &SuggestCtx,
    probe: &Arc<P>,
    check_disk: bool,
    limit: Duration,
) -> Result<(u64, Vec<suggest::Suggestion>), SuggestError>
where
    P: DiskProbe + Send + Sync + 'static,
{
    let rules = suggest::builtin().map_err(|error| SuggestError::Failed {
        detail: error.to_string(),
    })?;
    let mut retried = false;
    loop {
        let plan = {
            let state = lock(state);
            let open = state.open(scan_id)?;
            suggest::plan(&open.tree, &open.protected, ctx, rules)
        };
        let passed = if check_disk {
            check(plan.checks().to_vec(), probe, limit)
        } else {
            vec![false; plan.checks().len()]
        };
        let state = lock(state);
        let open = state.open(scan_id)?;
        // The tree changed meanwhile (a deletion): plan once more on the new one.
        if open.tree.generation() != plan.generation() && !retried {
            retried = true;
            continue;
        }
        return Ok(list(&open.tree, rules, &plan, &passed, ctx));
    }
}

fn list(
    tree: &barrendero_core::tree::Tree,
    rules: &[Rule],
    plan: &Plan,
    passed: &[bool],
    ctx: &SuggestCtx,
) -> (u64, Vec<suggest::Suggestion>) {
    (
        tree.generation(),
        suggest::finish(tree, rules, plan, passed, ctx.os),
    )
}

/// Runs the checks on a thread of its own; whatever is not answered within `limit` fails.
fn check<P>(checks: Vec<Check>, probe: &Arc<P>, limit: Duration) -> Vec<bool>
where
    P: DiskProbe + Send + Sync + 'static,
{
    if checks.is_empty() {
        return Vec::new();
    }
    let count = checks.len();
    let (tx, rx) = mpsc::channel();
    let probe = Arc::clone(probe);
    let deadline = Instant::now() + limit;
    std::thread::spawn(move || {
        let passed = suggest::run_checks(&checks, probe.as_ref(), SystemTime::now(), deadline);
        let _ = tx.send(passed);
    });
    // A probe stuck on a drive that does not answer is left behind.
    rx.recv_timeout(limit + Duration::from_millis(200))
        .unwrap_or_else(|_| vec![false; count])
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::io;
    use std::path::{Path, PathBuf};
    use std::sync::atomic::AtomicBool;

    use barrendero_core::kind::{Classifier, Os};
    use barrendero_core::protected::Protector;
    use barrendero_core::scanner::{self, NoProgress, ScanOptions};
    use barrendero_core::suggest::OsProbe;

    use super::*;

    const DAY: Duration = Duration::from_hours(24);

    /// A home folder with an old project and a recent one, each with 60 MB in `node_modules`.
    fn projects() -> tempfile::TempDir {
        let home = tempfile::tempdir().unwrap();
        for project in ["old", "fresh"] {
            let modules = home.path().join("dev").join(project).join("node_modules");
            fs::create_dir_all(modules.join("pkg")).unwrap();
            fs::write(modules.join("pkg").join("blob"), vec![1u8; 60_000_000]).unwrap();
            fs::write(
                home.path().join("dev").join(project).join("package.json"),
                "{}",
            )
            .unwrap();
        }
        let old = home.path().join("dev/old/node_modules");
        let long_ago = SystemTime::now() - 90 * DAY;
        suggest::set_modified(&old.join("pkg"), long_ago).unwrap();
        suggest::set_modified(&old, long_ago).unwrap();
        home
    }

    fn open_scan(state: &Mutex<ScanState>, root: &Path) -> u32 {
        let tree = scanner::scan(
            root,
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(false),
        )
        .unwrap();
        let mut state = lock(state);
        let begun = state
            .begin(
                "test",
                Classifier::new(Os::current(), None, false),
                Arc::new(Protector::only(Os::current(), &[])),
            )
            .unwrap();
        state.finish_for_test(&begun, Some(tree));
        begun.id
    }

    fn ctx(home: &Path) -> SuggestCtx {
        SuggestCtx {
            os: Os::current(),
            home: Some(home.to_path_buf()),
        }
    }

    fn node_modules(list: &SuggestionList) -> Option<&Suggestion> {
        list.items.iter().find(|s| s.rule == "node-modules")
    }

    #[test]
    fn only_the_old_project_is_suggested() {
        let home = projects();
        let state = Mutex::new(ScanState::default());
        let id = open_scan(&state, home.path());
        let list = suggestions(
            &state,
            id,
            &ctx(home.path()),
            &Arc::new(OsProbe),
            true,
            CHECK_LIMIT,
        )
        .unwrap();
        let s = node_modules(&list).expect("the old node_modules is suggested");
        assert_eq!(s.folders, 1);
        let state = lock(&state);
        let tree = &state.open(id).unwrap().tree;
        assert_eq!(
            tree.path(s.nodes[0]),
            home.path().join("dev").join("old").join("node_modules")
        );
        assert_eq!(list.generation, tree.generation());
    }

    #[test]
    fn nothing_with_conditions_on_a_network_drive() {
        let home = projects();
        let state = Mutex::new(ScanState::default());
        let id = open_scan(&state, home.path());
        let list = suggestions(
            &state,
            id,
            &ctx(home.path()),
            &Arc::new(OsProbe),
            false,
            CHECK_LIMIT,
        )
        .unwrap();
        assert_eq!(node_modules(&list), None);
    }

    #[test]
    fn a_closed_scan_is_rejected() {
        let state = Mutex::new(ScanState::default());
        let home = tempfile::tempdir().unwrap();
        let result = suggestions(
            &state,
            7,
            &ctx(home.path()),
            &Arc::new(OsProbe),
            true,
            CHECK_LIMIT,
        );
        assert_eq!(result, Err(SuggestError::ScanNotOpen));
    }

    /// A disk that hangs: nothing is suggested after the limit, and the call returns.
    struct Stuck;

    impl DiskProbe for Stuck {
        fn exists(&self, _: &Path) -> io::Result<bool> {
            std::thread::sleep(Duration::from_secs(5));
            Ok(true)
        }
        fn newest_mtime(&self, _: &Path) -> io::Result<SystemTime> {
            std::thread::sleep(Duration::from_secs(5));
            Ok(SystemTime::UNIX_EPOCH)
        }
    }

    #[test]
    fn a_disk_that_hangs_runs_out_of_time() {
        let home = projects();
        let state = Mutex::new(ScanState::default());
        let id = open_scan(&state, home.path());
        let start = Instant::now();
        let list = suggestions(
            &state,
            id,
            &ctx(home.path()),
            &Arc::new(Stuck),
            true,
            Duration::from_millis(100),
        )
        .unwrap();
        assert!(start.elapsed() < Duration::from_secs(2));
        assert_eq!(node_modules(&list), None);
    }

    /// Deletes the suggested folder from the tree the first time the disk is read, as a
    /// deletion running meanwhile would.
    struct DeletesMeanwhile {
        state: Arc<Mutex<ScanState>>,
        id: u32,
        folder: PathBuf,
        done: AtomicBool,
    }

    impl DiskProbe for DeletesMeanwhile {
        fn exists(&self, path: &Path) -> io::Result<bool> {
            OsProbe.exists(path)
        }
        fn newest_mtime(&self, dir: &Path) -> io::Result<SystemTime> {
            if !self.done.swap(true, std::sync::atomic::Ordering::SeqCst) {
                let mut state = lock(&self.state);
                let open = state.open_mut(self.id).unwrap();
                let node = open.tree.find_path(&self.folder).unwrap();
                open.tree.remove(node);
            }
            OsProbe.newest_mtime(dir)
        }
    }

    #[test]
    fn a_deletion_meanwhile_gives_the_new_tree() {
        let home = projects();
        let state = Arc::new(Mutex::new(ScanState::default()));
        let id = open_scan(&state, home.path());
        let before = lock(&state).open(id).unwrap().tree.generation();
        let probe = Arc::new(DeletesMeanwhile {
            state: Arc::clone(&state),
            id,
            folder: home.path().join("dev").join("old").join("node_modules"),
            done: AtomicBool::new(false),
        });
        let list = suggestions(&state, id, &ctx(home.path()), &probe, true, CHECK_LIMIT).unwrap();
        assert!(list.generation > before);
        assert_eq!(node_modules(&list), None);
    }

    #[test]
    fn serialized_with_the_names_of_the_contract() {
        let list = SuggestionList {
            generation: 3,
            items: vec![
                Suggestion {
                    rule: "node-modules".to_owned(),
                    group: Group::Dev,
                    safety: Safety::Safe,
                    nodes: vec![],
                    bytes: 900,
                    folders: 2,
                    common_path: "/Users/ana/Development".to_owned(),
                    older_than_days: Some(60),
                    excluded: Excluded::default(),
                },
                Suggestion {
                    rule: "user-caches".to_owned(),
                    group: Group::Caches,
                    safety: Safety::Safe,
                    nodes: vec![],
                    bytes: 0,
                    folders: 1,
                    common_path: "/Users/ana/Library/Caches".to_owned(),
                    older_than_days: None,
                    excluded: Excluded {
                        unreadable: 1,
                        protected: 2,
                        protected_bytes: 7_000,
                    },
                },
            ],
        };
        let json = serde_json::to_value(&list).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "generation": 3,
                "items": [{
                    "rule": "node-modules",
                    "group": "dev",
                    "safety": "safe",
                    "nodes": [],
                    "bytes": 900,
                    "folders": 2,
                    "commonPath": "/Users/ana/Development",
                    "olderThanDays": 60,
                    "excluded": { "unreadable": 0, "protected": 0, "protectedBytes": 0 }
                }, {
                    "rule": "user-caches",
                    "group": "caches",
                    "safety": "safe",
                    "nodes": [],
                    "bytes": 0,
                    "folders": 1,
                    "commonPath": "/Users/ana/Library/Caches",
                    "olderThanDays": null,
                    "excluded": { "unreadable": 1, "protected": 2, "protectedBytes": 7000 }
                }]
            })
        );
        let failed = serde_json::to_value(SuggestError::Failed {
            detail: "bad".to_owned(),
        })
        .unwrap();
        assert_eq!(
            failed,
            serde_json::json!({ "code": "failed", "detail": "bad" })
        );
    }

    /// Restores the permissions of a folder made unreadable, even if the test fails.
    #[cfg(target_os = "macos")]
    struct Locked(PathBuf);

    #[cfg(target_os = "macos")]
    impl Drop for Locked {
        fn drop(&mut self) {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&self.0, fs::Permissions::from_mode(0o755));
        }
    }

    /// A real scan of a temporary home with a cache folder it cannot read: the rule says so and
    /// never suggests it. Read only: nothing is deleted.
    #[cfg(target_os = "macos")]
    #[test]
    fn an_unreadable_cache_is_counted_and_never_suggested() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        let caches = home.path().join("Library").join("Caches");
        fs::create_dir_all(caches.join("open")).unwrap();
        fs::write(caches.join("open").join("blob"), vec![1u8; 60_000_000]).unwrap();
        let locked = caches.join("locked");
        fs::create_dir_all(locked.join("inside")).unwrap();
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o000)).unwrap();
        let _restore = Locked(locked.clone());
        let state = Mutex::new(ScanState::default());
        let id = open_scan(&state, home.path());
        let list = suggestions(
            &state,
            id,
            &ctx(home.path()),
            &Arc::new(OsProbe),
            true,
            CHECK_LIMIT,
        )
        .unwrap();
        let s = list
            .items
            .iter()
            .find(|s| s.rule == "user-caches")
            .expect("the readable cache is suggested");
        assert_eq!(
            s.excluded,
            Excluded {
                unreadable: 1,
                protected: 0,
                protected_bytes: 0
            }
        );
        let state = lock(&state);
        let tree = &state.open(id).unwrap().tree;
        let paths: Vec<PathBuf> = s.nodes.iter().map(|&n| tree.path(n)).collect();
        assert_eq!(paths, [caches.join("open")]);
    }
}
