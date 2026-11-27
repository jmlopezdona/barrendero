//! Cleanup suggestions (RF-SUG-1, 2, 4; design of `add-suggestion-rules`): rules kept as data
//! find, in the tree of the open scan, the folders that usually pile up rubbish, and give the
//! nodes that `delete_nodes` would delete. Nothing protected, unreadable or with a lossy name is
//! ever suggested; what a rule leaves out for being protected or unreadable is counted in its
//! suggestion (`add-suggestion-exclusions`), which may then have no nodes at all.
//!
//! In three steps, so that the app can look at the disk without holding the scan's lock (D4):
//! [`plan`] reads the tree, [`run_checks`] checks on disk only the candidates of the rules with
//! conditions, and [`finish`] reads the tree again to build the suggestions.

mod probe;
mod rules;
#[cfg(test)]
mod tests;

use std::collections::HashMap;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime};

pub use probe::{Check, DiskProbe, OsProbe, run_checks, set_modified};
pub use rules::{
    BUILTIN_RULES, DEFAULT_MIN_BYTES, Group, Matcher, Rule, RuleError, RuleOs, Safety, Target,
    builtin, expand, parse,
};

use crate::kind::Os;
use crate::protected::{ProtectedNodes, normalize, normalize_name};
use crate::tree::{Flags, NodeId, Tree};

/// At most this many nodes in one suggestion: the largest ones (D5).
pub const MAX_NODES: usize = 10_000;

/// What the rules need to know about the machine.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SuggestCtx {
    pub os: Os,
    /// The user's home folder; without it the rules under `~` find nothing.
    pub home: Option<PathBuf>,
}

/// One suggestion: what one rule found, ready to be deleted with `delete_nodes`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Suggestion {
    /// The id of the rule; the UI has its texts.
    pub rule: String,
    pub group: Group,
    pub safety: Safety,
    /// What would be deleted, largest first.
    pub nodes: Vec<NodeId>,
    /// The total of `nodes`.
    pub bytes: u64,
    /// Folders the rule found (for a `contents` rule, the one folder whose contents these are).
    pub folders: u32,
    /// The deepest folder that holds every folder found, with the separator of the system.
    pub common_path: String,
    /// The age the rule asks for, to explain it.
    pub older_than_days: Option<u32>,
    /// What the rule left out for being unreadable or protected. With no `nodes` (and 0 `bytes`)
    /// the suggestion only says this: the rule found nothing it may suggest.
    pub excluded: Excluded,
}

/// What a rule left out (D1 of `add-suggestion-exclusions`): the folders it found, or the entries
/// of a `contents` rule, that could not be read or are protected. Never what is inside an
/// unreadable folder, what failed a condition on disk or a lossy name.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Excluded {
    /// Unreadable folders that are not protected; their size is unknown.
    pub unreadable: u32,
    /// Protected folders, or folders inside a protected one, and their bytes (what the scan read
    /// of them, if they are also unreadable).
    pub protected: u32,
    pub protected_bytes: u64,
}

impl Excluded {
    /// Whether nothing was left out.
    pub fn is_empty(&self) -> bool {
        self.unreadable == 0 && self.protected == 0
    }
}

/// What one rule left out, with the folders it found whose exclusions these are.
#[derive(Debug, Clone, Default)]
struct Left {
    excluded: Excluded,
    folders: Vec<NodeId>,
}

impl Left {
    /// Counts `id` once across all rules (`seen`), as unreadable or protected; `folder` is the
    /// folder the rule found. Returns whether it was an exclusion at all.
    fn count(
        &mut self,
        tree: &Tree,
        protected: &ProtectedNodes,
        seen: &mut HashSet<NodeId>,
        id: NodeId,
        folder: NodeId,
    ) -> bool {
        // Protected first: even with permission it could not be deleted, so asking for it would
        // not help.
        let is_protected = protected.is_protected(tree, id);
        if !is_protected && !tree.flags(id).contains(Flags::UNREADABLE) {
            return false;
        }
        if seen.insert(id) {
            if is_protected {
                self.excluded.protected += 1;
                self.excluded.protected_bytes += tree.total_bytes(id);
            } else {
                self.excluded.unreadable += 1;
            }
            if self.folders.last() != Some(&folder) {
                self.folders.push(folder);
            }
        }
        true
    }
}

/// One folder a rule found and what it proposes to delete in it.
#[derive(Debug, Clone)]
struct Found {
    folder: NodeId,
    nodes: Vec<NodeId>,
    /// Index of its check in [`Plan::checks`], for the rules with conditions.
    check: Option<usize>,
}

