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
    /// Fails restoring every item whose name is a key, with that error, without touching it.
    fail_restore: Vec<(&'static str, RestoreError)>,
    /// Moves these items but does not say where they went.
    no_location: Vec<&'static str>,
    moved: Mutex<Vec<PathBuf>>,
}

impl FakeTrash {
    fn new(bin: &Path) -> Self {
        fs::create_dir_all(bin).unwrap();
        Self {
            bin: bin.to_path_buf(),
            fail: Vec::new(),
            delete_then_fail: Vec::new(),
            fail_restore: Vec::new(),
            no_location: Vec::new(),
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
        Ok((!self.no_location.contains(&name)).then_some(target))
    }

    fn restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError> {
        let name = to.file_name().unwrap().to_str().unwrap();
        if let Some((_, error)) = self.fail_restore.iter().find(|(n, _)| *n == name) {
            return Err(error.clone());
        }
        // Like the systems' moves: never over something that is there.
        if fs::symlink_metadata(to).is_ok() {
            return Err(RestoreError::Occupied);
        }
        fs::rename(from, to).map_err(|e| RestoreError::Other(e.to_string()))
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

    /// Deletes and keeps the record to undo it, as the app does.
    fn execute_undoable(
        &mut self,
        mode: DeleteMode,
        nodes: &[NodeId],
    ) -> (Vec<DeletedItem>, Option<UndoRecord>) {
        let items = self.plan(nodes).unwrap();
        let results = execute(&items, self.ctx(mode), |_, _, _| {});
        let forgotten = apply(&mut self.tree, &results);
        let record = undo_record(mode, &results, forgotten);
        (results.into_iter().map(|(item, _)| item).collect(), record)
    }

    /// Undoes `record` and puts back in the tree what came back.
    fn undo(&mut self, record: &UndoRecord) -> (Vec<UndoneItem>, u64) {
        let results = undo(record, self.trash);
        let bytes = apply_undo(&mut self.tree, record, &results);
        (results, bytes)
    }

    fn ctx(&self, mode: DeleteMode) -> Context<'_> {
        Context {
            mode,
            protector: self.protector,
            trash: self.trash,
            fs: &OsDeleteFs,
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
    let removal = remove_permanently(&OsDeleteFs, &root.join("carpeta"), false);
    assert_eq!(removal, Removal::default());
    let removal = remove_permanently(&OsDeleteFs, &root.join("grande.bin"), true);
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
    let removal = remove_permanently(&OsDeleteFs, &root.join("carpeta"), false);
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
    let removal = remove_permanently(&OsDeleteFs, &root.join("carpeta"), false);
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
    let removal = remove_permanently(&OsDeleteFs, &root.join("repo"), false);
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
    let removal = remove_permanently(&OsDeleteFs, &root.join("carpeta"), false);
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
    let removal = remove_permanently(&OsDeleteFs, &root.join("carpeta"), false);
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
    let folder = fs::canonicalize(dir.path())
        .unwrap()
        .join(format!("barrendero-test-{}", std::process::id()));
    write(&folder.join("dentro.txt"), KB);
    let resulting = SystemTrash.trash(&file).unwrap();
    assert!(!file.exists());
    let resulting = resulting.expect("the system says where it went");
    assert!(resulting.exists(), "{}", resulting.display());
    if cfg!(target_os = "macos") {
        assert!(resulting.to_string_lossy().contains(".Trash"));
    } else {
        assert!(resulting.to_string_lossy().contains("$Recycle.Bin"));
    }
    // Back to its place (add-undo-delete).
    SystemTrash.restore(&resulting, &file).unwrap();
    assert!(file.exists() && !resulting.exists());

    // A folder, and never over something that took its place.
    let in_trash = SystemTrash.trash(&folder).unwrap().unwrap();
    write(&folder, 10);
    assert_eq!(
        SystemTrash.restore(&in_trash, &folder),
        Err(RestoreError::Occupied)
    );
    assert_eq!(fs::read(&folder).unwrap().len(), 10);
    assert!(in_trash.join("dentro.txt").exists());
    fs::remove_file(&folder).unwrap();
    SystemTrash.restore(&in_trash, &folder).unwrap();
    assert!(folder.join("dentro.txt").exists());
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

/// A folder on a FAT32 or exFAT drive, given by hand in `BARRENDERO_FAT_DIR` (on Windows, a VHD
/// formatted as FAT32), which has neither `FileAttributeTagInfo` nor `FileDispositionInfoEx`
/// (harden-permanent-delete). Everything happens inside a temporary folder made there.
#[cfg(windows)]
#[test]
#[ignore = "needs a folder on a FAT32 or exFAT drive in BARRENDERO_FAT_DIR"]
fn permanent_deletion_on_fat_deletes_read_only_files() {
    let dir =
        PathBuf::from(std::env::var_os("BARRENDERO_FAT_DIR").expect("set BARRENDERO_FAT_DIR"));
    let temp = tempfile::tempdir_in(&dir).unwrap();
    let item = temp.path().join("carpeta");
    write(&item.join("a.bin"), KB);
    let read_only = item.join(".git/objects/ab/cdef");
    write(&read_only, KB);
    let mut permissions = fs::metadata(&read_only).unwrap().permissions();
    permissions.set_readonly(true);
    fs::set_permissions(&read_only, permissions).unwrap();
    let removal = remove_permanently(&OsDeleteFs, &item, false);
    assert_eq!(removal, Removal::default());
    assert!(!item.exists());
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

// add-undo-delete · Undoing a deletion to the Trash (D1–D3)

fn undone(items: &[UndoneItem], name: &str) -> UndoOutcome {
    items
        .iter()
        .find(|i| i.name == name)
        .unwrap()
        .outcome
        .clone()
}

/// Everything a reader sees of the tree: paths, sizes and counts, largest first.
fn tree_snapshot(tree: &Tree) -> Vec<(PathBuf, u64, u32, u32)> {
    let mut out = Vec::new();
    let mut stack = vec![tree.root()];
    while let Some(n) = stack.pop() {
        let info = tree.node(n);
        out.push((tree.path(n), info.total_bytes, info.files, info.dirs));
        let children: Vec<NodeId> = tree.children(n).collect();
        stack.extend(children.into_iter().rev());
    }
    out
}

#[test]
fn undo_puts_everything_back_on_the_disk_and_in_the_tree() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let before = tree_snapshot(&run.tree);
    let (a, big) = (find(&run.tree, "a"), find(&run.tree, "big.bin"));
    let (a_bytes, big_bytes) = (run.tree.total_bytes(a), run.tree.total_bytes(big));
    let (_, record) = run.execute_undoable(DeleteMode::Trash, &[a, big]);
    let record = record.expect("a deletion to the Trash can be undone");
    assert_eq!(record.items.len(), 2);
    assert_eq!(record.items[0].trashed_at, temp_root.join("papelera/a"));

    let (items, bytes) = run.undo(&record);
    assert_eq!(
        undone(&items, "a"),
        UndoOutcome::Restored { bytes: a_bytes }
    );
    assert_eq!(
        undone(&items, "big.bin"),
        UndoOutcome::Restored { bytes: big_bytes }
    );
    assert_eq!(bytes, a_bytes + big_bytes);
    assert!(root.join("a/1.txt").exists() && root.join("big.bin").exists());
    assert!(!temp_root.join("papelera/a").exists());
    assert_eq!(tree_snapshot(&run.tree), before);
    assert_eq!(run.tree.generation(), 4);
}

#[test]
fn an_unreadable_folder_is_listed_again_after_undoing() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut tree = sample(&root);
    // Pretend b/bloqueada could not be read when scanning.
    let mut builder = crate::tree::TreeBuilder::new(&root);
    let b = builder.add_dir(builder.root(), OsStr::new("b"));
    let locked = builder.add_dir(b, OsStr::new("bloqueada"));
    builder.mark_unreadable(locked);
    let fresh = builder.finish(true);
    tree.replace_contents(tree.root(), &fresh);
    let b_node = find(&tree, "b");
    let locked_node = find(&tree, "b/bloqueada");
    assert_eq!(tree.unreadable(), [locked_node]);
    let mut run = Run {
        tree,
        protector: &protector,
        trash: &trash,
    };
    let (_, record) = run.execute_undoable(DeleteMode::Trash, &[b_node]);
    let record = record.unwrap();
    assert_eq!(record.unreadable, [locked_node]);
    assert_eq!(run.tree.unreadable(), []);
    run.undo(&record);
    assert_eq!(run.tree.unreadable(), [locked_node]);
}

#[test]
fn what_cannot_be_undone_has_no_record() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let mut trash = FakeTrash::new(&temp_root.join("papelera"));
    trash.no_location.push("c");
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    // For good: nothing to undo.
    let a = find(&run.tree, "a");
    assert!(
        run.execute_undoable(DeleteMode::Permanent, &[a])
            .1
            .is_none()
    );
    // The system did not say where one item went: no undo at all, not half of one.
    let (big, c) = (find(&run.tree, "big.bin"), find(&run.tree, "c"));
    assert!(
        run.execute_undoable(DeleteMode::Trash, &[big, c])
            .1
            .is_none()
    );
}

#[test]
fn an_item_already_gone_is_left_out_of_the_record() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, c) = (find(&run.tree, "a"), find(&run.tree, "c"));
    fs::remove_dir_all(root.join("c")).unwrap();
    let (items, record) = run.execute_undoable(DeleteMode::Trash, &[a, c]);
    assert!(matches!(outcome(&items, "c"), Outcome::Gone { .. }));
    let record = record.unwrap();
    assert_eq!(record.items.len(), 1);
    assert_eq!(record.items[0].name, "a");
    // Nothing moved at all: nothing to undo.
    let none_moved = undo_record(DeleteMode::Trash, &[], Vec::new());
    assert!(none_moved.is_none());
}

