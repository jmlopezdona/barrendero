//! Scans real folders: temporary ones created by each test (`tempfile`), and the crate's own
//! folder, read-only. Nothing outside the temporary folders is ever written.

use std::fs;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::time::SystemTime;

use barrendero_core::scanner::{self, NoProgress, ScanOptions};
use barrendero_core::tree::{Flags, NodeId, Tree};

fn scan(root: &Path) -> Tree {
    scanner::scan(
        root,
        &ScanOptions::default(),
        &NoProgress,
        &AtomicBool::new(false),
    )
    .expect("scan")
}

fn find(tree: &Tree, relative: &str) -> Option<NodeId> {
    let mut current = tree.root();
    for name in relative.split('/').filter(|n| !n.is_empty()) {
        current = tree.children(current).find(|&c| tree.name(c) == name)?;
    }
    Some(current)
}

fn write_file(path: &Path, bytes: usize) {
    // Not all zeros, so that no file system can store it compressed or sparse.
    let data: Vec<u8> = (0..bytes)
        .map(|i| u8::try_from(i % 251).unwrap() ^ 0x5a)
        .collect();
    fs::write(path, data).unwrap();
}

#[test]
fn scans_the_crate_folder_read_only() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let tree = scan(root);
    let src = find(&tree, "src").expect("src folder");
    assert!(find(&tree, "src/scanner").is_some());
    assert!(tree.node(src).files >= 3);
    assert!(tree.node(tree.root()).total_bytes > 0);
    assert_eq!(tree.unreadable(), &[] as &[NodeId]);
    assert!(tree.is_complete());
}

#[test]
fn counts_allocated_blocks_not_logical_size() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(dir.path().join("one.txt"), b"x").unwrap();
    let tree = scan(dir.path());
    let total = tree.node(tree.root()).total_bytes;
    if cfg!(target_os = "macos") {
        // APFS allocates whole 4 KB blocks.
        assert!(total >= 4096 && total.is_multiple_of(512), "{total}");
    } else {
        // NTFS keeps tiny files inside the MFT record and reports the resident size rounded
        // to 8 bytes (8 here), not a cluster.
        assert!(total < 4096, "{total}");
    }
}

#[cfg(target_os = "macos")]
#[test]
fn sparse_file_counts_only_what_is_written() {
    use std::io::{Seek, SeekFrom, Write};

    let dir = tempfile::tempdir().unwrap();
    let mut file = fs::File::create(dir.path().join("sparse.bin")).unwrap();
    file.set_len(1_000_000_000).unwrap();
    file.seek(SeekFrom::Start(0)).unwrap();
    file.write_all(&[1u8; 4096]).unwrap();
    drop(file);
    let tree = scan(dir.path());
    let total = tree.node(tree.root()).total_bytes;
    assert!(total < 1_000_000, "{total}");
    assert!(find(&tree, "sparse.bin").is_none(), "not a large file");
}

#[test]
fn hard_links_count_once() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("a")).unwrap();
    fs::create_dir(dir.path().join("b")).unwrap();
    write_file(&dir.path().join("a/datos.bin"), 1_000_000);
    fs::hard_link(
        dir.path().join("a/datos.bin"),
        dir.path().join("b/datos.bin"),
    )
    .unwrap();

    let tree = scan(dir.path());
    let root = tree.node(tree.root());
    assert_eq!(root.files, 1);
    assert!(
        (1_000_000..1_100_000).contains(&root.total_bytes),
        "{}",
        root.total_bytes
    );
    let a = tree.node(find(&tree, "a").unwrap()).total_bytes;
    let b = tree.node(find(&tree, "b").unwrap()).total_bytes;
    assert_eq!(a + b, root.total_bytes);
}

#[test]
fn links_to_folders_are_not_followed() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("real")).unwrap();
    write_file(&dir.path().join("real/f.bin"), 100_000);
    #[cfg(unix)]
    std::os::unix::fs::symlink(dir.path().join("real"), dir.path().join("link")).unwrap();
    #[cfg(windows)]
    if std::os::windows::fs::symlink_dir(dir.path().join("real"), dir.path().join("link")).is_err()
    {
        eprintln!("skipped: creating symbolic links needs Developer Mode or elevation");
        return;
    }

    let tree = scan(dir.path());
    assert!(find(&tree, "link").is_none());
    let real = tree.node(find(&tree, "real").unwrap()).total_bytes;
    assert_eq!(tree.node(tree.root()).total_bytes, real);
    assert_eq!(tree.node(tree.root()).files, 1);
}

