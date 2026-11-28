//! `ai-digest` on a temporary folder: what would be sent, without network or Claude Code.

use std::fs;
use std::process::Command;

#[test]
fn ai_digest_prints_the_json_without_contents() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("proyecto");
    fs::create_dir_all(root.join("node_modules/a")).unwrap();
    fs::write(
        root.join("node_modules/a/index.js"),
        "SECRET-CONTENT-123".repeat(1_000),
    )
    .unwrap();
    fs::create_dir_all(root.join("src")).unwrap();
    fs::write(root.join("src/main.rs"), "fn main() {}").unwrap();

    let output = Command::new(env!("CARGO_BIN_EXE_barrendero-cli"))
        .args(["ai-digest", "--json"])
        .arg(&root)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let text = String::from_utf8(output.stdout).unwrap();
    let digest: serde_json::Value = serde_json::from_str(&text).unwrap();
    let names: Vec<&str> = digest["tree"]["children"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["name"].as_str().unwrap())
        .collect();
    assert_eq!(names, ["node_modules", "src"]);
    assert!(digest["focus"]["bytes"].as_u64().unwrap() > 0);
    // RF-AI-2: never the contents of a file.
    assert!(!text.contains("SECRET-CONTENT"));
}

#[test]
fn ai_digest_summary_says_nothing_was_sent() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("a")).unwrap();
    let output = Command::new(env!("CARGO_BIN_EXE_barrendero-cli"))
        .arg("ai-digest")
        .arg(dir.path())
        .output()
        .unwrap();
    assert!(output.status.success());
    assert!(String::from_utf8_lossy(&output.stdout).contains("nothing was sent"));
}
