//! The rules on synthetic trees of macOS and Windows, with a fake disk (D3, D4).

use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use super::*;
use crate::kind::home_for_tests;
use crate::protected::{ProtectedInputs, Protector};
use crate::tree::{TreeBuilder, UnreadableReason};

const MB: u64 = 1_000_000;
const GB: u64 = 1_000_000_000;
const DAY: Duration = Duration::from_hours(24);

/// A tree from `(path, bytes)`: every folder of the path is created and the last one gets
/// `bytes` of loose files; a path ending in `!` is a large file instead.
struct Built {
    tree: Tree,
    ids: HashMap<String, NodeId>,
}

fn build(root: &str, entries: &[(&str, u64)]) -> Built {
    let mut b = TreeBuilder::new(Path::new(root));
    let mut ids: HashMap<String, NodeId> = HashMap::new();
    let mut unreadable = Vec::new();
    for &(path, bytes) in entries {
        let (path, file) = match path.strip_suffix('!') {
            Some(p) => (p, true),
            None => (path, false),
        };
        let (path, locked) = match path.strip_suffix('?') {
            Some(p) => (p, true),
            None => (path, false),
        };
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
            if last && !file {
                b.add_loose(parent, bytes, 1);
            }
        }
        if locked {
            unreadable.push(parent);
        }
    }
    for id in unreadable {
        b.mark_unreadable_for(id, UnreadableReason::Denied);
    }
    Built {
        tree: b.finish(true),
        ids,
    }
}

impl Built {
    fn id(&self, path: &str) -> NodeId {
        self.ids[path]
    }
}

fn protector(os: Os) -> Protector {
    Protector::new(
        os,
        &ProtectedInputs {
            home: Some(home_for_tests(os)),
            standard_dirs: Vec::new(),
            system_drive: "C:".to_owned(),
            app_dir: None,
        },
    )
}

fn ctx(os: Os) -> SuggestCtx {
    SuggestCtx {
        os,
        home: Some(home_for_tests(os)),
    }
}

/// A disk where every check passes unless told otherwise.
#[derive(Default)]
struct FakeProbe {
    missing: HashSet<PathBuf>,
    failing: HashSet<PathBuf>,
    recent: HashSet<PathBuf>,
}

impl DiskProbe for FakeProbe {
    fn exists(&self, path: &Path) -> io::Result<bool> {
        if self.failing.contains(path) {
            return Err(io::Error::other("unreadable"));
        }
        Ok(!self.missing.contains(path))
    }

    fn newest_mtime(&self, dir: &Path) -> io::Result<SystemTime> {
        if self.failing.contains(dir) || self.missing.contains(dir) {
            return Err(io::Error::other("unreadable"));
        }
        Ok(if self.recent.contains(dir) {
            SystemTime::now() - 3 * DAY
        } else {
            SystemTime::now() - 400 * DAY
        })
    }
}

fn later() -> Instant {
    Instant::now() + Duration::from_secs(5)
}

fn run(os: Os, built: &Built, rules: &[Rule], probe: &FakeProbe) -> Vec<Suggestion> {
    let protected = ProtectedNodes::resolve(&protector(os), &built.tree);
    suggest(&built.tree, &protected, &ctx(os), rules, probe, later())
}

fn builtin_on(os: Os, built: &Built) -> Vec<Suggestion> {
    run(os, built, builtin().unwrap(), &FakeProbe::default())
}

fn rule<'a>(list: &'a [Suggestion], id: &str) -> Option<&'a Suggestion> {
    list.iter().find(|s| s.rule == id)
}

fn mac_tree() -> Built {
    build(
        "/",
        &[
            ("System/Library", 10 * GB),
            (
                "Users/ana/Library/Developer/Xcode/DerivedData/App-abc",
                30 * GB,
            ),
            (
                "Users/ana/Library/Developer/Xcode/DerivedData/Tool-def",
                11 * GB,
            ),
            ("Users/ana/Library/Caches/com.apple.Safari", 20 * GB),
            ("Users/ana/Library/Caches/Google", 9 * GB),
            ("Users/ana/Library/Caches/Homebrew/downloads", 2 * GB),
            ("Users/ana/Library/Logs/DiagnosticReports", 400 * MB),
            ("Users/ana/.npm/_cacache", 3 * MB),
            ("Users/ana/Development/web/package.json!", 1),
            ("Users/ana/Development/web/node_modules/react", 600 * MB),
            (
                "Users/ana/Development/web/node_modules/pkg/node_modules/dep",
                100 * MB,
            ),
            ("Users/ana/Development/api/node_modules/express", 300 * MB),
            ("Users/ana/Documents/notes", GB),
        ],
    )
}

