//! Tests of deleting. Everything that touches the disk does it **inside `tempfile` folders**;
//! the real Trash is only used by the `#[ignore]` tests, run by hand (`cargo test -- --ignored
//! trash`).

use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::AtomicBool;

use super::*;
use crate::kind::{Os, home_for_tests};
use crate::protected::ProtectedInputs;
use crate::scanner::{NoProgress, OsDirSource, ScanOptions};
use crate::tree::TreeBuilder;

const KB: usize = 1024;

// Helpers

/// A Trash that moves items into a folder of its own, or fails as told.
struct FakeTrash {
    bin: PathBuf,
    /// Fails every item whose name is a key, with that error, without touching it.
    fail: Vec<(&'static str, TrashError)>,
    /// Deletes these items and then reports an error anyway.
    delete_then_fail: Vec<&'static str>,
    moved: Mutex<Vec<PathBuf>>,
}

impl FakeTrash {
    fn new(bin: &Path) -> Self {
        fs::create_dir_all(bin).unwrap();
        Self {
            bin: bin.to_path_buf(),
            fail: Vec::new(),
            delete_then_fail: Vec::new(),
            moved: Mutex::new(Vec::new()),
        }
    }
}

impl TrashBin for FakeTrash {
    fn trash(&self, path: &Path) -> Result<Option<PathBuf>, TrashError> {
        let name = path.file_name().unwrap().to_str().unwrap();
        if let Some((_, error)) = self.fail.iter().find(|(n, _)| *n == name) {
            return Err(error.clone());
        }
        let target = self.bin.join(name);
        fs::rename(path, &target).unwrap();
        self.moved.lock().unwrap().push(path.to_path_buf());
        if self.delete_then_fail.contains(&name) {
            return Err(TrashError::Other("reported after moving".to_owned()));
        }
        Ok(Some(target))
    }
}

fn write(path: &Path, bytes: usize) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, vec![7u8; bytes]).unwrap();
}

/// Large files from 1 MB, so that `big.bin` is a node of its own.
fn options() -> ScanOptions {
    ScanOptions {
        large_file_threshold: 1_000_000,
    }
}

fn scan(root: &Path) -> Tree {
    scanner::scan(root, &options(), &NoProgress, &AtomicBool::new(false)).unwrap()
}

fn find(tree: &Tree, relative: &str) -> NodeId {
    let mut node = tree.root();
    for name in relative.split('/') {
        node = tree
            .children(node)
            .find(|&c| tree.name(c) == name)
            .unwrap_or_else(|| panic!("{relative} is not in the tree"));
    }
    node
}

/// A temporary folder, its real path (`/private/var/…` on macOS) and a guard with no rules
/// but `protegida/`.
fn temp() -> (tempfile::TempDir, PathBuf, Protector) {
    let dir = tempfile::tempdir().unwrap();
    let root = fs::canonicalize(dir.path()).unwrap();
    let protector = Protector::only(Os::current(), &[&root.join("protegida")]);
    (dir, root, protector)
}

struct Run<'a> {
    tree: Tree,
    protector: &'a Protector,
    trash: &'a dyn TrashBin,
}

impl Run<'_> {
    fn plan(&self, nodes: &[NodeId]) -> Result<Vec<PlanItem>, PlanError> {
        let protected = ProtectedNodes::resolve(self.protector, &self.tree);
        plan(&self.tree, &protected, self.protector, nodes)
    }

    fn execute(&mut self, mode: DeleteMode, nodes: &[NodeId]) -> Vec<DeletedItem> {
        let items = self.plan(nodes).unwrap();
        let results = execute(&items, self.ctx(mode), |_, _, _| {});
        apply(&mut self.tree, &results);
        results.into_iter().map(|(item, _)| item).collect()
    }

    fn ctx(&self, mode: DeleteMode) -> Context<'_> {
        Context {
            mode,
            protector: self.protector,
            trash: self.trash,
            source: &*SOURCE,
            options: &OPTIONS,
        }
    }
}

static SOURCE: std::sync::LazyLock<OsDirSource> = std::sync::LazyLock::new(OsDirSource::new);

static OPTIONS: ScanOptions = ScanOptions {
    large_file_threshold: 1_000_000,
};

fn outcome(items: &[DeletedItem], name: &str) -> Outcome {
    items
        .iter()
        .find(|i| i.name == name)
        .unwrap()
        .outcome
        .clone()
}

