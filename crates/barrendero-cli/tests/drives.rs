use std::process::Command;

#[test]
fn drives_lists_the_boot_drive_first() {
    let output = Command::new(env!("CARGO_BIN_EXE_barrendero-cli"))
        .arg("drives")
        .output()
        .expect("failed to run barrendero-cli");
    assert!(output.status.success(), "{output:?}");

    let stdout = String::from_utf8(output.stdout).unwrap();
    let first = stdout.lines().next().expect("at least one drive");
    assert!(
        first.starts_with("* "),
        "boot drive marked and first: {stdout}"
    );
    assert!(first.contains("GB total"), "{stdout}");
}

#[test]
fn drives_raw_prints_the_mount_table() {
    let output = Command::new(env!("CARGO_BIN_EXE_barrendero-cli"))
        .args(["drives", "--raw"])
        .output()
        .expect("failed to run barrendero-cli");
    assert!(output.status.success(), "{output:?}");
    assert!(
        String::from_utf8(output.stdout)
            .unwrap()
            .contains("MountEntry")
    );
}
