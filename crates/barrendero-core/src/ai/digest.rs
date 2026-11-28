//! The summary of a folder sent to Claude (design D4 of add-ai-folder-explain, RF-AI-2): names,
//! sizes, counts, kind, protected and unreadable, the largest files and the bytes per extension.
//! Never the contents of a file. Its size does not depend on the disk: the tree is cut by depth,
//! by children per folder and by total entries, and what is left out is summed in `rest`.
//!
//! For the whole drive (D1 of add-ai-drive-analysis, RF-AI-5) the digest starts at the root with
//! its own budget ([`Budget::DRIVE`]) and adds the free space, the size of the Trash and the
//! suggestions the rules already made ([`DriveFacts`]), so that Claude looks for what they miss.

use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap, VecDeque};
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::paths::display_path;
use crate::kind::{Classifier, Kind, KindCtx, Os};
use crate::protected::ProtectedNodes;
use crate::suggest::{Group, Safety, Suggestion};
use crate::tree::{Flags, NodeId, Tree};
use crate::view::{chain, context};

/// How much of the tree goes into a digest.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Budget {
    /// Levels listed under the focus (the focus is level 0).
    pub max_depth: u32,
    /// Children listed per folder, the largest ones.
    pub per_folder: usize,
    /// Entries listed in total, the focus included, given level by level.
    pub max_entries: usize,
    /// Largest files listed.
    pub max_files: usize,
    /// Extensions listed, by bytes.
    pub max_extensions: usize,
    /// Nodes visited, largest first, to find the largest files and the extensions.
    pub walk_nodes: usize,
}

impl Budget {
    /// «¿Qué es esto?» of one folder (D4): 4 levels, 25 children per folder, 400 entries.
    pub const FOLDER: Budget = Budget {
        max_depth: 4,
        per_folder: 25,
        max_entries: 400,
        max_files: 20,
        max_extensions: 15,
        walk_nodes: 100_000,
    };

    /// The whole drive (D1 of add-ai-drive-analysis): deeper and narrower than a folder, because
    /// what hides on a drive is usually deep (`~/Library/Containers/<app>/Data/…`) and small
    /// siblings say little.
    pub const DRIVE: Budget = Budget {
        max_depth: 6,
        per_folder: 12,
        max_entries: 800,
        max_files: 25,
        max_extensions: 20,
        walk_nodes: 200_000,
    };
}

/// Folders of one rule suggestion listed in the digest of a drive, the largest ones.
pub const MAX_RULE_PATHS: usize = 10;

/// What the rules already suggest, as sent to Claude: the rule, its folders and its size.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleSuggestion {
    pub rule: String,
    pub group: Group,
    pub safety: Safety,
    /// The largest folders of the suggestion (at most [`MAX_RULE_PATHS`]), with `~`.
    pub paths: Vec<String>,
    /// Every folder of the suggestion, listed or not.
    pub count: u64,
    pub bytes: u64,
}

impl RuleSuggestion {
    /// The suggestions of `get_suggestions` (the same function of the core) as sent to Claude.
    /// Those with nothing to delete are left out: they only say why a rule found nothing.
    pub fn from_suggestions(
        tree: &Tree,
        os: Os,
        home: Option<&Path>,
        suggestions: &[Suggestion],
    ) -> Vec<RuleSuggestion> {
        suggestions
            .iter()
            .filter(|s| !s.nodes.is_empty())
            .map(|s| RuleSuggestion {
                rule: s.rule.clone(),
                group: s.group,
                safety: s.safety,
                // `nodes` come largest first.
                paths: s
                    .nodes
                    .iter()
                    .filter(|&&id| tree.contains(id))
                    .take(MAX_RULE_PATHS)
                    .map(|&id| display_path(tree, os, home, id))
                    .collect(),
                count: s.nodes.len() as u64,
                bytes: s.bytes,
            })
            .collect()
    }
}

/// What only the digest of a drive has (D1).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveFacts {
    /// Free space of the drive when asking.
    pub drive_free: u64,
    /// Bytes in the Trash of the drive; `null` when unknown (no access, or no Trash), never 0.
    pub trash_bytes: Option<u64>,
    /// What the rules already suggest, so that Claude does not repeat it.
    pub rule_suggestions: Vec<RuleSuggestion>,
}

/// What [`digest`] needs: the tree and how to read it.
#[derive(Debug, Clone, Copy)]
pub struct DigestInput<'a> {
    pub tree: &'a Tree,
    pub classifier: &'a Classifier,
    pub protected: &'a ProtectedNodes,
    pub os: Os,
    /// The user's home folder, shown as `~`.
    pub home: Option<&'a Path>,
    pub budget: Budget,
}

/// Counts and bytes left out of a list.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rest {
    pub count: u64,
    pub bytes: u64,
}

/// The folder asked about.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Focus {
    pub path: String,
    pub bytes: u64,
    pub files: u32,
    pub dirs: u32,
    pub kind: Kind,
    pub protected: bool,
}