/// What the rules found in the tree before looking at the disk.
#[derive(Debug, Clone)]
pub struct Plan {
    generation: u64,
    /// For each rule that applies, by its index in the rules, what it found.
    found: Vec<(usize, Vec<Found>)>,
    /// What each rule left out, by its index in the rules.
    left: HashMap<usize, Left>,
    checks: Vec<Check>,
}

impl Plan {
    /// The version of the tree the plan was made on.
    pub fn generation(&self) -> u64 {
        self.generation
    }

    /// The candidates to check on disk.
    pub fn checks(&self) -> &[Check] {
        &self.checks
    }
}

/// Evaluates `rules` on `tree` (D3) without touching the disk.
pub fn plan(tree: &Tree, protected: &ProtectedNodes, ctx: &SuggestCtx, rules: &[Rule]) -> Plan {
    let applicable: Vec<usize> = (0..rules.len())
        .filter(|&i| rules[i].os.applies(ctx.os))
        .collect();
    let by_name = name_matches(tree, protected, ctx, rules, &applicable);

    let mut claims = Claims::default();
    // What some rule already left out, so that no other rule counts it again (D2).
    let mut seen: HashSet<NodeId> = HashSet::new();
    let mut found = Vec::new();
    let mut left: HashMap<usize, Left> = HashMap::new();
    let mut checks = Vec::new();
    for &index in &applicable {
        let rule = &rules[index];
        let folders = match &rule.matcher {
            Matcher::Path(path) => find(tree, ctx, path).into_iter().collect(),
            Matcher::Name { .. } => by_name.get(&index).cloned().unwrap_or_default(),
        };
        // A rule with conditions on disk cannot know whether what it left out would have passed
        // them, so it counts nothing (D2).
        let counts = !rule.has_conditions();
        let mut out = Left::default();
        let mut list = Vec::new();
        for folder in folders {
            let nodes = match rule.target {
                Target::Itself => {
                    if !eligible(tree, protected, folder) {
                        if counts && !claims.conflicts(tree, folder) {
                            out.count(tree, protected, &mut seen, folder, folder);
                        }
                        continue;
                    }
                    if claims.conflicts(tree, folder) {
                        continue;
                    }
                    vec![folder]
                }
                Target::Contents => {
                    let flags = tree.flags(folder);
                    if flags.contains(Flags::FILE) || claims.taken_at_or_above(tree, folder) {
                        continue;
                    }
                    if flags.contains(Flags::UNREADABLE) || protected.inside(tree, folder) {
                        if counts {
                            out.count(tree, protected, &mut seen, folder, folder);
                        }
                        continue;
                    }
                    let mut nodes = Vec::new();
                    for n in tree.children(folder) {
                        if claims.conflicts(tree, n) {
                            continue;
                        }
                        if eligible(tree, protected, n) {
                            nodes.push(n);
                        } else if counts && !tree.flags(n).contains(Flags::FILE) {
                            out.count(tree, protected, &mut seen, n, folder);
                        }
                    }
                    nodes
                }
            };
            if nodes.is_empty() {
                continue;
            }
            let check = rule.has_conditions().then(|| {
                checks.push(Check {
                    path: tree.path(folder),
                    sibling: rule.sibling.clone(),
                    older_than_days: rule.older_than_days,
                });
                checks.len() - 1
            });
            claims.claim(tree, folder);
            for &node in &nodes {
                claims.claim(tree, node);
            }
            list.push(Found {
                folder,
                nodes,
                check,
            });
        }
        if !list.is_empty() {
            found.push((index, list));
        }
        if !out.excluded.is_empty() {
            left.insert(index, out);
        }
    }
    Plan {
        generation: tree.generation(),
        found,
        left,
        checks,
    }
}

