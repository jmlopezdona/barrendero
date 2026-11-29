//! Running Claude Code (design D1–D3): where it is on this machine, one query with a time limit
//! and a way to cancel it, and its status without using the subscription. Shared by the app and
//! the CLI. The arguments, the input and how the output is read are in the pure modules next to
//! this one; here only the process is started, waited for and stopped.
//!
//! Nothing it reads is unbounded (harden-ai-explain D4): at most [`MAX_OUTPUT_BYTES`] of a query
//! and [`MAX_QUICK_OUTPUT_BYTES`] of `--version` or `auth status`. Each query runs in a folder of
//! its own with a random name, created for it and removed however it ends (D3).

use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;

use super::command::{AUTH_STATUS_ARGS, ClaudeCall, REMOVED_ENV, VERSION_ARGS};
use super::locate::LocateEnv;
use super::outcome::{AuthStatus, MIN_VERSION, parse_auth_status, parse_version};

/// What Settings shows about Claude Code, obtained without using the subscription
/// (`claude --version` and `claude auth status`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum AiStatus {
    /// Claude Code was not found where it can be (design D2).
    NotInstalled,
    /// Found and signed in. `subscription` is the plan Claude Code says (`max`, `pro`…).
    Ready {
        version: String,
        subscription: Option<String>,
    },
    /// Found, but not signed in.
    NotLoggedIn { version: String },
    /// Found, but its answer was not understood (or it is older than the oldest supported).
    Unknown {
        version: Option<String>,
        detail: String,
    },
}

/// The system as [`locate`](super::locate) sees it.
#[derive(Debug, Clone, Copy, Default)]
pub struct SystemEnv;

impl LocateEnv for SystemEnv {
    fn var(&self, key: &str) -> Option<String> {
        std::env::var(key).ok().filter(|v| !v.is_empty())
    }

    fn is_executable(&self, path: &str) -> bool {
        let Ok(meta) = fs::metadata(path) else {
            return false;
        };
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            meta.is_file() && meta.permissions().mode() & 0o111 != 0
        }
        #[cfg(not(unix))]
        {
            meta.is_file()
        }
    }

    fn login_shell_lookup(&self) -> Option<String> {
        let shell = self.var("SHELL").unwrap_or_else(|| "/bin/zsh".to_owned());
        let args = ["-l", "-c", "command -v claude"].map(str::to_owned);
        quick(&shell, &args, Duration::from_secs(3)).map(|(_, out)| out)
    }
}

/// The most of a query's output that is read: a real answer is under 20 KB.
pub const MAX_OUTPUT_BYTES: usize = 4 * 1024 * 1024;

/// The most of the output of `--version`, `auth status` or the login shell that is read.
pub const MAX_QUICK_OUTPUT_BYTES: usize = 64 * 1024;

/// How a run of Claude Code ended.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RunEnd {
    Output(String),
    NotStarted(String),
    Timeout,
    Cancelled,
    /// It wrote more than [`MAX_OUTPUT_BYTES`]: it was stopped and the rest was not read. The
    /// app takes it as a bad answer.
    TooLarge,
}

/// A folder of its own in the system's temporary folder, for one run: a random name, created
/// anew (never one that already existed), only the user's on macOS, and removed when dropped.
fn work_dir() -> std::io::Result<tempfile::TempDir> {
    work_dir_in(&std::env::temp_dir())
}

fn work_dir_in(parent: &Path) -> std::io::Result<tempfile::TempDir> {
    tempfile::Builder::new()
        .prefix("barrendero-ai-")
        .tempdir_in(parent)
}

/// `%SystemRoot%\System32\<program>` (`C:\Windows` without the variable), so that a program of
/// Windows is never looked for in the `PATH` or the working folder (harden-ai-explain D5). Built
/// with `\` whatever system the tests run on.
pub fn system32(system_root: Option<&str>, program: &str) -> PathBuf {
    PathBuf::from(format!(r"{}\System32\{program}", windows_dir(system_root)))
}

/// `%SystemRoot%\<program>`, as [`system32`].
pub fn in_windows_dir(system_root: Option<&str>, program: &str) -> PathBuf {
    PathBuf::from(format!(r"{}\{program}", windows_dir(system_root)))
}