#[test]
fn a_partial_deletion_to_the_trash_has_no_record() {
    let item = DeletedItem {
        node: NodeId::from_index(1),
        name: "b".to_owned(),
        path: "/x/b".to_owned(),
        outcome: Outcome::Partial {
            freed_bytes: 1,
            remaining_bytes: 1,
            error_count: 1,
            errors: Vec::new(),
        },
    };
    let deleted = DeletedItem {
        node: NodeId::from_index(2),
        name: "c".to_owned(),
        path: "/x/c".to_owned(),
        outcome: Outcome::Deleted { bytes: 1 },
    };
    let results = [
        (
            deleted,
            TreeChange::Remove {
                trashed_at: Some(PathBuf::from("/t/c")),
                real_path: Some(PathBuf::from("/x/c")),
            },
        ),
        (item, TreeChange::None),
    ];
    assert!(undo_record(DeleteMode::Trash, &results, Vec::new()).is_none());
}

#[cfg(unix)]
#[test]
fn undo_never_overwrites_what_took_the_place() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, c, big) = (
        find(&run.tree, "a"),
        find(&run.tree, "c"),
        find(&run.tree, "big.bin"),
    );
    let (_, record) = run.execute_undoable(DeleteMode::Trash, &[a, c, big]);
    let after = run.tree.total_bytes(run.tree.root());
    let record = record.unwrap();
    // A new file, an empty folder and a link took the places.
    write(&root.join("a"), 10);
    fs::create_dir(root.join("c")).unwrap();
    std::os::unix::fs::symlink(temp_root.join("nada"), root.join("big.bin")).unwrap();
    let generation = run.tree.generation();
    let (items, bytes) = run.undo(&record);
    for name in ["a", "c", "big.bin"] {
        assert_eq!(
            undone(&items, name),
            UndoOutcome::Failed {
                reason: UndoFailure::Occupied
            },
            "{name}"
        );
    }
    assert_eq!(bytes, 0);
    assert_eq!(fs::read(root.join("a")).unwrap().len(), 10);
    assert!(fs::read_dir(root.join("c")).unwrap().next().is_none());
    assert!(
        fs::symlink_metadata(root.join("big.bin"))
            .unwrap()
            .file_type()
            .is_symlink()
    );
    // They stay in the Trash, whole, and out of the tree.
    assert!(temp_root.join("papelera/a/1.txt").exists());
    assert!(temp_root.join("papelera/big.bin").exists());
    assert!(!run.tree.contains(a));
    assert_eq!(run.tree.generation(), generation);
    assert_eq!(run.tree.total_bytes(run.tree.root()), after);
}

