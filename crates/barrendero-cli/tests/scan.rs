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
    // The temporary folder is Documents on macOS and Caches on Windows (`AppData\Local\Temp`).
    assert!(stdout.contains("  videos"), "{stdout}");
    assert!(stdout.contains("media  clip.mov (file)"), "{stdout}");
    assert!(stdout.contains("Large files (≥ 0.0 GB): 1"), "{stdout}");
    assert!(stdout.contains("clip.mov"), "{stdout}");
    assert!(stdout.contains("Unreadable folders: 0"), "{stdout}");
    assert!(!stdout.contains("INCOMPLETE"), "{stdout}");
}

#[test]
fn scan_prints_the_kind_of_every_folder() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("web/node_modules/react")).unwrap();
    fs::write(
        dir.path().join("web/node_modules/react/index.js"),
        vec![0u8; 50_000],
    )
    .unwrap();
    fs::write(dir.path().join("web/index.html"), b"<html>").unwrap();

    let path = dir.path().to_str().unwrap();
    let (ok, stdout) = cli(&["scan", path, "--depth", "3"]);
    assert!(ok, "{stdout}");
    assert!(stdout.contains("Kind of the root: "), "{stdout}");
    let line = |name: &str| {
        stdout
            .lines()
            .find(|line| line.trim_end().ends_with(name))
            .unwrap_or_else(|| panic!("no line for {name}: {stdout}"))
            .to_owned()
    };
    assert!(line(" node_modules").contains(" dev "), "{stdout}");
    assert!(line(" react").contains(" dev "), "{stdout}");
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

#[test]
fn bench_view_reports_the_three_medians() {
    let (ok, stdout) = cli(&["bench", "view", "--nodes", "20000", "--big", "5000"]);
    assert!(ok, "{stdout}");
    for label in [
        "View at root",
        "View at mid depth",
        "View at big folder",
        "Remove the smallest child of the big folder",
        "Remove a deep folder",
        "View at root after deletions",
    ] {
        assert!(stdout.contains(label), "{stdout}");
    }
    assert_eq!(stdout.matches("RNF-2").count(), 5, "{stdout}");
    assert!(!stdout.contains("FAILED"), "{stdout}");
}

/// add-folder-deletion: the demo deletes only inside its own temporary folder, refuses the
/// scanned root, gives a partial deletion and removes the folder at the end. Only the permanent
/// mode: the Trash one fills the user's real Trash, so it is checked by hand.
#[test]
fn delete_demo_for_good_stays_in_its_temporary_folder() {
    let (ok, stdout) = cli(&["delete-demo", "--mode", "permanent"]);
    assert!(ok, "{stdout}");
    assert!(
        stdout.contains("Borrar la raíz analizada: rechazado"),
        "{stdout}"
    );
    assert!(
        stdout.contains("barrendero-demo-cache → borrado"),
        "{stdout}"
    );
    assert!(
        stdout.contains("barrendero-demo-bloqueada → parcial"),
        "{stdout}"
    );
    let folder = stdout
        .lines()
        .find_map(|line| line.strip_prefix("Carpeta de la demostración: "))
        .unwrap();
    assert!(folder.contains("barrendero-demo-"), "{folder}");
    assert!(
        !std::path::Path::new(folder).exists(),
        "{folder} was left behind"
    );
}