/// One folder or large file of the cut tree.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    pub bytes: u64,
    pub files: u32,
    pub dirs: u32,
    pub kind: Kind,
    #[serde(default, skip_serializing_if = "is_false")]
    pub file: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub protected: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub unreadable: bool,
    /// Bytes of the files directly in the folder that are not nodes («Otros ficheros»).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub other_files_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<Entry>,
    /// Children not listed (by the budget).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rest: Option<Rest>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileBytes {
    pub path: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExtensionBytes {
    pub ext: String,
    pub bytes: u64,
    pub count: u64,
}

/// The summary of a folder, as sent to Claude.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Digest {
    /// `macos` or `windows`.
    pub os: String,
    pub focus: Focus,
    pub tree: Entry,
    /// The largest files found, largest first.
    pub largest_files: Vec<FileBytes>,
    /// Bytes per extension of those files. The tree only has a node for large files, so this
    /// is not every file of the folder (`extensionsFrom: "largeFiles"`).
    pub extensions: Vec<ExtensionBytes>,
    pub extensions_from: String,
    /// Everything left out of `tree`, summed.
    pub truncated: Rest,
    /// Only in the digest of a drive ([`drive_digest`]).
    #[serde(default, flatten, skip_serializing_if = "Option::is_none")]
    pub drive: Option<DriveFacts>,
}

#[expect(
    clippy::trivially_copy_pass_by_ref,
    reason = "serde's skip_serializing_if signature"
)]
fn is_false(value: &bool) -> bool {
    !*value
}

/// A node waiting to be turned into an [`Entry`].
struct Pending {
    id: NodeId,
    ctx: KindCtx,
    inside: bool,
    depth: u32,
    children: Vec<usize>,
    rest: Option<Rest>,
}

/// The digest of `node`, or `None` if it is not in the tree or is a file. O(entries + visited
/// nodes), independent of the size of the folder beyond the budget.
pub fn digest(input: &DigestInput<'_>, node: NodeId) -> Option<Digest> {
    let DigestInput {
        tree,
        classifier,
        protected,
        os,
        home,
        budget,
    } = *input;
    if !tree.contains(node) || tree.flags(node).contains(Flags::FILE) {
        return None;
    }

    // The tree, level by level, so that a huge child does not use up the budget of its siblings.
    let focus_inside = protected.inside(tree, node);
    let mut nodes = vec![Pending {
        id: node,
        ctx: context(tree, classifier, &chain(tree, node)),
        inside: focus_inside,
        depth: 0,
        children: Vec::new(),
        rest: None,
    }];
    let mut queue = VecDeque::from([0usize]);
    while let Some(i) = queue.pop_front() {
        let (id, depth, ctx, inside) = (nodes[i].id, nodes[i].depth, nodes[i].ctx, nodes[i].inside);
        let flags = tree.flags(id);
        if flags.contains(Flags::FILE) || flags.contains(Flags::UNREADABLE) {
            continue;
        }
        let count = tree.child_count(id) as usize;
        let children_bytes = tree.total_bytes(id).saturating_sub(tree.own_bytes(id));
        let (mut listed, mut listed_bytes) = (0usize, 0u64);
        if depth < budget.max_depth {
            for child in tree.children(id) {
                if listed >= budget.per_folder || nodes.len() >= budget.max_entries {
                    break;
                }
                let is_file = tree.flags(child).contains(Flags::FILE);
                let child_inside = protected.child_inside(inside, child);
                nodes.push(Pending {
                    id: child,
                    ctx: classifier.child(&ctx, tree.name(child), is_file),
                    inside: child_inside,
                    depth: depth + 1,
                    children: Vec::new(),
                    rest: None,
                });
                let j = nodes.len() - 1;
                nodes[i].children.push(j);
                queue.push_back(j);
                listed += 1;
                listed_bytes += tree.total_bytes(child);
            }
        }
        if listed < count {
            nodes[i].rest = Some(Rest {
                count: (count - listed) as u64,
                bytes: children_bytes.saturating_sub(listed_bytes),
            });
        }
    }
    let truncated = nodes
        .iter()
        .filter_map(|p| p.rest)
        .fold(Rest::default(), |sum, r| Rest {
            count: sum.count + r.count,
            bytes: sum.bytes + r.bytes,
        });
    let mut entry = build(tree, protected, &nodes, 0);
    let focus_path = display_path(tree, os, home, node);
    if node == tree.root() {
        // The root's name is the whole scanned path: the user name must not leave the machine.
        entry.name.clone_from(&focus_path);
    }

    let (largest_files, extensions) = files_and_extensions(input, node);
    let (files, dirs) = tree.counts(node);
    Some(Digest {
        os: match os {
            Os::MacOs => "macos",
            Os::Windows => "windows",
        }
        .to_owned(),
        focus: Focus {
            path: focus_path,
            bytes: tree.total_bytes(node),
            files,
            dirs,
            kind: nodes[0].ctx.kind(),
            protected: protected.protected(focus_inside, node),
        },
        tree: entry,
        largest_files,
        extensions,
        extensions_from: "largeFiles".to_owned(),
        truncated,
        drive: None,
    })
}