#[test]
fn undo_reports_items_gone_from_the_trash_or_without_their_folder() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    write(&root.join("sub/dentro/1.txt"), 4 * KB);
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, inner, c) = (
        find(&run.tree, "a"),
        find(&run.tree, "sub/dentro"),
        find(&run.tree, "c"),
    );
    let c_bytes = run.tree.total_bytes(c);
    let (_, record) = run.execute_undoable(DeleteMode::Trash, &[a, inner, c]);
    let record = record.unwrap();
    // The Trash was emptied of `a`, and the folder `dentro` was in is gone.
    fs::remove_dir_all(temp_root.join("papelera/a")).unwrap();
    fs::remove_dir_all(root.join("sub")).unwrap();
    let (items, bytes) = run.undo(&record);
    assert_eq!(
        undone(&items, "a"),
        UndoOutcome::Failed {
            reason: UndoFailure::NotInTrash
        }
    );
    assert_eq!(
        undone(&items, "dentro"),
        UndoOutcome::Failed {
            reason: UndoFailure::ParentGone
        }
    );
    assert!(temp_root.join("papelera/dentro/1.txt").exists());
    // The rest goes on: c is back, on the disk and in the tree.
    assert_eq!(
        undone(&items, "c"),
        UndoOutcome::Restored { bytes: c_bytes }
    );
    assert_eq!(bytes, c_bytes);
    assert!(root.join("c/1.txt").exists());
    assert!(run.tree.contains(c) && !run.tree.contains(a));
}

