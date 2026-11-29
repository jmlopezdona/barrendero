//! How Claude Code is run (design D1): the arguments, what goes through standard input and what
//! is removed from the environment. The process itself is started by `src-tauri` and the CLI,
//! with these arguments as a list (no shell in between).

use serde_json::json;

use super::digest::Digest;
use super::prompt::SYSTEM_PROMPT;
use super::report::{drive_schema, folder_schema};
use crate::language::Language;
use crate::settings::AiModel;

/// Variables removed from Claude Code's environment: with any of them, Claude Code uses that
/// key instead of the user's subscription (checked in the spike, 1.1: a fake key gives 401).
///
/// `ANTHROPIC_BASE_URL` and the proxy variables stay (harden-ai-explain D7): they are the user's
/// own configuration, as when they run `claude` in a terminal (a company gateway), and whoever
/// can set them already controls the user's environment.
pub const REMOVED_ENV: [&str; 2] = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"];

/// Seconds a query of one folder may take before it is stopped.
pub const FOLDER_TIMEOUT_SECS: u64 = 180;

/// Seconds the analysis of a whole drive may take (D2 of add-ai-drive-analysis): its digest is
/// larger and the answer longer.
pub const DRIVE_TIMEOUT_SECS: u64 = 300;

/// The file, in Claude Code's working folder, that holds the system prompt. A file and not an
/// argument: npm's `claude.cmd` on Windows is a batch file, and Rust refuses to pass it an
/// argument with line breaks (it cannot escape it safely).
pub const SYSTEM_PROMPT_FILE: &str = "system-prompt.txt";

/// One run of `claude`: its arguments (without the program), its standard input and the files
/// to write first in its working folder (a temporary folder of its own).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClaudeCall {
    pub args: Vec<String>,
    pub stdin: String,
    pub files: Vec<(&'static str, String)>,
}

/// The arguments shared by every query: non-interactive, no tools, none of the user's
/// customizations (CLAUDE.md, hooks, plugins, MCP, settings files), no session saved, and the
/// answer as JSON validated against `schema`.
fn base_args(model: AiModel, schema: &serde_json::Value) -> Vec<String> {
    [
        "-p",
        "--model",
        model.alias(),
        "--tools",
        "",
        "--safe-mode",
        "--setting-sources",
        "",
        "--no-session-persistence",
        "--disable-slash-commands",
        "--output-format",
        "json",
        "--json-schema",
    ]
    .into_iter()
    .map(str::to_owned)
    .chain([
        schema.to_string(),
        "--system-prompt-file".to_owned(),
        SYSTEM_PROMPT_FILE.to_owned(),
    ])
    .collect()
}

fn language_code(language: Language) -> &'static str {
    match language {
        Language::Es => "es",
        Language::En => "en",
    }
}

/// «¿Qué es esto?» of one folder, answered in `language`.
pub fn explain_folder_call(digest: &Digest, language: Language, model: AiModel) -> ClaudeCall {
    let message = json!({
        "task": "explainFolder",
        "language": language_code(language),
        "digest": digest,
    });
    ClaudeCall {
        args: base_args(model, &folder_schema()),
        stdin: message.to_string(),
        files: vec![(SYSTEM_PROMPT_FILE, SYSTEM_PROMPT.to_owned())],
    }
}

/// The analysis of the whole drive (D2 of add-ai-drive-analysis), answered in `language`. The
/// digest is a drive's ([`super::drive_digest`]): it carries the suggestions of the rules.
pub fn analyze_drive_call(digest: &Digest, language: Language, model: AiModel) -> ClaudeCall {
    let message = json!({
        "task": "analyzeDrive",
        "language": language_code(language),
        "digest": digest,
    });
    ClaudeCall {
        args: base_args(model, &drive_schema()),
        stdin: message.to_string(),
        files: vec![(SYSTEM_PROMPT_FILE, SYSTEM_PROMPT.to_owned())],
    }
}

