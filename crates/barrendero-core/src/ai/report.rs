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

/// The JSON Schema of [`FolderReport`], for `--json-schema`.
pub fn folder_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["summary", "recommendations"],
        "properties": {
            "summary": { "type": "string" },
            "recommendations": {
                "type": "array",
                "maxItems": MAX_FOLDER_RECOMMENDATIONS,
                "items": recommendation_schema()
            }
        }
    })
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

    #[test]
    fn only_delete_and_delete_contents_delete() {
        let deleting: Vec<Action> = Action::ALL.into_iter().filter(|a| a.deletes()).collect();
        assert_eq!(deleting, [Action::Delete, Action::DeleteContents]);
    }
}
