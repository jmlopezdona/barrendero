//! The unreadable folders of a scanned tree, for the Explorer's notices (RF-SCN-7, design D1 of
//! `add-explorer-scan-notices`): the same answer for a fresh scan and for one opened again from
//! its saved copy, since the tree keeps the list and the reason of each folder, and without the
//! folders deleted since (the tree drops them from its list after every change).

use std::path::PathBuf;

use crate::tree::{Tree, UnreadableReason};

/// Most folders that may be asked for at once.
pub const MAX_LIMIT: u32 = 1_000;

/// The limit is not `1..=MAX_LIMIT`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct InvalidLimit;

impl std::fmt::Display for InvalidLimit {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("invalid limit")
    }
}

impl std::error::Error for InvalidLimit {}

/// An unreadable folder of the tree and why.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnreadableEntry {
    pub path: PathBuf,
    pub reason: UnreadableReason,
}

/// Up to `limit` unreadable folders and how many there are in all.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnreadablePage {
    /// Sorted by path, so that the list is the same every time it is opened.
    pub folders: Vec<UnreadableEntry>,
    pub total: u32,
}

/// The first `limit` unreadable folders of `tree` by path, and the total.
///
/// O(n) paths plus O(limit · log limit) to sort the ones returned.
///
/// # Errors
///
/// [`InvalidLimit`] if `limit` is not `1..=MAX_LIMIT`.
pub fn unreadable_folders(tree: &Tree, limit: u32) -> Result<UnreadablePage, InvalidLimit> {
    if !(1..=MAX_LIMIT).contains(&limit) {
        return Err(InvalidLimit);
    }
    let mut folders: Vec<UnreadableEntry> = tree
        .unreadable()
        .iter()
        .map(|&id| UnreadableEntry {
            path: tree.path(id),
            reason: tree
                .unreadable_reason(id)
                .unwrap_or(UnreadableReason::Other),
        })
        .collect();
    let total = u32::try_from(folders.len()).unwrap_or(u32::MAX);
    let keep = (limit as usize).min(folders.len());
    if keep < folders.len() {
        folders.select_nth_unstable_by(keep, |a, b| a.path.cmp(&b.path));
        folders.truncate(keep);
    }
    folders.sort_unstable_by(|a, b| a.path.cmp(&b.path));
    Ok(UnreadablePage { folders, total })
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;
    use std::path::Path;

    use super::*;
    use crate::cache;
    use crate::tree::{NodeId, TreeBuilder};

    fn os(name: &str) -> &OsStr {
        OsStr::new(name)
    }

    /// `rel` (with `/`) below `root`, joined name by name like `Tree::path`: with backslashes on
    /// Windows, where these macOS trees are also tested.
    fn native(root: &str, rel: &str) -> String {
        let mut path = std::path::PathBuf::from(root);
        path.extend(rel.split('/'));
        path.to_string_lossy().into_owned()
    }

    /// /Users/ana/{Library/{Mail (restricted), Messages (restricted), Safari/Data (denied)},
    /// zeta (other), Docs (readable)}, in this order of discovery.
    fn sample() -> (Tree, NodeId) {
        let mut b = TreeBuilder::new(Path::new("/Users/ana"));
        let root = b.root();
        let zeta = b.add_dir(root, os("zeta"));
        b.mark_unreadable(zeta);
        let library = b.add_dir(root, os("Library"));
        b.add_loose(library, 4096, 1);
        let mail = b.add_dir(library, os("Mail"));
        b.mark_unreadable_for(mail, UnreadableReason::Restricted);
        let messages = b.add_dir(library, os("Messages"));
        b.mark_unreadable_for(messages, UnreadableReason::Restricted);
        let safari = b.add_dir(library, os("Safari"));
        let data = b.add_dir(safari, os("Data"));
        b.mark_unreadable_for(data, UnreadableReason::Denied);
        let docs = b.add_dir(root, os("Docs"));
        b.add_loose(docs, 8192, 2);
        (b.finish(true), library)
    }

    fn listed(page: &UnreadablePage) -> Vec<(String, UnreadableReason)> {
        page.folders
            .iter()
            .map(|f| (f.path.to_string_lossy().into_owned(), f.reason))
            .collect()
    }

    #[test]
    fn lists_every_reason_sorted_by_path() {
        let (tree, _) = sample();
        let page = unreadable_folders(&tree, 200).unwrap();
        assert_eq!(page.total, 4);
        assert_eq!(
            listed(&page),
            [
                (
                    native("/Users/ana", "Library/Mail"),
                    UnreadableReason::Restricted
                ),
                (
                    native("/Users/ana", "Library/Messages"),
                    UnreadableReason::Restricted
                ),
                (
                    native("/Users/ana", "Library/Safari/Data"),
                    UnreadableReason::Denied
                ),
                (native("/Users/ana", "zeta"), UnreadableReason::Other),
            ]
        );
    }

    #[test]
    fn the_limit_keeps_the_first_by_path_and_the_total_counts_them_all() {
        let (tree, _) = sample();
        let page = unreadable_folders(&tree, 2).unwrap();
        assert_eq!(page.total, 4);
        assert_eq!(
            listed(&page),
            [
                (
                    native("/Users/ana", "Library/Mail"),
                    UnreadableReason::Restricted
                ),
                (
                    native("/Users/ana", "Library/Messages"),
                    UnreadableReason::Restricted
                ),
            ]
        );
        // The same answer every time.
        assert_eq!(unreadable_folders(&tree, 2).unwrap(), page);
    }

    #[test]
    fn a_limit_out_of_range_is_refused() {
        let (tree, _) = sample();
        assert_eq!(unreadable_folders(&tree, 0), Err(InvalidLimit));
        assert_eq!(unreadable_folders(&tree, MAX_LIMIT + 1), Err(InvalidLimit));
        assert!(unreadable_folders(&tree, MAX_LIMIT).is_ok());
    }

    #[test]
    fn a_tree_without_unreadable_folders_lists_none() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let root = b.root();
        b.add_loose(root, 4096, 1);
        let page = unreadable_folders(&b.finish(true), 10).unwrap();
        assert_eq!(page.total, 0);
        assert_eq!(page.folders, []);
    }

    #[test]
    fn deleted_folders_leave_the_list_and_the_counts() {
        let (mut tree, library) = sample();
        assert!(tree.remove(library).is_some());
        let page = unreadable_folders(&tree, 200).unwrap();
        assert_eq!(page.total, 1);
        assert_eq!(
            listed(&page),
            [(native("/Users/ana", "zeta"), UnreadableReason::Other)]
        );
        let counts = tree.unreadable_counts();
        assert_eq!((counts.restricted, counts.denied, counts.other), (0, 0, 1));
    }

    #[test]
    fn a_saved_scan_lists_the_same_folders() {
        let (tree, _) = sample();
        let file = cache::encode(&tree, "uuid:X", 1, None)
            .to_file_bytes()
            .unwrap();
        let (_, back) = cache::decode(&file, tree.root_path()).unwrap();
        assert_eq!(
            unreadable_folders(&back, 200).unwrap(),
            unreadable_folders(&tree, 200).unwrap()
        );
        assert_eq!(back.unreadable_counts(), tree.unreadable_counts());
    }

    /// 50 000 unreadable folders, 10 levels deep: well under a frame of the dialog opening.
    #[test]
    fn many_unreadable_folders_answer_quickly() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let mut parent = b.root();
        for level in 0..10 {
            parent = b.add_dir(parent, os(&format!("level{level}")));
        }
        for i in 0..50_000 {
            let dir = b.add_dir(parent, os(&format!("locked{i:05}")));
            b.mark_unreadable_for(
                dir,
                if i % 2 == 0 {
                    UnreadableReason::Restricted
                } else {
                    UnreadableReason::Denied
                },
            );
        }
        let tree = b.finish(true);
        let start = std::time::Instant::now();
        let page = unreadable_folders(&tree, 200).unwrap();
        let took = start.elapsed();
        assert_eq!(page.total, 50_000);
        assert_eq!(page.folders.len(), 200);
        assert!(page.folders[0].path.ends_with("locked00000"));
        // Debug builds are several times slower; the 50 ms target is for --release.
        let budget = if cfg!(debug_assertions) { 1_000 } else { 50 };
        assert!(took.as_millis() < budget, "took {took:?}");
    }
}
