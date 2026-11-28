//! Checking Claude's answer against the tree before showing it (design D6, RF-AI-3): a path that
//! is not in the scan, or not under the folder asked about, is dropped; a protected folder never
//! comes out as «delete»; the size is the tree's, not the model's.

use std::path::Path;

use serde::{Deserialize, Serialize};

use super::paths::display_path;
use super::report::{Action, RawRecommendation, Safety};
use crate::kind::Os;
use crate::protected::ProtectedNodes;
use crate::tree::{NodeId, Tree};

/// A recommendation checked against the tree, as the UI shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "camelCase")]
pub struct Recommendation {
    pub node: NodeId,
    /// The path with `~` and the separator of the system.
    pub path: String,
    #[cfg_attr(feature = "specta", specta(type = specta_typescript::Number))]
    pub bytes: u64,
    pub action: Action,
    pub safety: Safety,
    pub reason: String,
    pub protected: bool,
}

/// The recommendations kept and how many were dropped.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Reconciled {
    pub recommendations: Vec<Recommendation>,
    /// Paths not in the scan, outside the folder asked about, or repeated.
    pub dropped: u32,
}

/// What [`reconcile`] needs to read the tree.
#[derive(Debug, Clone, Copy)]
pub struct TreeContext<'a> {
    pub tree: &'a Tree,
    pub protected: &'a ProtectedNodes,
    pub os: Os,
    pub home: Option<&'a Path>,
}

/// The recommendations of `raw` that are folders or large files under `focus` (or `focus`
/// itself), in the order Claude gave them.
pub fn reconcile(ctx: &TreeContext<'_>, focus: NodeId, raw: &[RawRecommendation]) -> Reconciled {
    let mut out = Reconciled::default();
    if !ctx.tree.contains(focus) {
        out.dropped = u32::try_from(raw.len()).unwrap_or(u32::MAX);
        return out;
    }
    let focus_path = display_path(ctx.tree, ctx.os, ctx.home, focus);
    for rec in raw {
        let node = resolve(ctx, focus, &focus_path, &rec.path)
            .filter(|&id| !out.recommendations.iter().any(|r| r.node == id));
        let Some(node) = node else {
            out.dropped += 1;
            continue;
        };
        let protected = ctx.protected.is_protected(ctx.tree, node);
        let (action, safety) = if protected {
            // Barrendero never deletes a protected path (RF-PRT-1): at most, «review».
            let action = if rec.action.deletes() {
                Action::Review
            } else {
                rec.action
            };
            (action, Safety::Review)
        } else {
            (rec.action, rec.safety)
        };
        out.recommendations.push(Recommendation {
            node,
            path: display_path(ctx.tree, ctx.os, ctx.home, node),
            bytes: ctx.tree.total_bytes(node),
            action,
            safety,
            reason: rec.reason.trim().to_owned(),
            protected,
        });
    }
    out
}

