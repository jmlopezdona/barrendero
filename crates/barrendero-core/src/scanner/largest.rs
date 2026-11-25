//! The largest folders found so far (RF-SCN-3, design D3 of `add-scan-progress`).
//!
//! Only folders in the first [`LIVE_DEPTH`] levels below the scan root are candidates. Among
//! the [`CANDIDATES`] largest, a folder is left out when one of its subfolders is also there,
//! so the list names the folders that hold the space (`~/Library/Developer`) rather than the
//! ones that merely contain them (`~/Library`).

use super::LiveFolder;
use crate::tree::{Flags, NodeId, Tree};

/// Levels below the scan root whose folders are candidates: with `/`, `~/Library/Developer`
/// (`/Users/<user>/Library/Developer`) is level 4; with `C:\`, `C:\Users\<user>\AppData\Local`.
pub const LIVE_DEPTH: usize = 4;

/// How many folders the list shows.
pub const LARGEST_COUNT: usize = 6;

/// How many of the largest candidates are looked at before dropping folders whose
/// subfolders are also there.
pub const CANDIDATES: usize = 24;

/// No parent among the candidates (a level-1 folder).
pub const NO_PARENT: u32 = u32::MAX;

/// Candidate folders, indexed by slot: their size so far and the slot of their parent
/// (`NO_PARENT` for level 1).
#[derive(Debug, Default, Clone)]
pub struct Candidates {
    pub bytes: Vec<u64>,
    pub parent: Vec<u32>,
}

impl Candidates {
    pub fn len(&self) -> usize {
        self.bytes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.bytes.is_empty()
    }

    /// Adds a candidate and returns its slot.
    ///
    /// # Panics
    ///
    /// With more than 4 G candidates, which the `u32` node ids of the tree already rule out.
    pub fn push(&mut self, parent: u32, bytes: u64) -> u32 {
        let slot = u32::try_from(self.bytes.len()).expect("fewer than 4 G candidate folders");
        self.bytes.push(bytes);
        self.parent.push(parent);
        slot
    }

    /// Whether `ancestor` is a parent, grandparent… of `slot`.
    fn is_ancestor(&self, ancestor: u32, slot: u32) -> bool {
        let mut current = self.parent[slot as usize];
        while current != NO_PARENT {
            if current == ancestor {
                return true;
            }
            current = self.parent[current as usize];
        }
        false
    }

    /// The slots of the largest folders, largest first (ties: lower slot first), at most
    /// `count`. Empty folders are never listed.
    pub fn largest(&self, count: usize) -> Vec<u32> {
        let mut slots: Vec<u32> = (0..self.len())
            .filter(|&slot| self.bytes[slot] > 0)
            .map(|slot| u32::try_from(slot).unwrap_or(u32::MAX))
            .collect();
        let order = |a: &u32, b: &u32| {
            self.bytes[*b as usize]
                .cmp(&self.bytes[*a as usize])
                .then(a.cmp(b))
        };
        if slots.len() > CANDIDATES {
            slots.select_nth_unstable_by(CANDIDATES - 1, order);
            slots.truncate(CANDIDATES);
        }
        slots.sort_unstable_by(order);
        let kept: Vec<u32> = slots
            .iter()
            .copied()
            .filter(|&slot| !slots.iter().any(|&other| self.is_ancestor(slot, other)))
            .collect();
        kept.into_iter().take(count).collect()
    }
}

/// The largest folders of a finished (or cancelled) tree, by the same rule as during the scan,
/// with their final totals.
pub fn in_tree(tree: &Tree, count: usize) -> Vec<LiveFolder> {
    let mut candidates = Candidates::default();
    let mut nodes: Vec<NodeId> = Vec::new();
    let mut pending: Vec<(NodeId, usize, u32)> = vec![(tree.root(), 0, NO_PARENT)];
    while let Some((id, level, slot)) = pending.pop() {
        if level == LIVE_DEPTH {
            continue;
        }
        for child in tree.children(id) {
            let info = tree.node(child);
            if info.flags.contains(Flags::FILE) {
                continue;
            }
            let child_slot = candidates.push(slot, info.total_bytes);
            nodes.push(child);
            pending.push((child, level + 1, child_slot));
        }
    }
    candidates
        .largest(count)
        .into_iter()
        .map(|slot| LiveFolder {
            path: tree.path(nodes[slot as usize]),
            bytes: candidates.bytes[slot as usize],
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `~/Library` (200) with `Developer` (78) and `Caches` (29) inside, and `/System` (64)
    /// with `Library` (63) inside.
    fn sample() -> (Candidates, [u32; 5]) {
        let mut c = Candidates::default();
        let library = c.push(NO_PARENT, 200);
        let developer = c.push(library, 78);
        let caches = c.push(library, 29);
        let system = c.push(NO_PARENT, 64);
        let system_library = c.push(system, 63);
        (c, [library, developer, caches, system, system_library])
    }

    #[test]
    fn a_subfolder_replaces_its_folder() {
        let (c, [library, developer, caches, system, system_library]) = sample();
        let largest = c.largest(LARGEST_COUNT);
        assert_eq!(largest, vec![developer, system_library, caches]);
        assert!(!largest.contains(&library));
        assert!(!largest.contains(&system));
    }

    #[test]
    fn largest_first_and_at_most_count() {
        let mut c = Candidates::default();
        for bytes in [5, 50, 20, 40, 10, 30, 60, 1] {
            c.push(NO_PARENT, bytes);
        }
        let largest = c.largest(LARGEST_COUNT);
        let sizes: Vec<u64> = largest.iter().map(|&s| c.bytes[s as usize]).collect();
        assert_eq!(sizes, vec![60, 50, 40, 30, 20, 10]);
    }

    #[test]
    fn fewer_candidates_than_the_count() {
        let mut c = Candidates::default();
        let a = c.push(NO_PARENT, 3);
        let b = c.push(NO_PARENT, 7);
        assert_eq!(c.largest(LARGEST_COUNT), vec![b, a]);
        assert_eq!(
            Candidates::default().largest(LARGEST_COUNT),
            Vec::<u32>::new()
        );
    }

    #[test]
    fn empty_folders_are_not_listed() {
        let mut c = Candidates::default();
        let full = c.push(NO_PARENT, 10);
        c.push(NO_PARENT, 0);
        assert_eq!(c.largest(LARGEST_COUNT), vec![full]);
    }

    #[test]
    fn ties_keep_the_first_found() {
        let mut c = Candidates::default();
        let a = c.push(NO_PARENT, 10);
        let b = c.push(NO_PARENT, 10);
        assert_eq!(c.largest(LARGEST_COUNT), vec![a, b]);
    }

    #[test]
    fn only_the_largest_candidates_are_considered() {
        // A big folder whose only subfolder is far down the ranking is listed as itself.
        let mut c = Candidates::default();
        let big = c.push(NO_PARENT, 1_000);
        c.push(big, 1);
        for bytes in 100..140 {
            c.push(NO_PARENT, bytes);
        }
        assert_eq!(c.largest(LARGEST_COUNT)[0], big);
    }

    #[test]
    fn deep_descendants_also_replace_their_ancestors() {
        let mut c = Candidates::default();
        let l1 = c.push(NO_PARENT, 100);
        let l2 = c.push(l1, 90);
        let l3 = c.push(l2, 80);
        let l4 = c.push(l3, 70);
        assert_eq!(c.largest(LARGEST_COUNT), vec![l4]);
    }
}