/// The digest of the whole drive (D1): from the root of the tree, with `input.budget` (normally
/// [`Budget::DRIVE`]) and the facts of the drive. `None` only if the root is a file.
pub fn drive_digest(input: &DigestInput<'_>, facts: DriveFacts) -> Option<Digest> {
    let mut digest = digest(input, input.tree.root())?;
    digest.drive = Some(facts);
    Some(digest)
}

fn build(tree: &Tree, protected: &ProtectedNodes, nodes: &[Pending], i: usize) -> Entry {
    let p = &nodes[i];
    // `Tree::node` would go through every child to count the loose files: O(1) here instead.
    let flags = tree.flags(p.id);
    let file = flags.contains(Flags::FILE);
    let (files, dirs) = tree.counts(p.id);
    let own = tree.own_bytes(p.id);
    Entry {
        name: tree.name(p.id).to_owned(),
        bytes: tree.total_bytes(p.id),
        files,
        dirs,
        kind: p.ctx.kind(),
        file,
        protected: protected.protected(p.inside, p.id),
        unreadable: flags.contains(Flags::UNREADABLE),
        other_files_bytes: (!file && own > 0).then_some(own),
        children: p
            .children
            .iter()
            .map(|&j| build(tree, protected, nodes, j))
            .collect(),
        rest: p.rest,
    }
}

/// The largest files and the bytes per extension, visiting at most `walk_nodes` nodes, largest
/// first (children are sorted by size, so the walk goes where the bytes are).
fn files_and_extensions(
    input: &DigestInput<'_>,
    node: NodeId,
) -> (Vec<FileBytes>, Vec<ExtensionBytes>) {
    let tree = input.tree;
    let budget = input.budget;
    // The `max_files` largest so far, smallest on top (ties: the first found stays).
    let mut largest: BinaryHeap<Reverse<(u64, Reverse<usize>)>> = BinaryHeap::new();
    let mut by_ext: HashMap<String, (u64, u64)> = HashMap::new();
    let mut ext = String::new();
    let mut stack = vec![node];
    let mut visited = 0usize;
    while let Some(id) = stack.pop() {
        visited += 1;
        if tree.flags(id).contains(Flags::FILE) {
            let bytes = tree.total_bytes(id);
            largest.push(Reverse((bytes, Reverse(id.index()))));
            if largest.len() > budget.max_files {
                largest.pop();
            }
            if extension_into(tree.name(id), &mut ext) {
                if let Some(slot) = by_ext.get_mut(ext.as_str()) {
                    slot.0 += bytes;
                    slot.1 += 1;
                } else {
                    by_ext.insert(ext.clone(), (bytes, 1));
                }
            }
            continue;
        }
        // Only the children the walk can still visit, so that a folder with 1 M children costs
        // what the budget allows (they come largest first).
        let room = budget.walk_nodes.saturating_sub(visited + stack.len());
        let first = stack.len();
        stack.extend(tree.children(id).take(room));
        // Largest child last, so that it is popped first.
        stack[first..].reverse();
    }
    let mut files: Vec<(u64, usize)> = largest
        .into_iter()
        .map(|Reverse((bytes, Reverse(index)))| (bytes, index))
        .collect();
    files.sort_by_key(|&(bytes, index)| (Reverse(bytes), index));
    let largest = files
        .into_iter()
        .map(|(bytes, index)| FileBytes {
            path: display_path(tree, input.os, input.home, NodeId::from_index(index)),
            bytes,
        })
        .collect();
    let mut exts: Vec<ExtensionBytes> = by_ext
        .into_iter()
        .map(|(ext, (bytes, count))| ExtensionBytes { ext, bytes, count })
        .collect();
    exts.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.ext.cmp(&b.ext)));
    exts.truncate(budget.max_extensions);
    (largest, exts)
}

/// Writes the extension of a file name into `out` in lowercase, without the dot, and says
/// whether it has one (not for a name that only starts with a dot, like `.DS_Store`).
fn extension_into(name: &str, out: &mut String) -> bool {
    out.clear();
    match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && !ext.is_empty() && ext.len() <= 16 => {
            out.extend(ext.chars().flat_map(char::to_lowercase));
            true
        }
        _ => false,
    }
}

