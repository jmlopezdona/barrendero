//! Folder tree in an arena: flat vectors with `u32` indices, names in one shared buffer
//! (`docs/02-arquitectura.md` §4.2).
//!
//! A child always has a greater index than its parent, because it is inserted after it. That
//! lets [`TreeBuilder::finish`] add every node into its parent in a single reverse pass.

use std::ffi::OsStr;
use std::fmt;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

const NONE: u32 = u32::MAX;

/// Index of a node in its [`Tree`]. Travels to the UI as a plain number.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(transparent)]
pub struct NodeId(u32);

impl NodeId {
    pub fn index(self) -> usize {
        self.0 as usize
    }

    /// The node at `index` (`0..tree.len()`).
    ///
    /// # Panics
    ///
    /// If `index` does not fit in a `u32`.
    pub fn from_index(index: usize) -> Self {
        Self(u32::try_from(index).expect("the tree holds at most u32::MAX - 1 nodes"))
    }

    fn opt(raw: u32) -> Option<Self> {
        (raw != NONE).then_some(Self(raw))
    }
}

/// Why a folder could not be read (add-permissions-onboarding, D1).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub enum UnreadableReason {
    /// macOS protects it (`EPERM`): its privacy rules, which Full Disk Access lifts, or System
    /// Integrity Protection, which nothing lifts.
    Restricted,
    /// The system denies access (`EACCES` on macOS, access denied on Windows).
    Denied,
    /// Any other error.
    Other,
}

/// How many unreadable folders there are for each reason.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct UnreadableCounts {
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub restricted: u64,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub denied: u64,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub other: u64,
}

impl UnreadableCounts {
    /// Counts one more folder for `reason`.
    pub fn add(&mut self, reason: UnreadableReason) {
        match reason {
            UnreadableReason::Restricted => self.restricted += 1,
            UnreadableReason::Denied => self.denied += 1,
            UnreadableReason::Other => self.other += 1,
        }
    }

    /// All the reasons together.
    pub fn total(&self) -> u64 {
        self.restricted + self.denied + self.other
    }
}

/// Node flags.
#[derive(Clone, Copy, PartialEq, Eq, Default)]
pub struct Flags(u8);

impl Flags {
    /// A large file (RF-SCN-9): no children, counted as one file.
    pub const FILE: Self = Self(1);
    /// The folder could not be read (RF-SCN-7).
    pub const UNREADABLE: Self = Self(1 << 1);
    /// The name is not valid Unicode and was stored with replacement characters: the real path
    /// must be found again on disk before acting on it.
    pub const LOSSY_NAME: Self = Self(1 << 2);
    /// Taken out of the tree by a deletion (add-folder-deletion, D1). Only the top node of a
    /// removed subtree carries it: [`Tree::contains`] looks up the parents.
    pub const DELETED: Self = Self(1 << 3);
    /// With `UNREADABLE`: the reason is [`UnreadableReason::Restricted`].
    pub const RESTRICTED: Self = Self(1 << 4);
    /// With `UNREADABLE`: the reason is [`UnreadableReason::Denied`]. Neither this nor
    /// `RESTRICTED` means [`UnreadableReason::Other`].
    pub const DENIED: Self = Self(1 << 5);

    pub fn contains(self, other: Self) -> bool {
        self.0 & other.0 == other.0
    }

    /// The flags a saved scan keeps (add-scan-cache, D1): `DELETED` never reaches a file. The
    /// reasons were added later (add-permissions-onboarding): a file saved before has none, so
    /// its unreadable folders read back as [`UnreadableReason::Other`].
    pub(crate) const SAVED: Self = Self(
        Self::FILE.0
            | Self::UNREADABLE.0
            | Self::LOSSY_NAME.0
            | Self::RESTRICTED.0
            | Self::DENIED.0,
    );

    const REASONS: Self = Self(Self::RESTRICTED.0 | Self::DENIED.0);

    /// The reason of an unreadable folder; `None` if it is readable.
    pub fn unreadable_reason(self) -> Option<UnreadableReason> {
        if !self.contains(Self::UNREADABLE) {
            None
        } else if self.contains(Self::RESTRICTED) {
            Some(UnreadableReason::Restricted)
        } else if self.contains(Self::DENIED) {
            Some(UnreadableReason::Denied)
        } else {
            Some(UnreadableReason::Other)
        }
    }

    fn reason_bits(reason: UnreadableReason) -> Self {
        match reason {
            UnreadableReason::Restricted => Self::RESTRICTED,
            UnreadableReason::Denied => Self::DENIED,
            UnreadableReason::Other => Self(0),
        }
    }

    /// The raw bits, to save them.
    pub(crate) fn bits(self) -> u8 {
        self.0
    }

    /// Flags read back from a saved scan; `None` if `bits` holds any flag a saved scan never
    /// keeps, or a reason that is not alone and on an unreadable folder.
    pub(crate) fn from_saved(bits: u8) -> Option<Self> {
        let flags = Self(bits);
        let reasons = bits & Self::REASONS.0;
        let valid_reason =
            reasons == 0 || (flags.contains(Self::UNREADABLE) && reasons.is_power_of_two());
        (bits & !Self::SAVED.0 == 0 && valid_reason).then_some(flags)
    }

    fn without(self, other: Self) -> Self {
        Self(self.0 & !other.0)
    }

    fn insert(&mut self, other: Self) {
        self.0 |= other.0;
    }

    fn remove(&mut self, other: Self) {
        self.0 &= !other.0;
    }
}

impl fmt::Debug for Flags {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let names = [
            (Self::FILE, "FILE"),
            (Self::UNREADABLE, "UNREADABLE"),
            (Self::LOSSY_NAME, "LOSSY_NAME"),
            (Self::DELETED, "DELETED"),
            (Self::RESTRICTED, "RESTRICTED"),
            (Self::DENIED, "DENIED"),
        ];
        let set: Vec<&str> = names
            .iter()
            .filter(|(flag, _)| self.contains(*flag))
            .map(|(_, name)| *name)
            .collect();
        write!(f, "Flags({})", set.join(" | "))
    }
}

/// One folder or large file. 40 bytes: the size of the loose files of a folder («Otros
/// ficheros») is kept apart, in [`Tree::own_bytes`], and their count is derived as
/// `files − Σ children` (see [`Tree::node`]).
#[derive(Debug, Clone)]
struct Node {
    parent: u32,
    first_child: u32,
    next_sibling: u32,
    name_start: u32,
    name_len: u16,
    flags: Flags,
    /// Files in the subtree (each large file counts as one).
    files: u32,
    /// Folders in the subtree, not counting this one.
    dirs: u32,
    /// Folders and large files directly inside (fits in the padding: the node stays 40 bytes).
    child_count: u32,
    /// Size on disk of the whole subtree.
    total_bytes: u64,
}