/// The node at `path` (as Claude wrote it) under `focus`, whose path is `focus_path`.
fn resolve(ctx: &TreeContext<'_>, focus: NodeId, focus_path: &str, path: &str) -> Option<NodeId> {
    let is_sep = |c: char| c == '/' || (ctx.os == Os::Windows && c == '\\');
    let canon = |p: &str| -> String {
        // One separator between names, none at the end: «~/Library//Caches/» = «~/Library/Caches».
        let names: Vec<&str> = p.split(is_sep).filter(|n| !n.is_empty()).collect();
        let lead = if p.starts_with(is_sep) { "/" } else { "" };
        format!("{lead}{}", names.join("/"))
    };
    let (path, focus_path) = (canon(path.trim()), canon(focus_path));
    let rest = if path == focus_path {
        ""
    } else if focus_path == "/" {
        path.strip_prefix('/')?
    } else {
        path.strip_prefix(&focus_path)?.strip_prefix('/')?
    };
    let tree = ctx.tree;
    let mut id = focus;
    for name in rest.split('/').filter(|n| !n.is_empty()) {
        id = tree
            .children(id)
            .find(|&c| tree.name(c) == name)
            .or_else(|| {
                (ctx.os == Os::Windows)
                    .then(|| {
                        tree.children(id)
                            .find(|&c| tree.name(c).eq_ignore_ascii_case(name))
                    })
                    .flatten()
            })?;
    }
    Some(id)
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::ffi::OsStr;
    use std::path::PathBuf;

    use super::*;
    use crate::kind::home_for_tests;
    use crate::protected::{ProtectedInputs, Protector};
    use crate::tree::TreeBuilder;

    const GB: u64 = 1_000_000_000;

    struct Fixture {
        tree: Tree,
        ids: HashMap<String, NodeId>,
        protected: ProtectedNodes,
        os: Os,
        home: PathBuf,
    }

    fn fixture(os: Os, root: &str, folders: &[(&str, u64)]) -> Fixture {
        let mut b = TreeBuilder::new(Path::new(root));
        let mut ids = HashMap::new();
        for &(path, bytes) in folders {
            let mut parent = b.root();
            let mut so_far = String::new();
            for name in path.split('/') {
                if !so_far.is_empty() {
                    so_far.push('/');
                }
                so_far.push_str(name);
                parent = *ids
                    .entry(so_far.clone())
                    .or_insert_with(|| b.add_dir(parent, OsStr::new(name)));
            }
            if bytes > 0 {
                b.add_loose(parent, bytes, 1);
            }
        }
        let tree = b.finish(true);
        let home = home_for_tests(os);
        let protector = Protector::new(
            os,
            &ProtectedInputs {
                home: Some(home.clone()),
                standard_dirs: vec![home.join("Downloads")],
                system_drive: "C:".to_owned(),
                app_dir: None,
            },
        );
        let protected = ProtectedNodes::resolve(&protector, &tree);
        Fixture {
            tree,
            ids,
            protected,
            os,
            home,
        }
    }

    fn mac() -> Fixture {
        fixture(
            Os::MacOs,
            "/",
            &[
                ("Users/ana/Library/Developer/Xcode/DerivedData", 41 * GB),
                ("Users/ana/Library/Caches", 29 * GB),
                ("Users/ana/Downloads/Instaladores", 20 * GB),
                ("Users/ana/Movies", 70 * GB),
                ("Users/luis/Library", GB),
            ],
        )
    }

    fn raw(path: &str, action: Action, safety: Safety) -> RawRecommendation {
        RawRecommendation {
            path: path.to_owned(),
            action,
            safety,
            reason: " Porque sí. ".to_owned(),
            estimated_bytes: 999 * GB,
        }
    }

    fn run(f: &Fixture, focus: &str, recs: &[RawRecommendation]) -> Reconciled {
        let ctx = TreeContext {
            tree: &f.tree,
            protected: &f.protected,
            os: f.os,
            home: Some(&f.home),
        };
        reconcile(&ctx, f.ids[focus], recs)
    }

    #[test]
    fn a_path_of_the_scan_is_kept_with_the_size_of_the_tree() {
        let f = mac();
        let out = run(
            &f,
            "Users/ana",
            &[raw(
                "~/Library/Developer/Xcode/DerivedData",
                Action::DeleteContents,
                Safety::Safe,
            )],
        );
        assert_eq!(out.dropped, 0);
        let rec = &out.recommendations[0];
        assert_eq!(
            rec.node,
            f.ids["Users/ana/Library/Developer/Xcode/DerivedData"]
        );
        assert_eq!(rec.path, "~/Library/Developer/Xcode/DerivedData");
        assert_eq!(rec.bytes, 41 * GB);
        assert_eq!(
            (rec.action, rec.safety),
            (Action::DeleteContents, Safety::Safe)
        );
        assert_eq!(rec.reason, "Porque sí.");
        assert!(!rec.protected);
    }

    #[test]
    fn invented_paths_and_paths_outside_the_focus_are_dropped() {
        let f = mac();
        let out = run(
            &f,
            "Users/ana/Library",
            &[
                raw("~/Library/Caches/NoExiste", Action::Delete, Safety::Safe),
                raw("~/Movies", Action::Delete, Safety::Safe),
                raw("/Users/luis/Library", Action::Delete, Safety::Safe),
                raw("~/Library/Cach", Action::Delete, Safety::Safe),
                raw("~/Library/Caches", Action::DeleteContents, Safety::Safe),
            ],
        );
        assert_eq!(out.dropped, 4);
        assert_eq!(out.recommendations.len(), 1);
        assert_eq!(out.recommendations[0].path, "~/Library/Caches");
    }

    /// RF-PRT-1: a protected folder never comes out as «delete», whatever Claude says.
    #[test]
    fn a_protected_folder_is_never_recommended_for_deletion() {
        let f = mac();
        for action in [Action::Delete, Action::DeleteContents] {
            let out = run(&f, "Users/ana", &[raw("~/Downloads", action, Safety::Safe)]);
            let rec = &out.recommendations[0];
            assert!(rec.protected);
            assert_eq!(rec.action, Action::Review);
            assert_eq!(rec.safety, Safety::Review);
        }
        // Without deleting, the action stays, but never «safe».
        let out = run(
            &f,
            "Users/ana",
            &[raw("~/Downloads", Action::Move, Safety::Safe)],
        );
        assert_eq!(out.recommendations[0].action, Action::Move);
        assert_eq!(out.recommendations[0].safety, Safety::Review);
        // The home folder itself is protected too.
        let out = run(&f, "Users/ana", &[raw("~", Action::Delete, Safety::Safe)]);
        assert_eq!(out.recommendations[0].action, Action::Review);
    }

    #[test]
    fn the_focus_itself_and_loose_spelling_are_accepted() {
        let f = mac();
        let out = run(
            &f,
            "Users/ana/Library/Caches",
            &[
                raw("~/Library/Caches", Action::DeleteContents, Safety::Safe),
                raw("~/Library//Developer/", Action::Keep, Safety::Review),
            ],
        );
        assert_eq!(out.recommendations.len(), 1);
        assert_eq!(out.dropped, 1);
        let out = run(
            &f,
            "Users/ana/Library",
            &[raw("~/Library//Developer/", Action::Keep, Safety::Review)],
        );
        assert_eq!(out.recommendations[0].path, "~/Library/Developer");
    }

    #[test]
    fn a_repeated_path_counts_once() {
        let f = mac();
        let rec = raw("~/Library/Caches", Action::DeleteContents, Safety::Safe);
        let out = run(&f, "Users/ana", &[rec.clone(), rec]);
        assert_eq!(out.recommendations.len(), 1);
        assert_eq!(out.dropped, 1);
    }

    #[test]
    fn paths_without_tilde_and_from_the_root() {
        let f = mac();
        let out = run(
            &f,
            "Users/ana",
            &[raw(
                "/Users/ana/Library/Caches",
                Action::Keep,
                Safety::Review,
            )],
        );
        // The scan shows the home folder as `~`: the absolute spelling is not the digest's.
        assert_eq!(out.dropped, 1);
        let out = run(
            &f,
            "Users",
            &[raw("/Users/luis/Library", Action::Keep, Safety::Review)],
        );
        assert_eq!(out.recommendations[0].path, "/Users/luis/Library");
    }

    #[test]
    fn windows_paths_with_either_separator_and_any_case() {
        let f = fixture(
            Os::Windows,
            r"C:\",
            &[
                ("Users/ana/AppData/Local/Temp", 9 * GB),
                ("Users/ana/AppData/Local/Docker", 18 * GB),
            ],
        );
        let out = run(
            &f,
            "Users/ana/AppData/Local",
            &[
                raw(
                    r"~\AppData\Local\Temp",
                    Action::DeleteContents,
                    Safety::Safe,
                ),
                raw("~/AppData/Local/docker", Action::Review, Safety::Review),
            ],
        );
        assert_eq!(out.dropped, 0);
        assert_eq!(out.recommendations[0].path, r"~\AppData\Local\Temp");
        assert_eq!(out.recommendations[1].path, r"~\AppData\Local\Docker");
        assert_eq!(out.recommendations[1].bytes, 18 * GB);
    }

    #[test]
    fn on_macos_the_case_must_match() {
        let f = mac();
        let out = run(
            &f,
            "Users/ana/Library",
            &[raw("~/Library/caches", Action::Delete, Safety::Safe)],
        );
        assert_eq!(out.dropped, 1);
    }
}