#[test]
fn a_folder_of_a_concrete_path() {
    let built = mac_tree();
    let list = builtin_on(Os::MacOs, &built);
    let s = rule(&list, "xcode-derived-data").expect("DerivedData is suggested");
    assert_eq!((s.group, s.safety), (Group::Dev, Safety::Safe));
    assert_eq!(s.bytes, 41 * GB);
    // Its contents, not the folder.
    let derived = "Users/ana/Library/Developer/Xcode/DerivedData";
    assert_eq!(
        s.nodes,
        [
            built.id(&format!("{derived}/App-abc")),
            built.id(&format!("{derived}/Tool-def"))
        ]
    );
    assert_eq!(
        s.common_path,
        "/Users/ana/Library/Developer/Xcode/DerivedData"
    );
    assert_eq!(s.folders, 1);
}

#[test]
fn user_caches_are_their_contents_and_homebrew_goes_first() {
    let built = mac_tree();
    let list = builtin_on(Os::MacOs, &built);
    let caches = rule(&list, "user-caches").unwrap();
    let homebrew = rule(&list, "homebrew-cache").unwrap();
    assert!(!caches.nodes.contains(&built.id("Users/ana/Library/Caches")));
    assert!(
        !caches
            .nodes
            .contains(&built.id("Users/ana/Library/Caches/Homebrew"))
    );
    assert_eq!(caches.bytes, 29 * GB);
    assert_eq!(
        homebrew.nodes,
        [built.id("Users/ana/Library/Caches/Homebrew/downloads")]
    );
    // No node is in two suggestions.
    let mut seen = HashSet::new();
    for s in &list {
        for n in &s.nodes {
            assert!(seen.insert(*n), "{n:?} twice");
        }
    }
}

#[test]
fn temporary_files_on_windows_are_their_contents() {
    let built = build(
        r"C:\",
        &[
            ("Windows/SoftwareDistribution/Download/kb1", 7 * GB),
            ("Users/ana/AppData/Local/Temp/setup-1", 6 * GB),
            ("Users/ana/AppData/Local/Temp/chrome", 3 * GB),
            ("Users/ana/.nuget/packages/newtonsoft", 2 * GB),
        ],
    );
    let list = builtin_on(Os::Windows, &built);
    let temp = rule(&list, "user-temp").expect("Temp is suggested");
    assert_eq!(temp.bytes, 9 * GB);
    assert!(
        !temp
            .nodes
            .contains(&built.id("Users/ana/AppData/Local/Temp"))
    );
    assert_eq!(temp.common_path, r"C:\Users\ana\AppData\Local\Temp");
    let nuget = rule(&list, "nuget-cache").unwrap();
    assert_eq!(nuget.nodes, [built.id("Users/ana/.nuget/packages")]);
    // Windows Update is protected: a suggestion without nodes that only says how much it holds.
    let update = rule(&list, "windows-update").expect("Windows Update is told");
    assert_eq!(update.nodes, [] as [NodeId; 0]);
    assert_eq!(
        update.common_path,
        r"C:\Windows\SoftwareDistribution\Download"
    );
    assert_eq!(
        update.excluded,
        Excluded {
            unreadable: 0,
            protected: 1,
            protected_bytes: 7 * GB
        }
    );
    assert_eq!(list.last().unwrap().rule, "windows-update");
    assert_nothing_excluded_in_nodes(Os::Windows, &built, &list);
    // Nothing of macOS on Windows.
    assert!(rule(&list, "user-caches").is_none());
}

