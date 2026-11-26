//! Paths Barrendero never deletes (RF-PRT-1), and the guard every deletion goes through
//! (RF-PRT-2). Design D1–D5 of `add-protected-paths`.
//!
//! One table of rules per system, kept in a trie of normalized names, answers two questions that
//! never disagree: whether a path is protected ([`Protector::check`], [`Protector::guard`]) and
//! whether a node of a scanned tree is ([`ProtectedNodes`]). A rule protects a folder itself, a
//! folder and everything inside, or each direct child of a folder; and any folder that holds a
//! rule is protected too, because deleting it would delete the rule's path.

mod nodes;
mod rules;

use std::path::{Path, PathBuf};

use serde::Serialize;
use unicode_normalization::UnicodeNormalization;

use crate::kind::Os;

pub use nodes::ProtectedNodes;
pub use rules::{
    MACOS_HOME, MACOS_ITSELF, MACOS_SUBTREE, MACOS_USERS, MACOS_VOLUME_SUBTREE, WINDOWS_HOME,
    WINDOWS_ITSELF, WINDOWS_SUBTREE, WINDOWS_USERS, WINDOWS_VOLUME_ITSELF, WINDOWS_VOLUME_SUBTREE,
};

/// Why a path is protected. The rule is shown as it was written (`/System`, `C:\Windows`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "code", content = "rule", rename_all = "camelCase")]
pub enum Protection {
    /// The path is protected itself: a drive's root, a rule or a child of a `Children` rule.
    Itself,
    /// The path is inside a folder protected with everything it holds.
    Inside(String),
    /// The path holds a protected path, which deleting it would delete.
    Contains(String),
}

/// A deletion the guard refuses.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProtectedError {
    pub path: PathBuf,
    pub protection: Protection,
}

impl std::fmt::Display for ProtectedError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} is protected", self.path.display())
    }
}

impl std::error::Error for ProtectedError {}

/// What the rules need from the machine (D2): the app layer fills it with the folders the OS
/// reports, the tests with synthetic ones.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ProtectedInputs {
    /// The user's home folder; without it the rules under `~` do not apply.
    pub home: Option<PathBuf>,
    /// Standard folders wherever they really are (Desktop moved to `OneDrive`…), protected
    /// themselves on top of the ones under `home`.
    pub standard_dirs: Vec<PathBuf>,
    /// Drive of the system rules on Windows (`C:`).
    pub system_drive: String,
    /// The folder Barrendero runs from, protected with everything inside.
    pub app_dir: Option<PathBuf>,
}

impl ProtectedInputs {
    /// The inputs of this machine without the OS's standard folders: the home folder, the
    /// system drive and the folder of the running executable.
    pub fn from_env() -> Self {
        Self {
            home: std::env::home_dir(),
            standard_dirs: Vec::new(),
            system_drive: std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_owned()),
            app_dir: std::env::current_exe()
                .ok()
                .map(|exe| app_dir_of(Os::current(), &exe)),
        }
    }
}

/// The folder to protect for an executable: on macOS the `.app` bundle that holds it, if any;
/// otherwise the executable's folder.
pub fn app_dir_of(os: Os, exe: &Path) -> PathBuf {
    if os == Os::MacOs
        && let Some(bundle) = exe.ancestors().find(|dir| {
            dir.extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case("app"))
        })
    {
        return bundle.to_path_buf();
    }
    // By text, so that a Windows path reads the same on a Mac (tests).
    let text = exe.to_string_lossy();
    let separators: &[char] = match os {
        Os::MacOs => &['/'],
        Os::Windows => &['\\', '/'],
    };
    match text.rfind(separators) {
        Some(0) => PathBuf::from(&text[..1]),
        Some(end) => PathBuf::from(&text[..end]),
        None => exe.to_path_buf(),
    }
}

/// A path as comparable names: lowercase, NFC, without `.` or `..`, and with the aliases of each
/// system resolved (D3). `volume` is how many leading names make up its drive's root.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Normalized {
    pub names: Vec<String>,
    pub volume: usize,
}

/// One name as the rules compare it.
pub fn normalize_name(name: &str) -> String {
    name.to_lowercase().nfc().collect()
}

