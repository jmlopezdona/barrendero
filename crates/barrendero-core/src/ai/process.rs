//! Running Claude Code (design D1–D3): where it is on this machine, one query with a time limit
//! and a way to cancel it, and its status without using the subscription. Shared by the app and
//! the CLI. The arguments, the input and how the output is read are in the pure modules next to
//! this one; here only the process is started, waited for and stopped.

use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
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

/// How a run of Claude Code ended.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RunEnd {
    Output(String),
    NotStarted(String),
    Timeout,
    Cancelled,
}

/// A folder of its own in the system's temporary folder, for one run.
fn work_dir() -> std::io::Result<PathBuf> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let dir = std::env::temp_dir().join(format!(
        "barrendero-ai-{}-{}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    fs::create_dir_all(&dir)?;
    Ok(dir)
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
        let _ = command(
            "taskkill",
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
/// standard output. `None` if it could not start or took too long.
pub fn quick(program: &str, args: &[String], timeout: Duration) -> Option<(bool, String)> {
    let mut child = command(program, args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let mut out = child.stdout.take()?;
    let reader = thread::spawn(move || {
        let mut text = String::new();
        let _ = out.read_to_string(&mut text);
        text
    });
    let start = Instant::now();
    let status = loop {
        if let Ok(Some(status)) = child.try_wait() {
            break status;
        }
        if start.elapsed() >= timeout {
            kill_tree(&mut child);
            return None;
        }
        thread::sleep(Duration::from_millis(20));
    };
    Some((status.success(), reader.join().unwrap_or_default()))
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
    let end = run_in(&dir, program, call, timeout, cancel, tick);
    let _ = fs::remove_dir_all(&dir);
    end
}

fn run_in(
    dir: &Path,
    program: &str,
    call: &ClaudeCall,
    timeout: Duration,
    cancel: &AtomicBool,
    tick: &dyn Fn(u32),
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
    let reader = child.stdout.take().map(|mut out| {
        thread::spawn(move || {
            let mut text = String::new();
            let _ = out.read_to_string(&mut text);
            text
        })
    });
    let start = Instant::now();
    let mut last = 0;
    loop {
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
    RunEnd::Output(reader.map_or_else(String::new, |r| r.join().unwrap_or_default()))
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