// 3.1 · The plan (D6)

fn windows_tree() -> Tree {
    let mut b = TreeBuilder::new(Path::new(r"C:\"));
    let root = b.root();
    let program_files = b.add_dir(root, OsStr::new("Program Files"));
    let steam = b.add_dir(program_files, OsStr::new("Steam"));
    b.add_loose(steam, 40 << 30, 10);
    let mut parent = b.add_dir(root, OsStr::new("Users"));
    for name in ["ana", "AppData", "Local", "Temp"] {
        parent = b.add_dir(parent, OsStr::new(name));
    }
    b.add_loose(parent, 3 << 30, 10);
    b.finish(true)
}

fn windows_rules() -> Protector {
    Protector::new(
        Os::Windows,
        &ProtectedInputs {
            home: Some(home_for_tests(Os::Windows)),
            standard_dirs: Vec::new(),
            system_drive: "C:".to_owned(),
            app_dir: None,
        },
    )
}

#[test]
fn a_protected_path_refuses_the_whole_request() {
    let tree = windows_tree();
    let protector = windows_rules();
    let protected = ProtectedNodes::resolve(&protector, &tree);
    let steam = find(&tree, "Program Files/Steam");
    let temp = find(&tree, "Users/ana/AppData/Local/Temp");
    for nodes in [[steam, temp], [temp, steam]] {
        let error = plan(&tree, &protected, &protector, &nodes).unwrap_err();
        let PlanError::Protected { node, protection } = error else {
            panic!("{error:?}")
        };
        assert_eq!(node, steam);
        assert!(
            matches!(protection, Protection::Inside(_)),
            "{protection:?}"
        );
    }
    let items = plan(&tree, &protected, &protector, &[temp]).unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].bytes, 3 << 30);
}

#[test]
fn the_scanned_root_is_refused() {
    let tree = windows_tree();
    let protector = windows_rules();
    let protected = ProtectedNodes::resolve(&protector, &tree);
    let error = plan(&tree, &protected, &protector, &[tree.root()]).unwrap_err();
    assert!(matches!(error, PlanError::Protected { node, .. } if node == tree.root()));
}

#[test]
fn empty_missing_and_removed_nodes_are_refused() {
    let mut tree = windows_tree();
    let protector = windows_rules();
    let protected = ProtectedNodes::resolve(&protector, &tree);
    assert_eq!(
        plan(&tree, &protected, &protector, &[]),
        Err(PlanError::Empty)
    );
    let missing = NodeId::from_index(999);
    assert_eq!(
        plan(&tree, &protected, &protector, &[missing]),
        Err(PlanError::NoSuchNode { node: missing })
    );
    let temp = find(&tree, "Users/ana/AppData/Local/Temp");
    tree.remove(temp).unwrap();
    assert_eq!(
        plan(&tree, &protected, &protector, &[temp]),
        Err(PlanError::NoSuchNode { node: temp })
    );
}

#[test]
fn a_node_inside_another_of_the_request_is_dropped() {
    let mut b = TreeBuilder::new(Path::new("/Users/ana/Library"));
    let developer = b.add_dir(b.root(), OsStr::new("Developer"));
    b.add_loose(developer, 37_500, 1);
    let xcode = b.add_dir(developer, OsStr::new("Xcode"));
    let derived = b.add_dir(xcode, OsStr::new("DerivedData"));
    b.add_loose(derived, 41_200, 1);
    let tree = b.finish(true);
    let protector = Protector::only(Os::MacOs, &[]);
    let protected = ProtectedNodes::default();
    let items = plan(
        &tree,
        &protected,
        &protector,
        &[derived, developer, developer],
    )
    .unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].node, developer);
    assert_eq!(items[0].bytes, 78_700);
}

#[cfg(unix)]
#[test]
fn a_name_that_is_not_unicode_is_refused() {
    use std::os::unix::ffi::OsStrExt;
    let mut b = TreeBuilder::new(Path::new("/tmp/x"));
    let bad = b.add_dir(b.root(), OsStr::from_bytes(b"caf\xe9"));
    let inside = b.add_dir(bad, OsStr::new("dentro"));
    let tree = b.finish(true);
    let protector = Protector::only(Os::MacOs, &[]);
    for node in [bad, inside] {
        assert_eq!(
            plan(&tree, &ProtectedNodes::default(), &protector, &[node]),
            Err(PlanError::UnreadableName { node })
        );
    }
}

