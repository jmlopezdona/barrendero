//! Reading what Claude Code printed (design D3): the report and the model that wrote it, or why
//! it failed, as a code the UI translates. Tested with recorded outputs (`tests/fixtures/ai/`).

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::report::Capped;

/// Why a query of Claude did not give a report. The UI says it in the active language, with
/// instructions to solve it; `detail` is Claude Code's own message, shown untranslated.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum AiError {
    /// The AI is off in Settings.
    Disabled,
    /// Another query is running.
    Busy,
    /// The scan is no longer open.
    ScanNotOpen,
    /// The node is not a folder of the tree (a file, or gone).
    NotAFolder,
    /// Claude Code was not found, or could not be started.
    NotInstalled,
    /// Claude Code is not signed in, or its session expired.
    NotLoggedIn { detail: String },
    /// The subscription's usage limit was reached.
    UsageLimit { detail: String },
    /// Claude Code or the service failed for another reason.
    ServiceError { detail: String },
    /// Claude Code finished without a report of the expected shape.
    BadResponse { detail: String },
    /// The query took longer than allowed and was stopped.
    Timeout,
    /// The user cancelled the query.
    Cancelled,
}

/// What `claude auth status --json` says, and only that: the account's e-mail and organization
/// are never read into Barrendero.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthStatus {
    #[serde(default)]
    pub logged_in: bool,
    #[serde(default)]
    pub auth_method: Option<String>,
    #[serde(default)]
    pub subscription_type: Option<String>,
}

/// The status in the output of `claude auth status --json`, or `None` if it is not that.
pub fn parse_auth_status(stdout: &str) -> Option<AuthStatus> {
    serde_json::from_str(stdout.trim()).ok()
}

/// A report and the model that wrote it (as Claude Code names it, e.g. `claude-opus-5-5`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Answer<T> {
    pub report: T,
    pub model: String,
}

/// What the output of `claude -p --output-format json` holds.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Run<T> {
    Answer(Answer<T>),
    /// Claude Code reported an error (`is_error`), with the HTTP status if any.
    Failed {
        status: Option<u16>,
        detail: String,
    },
    /// Not the expected output: not JSON, no `structured_output`, or one of another shape.
    Malformed(String),
}

/// The longest detail kept, so that a huge output does not reach the UI.
const MAX_DETAIL: usize = 500;

fn short(text: &str) -> String {
    let text = text.trim();
    match text.char_indices().nth(MAX_DETAIL) {
        Some((cut, _)) => format!("{}…", &text[..cut]),
        None => text.to_owned(),
    }
}

/// The model that wrote most of the answer, from `modelUsage`.
fn model_of(output: &Value) -> String {
    output["modelUsage"]
        .as_object()
        .and_then(|usage| {
            usage
                .iter()
                .max_by_key(|(_, u)| u["outputTokens"].as_u64().unwrap_or(0))
                .map(|(name, _)| name.clone())
        })
        .unwrap_or_default()
}

/// Reads the standard output of one run of Claude Code. The report comes cut down to what the
/// schema allows ([`Capped`]).
pub fn parse_output<T: DeserializeOwned + Capped>(stdout: &str) -> Run<T> {
    let output: Value = match serde_json::from_str(stdout.trim()) {
        Ok(value @ Value::Object(_)) => value,
        Ok(_) | Err(_) => {
            return Run::Malformed(format!(
                "not the JSON output of Claude Code: {}",
                short(stdout)
            ));
        }
    };
    if output["is_error"].as_bool() == Some(true) {
        return Run::Failed {
            status: output["api_error_status"]
                .as_u64()
                .and_then(|s| u16::try_from(s).ok()),
            detail: short(output["result"].as_str().unwrap_or_default()),
        };
    }
    match output.get("structured_output") {
        None | Some(Value::Null) => Run::Malformed(format!(
            "no structured_output: {}",
            short(output["result"].as_str().unwrap_or_default())
        )),
        Some(report) => match T::deserialize(report) {
            Ok(report) => Run::Answer(Answer {
                report: T::capped(report),
                model: model_of(&output),
            }),
            Err(error) => Run::Malformed(format!("structured_output of another shape: {error}")),
        },
    }
}

/// Whether Claude Code's message is about signing in: «Not logged in · Please run /login»,
/// «Failed to authenticate: OAuth session expired…». Claude Code writes them in English.
fn about_signing_in(detail: &str) -> bool {
    let text = detail.to_ascii_lowercase();
    [
        "not logged in",
        "failed to authenticate",
        "/login",
        "oauth",
        "please log in",
    ]
    .iter()
    .any(|needle| text.contains(needle))
}

fn about_usage_limit(detail: &str) -> bool {
    let text = detail.to_ascii_lowercase();
    ["usage limit", "rate limit", "limit reached"]
        .iter()
        .any(|needle| text.contains(needle))
}