#[test]
fn a_restore_error_of_the_system_is_reported_and_nothing_is_touched() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    let mut trash = FakeTrash::new(&temp_root.join("papelera"));
    trash.fail_restore.push(("a", RestoreError::InUse));
    trash
        .fail_restore
        .push(("c", RestoreError::Other("boom".to_owned())));
    let mut run = Run {
        tree: sample(&root),
        protector: &protector,
        trash: &trash,
    };
    let (a, c) = (find(&run.tree, "a"), find(&run.tree, "c"));
    let (_, record) = run.execute_undoable(DeleteMode::Trash, &[a, c]);
    let (items, _) = run.undo(&record.unwrap());
    assert_eq!(
        undone(&items, "a"),
        UndoOutcome::Failed {
            reason: UndoFailure::InUse
        }
    );
    assert_eq!(
        undone(&items, "c"),
        UndoOutcome::Failed {
            reason: UndoFailure::Failed {
                detail: "boom".to_owned()
            }
        }
    );
    assert!(temp_root.join("papelera/a/1.txt").exists());
    assert!(!root.join("a").exists());
}

#[test]
fn a_protected_path_refused_before_deleting_leaves_nothing_to_undo() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("protegida");
    write(&root.join("dentro/1.txt"), 4 * KB);
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let run = Run {
        tree: scan(&temp_root),
        protector: &protector,
        trash: &trash,
    };
    let inner = find(&run.tree, "protegida/dentro");
    assert!(matches!(
        run.plan(&[inner]),
        Err(PlanError::Protected { .. })
    ));
    // Refused before anything: no results, so no record, and nothing moved.
    assert!(trash.moved.lock().unwrap().is_empty());
    assert!(root.join("dentro/1.txt").exists());
}