/// What a node holds, for readers of the tree.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NodeInfo<'a> {
    pub name: &'a str,
    pub parent: Option<NodeId>,
    pub flags: Flags,
    /// Size on disk of the whole subtree.
    pub total_bytes: u64,
    /// Size on disk of the files directly in this folder that are not nodes («Otros ficheros»).
    pub own_bytes: u64,
    /// Files in the subtree.
    pub files: u32,
    /// Files directly in this folder that are not nodes.
    pub own_files: u32,
    /// Folders in the subtree, not counting this one.
    pub dirs: u32,
}

/// The scanned tree: folders and large files with their aggregated sizes.
#[derive(Debug, Clone)]
pub struct Tree {
    nodes: Vec<Node>,
    /// Size on disk of the loose files of each node («Otros ficheros»; a large file's own size),
    /// so that a view does not walk every child of a huge folder (plan B of design D5 of
    /// `add-folder-views`). Filled by [`TreeBuilder::finish`].
    own_bytes: Vec<u64>,
    /// The previous sibling of each node (`NONE` for the first), so that a deletion unlinks a
    /// node in O(1) even among 1 M siblings (add-folder-deletion, D1). Apart from [`Node`],
    /// like `own_bytes`, so that the node stays 40 bytes.
    prev_sibling: Vec<u32>,
    names: String,
    root_path: PathBuf,
    unreadable: Vec<NodeId>,
    complete: bool,
    generation: u64,
}

impl Tree {
    pub fn root(&self) -> NodeId {
        NodeId(0)
    }

    /// Number of nodes (folders and large files), including the root.
    pub fn len(&self) -> usize {
        self.nodes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }

    /// Path the scan started from.
    pub fn root_path(&self) -> &Path {
        &self.root_path
    }

    /// `false` if the scan was cancelled: the tree only has what was counted until then.
    pub fn is_complete(&self) -> bool {
        self.complete
    }

    /// Goes up with every change to the tree, so that readers can tell their copy is stale.
    pub fn generation(&self) -> u64 {
        self.generation
    }

    /// Folders that could not be read, in the order they were found.
    pub fn unreadable(&self) -> &[NodeId] {
        &self.unreadable
    }

    /// Why a folder could not be read; `None` if it could.
    pub fn unreadable_reason(&self, id: NodeId) -> Option<UnreadableReason> {
        self.raw(id).flags.unreadable_reason()
    }

    /// How many folders could not be read, by reason.
    pub fn unreadable_counts(&self) -> UnreadableCounts {
        let mut counts = UnreadableCounts::default();
        for &id in &self.unreadable {
            if let Some(reason) = self.unreadable_reason(id) {
                counts.add(reason);
            }
        }
        counts
    }

    fn raw(&self, id: NodeId) -> &Node {
        &self.nodes[id.index()]
    }

    pub fn name(&self, id: NodeId) -> &str {
        let node = self.raw(id);
        let start = node.name_start as usize;
        &self.names[start..start + usize::from(node.name_len)]
    }

    /// Whether `id` is a node of this tree that has not been removed. O(depth).
    pub fn contains(&self, id: NodeId) -> bool {
        if id.index() >= self.nodes.len() {
            return false;
        }
        let mut current = id.0;
        while current != NONE {
            let node = &self.nodes[current as usize];
            if node.flags.contains(Flags::DELETED) {
                return false;
            }
            current = node.parent;
        }
        true
    }

    /// Size on disk of the subtree of `id`, without going through its children.
    pub fn total_bytes(&self, id: NodeId) -> u64 {
        self.raw(id).total_bytes
    }

    pub fn flags(&self, id: NodeId) -> Flags {
        self.raw(id).flags
    }

    pub fn parent(&self, id: NodeId) -> Option<NodeId> {
        NodeId::opt(self.raw(id).parent)
    }

    /// Children of a node, largest first (ties by name).
    pub fn children(&self, id: NodeId) -> Children<'_> {
        Children {
            tree: self,
            next: self.raw(id).first_child,
        }
    }

    /// Files and folders in the subtree of `id` (as in [`NodeInfo`]), in O(1): unlike
    /// [`Tree::node`], it does not go through the children (add-ai-folder-explain).
    pub fn counts(&self, id: NodeId) -> (u32, u32) {
        let node = self.raw(id);
        (node.files, node.dirs)
    }

    /// Folders and large files directly inside `id`, in O(1).
    pub fn child_count(&self, id: NodeId) -> u32 {
        self.raw(id).child_count
    }

    /// Size on disk of the loose files of `id` («Otros ficheros»), without going through its
    /// children. For a large file, its own size.
    pub fn own_bytes(&self, id: NodeId) -> u64 {
        self.own_bytes[id.index()]
    }

    pub fn node(&self, id: NodeId) -> NodeInfo<'_> {
        let node = self.raw(id);
        let child_files = self
            .children(id)
            .map(|child| self.raw(child).files)
            .sum::<u32>();
        NodeInfo {
            name: self.name(id),
            parent: NodeId::opt(node.parent),
            flags: node.flags,
            total_bytes: node.total_bytes,
            own_bytes: self.own_bytes(id),
            files: node.files,
            own_files: node.files - child_files,
            dirs: node.dirs,
        }
    }

    /// Full path of a node: the root path joined with the names below it.
    pub fn path(&self, id: NodeId) -> PathBuf {
        let mut names = Vec::new();
        let mut current = id;
        while let Some(parent) = NodeId::opt(self.raw(current).parent) {
            names.push(self.name(current));
            current = parent;
        }
        let mut path = self.root_path.clone();
        path.extend(names.iter().rev());
        path
    }

    /// The folder or large file at `path`, if it is in the tree (the inverse of [`Tree::path`]):
    /// to update the Trash folder after emptying it (add-empty-trash). O(depth × siblings).
    pub fn find_path(&self, path: &Path) -> Option<NodeId> {
        let rest = path.strip_prefix(&self.root_path).ok()?;
        let mut id = self.root();
        for part in rest.components() {
            let name = part.as_os_str().to_str()?;
            id = self.children(id).find(|&child| self.name(child) == name)?;
        }
        Some(id)
    }

    /// Memory reserved by the tree (nodes, names and lists), for RNF-3.
    pub fn heap_bytes(&self) -> usize {
        self.nodes.capacity() * size_of::<Node>()
            + self.own_bytes.capacity() * size_of::<u64>()
            + self.prev_sibling.capacity() * size_of::<u32>()
            + self.names.capacity()
            + self.unreadable.capacity() * size_of::<NodeId>()
    }
}

/// What [`Tree::remove`] took out of the tree.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Removed {
    /// Size on disk of the removed subtree.
    pub bytes: u64,
    /// Files in the removed subtree.
    pub files: u32,
    /// Folders in the removed subtree, counting the node itself if it is a folder.
    pub dirs: u32,
}

