//! What Claude answers (design D5): the types and the JSON Schema given to Claude Code's
//! `--json-schema`, which validates the answer before Barrendero reads it again with `serde`.

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

/// What to do with a recommended folder. The UI translates it (RNF-9).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Delete,
    DeleteContents,
    Review,
    Keep,
    Move,
}

impl Action {
    pub const ALL: [Self; 5] = [
        Self::Delete,
        Self::DeleteContents,
        Self::Review,
        Self::Keep,
        Self::Move,
    ];

    /// Whether it frees space by deleting (so a protected folder cannot have it).
    pub fn deletes(self) -> bool {
        matches!(self, Self::Delete | Self::DeleteContents)
    }
}

/// «Seguro» or «Revisar»: the same as the suggestions of the rules (RF-SUG-2), so that the UI
/// shows the same badges.
pub use crate::suggest::Safety;

/// Every [`Safety`], for the schema.
const SAFETIES: [Safety; 2] = [Safety::Safe, Safety::Review];

/// One recommendation as Claude wrote it, before checking it against the tree.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RawRecommendation {
    pub path: String,
    pub action: Action,
    pub safety: Safety,
    pub reason: String,
    pub estimated_bytes: u64,
}

/// The answer for one folder (`task: explainFolder`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FolderReport {
    pub summary: String,
    pub recommendations: Vec<RawRecommendation>,
}

/// Recommendations Claude may give for one folder.
pub const MAX_FOLDER_RECOMMENDATIONS: usize = 12;

/// The answer for the whole drive (`task: analyzeDrive`, D2 of add-ai-drive-analysis): where
/// the space goes, and what the rules do not already suggest.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DriveReport {
    pub overview: String,
    pub recommendations: Vec<RawRecommendation>,
}

/// Recommendations Claude may give for a drive.
pub const MAX_DRIVE_RECOMMENDATIONS: usize = 15;

/// The longest `summary` or `overview` kept, in characters (harden-ai-explain D4).
pub const MAX_TEXT_CHARS: usize = 2_000;

/// The longest `reason` of a recommendation kept, in characters.
pub const MAX_REASON_CHARS: usize = 600;

/// A report cut down to what the schema allows, whatever Claude Code let through
/// (harden-ai-explain D4): the first recommendations, in Claude's order, and shortened texts.
pub trait Capped {
    #[must_use]
    fn capped(self) -> Self;
}

/// `text` with at most `max` characters, never cutting one in half; «…» if it was longer.
fn cap_text(mut text: String, max: usize) -> String {
    if let Some((cut, _)) = text.char_indices().nth(max) {
        text.truncate(cut);
        text.push('…');
    }
    text
}

fn cap_recommendations(mut list: Vec<RawRecommendation>, max: usize) -> Vec<RawRecommendation> {
    list.truncate(max);
    for rec in &mut list {
        rec.reason = cap_text(std::mem::take(&mut rec.reason), MAX_REASON_CHARS);
    }
    list
}

impl Capped for FolderReport {
    fn capped(self) -> Self {
        Self {
            summary: cap_text(self.summary, MAX_TEXT_CHARS),
            recommendations: cap_recommendations(self.recommendations, MAX_FOLDER_RECOMMENDATIONS),
        }
    }
}

impl Capped for DriveReport {
    fn capped(self) -> Self {
        Self {
            overview: cap_text(self.overview, MAX_TEXT_CHARS),
            recommendations: cap_recommendations(self.recommendations, MAX_DRIVE_RECOMMENDATIONS),
        }
    }
}

fn codes<T: Serialize>(values: &[T]) -> Vec<Value> {
    values
        .iter()
        .map(|v| serde_json::to_value(v).unwrap_or(Value::Null))
        .collect()
}

/// The schema of one recommendation.
fn recommendation_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["path", "action", "safety", "reason", "estimatedBytes"],
        "properties": {
            "path": { "type": "string" },
            "action": { "type": "string", "enum": codes(&Action::ALL) },
            "safety": { "type": "string", "enum": codes(&SAFETIES) },
            "reason": { "type": "string" },
            "estimatedBytes": { "type": "integer", "minimum": 0 }
        }
    })
}

/// A report with one text (`text_field`) and its recommendations.
fn report_schema(text_field: &str, max: usize) -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": [text_field, "recommendations"],
        "properties": {
            text_field: { "type": "string" },
            "recommendations": {
                "type": "array",
                "maxItems": max,
                "items": recommendation_schema()
            }
        }
    })
}

/// The JSON Schema of [`FolderReport`], for `--json-schema`.
pub fn folder_schema() -> Value {
    report_schema("summary", MAX_FOLDER_RECOMMENDATIONS)
}

