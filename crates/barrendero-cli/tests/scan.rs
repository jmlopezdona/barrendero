use std::fs;
use std::process::Command;

fn cli(args: &[&str]) -> (bool, String) {
    let output = Command::new(env!("CARGO_BIN_EXE_barrendero-cli"))
        .args(args)
        .output()
        .expect("failed to run barrendero-cli");
    (
        output.status.success(),
        String::from_utf8(output.stdout).unwrap(),
    )
}

#[test]
fn scan_prints_the_summary_largest_folders_and_large_files() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("videos")).unwrap();
    let data: Vec<u8> = (0..2_000_000u32).map(|i| (i % 251) as u8).collect();
    fs::write(dir.path().join("videos/clip.mov"), &data).unwrap();
    fs::write(dir.path().join("notes.txt"), b"hola").unwrap();

    let path = dir.path().to_str().unwrap();
    let (ok, stdout) = cli(&["scan", path, "--threshold", "1000000"]);
    assert!(ok, "{stdout}");
    assert!(stdout.contains("Total "), "{stdout}");
    assert!(stdout.contains("in 2 files and 1 folders"), "{stdout}");
    assert!(stdout.contains("  videos"), "{stdout}");
    assert!(stdout.contains("Large files (≥ 0.0 GB): 1"), "{stdout}");
    assert!(stdout.contains("clip.mov"), "{stdout}");
    assert!(stdout.contains("Unreadable folders: 0"), "{stdout}");
    assert!(!stdout.contains("INCOMPLETE"), "{stdout}");
}

#[test]
fn scan_of_a_missing_folder_fails() {
    let dir = tempfile::tempdir().unwrap();
    let missing = dir.path().join("missing");
    let (ok, _) = cli(&["scan", missing.to_str().unwrap()]);
    assert!(!ok);
}

#[test]
fn bench_tree_reports_the_memory() {
    let (ok, stdout) = cli(&["bench", "tree", "--nodes", "10000"]);
    assert!(ok, "{stdout}");
    assert!(stdout.contains("10000 nodes"), "{stdout}");
    assert!(stdout.contains("RNF-3"), "{stdout}");
    assert!(stdout.contains("OK"), "{stdout}");
}