#[test]
fn undo_codes_serialize_as_the_ui_expects() {
    let item = UndoneItem {
        node: NodeId::from_index(3),
        name: "Caches".to_owned(),
        path: "/Users/ana/Library/Caches".to_owned(),
        outcome: UndoOutcome::Failed {
            reason: UndoFailure::Occupied,
        },
    };
    assert_eq!(
        serde_json::to_value(&item).unwrap(),
        serde_json::json!({
            "node": 3, "name": "Caches", "path": "/Users/ana/Library/Caches",
            "outcome": { "status": "failed", "reason": { "code": "occupied" } }
        })
    );
    assert_eq!(
        serde_json::to_value(UndoOutcome::Restored { bytes: 5 }).unwrap(),
        serde_json::json!({ "status": "restored", "bytes": 5 })
    );
    assert_eq!(
        serde_json::to_value(UndoFailure::NotInTrash).unwrap(),
        serde_json::json!({ "code": "notInTrash" })
    );
}

// harden-permanent-delete · Folders that become links while deleting (D6)

use std::sync::atomic::Ordering;

use super::fake_fs::FakeFs;

/// A folder link at `link` to `target`: a symbolic link on macOS, a junction on Windows.
fn dir_link(link: &Path, target: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, link).unwrap();
    #[cfg(windows)]
    {
        let status = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(link)
            .arg(target)
            .output()
            .unwrap();
        assert!(status.status.success(), "{status:?}");
    }
}

/// One item as the plan would have left it, for the fake file system.
fn fake_item(path: &str, is_file: bool) -> PlanItem {
    let path = PathBuf::from(path);
    PlanItem {
        node: NodeId::from_index(1),
        name: path.file_name().unwrap().to_string_lossy().into_owned(),
        real_path: path.clone(),
        path,
        is_file,
        bytes: 10,
    }
}

/// Deletes `item` on the fake file system, with a Trash that must not be called.
fn fake_delete(
    fs: &FakeFs,
    protector: &Protector,
    mode: DeleteMode,
    item: PlanItem,
) -> (Outcome, Vec<PathBuf>) {
    let dir = tempfile::tempdir().unwrap();
    let trash = FakeTrash::new(&dir.path().join("papelera"));
    let ctx = Context {
        mode,
        protector,
        trash: &trash,
        fs,
        source: &*SOURCE,
        options: &OPTIONS,
    };
    let mut results = execute(&[item], ctx, |_, _, _| {});
    let moved = trash.moved.lock().unwrap().clone();
    (results.remove(0).0.outcome, moved)
}

#[test]
fn a_subfolder_that_becomes_a_link_while_deleting_is_deleted_as_a_link() {
    let fs = FakeFs::new();
    fs.file("/t/item/a.txt", 1)
        .file("/t/item/pkg/x.txt", 1)
        .file("/t/item/lib/deep/y.txt", 1)
        .file("/t/destino/1.txt", 1)
        .file("/t/destino/sub/2.txt", 1)
        // Right after a folder is listed, one of its subfolders becomes a link.
        .swap_after_listing("/t/item", "pkg", "/t/destino")
        .swap_after_listing("/t/item/lib", "deep", "/t/destino");
    let removal = remove_permanently(&fs, Path::new("/t/item"), false);
    assert_eq!(removal, Removal::default());
    assert!(!fs.exists("/t/item"));
    assert_eq!(
        fs.files_under("/t/destino"),
        2,
        "the target is never touched"
    );
    // The folders that were moved away were not inside the item any more.
    assert_eq!(fs.files_under("/apartado"), 2);
}