/// Builds the suggestions from a plan and the result of its checks (`passed[i]` for
/// `plan.checks()[i]`), leaving out the nodes no longer in `tree`. Largest first.
pub fn finish(
    tree: &Tree,
    rules: &[Rule],
    plan: &Plan,
    passed: &[bool],
    os: Os,
) -> Vec<Suggestion> {
    let mut out = Vec::new();
    let mut done: HashSet<usize> = HashSet::new();
    for (index, found) in &plan.found {
        let rule = &rules[*index];
        let excluded = plan
            .left
            .get(index)
            .map_or_else(Excluded::default, |l| l.excluded);
        // (node, bytes, which folder)
        let mut nodes: Vec<(NodeId, u64, usize)> = Vec::new();
        for (at, f) in found.iter().enumerate() {
            if f.check
                .is_some_and(|c| !passed.get(c).copied().unwrap_or(false))
                || !tree.contains(f.folder)
            {
                continue;
            }
            for &node in &f.nodes {
                if tree.contains(node) {
                    nodes.push((node, tree.total_bytes(node), at));
                }
            }
        }
        nodes.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.index().cmp(&b.0.index())));
        nodes.truncate(MAX_NODES);
        let bytes: u64 = nodes.iter().map(|n| n.1).sum();
        if nodes.is_empty() || bytes < rule.min_bytes {
            continue;
        }
        done.insert(*index);
        let kept: Vec<usize> = {
            let mut kept: Vec<usize> = nodes.iter().map(|n| n.2).collect();
            kept.sort_unstable();
            kept.dedup();
            kept
        };
        let common = kept
            .iter()
            .map(|&at| found[at].folder)
            .reduce(|a, b| common_ancestor(tree, a, b))
            .unwrap_or_else(|| tree.root());
        out.push(Suggestion {
            rule: rule.id.clone(),
            group: rule.group,
            safety: rule.safety,
            nodes: nodes.iter().map(|n| n.0).collect(),
            bytes,
            folders: u32::try_from(kept.len()).unwrap_or(u32::MAX),
            common_path: display_path(tree, os, common),
            older_than_days: rule.older_than_days,
            excluded,
        });
    }
    // The rules with nothing to delete that left something out: a suggestion without nodes that
    // only says what and why, if it is an unreadable folder or protected bytes up to the minimum
    // of the rule (D3).
    for (index, l) in &plan.left {
        let rule = &rules[*index];
        if done.contains(index)
            || (l.excluded.unreadable == 0 && l.excluded.protected_bytes < rule.min_bytes)
        {
            continue;
        }
        let Some(common) = l
            .folders
            .iter()
            .copied()
            .filter(|&f| tree.contains(f))
            .reduce(|a, b| common_ancestor(tree, a, b))
        else {
            continue;
        };
        let folders = l.folders.iter().filter(|&&f| tree.contains(f)).count();
        out.push(Suggestion {
            rule: rule.id.clone(),
            group: rule.group,
            safety: rule.safety,
            nodes: Vec::new(),
            bytes: 0,
            folders: u32::try_from(folders).unwrap_or(u32::MAX),
            common_path: display_path(tree, os, common),
            older_than_days: rule.older_than_days,
            excluded: l.excluded,
        });
    }
    // Those with nodes first, largest first; then those without, by rule.
    out.sort_by(|a, b| {
        a.nodes
            .is_empty()
            .cmp(&b.nodes.is_empty())
            .then(b.bytes.cmp(&a.bytes))
            .then_with(|| a.rule.cmp(&b.rule))
    });
    out
}

/// The three steps at once, for the CLI and the tests.
pub fn suggest(
    tree: &Tree,
    protected: &ProtectedNodes,
    ctx: &SuggestCtx,
    rules: &[Rule],
    probe: &dyn DiskProbe,
    deadline: Instant,
) -> Vec<Suggestion> {
    let plan = plan(tree, protected, ctx, rules);
    let passed = run_checks(plan.checks(), probe, SystemTime::now(), deadline);
    finish(tree, rules, &plan, &passed, ctx.os)
}

/// Whether a node may be part of a suggestion at all.
fn eligible(tree: &Tree, protected: &ProtectedNodes, id: NodeId) -> bool {
    let flags = tree.flags(id);
    !flags.contains(Flags::UNREADABLE)
        && !flags.contains(Flags::LOSSY_NAME)
        && !protected.is_protected(tree, id)
}

/// The nodes already in a suggestion, so that no node is in two of them and no suggestion holds
/// another one: the first rule wins (D3).
#[derive(Debug, Default)]
struct Claims {
    taken: HashSet<NodeId>,
    /// Folders holding a taken node.
    holds: HashSet<NodeId>,
}

impl Claims {
    fn claim(&mut self, tree: &Tree, id: NodeId) {
        self.taken.insert(id);
        let mut current = tree.parent(id);
        while let Some(node) = current {
            if !self.holds.insert(node) {
                break;
            }
            current = tree.parent(node);
        }
    }

    fn taken_at_or_above(&self, tree: &Tree, id: NodeId) -> bool {
        let mut current = Some(id);
        while let Some(node) = current {
            if self.taken.contains(&node) {
                return true;
            }
            current = tree.parent(node);
        }
        false
    }

    fn conflicts(&self, tree: &Tree, id: NodeId) -> bool {
        self.holds.contains(&id) || self.taken_at_or_above(tree, id)
    }
}

/// Whether a tree name is the normalized name `wanted`.
fn same_name(name: &str, wanted: &str) -> bool {
    if name.is_ascii() {
        name.eq_ignore_ascii_case(wanted)
    } else {
        normalize_name(name) == wanted
    }
}