/// Changes after a deletion, without scanning again (RF-DEL-4, add-folder-deletion D1, D2).
impl Tree {
    /// Takes `id` and everything under it out of the tree: its size, files and folders are
    /// subtracted from every ancestor, which are moved among their siblings so that children
    /// stay largest first. O(depth + siblings). The removed nodes stay in the arena (their ids
    /// never change) until the tree is dropped. `None` for the root or a node that is not in
    /// the tree.
    pub fn remove(&mut self, id: NodeId) -> Option<Removed> {
        if !self.contains(id) || id == self.root() {
            return None;
        }
        let node = self.raw(id).clone();
        let removed = Removed {
            bytes: node.total_bytes,
            files: node.files,
            dirs: node.dirs + u32::from(!node.flags.contains(Flags::FILE)),
        };
        self.unlink(id);
        self.nodes[node.parent as usize].child_count -= 1;
        self.nodes[id.index()].flags.insert(Flags::DELETED);
        self.add_to_ancestors(id, |n| {
            n.total_bytes -= removed.bytes;
            n.files -= removed.files;
            n.dirs -= removed.dirs;
        });
        self.after_change();
        Some(removed)
    }

    /// Puts back a subtree taken out by [`Tree::remove`] (undoing a deletion, RF-DEL-6;
    /// add-undo-delete, D3): `id` is linked again among its siblings, largest first, and its size,
    /// files and folders are added to every ancestor. O(depth + siblings), without scanning. The
    /// removed nodes never left the arena, so what was inside comes back as it was. Each node of
    /// `unreadable` (the folders [`Tree::unreadable`] forgot when `id` was removed) that is in the
    /// tree again is listed again. `None` if `id` was not removed by itself or its parent is not
    /// in the tree.
    pub fn restore(&mut self, id: NodeId, unreadable: &[NodeId]) -> Option<Removed> {
        if id.index() >= self.nodes.len() || id == self.root() {
            return None;
        }
        let node = self.raw(id).clone();
        if !node.flags.contains(Flags::DELETED) || !self.contains(NodeId(node.parent)) {
            return None;
        }
        let restored = Removed {
            bytes: node.total_bytes,
            files: node.files,
            dirs: node.dirs + u32::from(!node.flags.contains(Flags::FILE)),
        };
        self.nodes[id.index()].flags.remove(Flags::DELETED);
        // Link it first among its siblings, then move it to its place.
        self.link_after(node.parent, NONE, id.0);
        self.nodes[node.parent as usize].child_count += 1;
        self.reposition(id);
        self.add_to_ancestors(id, |n| {
            n.total_bytes += restored.bytes;
            n.files += restored.files;
            n.dirs += restored.dirs;
        });
        for &folder in unreadable {
            if self.contains(folder) && !self.unreadable.contains(&folder) {
                self.unreadable.push(folder);
            }
        }
        self.after_change();
        Some(restored)
    }

    /// Replaces what is inside the folder `id` by `fresh`, a new scan of its path (after a
    /// deletion that removed only part of it, RF-DEL-7). `id` keeps its id; its old children
    /// are removed and the nodes of `fresh` are added at the end of the arena; the difference
    /// reaches every ancestor. `false` for a large file or a node that is not in the tree.
    ///
    /// # Panics
    ///
    /// If the tree would hold more than `u32::MAX - 1` nodes or 4 GB of names.
    pub fn replace_contents(&mut self, id: NodeId, fresh: &Tree) -> bool {
        if !self.contains(id) || self.raw(id).flags.contains(Flags::FILE) {
            return false;
        }
        let old = self.raw(id).clone();
        let mut child = old.first_child;
        while child != NONE {
            let next = self.nodes[child as usize].next_sibling;
            self.nodes[child as usize].flags.insert(Flags::DELETED);
            self.nodes[child as usize].next_sibling = NONE;
            child = next;
        }
        // Node `i` of `fresh` (i ≥ 1) goes to `base + i - 1`; its root is `id`.
        let base = self.nodes.len();
        let map = |raw: u32| -> u32 {
            match raw {
                NONE => NONE,
                0 => id.0,
                i => u32::try_from(base + i as usize - 1)
                    .expect("the tree holds at most u32::MAX - 1 nodes"),
            }
        };
        self.nodes.reserve(fresh.nodes.len().saturating_sub(1));
        self.own_bytes.reserve(fresh.nodes.len().saturating_sub(1));
        self.prev_sibling
            .reserve(fresh.nodes.len().saturating_sub(1));
        for index in 1..fresh.nodes.len() {
            let source = &fresh.nodes[index];
            let name = fresh.name(NodeId::from_index(index));
            let name_start = u32::try_from(self.names.len()).expect("names fit in 4 GB");
            self.names.push_str(name);
            self.nodes.push(Node {
                parent: map(source.parent),
                first_child: map(source.first_child),
                next_sibling: map(source.next_sibling),
                name_start,
                name_len: source.name_len,
                ..source.clone()
            });
            self.own_bytes.push(fresh.own_bytes[index]);
            self.prev_sibling.push(map(fresh.prev_sibling[index]));
        }
        self.unreadable.extend(
            fresh
                .unreadable
                .iter()
                .filter(|n| n.0 != 0)
                .map(|n| NodeId(map(n.0))),
        );
        let root = &fresh.nodes[0];
        let target = &mut self.nodes[id.index()];
        target.first_child = map(root.first_child);
        target.child_count = root.child_count;
        target.total_bytes = root.total_bytes;
        target.files = root.files;
        target.dirs = root.dirs;
        // The folder takes the readability of its new scan, with its reason: one that could not
        // be read before may be readable now (add-folder-rescan, D1).
        let was_unreadable = target.flags.contains(Flags::UNREADABLE);
        target.flags.remove(Flags::UNREADABLE);
        target.flags.remove(Flags::REASONS);
        if root.flags.contains(Flags::UNREADABLE) {
            target.flags.insert(Flags::UNREADABLE);
            target.flags.insert(Flags(root.flags.0 & Flags::REASONS.0));
            if !was_unreadable {
                self.unreadable.push(id);
            }
        } else if was_unreadable {
            self.unreadable.retain(|&n| n != id);
        }
        self.own_bytes[id.index()] = fresh.own_bytes[0];
        self.add_to_ancestors(id, |n| {
            n.total_bytes = n.total_bytes - old.total_bytes + root.total_bytes;
            n.files = n.files - old.files + root.files;
            n.dirs = n.dirs - old.dirs + root.dirs;
        });
        self.reposition(id);
        self.after_change();
        true
    }

    /// Applies `change` to every ancestor of `id` and moves each one to its place among its
    /// siblings.
    fn add_to_ancestors(&mut self, id: NodeId, change: impl Fn(&mut Node)) {
        let mut current = self.raw(id).parent;
        while current != NONE {
            change(&mut self.nodes[current as usize]);
            self.reposition(NodeId(current));
            current = self.nodes[current as usize].parent;
        }
    }

