//! The protected nodes of a scanned tree (design D5 of `add-protected-paths`): the rules are
//! resolved once against the tree, going down only the branches the rules name, so that asking
//! about a node costs O(depth) at most and a view inherits the answer level by level.

use std::collections::HashSet;

use super::{Protector, Trie, normalize, normalize_name};
use crate::tree::{NodeId, Tree};

/// Which nodes of one tree are protected, under the rules of one [`Protector`].
#[derive(Debug, Clone, Default)]
pub struct ProtectedNodes {
    /// Protected themselves: the root, rules, children of `Children` rules and every node that
    /// holds a rule.
    itself: HashSet<NodeId>,
    /// Protected with everything inside.
    subtree: HashSet<NodeId>,
}

/// Where a path stands in a trie: below a `Subtree` rule, on one of its nodes, or outside it.
enum Walk {
    Inside,
    At(usize),
    Out,
}

fn walk(trie: &Trie, names: &[String]) -> Walk {
    let mut at = 0usize;
    for name in names {
        if trie.nodes[at].subtree {
            return Walk::Inside;
        }
        match trie.child(at, name) {
            Some(next) => at = next,
            None => return Walk::Out,
        }
    }
    if trie.nodes[at].subtree {
        Walk::Inside
    } else {
        Walk::At(at)
    }
}

impl ProtectedNodes {
    /// Resolves the rules of `protector` against `tree`. The scanned root is always protected:
    /// in the app it is the root of a drive.
    pub fn resolve(protector: &Protector, tree: &Tree) -> Self {
        let mut out = Self::default();
        let root = tree.root();
        out.itself.insert(root);
        let path = normalize(protector.os, tree.root_path());
        let abs = walk(&protector.paths, &path.names);
        let vol = walk(&protector.volume, &path.names[path.volume..]);
        let (abs, vol) = match (abs, vol) {
            (Walk::Inside, _) | (_, Walk::Inside) => {
                out.subtree.insert(root);
                return out;
            }
            (abs, vol) => (at(&abs), at(&vol)),
        };

        let mut stack = vec![(root, abs, vol)];
        while let Some((node, abs, vol)) = stack.pop() {
            let tries = [(&protector.paths, abs), (&protector.volume, vol)];
            let children_protected = tries
                .iter()
                .any(|&(trie, at)| at.is_some_and(|at| trie.nodes[at].children_protected));
            for child in tree.children(node) {
                let name = tree.name(child);
                let next = [
                    abs.and_then(|at| child_named(&protector.paths, at, name)),
                    vol.and_then(|at| child_named(&protector.volume, at, name)),
                ];
                let rules = tries
                    .iter()
                    .zip(next)
                    .filter_map(|(&(trie, _), at)| at.map(|at| &trie.nodes[at]));
                let (mut subtree, mut itself, mut below) = (false, children_protected, false);
                for rule in rules {
                    subtree |= rule.subtree;
                    itself |= rule.itself || !rule.children.is_empty();
                    below |= !rule.children.is_empty() || rule.children_protected;
                }
                if subtree {
                    out.subtree.insert(child);
                    continue;
                }
                if itself {
                    out.itself.insert(child);
                }
                if below {
                    stack.push((child, next[0], next[1]));
                }
            }
        }
        out
    }

    /// Whether `id` or one of its folders is protected with everything inside. O(depth).
    pub fn inside(&self, tree: &Tree, id: NodeId) -> bool {
        let mut current = Some(id);
        while let Some(node) = current {
            if self.subtree.contains(&node) {
                return true;
            }
            current = tree.parent(node);
        }
        false
    }

    /// Whether `child` is inside a protected folder, knowing whether its folder is.
    pub fn child_inside(&self, parent_inside: bool, child: NodeId) -> bool {
        parent_inside || self.subtree.contains(&child)
    }

    /// Whether `id` is protected, knowing whether it is [`inside`](Self::inside) a protected
    /// folder.
    pub fn protected(&self, inside: bool, id: NodeId) -> bool {
        inside || self.itself.contains(&id)
    }

    /// Whether `id` is protected. O(depth).
    pub fn is_protected(&self, tree: &Tree, id: NodeId) -> bool {
        self.protected(self.inside(tree, id), id)
    }
}

fn at(walk: &Walk) -> Option<usize> {
    match *walk {
        Walk::At(at) => Some(at),
        Walk::Inside | Walk::Out => None,
    }
}

/// The node of the rules for the tree name `name` below `at`. Without allocating for ASCII
/// names, the usual case, so that a folder with a million children resolves quickly.
fn child_named(trie: &Trie, at: usize, name: &str) -> Option<usize> {
    let children = &trie.nodes[at].children;
    if children.is_empty() {
        return None;
    }
    if name.is_ascii() {
        children
            .iter()
            .find(|(known, _)| known.eq_ignore_ascii_case(name))
            .map(|&(_, next)| next as usize)
    } else {
        trie.child(at, &normalize_name(name))
    }
}