#[test]
fn several_node_modules_make_one_suggestion() {
    let built = build(
        "/",
        &[
            ("Users/ana/Development/web/package.json!", 1),
            ("Users/ana/Development/web/node_modules/react", 600 * MB),
            ("Users/ana/Development/api/node_modules/express", 300 * MB),
        ],
    );
    let list = builtin_on(Os::MacOs, &built);
    let s = rule(&list, "node-modules").unwrap();
    assert_eq!(s.folders, 2);
    assert_eq!(s.bytes, 900 * MB);
    assert_eq!(
        s.nodes,
        [
            built.id("Users/ana/Development/web/node_modules"),
            built.id("Users/ana/Development/api/node_modules")
        ]
    );
    assert_eq!(s.common_path, "/Users/ana/Development");
    assert_eq!(s.older_than_days, Some(60));
}

#[test]
fn nested_node_modules_count_once() {
    let built = mac_tree();
    let list = builtin_on(Os::MacOs, &built);
    let s = rule(&list, "node-modules").unwrap();
    // The outer one, with the inner one inside its bytes, and never the inner one again.
    let web = built.id("Users/ana/Development/web/node_modules");
    let inner = built.id("Users/ana/Development/web/node_modules/pkg/node_modules");
    assert!(s.nodes.contains(&web));
    assert!(!s.nodes.contains(&inner));
    assert_eq!(built.tree.total_bytes(web), 700 * MB);
    assert_eq!(s.bytes, 700 * MB + 300 * MB);
}

#[test]
fn a_folder_with_that_name_that_is_not_from_npm() {
    let built = build(
        "/",
        &[
            ("Users/ana/Development/web/node_modules/react", 600 * MB),
            ("Users/ana/Development/web/package.json!", 1),
        ],
    );
    let mut probe = FakeProbe::default();
    probe
        .missing
        .insert(PathBuf::from("/Users/ana/Development/web/package.json"));
    let list = run(Os::MacOs, &built, builtin().unwrap(), &probe);
    assert!(rule(&list, "node-modules").is_none());
}

#[test]
fn a_project_in_use_is_left_out() {
    let built = build(
        "/",
        &[
            ("Users/ana/Development/web/node_modules/react", 600 * MB),
            ("Users/ana/Development/old/node_modules/react", 300 * MB),
        ],
    );
    let mut probe = FakeProbe::default();
    probe
        .recent
        .insert(PathBuf::from("/Users/ana/Development/web/node_modules"));
    let list = run(Os::MacOs, &built, builtin().unwrap(), &probe);
    let s = rule(&list, "node-modules").unwrap();
    assert_eq!(
        s.nodes,
        [built.id("Users/ana/Development/old/node_modules")]
    );
}

#[test]
fn what_cannot_be_checked_is_not_suggested() {
    let built = build(
        "/",
        &[
            ("Users/ana/Development/gone/node_modules/a", 600 * MB),
            ("Users/ana/Development/locked/node_modules/a", 600 * MB),
            ("Users/ana/Development/fine/node_modules/a", 600 * MB),
        ],
    );
    let mut probe = FakeProbe::default();
    probe
        .missing
        .insert(PathBuf::from("/Users/ana/Development/gone/node_modules"));
    probe
        .failing
        .insert(PathBuf::from("/Users/ana/Development/locked/package.json"));
    let list = run(Os::MacOs, &built, builtin().unwrap(), &probe);
    let s = rule(&list, "node-modules").unwrap();
    assert_eq!(
        s.nodes,
        [built.id("Users/ana/Development/fine/node_modules")]
    );
    // The rest of the suggestions are not affected.
    assert_eq!(list.len(), 1);
}

#[test]
fn a_deadline_that_ran_out_drops_only_what_was_pending() {
    let built = mac_tree();
    let protected = ProtectedNodes::resolve(&protector(Os::MacOs), &built.tree);
    let rules = builtin().unwrap();
    let plan = plan(&built.tree, &protected, &ctx(Os::MacOs), rules);
    assert_ne!(plan.checks(), []);
    let passed = run_checks(
        plan.checks(),
        &FakeProbe::default(),
        SystemTime::now(),
        Instant::now(),
    );
    assert!(passed.iter().all(|p| !p));
    let list = finish(&built.tree, rules, &plan, &passed, Os::MacOs);
    assert!(rule(&list, "node-modules").is_none());
    assert!(rule(&list, "xcode-derived-data").is_some());
}

