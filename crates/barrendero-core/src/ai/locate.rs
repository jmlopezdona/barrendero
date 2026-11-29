//! Finding Claude Code (design D2): an app opened from Finder or the Start menu does not have the
//! terminal's `PATH`, so besides the `PATH` it has, this looks at the login shell's (macOS) and
//! where Claude Code's installers leave it. Pure: the system is behind [`LocateEnv`].
//!
//! Only absolute folders of the `PATH` count (an entry like `.` would run whatever `claude` is in
//! the app's working folder), and on Windows any `claude.exe` wins over any `claude.cmd`
//! (harden-ai-explain D2).

use crate::kind::Os;

/// What [`locate`] asks of the system.
pub trait LocateEnv {
    /// An environment variable of the app's process.
    fn var(&self, key: &str) -> Option<String>;
    /// Whether `path` is a file that can be run.
    fn is_executable(&self, path: &str) -> bool;
    /// macOS: the output of `$SHELL -l -c 'command -v claude'` (with a time limit), or `None`
    /// if there is no shell, it failed or it took too long.
    fn login_shell_lookup(&self) -> Option<String>;
}

fn separator(os: Os) -> char {
    match os {
        Os::MacOs => '/',
        Os::Windows => '\\',
    }
}

fn join(os: Os, dir: &str, rest: &[&str]) -> String {
    let sep = separator(os);
    let mut out = dir.trim_end_matches(['/', '\\']).to_owned();
    for part in rest {
        out.push(sep);
        out.push_str(part);
    }
    out
}

/// The names Claude Code has in a folder of the `PATH`, in the order Windows tries them.
fn program_names(os: Os) -> &'static [&'static str] {
    match os {
        Os::MacOs => &["claude"],
        Os::Windows => &["claude.exe", "claude.cmd"],
    }
}

/// Whether `dir` is an absolute folder on `os`, whatever system the tests run on: `/…` on macOS;
/// `X:\…` (or `X:/…`) or `\\server\…` on Windows.
fn is_absolute(os: Os, dir: &str) -> bool {
    match os {
        Os::MacOs => dir.starts_with('/'),
        Os::Windows => {
            let bytes = dir.as_bytes();
            dir.starts_with(r"\\")
                || (bytes.len() >= 3
                    && bytes[0].is_ascii_alphabetic()
                    && bytes[1] == b':'
                    && matches!(bytes[2], b'\\' | b'/'))
        }
    }
}

/// Where the `PATH` would find Claude Code, in order, only in absolute folders.
fn in_path(os: Os, path_var: &str) -> Vec<String> {
    let list_sep = match os {
        Os::MacOs => ':',
        Os::Windows => ';',
    };
    path_var
        .split(list_sep)
        .map(|dir| dir.trim().trim_matches('"'))
        .filter(|dir| is_absolute(os, dir))
        .flat_map(|dir| {
            program_names(os)
                .iter()
                .map(move |name| join(os, dir, &[name]))
        })
        .collect()
}

/// Where Claude Code's installers leave it, in order.
fn known_places(os: Os, env: &impl LocateEnv) -> Vec<String> {
    let mut out = Vec::new();
    match os {
        Os::MacOs => {
            if let Some(home) = env.var("HOME") {
                out.push(join(os, &home, &[".local", "bin", "claude"]));
                out.push(join(os, &home, &[".claude", "local", "claude"]));
            }
            out.push("/opt/homebrew/bin/claude".to_owned());
            out.push("/usr/local/bin/claude".to_owned());
            if let Some(home) = env.var("HOME") {
                out.push(join(os, &home, &[".npm-global", "bin", "claude"]));
            }
        }
        Os::Windows => {
            if let Some(profile) = env.var("USERPROFILE") {
                out.push(join(os, &profile, &[".local", "bin", "claude.exe"]));
            }
            if let Some(appdata) = env.var("APPDATA") {
                out.push(join(os, &appdata, &["npm", "claude.cmd"]));
            }
            if let Some(local) = env.var("LOCALAPPDATA") {
                out.push(join(os, &local, &["Programs", "claude", "claude.exe"]));
            }
        }
    }
    out
}

/// The last line of the login shell's output that is an absolute path (a `.zshrc` may print
/// other things before).
fn shell_answer(output: &str) -> Option<String> {
    output
        .lines()
        .rev()
        .map(str::trim)
        .find(|line| line.starts_with('/'))
        .map(str::to_owned)
}

