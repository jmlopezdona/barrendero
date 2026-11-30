//! Cut-down views of the tree for the UI (RF-EXP-1, design D2 of `add-folder-views`): from a
//! focus folder and a depth, the flat list of visible blocks with their position and width
//! relative to the focus. The UI never receives the whole tree (ADR-4).
//!
//! Blocks narrower than `min_fraction` of the focus are left out with everything below them.
//! With `min_fraction ≥ 0.003` a level holds at most 333 blocks, so a view of 8 levels has at
//! most 1 + 7 × 333 = 2 332 blocks, however big the tree.

use serde::Serialize;

use crate::kind::{Classifier, Kind, KindCtx};
use crate::protected::ProtectedNodes;
use crate::tree::{Flags, NodeId, Tree};

/// Fewest and most levels of a view, the focus included.
pub const MIN_DEPTH: u8 = 2;
pub const MAX_DEPTH: u8 = 8;
/// Narrowest block that may be asked for, as a fraction of the focus.
pub const MIN_FRACTION: f64 = 0.003;
/// Most blocks a view can hold (2 332 by construction, rounded up).
pub const MAX_BLOCKS: usize = 2_400;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ViewRequest {
    pub focus: NodeId,
    /// Levels, the focus included: `MIN_DEPTH..=MAX_DEPTH`.
    pub depth: u8,
    /// Narrowest block shown, as a fraction of the focus: `MIN_FRACTION..=1`.
    pub min_fraction: f64,
}

/// Why a view cannot be computed. Codes, not texts: the app turns them into its own error codes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ViewError {
    Depth,
    Fraction,
    NotAFolder,
    NoSuchNode,
}

impl std::fmt::Display for ViewError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Depth => "invalid depth",
            Self::Fraction => "invalid fraction",
            Self::NotAFolder => "not a folder",
            Self::NoSuchNode => "no such node",
        })
    }
}

impl std::error::Error for ViewError {}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct View {
    /// Version of the tree the view was computed from.
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub generation: u64,
    pub focus: NodeId,
    /// Folders from the scanned root down to the focus, both included.
    pub ancestors: Vec<Crumb>,
    /// Visible blocks, by level and then by position. The first one is the focus.
    pub nodes: Vec<ViewNode>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct Crumb {
    pub id: NodeId,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
#[allow(
    clippy::struct_excessive_bools,
    reason = "flat IPC shape the UI reads per block (design D2)"
)]
pub struct ViewNode {
    /// `None` for the loose files of a folder («Otros ficheros»).
    pub id: Option<NodeId>,
    /// Index in `nodes` of the block above; `None` for the focus.
    pub parent: Option<u32>,
    /// 0 is the focus.
    pub level: u8,
    /// Position and width relative to the focus, in `[0, 1]`.
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub offset: f64,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub width: f64,
    /// Empty for loose files: the UI names them in its language.
    pub name: String,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub bytes: u64,
    pub kind: Kind,
    pub is_file: bool,
    /// The node has children in the tree, even if none is visible.
    pub has_children: bool,
    pub unreadable: bool,
    /// Barrendero never deletes it (RF-PRT-1). Always `false` for loose files.
    pub protected: bool,
    /// The loose files of the folder above.
    pub other: bool,
}