#[test]
fn a_rule_on_a_protected_path_only_says_so() {
    let rules = parse(
        "[[rule]]\nid = \"windows-update\"\nos = \"windows\"\ngroup = \"system\"\n\
         safety = \"safe\"\npath = \"C:/Windows/SoftwareDistribution/Download\"\n\
         [[rule]]\nid = \"windows-update-files\"\nos = \"windows\"\ngroup = \"system\"\n\
         safety = \"safe\"\npath = \"C:/Windows/SoftwareDistribution/Download\"\n\
         target = \"contents\"",
    )
    .unwrap();
    let built = build(
        r"C:\",
        &[("Windows/SoftwareDistribution/Download/kb1", 7 * GB)],
    );
    let list = run(Os::Windows, &built, &rules, &FakeProbe::default());
    assert_nothing_excluded_in_nodes(Os::Windows, &built, &list);
    // A suggestion without nodes for the first rule; the second one finds the same folder, which
    // is not counted twice, so it says nothing.
    assert_eq!(list.len(), 1, "{list:?}");
    let s = &list[0];
    assert_eq!(s.rule, "windows-update");
    assert_eq!(s.nodes, [] as [NodeId; 0]);
    assert_eq!(s.bytes, 0);
    assert_eq!(s.folders, 1);
    assert_eq!(s.common_path, r"C:\Windows\SoftwareDistribution\Download");
    assert_eq!(
        s.excluded,
        Excluded {
            unreadable: 0,
            protected: 1,
            protected_bytes: 7 * GB
        }
    );
}

#[test]
fn contents_leave_out_a_protected_folder() {
    let rules = parse(
        "[[rule]]\nid = \"home\"\nos = \"macos\"\ngroup = \"system\"\nsafety = \"review\"\n\
         path = \"~\"\ntarget = \"contents\"",
    )
    .unwrap();
    let built = mac_tree();
    let list = run(Os::MacOs, &built, &rules, &FakeProbe::default());
    let s = rule(&list, "home").unwrap();
    // `~/Library` and `~/Documents` are protected themselves; the rest may go.
    assert!(!s.nodes.contains(&built.id("Users/ana/Library")));
    assert!(!s.nodes.contains(&built.id("Users/ana/Documents")));
    assert!(s.nodes.contains(&built.id("Users/ana/Development")));
    let development = built.tree.total_bytes(built.id("Users/ana/Development"));
    let npm = built.tree.total_bytes(built.id("Users/ana/.npm"));
    assert_eq!(s.bytes, development + npm);
    // And it says so, with their bytes.
    let library = built.tree.total_bytes(built.id("Users/ana/Library"));
    let documents = built.tree.total_bytes(built.id("Users/ana/Documents"));
    assert_eq!(
        s.excluded,
        Excluded {
            unreadable: 0,
            protected: 2,
            protected_bytes: library + documents
        }
    );
    assert_nothing_excluded_in_nodes(Os::MacOs, &built, &list);
}

#[test]
fn no_unreadable_folder_is_suggested() {
    let built = build(
        "/",
        &[
            ("Users/ana/Library/Caches/open", GB),
            ("Users/ana/Library/Caches/locked?", 0),
        ],
    );
    let list = builtin_on(Os::MacOs, &built);
    let s = rule(&list, "user-caches").unwrap();
    assert_eq!(s.nodes, [built.id("Users/ana/Library/Caches/open")]);
    assert_eq!(s.excluded.unreadable, 1);
}

/// No node of any suggestion is unreadable, protected or inside a protected folder.
fn assert_nothing_excluded_in_nodes(os: Os, built: &Built, list: &[Suggestion]) {
    let protected = ProtectedNodes::resolve(&protector(os), &built.tree);
    for s in list {
        for &n in &s.nodes {
            assert!(
                !built.tree.flags(n).contains(Flags::UNREADABLE)
                    && !protected.is_protected(&built.tree, n),
                "{} holds {}",
                s.rule,
                built.tree.path(n).display()
            );
        }
        if s.nodes.is_empty() {
            assert_eq!(s.bytes, 0);
            assert!(!s.excluded.is_empty(), "{} says nothing", s.rule);
        }
    }
}