/// Claude Code's program, or `None` if it is not installed where it can be found. The login
/// shell is only asked if the `PATH` does not have it. On Windows, the `PATH` and the places of
/// the installers are looked through once for `claude.exe` and only then for `claude.cmd`.
pub fn locate(os: Os, env: &impl LocateEnv) -> Option<String> {
    let path_var = env.var("PATH").unwrap_or_default();
    if os == Os::Windows {
        let candidates: Vec<String> = in_path(os, &path_var)
            .into_iter()
            .chain(known_places(os, env))
            .collect();
        return program_names(os).iter().find_map(|name| {
            candidates
                .iter()
                .filter(|p| p.ends_with(&format!("\\{name}")))
                .find(|p| env.is_executable(p))
                .cloned()
        });
    }
    if let Some(found) = in_path(os, &path_var)
        .into_iter()
        .find(|p| env.is_executable(p))
    {
        return Some(found);
    }
    if os == Os::MacOs
        && let Some(found) = env
            .login_shell_lookup()
            .and_then(|out| shell_answer(&out))
            .filter(|p| env.is_executable(p))
    {
        return Some(found);
    }
    known_places(os, env)
        .into_iter()
        .find(|p| env.is_executable(p))
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;
    use std::collections::{HashMap, HashSet};

    use super::*;

    #[derive(Default)]
    struct FakeEnv {
        vars: HashMap<&'static str, &'static str>,
        programs: HashSet<String>,
        shell: Option<&'static str>,
        shell_calls: Cell<u32>,
    }

    impl LocateEnv for FakeEnv {
        fn var(&self, key: &str) -> Option<String> {
            self.vars.get(key).map(|v| (*v).to_owned())
        }
        fn is_executable(&self, path: &str) -> bool {
            self.programs.contains(path)
        }
        fn login_shell_lookup(&self) -> Option<String> {
            self.shell_calls.set(self.shell_calls.get() + 1);
            self.shell.map(str::to_owned)
        }
    }

    fn mac_env(programs: &[&str]) -> FakeEnv {
        FakeEnv {
            vars: HashMap::from([
                ("HOME", "/Users/ana"),
                ("PATH", "/usr/bin:/bin:/usr/sbin:/sbin"),
            ]),
            programs: programs.iter().map(|p| (*p).to_owned()).collect(),
            ..FakeEnv::default()
        }
    }

    #[test]
    fn opened_from_finder_it_is_found_where_the_installer_leaves_it() {
        let env = mac_env(&["/Users/ana/.local/bin/claude"]);
        assert_eq!(
            locate(Os::MacOs, &env).as_deref(),
            Some("/Users/ana/.local/bin/claude")
        );
    }

    #[test]
    fn the_path_wins_and_the_shell_is_not_asked() {
        let mut env = mac_env(&["/usr/local/bin/claude", "/Users/ana/.local/bin/claude"]);
        env.vars.insert("PATH", "/usr/bin:/usr/local/bin");
        assert_eq!(
            locate(Os::MacOs, &env).as_deref(),
            Some("/usr/local/bin/claude")
        );
        assert_eq!(env.shell_calls.get(), 0);
    }

    #[test]
    fn the_login_shell_finds_a_path_of_the_zshrc() {
        let mut env = mac_env(&["/Users/ana/.nvm/versions/node/v22/bin/claude"]);
        env.shell = Some("Welcome back, Ana!\n/Users/ana/.nvm/versions/node/v22/bin/claude\n");
        assert_eq!(
            locate(Os::MacOs, &env).as_deref(),
            Some("/Users/ana/.nvm/versions/node/v22/bin/claude")
        );
    }

    #[test]
    fn a_shell_that_says_rubbish_or_times_out_falls_back_to_the_known_places() {
        for shell in [Some("claude not found"), Some("/nope/claude"), None] {
            let mut env = mac_env(&["/opt/homebrew/bin/claude"]);
            env.shell = shell;
            assert_eq!(
                locate(Os::MacOs, &env).as_deref(),
                Some("/opt/homebrew/bin/claude"),
                "{shell:?}"
            );
        }
    }

    #[test]
    fn a_file_that_cannot_be_run_is_skipped() {
        let env = mac_env(&[]);
        assert_eq!(locate(Os::MacOs, &env), None);
    }

    #[test]
    fn the_order_of_the_known_places_on_macos() {
        let env = mac_env(&[]);
        assert_eq!(
            known_places(Os::MacOs, &env),
            [
                "/Users/ana/.local/bin/claude",
                "/Users/ana/.claude/local/claude",
                "/opt/homebrew/bin/claude",
                "/usr/local/bin/claude",
                "/Users/ana/.npm-global/bin/claude",
            ]
        );
    }

    fn windows_env(path: &'static str, programs: &[&str]) -> FakeEnv {
        FakeEnv {
            vars: HashMap::from([
                ("USERPROFILE", r"C:\Users\Jose"),
                ("APPDATA", r"C:\Users\Jose\AppData\Roaming"),
                ("LOCALAPPDATA", r"C:\Users\Jose\AppData\Local"),
                ("PATH", path),
            ]),
            programs: programs.iter().map(|p| (*p).to_owned()).collect(),
            ..FakeEnv::default()
        }
    }

    /// pc-juegos (1.2): the native installer, in the user's `PATH`.
    #[test]
    fn windows_finds_the_native_installer_in_the_path() {
        let env = windows_env(
            r"C:\Windows\system32;C:\Users\Jose\.local\bin;C:\Users\Jose\AppData\Roaming\npm",
            &[
                r"C:\Users\Jose\.local\bin\claude.exe",
                r"C:\Users\Jose\AppData\Roaming\npm\claude.cmd",
            ],
        );
        assert_eq!(
            locate(Os::Windows, &env).as_deref(),
            Some(r"C:\Users\Jose\.local\bin\claude.exe")
        );
        assert_eq!(env.shell_calls.get(), 0);
    }

    #[test]
    fn windows_finds_npm_and_the_known_places_without_the_path() {
        let env = windows_env(
            r"C:\Windows\system32",
            &[r"C:\Users\Jose\AppData\Roaming\npm\claude.cmd"],
        );
        assert_eq!(
            locate(Os::Windows, &env).as_deref(),
            Some(r"C:\Users\Jose\AppData\Roaming\npm\claude.cmd")
        );
        let env = windows_env("", &[r"C:\Users\Jose\.local\bin\claude.exe"]);
        assert_eq!(
            locate(Os::Windows, &env).as_deref(),
            Some(r"C:\Users\Jose\.local\bin\claude.exe")
        );
        assert_eq!(locate(Os::Windows, &windows_env("", &[])), None);
    }

    #[test]
    fn path_entries_with_quotes_or_trailing_separators() {
        assert_eq!(
            in_path(Os::Windows, r#""C:\Tools\";;C:\bin\"#),
            [
                r"C:\Tools\claude.exe",
                r"C:\Tools\claude.cmd",
                r"C:\bin\claude.exe",
                r"C:\bin\claude.cmd"
            ]
        );
        assert_eq!(in_path(Os::MacOs, "/a/:/b"), ["/a/claude", "/b/claude"]);
    }

    /// harden-ai-explain D2: `.` or any relative folder of the `PATH` is never looked at.
    #[test]
    fn relative_path_entries_are_ignored() {
        assert_eq!(
            in_path(Os::MacOs, ".:bin:./tools:~/bin:/usr/local/bin"),
            ["/usr/local/bin/claude"]
        );
        assert_eq!(
            in_path(Os::Windows, r".;bin;C:tools;\tools;D:\Tools;\\server\share"),
            [
                r"D:\Tools\claude.exe",
                r"D:\Tools\claude.cmd",
                r"\\server\share\claude.exe",
                r"\\server\share\claude.cmd",
            ]
        );
        // A `claude` in the working folder, first in the `PATH`: the installer's is used.
        let mut env = mac_env(&["./claude", "claude", "/Users/ana/.local/bin/claude"]);
        env.vars.insert("PATH", ".:bin:/usr/bin");
        assert_eq!(
            locate(Os::MacOs, &env).as_deref(),
            Some("/Users/ana/.local/bin/claude")
        );
        // Only there: not installed.
        let mut env = mac_env(&["./claude", r"bin/claude"]);
        env.vars.insert("PATH", ".:bin");
        assert_eq!(locate(Os::MacOs, &env), None);
        let env = windows_env(r".;bin", &[r".\claude.exe", r"bin\claude.cmd"]);
        assert_eq!(locate(Os::Windows, &env), None);
    }

    /// harden-ai-explain D2: a `claude.cmd` anywhere in the `PATH` does not win over the
    /// `claude.exe` of the native installer.
    #[test]
    fn windows_prefers_any_exe_to_any_cmd() {
        let env = windows_env(
            r"C:\Windows\system32;C:\Users\Jose\AppData\Roaming\npm",
            &[
                r"C:\Users\Jose\AppData\Roaming\npm\claude.cmd",
                r"C:\Users\Jose\.local\bin\claude.exe",
            ],
        );
        assert_eq!(
            locate(Os::Windows, &env).as_deref(),
            Some(r"C:\Users\Jose\.local\bin\claude.exe")
        );
        // An `.exe` in the `PATH` still wins over the installers' places.
        let env = windows_env(
            r"C:\Tools",
            &[
                r"C:\Tools\claude.exe",
                r"C:\Users\Jose\.local\bin\claude.exe",
            ],
        );
        assert_eq!(
            locate(Os::Windows, &env).as_deref(),
            Some(r"C:\Tools\claude.exe")
        );
    }
}