#[test]
fn another_volume_inside_is_left_alone() {
    let fs = FakeFs::new();
    fs.file("/t/item/a.txt", 1)
        .volume("/t/item/usb", 7)
        .file("/t/item/usb/foto.jpg", 1)
        .mount("/t/item/unidad");
    let removal = remove_permanently(&fs, Path::new("/t/item"), false);
    assert_eq!(removal.error_count, 2);
    assert!(
        removal
            .errors
            .iter()
            .all(|e| e.reason == DeleteFailure::OtherVolume)
    );
    let mut paths: Vec<&str> = removal.errors.iter().map(|e| e.path.as_str()).collect();
    paths.sort_unstable();
    assert!(
        paths[0].ends_with("unidad") && paths[1].ends_with("usb"),
        "{paths:?}"
    );
    assert!(fs.exists("/t/item/usb/foto.jpg") && fs.exists("/t/item/unidad"));
    assert!(!fs.exists("/t/item/a.txt"));
}

#[test]
fn every_error_is_counted_and_the_first_ones_kept() {
    let fs = FakeFs::new();
    for i in 0..25 {
        let path = format!("/t/item/d/f{i:02}");
        fs.file(&path, 1).stuck(&path);
    }
    fs.file("/t/item/libre.txt", 1);
    let removal = remove_permanently(&fs, Path::new("/t/item"), false);
    assert_eq!(removal.error_count, 25);
    assert_eq!(removal.errors.len(), MAX_ERRORS);
    assert!(
        removal
            .errors
            .iter()
            .all(|e| e.reason == DeleteFailure::PermissionDenied)
    );
    assert!(!fs.exists("/t/item/libre.txt"));
    assert_eq!(fs.files_under("/t/item"), 25);
}

#[test]
fn a_folder_above_that_became_a_link_after_the_plan_fails_as_changed() {
    for mode in [DeleteMode::Permanent, DeleteMode::Trash] {
        let fs = FakeFs::new();
        fs.file("/t/a/b/cache/1.bin", 1)
            .file("/t/otro/cache/1.bin", 1);
        let item = fake_item("/t/a/b/cache", false);
        // After the plan, `b` becomes a link to another folder that also has `cache`.
        fs.swap_now("/t/a/b", "/t/otro");
        let protector = Protector::only(Os::current(), &[]);
        let (outcome, moved) = fake_delete(&fs, &protector, mode, item);
        assert_eq!(
            outcome,
            Outcome::Failed {
                reason: DeleteFailure::Changed
            },
            "{mode:?}"
        );
        assert_eq!(fs.files_under("/t/otro/cache"), 1, "{mode:?}");
        assert_eq!(
            fs.files_under("/apartado"),
            1,
            "{mode:?}: the original is intact"
        );
        assert!(moved.is_empty(), "{mode:?}: nothing went to the Trash");
    }
}

#[test]
fn a_protected_real_location_is_refused_once_opened() {
    // The tree saw `x` as a folder; now it leads to a protected one.
    let fs = FakeFs::new();
    fs.file("/t/protegida/cache/secreto", 1)
        .link("/t/x", "/t/protegida");
    let protector = Protector::only(Os::current(), &[Path::new("/t/protegida")]);
    for mode in [DeleteMode::Permanent, DeleteMode::Trash] {
        let (outcome, moved) = fake_delete(&fs, &protector, mode, fake_item("/t/x/cache", false));
        assert!(
            matches!(
                outcome,
                Outcome::Failed {
                    reason: DeleteFailure::Protected { .. }
                }
            ),
            "{mode:?}: {outcome:?}"
        );
        assert_eq!(moved, Vec::<PathBuf>::new());
    }
    assert!(fs.exists("/t/protegida/cache/secreto"));
}