#[test]
fn user_caches_without_full_disk_access() {
    let mut entries = vec![
        ("Users/ana/Library/Caches/com.apple.Safari", 20 * GB),
        ("Users/ana/Library/Caches/Google", 9 * GB),
    ];
    let locked: Vec<String> = (0..12)
        .map(|i| format!("Users/ana/Library/Caches/com.apple.locked{i}?"))
        .collect();
    entries.extend(locked.iter().map(|p| (p.as_str(), 0)));
    let built = build("/", &entries);
    let list = builtin_on(Os::MacOs, &built);
    assert_nothing_excluded_in_nodes(Os::MacOs, &built, &list);
    let s = rule(&list, "user-caches").unwrap();
    assert_eq!(s.bytes, 29 * GB);
    assert_eq!(s.nodes.len(), 2);
    assert_eq!(
        s.excluded,
        Excluded {
            unreadable: 12,
            protected: 0,
            protected_bytes: 0
        }
    );
}

#[test]
fn user_caches_all_unreadable() {
    let built = build(
        "/",
        &[
            ("Users/ana/Library/Caches?", 0),
            ("Users/ana/Library/Developer/Xcode/DerivedData/App", 5 * GB),
        ],
    );
    let list = builtin_on(Os::MacOs, &built);
    assert_nothing_excluded_in_nodes(Os::MacOs, &built, &list);
    let s = rule(&list, "user-caches").expect("it says why");
    assert_eq!(s.nodes, [] as [NodeId; 0]);
    assert_eq!((s.bytes, s.folders), (0, 1));
    assert_eq!(s.common_path, "/Users/ana/Library/Caches");
    assert_eq!(s.excluded.unreadable, 1);
    // After those with something to delete.
    assert_eq!(list.last().unwrap().rule, "user-caches");
    assert_eq!(list[0].rule, "xcode-derived-data");
}

#[test]
fn temporary_files_on_windows_not_elevated() {
    let built = build(
        r"C:\",
        &[
            ("Users/ana/AppData/Local/Temp/setup-1", 6 * GB),
            ("Users/ana/AppData/Local/Temp/svc-a?", 0),
            ("Users/ana/AppData/Local/Temp/svc-b?", 0),
            ("Users/ana/AppData/Local/Temp/svc-c?", 0),
        ],
    );
    let list = builtin_on(Os::Windows, &built);
    assert_nothing_excluded_in_nodes(Os::Windows, &built, &list);
    let s = rule(&list, "user-temp").unwrap();
    assert_eq!(s.nodes, [built.id("Users/ana/AppData/Local/Temp/setup-1")]);
    assert_eq!(s.excluded.unreadable, 3);
}

#[test]
fn the_same_unreadable_folder_counts_once() {
    let built = build(
        "/",
        &[
            ("Users/ana/Library/Caches/Google", 9 * GB),
            ("Users/ana/Library/Caches/Homebrew?", 0),
        ],
    );
    let list = builtin_on(Os::MacOs, &built);
    assert_nothing_excluded_in_nodes(Os::MacOs, &built, &list);
    let homebrew = rule(&list, "homebrew-cache").expect("it says why");
    assert_eq!(homebrew.nodes, [] as [NodeId; 0]);
    assert_eq!(homebrew.excluded.unreadable, 1);
    assert_eq!(homebrew.common_path, "/Users/ana/Library/Caches/Homebrew");
    let caches = rule(&list, "user-caches").unwrap();
    assert_eq!(caches.excluded, Excluded::default());
}

#[test]
fn rules_with_conditions_count_nothing() {
    let built = build(
        "/",
        &[
            ("Users/ana/Development/web/package.json!", 1),
            ("Users/ana/Development/web/node_modules?", 0),
            ("Users/ana/Development/api/package.json!", 1),
            ("Users/ana/Development/api/node_modules/express", 300 * MB),
        ],
    );
    // A project in use is not an exclusion either.
    let probe = FakeProbe {
        recent: [PathBuf::from("/Users/ana/Development/api/node_modules")].into(),
        ..FakeProbe::default()
    };
    let list = run(Os::MacOs, &built, builtin().unwrap(), &probe);
    assert!(rule(&list, "node-modules").is_none(), "{list:?}");
}