#[cfg(unix)]
#[test]
fn unreadable_folder_is_flagged_and_the_scan_goes_on() {
    use std::os::unix::fs::PermissionsExt;

    use barrendero_core::tree::UnreadableReason;

    let dir = tempfile::tempdir().unwrap();
    let locked = dir.path().join("locked");
    fs::create_dir(&locked).unwrap();
    write_file(&locked.join("secret.bin"), 10_000);
    write_file(&dir.path().join("open.bin"), 10_000);
    fs::set_permissions(&locked, fs::Permissions::from_mode(0o000)).unwrap();

    let tree = scan(dir.path());
    // Restore the permissions so that the temporary folder can be removed.
    fs::set_permissions(&locked, fs::Permissions::from_mode(0o755)).unwrap();

    let node = find(&tree, "locked").unwrap();
    assert!(tree.node(node).flags.contains(Flags::UNREADABLE));
    assert_eq!(tree.unreadable(), [node]);
    // `chmod 000` gives EACCES: the permissions deny access, not the system (RF-SCN-7).
    assert_eq!(tree.unreadable_reason(node), Some(UnreadableReason::Denied));
    assert_eq!(tree.node(node).total_bytes, 0);
    assert_eq!(tree.node(tree.root()).files, 1);
}

#[cfg(windows)]
#[test]
fn names_that_are_not_unicode_are_flagged() {
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;

    // NTFS accepts unpaired surrogates (APFS rejects names that are not valid UTF-8, so this
    // case cannot happen on macOS).
    let dir = tempfile::tempdir().unwrap();
    let name = OsString::from_wide(&[0xD800, u16::from(b'x')]);
    fs::create_dir(dir.path().join(&name)).unwrap();
    let tree = scan(dir.path());
    let node = tree.children(tree.root()).next().unwrap();
    assert!(tree.node(node).flags.contains(Flags::LOSSY_NAME));
}

#[test]
fn scanning_changes_nothing() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("a/b")).unwrap();
    write_file(&dir.path().join("a/one.bin"), 5_000);
    write_file(&dir.path().join("a/b/two.bin"), 7_000);

    let snapshot = |root: &Path| -> Vec<(String, Vec<u8>, SystemTime)> {
        let mut files = Vec::new();
        let mut stack = vec![root.to_path_buf()];
        while let Some(path) = stack.pop() {
            for entry in fs::read_dir(&path).unwrap() {
                let entry = entry.unwrap();
                // Not `entry.metadata()`: on Windows it comes from the parent's directory
                // index, whose times NTFS updates lazily.
                let metadata = fs::symlink_metadata(entry.path()).unwrap();
                if metadata.is_dir() {
                    stack.push(entry.path());
                }
                let content = if metadata.is_file() {
                    fs::read(entry.path()).unwrap()
                } else {
                    Vec::new()
                };
                files.push((
                    entry.path().display().to_string(),
                    content,
                    metadata.modified().unwrap(),
                ));
            }
        }
        files.sort();
        files
    };

    let before = snapshot(dir.path());
    scan(dir.path());
    assert_eq!(snapshot(dir.path()), before);
}

#[cfg(windows)]
#[test]
#[ignore = "runs compact.exe; run by hand on Windows: cargo test -p barrendero-core --test scan -- --ignored"]
fn ntfs_compressed_file_counts_its_compressed_size() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("big.txt");
    fs::write(&path, "barrendero ".repeat(10_000_000)).unwrap(); // 110 MB, very compressible
    let status = std::process::Command::new("compact")
        .arg("/c")
        .arg(&path)
        .output()
        .unwrap()
        .status;
    assert!(status.success());
    let tree = scan(dir.path());
    let total = tree.node(tree.root()).total_bytes;
    assert!(total < 110_000_000 / 2, "{total}");
}
