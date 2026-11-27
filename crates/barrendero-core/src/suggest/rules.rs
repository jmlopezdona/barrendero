//! The suggestion rules as data (RF-SUG-4; D1 of `add-suggestion-rules`): read from
//! `rules/suggestions.toml`, which is built into the binary, and checked before use.

use std::collections::HashSet;
use std::fmt;
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::kind::Os;

/// The rules file built into the app.
pub const BUILTIN_RULES: &str = include_str!("../../../../rules/suggestions.toml");

/// Smallest total worth suggesting when a rule does not say: 50 MB.
pub const DEFAULT_MIN_BYTES: u64 = 50_000_000;

/// Where a suggestion is shown in the UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum Group {
    Dev,
    Caches,
    System,
    Downloads,
}

/// Whether deleting it is safe (it comes back by itself) or worth a look first (RF-SUG-2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum Safety {
    Safe,
    Review,
}

/// The systems a rule applies to.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RuleOs {
    Macos,
    Windows,
    Any,
}

impl RuleOs {
    pub fn applies(self, os: Os) -> bool {
        match self {
            Self::Any => true,
            Self::Macos => os == Os::MacOs,
            Self::Windows => os == Os::Windows,
        }
    }
}

/// What a rule proposes to delete once it finds its folder.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Target {
    /// The folder itself.
    #[default]
    #[serde(rename = "self")]
    Itself,
    /// What is inside the folder, not the folder.
    Contents,
}

/// How a rule finds its folders.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Matcher {
    /// One folder: `~` for the home folder, `/` as the separator on every system.
    Path(String),
    /// Folders with this name anywhere (ignoring case), or only inside `under`.
    Name { name: String, under: Option<String> },
}

/// One checked rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rule {
    pub id: String,
    pub os: RuleOs,
    pub group: Group,
    pub safety: Safety,
    pub matcher: Matcher,
    pub target: Target,
    /// A file that must exist next to the folder.
    pub sibling: Option<String>,
    /// Nothing in the folder or directly inside it changed for these days.
    pub older_than_days: Option<u32>,
    pub min_bytes: u64,
}

impl Rule {
    /// Whether this rule needs to look at the disk (D4).
    pub fn has_conditions(&self) -> bool {
        self.sibling.is_some() || self.older_than_days.is_some()
    }
}

/// Why a rules file cannot be used.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RuleError {
    /// The rule at fault, when known.
    pub id: Option<String>,
    pub reason: String,
}

impl fmt::Display for RuleError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.id {
            Some(id) => write!(f, "rule {id}: {}", self.reason),
            None => write!(f, "{}", self.reason),
        }
    }
}

impl std::error::Error for RuleError {}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RawFile {
    #[serde(default)]
    rule: Vec<RawRule>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RawRule {
    id: String,
    os: RuleOs,
    group: Group,
    safety: Safety,
    path: Option<String>,
    name: Option<String>,
    under: Option<String>,
    #[serde(default)]
    target: Target,
    sibling: Option<String>,
    older_than_days: Option<u32>,
    min_bytes: Option<u64>,
}

/// Reads and checks a rules file.
///
/// # Errors
/// The first rule that is malformed, with the reason.
pub fn parse(text: &str) -> Result<Vec<Rule>, RuleError> {
    let raw: RawFile = toml::from_str(text).map_err(|e| RuleError {
        id: None,
        reason: e.to_string(),
    })?;
    let mut seen = HashSet::new();
    let mut rules = Vec::with_capacity(raw.rule.len());
    for rule in raw.rule {
        let fail = |reason: &str| RuleError {
            id: Some(rule.id.clone()),
            reason: reason.to_owned(),
        };
        if !is_kebab(&rule.id) {
            return Err(fail("the id must be kebab-case"));
        }
        if !seen.insert(rule.id.clone()) {
            return Err(fail("the id is repeated"));
        }
        let matcher = match (rule.path, rule.name) {
            (Some(path), None) => {
                if rule.under.is_some() {
                    return Err(fail("`under` only goes with `name`"));
                }
                if !valid_path(rule.os, &path) {
                    return Err(fail("invalid `path`"));
                }
                Matcher::Path(path)
            }
            (None, Some(name)) => {
                if rule.target == Target::Contents {
                    return Err(fail("`target = \"contents\"` only goes with `path`"));
                }
                if !valid_name(&name) {
                    return Err(fail("invalid `name`"));
                }
                if let Some(under) = &rule.under
                    && !valid_path(rule.os, under)
                {
                    return Err(fail("invalid `under`"));
                }
                Matcher::Name {
                    name,
                    under: rule.under,
                }
            }
            _ => return Err(fail("a rule needs exactly one of `path` and `name`")),
        };
        if let Some(sibling) = &rule.sibling
            && !valid_name(sibling)
        {
            return Err(fail("invalid `sibling`"));
        }
        if rule.older_than_days == Some(0) {
            return Err(fail("`older_than_days` must be at least 1"));
        }
        rules.push(Rule {
            id: rule.id,
            os: rule.os,
            group: rule.group,
            safety: rule.safety,
            matcher,
            target: rule.target,
            sibling: rule.sibling,
            older_than_days: rule.older_than_days,
            min_bytes: rule.min_bytes.unwrap_or(DEFAULT_MIN_BYTES),
        });
    }
    Ok(rules)
}

/// The rules built into the app, read once.
///
/// # Errors
/// When `rules/suggestions.toml` is malformed, which `cargo test` rules out.
pub fn builtin() -> Result<&'static [Rule], RuleError> {
    static RULES: OnceLock<Result<Vec<Rule>, RuleError>> = OnceLock::new();
    RULES
        .get_or_init(|| parse(BUILTIN_RULES))
        .as_ref()
        .map(Vec::as_slice)
        .map_err(Clone::clone)
}