#[test]
fn names_ending_in_a_dot_or_a_space_never_go_to_the_recycle_bin() {
    assert!(trash_mangles_name(Os::Windows, OsStr::new("cache.")));
    assert!(trash_mangles_name(Os::Windows, OsStr::new("cache ")));
    assert!(!trash_mangles_name(Os::Windows, OsStr::new("cache")));
    assert!(!trash_mangles_name(Os::Windows, OsStr::new("ca.che")));
    assert!(!trash_mangles_name(Os::MacOs, OsStr::new("cache.")));

    let fs = FakeFs::new();
    fs.file("/t/d/cache./1.bin", 1).file("/t/d/cache/2.bin", 1);
    let windows = Protector::only(Os::Windows, &[]);
    let (outcome, moved) = fake_delete(
        &fs,
        &windows,
        DeleteMode::Trash,
        fake_item("/t/d/cache.", false),
    );
    assert_eq!(
        outcome,
        Outcome::Failed {
            reason: DeleteFailure::NoTrash
        }
    );
    assert_eq!(moved, Vec::<PathBuf>::new());
    assert!(fs.exists("/t/d/cache./1.bin") && fs.exists("/t/d/cache/2.bin"));
    // For good it goes, and its neighbour stays.
    let (outcome, _) = fake_delete(
        &fs,
        &windows,
        DeleteMode::Permanent,
        fake_item("/t/d/cache.", false),
    );
    assert_eq!(outcome, Outcome::Deleted { bytes: 10 });
    assert!(!fs.exists("/t/d/cache.") && fs.exists("/t/d/cache/2.bin"));
}

#[test]
fn a_folder_above_that_became_a_link_on_the_disk_fails_as_changed() {
    for mode in [DeleteMode::Permanent, DeleteMode::Trash] {
        let (_dir, temp_root, protector) = temp();
        let root = temp_root.join("analizada");
        write(&root.join("a/b/cache/1.bin"), KB);
        write(&temp_root.join("otro/cache/1.bin"), KB);
        let trash = FakeTrash::new(&temp_root.join("papelera"));
        let run = Run {
            tree: scan(&root),
            protector: &protector,
            trash: &trash,
        };
        let items = run.plan(&[find(&run.tree, "a/b/cache")]).unwrap();
        fs::rename(root.join("a/b"), temp_root.join("b-antes")).unwrap();
        dir_link(&root.join("a/b"), &temp_root.join("otro"));
        let results = execute(&items, run.ctx(mode), |_, _, _| {});
        assert_eq!(
            results[0].0.outcome,
            Outcome::Failed {
                reason: DeleteFailure::Changed
            },
            "{mode:?}"
        );
        assert!(temp_root.join("otro/cache/1.bin").exists(), "{mode:?}");
        assert!(temp_root.join("b-antes/cache/1.bin").exists(), "{mode:?}");
        assert!(trash.moved.lock().unwrap().is_empty());
    }
}

/// The real file system, with something done on the disk right before each folder is opened.
struct HookFs {
    before_open: Box<dyn Fn(&OsStr) + Send + Sync>,
}

impl NoFollowFs for HookFs {
    type Dir = <OsDeleteFs as NoFollowFs>::Dir;

    fn open_dir(&self, path: &Path) -> io::Result<Self::Dir> {
        OsDeleteFs.open_dir(path)
    }
    fn open_dir_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<Opened<Self::Dir>> {
        (self.before_open)(name);
        OsDeleteFs.open_dir_at(dir, name)
    }
    fn kind_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<AtKind> {
        OsDeleteFs.kind_at(dir, name)
    }
    fn list(&self, dir: &Self::Dir, out: &mut Vec<AtEntry>) -> io::Result<()> {
        OsDeleteFs.list(dir, out)
    }
    fn remove_file_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()> {
        OsDeleteFs.remove_file_at(dir, name)
    }
    fn remove_dir_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()> {
        OsDeleteFs.remove_dir_at(dir, name)
    }
    fn remove_link_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()> {
        OsDeleteFs.remove_link_at(dir, name)
    }
    fn volume(&self, dir: &Self::Dir) -> io::Result<u64> {
        OsDeleteFs.volume(dir)
    }
    fn real_path(&self, dir: &Self::Dir) -> io::Result<PathBuf> {
        OsDeleteFs.real_path(dir)
    }
}