#[cfg(unix)]
#[test]
fn a_folder_reached_through_a_link_to_a_protected_one_is_refused() {
    let (_dir, root, protector) = temp();
    write(&root.join("protegida/dentro/a.txt"), KB);
    std::os::unix::fs::symlink(root.join("protegida"), root.join("enlace")).unwrap();
    // The scan never follows the link: the tree is built as if `enlace` were a folder.
    let mut b = TreeBuilder::new(&root);
    let link = b.add_dir(b.root(), OsStr::new("enlace"));
    let inside = b.add_dir(link, OsStr::new("dentro"));
    let tree = b.finish(true);
    let error = plan(&tree, &ProtectedNodes::default(), &protector, &[inside]).unwrap_err();
    assert!(matches!(error, PlanError::Protected { node, .. } if node == inside));
    assert!(root.join("protegida/dentro/a.txt").exists());
}

// 3.2 · Permanent deletion (D4)

#[test]
fn a_folder_and_a_file_are_deleted_for_good() {
    let (_dir, root, _) = temp();
    write(&root.join("carpeta/a.txt"), KB);
    write(&root.join("carpeta/sub/b.txt"), KB);
    fs::create_dir_all(root.join("carpeta/vacia")).unwrap();
    write(&root.join("grande.bin"), 2 * KB);
    let removal = remove_permanently(&*SOURCE, &root.join("carpeta"), false);
    assert_eq!(removal, Removal::default());
    let removal = remove_permanently(&*SOURCE, &root.join("grande.bin"), true);
    assert_eq!(removal, Removal::default());
    assert!(!root.join("carpeta").exists());
    assert!(!root.join("grande.bin").exists());
}

#[cfg(unix)]
#[test]
fn a_link_is_deleted_but_never_its_target() {
    let (_dir, root, _) = temp();
    write(&root.join("destino/x.txt"), KB);
    write(&root.join("carpeta/a.txt"), KB);
    std::os::unix::fs::symlink(root.join("destino"), root.join("carpeta/enlace")).unwrap();
    std::os::unix::fs::symlink(root.join("destino/x.txt"), root.join("carpeta/f")).unwrap();
    let removal = remove_permanently(&*SOURCE, &root.join("carpeta"), false);
    assert_eq!(removal, Removal::default());
    assert!(!root.join("carpeta").exists());
    assert!(root.join("destino/x.txt").exists());
}

#[cfg(windows)]
#[test]
fn a_junction_is_deleted_but_never_its_target() {
    let (_dir, root, _) = temp();
    write(&root.join("destino/x.txt"), KB);
    write(&root.join("carpeta/a.txt"), KB);
    let status = std::process::Command::new("cmd")
        .args(["/C", "mklink", "/J"])
        .arg(root.join("carpeta/union"))
        .arg(root.join("destino"))
        .output()
        .unwrap();
    assert!(status.status.success(), "{status:?}");
    let removal = remove_permanently(&*SOURCE, &root.join("carpeta"), false);
    assert_eq!(removal, Removal::default());
    assert!(!root.join("carpeta").exists());
    assert!(root.join("destino/x.txt").exists());
}

#[cfg(windows)]
#[test]
fn a_read_only_file_is_deleted() {
    let (_dir, root, _) = temp();
    let file = root.join("repo/.git/objects/ab/cdef");
    write(&file, KB);
    let mut permissions = fs::metadata(&file).unwrap().permissions();
    permissions.set_readonly(true);
    fs::set_permissions(&file, permissions).unwrap();
    let removal = remove_permanently(&*SOURCE, &root.join("repo"), false);
    assert_eq!(removal, Removal::default());
    assert!(!root.join("repo").exists());
}

/// Makes `dir` read-only (no deleting inside it) until dropped.
#[cfg(unix)]
struct Locked(PathBuf);

#[cfg(unix)]
impl Locked {
    fn new(dir: &Path) -> Self {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(dir, fs::Permissions::from_mode(0o555)).unwrap();
        Self(dir.to_path_buf())
    }
}

#[cfg(unix)]
impl Drop for Locked {
    fn drop(&mut self) {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&self.0, fs::Permissions::from_mode(0o755));
    }
}