fn is_kebab(id: &str) -> bool {
    !id.is_empty()
        && !id.starts_with('-')
        && !id.ends_with('-')
        && !id.contains("--")
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// A single file or folder name.
fn valid_name(name: &str) -> bool {
    !name.is_empty() && name != "." && name != ".." && !name.contains(['/', '\\', '\0'])
}

/// `~` or `~/…` on every system, `/…` on macOS and `X:/…` on Windows, with `/` as separator
/// and no `.` or `..`.
fn valid_path(os: RuleOs, path: &str) -> bool {
    if path.contains(['\\', '\0']) {
        return false;
    }
    let rest = if path == "~" {
        ""
    } else if let Some(rest) = path.strip_prefix("~/") {
        rest
    } else if let Some(rest) = path.strip_prefix('/') {
        if os != RuleOs::Macos {
            return false;
        }
        rest
    } else {
        let bytes = path.as_bytes();
        let drive = bytes.len() >= 3
            && bytes[0].is_ascii_alphabetic()
            && bytes[1] == b':'
            && bytes[2] == b'/';
        if !drive || os != RuleOs::Windows {
            return false;
        }
        &path[3..]
    };
    rest.is_empty() || rest.split('/').all(valid_name)
}

/// The rule path `path` as a path of `os`, with `~` replaced by `home`; `None` without a home
/// folder for a path under `~`.
pub fn expand(os: Os, path: &str, home: Option<&std::path::Path>) -> Option<String> {
    let sep = match os {
        Os::MacOs => "/",
        Os::Windows => "\\",
    };
    let (start, rest) = if path == "~" {
        (home?.to_string_lossy().into_owned(), "")
    } else if let Some(rest) = path.strip_prefix("~/") {
        (home?.to_string_lossy().into_owned(), rest)
    } else {
        return Some(path.replace('/', sep));
    };
    let mut out = start.trim_end_matches(['/', '\\']).to_owned();
    for name in rest.split('/').filter(|n| !n.is_empty()) {
        out.push_str(sep);
        out.push_str(name);
    }
    if out.is_empty() {
        out.push_str(sep);
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn one(text: &str) -> Result<Vec<Rule>, RuleError> {
        parse(&format!("[[rule]]\n{text}"))
    }

    const BASE: &str = "id = \"r\"\nos = \"any\"\ngroup = \"dev\"\nsafety = \"safe\"\n";

    #[test]
    fn the_builtin_rules_are_valid() {
        let rules = builtin().expect("rules/suggestions.toml is valid");
        assert!(rules.len() >= 10);
        for rule in rules {
            if rule.target == Target::Contents {
                assert!(matches!(rule.matcher, Matcher::Path(_)), "{}", rule.id);
            }
        }
        assert!(rules.iter().any(|r| r.id == "node-modules"
            && r.sibling.as_deref() == Some("package.json")
            && r.older_than_days == Some(60)));
    }

    #[test]
    fn more_specific_rules_come_first() {
        let rules = builtin().unwrap();
        let at = |id: &str| rules.iter().position(|r| r.id == id).unwrap();
        assert!(at("homebrew-cache") < at("user-caches"));
    }

    #[test]
    fn a_rule_reads_with_its_defaults() {
        let rules = one(&format!("{BASE}path = \"~/.npm/_cacache\"")).unwrap();
        assert_eq!(rules[0].target, Target::Itself);
        assert_eq!(rules[0].min_bytes, DEFAULT_MIN_BYTES);
        assert!(!rules[0].has_conditions());
    }

    #[test]
    fn malformed_rules_are_rejected_with_the_reason() {
        let cases = [
            (
                "id = \"Bad Id\"\nos = \"any\"\ngroup = \"dev\"\nsafety = \"safe\"\npath = \"~\"",
                "kebab",
            ),
            (
                &format!("{BASE}path = \"~/a\"\nname = \"a\""),
                "exactly one",
            ),
            (BASE, "exactly one"),
            (
                &format!("{BASE}name = \"a\"\ntarget = \"contents\""),
                "contents",
            ),
            (&format!("{BASE}path = \"~/a\"\nunder = \"~\""), "under"),
            (&format!("{BASE}path = \"~\\\\a\""), "path"),
            (&format!("{BASE}path = \"/Library\""), "path"),
            (&format!("{BASE}path = \"~/a/../b\""), "path"),
            (&format!("{BASE}name = \"a/b\""), "name"),
            (&format!("{BASE}name = \"a\"\nsibling = \"x/y\""), "sibling"),
            (
                &format!("{BASE}name = \"a\"\nolder_than_days = 0"),
                "older_than_days",
            ),
        ];
        for (text, reason) in cases {
            let err = one(text).unwrap_err();
            assert!(err.reason.contains(reason), "{text}: {err}");
        }
    }

    #[test]
    fn unknown_fields_and_values_are_rejected() {
        for text in [
            format!("{BASE}path = \"~\"\ntitle = \"Caches\""),
            "id = \"r\"\nos = \"linux\"\ngroup = \"dev\"\nsafety = \"safe\"\npath = \"~\""
                .to_owned(),
            "id = \"r\"\nos = \"any\"\ngroup = \"games\"\nsafety = \"safe\"\npath = \"~\""
                .to_owned(),
            "id = \"r\"\nos = \"any\"\ngroup = \"dev\"\nsafety = \"maybe\"\npath = \"~\""
                .to_owned(),
        ] {
            assert!(one(&text).is_err(), "{text}");
        }
    }

    #[test]
    fn repeated_ids_are_rejected() {
        let text = format!("[[rule]]\n{BASE}path = \"~/a\"\n[[rule]]\n{BASE}path = \"~/b\"");
        assert!(parse(&text).unwrap_err().reason.contains("repeated"));
    }

    #[test]
    fn absolute_paths_belong_to_their_system() {
        let mac = "id = \"r\"\nos = \"macos\"\ngroup = \"dev\"\nsafety = \"safe\"\n";
        let win = "id = \"r\"\nos = \"windows\"\ngroup = \"dev\"\nsafety = \"safe\"\n";
        assert!(one(&format!("{mac}path = \"/Library/Caches\"")).is_ok());
        assert!(one(&format!("{win}path = \"C:/Windows/Temp\"")).is_ok());
        assert!(one(&format!("{mac}path = \"C:/Windows/Temp\"")).is_err());
        assert!(one(&format!("{win}path = \"/Library\"")).is_err());
    }

    #[test]
    fn rules_apply_only_to_their_system() {
        assert!(RuleOs::Macos.applies(Os::MacOs));
        assert!(!RuleOs::Macos.applies(Os::Windows));
        assert!(!RuleOs::Windows.applies(Os::MacOs));
        assert!(RuleOs::Any.applies(Os::Windows));
    }

    #[test]
    fn paths_expand_with_the_separator_of_each_system() {
        let mac = std::path::Path::new("/Users/ana");
        let win = std::path::Path::new(r"C:\Users\ana");
        assert_eq!(
            expand(Os::MacOs, "~/Library/Caches", Some(mac)).as_deref(),
            Some("/Users/ana/Library/Caches")
        );
        assert_eq!(
            expand(Os::Windows, "~/AppData/Local/Temp", Some(win)).as_deref(),
            Some(r"C:\Users\ana\AppData\Local\Temp")
        );
        assert_eq!(
            expand(Os::Windows, "C:/Windows/Temp", None).as_deref(),
            Some(r"C:\Windows\Temp")
        );
        assert_eq!(
            expand(Os::MacOs, "~", Some(mac)).as_deref(),
            Some("/Users/ana")
        );
        assert_eq!(expand(Os::MacOs, "~/x", None), None);
    }
}
