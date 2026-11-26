//! The children of a folder, largest first, for the list of the Explorer's panel (RF-EXP-4,
//! design D2 of `add-folder-panel`). Unlike a view, nothing is left out for being small: the
//! list shows the `limit` largest children and says how many are left and how much they hold.
//!
//! The tree already keeps the children of every folder sorted (largest first, ties by name) and
//! counts them, so the list costs O(limit) however many children the folder has.

use serde::Serialize;

use crate::kind::{Classifier, Kind};
use crate::protected::ProtectedNodes;
use crate::tree::{Flags, NodeId, Tree};
use crate::view::{chain, context};

/// Most children that may be asked for at once.
pub const MAX_LIMIT: u32 = 1_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ChildrenRequest {
    pub node: NodeId,
    /// `1..=MAX_LIMIT`.
    pub limit: u32,
}

/// Why the children cannot be listed. Codes, not texts.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChildrenError {
    Limit,
    NotAFolder,
    NoSuchNode,
}

impl std::fmt::Display for ChildrenError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Limit => "invalid limit",
            Self::NotAFolder => "not a folder",
            Self::NoSuchNode => "no such node",
        })
    }
}

impl std::error::Error for ChildrenError {}

/// The largest children of a folder and what is left out.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct FolderChildren {
    /// Version of the tree the list was computed from.
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub generation: u64,
    pub node: NodeId,
    /// At most `limit`, largest first (ties by name).
    pub items: Vec<ChildEntry>,
    /// Folders and large files directly inside, the ones left out included.
    pub total: u32,
    /// Children left out by the limit: `total - items.len()`.
    pub rest_count: u32,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub rest_bytes: u64,
    /// Size of the loose files of the folder («Otros ficheros»).
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub loose_bytes: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
#[allow(
    clippy::struct_excessive_bools,
    reason = "flat IPC shape the UI reads per row, like a view's block"
)]
pub struct ChildEntry {
    pub id: NodeId,
    pub name: String,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub bytes: u64,
    /// Same kind as the child's block in a view.
    pub kind: Kind,
    pub is_file: bool,
    /// The child has something inside to enter.
    pub has_children: bool,
    pub unreadable: bool,
    /// Barrendero never deletes it (RF-PRT-1).
    pub protected: bool,
}