#[cfg(unix)]
#[test]
fn a_folder_without_write_permission_is_reported_and_the_rest_deleted() {
    let (_dir, root, _) = temp();
    write(&root.join("carpeta/a.txt"), KB);
    write(&root.join("carpeta/bloqueada/b.txt"), KB);
    write(&root.join("carpeta/bloqueada/c.txt"), KB);
    let _locked = Locked::new(&root.join("carpeta/bloqueada"));
    let removal = remove_permanently(&*SOURCE, &root.join("carpeta"), false);
    assert_eq!(removal.error_count, 2);
    assert!(
        removal
            .errors
            .iter()
            .all(|e| e.reason == DeleteFailure::PermissionDenied)
    );
    assert!(Path::new(&removal.errors[0].path).starts_with(root.join("carpeta/bloqueada")));
    assert!(!root.join("carpeta/a.txt").exists());
    assert!(root.join("carpeta/bloqueada/b.txt").exists());
}

#[cfg(windows)]
#[test]
fn a_file_open_without_sharing_delete_is_in_use() {
    use std::os::windows::fs::OpenOptionsExt;
    let (_dir, root, _) = temp();
    write(&root.join("carpeta/a.txt"), KB);
    write(&root.join("carpeta/abierto.txt"), KB);
    let _open = fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(root.join("carpeta/abierto.txt"))
        .unwrap();
    let removal = remove_permanently(&*SOURCE, &root.join("carpeta"), false);
    assert_eq!(removal.error_count, 1);
    assert_eq!(removal.errors[0].reason, DeleteFailure::InUse);
    assert!(!root.join("carpeta/a.txt").exists());
}

// 3.3 · The real Trash (by hand: `cargo test -p barrendero-core -- --ignored trash`)

#[test]
#[ignore = "moves a temporary file to the user's real Trash"]
fn trash_moves_a_temporary_file_to_the_system_trash() {
    let dir = tempfile::tempdir().unwrap();
    let name = format!("barrendero-test-{}.txt", std::process::id());
    let file = fs::canonicalize(dir.path()).unwrap().join(&name);
    write(&file, KB);
    let resulting = SystemTrash.trash(&file).unwrap();
    assert!(!file.exists());
    if cfg!(target_os = "macos") {
        let resulting = resulting.expect("macOS says where it went");
        assert!(resulting.exists(), "{}", resulting.display());
        assert!(resulting.to_string_lossy().contains(".Trash"));
    }
}

/// A folder on a drive without a Trash, given by hand in `BARRENDERO_NO_TRASH_DIR` (on Windows
/// a `subst` drive or a USB stick; on macOS a FAT disk image). The item must be left alone.
#[test]
#[ignore = "needs a drive without a Trash in BARRENDERO_NO_TRASH_DIR"]
fn trash_never_deletes_for_good_on_a_drive_without_one() {
    let dir = PathBuf::from(
        std::env::var_os("BARRENDERO_NO_TRASH_DIR").expect("set BARRENDERO_NO_TRASH_DIR"),
    );
    let name = format!("barrendero-test-{}", std::process::id());
    let file = dir.join(format!("{name}.txt"));
    write(&file, KB);
    write(&dir.join(&name).join("dentro.txt"), KB);
    assert_eq!(SystemTrash.trash(&file), Err(TrashError::NoTrash));
    assert_eq!(
        SystemTrash.trash(&dir.join(&name)),
        Err(TrashError::NoTrash)
    );
    assert!(file.exists());
    assert!(dir.join(&name).join("dentro.txt").exists());
    fs::remove_file(file).unwrap();
    fs::remove_dir_all(dir.join(name)).unwrap();
}

// 3.4 · Item by item (D5)

/// root/{a/ (2 × 4 KB), b/ (4 KB + bloqueada/ 2 × 4 KB), c/ (4 KB), big.bin (2 MB)}.
fn sample(root: &Path) -> Tree {
    write(&root.join("a/1.txt"), 4 * KB);
    write(&root.join("a/2.txt"), 4 * KB);
    write(&root.join("b/1.txt"), 4 * KB);
    write(&root.join("b/bloqueada/2.txt"), 4 * KB);
    write(&root.join("b/bloqueada/3.txt"), 4 * KB);
    write(&root.join("c/1.txt"), 4 * KB);
    write(&root.join("big.bin"), 2_000_000);
    scan(root)
}