/// The view of `tree` that `request` asks for.
///
/// # Errors
///
/// [`ViewError::Depth`] or [`ViewError::Fraction`] for a request out of range,
/// [`ViewError::NoSuchNode`] if the focus is not in the tree, and [`ViewError::NotAFolder`] if
/// it is a large file.
#[allow(clippy::cast_precision_loss)]
pub fn view(
    tree: &Tree,
    classifier: &Classifier,
    protected: &ProtectedNodes,
    request: &ViewRequest,
) -> Result<View, ViewError> {
    if !(MIN_DEPTH..=MAX_DEPTH).contains(&request.depth) {
        return Err(ViewError::Depth);
    }
    // Written so that NaN is refused too.
    if !(request.min_fraction >= MIN_FRACTION && request.min_fraction <= 1.0) {
        return Err(ViewError::Fraction);
    }
    let focus = request.focus;
    if !tree.contains(focus) {
        return Err(ViewError::NoSuchNode);
    }
    if tree.flags(focus).contains(Flags::FILE) {
        return Err(ViewError::NotAFolder);
    }

    let chain = chain(tree, focus);
    let focus_ctx = context(tree, classifier, &chain);
    let ancestors = chain
        .iter()
        .map(|&id| Crumb {
            id,
            name: tree.name(id).to_owned(),
        })
        .collect();

    let total = tree.total_bytes(focus);
    let focus_inside = protected.inside(tree, focus);
    let mut layout = Layout {
        tree,
        classifier,
        protected,
        scale: if total == 0 { 0.0 } else { 1.0 / total as f64 },
        min_fraction: request.min_fraction,
        nodes: vec![block(
            tree,
            focus,
            None,
            0,
            0.0,
            1.0,
            focus_ctx.kind(),
            protected.protected(focus_inside, focus),
        )],
        contexts: vec![Some((focus_ctx, focus_inside))],
    };
    // Level by level, so that `nodes` ends up sorted by level and then by offset.
    let mut level_start = 0;
    for level in 1..request.depth {
        let level_end = layout.nodes.len();
        for parent_index in level_start..level_end {
            layout.place_children(parent_index, level);
        }
        level_start = level_end;
    }

    Ok(View {
        generation: tree.generation(),
        focus,
        ancestors,
        nodes: layout.nodes,
    })
}

/// The nodes from the root down to `id`, both included.
pub(crate) fn chain(tree: &Tree, id: NodeId) -> Vec<NodeId> {
    let mut chain = vec![id];
    let mut current = id;
    while let Some(parent) = tree.parent(current) {
        chain.push(parent);
        current = parent;
    }
    chain.reverse();
    chain
}

/// The kind context of the last node of `chain`, applying the rules from the root down.
pub(crate) fn context(tree: &Tree, classifier: &Classifier, chain: &[NodeId]) -> KindCtx {
    chain[1..]
        .iter()
        .fold(classifier.root(tree.root_path()), |ctx, &id| {
            classifier.child(&ctx, tree.name(id), tree.flags(id).contains(Flags::FILE))
        })
}

/// The content type of node `id` (a folder or a large file), or `None` if it is not in the tree.
/// O(depth).
pub fn node_kind(tree: &Tree, classifier: &Classifier, id: NodeId) -> Option<Kind> {
    tree.contains(id)
        .then(|| context(tree, classifier, &chain(tree, id)).kind())
}

/// The blocks placed so far, with the kind context of each one and whether it is inside a
/// protected folder (`None` for loose files).
struct Layout<'a> {
    tree: &'a Tree,
    classifier: &'a Classifier,
    protected: &'a ProtectedNodes,
    /// 1 / size of the focus.
    scale: f64,
    min_fraction: f64,
    nodes: Vec<ViewNode>,
    contexts: Vec<Option<(KindCtx, bool)>>,
}