    /// Moves `id` to its place among its siblings after its size changed: forwards if it shrank,
    /// backwards if it grew. O(siblings it passes).
    fn reposition(&mut self, id: NodeId) {
        let parent = self.raw(id).parent;
        if parent == NONE {
            return;
        }
        let (prev, next) = (self.prev_sibling[id.index()], self.raw(id).next_sibling);
        if prev != NONE && self.goes_before(id.0, prev) {
            self.unlink(id);
            let mut after = self.prev_sibling[prev as usize];
            while after != NONE && self.goes_before(id.0, after) {
                after = self.prev_sibling[after as usize];
            }
            self.link_after(parent, after, id.0);
        } else if next != NONE && self.goes_before(next, id.0) {
            self.unlink(id);
            let mut after = next;
            loop {
                let following = self.nodes[after as usize].next_sibling;
                if following == NONE || !self.goes_before(following, id.0) {
                    break;
                }
                after = following;
            }
            self.link_after(parent, after, id.0);
        }
    }

    /// Links `id` into the children of `parent` right after `after` (`NONE`: first).
    fn link_after(&mut self, parent: u32, after: u32, id: u32) {
        let next = if after == NONE {
            std::mem::replace(&mut self.nodes[parent as usize].first_child, id)
        } else {
            std::mem::replace(&mut self.nodes[after as usize].next_sibling, id)
        };
        self.nodes[id as usize].next_sibling = next;
        self.prev_sibling[id as usize] = after;
        if next != NONE {
            self.prev_sibling[next as usize] = id;
        }
    }

    /// Whether `a` goes before `b` among siblings: larger first, ties by name.
    fn goes_before(&self, a: u32, b: u32) -> bool {
        let (na, nb) = (&self.nodes[a as usize], &self.nodes[b as usize]);
        na.total_bytes
            .cmp(&nb.total_bytes)
            .reverse()
            .then_with(|| self.name(NodeId(a)).cmp(self.name(NodeId(b))))
            .is_lt()
    }

    /// Takes `id` out of the list of children of its parent (it keeps its parent link). O(1).
    fn unlink(&mut self, id: NodeId) {
        let (prev, next) = (self.prev_sibling[id.index()], self.raw(id).next_sibling);
        if prev == NONE {
            let parent = self.raw(id).parent as usize;
            self.nodes[parent].first_child = next;
        } else {
            self.nodes[prev as usize].next_sibling = next;
        }
        if next != NONE {
            self.prev_sibling[next as usize] = prev;
        }
        self.nodes[id.index()].next_sibling = NONE;
        self.prev_sibling[id.index()] = NONE;
    }

    /// Checks that the previous-sibling links mirror the next-sibling ones below `id`.
    #[cfg(test)]
    pub(crate) fn assert_links(&self, id: NodeId) {
        let mut prev = NONE;
        let mut current = self.raw(id).first_child;
        while current != NONE {
            assert_eq!(
                self.prev_sibling[current as usize], prev,
                "previous of {current}"
            );
            assert_eq!(self.nodes[current as usize].parent, id.0);
            self.assert_links(NodeId(current));
            prev = current;
            current = self.nodes[current as usize].next_sibling;
        }
    }

    /// After a change: forget the unreadable folders that are gone and bump the generation.
    fn after_change(&mut self) {
        let unreadable = std::mem::take(&mut self.unreadable);
        self.unreadable = unreadable
            .into_iter()
            .filter(|&n| self.contains(n))
            .collect();
        self.generation += 1;
    }
}

/// Iterator over the children of a node.
#[derive(Debug, Clone)]
pub struct Children<'a> {
    tree: &'a Tree,
    next: u32,
}

impl Iterator for Children<'_> {
    type Item = NodeId;

    fn next(&mut self) -> Option<NodeId> {
        let id = NodeId::opt(self.next)?;
        self.next = self.tree.raw(id).next_sibling;
        Some(id)
    }
}

/// Builds a [`Tree`] while the scan walks the disk.
#[derive(Debug)]
pub struct TreeBuilder {
    tree: Tree,
}

impl TreeBuilder {
    /// A tree with only its root, named after the full `root_path`.
    pub fn new(root_path: &Path) -> Self {
        let mut builder = Self {
            tree: Tree {
                nodes: Vec::new(),
                own_bytes: Vec::new(),
                prev_sibling: Vec::new(),
                names: String::new(),
                root_path: root_path.to_path_buf(),
                unreadable: Vec::new(),
                complete: true,
                generation: 0,
            },
        };
        builder.push(NONE, root_path.as_os_str(), Flags::default(), 0, 0);
        builder
    }

    pub fn root(&self) -> NodeId {
        NodeId(0)
    }

    /// Full path of a node already added, for the live progress (design D3 of
    /// `add-scan-progress`).
    pub fn path(&self, id: NodeId) -> PathBuf {
        self.tree.path(id)
    }

    /// Reserves room for `nodes` more nodes and `name_bytes` more bytes of names.
    pub fn reserve(&mut self, nodes: usize, name_bytes: usize) {
        self.tree.nodes.reserve(nodes);
        self.tree.names.reserve(name_bytes);
    }

    fn push(
        &mut self,
        parent: u32,
        name: &OsStr,
        mut flags: Flags,
        bytes: u64,
        files: u32,
    ) -> NodeId {
        let id = NodeId::from_index(self.tree.nodes.len());
        if name.to_str().is_none() {
            flags.insert(Flags::LOSSY_NAME);
        }
        let name = name.to_string_lossy();
        // File names are at most 255 UTF-16 units / 1020 UTF-8 bytes on APFS and NTFS.
        let mut len = name.len().min(usize::from(u16::MAX));
        while !name.is_char_boundary(len) {
            len -= 1;
        }
        let name_start = u32::try_from(self.tree.names.len()).expect("names fit in 4 GB");
        self.tree.names.push_str(&name[..len]);
        let first_sibling = if parent == NONE {
            NONE
        } else {
            let parent = &mut self.tree.nodes[parent as usize];
            parent.child_count += 1;
            std::mem::replace(&mut parent.first_child, id.0)
        };
        self.tree.nodes.push(Node {
            parent,
            first_child: NONE,
            next_sibling: first_sibling,
            name_start,
            name_len: u16::try_from(len).unwrap_or(u16::MAX),
            flags,
            files,
            dirs: 0,
            child_count: 0,
            total_bytes: bytes,
        });
        self.tree.prev_sibling.push(NONE);
        if first_sibling != NONE {
            self.tree.prev_sibling[first_sibling as usize] = id.0;
        }
        id
    }

    /// Adds a folder under `parent`.
    pub fn add_dir(&mut self, parent: NodeId, name: &OsStr) -> NodeId {
        self.push(parent.0, name, Flags::default(), 0, 0)
    }

    /// Adds a large file under `parent`, as its own node.
    pub fn add_file(&mut self, parent: NodeId, name: &OsStr, bytes: u64) -> NodeId {
        self.push(parent.0, name, Flags::FILE, bytes, 1)
    }