#[test]
fn the_trash_moves_items_and_the_tree_is_updated() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, big) = (find(&run.tree, "a"), find(&run.tree, "big.bin"));
    let (a_bytes, big_bytes) = (run.tree.total_bytes(a), run.tree.total_bytes(big));
    let total = run.tree.total_bytes(run.tree.root());
    let items = run.execute(DeleteMode::Trash, &[a, big]);
    assert_eq!(outcome(&items, "a"), Outcome::Deleted { bytes: a_bytes });
    assert_eq!(
        outcome(&items, "big.bin"),
        Outcome::Deleted { bytes: big_bytes }
    );
    assert!(!root.join("a").exists() && temp_root.join("papelera/a/1.txt").exists());
    assert_eq!(
        run.tree.total_bytes(run.tree.root()),
        total - a_bytes - big_bytes
    );
    assert!(!run.tree.contains(a));
    assert_eq!(run.tree.generation(), 2);
}

#[test]
fn an_error_after_the_item_is_gone_counts_as_deleted() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let mut trash = FakeTrash::new(&temp_root.join("papelera"));
    trash.delete_then_fail.push("a");
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let a = find(&run.tree, "a");
    let bytes = run.tree.total_bytes(a);
    let items = run.execute(DeleteMode::Trash, &[a]);
    assert_eq!(outcome(&items, "a"), Outcome::Deleted { bytes });
    assert!(!run.tree.contains(a));
}

#[test]
fn no_trash_fails_without_touching_the_item_and_the_rest_go_on() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let mut trash = FakeTrash::new(&temp_root.join("papelera"));
    trash.fail.push(("a", TrashError::NoTrash));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, c) = (find(&run.tree, "a"), find(&run.tree, "c"));
    let items = run.execute(DeleteMode::Trash, &[a, c]);
    assert_eq!(
        outcome(&items, "a"),
        Outcome::Failed {
            reason: DeleteFailure::NoTrash
        }
    );
    assert!(root.join("a/1.txt").exists());
    assert!(run.tree.contains(a));
    assert!(matches!(outcome(&items, "c"), Outcome::Deleted { .. }));
    assert!(!root.join("c").exists());
}

#[test]
fn gone_and_changed_items() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, c) = (find(&run.tree, "a"), find(&run.tree, "c"));
    let a_bytes = run.tree.total_bytes(a);
    let total = run.tree.total_bytes(run.tree.root());
    fs::remove_dir_all(root.join("a")).unwrap();
    fs::remove_dir_all(root.join("c")).unwrap();
    write(&root.join("c"), KB);
    let items = run.execute(DeleteMode::Permanent, &[a, c]);
    assert_eq!(outcome(&items, "a"), Outcome::Gone { bytes: a_bytes });
    assert_eq!(
        outcome(&items, "c"),
        Outcome::Failed {
            reason: DeleteFailure::Changed
        }
    );
    assert!(root.join("c").is_file());
    assert!(!run.tree.contains(a) && run.tree.contains(c));
    assert_eq!(run.tree.total_bytes(run.tree.root()), total - a_bytes);
    assert!(trash.moved.lock().unwrap().is_empty());
}

#[cfg(unix)]
#[test]
fn a_partial_deletion_scans_again_only_what_is_left() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let b = find(&run.tree, "b");
    let locked_bytes = run.tree.total_bytes(find(&run.tree, "b/bloqueada"));
    let b_bytes = run.tree.total_bytes(b);
    let total = run.tree.total_bytes(run.tree.root());
    let _locked = Locked::new(&root.join("b/bloqueada"));
    let items = run.execute(DeleteMode::Permanent, &[b]);
    let Outcome::Partial {
        freed_bytes,
        remaining_bytes,
        error_count,
        errors,
    } = outcome(&items, "b")
    else {
        panic!("{items:?}")
    };
    assert_eq!(remaining_bytes, locked_bytes);
    assert_eq!(freed_bytes, b_bytes - locked_bytes);
    assert_eq!(error_count, 2);
    assert_eq!(errors[0].reason, DeleteFailure::PermissionDenied);
    // b keeps its id and only what is left, scanned again.
    assert!(run.tree.contains(b));
    assert_eq!(run.tree.total_bytes(b), locked_bytes);
    let names: Vec<&str> = run.tree.children(b).map(|c| run.tree.name(c)).collect();
    assert_eq!(names, ["bloqueada"]);
    assert_eq!(
        run.tree.total_bytes(run.tree.root()),
        total - b_bytes + locked_bytes
    );
}