/// The JSON Schema of [`DriveReport`], for `--json-schema`.
pub fn drive_schema() -> Value {
    report_schema("overview", MAX_DRIVE_RECOMMENDATIONS)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(name: &str) -> Value {
        let path = format!("{}/tests/fixtures/ai/{name}", env!("CARGO_MANIFEST_DIR"));
        serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
    }

    #[test]
    fn the_schema_lists_the_codes_of_the_rust_types() {
        let schema = folder_schema();
        let item = &schema["properties"]["recommendations"]["items"]["properties"];
        let actions: Vec<&str> = item["action"]["enum"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap())
            .collect();
        assert_eq!(
            actions,
            ["delete", "deleteContents", "review", "keep", "move"]
        );
        assert_eq!(item["safety"]["enum"], json!(["safe", "review"]));
        // The schema and the type ask for the same fields.
        let required = &schema["properties"]["recommendations"]["items"]["required"];
        let sample = RawRecommendation {
            path: "~/x".to_owned(),
            action: Action::Keep,
            safety: Safety::Review,
            reason: "r".to_owned(),
            estimated_bytes: 1,
        };
        let keys: Vec<String> = serde_json::to_value(sample)
            .unwrap()
            .as_object()
            .unwrap()
            .keys()
            .cloned()
            .collect();
        let mut required: Vec<String> = required
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap().to_owned())
            .collect();
        required.sort();
        let mut keys = keys;
        keys.sort();
        assert_eq!(keys, required);
    }

    /// The answer Claude Code gave with this schema (recorded in the spike, 1.1).
    #[test]
    fn a_real_answer_reads_as_a_folder_report() {
        let output = fixture("success.json");
        let report: FolderReport =
            serde_json::from_value(output["structured_output"].clone()).unwrap();
        assert_eq!(report.recommendations.len(), 5);
        assert_eq!(report.recommendations[0].action, Action::DeleteContents);
        assert_eq!(report.recommendations[0].safety, Safety::Safe);
        assert!(report.summary.contains("Developer"));
    }

    #[test]
    fn an_unknown_action_is_not_a_report() {
        let output = fixture("synthetic-bad-schema.json");
        assert!(
            serde_json::from_value::<FolderReport>(output["structured_output"].clone()).is_err()
        );
    }

    /// The keys of a serialized value, sorted.
    fn keys(value: &Value) -> Vec<String> {
        let mut keys: Vec<String> = value.as_object().unwrap().keys().cloned().collect();
        keys.sort();
        keys
    }

    fn strings(value: &Value) -> Vec<String> {
        let mut out: Vec<String> = value
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap().to_owned())
            .collect();
        out.sort();
        out
    }

    #[test]
    fn the_drive_schema_is_valid_json_and_matches_the_rust_type() {
        let schema = drive_schema();
        // What Claude Code receives in `--json-schema`: one JSON argument.
        let text = schema.to_string();
        assert_eq!(serde_json::from_str::<Value>(&text).unwrap(), schema);
        assert_eq!(schema["properties"]["recommendations"]["maxItems"], 15);
        // The same recommendation as a folder's.
        assert_eq!(
            schema["properties"]["recommendations"]["items"],
            folder_schema()["properties"]["recommendations"]["items"]
        );
        let sample = DriveReport {
            overview: "o".to_owned(),
            recommendations: Vec::new(),
        };
        let value = serde_json::to_value(sample).unwrap();
        assert_eq!(keys(&value), strings(&schema["required"]));
        assert_eq!(keys(&value), keys(&schema["properties"]));
        // A folder report is not a drive report, nor the other way round.
        let folder = json!({ "summary": "s", "recommendations": [] });
        assert!(serde_json::from_value::<DriveReport>(folder).is_err());
        assert!(serde_json::from_value::<FolderReport>(value).is_err());
    }

    /// The answer Claude Code gave for a drive (recorded by hand with Haiku, 2.3).
    #[test]
    fn a_real_answer_reads_as_a_drive_report() {
        let output = fixture("drive-success.json");
        let report: DriveReport =
            serde_json::from_value(output["structured_output"].clone()).unwrap();
        assert_ne!(report.overview.trim(), "");
        assert!(report.recommendations.len() <= MAX_DRIVE_RECOMMENDATIONS);
        assert_ne!(report.recommendations.len(), 0);
    }

    #[test]
    fn only_delete_and_delete_contents_delete() {
        let deleting: Vec<Action> = Action::ALL.into_iter().filter(|a| a.deletes()).collect();
        assert_eq!(deleting, [Action::Delete, Action::DeleteContents]);
    }
}