#[test]
fn a_small_protected_folder_says_nothing() {
    let rules = parse(
        "[[rule]]\nid = \"windows-update\"\nos = \"windows\"\ngroup = \"system\"\n\
         safety = \"safe\"\npath = \"C:/Windows/SoftwareDistribution/Download\"\n\
         min_bytes = 50000000",
    )
    .unwrap();
    let built = build(
        r"C:\",
        &[("Windows/SoftwareDistribution/Download/kb1", 3 * MB)],
    );
    assert_eq!(run(Os::Windows, &built, &rules, &FakeProbe::default()), []);
}

#[test]
fn an_external_disk_without_the_home_folder() {
    let built = build(
        "/Volumes/T7",
        &[("Library/Caches/x", 5 * GB), ("Fotos/2024", 100 * GB)],
    );
    assert_eq!(builtin_on(Os::MacOs, &built), []);
}

#[test]
fn a_cache_under_its_minimum() {
    let built = mac_tree();
    let list = builtin_on(Os::MacOs, &built);
    assert!(rule(&list, "npm-cache").is_none());
}

#[test]
fn largest_first() {
    let built = mac_tree();
    let list = builtin_on(Os::MacOs, &built);
    let bytes: Vec<u64> = list.iter().map(|s| s.bytes).collect();
    let mut sorted = bytes.clone();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    assert_eq!(bytes, sorted);
    assert_eq!(list[0].rule, "xcode-derived-data");
}

#[test]
fn at_most_max_nodes_the_largest() {
    let names: Vec<String> = (0..MAX_NODES + 5)
        .map(|i| format!("Users/ana/Library/Logs/log{i}"))
        .collect();
    let entries: Vec<(&str, u64)> = names
        .iter()
        .enumerate()
        .map(|(i, n)| (n.as_str(), 10 * MB + i as u64))
        .collect();
    let built = build("/", &entries);
    let list = builtin_on(Os::MacOs, &built);
    let s = rule(&list, "user-logs").unwrap();
    assert_eq!(s.nodes.len(), MAX_NODES);
    assert!(!s.nodes.contains(&built.id("Users/ana/Library/Logs/log0")));
    let sum: u64 = s.nodes.iter().map(|&n| built.tree.total_bytes(n)).sum();
    assert_eq!(s.bytes, sum);
}

#[test]
fn suggesting_changes_nothing_and_finish_skips_what_is_gone() {
    let mut built = mac_tree();
    let protected = ProtectedNodes::resolve(&protector(Os::MacOs), &built.tree);
    let rules = builtin().unwrap();
    let before = built.tree.generation();
    let first = suggest(
        &built.tree,
        &protected,
        &ctx(Os::MacOs),
        rules,
        &FakeProbe::default(),
        later(),
    );
    let second = suggest(
        &built.tree,
        &protected,
        &ctx(Os::MacOs),
        rules,
        &FakeProbe::default(),
        later(),
    );
    assert_eq!(first, second);
    assert_eq!(built.tree.generation(), before);

    // A suggested folder deleted between the plan and the finish.
    let plan = plan(&built.tree, &protected, &ctx(Os::MacOs), rules);
    let passed = vec![true; plan.checks().len()];
    built
        .tree
        .remove(built.id("Users/ana/Library/Developer/Xcode/DerivedData/App-abc"));
    let list = finish(&built.tree, rules, &plan, &passed, Os::MacOs);
    assert_eq!(rule(&list, "xcode-derived-data").unwrap().bytes, 11 * GB);
}

#[test]
fn names_and_paths_ignore_case_on_windows() {
    let built = build(
        r"C:\",
        &[
            ("users/ANA/appdata/local/TEMP/x", 2 * GB),
            ("users/ANA/Projects/app/Node_Modules/a", 2 * GB),
        ],
    );
    let list = builtin_on(Os::Windows, &built);
    assert!(rule(&list, "user-temp").is_some());
    assert!(rule(&list, "node-modules").is_some());
}

#[test]
fn protected_and_unreadable_counts_as_protected() {
    let built = build(r"C:\", &[("Windows/SoftwareDistribution/Download?", 0)]);
    let protected = ProtectedNodes::resolve(&protector(Os::Windows), &built.tree);
    assert!(protected.is_protected(
        &built.tree,
        built.id("Windows/SoftwareDistribution/Download")
    ));
    // Its size is unknown, so under the minimum: no permission would let it be deleted anyway.
    let list = builtin_on(Os::Windows, &built);
    assert!(rule(&list, "windows-update").is_none(), "{list:?}");
}