impl Layout<'_> {
    /// Places the visible children of block `parent_index`, largest first from its offset, with
    /// its loose files among them by size.
    #[allow(clippy::cast_precision_loss)]
    fn place_children(&mut self, parent_index: usize, level: u8) {
        let parent = &self.nodes[parent_index];
        let (Some(parent_id), Some((parent_ctx, parent_inside))) =
            (parent.id, self.contexts[parent_index])
        else {
            return;
        };
        // Large files and unreadable folders have nothing below them.
        if parent.is_file || parent.unreadable {
            return;
        }
        let tree = self.tree;
        let parent_ref = Some(u32::try_from(parent_index).unwrap_or(u32::MAX));
        let mut offset = parent.offset;
        let own_bytes = tree.own_bytes(parent_id);
        let own = ViewNode {
            id: None,
            parent: parent_ref,
            level,
            offset: 0.0,
            width: own_bytes as f64 * self.scale,
            name: String::new(),
            bytes: own_bytes,
            kind: parent_ctx.kind(),
            is_file: false,
            has_children: false,
            unreadable: false,
            protected: false,
            other: true,
        };
        let mut own = (own_bytes > 0 && own.width >= self.min_fraction).then_some(own);

        for child in tree.children(parent_id) {
            let bytes = tree.total_bytes(child);
            let width = bytes as f64 * self.scale;
            if width < self.min_fraction {
                // Children are sorted largest first: all the rest are narrower.
                break;
            }
            if let Some(block) = own.take_if(|own| own.bytes > bytes) {
                self.push_own(block, &mut offset);
            }
            let is_file = tree.flags(child).contains(Flags::FILE);
            let ctx = self
                .classifier
                .child(&parent_ctx, tree.name(child), is_file);
            let inside = self.protected.child_inside(parent_inside, child);
            self.nodes.push(block(
                tree,
                child,
                parent_ref,
                level,
                offset,
                width,
                ctx.kind(),
                self.protected.protected(inside, child),
            ));
            self.contexts.push(Some((ctx, inside)));
            offset += width;
        }
        if let Some(block) = own {
            self.push_own(block, &mut offset);
        }
    }

    fn push_own(&mut self, mut block: ViewNode, offset: &mut f64) {
        block.offset = *offset;
        *offset += block.width;
        self.nodes.push(block);
        self.contexts.push(None);
    }
}