/// `claude --version`, and `claude auth status --json`: neither of them uses the subscription.
pub const VERSION_ARGS: [&str; 1] = ["--version"];
pub const AUTH_STATUS_ARGS: [&str; 3] = ["auth", "status", "--json"];

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::digest::{Entry, Focus, Rest};
    use crate::kind::Kind;

    fn digest() -> Digest {
        Digest {
            os: "macos".to_owned(),
            focus: Focus {
                path: "~/Library".to_owned(),
                bytes: 10,
                files: 1,
                dirs: 0,
                kind: Kind::Cache,
                protected: true,
            },
            tree: Entry {
                name: "Library".to_owned(),
                bytes: 10,
                files: 1,
                dirs: 0,
                kind: Kind::Cache,
                file: false,
                protected: true,
                unreadable: false,
                other_files_bytes: Some(10),
                children: Vec::new(),
                rest: None,
            },
            largest_files: Vec::new(),
            extensions: Vec::new(),
            extensions_from: "largeFiles".to_owned(),
            truncated: Rest::default(),
            drive: None,
        }
    }

    fn value_after<'a>(args: &'a [String], flag: &str) -> &'a str {
        let i = args.iter().position(|a| a == flag).expect(flag);
        &args[i + 1]
    }

    #[test]
    fn the_call_isolates_claude_code() {
        let call = explain_folder_call(&digest(), Language::Es, AiModel::Opus);
        let args = &call.args;
        assert_eq!(args[0], "-p");
        assert_eq!(value_after(args, "--model"), "opus");
        assert_eq!(value_after(args, "--tools"), "");
        assert_eq!(value_after(args, "--setting-sources"), "");
        assert_eq!(value_after(args, "--output-format"), "json");
        for flag in [
            "--safe-mode",
            "--no-session-persistence",
            "--disable-slash-commands",
        ] {
            assert!(args.iter().any(|a| a == flag), "missing {flag}");
        }
        // Never a mode that skips permissions or reads only an API key.
        for flag in [
            "--bare",
            "--dangerously-skip-permissions",
            "--allow-dangerously-skip-permissions",
        ] {
            assert!(!args.iter().any(|a| a == flag), "unexpected {flag}");
        }
        let schema: serde_json::Value =
            serde_json::from_str(value_after(args, "--json-schema")).unwrap();
        assert_eq!(schema, folder_schema());
        assert_eq!(
            value_after(args, "--system-prompt-file"),
            SYSTEM_PROMPT_FILE
        );
        assert_eq!(call.files, [(SYSTEM_PROMPT_FILE, SYSTEM_PROMPT.to_owned())]);
        // No argument has a line break (npm's claude.cmd is a batch file on Windows).
        assert!(args.iter().all(|a| !a.contains('\n')));
    }

    #[test]
    fn the_model_and_the_language_are_the_chosen_ones() {
        let call = explain_folder_call(&digest(), Language::En, AiModel::Haiku);
        assert_eq!(value_after(&call.args, "--model"), "haiku");
        let message: serde_json::Value = serde_json::from_str(&call.stdin).unwrap();
        assert_eq!(message["task"], "explainFolder");
        assert_eq!(message["language"], "en");
        assert_eq!(message["digest"]["focus"]["path"], "~/Library");
    }

    #[test]
    fn the_drive_call_has_its_task_schema_and_the_same_isolation() {
        let mut d = digest();
        d.drive = Some(crate::ai::DriveFacts {
            drive_free: 5,
            trash_bytes: None,
            rule_suggestions: Vec::new(),
        });
        let call = analyze_drive_call(&d, Language::Es, AiModel::Haiku);
        let folder = explain_folder_call(&d, Language::Es, AiModel::Haiku);
        // Only the schema differs from a folder's arguments.
        let without_schema = |args: &[String]| -> Vec<String> {
            let i = args.iter().position(|a| a == "--json-schema").unwrap();
            args.iter()
                .enumerate()
                .filter(|&(j, _)| j != i + 1)
                .map(|(_, a)| a.clone())
                .collect()
        };
        assert_eq!(without_schema(&call.args), without_schema(&folder.args));
        let schema: serde_json::Value =
            serde_json::from_str(value_after(&call.args, "--json-schema")).unwrap();
        assert_eq!(schema, drive_schema());
        let message: serde_json::Value = serde_json::from_str(&call.stdin).unwrap();
        assert_eq!(message["task"], "analyzeDrive");
        assert_eq!(message["language"], "es");
        assert_eq!(message["digest"]["driveFree"], 5);
        assert_eq!(message["digest"]["trashBytes"], serde_json::Value::Null);
        assert_eq!(call.files, folder.files);
        assert_eq!((FOLDER_TIMEOUT_SECS, DRIVE_TIMEOUT_SECS), (180, 300));
    }

    #[test]
    fn api_keys_are_removed_from_the_environment() {
        assert!(REMOVED_ENV.contains(&"ANTHROPIC_API_KEY"));
        assert!(REMOVED_ENV.contains(&"ANTHROPIC_AUTH_TOKEN"));
        // The subscription's own token of Claude Code is not Barrendero's business: it stays.
        assert!(!REMOVED_ENV.contains(&"CLAUDE_CODE_OAUTH_TOKEN"));
    }

    /// harden-ai-explain D7: exactly the two keys go; the gateway and proxies of the user stay.
    #[test]
    fn the_command_removes_only_the_api_keys() {
        assert_eq!(REMOVED_ENV, ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]);
        for kept in [
            "ANTHROPIC_BASE_URL",
            "HTTPS_PROXY",
            "HTTP_PROXY",
            "NO_PROXY",
            "https_proxy",
            "http_proxy",
            "no_proxy",
        ] {
            assert!(!REMOVED_ENV.contains(&kept), "{kept}");
        }
    }
}