/// The report, or why there is none. `auth` runs `claude auth status` (no usage) and is only
/// called when the output does not say by itself whether Claude Code is signed in: `auth status`
/// can say «signed in» with an expired session (Windows PC, 1.2), so the message wins.
///
/// # Errors
///
/// The [`AiError`] that explains the failure.
pub fn classify<T>(
    run: Run<T>,
    auth: impl FnOnce() -> Option<AuthStatus>,
) -> Result<Answer<T>, AiError> {
    match run {
        Run::Answer(answer) => Ok(answer),
        Run::Malformed(detail) => Err(AiError::BadResponse { detail }),
        Run::Failed { status, detail } => {
            if about_signing_in(&detail) || status == Some(401) {
                Err(AiError::NotLoggedIn { detail })
            } else if status == Some(429) || about_usage_limit(&detail) {
                Err(AiError::UsageLimit { detail })
            } else if auth().is_some_and(|a| !a.logged_in) {
                Err(AiError::NotLoggedIn { detail })
            } else {
                Err(AiError::ServiceError { detail })
            }
        }
    }
}

/// The oldest Claude Code with every option Barrendero uses (checked on the Windows PC, 1.2).
pub const MIN_VERSION: (u32, u32, u32) = (2, 1, 220);

/// The version in the output of `claude --version` («2.1.332 (Claude Code)»).
pub fn parse_version(stdout: &str) -> Option<(u32, u32, u32)> {
    let word = stdout.split_whitespace().next()?;
    let mut parts = word.split('.').map(|p| p.parse::<u32>().ok());
    let version = (parts.next()??, parts.next()??, parts.next()??);
    Some(version)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::report::FolderReport;

    fn fixture(name: &str) -> String {
        let path = format!("{}/tests/fixtures/ai/{name}", env!("CARGO_MANIFEST_DIR"));
        std::fs::read_to_string(path).unwrap()
    }

    fn signed_in() -> Option<AuthStatus> {
        parse_auth_status(&fixture("auth-status-logged-in.json"))
    }

    fn signed_out() -> Option<AuthStatus> {
        parse_auth_status(&fixture("auth-status-logged-out.json"))
    }

    fn run(name: &str) -> Run<FolderReport> {
        parse_output(&fixture(name))
    }

    /// The analysis of a drive (add-ai-drive-analysis), recorded with Haiku.
    #[test]
    fn a_real_drive_answer_is_classified_as_a_drive_report() {
        use crate::ai::report::DriveReport;
        let text = fixture("drive-success.json");
        let answer = classify(parse_output::<DriveReport>(&text), || {
            panic!("a report never asks for the status")
        })
        .unwrap();
        assert_eq!(answer.model, "claude-haiku-5-5");
        assert_ne!(answer.report.overview.trim(), "");
        assert_eq!(answer.report.recommendations.len(), 12);
        // A drive's answer is not a folder's: «bad response», not a wrong report.
        let as_folder = classify(parse_output::<FolderReport>(&text), signed_in);
        assert!(matches!(as_folder, Err(AiError::BadResponse { .. })));
    }

    #[test]
    fn a_real_answer_gives_the_report_and_the_model() {
        let answer = classify(run("success.json"), || panic!("not needed")).unwrap();
        assert_eq!(answer.model, "claude-haiku-5-5");
        assert_eq!(answer.report.recommendations.len(), 5);
    }

    #[test]
    fn not_signed_in_is_told_by_the_message() {
        let error = classify(run("not-logged-in.json"), || panic!("not needed")).unwrap_err();
        assert_eq!(
            error,
            AiError::NotLoggedIn {
                detail: "Not logged in · Please run /login".to_owned()
            }
        );
    }

    /// Windows PC (1.2): `auth status` says signed in, but the session expired.
    #[test]
    fn an_expired_session_is_not_logged_in_even_if_auth_status_says_otherwise() {
        let error = classify(run("windows-oauth-expired.json"), signed_in).unwrap_err();
        assert!(
            matches!(error, AiError::NotLoggedIn { ref detail } if detail.contains("OAuth session expired"))
        );
    }

    #[test]
    fn a_rejected_key_is_not_logged_in() {
        let error = classify(run("invalid-api-key.json"), signed_in).unwrap_err();
        assert!(matches!(error, AiError::NotLoggedIn { .. }));
    }

    #[test]
    fn the_usage_limit() {
        let error = classify(run("synthetic-usage-limit.json"), signed_in).unwrap_err();
        assert!(matches!(error, AiError::UsageLimit { .. }));
    }

    #[test]
    fn another_failure_asks_auth_status() {
        let failed = || Run::<FolderReport>::Failed {
            status: Some(500),
            detail: "Internal server error".to_owned(),
        };
        assert!(matches!(
            classify(failed(), signed_in),
            Err(AiError::ServiceError { .. })
        ));
        assert!(matches!(
            classify(failed(), signed_out),
            Err(AiError::NotLoggedIn { .. })
        ));
        assert!(matches!(
            classify(failed(), || None),
            Err(AiError::ServiceError { .. })
        ));
    }

    #[test]
    fn outputs_of_another_shape_are_bad_responses() {
        for name in [
            "synthetic-no-structured-output.json",
            "synthetic-bad-schema.json",
            "synthetic-truncated.json",
        ] {
            let error = classify(run(name), || panic!("not needed")).unwrap_err();
            assert!(
                matches!(error, AiError::BadResponse { .. }),
                "{name}: {error:?}"
            );
        }
        for text in ["", "Error: unknown option --json-schema", "[1, 2]"] {
            assert!(
                matches!(parse_output::<FolderReport>(text), Run::Malformed(_)),
                "{text}"
            );
        }
    }

    #[test]
    fn a_long_detail_is_cut() {
        let long = "x".repeat(5_000);
        let output = serde_json::json!({ "is_error": true, "result": long }).to_string();
        match parse_output::<FolderReport>(&output) {
            Run::Failed { detail, .. } => assert!(detail.chars().count() <= MAX_DETAIL + 1),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn auth_status_reads_only_three_fields() {
        let status = signed_in().unwrap();
        assert!(status.logged_in);
        assert_eq!(status.auth_method.as_deref(), Some("claude.ai"));
        assert_eq!(status.subscription_type.as_deref(), Some("pro"));
        assert!(!signed_out().unwrap().logged_in);
        // The account's e-mail and organization never get into Barrendero.
        let with_account =
            r#"{"loggedIn": true, "email": "ana@example.com", "orgName": "Ana's Org"}"#;
        let status = parse_auth_status(with_account).unwrap();
        let shown = format!("{status:?}");
        assert!(!shown.contains("ana@example.com") && !shown.contains("Ana's Org"));
        assert!(parse_auth_status("not json").is_none());
    }

    #[test]
    fn the_version_of_claude_code() {
        assert_eq!(parse_version("2.1.332 (Claude Code)\n"), Some((2, 1, 332)));
        assert_eq!(parse_version("2.1.220"), Some((2, 1, 220)));
        assert!(parse_version("2.1.220 (Claude Code)").unwrap() >= MIN_VERSION);
        assert!(parse_version("2.0.9 (Claude Code)").unwrap() < MIN_VERSION);
        assert_eq!(parse_version("Claude Code"), None);
        assert_eq!(parse_version(""), None);
    }

    #[test]
    fn errors_serialize_as_codes() {
        let value = serde_json::to_value(AiError::NotLoggedIn {
            detail: "x".to_owned(),
        })
        .unwrap();
        assert_eq!(
            value,
            serde_json::json!({ "code": "notLoggedIn", "detail": "x" })
        );
        assert_eq!(
            serde_json::to_value(AiError::NotInstalled).unwrap(),
            serde_json::json!({ "code": "notInstalled" })
        );
    }

    /// harden-ai-explain D4: whatever Claude Code lets through, the report is cut to what the
    /// schema allows, in Claude's order, with shortened texts.
    #[test]
    fn too_many_recommendations_and_long_texts_are_cut() {
        use crate::ai::report::{
            DriveReport, FolderReport, MAX_DRIVE_RECOMMENDATIONS, MAX_FOLDER_RECOMMENDATIONS,
            MAX_REASON_CHARS, MAX_TEXT_CHARS,
        };
        let Run::Answer(answer) = parse_output::<FolderReport>(&fixture("synthetic-too-many.json"))
        else {
            panic!("an answer");
        };
        let report = answer.report;
        assert_eq!(report.recommendations.len(), MAX_FOLDER_RECOMMENDATIONS);
        assert_eq!(
            report.recommendations[0].path,
            "~/Library/Developer/Carpeta 00"
        );
        assert_eq!(
            report.recommendations[11].path,
            "~/Library/Developer/Carpeta 11"
        );
        let reason = &report.recommendations[0].reason;
        assert_eq!(reason.chars().count(), MAX_REASON_CHARS + 1);
        assert!(reason.starts_with("Ñandú ") && reason.ends_with("á…"));
        assert_eq!(report.recommendations[1].reason, "Ñandú motivo 1");
        assert_eq!(report.summary.chars().count(), MAX_TEXT_CHARS + 1);
        assert!(report.summary.ends_with("é…"));

        let Run::Answer(answer) =
            parse_output::<DriveReport>(&fixture("synthetic-drive-too-many.json"))
        else {
            panic!("an answer");
        };
        assert_eq!(
            answer.report.recommendations.len(),
            MAX_DRIVE_RECOMMENDATIONS
        );
        assert_eq!(answer.report.overview.chars().count(), MAX_TEXT_CHARS + 1);
        // A real answer is well under the limits and stays as it is.
        let Run::Answer(real) = parse_output::<FolderReport>(&fixture("success.json")) else {
            panic!("an answer");
        };
        let raw: Value = serde_json::from_str(&fixture("success.json")).unwrap();
        assert_eq!(real.report.summary, raw["structured_output"]["summary"]);
        assert_eq!(real.report.recommendations.len(), 5);
    }
}