    /// Adds files that are not nodes to the loose files («Otros ficheros») of `dir`.
    pub fn add_loose(&mut self, dir: NodeId, bytes: u64, files: u32) {
        let node = &mut self.tree.nodes[dir.index()];
        node.total_bytes += bytes;
        node.files += files;
    }

    /// Adds a node read back from a saved scan (add-scan-cache, D1) under `parent`: `name` and
    /// `flags` exactly as they were saved (a lossy name stays lossy), and its loose files
    /// (`own_bytes`, `own_files`; for a large file, its size and 1). The saved totals are never
    /// read: [`TreeBuilder::finish`] adds them up again.
    pub(crate) fn add_saved(
        &mut self,
        parent: NodeId,
        name: &str,
        flags: Flags,
        own_bytes: u64,
        own_files: u32,
    ) -> NodeId {
        let id = self.push(
            parent.0,
            OsStr::new(name),
            flags.without(Flags::UNREADABLE).without(Flags::REASONS),
            own_bytes,
            own_files,
        );
        if let Some(reason) = flags.unreadable_reason() {
            self.mark_unreadable_for(id, reason);
        }
        id
    }

    /// Sets the loose files and the flags of the root of a tree read back from a saved scan.
    pub(crate) fn set_saved_root(&mut self, flags: Flags, own_bytes: u64, own_files: u32) {
        let root = self.root();
        let node = &mut self.tree.nodes[root.index()];
        node.total_bytes = own_bytes;
        node.files = own_files;
        if flags.contains(Flags::LOSSY_NAME) {
            node.flags.insert(Flags::LOSSY_NAME);
        }
        if let Some(reason) = flags.unreadable_reason() {
            self.mark_unreadable_for(root, reason);
        }
    }

    /// Marks a folder as unreadable for some other reason ([`UnreadableReason::Other`]) and
    /// remembers it.
    pub fn mark_unreadable(&mut self, dir: NodeId) {
        self.mark_unreadable_for(dir, UnreadableReason::Other);
    }

    /// Marks a folder as unreadable for `reason` and remembers it. A folder already marked
    /// keeps its first reason.
    pub fn mark_unreadable_for(&mut self, dir: NodeId, reason: UnreadableReason) {
        let node = &mut self.tree.nodes[dir.index()];
        if !node.flags.contains(Flags::UNREADABLE) {
            node.flags.insert(Flags::UNREADABLE);
            node.flags.insert(Flags::reason_bits(reason));
            self.tree.unreadable.push(dir);
        }
    }

    /// Adds every node into its parent and sorts the children, largest first. `complete` is
    /// `false` for a cancelled scan.
    pub fn finish(mut self, complete: bool) -> Tree {
        // Before adding the children, each total is the node's own loose files.
        self.tree.own_bytes = self.tree.nodes.iter().map(|n| n.total_bytes).collect();
        let nodes = &mut self.tree.nodes;
        // Children always come after their parent: a reverse pass sees every subtree whole
        // before adding it to its parent.
        for index in (1..nodes.len()).rev() {
            let (parent, total, files, dirs, is_dir) = {
                let node = &nodes[index];
                (
                    node.parent as usize,
                    node.total_bytes,
                    node.files,
                    node.dirs,
                    !node.flags.contains(Flags::FILE),
                )
            };
            let parent = &mut nodes[parent];
            parent.total_bytes += total;
            parent.files += files;
            parent.dirs += dirs + u32::from(is_dir);
        }
        self.sort_children();
        self.tree.complete = complete;
        self.tree.shrink();
        self.tree
    }

    fn sort_children(&mut self) {
        let mut children = Vec::new();
        for index in 0..self.tree.nodes.len() {
            children.clear();
            let mut next = self.tree.nodes[index].first_child;
            while next != NONE {
                children.push(next);
                next = self.tree.nodes[next as usize].next_sibling;
            }
            if children.len() < 2 {
                continue;
            }
            let tree = &self.tree;
            children.sort_by(|&a, &b| {
                let (na, nb) = (&tree.nodes[a as usize], &tree.nodes[b as usize]);
                nb.total_bytes
                    .cmp(&na.total_bytes)
                    .then_with(|| tree.name(NodeId(a)).cmp(tree.name(NodeId(b))))
            });
            self.tree.nodes[index].first_child = children[0];
            self.tree.prev_sibling[children[0] as usize] = NONE;
            for pair in children.windows(2) {
                self.tree.nodes[pair[0] as usize].next_sibling = pair[1];
                self.tree.prev_sibling[pair[1] as usize] = pair[0];
            }
            let last = children[children.len() - 1] as usize;
            self.tree.nodes[last].next_sibling = NONE;
        }
    }
}