#[allow(clippy::too_many_arguments, reason = "one block, field by field")]
fn block(
    tree: &Tree,
    id: NodeId,
    parent: Option<u32>,
    level: u8,
    offset: f64,
    width: f64,
    kind: Kind,
    protected: bool,
) -> ViewNode {
    let flags = tree.flags(id);
    let is_file = flags.contains(Flags::FILE);
    let unreadable = flags.contains(Flags::UNREADABLE);
    ViewNode {
        id: Some(id),
        parent,
        level,
        offset,
        width,
        name: tree.name(id).to_owned(),
        bytes: tree.total_bytes(id),
        kind,
        is_file,
        has_children: !is_file && !unreadable && tree.children(id).next().is_some(),
        unreadable,
        protected,
        other: false,
    }
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;
    use std::path::Path;

    use super::*;
    use crate::kind::{Os, home_for_tests};
    use crate::tree::TreeBuilder;

    const GB: u64 = 1_000_000_000;
    const MB: u64 = 1_000_000;

    fn mac() -> Classifier {
        Classifier::new(Os::MacOs, Some(&home_for_tests(Os::MacOs)), true)
    }

    struct Mac {
        tree: Tree,
        users: NodeId,
        library: NodeId,
        developer: NodeId,
        movies: NodeId,
        video: NodeId,
        downloads: NodeId,
        mail: NodeId,
    }

    /// `Macintosh HD` with 776 GB used, `Users` with 530 GB.
    fn mac_tree() -> Mac {
        let mut b = TreeBuilder::new(Path::new("/"));
        let root = b.root();
        let dir = |b: &mut TreeBuilder, parent, name: &str, loose: u64| {
            let id = b.add_dir(parent, OsStr::new(name));
            if loose > 0 {
                b.add_loose(id, loose, 10);
            }
            id
        };
        let users = dir(&mut b, root, "Users", 0);
        let system = dir(&mut b, root, "System", 40 * GB);
        dir(&mut b, system, "Library", 100 * GB);
        let apps = dir(&mut b, root, "Applications", 20 * GB);
        dir(&mut b, apps, "Xcode.app", 40 * GB);
        dir(&mut b, root, "private", 46 * GB);

        let ana = dir(&mut b, users, "ana", 0);
        let library = dir(&mut b, ana, "Library", 56_300 * MB);
        let developer = dir(&mut b, library, "Developer", 78_700 * MB);
        dir(&mut b, library, "Caches", 60 * GB);
        let mail = dir(&mut b, library, "Mail", 5 * GB);
        b.mark_unreadable(mail);
        let movies = dir(&mut b, ana, "Movies", 137_900 * MB);
        let video = b.add_file(movies, OsStr::new("entrevista-completa.mov"), 12_100 * MB);
        let downloads = dir(&mut b, ana, "Downloads", 307 * MB);
        dir(&mut b, downloads, "instaladores", 47_993 * MB);
        dir(&mut b, ana, "Documents", 131_700 * MB);
        Mac {
            tree: b.finish(true),
            users,
            library,
            developer,
            movies,
            video,
            downloads,
            mail,
        }
    }

    fn request(focus: NodeId, depth: u8) -> ViewRequest {
        ViewRequest {
            focus,
            depth,
            min_fraction: MIN_FRACTION,
        }
    }

    fn find<'a>(view: &'a View, name: &str) -> &'a ViewNode {
        view.nodes
            .iter()
            .find(|n| n.name == name)
            .unwrap_or_else(|| panic!("no block {name}"))
    }

    #[test]
    fn the_root_with_four_levels() {
        let m = mac_tree();
        assert_eq!(m.tree.total_bytes(m.tree.root()), 776 * GB);
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.tree.root(), 4),
        )
        .unwrap();
        let first = &v.nodes[0];
        assert_eq!((first.level, first.offset, first.width), (0, 0.0, 1.0));
        assert_eq!(first.id, Some(m.tree.root()));
        assert_eq!(first.kind, Kind::Sys);
        assert_eq!(v.nodes.iter().map(|n| n.level).max(), Some(3));
        let users = find(&v, "Users");
        assert_eq!((users.level, users.offset), (1, 0.0));
        assert_eq!(users.id, Some(m.users));
        assert!((users.width - 0.683).abs() < 0.001, "{}", users.width);
        assert_eq!(users.kind, Kind::Docs);
        let library = v.nodes.iter().find(|n| n.id == Some(m.library)).unwrap();
        assert_eq!((library.level, library.kind), (3, Kind::Cache));
        assert_eq!(find(&v, "Xcode.app").kind, Kind::Apps);
        check(&m.tree, &v, &request(m.tree.root(), 4));
    }

    #[test]
    fn siblings_are_contiguous_and_largest_first() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.tree.root(), 5),
        )
        .unwrap();
        let children: Vec<&ViewNode> = v.nodes.iter().filter(|n| n.parent == Some(0)).collect();
        assert_eq!(children[0].offset, 0.0);
        for pair in children.windows(2) {
            assert!(pair[0].bytes >= pair[1].bytes);
            assert!((pair[1].offset - (pair[0].offset + pair[0].width)).abs() < 1e-12);
        }
    }

    #[test]
    fn out_of_range_requests_are_refused() {
        let m = mac_tree();
        let root = m.tree.root();
        let ask = |depth, min_fraction| {
            view(
                &m.tree,
                &mac(),
                &ProtectedNodes::default(),
                &ViewRequest {
                    focus: root,
                    depth,
                    min_fraction,
                },
            )
        };
        assert_eq!(ask(1, 0.003), Err(ViewError::Depth));
        assert_eq!(ask(9, 0.003), Err(ViewError::Depth));
        assert_eq!(ask(4, 0.001), Err(ViewError::Fraction));
        assert_eq!(ask(4, f64::NAN), Err(ViewError::Fraction));
        assert_eq!(ask(4, 1.5), Err(ViewError::Fraction));
        assert!(ask(2, 0.003).is_ok());
        assert!(ask(5, 1.0).is_ok());
        assert!(ask(8, 0.003).is_ok());
    }

    #[test]
    fn eight_levels_reach_deep_folders() {
        // A chain as deep as `Users › ana › Library › Developer › Xcode › DerivedData › App`.
        let mut b = TreeBuilder::new(Path::new("/"));
        let mut parent = b.root();
        let mut chain = Vec::new();
        for name in [
            "Users",
            "ana",
            "Library",
            "Developer",
            "Xcode",
            "DerivedData",
            "App",
        ] {
            parent = b.add_dir(parent, OsStr::new(name));
            chain.push(parent);
        }
        b.add_loose(parent, 10 * GB, 10);
        let tree = b.finish(true);
        let deep = request(tree.root(), MAX_DEPTH);
        let v = view(&tree, &mac(), &ProtectedNodes::default(), &deep).unwrap();
        assert_eq!(v.nodes.iter().map(|n| n.level).max(), Some(7));
        let app = v.nodes.iter().find(|n| n.id == Some(chain[6])).unwrap();
        assert_eq!(app.level, 7);
        check(&tree, &v, &deep);
    }

    #[test]
    fn a_file_cannot_be_the_focus_and_unknown_nodes_are_refused() {
        let m = mac_tree();
        assert_eq!(
            view(
                &m.tree,
                &mac(),
                &ProtectedNodes::default(),
                &request(m.video, 4)
            ),
            Err(ViewError::NotAFolder)
        );
        let missing = NodeId::from_index(m.tree.len() + 5);
        assert_eq!(
            view(
                &m.tree,
                &mac(),
                &ProtectedNodes::default(),
                &request(missing, 4)
            ),
            Err(ViewError::NoSuchNode)
        );
    }

    #[test]
    fn two_thousand_equal_children_are_all_left_out() {
        let mut b = TreeBuilder::new(Path::new("/Volumes/T7"));
        let root = b.root();
        for i in 0..2_000 {
            let id = b.add_dir(root, OsStr::new(&format!("d{i}")));
            b.add_loose(id, 1_000, 1);
        }
        let tree = b.finish(true);
        let external = Classifier::new(Os::MacOs, Some(&home_for_tests(Os::MacOs)), false);
        let v = view(
            &tree,
            &external,
            &ProtectedNodes::default(),
            &request(root, 5),
        )
        .unwrap();
        assert_eq!(v.nodes.len(), 1);
        assert!(v.nodes[0].has_children);
        assert_eq!(v.nodes[0].kind, Kind::Docs);
    }

    #[test]
    fn loose_files_are_a_block_placed_by_size() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.downloads, 3),
        )
        .unwrap();
        let other: Vec<&ViewNode> = v
            .nodes
            .iter()
            .filter(|n| n.other && n.parent == Some(0))
            .collect();
        assert_eq!(other.len(), 1);
        let other = other[0];
        assert_eq!(other.bytes, 307 * MB);
        assert_eq!((other.id, other.name.as_str()), (None, ""));
        assert_eq!(other.parent, Some(0));
        assert!(!other.has_children && !other.is_file);
        assert_eq!(other.kind, Kind::Docs);
        let installers = find(&v, "instaladores");
        assert!((other.offset - installers.width).abs() < 1e-12);
        // The 307 MB block of the 48.3 GB focus is 0.64 % wide.
        assert!((other.width - 307.0 / 48_300.0).abs() < 1e-9);
    }

    #[test]
    fn loose_files_go_before_smaller_siblings() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let root = b.root();
        b.add_loose(root, 50, 3);
        for (name, bytes) in [("big", 100), ("small", 20)] {
            let id = b.add_dir(root, OsStr::new(name));
            b.add_loose(id, bytes, 1);
        }
        let tree = b.finish(true);
        let v = view(&tree, &mac(), &ProtectedNodes::default(), &request(root, 2)).unwrap();
        let names: Vec<(&str, bool)> = v.nodes[1..]
            .iter()
            .map(|n| (n.name.as_str(), n.other))
            .collect();
        assert_eq!(names, [("big", false), ("", true), ("small", false)]);
        check(&tree, &v, &request(root, 2));
    }

    #[test]
    fn folders_without_loose_files_have_no_loose_block() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.users, 2),
        )
        .unwrap();
        assert!(v.nodes.iter().all(|n| !n.other));
    }

    #[test]
    fn large_files_are_blocks_without_children() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.movies, 2),
        )
        .unwrap();
        let video = find(&v, "entrevista-completa.mov");
        assert_eq!(video.id, Some(m.video));
        assert!(video.is_file && !video.has_children && !video.unreadable);
        assert_eq!(video.kind, Kind::Media);
        assert_eq!(video.bytes, 12_100 * MB);
    }

    #[test]
    fn unreadable_folders_are_flagged_without_children() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.library, 2),
        )
        .unwrap();
        let mail = find(&v, "Mail");
        assert_eq!(mail.id, Some(m.mail));
        assert!(mail.unreadable && !mail.has_children);
        assert_eq!(find(&v, "Developer").kind, Kind::Dev);
    }

    #[test]
    fn ancestors_go_from_the_root_to_the_focus() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.developer, 3),
        )
        .unwrap();
        let names: Vec<&str> = v.ancestors.iter().map(|c| c.name.as_str()).collect();
        assert_eq!(names, ["/", "Users", "ana", "Library", "Developer"]);
        assert_eq!(v.ancestors[0].id, m.tree.root());
        assert_eq!(v.ancestors[4].id, m.developer);
        assert_eq!(v.focus, m.developer);
        assert_eq!(v.nodes[0].kind, Kind::Dev);

        let root = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.tree.root(), 3),
        )
        .unwrap();
        assert_eq!(root.ancestors.len(), 1);
        assert_eq!(root.ancestors[0].id, m.tree.root());
    }

    #[test]
    fn node_kind_applies_the_rules_from_the_root() {
        let m = mac_tree();
        let c = mac();
        assert_eq!(node_kind(&m.tree, &c, m.tree.root()), Some(Kind::Sys));
        assert_eq!(node_kind(&m.tree, &c, m.developer), Some(Kind::Dev));
        assert_eq!(node_kind(&m.tree, &c, m.video), Some(Kind::Media));
        assert_eq!(node_kind(&m.tree, &c, m.downloads), Some(Kind::Docs));
        let missing = NodeId::from_index(m.tree.len());
        assert_eq!(node_kind(&m.tree, &c, missing), None);
    }

    #[test]
    fn the_view_carries_the_tree_generation() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.tree.root(), 3),
        )
        .unwrap();
        assert_eq!(v.generation, m.tree.generation());
    }

    #[test]
    fn an_empty_focus_has_only_itself() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let empty = b.add_dir(b.root(), OsStr::new("vacia"));
        let tree = b.finish(true);
        let v = view(
            &tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(empty, 5),
        )
        .unwrap();
        assert_eq!(v.nodes.len(), 1);
        assert!(!v.nodes[0].has_children);
    }

    #[test]
    fn views_serialize_in_camel_case_with_numbers() {
        let m = mac_tree();
        let v = view(
            &m.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(m.downloads, 2),
        )
        .unwrap();
        let json = serde_json::to_value(&v).unwrap();
        assert_eq!(json["focus"], serde_json::json!(m.downloads.index()));
        let first = &json["nodes"][0];
        for key in [
            "id",
            "parent",
            "level",
            "offset",
            "width",
            "name",
            "bytes",
            "kind",
            "isFile",
            "hasChildren",
            "unreadable",
            "other",
        ] {
            assert!(first.get(key).is_some(), "missing {key}");
        }
        assert_eq!(first["kind"], "docs");
        assert_eq!(json["ancestors"][0]["name"], "/");
    }

    /// The invariants every view keeps (also checked by the property tests).
    #[allow(clippy::cast_precision_loss)]
    fn check(tree: &Tree, v: &View, request: &ViewRequest) {
        const EPS: f64 = 1e-9;
        let nodes = &v.nodes;
        assert!(nodes.len() <= MAX_BLOCKS, "{} blocks", nodes.len());
        let focus = &nodes[0];
        assert_eq!(focus.id, Some(request.focus));
        assert_eq!((focus.level, focus.offset, focus.width), (0, 0.0, 1.0));
        assert_eq!(focus.parent, None);
        let total = tree.total_bytes(request.focus) as f64;
        for (i, node) in nodes.iter().enumerate().skip(1) {
            assert!(node.level < request.depth);
            assert!(node.width >= request.min_fraction, "{node:?}");
            let parent_index = node.parent.expect("only the focus has no parent") as usize;
            assert!(parent_index < i);
            let parent = &nodes[parent_index];
            assert_eq!(node.level, parent.level + 1);
            assert!(node.offset >= parent.offset - EPS);
            assert!(node.offset + node.width <= parent.offset + parent.width + EPS);
            assert!(total > 0.0 && (node.width - node.bytes as f64 / total).abs() < EPS);
            let previous = &nodes[i - 1];
            assert!(
                previous.level < node.level || previous.offset < node.offset + EPS,
                "sorted by level and offset"
            );
            if node.other {
                assert!(node.id.is_none() && node.name.is_empty() && !node.has_children);
                assert_eq!(node.kind, parent.kind);
            }
        }
        for (p, parent) in nodes.iter().enumerate() {
            let children: Vec<&ViewNode> = nodes
                .iter()
                .filter(|n| n.parent == Some(u32::try_from(p).unwrap()))
                .collect();
            let mut offset = parent.offset;
            for pair in children.windows(2) {
                assert!(pair[0].bytes >= pair[1].bytes, "largest first");
            }
            for child in &children {
                assert!((child.offset - offset).abs() < EPS, "contiguous");
                offset += child.width;
            }
            // What is visible plus what was left out is the parent.
            let visible: u64 = children.iter().map(|c| c.bytes).sum();
            let left_out = parent.bytes - visible;
            let widths: f64 = children.iter().map(|c| c.width).sum();
            if total > 0.0 {
                assert!((widths + left_out as f64 / total - parent.width).abs() < 1e-6);
            } else {
                assert_eq!(children.len(), 0);
            }
        }
    }

    mod properties {
        use proptest::prelude::*;

        use super::*;

        #[derive(Debug, Clone)]
        enum Op {
            Dir(usize, u64),
            File(usize, u64),
            Loose(usize, u64),
            Unreadable(usize),
        }

        fn op() -> impl Strategy<Value = Op> {
            prop_oneof![
                4 => (any::<usize>(), 0..1_000_000u64).prop_map(|(p, b)| Op::Dir(p, b)),
                1 => (any::<usize>(), 0..10_000_000u64).prop_map(|(p, b)| Op::File(p, b)),
                2 => (any::<usize>(), 0..1_000_000u64).prop_map(|(p, b)| Op::Loose(p, b)),
                1 => any::<usize>().prop_map(Op::Unreadable),
            ]
        }

        proptest! {
            #[test]
            fn every_view_keeps_the_invariants(
                ops in prop::collection::vec(op(), 0..400),
                focus in any::<usize>(),
                depth in MIN_DEPTH..=MAX_DEPTH,
                min_fraction in MIN_FRACTION..0.2f64,
            ) {
                let mut b = TreeBuilder::new(Path::new("/"));
                let mut dirs = vec![b.root()];
                for op in ops {
                    match op {
                        Op::Dir(p, bytes) => {
                            let id = b.add_dir(dirs[p % dirs.len()], OsStr::new("d"));
                            b.add_loose(id, bytes, 1);
                            dirs.push(id);
                        }
                        Op::File(p, bytes) => {
                            b.add_file(dirs[p % dirs.len()], OsStr::new("f.mov"), bytes);
                        }
                        Op::Loose(p, bytes) => b.add_loose(dirs[p % dirs.len()], bytes, 1),
                        Op::Unreadable(p) => b.mark_unreadable(dirs[p % dirs.len()]),
                    }
                }
                let tree = b.finish(true);
                let request = ViewRequest { focus: dirs[focus % dirs.len()], depth, min_fraction };
                let v = view(&tree, &mac(), &ProtectedNodes::default(), &request).unwrap();
                check(&tree, &v, &request);
            }

            /// add-folder-deletion: after any sequence of removals and grafts, every folder
            /// still adds up, children stay largest first and views keep their invariants.
            #[test]
            fn deletions_keep_the_tree_and_its_views_consistent(
                ops in prop::collection::vec(op(), 0..300),
                changes in prop::collection::vec(
                    (any::<usize>(), any::<bool>(), prop::collection::vec(op(), 0..30)),
                    0..20,
                ),
                depth in MIN_DEPTH..=MAX_DEPTH,
                min_fraction in MIN_FRACTION..0.2f64,
            ) {
                let (mut tree, mut nodes) = build(&ops, Path::new("/"));
                for (pick, graft, fresh_ops) in changes {
                    let alive: Vec<NodeId> = nodes.iter().copied().filter(|&n| tree.contains(n)).collect();
                    let target = alive[pick % alive.len()];
                    let generation = tree.generation();
                    if graft {
                        if tree.flags(target).contains(Flags::FILE) {
                            continue;
                        }
                        let (fresh, _) = build(&fresh_ops, &tree.path(target));
                        let first = tree.len();
                        prop_assert!(tree.replace_contents(target, &fresh));
                        nodes.extend((first..tree.len()).map(NodeId::from_index));
                    } else if target == tree.root() {
                        prop_assert!(tree.remove(target).is_none());
                        continue;
                    } else {
                        prop_assert!(tree.remove(target).is_some());
                        prop_assert!(!tree.contains(target));
                    }
                    prop_assert_eq!(tree.generation(), generation + 1);
                }
                check_tree(&tree, tree.root());
                tree.assert_links(tree.root());
                for &id in &tree.unreadable().to_vec() {
                    prop_assert!(tree.contains(id));
                }
                for &focus in nodes.iter().filter(|&&n| tree.contains(n) && !tree.flags(n).contains(Flags::FILE)).take(10) {
                    let request = ViewRequest { focus, depth, min_fraction };
                    let v = view(&tree, &mac(), &ProtectedNodes::default(), &request).unwrap();
                    prop_assert_eq!(v.generation, tree.generation());
                    check(&tree, &v, &request);
                }
            }
        }

        /// A tree from a list of insertions; also every node created, in order.
        fn build(ops: &[Op], root: &Path) -> (Tree, Vec<NodeId>) {
            let mut b = TreeBuilder::new(root);
            let mut dirs = vec![b.root()];
            let mut all = vec![b.root()];
            for op in ops {
                match *op {
                    Op::Dir(p, bytes) => {
                        let id = b.add_dir(dirs[p % dirs.len()], OsStr::new("d"));
                        b.add_loose(id, bytes, 1);
                        dirs.push(id);
                        all.push(id);
                    }
                    Op::File(p, bytes) => {
                        all.push(b.add_file(dirs[p % dirs.len()], OsStr::new("f.mov"), bytes));
                    }
                    Op::Loose(p, bytes) => b.add_loose(dirs[p % dirs.len()], bytes, 1),
                    Op::Unreadable(p) => b.mark_unreadable(dirs[p % dirs.len()]),
                }
            }
            (b.finish(true), all)
        }

        /// «total = own + Σ children» for bytes, files and folders, children largest first
        /// (ties by name) and `child_count`, below `id`.
        fn check_tree(tree: &Tree, id: NodeId) {
            let info = tree.node(id);
            let children: Vec<NodeId> = tree.children(id).collect();
            assert_eq!(tree.child_count(id) as usize, children.len());
            let bytes: u64 = children.iter().map(|&c| tree.total_bytes(c)).sum();
            assert_eq!(info.total_bytes, info.own_bytes + bytes);
            let dirs: u32 = children
                .iter()
                .map(|&c| tree.node(c).dirs + u32::from(!tree.flags(c).contains(Flags::FILE)))
                .sum();
            assert_eq!(info.dirs, dirs);
            assert!(info.files >= children.iter().map(|&c| tree.node(c).files).sum::<u32>());
            for pair in children.windows(2) {
                let (a, b) = (tree.total_bytes(pair[0]), tree.total_bytes(pair[1]));
                assert!(a > b || (a == b && tree.name(pair[0]) <= tree.name(pair[1])));
            }
            for child in children {
                assert!(tree.contains(child));
                assert_eq!(tree.parent(child), Some(id));
                check_tree(tree, child);
            }
        }
    }
}