#[cfg(test)]
fn extension(name: &str) -> Option<String> {
    let mut out = String::new();
    extension_into(name, &mut out).then_some(out)
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeSet, HashMap};
    use std::ffi::OsStr;

    use serde_json::Value;

    use super::*;
    use crate::kind::home_for_tests;
    use crate::protected::{ProtectedInputs, Protector};
    use crate::tree::{TreeBuilder, UnreadableReason};

    const GB: u64 = 1_000_000_000;
    const MB: u64 = 1_000_000;

    /// A tree from `(path, bytes)` with `/` between names: every folder of the path is created
    /// and the last one gets `bytes` of loose files; a path ending in `!` is a large file, one
    /// ending in `?` a folder that could not be read.
    fn build_tree(root: &str, entries: &[(&str, u64)]) -> (Tree, HashMap<String, NodeId>) {
        let mut b = TreeBuilder::new(Path::new(root));
        let mut ids: HashMap<String, NodeId> = HashMap::new();
        for &(path, bytes) in entries {
            let (path, file) = path.strip_suffix('!').map_or((path, false), |p| (p, true));
            let (path, locked) = path.strip_suffix('?').map_or((path, false), |p| (p, true));
            let names: Vec<&str> = path.split('/').collect();
            let mut parent = b.root();
            let mut so_far = String::new();
            for (i, name) in names.iter().enumerate() {
                if !so_far.is_empty() {
                    so_far.push('/');
                }
                so_far.push_str(name);
                let last = i == names.len() - 1;
                parent = if let Some(&id) = ids.get(&so_far) {
                    id
                } else {
                    let id = if last && file {
                        b.add_file(parent, OsStr::new(name), bytes)
                    } else {
                        b.add_dir(parent, OsStr::new(name))
                    };
                    ids.insert(so_far.clone(), id);
                    id
                };
                if last && !file && bytes > 0 {
                    b.add_loose(parent, bytes, 3);
                }
            }
            if locked {
                b.mark_unreadable_for(parent, UnreadableReason::Denied);
            }
        }
        (b.finish(true), ids)
    }

    struct Fixture {
        tree: Tree,
        ids: HashMap<String, NodeId>,
        classifier: Classifier,
        protected: ProtectedNodes,
        os: Os,
        home: std::path::PathBuf,
    }

    impl Fixture {
        fn new(os: Os, root: &str, entries: &[(&str, u64)]) -> Self {
            let (tree, ids) = build_tree(root, entries);
            let home = home_for_tests(os);
            let protector = Protector::new(
                os,
                &ProtectedInputs {
                    home: Some(home.clone()),
                    standard_dirs: Vec::new(),
                    system_drive: "C:".to_owned(),
                    app_dir: None,
                },
            );
            let protected = ProtectedNodes::resolve(&protector, &tree);
            Self {
                classifier: Classifier::new(os, Some(&home), true),
                tree,
                ids,
                protected,
                os,
                home,
            }
        }

        fn digest_with(&self, path: &str, budget: Budget) -> Digest {
            let input = DigestInput {
                tree: &self.tree,
                classifier: &self.classifier,
                protected: &self.protected,
                os: self.os,
                home: Some(&self.home),
                budget,
            };
            digest(&input, self.ids[path]).expect("a folder")
        }

        fn digest(&self, path: &str) -> Digest {
            self.digest_with(path, Budget::FOLDER)
        }
    }

    fn mac() -> Fixture {
        Fixture::new(
            Os::MacOs,
            "/",
            &[
                ("Users/ana/Library/Developer/Xcode/DerivedData", 41 * GB),
                ("Users/ana/Library/Developer/CoreSimulator/Devices", 6 * GB),
                ("Users/ana/Library/Caches", 29 * GB),
                ("Users/ana/Library/Private?", 0),
                ("Users/ana/Movies/entrevista.mov!", 12 * GB),
                ("Users/ana/Movies/corto.MOV!", 2 * GB),
                ("Users/ana/Downloads/ubuntu.iso!", 6 * GB),
                ("Users/ana/Downloads", 3 * MB),
                ("Users/ana/.cache", 500 * MB),
                ("Users/luis/Library", GB),
            ],
        )
    }

    fn entries(entry: &Entry) -> usize {
        1 + entry.children.iter().map(entries).sum::<usize>()
    }

    fn find<'a>(entry: &'a Entry, name: &str) -> Option<&'a Entry> {
        if entry.name == name {
            return Some(entry);
        }
        entry.children.iter().find_map(|c| find(c, name))
    }

    #[test]
    fn the_focus_has_its_path_with_tilde_size_and_counts() {
        let f = mac();
        let d = f.digest("Users/ana/Library");
        assert_eq!(d.os, "macos");
        assert_eq!(d.focus.path, "~/Library");
        assert_eq!(d.focus.bytes, 76 * GB);
        assert_eq!(d.tree.name, "Library");
        assert_eq!(f.digest("Users/ana").focus.path, "~");
        // The O(1) counts are those of `Tree::node`.
        let info = f.tree.node(f.ids["Users/ana/Library"]);
        assert_eq!((d.focus.files, d.focus.dirs), (info.files, info.dirs));
    }

    #[test]
    fn another_users_folder_is_not_shortened() {
        let f = mac();
        assert_eq!(
            f.digest("Users/luis/Library").focus.path,
            "/Users/luis/Library"
        );
        assert_eq!(f.digest("Users").focus.path, "/Users");
    }

    #[test]
    fn children_go_largest_first_with_kind_protected_and_unreadable() {
        let f = mac();
        let d = f.digest("Users/ana/Library");
        let names: Vec<&str> = d.tree.children.iter().map(|c| c.name.as_str()).collect();
        assert_eq!(names, ["Developer", "Caches", "Private"]);
        let developer = find(&d.tree, "Developer").unwrap();
        assert_eq!(developer.kind, Kind::Dev);
        assert!(find(&d.tree, "Private").unwrap().unreadable);
        // ~/Library itself is protected (RF-PRT-1), its folders are not.
        assert!(d.focus.protected);
        assert!(d.tree.protected);
        assert!(!developer.protected);
    }

    #[test]
    fn loose_files_are_counted_apart() {
        let f = mac();
        let d = f.digest("Users/ana/Downloads");
        assert_eq!(d.tree.other_files_bytes, Some(3 * MB));
        assert!(find(&d.tree, "ubuntu.iso").unwrap().file);
    }

    #[test]
    fn the_depth_is_cut_and_the_rest_summed() {
        let f = mac();
        let budget = Budget {
            max_depth: 1,
            ..Budget::FOLDER
        };
        let d = f.digest_with("Users/ana/Library", budget);
        let developer = find(&d.tree, "Developer").unwrap();
        assert_eq!(developer.children, []);
        assert_eq!(
            developer.rest,
            Some(Rest {
                count: 2,
                bytes: 47 * GB
            })
        );
        // Only Developer is cut: Caches has no folders and Private could not be read.
        assert_eq!(d.truncated.count, 2);
    }

    #[test]
    fn a_huge_folder_stays_within_the_entries_and_says_what_is_left_out() {
        let mut list: Vec<(String, u64)> = Vec::new();
        for i in 0..300u64 {
            for j in 0..3 {
                list.push((format!("big/d{i:03}/s{j}"), MB * (1 + i)));
            }
        }
        let refs: Vec<(&str, u64)> = list.iter().map(|(p, b)| (p.as_str(), *b)).collect();
        let f = Fixture::new(Os::MacOs, "/Volumes/X", &refs);
        let d = f.digest("big");
        assert!(entries(&d.tree) <= Budget::FOLDER.max_entries);
        assert_eq!(d.tree.children.len(), Budget::FOLDER.per_folder);
        let rest = d.tree.rest.unwrap();
        assert_eq!(rest.count, 300 - 25);
        let listed: u64 = d.tree.children.iter().map(|c| c.bytes).sum();
        assert_eq!(listed + rest.bytes, d.tree.bytes);
    }

    #[test]
    fn a_huge_child_does_not_use_up_the_budget_of_its_siblings() {
        let mut list: Vec<(String, u64)> =
            (0..1000).map(|i| (format!("f/huge/c{i:04}"), GB)).collect();
        for i in 0..10 {
            list.push((format!("f/small{i}/x"), MB));
        }
        let refs: Vec<(&str, u64)> = list.iter().map(|(p, b)| (p.as_str(), *b)).collect();
        let f = Fixture::new(Os::MacOs, "/Volumes/X", &refs);
        let budget = Budget {
            max_entries: 30,
            ..Budget::FOLDER
        };
        let d = f.digest_with("f", budget);
        // The 11 children of the focus are listed before any grandchild.
        assert_eq!(d.tree.children.len(), 11);
        // The 18 entries left go to the children of `huge`, the first folder of the next level.
        let huge = find(&d.tree, "huge").unwrap();
        assert_eq!(huge.children.len(), 18);
        assert_eq!(huge.rest.unwrap().count, 1000 - 18);
        assert_eq!(entries(&d.tree), 30);
    }

    #[test]
    fn the_largest_files_and_the_extensions() {
        let f = mac();
        let d = f.digest("Users/ana");
        let files: Vec<(&str, u64)> = d
            .largest_files
            .iter()
            .map(|x| (x.path.as_str(), x.bytes))
            .collect();
        assert_eq!(
            files,
            [
                ("~/Movies/entrevista.mov", 12 * GB),
                ("~/Downloads/ubuntu.iso", 6 * GB),
                ("~/Movies/corto.MOV", 2 * GB),
            ]
        );
        assert_eq!(
            d.extensions[0],
            ExtensionBytes {
                ext: "mov".to_owned(),
                bytes: 14 * GB,
                count: 2
            }
        );
        assert_eq!(d.extensions[1].ext, "iso");
        assert_eq!(d.extensions_from, "largeFiles");
    }

    #[test]
    fn extensions_ignore_hidden_names_and_names_without_one() {
        assert_eq!(extension("a.MP4"), Some("mp4".to_owned()));
        assert_eq!(extension("archive.tar.gz"), Some("gz".to_owned()));
        assert_eq!(extension(".DS_Store"), None);
        assert_eq!(extension("Makefile"), None);
        assert_eq!(extension("x."), None);
    }

    #[test]
    fn windows_paths_use_backslashes_and_tilde() {
        let f = Fixture::new(
            Os::Windows,
            r"C:\",
            &[
                ("Users/ana/AppData/Local/Temp", 9 * GB),
                ("Users/ana/AppData/Local/Docker/disk.vhdx!", 18 * GB),
                ("Users/bob/AppData", GB),
            ],
        );
        let d = f.digest("Users/ana/AppData/Local");
        assert_eq!(d.os, "windows");
        assert_eq!(d.focus.path, r"~\AppData\Local");
        assert_eq!(d.largest_files[0].path, r"~\AppData\Local\Docker\disk.vhdx");
        assert_eq!(f.digest("Users/bob").focus.path, r"C:\Users\bob");
    }

    #[test]
    fn a_file_or_a_missing_node_has_no_digest() {
        let f = mac();
        let input = DigestInput {
            tree: &f.tree,
            classifier: &f.classifier,
            protected: &f.protected,
            os: f.os,
            home: Some(&f.home),
            budget: Budget::FOLDER,
        };
        assert!(digest(&input, f.ids["Users/ana/Movies/entrevista.mov"]).is_none());
        assert!(digest(&input, NodeId::from_index(9_999)).is_none());
    }

    /// RF-AI-2: the JSON sent only has names, paths, sizes, counts and flags; nothing that could
    /// hold the contents of a file.
    #[test]
    fn the_digest_has_no_field_for_contents() {
        fn walk(value: &Value, allowed: &BTreeSet<&str>) {
            match value {
                Value::Object(map) => {
                    for (key, child) in map {
                        assert!(allowed.contains(key.as_str()), "unexpected field {key}");
                        walk(child, allowed);
                    }
                }
                Value::Array(items) => items.iter().for_each(|v| walk(v, allowed)),
                _ => {}
            }
        }
        let allowed: BTreeSet<&str> = [
            "os",
            "focus",
            "tree",
            "largestFiles",
            "extensions",
            "extensionsFrom",
            "truncated",
            "path",
            "bytes",
            "files",
            "dirs",
            "kind",
            "protected",
            "name",
            "file",
            "unreadable",
            "otherFilesBytes",
            "children",
            "rest",
            "count",
            "ext",
        ]
        .into();
        let f = mac();
        walk(
            &serde_json::to_value(f.digest("Users/ana")).unwrap(),
            &allowed,
        );
    }

    // --- The digest of a drive (add-ai-drive-analysis, D1) ---

    struct NoDisk;
    impl crate::suggest::DiskProbe for NoDisk {
        fn exists(&self, _: &Path) -> std::io::Result<bool> {
            Err(std::io::Error::other("no disk in the tests"))
        }
        fn newest_mtime(&self, _: &Path) -> std::io::Result<std::time::SystemTime> {
            Err(std::io::Error::other("no disk in the tests"))
        }
    }

    impl Fixture {
        fn input(&self, budget: Budget) -> DigestInput<'_> {
            DigestInput {
                tree: &self.tree,
                classifier: &self.classifier,
                protected: &self.protected,
                os: self.os,
                home: Some(&self.home),
                budget,
            }
        }

        /// The suggestions of the built-in rules, by the same function as `get_suggestions`.
        fn rule_suggestions(&self) -> (Vec<Suggestion>, Vec<RuleSuggestion>) {
            let ctx = crate::suggest::SuggestCtx {
                os: self.os,
                home: Some(self.home.clone()),
            };
            let found = crate::suggest::suggest(
                &self.tree,
                &self.protected,
                &ctx,
                crate::suggest::builtin().unwrap(),
                &NoDisk,
                std::time::Instant::now() + std::time::Duration::from_secs(1),
            );
            let sent =
                RuleSuggestion::from_suggestions(&self.tree, self.os, Some(&self.home), &found);
            (found, sent)
        }

        fn drive(&self, trash_bytes: Option<u64>) -> Digest {
            let (_, rule_suggestions) = self.rule_suggestions();
            drive_digest(
                &self.input(Budget::DRIVE),
                DriveFacts {
                    drive_free: 212 * GB,
                    trash_bytes,
                    rule_suggestions,
                },
            )
            .expect("the root is a folder")
        }
    }

    fn depth(entry: &Entry) -> u32 {
        entry
            .children
            .iter()
            .map(|c| 1 + depth(c))
            .max()
            .unwrap_or(0)
    }

    fn widest(entry: &Entry) -> usize {
        entry
            .children
            .iter()
            .map(widest)
            .max()
            .unwrap_or(0)
            .max(entry.children.len())
    }

    #[test]
    fn the_drive_digest_starts_at_the_root_within_its_budget() {
        // 40 folders of 30 subfolders, plus a chain 9 levels deep.
        let mut list: Vec<(String, u64)> = Vec::new();
        for i in 0..40u64 {
            for j in 0..30u64 {
                list.push((format!("Users/ana/p{i:02}/s{j:02}/x"), MB * (1 + i + j)));
            }
        }
        list.push(("deep/a/b/c/d/e/f/g".to_owned(), 90 * GB));
        let refs: Vec<(&str, u64)> = list.iter().map(|(p, b)| (p.as_str(), *b)).collect();
        let f = Fixture::new(Os::MacOs, "/", &refs);
        let d = f.drive(Some(GB));
        assert_eq!(d.focus.path, "/");
        assert_eq!(d.tree.name, "/");
        assert!(entries(&d.tree) <= Budget::DRIVE.max_entries);
        assert!(widest(&d.tree) <= Budget::DRIVE.per_folder);
        // Deeper than a folder's digest: down to 6 levels, the rest summed there.
        assert_eq!(depth(&d.tree), Budget::DRIVE.max_depth);
        let e = find(&d.tree, "e").unwrap();
        assert_eq!(e.children, []);
        assert_eq!(e.rest.unwrap().count, 1);
        // Everything left out is accounted for.
        assert!(d.truncated.count > 0);
        let ana = find(&d.tree, "ana").unwrap();
        let listed: u64 = ana.children.iter().map(|c| c.bytes).sum();
        assert_eq!(listed + ana.rest.unwrap().bytes, ana.bytes);
    }

    #[test]
    fn the_drive_digest_goes_level_by_level_from_the_root() {
        // A huge folder at the root does not use up the budget of its siblings.
        let mut list: Vec<(String, u64)> =
            (0..2000).map(|i| (format!("big/c{i:04}/y"), GB)).collect();
        for i in 0..8 {
            list.push((format!("small{i}/x"), MB));
        }
        let refs: Vec<(&str, u64)> = list.iter().map(|(p, b)| (p.as_str(), *b)).collect();
        let f = Fixture::new(Os::MacOs, "/Volumes/X", &refs);
        let d = f.drive(None);
        assert_eq!(d.tree.children.len(), 9);
        for i in 0..8 {
            assert!(find(&d.tree, &format!("small{i}")).is_some());
        }
        assert_eq!(find(&d.tree, "big").unwrap().children.len(), 12);
    }

    #[test]
    fn the_drive_digest_names_the_home_folder_tilde_on_macos() {
        let f = Fixture::new(
            Os::MacOs,
            "/",
            &[
                (
                    "Users/ana/Library/Developer/Xcode/DerivedData/App-abc",
                    41 * GB,
                ),
                ("Users/ana/Movies/entrevista.mov!", 12 * GB),
                ("Applications/Xcode.app", 12 * GB),
            ],
        );
        let d = f.drive(Some(6 * GB));
        assert_eq!(d.os, "macos");
        assert_eq!(d.focus.path, "/");
        assert_eq!(d.largest_files[0].path, "~/Movies/entrevista.mov");
        let rules = &d.drive.as_ref().unwrap().rule_suggestions;
        let derived = rules
            .iter()
            .find(|r| r.rule == "xcode-derived-data")
            .unwrap();
        assert_eq!(
            derived.paths,
            ["~/Library/Developer/Xcode/DerivedData/App-abc"]
        );
        // The user name never leaves the machine.
        let text = serde_json::to_string(&d).unwrap();
        assert!(!text.contains("/Users/ana"), "{text}");
    }

    /// A scan whose root is under the home folder (the CLI on `~/Library`): its name in the
    /// digest is `~/Library`, never the absolute path with the user name.
    #[test]
    fn the_root_of_the_scan_is_named_with_tilde() {
        let f = Fixture::new(Os::MacOs, "/Users/ana/Library", &[("Caches", GB)]);
        let input = f.input(Budget::FOLDER);
        let d = digest(&input, f.tree.root()).unwrap();
        assert_eq!(d.tree.name, "~/Library");
        assert_eq!(d.focus.path, "~/Library");
        assert!(!serde_json::to_string(&d).unwrap().contains("/Users/ana"));
    }

    #[test]
    fn the_drive_digest_names_the_home_folder_tilde_on_windows() {
        let f = Fixture::new(
            Os::Windows,
            r"C:\",
            &[
                ("Users/ana/AppData/Local/Temp", 9 * GB),
                ("Users/ana/.nuget/packages/foo", 6 * GB),
                ("Users/ana/AppData/Local/Docker/disk.vhdx!", 18 * GB),
                ("Windows/WinSxS", 8 * GB),
            ],
        );
        let d = f.drive(Some(4 * GB));
        assert_eq!(d.os, "windows");
        assert_eq!(d.focus.path, r"C:\");
        assert_eq!(d.largest_files[0].path, r"~\AppData\Local\Docker\disk.vhdx");
        let rules = &d.drive.as_ref().unwrap().rule_suggestions;
        assert!(
            rules
                .iter()
                .flat_map(|r| &r.paths)
                .all(|p| p.starts_with(r"~\")),
            "{rules:?}"
        );
        assert_ne!(rules.len(), 0);
    }

    #[test]
    fn an_unknown_trash_is_sent_as_null_never_as_zero() {
        let f = mac();
        let unknown = serde_json::to_value(f.drive(None)).unwrap();
        assert_eq!(unknown["trashBytes"], Value::Null);
        assert_eq!(unknown["driveFree"], 212 * GB);
        let known = serde_json::to_value(f.drive(Some(6 * GB))).unwrap();
        assert_eq!(known["trashBytes"], 6 * GB);
        // A folder's digest has none of the fields of a drive.
        let folder = serde_json::to_value(f.digest("Users/ana")).unwrap();
        for key in ["driveFree", "trashBytes", "ruleSuggestions"] {
            assert!(folder.get(key).is_none(), "{key}");
        }
    }

    #[test]
    fn the_rule_suggestions_are_those_of_get_suggestions() {
        let mut list: Vec<(String, u64)> = vec![
            (
                "Users/ana/Library/Developer/Xcode/DerivedData/A-1".to_owned(),
                30 * GB,
            ),
            (
                "Users/ana/Library/Developer/Xcode/DerivedData/B-2".to_owned(),
                11 * GB,
            ),
            ("Users/ana/Library/Logs/x".to_owned(), 2 * GB),
        ];
        // A suggestion with more folders than are listed.
        for i in 0..14u64 {
            list.push((format!("Users/ana/Library/Caches/app{i:02}/x"), GB + i * MB));
        }
        let refs: Vec<(&str, u64)> = list.iter().map(|(p, b)| (p.as_str(), *b)).collect();
        let f = Fixture::new(Os::MacOs, "/", &refs);
        let (found, sent) = f.rule_suggestions();
        let with_nodes: Vec<&Suggestion> = found.iter().filter(|s| !s.nodes.is_empty()).collect();
        assert_eq!(sent.len(), with_nodes.len());
        for (s, r) in with_nodes.iter().zip(&sent) {
            assert_eq!((&r.rule, r.group, r.safety), (&s.rule, s.group, s.safety));
            assert_eq!(r.bytes, s.bytes);
            assert_eq!(r.count, s.nodes.len() as u64);
            assert_eq!(r.paths.len(), s.nodes.len().min(MAX_RULE_PATHS));
            assert_eq!(
                r.paths[0],
                display_path(&f.tree, Os::MacOs, Some(&f.home), s.nodes[0])
            );
        }
        let caches = sent.iter().find(|r| r.rule == "user-caches").unwrap();
        assert_eq!(caches.count, 14);
        assert_eq!(caches.paths.len(), MAX_RULE_PATHS);
        assert_eq!(caches.paths[0], "~/Library/Caches/app13");
        // As JSON: what Claude reads.
        let json = serde_json::to_value(&sent[0]).unwrap();
        assert_eq!(json["rule"], "xcode-derived-data");
        assert_eq!(json["group"], "dev");
        assert_eq!(json["safety"], "safe");
    }

    /// RF-AI-2 also for a drive: names, paths, sizes, counts, flags and rule ids, never contents.
    #[test]
    fn the_drive_digest_has_no_field_for_contents() {
        fn keys(value: &Value, out: &mut BTreeSet<String>) {
            match value {
                Value::Object(map) => {
                    for (key, child) in map {
                        out.insert(key.clone());
                        keys(child, out);
                    }
                }
                Value::Array(items) => items.iter().for_each(|v| keys(v, out)),
                _ => {}
            }
        }
        let mut found = BTreeSet::new();
        keys(
            &serde_json::to_value(mac().drive(Some(GB))).unwrap(),
            &mut found,
        );
        let allowed: BTreeSet<String> = [
            "os",
            "focus",
            "tree",
            "largestFiles",
            "extensions",
            "extensionsFrom",
            "truncated",
            "path",
            "bytes",
            "files",
            "dirs",
            "kind",
            "protected",
            "name",
            "file",
            "unreadable",
            "otherFilesBytes",
            "children",
            "rest",
            "count",
            "ext",
            "driveFree",
            "trashBytes",
            "ruleSuggestions",
            "rule",
            "group",
            "safety",
            "paths",
        ]
        .iter()
        .map(|&k| k.to_owned())
        .collect();
        let unexpected: Vec<&String> = found.difference(&allowed).collect();
        assert!(unexpected.is_empty(), "{unexpected:?}");
    }

    #[test]
    fn the_drive_digest_survives_a_round_trip() {
        let f = mac();
        for trash in [None, Some(6 * GB)] {
            let d = f.drive(trash);
            let text = serde_json::to_string(&d).unwrap();
            assert_eq!(serde_json::from_str::<Digest>(&text).unwrap(), d);
        }
    }

    #[test]
    fn the_digest_survives_a_round_trip_and_is_deterministic() {
        let f = mac();
        let a = f.digest("Users/ana");
        let text = serde_json::to_string(&a).unwrap();
        assert_eq!(serde_json::from_str::<Digest>(&text).unwrap(), a);
        assert_eq!(serde_json::to_string(&f.digest("Users/ana")).unwrap(), text);
    }
}