#[cfg(unix)]
#[test]
fn nothing_deleted_fails_and_leaves_the_tree_alone() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let c = find(&run.tree, "c");
    let generation = run.tree.generation();
    let _locked = Locked::new(&root.join("c"));
    let items = run.execute(DeleteMode::Permanent, &[c]);
    assert_eq!(
        outcome(&items, "c"),
        Outcome::Failed {
            reason: DeleteFailure::PermissionDenied
        }
    );
    assert_eq!(run.tree.generation(), generation);
    assert!(root.join("c/1.txt").exists());
}

#[cfg(windows)]
#[test]
fn a_file_in_use_gives_a_partial_deletion() {
    use std::os::windows::fs::OpenOptionsExt;
    const MB: usize = 1_000_000;
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    for name in ["1", "2", "3"] {
        write(&root.join(format!("carpeta/{name}.bin")), MB / 2);
    }
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: scan(&root),
        protector: &protector,
        trash: &trash,
    };
    let folder = find(&run.tree, "carpeta");
    let bytes = run.tree.total_bytes(folder);
    let open = fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(root.join("carpeta/2.bin"))
        .unwrap();
    let items = run.execute(DeleteMode::Permanent, &[folder]);
    drop(open);
    let Outcome::Partial {
        freed_bytes,
        remaining_bytes,
        errors,
        ..
    } = outcome(&items, "carpeta")
    else {
        panic!("{items:?}")
    };
    assert_eq!(errors[0].reason, DeleteFailure::InUse);
    assert!(errors[0].path.ends_with("2.bin"));
    assert_eq!(freed_bytes + remaining_bytes, bytes);
    assert_eq!(run.tree.total_bytes(folder), remaining_bytes);
}

#[cfg(unix)]
#[test]
fn the_guard_runs_again_right_before_each_item() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.clone();
    write(&root.join("p/x/a.txt"), KB);
    write(&root.join("protegida/x/secreto.txt"), KB);
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let tree = scan(&root);
    let x = find(&tree, "p/x");
    let run = Run {
        tree,
        protector: &protector,
        trash: &trash,
    };
    // The plan passes; then `p` becomes a link to the protected folder.
    let items = run.plan(&[x]).unwrap();
    fs::rename(root.join("p"), root.join("p-antes")).unwrap();
    std::os::unix::fs::symlink(root.join("protegida"), root.join("p")).unwrap();
    let results = execute(&items, run.ctx(DeleteMode::Permanent), |_, _, _| {});
    assert!(matches!(
        results[0].0.outcome,
        Outcome::Failed {
            reason: DeleteFailure::Protected { .. }
        }
    ));
    assert!(root.join("protegida/x/secreto.txt").exists());
}

#[test]
fn progress_is_reported_after_each_item() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let nodes = [
        find(&run.tree, "a"),
        find(&run.tree, "c"),
        find(&run.tree, "big.bin"),
    ];
    let items = run.plan(&nodes).unwrap();
    let mut seen = Vec::new();
    execute(&items, run.ctx(DeleteMode::Trash), |done, total, bytes| {
        seen.push((done, total, bytes));
    });
    let sizes: Vec<u64> = nodes.iter().map(|&n| run.tree.total_bytes(n)).collect();
    assert_eq!(
        seen,
        [
            (1, 3, sizes[0]),
            (2, 3, sizes[0] + sizes[1]),
            (3, 3, sizes[0] + sizes[1] + sizes[2])
        ]
    );
}

#[test]
fn codes_serialize_as_the_ui_expects() {
    let json = serde_json::to_value(Outcome::Partial {
        freed_bytes: 2,
        remaining_bytes: 1,
        error_count: 1,
        errors: vec![FailedEntry {
            path: "/x".to_owned(),
            reason: DeleteFailure::InUse,
        }],
    })
    .unwrap();
    assert_eq!(
        json,
        serde_json::json!({
            "status": "partial", "freedBytes": 2, "remainingBytes": 1, "errorCount": 1,
            "errors": [{ "path": "/x", "reason": { "code": "inUse" } }]
        })
    );
    let json = serde_json::to_value(PlanError::Protected {
        node: NodeId::from_index(3),
        protection: Protection::Itself,
    })
    .unwrap();
    assert_eq!(
        json,
        serde_json::json!({ "code": "protected", "node": 3, "protection": { "code": "itself" } })
    );
    assert_eq!(
        serde_json::to_value(DeleteMode::Permanent).unwrap(),
        "permanent"
    );
}