#[test]
fn a_subfolder_replaced_by_a_link_on_the_disk_while_deleting_keeps_its_target() {
    let (_dir, root, _) = temp();
    write(&root.join("item/a.txt"), KB);
    write(&root.join("item/pkg/x.txt"), KB);
    write(&root.join("destino/1.txt"), KB);
    write(&root.join("destino/sub/2.txt"), KB);
    let swapped = std::sync::Arc::new(AtomicBool::new(false));
    let (pkg, aside, target) = (
        root.join("item/pkg"),
        root.join("apartado"),
        root.join("destino"),
    );
    let flag = std::sync::Arc::clone(&swapped);
    let fs = HookFs {
        before_open: Box::new(move |name| {
            // After `item` was listed and right before `pkg` is opened.
            if name == "pkg" && !flag.swap(true, Ordering::SeqCst) {
                fs::rename(&pkg, &aside).unwrap();
                dir_link(&pkg, &target);
            }
        }),
    };
    let removal = remove_permanently(&fs, &root.join("item"), false);
    assert!(swapped.load(Ordering::SeqCst), "the swap happened");
    assert_eq!(removal, Removal::default());
    assert!(!root.join("item").exists());
    assert!(root.join("destino/1.txt").exists() && root.join("destino/sub/2.txt").exists());
    assert!(root.join("apartado/x.txt").exists());
}

#[cfg(windows)]
#[test]
fn a_name_ending_in_a_dot_is_deleted_without_touching_its_neighbour() {
    let (_dir, temp_root, protector) = temp();
    // `temp` gives a `\\?\` path, so Win32 keeps the final dot.
    let root = temp_root.join("analizada");
    write(&root.join("cache./1.bin"), KB);
    write(&root.join("cache/2.bin"), KB);
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: scan(&root),
        protector: &protector,
        trash: &trash,
    };
    let dotted = find(&run.tree, "cache.");
    let items = run.execute(DeleteMode::Trash, &[dotted]);
    assert_eq!(
        outcome(&items, "cache."),
        Outcome::Failed {
            reason: DeleteFailure::NoTrash
        }
    );
    assert!(trash.moved.lock().unwrap().is_empty());
    let items = run.execute(DeleteMode::Permanent, &[dotted]);
    assert!(matches!(outcome(&items, "cache."), Outcome::Deleted { .. }));
    assert!(!root.join("cache.").exists());
    assert!(root.join("cache/2.bin").exists());
}

#[test]
fn undo_never_restores_through_a_folder_that_became_a_link() {
    let (_dir, temp_root, protector) = temp();
    let root = temp_root.join("analizada");
    write(&root.join("a/Caches/1.txt"), 4 * KB);
    write(&root.join("c/1.txt"), 4 * KB);
    fs::create_dir_all(temp_root.join("otro")).unwrap();
    let trash = FakeTrash::new(&temp_root.join("papelera"));
    let mut run = Run {
        tree: scan(&root),
        protector: &protector,
        trash: &trash,
    };
    let (caches, c) = (find(&run.tree, "a/Caches"), find(&run.tree, "c"));
    let c_bytes = run.tree.total_bytes(c);
    let (_, record) = run.execute_undoable(DeleteMode::Trash, &[caches, c]);
    let record = record.unwrap();
    // `a` now leads to another folder.
    fs::rename(root.join("a"), temp_root.join("a-antes")).unwrap();
    dir_link(&root.join("a"), &temp_root.join("otro"));
    let (items, bytes) = run.undo(&record);
    assert_eq!(
        undone(&items, "Caches"),
        UndoOutcome::Failed {
            reason: UndoFailure::ParentGone
        }
    );
    assert!(
        fs::read_dir(temp_root.join("otro"))
            .unwrap()
            .next()
            .is_none(),
        "nothing written where the link points"
    );
    assert!(temp_root.join("papelera/Caches/1.txt").exists());
    assert_eq!(
        undone(&items, "c"),
        UndoOutcome::Restored { bytes: c_bytes }
    );
    assert_eq!(bytes, c_bytes);
}