/// The node of the rule path `path`, if the tree holds it.
fn find(tree: &Tree, ctx: &SuggestCtx, path: &str) -> Option<NodeId> {
    let text = expand(ctx.os, path, ctx.home.as_deref())?;
    let wanted = normalize(ctx.os, Path::new(&text));
    let root = normalize(ctx.os, tree.root_path());
    let rest = wanted.names.strip_prefix(root.names.as_slice())?;
    let mut id = tree.root();
    for name in rest {
        id = tree
            .children(id)
            .find(|&child| same_name(tree.name(child), name))?;
    }
    Some(id)
}

/// The folders each `name` rule finds, by rule index: one walk of the tree for all of them,
/// starting at the folders they look inside, never going into a protected folder nor into a
/// folder the same rule already found.
fn name_matches(
    tree: &Tree,
    protected: &ProtectedNodes,
    ctx: &SuggestCtx,
    rules: &[Rule],
    applicable: &[usize],
) -> HashMap<usize, Vec<NodeId>> {
    let mut out: HashMap<usize, Vec<NodeId>> = HashMap::new();
    let named: Vec<(usize, String, NodeId)> = applicable
        .iter()
        .filter_map(|&i| match &rules[i].matcher {
            Matcher::Name { name, under } => {
                let start = match under {
                    Some(under) => find(tree, ctx, under)?,
                    None => tree.root(),
                };
                Some((i, normalize_name(name), start))
            }
            Matcher::Path(_) => None,
        })
        .collect();
    // 64 rules per walk (one bit each).
    for chunk in named.chunks(64) {
        let mut starts: HashMap<NodeId, u64> = HashMap::new();
        for (bit, (_, _, start)) in chunk.iter().enumerate() {
            *starts.entry(*start).or_default() |= 1 << bit;
        }
        // Walk from the starts that are not inside another start.
        let tops: Vec<NodeId> = starts
            .keys()
            .copied()
            .filter(|&s| {
                let mut current = tree.parent(s);
                while let Some(node) = current {
                    if starts.contains_key(&node) {
                        return false;
                    }
                    current = tree.parent(node);
                }
                true
            })
            .collect();
        for top in tops {
            if protected.inside(tree, top) {
                continue;
            }
            let mut stack = vec![(top, starts[&top], 0u64)];
            while let Some((node, active, done)) = stack.pop() {
                for child in tree.children(node) {
                    let flags = tree.flags(child);
                    if flags.contains(Flags::FILE) || protected.child_inside(false, child) {
                        continue;
                    }
                    let mut child_done = done;
                    let mut live = active & !done;
                    let name = tree.name(child);
                    while live != 0 {
                        let bit = live.trailing_zeros() as usize;
                        live &= live - 1;
                        let (index, wanted, _) = &chunk[bit];
                        if same_name(name, wanted) {
                            out.entry(*index).or_default().push(child);
                            child_done |= 1 << bit;
                        }
                    }
                    let below = active | starts.get(&child).copied().unwrap_or(0);
                    if tree.child_count(child) > 0 {
                        stack.push((child, below, child_done));
                    }
                }
            }
        }
    }
    out
}

fn depth(tree: &Tree, id: NodeId) -> usize {
    let mut depth = 0;
    let mut current = tree.parent(id);
    while let Some(node) = current {
        depth += 1;
        current = tree.parent(node);
    }
    depth
}

fn common_ancestor(tree: &Tree, a: NodeId, b: NodeId) -> NodeId {
    let (mut a, mut b) = (a, b);
    let (mut da, mut db) = (depth(tree, a), depth(tree, b));
    while da > db {
        a = tree.parent(a).unwrap_or(a);
        da -= 1;
    }
    while db > da {
        b = tree.parent(b).unwrap_or(b);
        db -= 1;
    }
    while a != b {
        match (tree.parent(a), tree.parent(b)) {
            (Some(pa), Some(pb)) => (a, b) = (pa, pb),
            _ => return tree.root(),
        }
    }
    a
}

/// The full path of a node with the separator of `os`, whatever system runs the code.
fn display_path(tree: &Tree, os: Os, id: NodeId) -> String {
    let sep = match os {
        Os::MacOs => '/',
        Os::Windows => '\\',
    };
    let mut names = Vec::new();
    let mut current = id;
    while let Some(parent) = tree.parent(current) {
        names.push(tree.name(current));
        current = parent;
    }
    let mut out = tree.root_path().to_string_lossy().into_owned();
    for name in names.iter().rev() {
        if !out.ends_with(sep) {
            out.push(sep);
        }
        out.push_str(name);
    }
    out
}
