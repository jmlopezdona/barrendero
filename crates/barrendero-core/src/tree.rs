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

    pub fn contains(self, other: Self) -> bool {
        self.0 & other.0 == other.0
    }

    fn insert(&mut self, other: Self) {
        self.0 |= other.0;
    }
}

impl fmt::Debug for Flags {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let names = [
            (Self::FILE, "FILE"),
            (Self::UNREADABLE, "UNREADABLE"),
            (Self::LOSSY_NAME, "LOSSY_NAME"),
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

    fn raw(&self, id: NodeId) -> &Node {
        &self.nodes[id.index()]
    }

    pub fn name(&self, id: NodeId) -> &str {
        let node = self.raw(id);
        let start = node.name_start as usize;
        &self.names[start..start + usize::from(node.name_len)]
    }

    /// Whether `id` is a node of this tree.
    pub fn contains(&self, id: NodeId) -> bool {
        id.index() < self.nodes.len()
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

    /// Memory reserved by the tree (nodes, names and lists), for RNF-3.
    pub fn heap_bytes(&self) -> usize {
        self.nodes.capacity() * size_of::<Node>()
            + self.own_bytes.capacity() * size_of::<u64>()
            + self.names.capacity()
            + self.unreadable.capacity() * size_of::<NodeId>()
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

    /// Marks a folder as unreadable and remembers it.
    pub fn mark_unreadable(&mut self, dir: NodeId) {
        let node = &mut self.tree.nodes[dir.index()];
        if !node.flags.contains(Flags::UNREADABLE) {
            node.flags.insert(Flags::UNREADABLE);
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
            for pair in children.windows(2) {
                self.tree.nodes[pair[0] as usize].next_sibling = pair[1];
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