/// The children of `request.node`, largest first.
///
/// # Errors
///
/// [`ChildrenError::Limit`] for a limit out of `1..=MAX_LIMIT`, [`ChildrenError::NoSuchNode`] if
/// the node is not in the tree and [`ChildrenError::NotAFolder`] if it is a large file.
pub fn children_by_size(
    tree: &Tree,
    classifier: &Classifier,
    protected: &ProtectedNodes,
    request: ChildrenRequest,
) -> Result<FolderChildren, ChildrenError> {
    if !(1..=MAX_LIMIT).contains(&request.limit) {
        return Err(ChildrenError::Limit);
    }
    let node = request.node;
    if !tree.contains(node) {
        return Err(ChildrenError::NoSuchNode);
    }
    if tree.flags(node).contains(Flags::FILE) {
        return Err(ChildrenError::NotAFolder);
    }

    let ctx = context(tree, classifier, &chain(tree, node));
    let inside = protected.inside(tree, node);
    let items: Vec<ChildEntry> = tree
        .children(node)
        .take(request.limit as usize)
        .map(|child| {
            let flags = tree.flags(child);
            let is_file = flags.contains(Flags::FILE);
            let unreadable = flags.contains(Flags::UNREADABLE);
            let name = tree.name(child);
            ChildEntry {
                id: child,
                name: name.to_owned(),
                bytes: tree.total_bytes(child),
                kind: classifier.child(&ctx, name, is_file).kind(),
                is_file,
                has_children: !is_file && !unreadable && tree.children(child).next().is_some(),
                unreadable,
                protected: protected.protected(protected.child_inside(inside, child), child),
            }
        })
        .collect();
    let total = tree.child_count(node);
    let loose_bytes = tree.own_bytes(node);
    let shown: u64 = items.iter().map(|item| item.bytes).sum();
    let rest_count = total - u32::try_from(items.len()).unwrap_or(u32::MAX);
    Ok(FolderChildren {
        generation: tree.generation(),
        node,
        items,
        total,
        rest_count,
        // The folder holds its children and its loose files, nothing else.
        rest_bytes: tree.total_bytes(node) - loose_bytes - shown,
        loose_bytes,
    })
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;
    use std::path::Path;

    use super::*;
    use crate::kind::{Os, home_for_tests};
    use crate::tree::TreeBuilder;
    use crate::view::{MIN_FRACTION, ViewRequest, view};

    const GB: u64 = 1_000_000_000;
    const MB: u64 = 1_000_000;

    fn mac() -> Classifier {
        Classifier::new(Os::MacOs, Some(&home_for_tests(Os::MacOs)), true)
    }

    struct Fixture {
        tree: Tree,
        library: NodeId,
        movies: NodeId,
        video: NodeId,
        many: NodeId,
        empty: NodeId,
        ties: NodeId,
    }

    /// `/Users/ana/Library` as in the spec, plus a folder with 2 000 children, an empty one and
    /// one whose children have the same size.
    fn fixture() -> Fixture {
        let mut b = TreeBuilder::new(Path::new("/"));
        let root = b.root();
        let users = b.add_dir(root, OsStr::new("Users"));
        let ana = b.add_dir(users, OsStr::new("ana"));
        let library = b.add_dir(ana, OsStr::new("Library"));
        b.add_loose(library, 9_300 * MB, 40);
        for (name, bytes) in [
            ("Containers", 38_100 * MB),
            ("Developer", 78_700 * MB),
            ("Caches", 29_400 * MB),
            ("Application Support", 45_000 * MB),
        ] {
            let dir = b.add_dir(library, OsStr::new(name));
            b.add_loose(dir, bytes, 1);
        }
        let movies = b.add_dir(ana, OsStr::new("Movies"));
        let video = b.add_file(movies, OsStr::new("entrevista-completa.mov"), 12_100 * MB);
        let many = b.add_dir(root, OsStr::new("Miles de carpetas"));
        for i in 1..=2_000_u64 {
            let dir = b.add_dir(many, OsStr::new(&format!("carpeta-{i:04}")));
            // Sizes 1..=2000 MB, so the largest are known.
            b.add_loose(dir, i * MB, 1);
        }
        let empty = b.add_dir(root, OsStr::new("Carpeta vacía"));
        let ties = b.add_dir(root, OsStr::new("Empates"));
        for name in ["c", "a", "b"] {
            let dir = b.add_dir(ties, OsStr::new(name));
            b.add_loose(dir, GB, 1);
        }
        Fixture {
            tree: b.finish(true),
            library,
            movies,
            video,
            many,
            empty,
            ties,
        }
    }

    fn list(f: &Fixture, node: NodeId, limit: u32) -> FolderChildren {
        children_by_size(
            &f.tree,
            &mac(),
            &ProtectedNodes::default(),
            ChildrenRequest { node, limit },
        )
        .unwrap()
    }

    fn names(c: &FolderChildren) -> Vec<&str> {
        c.items.iter().map(|item| item.name.as_str()).collect()
    }

    #[test]
    fn library_largest_first_with_its_loose_files() {
        let f = fixture();
        let c = list(&f, f.library, 200);
        assert_eq!(
            names(&c),
            ["Developer", "Application Support", "Containers", "Caches"]
        );
        assert_eq!(c.items[0].bytes, 78_700 * MB);
        assert_eq!((c.total, c.rest_count, c.rest_bytes), (4, 0, 0));
        assert_eq!(c.loose_bytes, 9_300 * MB);
        assert_eq!(c.node, f.library);
        assert_eq!(c.generation, f.tree.generation());
        assert_eq!(c.items[0].kind, Kind::Dev);
        assert_eq!(c.items[3].kind, Kind::Cache);
    }

    #[test]
    fn after_a_deletion_lists_and_views_carry_the_new_tree() {
        let mut f = fixture();
        let caches = f
            .tree
            .children(f.library)
            .find(|&c| f.tree.name(c) == "Caches")
            .unwrap();
        f.tree.remove(caches).unwrap();
        let c = list(&f, f.library, 200);
        assert_eq!(
            names(&c),
            ["Developer", "Application Support", "Containers"]
        );
        assert_eq!(c.generation, 1);
        let ask = |node| {
            children_by_size(
                &f.tree,
                &mac(),
                &ProtectedNodes::default(),
                ChildrenRequest { node, limit: 10 },
            )
        };
        assert_eq!(ask(caches), Err(ChildrenError::NoSuchNode));
        let request = |focus| ViewRequest {
            focus,
            depth: 3,
            min_fraction: MIN_FRACTION,
        };
        let v = view(
            &f.tree,
            &mac(),
            &ProtectedNodes::default(),
            &request(f.library),
        )
        .unwrap();
        assert_eq!(v.generation, 1);
        assert_eq!(v.nodes[0].bytes, (9_300 + 78_700 + 45_000 + 38_100) * MB);
        assert!(v.nodes.iter().all(|n| n.name != "Caches"));
        assert!(
            view(
                &f.tree,
                &mac(),
                &ProtectedNodes::default(),
                &request(caches)
            )
            .is_err()
        );
    }

    #[test]
    fn thousands_of_children_are_cut_at_the_limit() {
        let f = fixture();
        let c = list(&f, f.many, 200);
        assert_eq!(c.items.len(), 200);
        assert_eq!(c.items[0].name, "carpeta-2000");
        assert_eq!(c.items[199].name, "carpeta-1801");
        assert_eq!((c.total, c.rest_count), (2_000, 1_800));
        // The 1 800 smallest: 1 + 2 + … + 1800 MB.
        assert_eq!(c.rest_bytes, 1_800 * 1_801 / 2 * MB);
        assert_eq!(c.loose_bytes, 0);
    }

    #[test]
    fn the_tree_counts_the_children_of_every_node() {
        let f = fixture();
        for index in 0..f.tree.len() {
            let id = NodeId::from_index(index);
            let counted = u32::try_from(f.tree.children(id).count()).unwrap();
            assert_eq!(f.tree.child_count(id), counted, "{}", f.tree.name(id));
        }
    }

    #[test]
    fn same_size_by_name() {
        let f = fixture();
        assert_eq!(names(&list(&f, f.ties, 10)), ["a", "b", "c"]);
    }

    #[test]
    fn a_large_file_is_listed_but_has_no_children() {
        let f = fixture();
        let c = list(&f, f.movies, 10);
        let video = &c.items[0];
        assert_eq!(video.id, f.video);
        assert!(video.is_file && !video.has_children);
        assert_eq!(video.kind, Kind::Media);
        assert_eq!(
            children_by_size(
                &f.tree,
                &mac(),
                &ProtectedNodes::default(),
                ChildrenRequest {
                    node: f.video,
                    limit: 10
                }
            ),
            Err(ChildrenError::NotAFolder)
        );
    }

    #[test]
    fn an_empty_folder() {
        let f = fixture();
        let c = list(&f, f.empty, 10);
        assert_eq!(c.items.len(), 0);
        assert_eq!(
            (c.total, c.rest_count, c.rest_bytes, c.loose_bytes),
            (0, 0, 0, 0)
        );
    }

    #[test]
    fn limits_and_missing_nodes_are_refused() {
        let f = fixture();
        let ask = |node, limit| {
            children_by_size(
                &f.tree,
                &mac(),
                &ProtectedNodes::default(),
                ChildrenRequest { node, limit },
            )
        };
        assert_eq!(ask(f.library, 0), Err(ChildrenError::Limit));
        assert_eq!(ask(f.library, MAX_LIMIT + 1), Err(ChildrenError::Limit));
        assert!(ask(f.library, MAX_LIMIT).is_ok());
        let missing = NodeId::from_index(f.tree.len());
        assert_eq!(ask(missing, 10), Err(ChildrenError::NoSuchNode));
    }

    #[test]
    fn has_children_and_kind_match_the_view() {
        let f = fixture();
        for node in [f.tree.root(), f.library, f.movies] {
            let c = list(&f, node, MAX_LIMIT);
            let v = view(
                &f.tree,
                &mac(),
                &ProtectedNodes::default(),
                &ViewRequest {
                    focus: node,
                    depth: 2,
                    min_fraction: MIN_FRACTION,
                },
            )
            .unwrap();
            for block in v.nodes.iter().filter(|n| n.level == 1 && !n.other) {
                let item = c.items.iter().find(|i| Some(i.id) == block.id).unwrap();
                assert_eq!(
                    (item.kind, item.has_children, item.bytes),
                    (block.kind, block.has_children, block.bytes),
                    "{}",
                    item.name
                );
            }
        }
    }
}