/// `%SystemRoot%` without a trailing `\`; `C:\Windows` without the variable or with an empty
/// one.
fn windows_dir(system_root: Option<&str>) -> &str {
    system_root
        .map(|root| root.trim().trim_end_matches(['\\', '/']))
        .filter(|root| !root.is_empty())
        .unwrap_or(r"C:\Windows")
}

/// Reads at most `max` bytes of `out` on a thread of its own; past `max`, it stops reading and
/// sets `over`. The text read, lossy if it is not UTF-8.
fn read_capped(
    out: impl Read + Send + 'static,
    max: usize,
    over: Arc<AtomicBool>,
) -> thread::JoinHandle<String> {
    thread::spawn(move || {
        let mut bytes = Vec::new();
        let limit = u64::try_from(max).unwrap_or(u64::MAX).saturating_add(1);
        let _ = out.take(limit).read_to_end(&mut bytes);
        if bytes.len() > max {
            over.store(true, Ordering::SeqCst);
            bytes.truncate(max);
        }
        String::from_utf8_lossy(&bytes).into_owned()
    })
}

fn command(program: &str, args: &[String]) -> Command {
    let mut cmd = Command::new(program);
    cmd.args(args);
    for key in REMOVED_ENV {
        cmd.env_remove(key);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // No console window over the app.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Stops `child` and, on Windows, what it started (npm's `claude.cmd` starts `node`).
fn kill_tree(child: &mut Child) {
    #[cfg(windows)]
    {
        let root = std::env::var("SystemRoot").ok();
        let taskkill = system32(root.as_deref(), "taskkill.exe");
        let _ = command(
            &taskkill.to_string_lossy(),
            &["/T", "/F", "/PID", &child.id().to_string()].map(str::to_owned),
        )
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

/// Runs `program` with `args` and no input, for at most `timeout`: whether it succeeded and its
/// standard output. `None` if it could not start or took too long. An output longer than
/// [`MAX_QUICK_OUTPUT_BYTES`] stops it and counts as a failure with no output.
pub fn quick(program: &str, args: &[String], timeout: Duration) -> Option<(bool, String)> {
    quick_capped(program, args, timeout, MAX_QUICK_OUTPUT_BYTES)
}

fn quick_capped(
    program: &str,
    args: &[String],
    timeout: Duration,
    max: usize,
) -> Option<(bool, String)> {
    let mut child = command(program, args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let over = Arc::new(AtomicBool::new(false));
    let reader = read_capped(child.stdout.take()?, max, Arc::clone(&over));
    let start = Instant::now();
    let status = loop {
        if over.load(Ordering::SeqCst) {
            kill_tree(&mut child);
            let _ = reader.join();
            return Some((false, String::new()));
        }
        if let Ok(Some(status)) = child.try_wait() {
            break status;
        }
        if start.elapsed() >= timeout {
            kill_tree(&mut child);
            return None;
        }
        thread::sleep(Duration::from_millis(20));
    };
    let text = reader.join().unwrap_or_default();
    if over.load(Ordering::SeqCst) {
        return Some((false, String::new()));
    }
    Some((status.success(), text))
}

/// Runs one query of Claude Code (design D1) in a temporary folder of its own, sending the
/// seconds elapsed to `tick`, and stopping it on `cancel` or after `timeout`.
pub fn run_claude(
    program: &str,
    call: &ClaudeCall,
    timeout: Duration,
    cancel: &AtomicBool,
    tick: &dyn Fn(u32),
) -> RunEnd {
    let dir = match work_dir() {
        Ok(dir) => dir,
        Err(error) => return RunEnd::NotStarted(error.to_string()),
    };
    // `dir` is removed when dropped, however the run ends.
    run_in(
        dir.path(),
        program,
        call,
        timeout,
        cancel,
        tick,
        MAX_OUTPUT_BYTES,
    )
}

fn run_in(
    dir: &Path,
    program: &str,
    call: &ClaudeCall,
    timeout: Duration,
    cancel: &AtomicBool,
    tick: &dyn Fn(u32),
    max_output: usize,
) -> RunEnd {
    for (name, contents) in &call.files {
        if let Err(error) = fs::write(dir.join(name), contents) {
            return RunEnd::NotStarted(error.to_string());
        }
    }
    let spawned = command(program, &call.args)
        .current_dir(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn();
    let mut child = match spawned {
        Ok(child) => child,
        Err(error) => return RunEnd::NotStarted(error.to_string()),
    };
    if let Some(mut stdin) = child.stdin.take() {
        let input = call.stdin.clone();
        // Closing it (at the end of the thread) tells Claude Code the message is complete.
        thread::spawn(move || {
            let _ = stdin.write_all(input.as_bytes());
        });
    }
    let over = Arc::new(AtomicBool::new(false));
    let reader = child
        .stdout
        .take()
        .map(|out| read_capped(out, max_output, Arc::clone(&over)));
    let start = Instant::now();
    let mut last = 0;
    loop {
        if over.load(Ordering::SeqCst) {
            kill_tree(&mut child);
            return RunEnd::TooLarge;
        }
        match child.try_wait() {
            Ok(Some(_)) | Err(_) => break,
            Ok(None) => {}
        }
        if cancel.load(Ordering::SeqCst) {
            kill_tree(&mut child);
            return RunEnd::Cancelled;
        }
        if start.elapsed() >= timeout {
            kill_tree(&mut child);
            return RunEnd::Timeout;
        }
        let secs = u32::try_from(start.elapsed().as_secs()).unwrap_or(u32::MAX);
        if secs > last {
            last = secs;
            tick(secs);
        }
        thread::sleep(Duration::from_millis(50));
    }
    let text = reader.map_or_else(String::new, |r| r.join().unwrap_or_default());
    if over.load(Ordering::SeqCst) {
        return RunEnd::TooLarge;
    }
    RunEnd::Output(text)
}

/// `claude auth status --json`, which uses no subscription.
pub fn auth_status(program: &str) -> Option<AuthStatus> {
    quick(program, &owned(&AUTH_STATUS_ARGS), Duration::from_secs(10))
        .and_then(|(_, out)| parse_auth_status(&out))
}

fn owned(list: &[&str]) -> Vec<String> {
    list.iter().map(|a| (*a).to_owned()).collect()
}

/// What Settings shows about Claude Code at `program` (design D3), without using the
/// subscription: its version (`claude --version`) and whether it is signed in
/// (`claude auth status`). `None` or a program that does not start: not installed.
pub fn status_of(program: Option<&str>) -> AiStatus {
    let Some(program) = program else {
        return AiStatus::NotInstalled;
    };
    let Some((_, out)) = quick(program, &owned(&VERSION_ARGS), Duration::from_secs(10)) else {
        return AiStatus::NotInstalled;
    };
    let Some(parsed) = parse_version(&out) else {
        return AiStatus::Unknown {
            version: None,
            detail: out.trim().to_owned(),
        };
    };
    let version = format!("{}.{}.{}", parsed.0, parsed.1, parsed.2);
    if parsed < MIN_VERSION {
        let (a, b, c) = MIN_VERSION;
        return AiStatus::Unknown {
            version: Some(version),
            detail: format!("Claude Code {a}.{b}.{c} or later is needed"),
        };
    }
    match auth_status(program) {
        Some(auth) if auth.logged_in => AiStatus::Ready {
            version,
            subscription: auth.subscription_type,
        },
        Some(_) => AiStatus::NotLoggedIn { version },
        None => AiStatus::Unknown {
            version: Some(version),
            detail: "claude auth status gave no answer".to_owned(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// harden-ai-explain D5: the programs of Windows by their full path, with or without
    /// `SystemRoot`.
    #[test]
    fn programs_of_windows_by_their_full_path() {
        assert_eq!(
            system32(Some(r"D:\Win"), "taskkill.exe"),
            PathBuf::from(r"D:\Win\System32\taskkill.exe")
        );
        assert_eq!(
            system32(Some(r"C:\WINDOWS\"), "taskkill.exe"),
            PathBuf::from(r"C:\WINDOWS\System32\taskkill.exe")
        );
        for root in [None, Some(""), Some("  ")] {
            assert_eq!(
                system32(root, "taskkill.exe"),
                PathBuf::from(r"C:\Windows\System32\taskkill.exe")
            );
            assert_eq!(
                in_windows_dir(root, "explorer.exe"),
                PathBuf::from(r"C:\Windows\explorer.exe")
            );
        }
        assert_eq!(
            in_windows_dir(Some(r"C:\Windows"), "explorer.exe"),
            PathBuf::from(r"C:\Windows\explorer.exe")
        );
    }

    #[test]
    fn the_folder_of_a_query_is_new_and_random() {
        let parent = tempfile::tempdir().unwrap();
        let a = work_dir_in(parent.path()).unwrap();
        let b = work_dir_in(parent.path()).unwrap();
        assert_ne!(a.path(), b.path());
        for dir in [&a, &b] {
            let name = dir
                .path()
                .file_name()
                .unwrap()
                .to_string_lossy()
                .into_owned();
            assert!(name.starts_with("barrendero-ai-"), "{name}");
            // Not the pid and a counter: a random suffix.
            assert!(!name.contains(&std::process::id().to_string()), "{name}");
        }
        let (a_path, b_path) = (a.path().to_path_buf(), b.path().to_path_buf());
        drop((a, b));
        assert!(!a_path.exists() && !b_path.exists());
    }

    /// harden-ai-explain D5: cancelling stops what npm's `claude.cmd` started too, with the
    /// `taskkill.exe` of `System32`. A child of the script would write its mark after 4 s.
    #[cfg(windows)]
    #[test]
    fn cancelling_stops_the_whole_tree_on_windows() {
        fn script(dir: &Path, mark: &Path) -> PathBuf {
            let program = dir.join("claude.cmd");
            fs::write(
                &program,
                format!(
                    "@echo off\r\nstart \"\" /b cmd /c \"ping -n 5 127.0.0.1 >nul & echo done> \"{}\"\"\r\nping -n 30 127.0.0.1 >nul\r\n",
                    mark.display()
                ),
            )
            .unwrap();
            program
        }
        let dir = tempfile::tempdir().unwrap();
        // Control: stopping only the script leaves its child, which writes the mark.
        let control = dir.path().join("control.txt");
        let program = script(dir.path(), &control);
        let mut child = Command::new(&program)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .spawn()
            .unwrap();
        thread::sleep(Duration::from_millis(800));
        let _ = child.kill();
        let _ = child.wait();
        thread::sleep(Duration::from_secs(6));
        assert!(control.exists(), "the control child should have survived");

        let mark = dir.path().join("mark.txt");
        let program = script(dir.path(), &mark);
        let call = ClaudeCall {
            args: Vec::new(),
            stdin: String::new(),
            files: Vec::new(),
        };
        let cancel = AtomicBool::new(false);
        let end = thread::scope(|s| {
            let running = s.spawn(|| {
                run_claude(
                    &program.to_string_lossy(),
                    &call,
                    Duration::from_secs(30),
                    &cancel,
                    &|_| {},
                )
            });
            thread::sleep(Duration::from_millis(800));
            cancel.store(true, Ordering::SeqCst);
            running.join().unwrap()
        });
        assert_eq!(end, RunEnd::Cancelled);
        thread::sleep(Duration::from_secs(6));
        assert!(!mark.exists(), "the child of claude.cmd kept running");
    }

    #[cfg(unix)]
    mod with_a_fake_claude {
        //! A fake `claude`: a shell script in a temporary folder.

        use std::os::unix::fs::PermissionsExt;

        use super::*;

        fn call() -> ClaudeCall {
            ClaudeCall {
                args: vec!["-p".to_owned()],
                stdin: "{}".to_owned(),
                files: vec![("system-prompt.txt", "x".to_owned())],
            }
        }

        fn fake(dir: &Path, body: &str) -> String {
            let path = dir.join("claude");
            fs::write(&path, format!("#!/bin/sh\n{body}\n")).unwrap();
            fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
            path.to_string_lossy().into_owned()
        }

        fn run(program: &str, cancel: &AtomicBool, timeout: Duration) -> RunEnd {
            run_claude(program, &call(), timeout, cancel, &|_| {})
        }

        /// harden-ai-explain D3: two queries, two different folders, none left when they end,
        /// also after an error, a time limit or a cancellation.
        #[test]
        fn each_query_has_its_own_folder_and_leaves_none() {
            let dir = tempfile::tempdir().unwrap();
            let log = dir.path().join("cwd.log");
            let program = fake(
                dir.path(),
                &format!("pwd >> '{}'; cat > /dev/null; echo '{{}}'", log.display()),
            );
            let no = AtomicBool::new(false);
            for _ in 0..2 {
                assert!(matches!(
                    run(&program, &no, Duration::from_secs(10)),
                    RunEnd::Output(_)
                ));
            }
            let failing = fake(dir.path(), &format!("pwd >> '{}'; exit 3", log.display()));
            assert!(matches!(
                run(&failing, &no, Duration::from_secs(10)),
                RunEnd::Output(_)
            ));
            let slow = fake(dir.path(), &format!("pwd >> '{}'; sleep 30", log.display()));
            assert_eq!(run(&slow, &no, Duration::from_millis(500)), RunEnd::Timeout);
            let cancel = AtomicBool::new(false);
            let end = thread::scope(|s| {
                let running = s.spawn(|| run(&slow, &cancel, Duration::from_secs(30)));
                thread::sleep(Duration::from_millis(400));
                cancel.store(true, Ordering::SeqCst);
                running.join().unwrap()
            });
            assert_eq!(end, RunEnd::Cancelled);
            let folders: Vec<String> = fs::read_to_string(&log)
                .unwrap()
                .lines()
                .map(str::to_owned)
                .collect();
            assert_eq!(folders.len(), 5);
            let unique: std::collections::HashSet<&String> = folders.iter().collect();
            assert_eq!(unique.len(), 5, "{folders:?}");
            for folder in &folders {
                assert!(folder.contains("barrendero-ai-"), "{folder}");
                assert!(!Path::new(folder).exists(), "{folder} is left");
            }
        }

        /// harden-ai-explain D4: more than the limit is not read: the query is stopped and is
        /// a bad answer for the app.
        #[test]
        fn an_output_over_the_limit_stops_the_query() {
            let dir = tempfile::tempdir().unwrap();
            // Endless output: without the limit, this would never end before the time limit.
            let program = fake(dir.path(), "cat > /dev/null; yes 0123456789abcdef");
            let started = Instant::now();
            let end = run(&program, &AtomicBool::new(false), Duration::from_secs(60));
            assert_eq!(end, RunEnd::TooLarge);
            assert!(started.elapsed() < Duration::from_secs(30));
            // Just over 4 MiB, then it ends by itself: still too large.
            let over = MAX_OUTPUT_BYTES + 1;
            let program = fake(
                dir.path(),
                &format!("cat > /dev/null; head -c {over} /dev/zero | tr '\\0' 'a'"),
            );
            assert_eq!(
                run(&program, &AtomicBool::new(false), Duration::from_secs(60)),
                RunEnd::TooLarge
            );
            // Exactly the limit is read.
            let program = fake(
                dir.path(),
                &format!("cat > /dev/null; head -c {MAX_OUTPUT_BYTES} /dev/zero | tr '\\0' 'a'"),
            );
            let RunEnd::Output(text) =
                run(&program, &AtomicBool::new(false), Duration::from_secs(60))
            else {
                panic!("the whole output");
            };
            assert_eq!(text.len(), MAX_OUTPUT_BYTES);
        }

        #[test]
        fn quick_reads_at_most_its_limit() {
            let dir = tempfile::tempdir().unwrap();
            let program = fake(dir.path(), "yes 2.1.332");
            assert_eq!(
                quick(&program, &[], Duration::from_secs(30)),
                Some((false, String::new()))
            );
            let program = fake(dir.path(), "echo '2.1.332 (Claude Code)'");
            assert_eq!(
                quick(&program, &[], Duration::from_secs(10)),
                Some((true, "2.1.332 (Claude Code)\n".to_owned()))
            );
            // A version that floods its output is not installed in a usable way.
            let program = fake(dir.path(), "yes 2.1.332");
            assert!(matches!(
                status_of(Some(&program)),
                AiStatus::Unknown { version: None, .. }
            ));
        }
    }

    /// harden-ai-explain D7: every process of Claude Code starts without the API keys, and with
    /// the rest of the environment as it is (`ANTHROPIC_BASE_URL`, proxies).
    #[test]
    fn the_command_removes_the_api_keys_and_keeps_the_gateway() {
        let cmd = command("claude", &[]);
        let envs: Vec<(String, Option<String>)> = cmd
            .get_envs()
            .map(|(k, v)| {
                (
                    k.to_string_lossy().into_owned(),
                    v.map(|v| v.to_string_lossy().into_owned()),
                )
            })
            .collect();
        // `None`: removed from what the process inherits.
        let mut removed: Vec<&str> = envs
            .iter()
            .filter(|(_, v)| v.is_none())
            .map(|(k, _)| k.as_str())
            .collect();
        removed.sort_unstable();
        assert_eq!(removed, ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]);
        // Nothing else is touched: the gateway and the proxies are inherited.
        assert_eq!(envs.len(), 2);
    }
}
