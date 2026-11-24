use std::process::Command;

#[test]
fn version_prints_name_version_and_platform() {
    let output = Command::new(env!("CARGO_BIN_EXE_barrendero-cli"))
        .arg("version")
        .output()
        .expect("failed to run barrendero-cli");
    assert!(output.status.success());

    let stdout = String::from_utf8(output.stdout).unwrap();
    let expected = format!(
        "Barrendero {} ({}/{})\n",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS,
        std::env::consts::ARCH
    );
    assert_eq!(stdout, expected);
}