impl Tree {
    fn shrink(&mut self) {
        self.nodes.shrink_to_fit();
        self.own_bytes.shrink_to_fit();
        self.prev_sibling.shrink_to_fit();
        self.names.shrink_to_fit();
        self.unreadable.shrink_to_fit();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn os(name: &str) -> &OsStr {
        OsStr::new(name)
    }

    /// proyecto/{a.txt, src/{main.rs, lib.rs}, build/out/app.bin} with 4 KB per file, plus a
    /// 5 GB large file in build.
    fn sample() -> (Tree, [NodeId; 5]) {
        let mut builder = TreeBuilder::new(Path::new("/tmp/proyecto"));
        let root = builder.root();
        builder.add_loose(root, 4096, 1);
        let src = builder.add_dir(root, os("src"));
        builder.add_loose(src, 8192, 2);
        let build = builder.add_dir(root, os("build"));
        let out = builder.add_dir(build, os("out"));
        builder.add_loose(out, 4096, 1);
        let big = builder.add_file(build, os("video.mov"), 5_000_000_000);
        (builder.finish(true), [root, src, build, out, big])
    }

    #[test]
    fn node_is_40_bytes() {
        assert_eq!(size_of::<Node>(), 40);
    }

    #[test]
    fn totals_add_up_the_whole_subtree() {
        let (tree, [root, src, build, out, big]) = sample();
        let root_info = tree.node(root);
        assert_eq!(root_info.total_bytes, 4096 + 8192 + 4096 + 5_000_000_000);
        assert_eq!(root_info.files, 5);
        assert_eq!(root_info.dirs, 3);
        assert_eq!(root_info.own_bytes, 4096);
        assert_eq!(root_info.own_files, 1);

        let build_info = tree.node(build);
        assert_eq!(build_info.total_bytes, 4096 + 5_000_000_000);
        assert_eq!(build_info.files, 2);
        assert_eq!(build_info.dirs, 1);
        assert_eq!(build_info.own_bytes, 0);

        assert_eq!(tree.node(src).dirs, 0);
        assert_eq!(tree.node(out).parent, Some(build));
        let big_info = tree.node(big);
        assert!(big_info.flags.contains(Flags::FILE));
        assert_eq!((big_info.files, big_info.dirs), (1, 0));
        assert_eq!(tree.children(big).count(), 0);
        assert!(tree.is_complete());
    }

    /// ana/{Library 201 GB/{Caches 29,4 GB, Developer 78,7 GB/{DerivedData 41,2 GB},
    /// Logs (unreadable)}, Movies 180 GB}, in MB, with 1 file per folder.
    fn home() -> (Tree, [NodeId; 7]) {
        const MB: u64 = 1_000_000;
        let mut b = TreeBuilder::new(Path::new("/Users/ana"));
        let root = b.root();
        let library = b.add_dir(root, os("Library"));
        b.add_loose(library, 92_900 * MB, 1);
        let caches = b.add_dir(library, os("Caches"));
        b.add_loose(caches, 29_400 * MB, 1);
        let developer = b.add_dir(library, os("Developer"));
        b.add_loose(developer, 37_500 * MB, 1);
        let derived = b.add_dir(developer, os("DerivedData"));
        b.add_loose(derived, 41_200 * MB, 1);
        let logs = b.add_dir(library, os("Logs"));
        b.mark_unreadable(logs);
        let movies = b.add_dir(root, os("Movies"));
        b.add_loose(movies, 180_000 * MB, 1);
        (
            b.finish(true),
            [root, library, caches, developer, derived, logs, movies],
        )
    }

    fn names(tree: &Tree, id: NodeId) -> Vec<&str> {
        tree.children(id).map(|c| tree.name(c)).collect()
    }

    #[test]
    fn remove_subtracts_from_every_ancestor() {
        let (mut tree, [root, library, _, developer, derived, _, _]) = home();
        let before = (tree.node(root), tree.node(library));
        let (root_bytes, library_bytes) = (before.0.total_bytes, before.1.total_bytes);
        let removed = tree.remove(developer).unwrap();
        assert_eq!(
            removed,
            Removed {
                bytes: 78_700_000_000,
                files: 2,
                dirs: 2
            }
        );
        assert_eq!(tree.total_bytes(library), library_bytes - 78_700_000_000);
        assert_eq!(tree.total_bytes(root), root_bytes - 78_700_000_000);
        assert_eq!(tree.node(library).files, 2);
        assert_eq!(tree.node(library).dirs, 2);
        assert_eq!(tree.node(root).dirs, 4);
        assert_eq!(tree.child_count(library), 2);
        assert_eq!(names(&tree, library), ["Caches", "Logs"]);
        // The node and what was inside are gone.
        assert!(!tree.contains(developer));
        assert!(!tree.contains(derived));
        assert!(tree.contains(library));
        assert!(tree.flags(developer).contains(Flags::DELETED));
        assert!(!tree.flags(derived).contains(Flags::DELETED));
    }

    #[test]
    fn remove_keeps_siblings_largest_first() {
        let (mut tree, [root, library, caches, developer, ..]) = home();
        assert_eq!(names(&tree, root), ["Library", "Movies"]);
        tree.remove(developer).unwrap();
        tree.remove(caches).unwrap();
        // Library (92,9 GB) is now smaller than Movies (180 GB).
        assert_eq!(names(&tree, root), ["Movies", "Library"]);
        assert_eq!(tree.child_count(root), 2);
        assert_eq!(names(&tree, library), ["Logs"]);
    }

    #[test]
    fn remove_bumps_the_generation_and_refuses_twice_and_the_root() {
        let (mut tree, [root, _, caches, _, derived, logs, _]) = home();
        assert_eq!(tree.generation(), 0);
        assert_eq!(tree.unreadable(), [logs]);
        tree.remove(caches).unwrap();
        assert_eq!(tree.generation(), 1);
        assert_eq!(tree.remove(caches), None);
        assert_eq!(tree.remove(root), None);
        assert_eq!(tree.remove(NodeId::from_index(999)), None);
        assert_eq!(tree.generation(), 1);
        tree.remove(logs).unwrap();
        assert_eq!(tree.unreadable(), []);
        assert_eq!(tree.generation(), 2);
        assert!(tree.contains(derived));
    }

    /// Everything a reader sees of the subtree of `id`: names, sizes and counts in order.
    fn snapshot(tree: &Tree, id: NodeId) -> Vec<(String, u64, u32, u32, u32, u64)> {
        let mut out = Vec::new();
        let mut stack = vec![id];
        while let Some(n) = stack.pop() {
            let info = tree.node(n);
            out.push((
                tree.path(n).to_string_lossy().into_owned(),
                info.total_bytes,
                info.files,
                info.dirs,
                tree.child_count(n),
                info.own_bytes,
            ));
            let children: Vec<NodeId> = tree.children(n).collect();
            stack.extend(children.into_iter().rev());
        }
        out
    }

    #[test]
    fn restore_undoes_remove_exactly() {
        let (mut tree, [root, library, caches, developer, derived, logs, _]) = home();
        let before = snapshot(&tree, root);
        let unreadable_before = tree.unreadable().to_vec();
        let removed = tree.remove(developer).unwrap();
        assert_eq!(tree.restore(developer, &[]), Some(removed));
        assert_eq!(snapshot(&tree, root), before);
        tree.assert_links(root);
        assert!(tree.contains(derived));
        assert_eq!(tree.generation(), 2);

        // Two siblings back in either order, and an unreadable folder listed again.
        tree.remove(caches).unwrap();
        let before_logs: Vec<NodeId> = tree.unreadable().to_vec();
        tree.remove(logs).unwrap();
        let forgotten: Vec<NodeId> = before_logs
            .iter()
            .copied()
            .filter(|n| !tree.unreadable().contains(n))
            .collect();
        assert_eq!(forgotten, [logs]);
        assert!(tree.restore(logs, &forgotten).is_some());
        assert!(tree.restore(caches, &[]).is_some());
        assert_eq!(snapshot(&tree, root), before);
        assert_eq!(tree.unreadable(), unreadable_before);
        tree.assert_links(root);
        assert_eq!(names(&tree, library), ["Developer", "Caches", "Logs"]);
    }

    #[test]
    fn restore_refuses_what_was_not_removed() {
        let (mut tree, [root, library, _, developer, derived, ..]) = home();
        assert_eq!(tree.restore(developer, &[]), None);
        assert_eq!(tree.restore(root, &[]), None);
        assert_eq!(tree.restore(NodeId::from_index(999), &[]), None);
        tree.remove(developer).unwrap();
        // Only the top of a removed subtree comes back, and only once.
        assert_eq!(tree.restore(derived, &[]), None);
        assert!(tree.restore(developer, &[]).is_some());
        assert_eq!(tree.restore(developer, &[]), None);
        // Not while its parent is out of the tree.
        tree.remove(developer).unwrap();
        tree.remove(library).unwrap();
        assert_eq!(tree.restore(developer, &[]), None);
        assert_eq!(tree.generation(), 4);
    }

    #[test]
    fn replace_contents_grafts_a_new_scan_of_the_folder() {
        const MB: u64 = 1_000_000;
        let (mut tree, [root, library, _, developer, derived, ..]) = home();
        let root_before = tree.total_bytes(root);
        // What was left of Developer: 1 MB loose, Xcode/ with 2 MB and an unreadable folder.
        let mut b = TreeBuilder::new(Path::new("/Users/ana/Library/Developer"));
        b.add_loose(b.root(), MB, 1);
        let xcode = b.add_dir(b.root(), os("Xcode"));
        b.add_loose(xcode, 2 * MB, 2);
        let locked = b.add_dir(xcode, os("bloqueada"));
        b.mark_unreadable(locked);
        let fresh = b.finish(true);

        assert!(tree.replace_contents(developer, &fresh));
        assert!(tree.contains(developer));
        assert!(!tree.contains(derived));
        let info = tree.node(developer);
        assert_eq!((info.total_bytes, info.files, info.dirs), (3 * MB, 3, 2));
        assert_eq!((info.own_bytes, info.own_files), (MB, 1));
        assert_eq!(names(&tree, developer), ["Xcode"]);
        let xcode = tree.children(developer).next().unwrap();
        assert_eq!(
            tree.path(xcode),
            Path::new("/Users/ana/Library/Developer/Xcode")
        );
        assert_eq!(tree.total_bytes(xcode), 2 * MB);
        assert_eq!(tree.node(xcode).parent, Some(developer));
        let locked = tree.children(xcode).next().unwrap();
        assert!(tree.unreadable().contains(&locked));
        assert_eq!(tree.total_bytes(root), root_before - 78_700 * MB + 3 * MB);
        // Developer (3 MB) is now after Caches (29,4 GB).
        assert_eq!(names(&tree, library), ["Caches", "Developer", "Logs"]);
        assert_eq!(tree.generation(), 1);
        assert!(!tree.replace_contents(derived, &fresh));
    }

    /// A home whose `Library/Mail` could not be read (`restricted`) and holds an unreadable
    /// `Mail/V9` (`denied`), as after a scan without Full Disk Access.
    fn home_with_locked_mail() -> (Tree, NodeId, NodeId) {
        let mut b = TreeBuilder::new(Path::new("/Users/ana"));
        let library = b.add_dir(b.root(), os("Library"));
        b.add_loose(library, 5_000, 1);
        let mail = b.add_dir(library, os("Mail"));
        b.mark_unreadable_for(mail, UnreadableReason::Restricted);
        let v9 = b.add_dir(mail, os("V9"));
        b.mark_unreadable_for(v9, UnreadableReason::Denied);
        (b.finish(true), library, mail)
    }

    #[test]
    fn replace_contents_clears_unreadable_when_the_folder_reads_now() {
        let (mut tree, library, mail) = home_with_locked_mail();
        assert_eq!(tree.unreadable_counts().restricted, 1);
        assert_eq!(tree.unreadable_counts().denied, 1);
        let mut b = TreeBuilder::new(Path::new("/Users/ana/Library/Mail"));
        b.add_loose(b.root(), 7_000, 3);
        let fresh = b.finish(true);

        assert!(tree.replace_contents(mail, &fresh));
        assert_eq!(tree.unreadable_reason(mail), None);
        assert!(!tree.node(mail).flags.contains(Flags::UNREADABLE));
        assert_eq!(tree.unreadable(), []);
        let counts = tree.unreadable_counts();
        assert_eq!((counts.restricted, counts.denied), (0, 0));
        assert_eq!(tree.total_bytes(library), 12_000);
    }

    #[test]
    fn replace_contents_keeps_a_folder_that_still_cannot_be_read() {
        let (mut tree, _, mail) = home_with_locked_mail();
        let mut b = TreeBuilder::new(Path::new("/Users/ana/Library/Mail"));
        let root = b.root();
        b.mark_unreadable_for(root, UnreadableReason::Restricted);
        let fresh = b.finish(true);

        assert!(tree.replace_contents(mail, &fresh));
        assert_eq!(
            tree.unreadable_reason(mail),
            Some(UnreadableReason::Restricted)
        );
        // Mail once; V9 was inside and is gone with the old contents.
        assert_eq!(tree.unreadable(), [mail]);
        assert_eq!(tree.unreadable_counts().restricted, 1);
        assert_eq!(tree.unreadable_counts().denied, 0);
    }

    #[test]
    fn replace_contents_swaps_the_unreadable_folders_inside() {
        let (mut tree, _, mail) = home_with_locked_mail();
        let mut b = TreeBuilder::new(Path::new("/Users/ana/Library/Mail"));
        let v10 = b.add_dir(b.root(), os("V10"));
        b.mark_unreadable_for(v10, UnreadableReason::Other);
        let fresh = b.finish(true);

        assert!(tree.replace_contents(mail, &fresh));
        let v10 = tree.children(mail).next().unwrap();
        assert_eq!(tree.unreadable(), [v10]);
        let counts = tree.unreadable_counts();
        assert_eq!((counts.restricted, counts.denied, counts.other), (0, 0, 1));
    }

    #[test]
    fn find_path_is_the_inverse_of_path() {
        let (mut tree, [root, library, caches, developer, derived, _, _]) = home();
        for id in [root, library, caches, developer, derived] {
            assert_eq!(tree.find_path(&tree.path(id)), Some(id));
        }
        assert_eq!(tree.find_path(Path::new("/Users/ana/Library/Nope")), None);
        assert_eq!(tree.find_path(Path::new("/Users/bea/Library")), None);
        tree.remove(developer).unwrap();
        assert_eq!(tree.find_path(&tree.path(derived)), None);
    }

    #[test]
    fn empty_folder_is_a_node_with_nothing() {
        let mut builder = TreeBuilder::new(Path::new("/tmp/x"));
        let empty = builder.add_dir(builder.root(), os("vacia"));
        let tree = builder.finish(true);
        assert_eq!(tree.node(empty).total_bytes, 0);
        assert_eq!(tree.node(empty).files, 0);
        assert_eq!(tree.node(tree.root()).dirs, 1);
    }

    #[test]
    fn children_are_sorted_largest_first_then_by_name() {
        let mut builder = TreeBuilder::new(Path::new("/r"));
        let root = builder.root();
        for (name, bytes) in [("b", 10), ("a", 10), ("c", 30), ("d", 0)] {
            let dir = builder.add_dir(root, os(name));
            builder.add_loose(dir, bytes, 1);
        }
        let tree = builder.finish(true);
        let names: Vec<&str> = tree.children(root).map(|id| tree.name(id)).collect();
        assert_eq!(names, ["c", "a", "b", "d"]);
    }

    #[test]
    fn path_joins_the_names_from_the_root() {
        let (tree, [root, _, build, out, big]) = sample();
        assert_eq!(tree.path(root), Path::new("/tmp/proyecto"));
        assert_eq!(tree.path(out), Path::new("/tmp/proyecto/build/out"));
        assert_eq!(tree.path(big), Path::new("/tmp/proyecto/build/video.mov"));
        assert_eq!(tree.name(build), "build");
        assert_eq!(tree.name(root), "/tmp/proyecto");
    }

    #[test]
    fn unreadable_folders_are_flagged_and_listed_once() {
        let mut builder = TreeBuilder::new(Path::new("/r"));
        let mail = builder.add_dir(builder.root(), os("Mail"));
        builder.mark_unreadable(mail);
        builder.mark_unreadable(mail);
        let tree = builder.finish(false);
        assert!(tree.node(mail).flags.contains(Flags::UNREADABLE));
        assert_eq!(tree.unreadable(), [mail]);
        assert!(!tree.is_complete());
    }

    #[test]
    fn unreadable_folders_keep_their_first_reason() {
        let mut builder = TreeBuilder::new(Path::new("/r"));
        let root = builder.root();
        let mail = builder.add_dir(root, os("Mail"));
        let other_user = builder.add_dir(root, os("ana"));
        let broken = builder.add_dir(root, os("broken"));
        let fine = builder.add_dir(root, os("fine"));
        builder.mark_unreadable_for(mail, UnreadableReason::Restricted);
        builder.mark_unreadable_for(mail, UnreadableReason::Denied);
        builder.mark_unreadable_for(other_user, UnreadableReason::Denied);
        builder.mark_unreadable(broken);
        let tree = builder.finish(true);
        assert_eq!(
            tree.unreadable_reason(mail),
            Some(UnreadableReason::Restricted)
        );
        assert_eq!(
            tree.unreadable_reason(other_user),
            Some(UnreadableReason::Denied)
        );
        assert_eq!(
            tree.unreadable_reason(broken),
            Some(UnreadableReason::Other)
        );
        assert_eq!(tree.unreadable_reason(fine), None);
        assert_eq!(
            tree.unreadable_counts(),
            UnreadableCounts {
                restricted: 1,
                denied: 1,
                other: 1
            }
        );
        assert_eq!(tree.unreadable_counts().total(), 3);
    }

    #[test]
    fn saved_flags_accept_one_reason_on_an_unreadable_folder_only() {
        let unreadable = Flags::UNREADABLE.bits();
        let restricted = Flags::RESTRICTED.bits();
        let denied = Flags::DENIED.bits();
        assert_eq!(
            Flags::from_saved(unreadable).and_then(Flags::unreadable_reason),
            Some(UnreadableReason::Other)
        );
        assert_eq!(
            Flags::from_saved(unreadable | restricted).and_then(Flags::unreadable_reason),
            Some(UnreadableReason::Restricted)
        );
        assert_eq!(
            Flags::from_saved(unreadable | denied).and_then(Flags::unreadable_reason),
            Some(UnreadableReason::Denied)
        );
        assert!(Flags::from_saved(restricted).is_none());
        assert!(Flags::from_saved(unreadable | restricted | denied).is_none());
        assert!(Flags::from_saved(Flags::DELETED.bits()).is_none());
    }

    #[cfg(unix)]
    #[test]
    fn names_that_are_not_unicode_are_flagged() {
        use std::os::unix::ffi::OsStrExt;
        let mut builder = TreeBuilder::new(Path::new("/r"));
        let bad = builder.add_dir(builder.root(), OsStr::from_bytes(b"caf\xe9"));
        let good = builder.add_dir(builder.root(), os("café"));
        let tree = builder.finish(true);
        assert!(tree.node(bad).flags.contains(Flags::LOSSY_NAME));
        assert_eq!(tree.name(bad), "caf\u{fffd}");
        assert!(!tree.node(good).flags.contains(Flags::LOSSY_NAME));
    }

    #[test]
    fn heap_bytes_counts_nodes_and_names() {
        let (tree, _) = sample();
        assert!(
            tree.heap_bytes() >= tree.len() * (40 + 8) + "/tmp/proyectosrcbuildoutvideo.mov".len()
        );
    }

    mod properties {
        use proptest::prelude::*;

        use super::*;

        /// One insertion: under the `parent`-th folder created so far (modulo), add a folder, a
        /// large file or loose files.
        #[derive(Debug, Clone)]
        enum Op {
            Dir(usize),
            File(usize, u64),
            Loose(usize, u64, u32),
        }

        fn op() -> impl Strategy<Value = Op> {
            prop_oneof![
                any::<usize>().prop_map(Op::Dir),
                (any::<usize>(), 0..10_000_000_000u64).prop_map(|(p, b)| Op::File(p, b)),
                (any::<usize>(), 0..1_000_000u64, 0..100u32)
                    .prop_map(|(p, b, f)| Op::Loose(p, b, f)),
            ]
        }

        proptest! {
            #[test]
            fn every_node_totals_what_was_inserted_below_it(ops in prop::collection::vec(op(), 0..300)) {
                let mut builder = TreeBuilder::new(Path::new("/r"));
                let mut dirs = vec![builder.root()];
                // Reference model: per node, (parent, own bytes, own files, is_dir).
                let mut model: Vec<(Option<usize>, u64, u32, bool)> = vec![(None, 0, 0, true)];
                for op in ops {
                    match op {
                        Op::Dir(p) => {
                            let parent = dirs[p % dirs.len()];
                            let id = builder.add_dir(parent, OsStr::new("d"));
                            model.push((Some(parent.index()), 0, 0, true));
                            dirs.push(id);
                        }
                        Op::File(p, bytes) => {
                            let parent = dirs[p % dirs.len()];
                            builder.add_file(parent, OsStr::new("f"), bytes);
                            model.push((Some(parent.index()), bytes, 1, false));
                        }
                        Op::Loose(p, bytes, files) => {
                            let dir = dirs[p % dirs.len()];
                            builder.add_loose(dir, bytes, files);
                            model[dir.index()].1 += bytes;
                            model[dir.index()].2 += files;
                        }
                    }
                }
                let tree = builder.finish(true);
                prop_assert_eq!(tree.len(), model.len());

                // Expected subtree sums, from the model, by walking up from every node.
                let mut expected = vec![(0u64, 0u32, 0u32); model.len()];
                for (index, &(_, bytes, files, is_dir)) in model.iter().enumerate() {
                    let mut current = Some(index);
                    let mut first = true;
                    while let Some(i) = current {
                        expected[i].0 += bytes;
                        expected[i].1 += files;
                        if !first && is_dir {
                            expected[i].2 += 1;
                        }
                        first = false;
                        current = model[i].0;
                    }
                }
                for (index, &(_, own_bytes, own_files, is_dir)) in model.iter().enumerate() {
                    let info = tree.node(NodeId::from_index(index));
                    prop_assert_eq!((info.total_bytes, info.files, info.dirs), expected[index]);
                    if is_dir {
                        prop_assert_eq!((info.own_bytes, info.own_files), (own_bytes, own_files));
                    }
                    let children: Vec<u64> =
                        tree.children(NodeId::from_index(index)).map(|c| tree.node(c).total_bytes).collect();
                    prop_assert!(children.windows(2).all(|w| w[0] >= w[1]));
                }
            }
        }
    }
}