/// Normalizes `path` with the conventions of `os` (a Windows path can be read on a Mac).
pub fn normalize(os: Os, path: &Path) -> Normalized {
    let text = path.to_string_lossy();
    match os {
        Os::MacOs => {
            let mut names = resolve_dots(text.split('/'), 0);
            if names.len() >= 3 && names[..3] == ["system", "volumes", "data"] {
                // Firmlink: the data volume shows the same folders as `/`.
                names.drain(..3);
            }
            if names
                .first()
                .is_some_and(|first| ["etc", "var", "tmp"].contains(&first.as_str()))
            {
                names.insert(0, "private".to_owned());
            }
            let volume = if names.len() >= 2 && names[0] == "volumes" {
                2
            } else {
                0
            };
            Normalized { names, volume }
        }
        Os::Windows => {
            let text = text.replace('/', "\\");
            let (rest, unc) = if let Some(rest) = text.strip_prefix(r"\\?\UNC\") {
                (rest, true)
            } else if let Some(rest) = text.strip_prefix(r"\\?\") {
                (rest, false)
            } else if let Some(rest) = text.strip_prefix(r"\\") {
                (rest, true)
            } else {
                (text.as_str(), false)
            };
            let volume = if unc {
                2
            } else {
                usize::from(rest.as_bytes().get(1) == Some(&b':'))
            };
            let names = resolve_dots(rest.split('\\'), volume);
            let volume = volume.min(names.len());
            Normalized { names, volume }
        }
    }
}

/// The names of `parts` without empty ones and `.`, with `..` dropping the previous name but
/// never one of the first `keep`.
fn resolve_dots<'a>(parts: impl Iterator<Item = &'a str>, keep: usize) -> Vec<String> {
    let mut names: Vec<String> = Vec::new();
    for part in parts {
        match part {
            "" | "." => {}
            ".." => {
                if names.len() > keep {
                    names.pop();
                }
            }
            name => names.push(normalize_name(name)),
        }
    }
    names
}

/// One name of the rules. `rule` is the rule as written, where one ends.
#[derive(Debug, Clone, Default)]
struct TrieNode {
    children: Vec<(String, u32)>,
    itself: bool,
    subtree: bool,
    /// Each direct child is protected itself (`/Users/*`).
    children_protected: bool,
    rule: Option<String>,
}

/// Rules as a tree of normalized names; index 0 is the top.
#[derive(Debug, Clone)]
struct Trie {
    nodes: Vec<TrieNode>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Shape {
    Itself,
    Subtree,
    Children,
}

impl Trie {
    fn new() -> Self {
        Self {
            nodes: vec![TrieNode::default()],
        }
    }

    fn insert(&mut self, names: &[String], shape: Shape, rule: &str) {
        let mut at = 0usize;
        for name in names {
            at = if let Some(next) = self.child(at, name) {
                next
            } else {
                let next = self.nodes.len();
                let index = u32::try_from(next).expect("few rules");
                self.nodes[at].children.push((name.clone(), index));
                self.nodes.push(TrieNode::default());
                next
            };
        }
        let node = &mut self.nodes[at];
        match shape {
            Shape::Itself => node.itself = true,
            Shape::Subtree => node.subtree = true,
            Shape::Children => node.children_protected = true,
        }
        node.rule.get_or_insert_with(|| rule.to_owned());
    }

    fn child(&self, at: usize, name: &str) -> Option<usize> {
        self.nodes[at]
            .children
            .iter()
            .find(|(known, _)| known == name)
            .map(|&(_, next)| next as usize)
    }

    /// The first rule below `at`, to say what a folder holds.
    fn rule_below(&self, at: usize) -> String {
        let mut stack: Vec<usize> = self.nodes[at]
            .children
            .iter()
            .map(|&(_, n)| n as usize)
            .collect();
        stack.reverse();
        while let Some(n) = stack.pop() {
            if let Some(rule) = &self.nodes[n].rule {
                return rule.clone();
            }
            stack.extend(
                self.nodes[n]
                    .children
                    .iter()
                    .rev()
                    .map(|&(_, c)| c as usize),
            );
        }
        String::new()
    }

    /// The protection of `names` under these rules, ignoring the drive's root.
    fn check(&self, names: &[String]) -> Option<Protection> {
        let mut at = 0usize;
        for (i, name) in names.iter().enumerate() {
            let node = &self.nodes[at];
            if node.subtree {
                return Some(Protection::Inside(node.rule.clone().unwrap_or_default()));
            }
            if let Some(next) = self.child(at, name) {
                at = next;
            } else {
                let last = i + 1 == names.len();
                return (last && node.children_protected).then_some(Protection::Itself);
            }
        }
        let node = &self.nodes[at];
        if node.itself || node.subtree {
            Some(Protection::Itself)
        } else if !node.children.is_empty() {
            Some(Protection::Contains(self.rule_below(at)))
        } else {
            None
        }
    }
}

/// The protected paths of one system and one machine.
#[derive(Debug, Clone)]
pub struct Protector {
    os: Os,
    /// Absolute rules.
    paths: Trie,
    /// Rules relative to the root of every drive.
    volume: Trie,
}

impl Protector {
    /// The rules of `os` for the machine described by `inputs`.
    pub fn new(os: Os, inputs: &ProtectedInputs) -> Self {
        let mut protector = Self {
            os,
            paths: Trie::new(),
            volume: Trie::new(),
        };
        let drive = if inputs.system_drive.is_empty() {
            "C:"
        } else {
            inputs.system_drive.as_str()
        };
        let system = |rule: &str| match rule.strip_prefix("C:") {
            Some(rest) => format!("{drive}{rest}"),
            None => rule.to_owned(),
        };
        let (subtree, itself, users, home_rules, sep) = match os {
            Os::MacOs => (MACOS_SUBTREE, MACOS_ITSELF, MACOS_USERS, MACOS_HOME, '/'),
            Os::Windows => (
                WINDOWS_SUBTREE,
                WINDOWS_ITSELF,
                WINDOWS_USERS,
                WINDOWS_HOME,
                '\\',
            ),
        };
        for rule in subtree {
            protector.add(&system(rule), Shape::Subtree);
        }
        for rule in itself {
            protector.add(&system(rule), Shape::Itself);
        }
        for rule in users {
            protector.add(&system(rule), Shape::Children);
        }
        if let Some(home) = &inputs.home {
            let home = home.to_string_lossy();
            protector.add(&home, Shape::Itself);
            for rule in home_rules {
                let home = home.trim_end_matches(['/', '\\']);
                protector.add(&format!("{home}{sep}{rule}"), Shape::Itself);
            }
        }
        for dir in &inputs.standard_dirs {
            protector.add(&dir.to_string_lossy(), Shape::Itself);
        }
        if let Some(app) = &inputs.app_dir {
            protector.add(&app.to_string_lossy(), Shape::Subtree);
        }
        let (volume_subtree, volume_itself): (&[&str], &[&str]) = match os {
            Os::MacOs => (MACOS_VOLUME_SUBTREE, &[]),
            Os::Windows => (WINDOWS_VOLUME_SUBTREE, WINDOWS_VOLUME_ITSELF),
        };
        for (rules, shape) in [
            (volume_subtree, Shape::Subtree),
            (volume_itself, Shape::Itself),
        ] {
            for rule in rules {
                protector
                    .volume
                    .insert(&[normalize_name(rule)], shape, rule);
            }
        }
        protector
    }

    /// No rules but `subtree`, each protected with everything inside: **only for tests** (of
    /// the guard and of deleting, also in the app), which run in temporary folders that the
    /// real rules may protect (`/private` on macOS).
    #[doc(hidden)]
    pub fn only(os: Os, subtree: &[&Path]) -> Self {
        let mut protector = Self {
            os,
            paths: Trie::new(),
            volume: Trie::new(),
        };
        for path in subtree {
            protector.add(&path.to_string_lossy(), Shape::Subtree);
        }
        protector
    }

    /// The rules of this machine (see [`ProtectedInputs::from_env`]).
    pub fn for_this_machine() -> Self {
        Self::new(Os::current(), &ProtectedInputs::from_env())
    }

    pub fn os(&self) -> Os {
        self.os
    }

    fn add(&mut self, rule: &str, shape: Shape) {
        let names = normalize(self.os, Path::new(rule)).names;
        self.paths.insert(&names, shape, rule);
    }

    /// Whether `path` is protected, and why. Pure: it never reads the disk.
    pub fn check(&self, path: &Path) -> Option<Protection> {
        let normalized = normalize(self.os, path);
        self.check_normalized(&normalized)
    }

    fn check_normalized(&self, path: &Normalized) -> Option<Protection> {
        if path.names.len() == path.volume {
            // The root of a drive.
            return Some(Protection::Itself);
        }
        self.paths
            .check(&path.names)
            .or_else(|| self.volume.check(&path.names[path.volume..]))
    }

    /// The guard every deletion goes through (RF-PRT-2): refuses `path` if it is protected, as
    /// written, with the links of its folder resolved on disk, or, when it exists and is not a
    /// link itself, as its whole real path (which also turns a Windows 8.3 short name such as
    /// `C:\PROGRA~1` into the long one). A link is never followed: deleting it leaves what it
    /// points to alone. Windows junctions count as links.
    ///
    /// # Errors
    ///
    /// [`ProtectedError`] with the reason when the deletion must not happen.
    pub fn guard(&self, path: &Path) -> Result<(), ProtectedError> {
        let refuse = |protection| ProtectedError {
            path: path.to_path_buf(),
            protection,
        };
        if let Some(protection) = self.check(path) {
            return Err(refuse(protection));
        }
        if let (Some(parent), Some(name)) = (path.parent(), path.file_name())
            && let Ok(real) = std::fs::canonicalize(parent)
            && let Some(protection) = self.check(&real.join(name))
        {
            return Err(refuse(protection));
        }
        let is_link =
            std::fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_symlink());
        if !is_link
            && let Ok(real) = std::fs::canonicalize(path)
            && let Some(protection) = self.check(&real)
        {
            return Err(refuse(protection));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests;
