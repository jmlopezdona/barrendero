//! `barrendero-cli bench`: measures the scan (RNF-1), the memory of the tree (RNF-3) and the
//! time to compute a view and the list of the panel (RNF-2).
//!
//! `bench scan` is the only code of the CLI that writes to disk, and only inside the temporary
//! folder it creates (removed at the end).

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

use barrendero_core::children::{ChildrenRequest, children_by_size};
use barrendero_core::kind::{Classifier, Os};
use barrendero_core::protected::{ProtectedInputs, ProtectedNodes, Protector};
use barrendero_core::scanner::{self, NoProgress, ScanOptions};
use barrendero_core::tree::{NodeId, Tree, TreeBuilder};
use barrendero_core::view::{self, MAX_BLOCKS, MIN_FRACTION, ViewRequest};
use clap::Subcommand;
use rayon::prelude::*;

#[derive(Debug, Subcommand)]
pub enum Bench {
    /// Create a synthetic tree of small files in a temporary folder, scan it three times and
    /// print the median (RNF-1: 1 M files in less than 30 s). The folder is removed at the end.
    Scan {
        #[arg(long, default_value_t = 1_000_000)]
        files: usize,
    },
    /// Build a tree of N nodes in memory and print the memory it takes (RNF-3: less than
    /// 600 MB with 5 M nodes).
    Tree {
        #[arg(long, default_value_t = 5_000_000)]
        nodes: usize,
    },
    /// Build the tree of `bench tree` plus one folder with `big` children and print the median
    /// of 50 views of 5 levels at the root, at mid depth and on that folder (RNF-2: less than
    /// 16 ms each), and of 50 lists of its 200 largest children (less than 100 ms each).
    View {
        #[arg(long, default_value_t = 5_000_000)]
        nodes: usize,
        #[arg(long, default_value_t = 1_000_000)]
        big: usize,
    },
    /// Build the tree of `bench tree`, save it as the app does (encode, compress, write in a
    /// temporary folder removed at the end) and open it again; print the times and the size of
    /// the file (add-scan-cache: encoding < 1 s and opening < 3 s with 5 M nodes).
    Cache {
        #[arg(long, default_value_t = 5_000_000)]
        nodes: usize,
    },
    /// Build the tree of `bench tree` as the home folder and evaluate the suggestion rules on
    /// it five times, without looking at the disk; print the median (add-suggestion-rules:
    /// less than 1 s with 5 M nodes, every `name` rule walking the whole tree).
    Suggest {
        #[arg(long, default_value_t = 5_000_000)]
        nodes: usize,
    },
    /// Build the tree of `bench view` and compute the digest sent to Claude for «¿Qué es
    /// esto?» at the root, at mid depth and on the big folder; print the median of 20 and the
    /// size of its JSON (add-ai-folder-explain: less than 50 ms each). With `--drive`, the
    /// digest of the whole drive instead, with the suggestions of the rules (add-ai-drive-analysis:
    /// less than 100 ms).
    AiDigest {
        #[arg(long, default_value_t = 5_000_000)]
        nodes: usize,
        #[arg(long, default_value_t = 1_000_000)]
        big: usize,
        #[arg(long)]
        drive: bool,
    },
}

/// What the Explorer may wait while a scan is encoded, and opening a saved scan (add-scan-cache).
const ENCODE_TARGET: Duration = Duration::from_secs(1);
const OPEN_TARGET: Duration = Duration::from_secs(3);

/// Evaluating the suggestion rules on the whole tree (add-suggestion-rules).
const SUGGEST_RUNS: usize = 5;
const SUGGEST_TARGET: Duration = Duration::from_secs(1);

/// Digests measured per focus in `bench ai-digest`, and the time each one must stay under.
const AI_DIGEST_RUNS: usize = 20;
const AI_DIGEST_TARGET: Duration = Duration::from_millis(50);
/// The digest of the whole drive, with the suggestions of the rules (add-ai-drive-analysis, D1).
const AI_DRIVE_DIGEST_TARGET: Duration = Duration::from_millis(100);

/// Views measured per focus in `bench view`, and the time each one must stay under.
const VIEW_RUNS: usize = 50;
const VIEW_TARGET: Duration = Duration::from_millis(16);
/// Children listed in the panel, and the time a list must stay under (add-folder-panel).
const LIST_LIMIT: u32 = 200;
const LIST_TARGET: Duration = Duration::from_millis(100);
/// Resolving the protected paths once when a scan ends, in the worst synthetic case (a home folder
/// with 1 M children, all compared with the standard folders): a fraction of a second at the end
/// of a scan that takes tens of seconds. A real drive goes through a few dozen folders.
const RESOLVE_TARGET: Duration = Duration::from_millis(250);

/// Files per folder and subfolders per folder in the synthetic tree of `bench scan`.
const FILES_PER_DIR: usize = 50;
const FAN_OUT: usize = 10;

pub fn run(bench: &Bench) -> ExitCode {
    match bench {
        Bench::Scan { files } => match bench_scan(*files) {
            Ok(()) => ExitCode::SUCCESS,
            Err(error) => {
                eprintln!("error: {error}");
                ExitCode::FAILURE
            }
        },
        Bench::Tree { nodes } => {
            bench_tree(*nodes);
            ExitCode::SUCCESS
        }
        Bench::Cache { nodes } => match bench_cache(*nodes) {
            Ok(true) => ExitCode::SUCCESS,
            Ok(false) => ExitCode::FAILURE,
            Err(error) => {
                eprintln!("error: {error}");
                ExitCode::FAILURE
            }
        },
        Bench::Suggest { nodes } => match bench_suggest(*nodes) {
            Ok(true) => ExitCode::SUCCESS,
            Ok(false) => ExitCode::FAILURE,
            Err(error) => {
                eprintln!("error: {error}");
                ExitCode::FAILURE
            }
        },
        Bench::AiDigest { nodes, big, drive } => {
            let ok = if *drive {
                bench_ai_drive_digest(*nodes, *big)
            } else {
                Ok(bench_ai_digest(*nodes, *big))
            };
            if ok.unwrap_or_else(|error| {
                eprintln!("error: {error}");
                false
            }) {
                ExitCode::SUCCESS
            } else {
                ExitCode::FAILURE
            }
        }
        Bench::View { nodes, big } => {
            if bench_view(*nodes, *big) {
                ExitCode::SUCCESS
            } else {
                ExitCode::FAILURE
            }
        }
    }
}

/// Folder paths of the synthetic tree, breadth first: folder `i` has `FAN_OUT` children,
/// `i * FAN_OUT + 1 ..`.
fn synthetic_dirs(root: &Path, count: usize) -> Vec<PathBuf> {
    let mut dirs = vec![root.to_path_buf()];
    for i in 1..count {
        let parent = (i - 1) / FAN_OUT;
        let path = dirs[parent].join(format!("d{}", (i - 1) % FAN_OUT));
        dirs.push(path);
    }
    dirs
}

fn bench_scan(files: usize) -> std::io::Result<()> {
    let temp = tempfile::Builder::new()
        .prefix("barrendero-bench-")
        .tempdir()?;
    let root = temp.path().join("tree");
    let dirs = synthetic_dirs(&root, files.div_ceil(FILES_PER_DIR).max(1));

    let start = Instant::now();
    for dir in &dirs {
        std::fs::create_dir_all(dir)?;
    }
    dirs.par_iter().enumerate().try_for_each(|(i, dir)| {
        let count = FILES_PER_DIR.min(files.saturating_sub(i * FILES_PER_DIR));
        (0..count).try_for_each(|f| std::fs::write(dir.join(format!("f{f}.txt")), b"barrendero"))
    })?;
    println!(
        "Created {files} files in {} folders under {} in {:.1} s",
        dirs.len(),
        temp.path().display(),
        start.elapsed().as_secs_f64()
    );

    let mut times: Vec<Duration> = Vec::new();
    for run in 1..=3 {
        let start = Instant::now();
        let tree = scanner::scan(
            &root,
            &ScanOptions::default(),
            &NoProgress,
            &AtomicBool::new(false),
        )
        .map_err(std::io::Error::other)?;
        let elapsed = start.elapsed();
        let counted = tree.node(tree.root()).files as usize;
        println!(
            "Scan {run}: {:.2} s, {counted} files, {} folders",
            elapsed.as_secs_f64(),
            tree.len()
        );
        if counted != files {
            return Err(std::io::Error::other(format!(
                "counted {counted} files, expected {files}"
            )));
        }
        times.push(elapsed);
    }
    times.sort();
    let median = times[1].as_secs_f64();
    #[allow(clippy::cast_precision_loss)]
    let rate = files as f64 / median;
    println!(
        "Median {median:.2} s, {rate:.0} files/s; RNF-1 (1 M files < 30 s): {}",
        if rate * 30.0 >= 1e6 { "OK" } else { "FAILED" }
    );

    let start = Instant::now();
    let path = temp.path().to_path_buf();
    temp.close()?;
    println!(
        "Removed {} in {:.1} s",
        path.display(),
        start.elapsed().as_secs_f64()
    );
    Ok(())
}

/// Deterministic pseudo-random numbers (a linear congruential generator), so that every run
/// builds the same tree.
struct Lcg(u64);

impl Lcg {
    fn next(&mut self, below: u64) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (self.0 >> 33) % below
    }
}

/// The synthetic tree of `bench tree`: `nodes` nodes, breadth first with ~10 children per
/// folder, names of 8–24 characters, one large file in a thousand. With `big > 0`, one more
/// folder under the root with `big` small folders in it.
#[allow(clippy::cast_possible_truncation)]
fn synthetic_tree(nodes: usize, big: usize) -> TreeBuilder {
    let mut rng = Lcg(42);
    let mut builder = TreeBuilder::new(Path::new("/bench"));
    let mut dirs = vec![builder.root()];
    let mut name = String::new();
    for i in 1..nodes {
        let parent = dirs[(i - 1) / FAN_OUT];
        name.clear();
        for _ in 0..8 + rng.next(17) {
            name.push(char::from(b'a' + rng.next(26) as u8));
        }
        if rng.next(1000) == 0 {
            builder.add_file(
                parent,
                &OsString::from(&name),
                1_000_000_000 + rng.next(1 << 32),
            );
        } else {
            let id = builder.add_dir(parent, &OsString::from(&name));
            builder.add_loose(id, rng.next(1 << 24), rng.next(50) as u32);
            dirs.push(id);
        }
    }
    if big > 0 {
        let folder = builder.add_dir(builder.root(), &OsString::from("big"));
        for i in 0..big {
            let id = builder.add_dir(folder, &OsString::from(format!("entry{i}")));
            builder.add_loose(id, rng.next(1 << 24), 1);
        }
    }
    builder
}

fn verdict(ok: bool) -> &'static str {
    if ok { "OK" } else { "FAILED" }
}

#[allow(clippy::cast_precision_loss)]
fn bench_cache(nodes: usize) -> std::io::Result<bool> {
    use barrendero_core::cache::{self, ScanStore};

    let tree = synthetic_tree(nodes, 0).finish(true);
    let dir = tempfile::tempdir()?;
    let store = ScanStore::new(dir.path());

    let start = Instant::now();
    let encoded = cache::encode(&tree, "uuid:BENCH", 0, None);
    let encode = start.elapsed();
    let start = Instant::now();
    store.save(&encoded)?;
    let save = start.elapsed();
    let size = std::fs::metadata(store.file_for("uuid:BENCH"))?.len();

    let start = Instant::now();
    let opened = store.open("uuid:BENCH", Path::new("/bench"));
    let open = start.elapsed();
    let Ok((_, back)) = opened else {
        eprintln!("error: the saved tree could not be opened: {opened:?}");
        return Ok(false);
    };
    assert_eq!(back.len(), tree.len());
    assert_eq!(back.total_bytes(back.root()), tree.total_bytes(tree.root()));

    println!(
        "{} nodes: encoded in {:.2} s (< {} s: {}), compressed and written in {:.2} s, \
         {:.1} MB on disk ({:.1} bytes per node)",
        tree.len(),
        encode.as_secs_f64(),
        ENCODE_TARGET.as_secs(),
        verdict(encode < ENCODE_TARGET),
        save.as_secs_f64(),
        size as f64 / 1e6,
        size as f64 / tree.len() as f64,
    );
    println!(
        "Opened (read, decompressed, checked and rebuilt) in {:.2} s (< {} s: {})",
        open.as_secs_f64(),
        OPEN_TARGET.as_secs(),
        verdict(open < OPEN_TARGET),
    );
    Ok(encode < ENCODE_TARGET && open < OPEN_TARGET)
}

#[allow(clippy::cast_precision_loss)]
fn bench_tree(nodes: usize) {
    let start = Instant::now();
    let builder = synthetic_tree(nodes, 0);
    let built = start.elapsed();
    let start = Instant::now();
    let tree = builder.finish(true);
    let finished = start.elapsed();
    let heap = tree.heap_bytes();
    let root = tree.node(NodeId::from_index(0));
    println!(
        "{} nodes ({} files, {}) built in {:.2} s, aggregated and sorted in {:.2} s",
        tree.len(),
        root.files,
        crate::gb(root.total_bytes),
        built.as_secs_f64(),
        finished.as_secs_f64()
    );
    let limit = 600.0 * tree.len() as f64 / 5e6;
    println!(
        "Tree in memory: {:.1} MB ({:.1} bytes per node); RNF-3 (< 600 MB per 5 M nodes): {}",
        heap as f64 / 1e6,
        heap as f64 / tree.len() as f64,
        if (heap as f64 / 1e6) < limit {
            "OK"
        } else {
            "FAILED"
        }
    );
}

/// Median time of [`VIEW_RUNS`] views of 5 levels on `focus`, and the blocks of the view.
fn median_view(
    tree: &Tree,
    classifier: &Classifier,
    protected: &ProtectedNodes,
    focus: NodeId,
) -> (Duration, usize) {
    let request = ViewRequest {
        focus,
        depth: view::MAX_DEPTH,
        min_fraction: MIN_FRACTION,
    };
    let mut times = Vec::with_capacity(VIEW_RUNS);
    let mut blocks = 0;
    for _ in 0..VIEW_RUNS {
        let start = Instant::now();
        let result =
            view::view(tree, classifier, protected, &request).expect("a folder of the tree");
        times.push(start.elapsed());
        blocks = result.nodes.len();
    }
    times.sort();
    (times[VIEW_RUNS / 2], blocks)
}

fn bench_view(nodes: usize, big: usize) -> bool {
    let start = Instant::now();
    let mut tree = synthetic_tree(nodes, big).finish(true);
    println!(
        "{} nodes (one folder with {big} children) built in {:.2} s",
        tree.len(),
        start.elapsed().as_secs_f64()
    );
    let classifier = Classifier::new(Os::current(), None, true);
    let root = tree.root();
    // Mid depth: three levels down, always through the largest folder.
    let mut middle = root;
    for _ in 0..3 {
        if let Some(child) = tree
            .children(middle)
            .find(|&c| tree.children(c).next().is_some())
        {
            middle = child;
        }
    }
    let big_folder = tree.children(root).find(|&c| tree.name(c) == "big");

    // Rules that name folders of the tree, so that resolving them goes down its branches: the
    // big folder as the home folder (its 1 M children are compared with the standard folders)
    // and the mid-depth folder as the app's folder.
    let protector = Protector::new(
        Os::current(),
        &ProtectedInputs {
            home: big_folder.map(|id| tree.path(id)),
            app_dir: Some(tree.path(middle)),
            ..ProtectedInputs::default()
        },
    );
    let start = Instant::now();
    let protected = ProtectedNodes::resolve(&protector, &tree);
    let resolve = start.elapsed();
    let passed = resolve < RESOLVE_TARGET;
    println!(
        "Protected nodes resolved in {:.3} ms (< {} ms): {}",
        resolve.as_secs_f64() * 1e3,
        RESOLVE_TARGET.as_millis(),
        if passed { "OK" } else { "FAILED" }
    );
    let mut ok = passed;

    let mut targets = vec![("root", root), ("mid depth", middle)];
    targets.extend(big_folder.map(|id| ("big folder", id)));
    for (label, focus) in targets {
        let (median, blocks) = median_view(&tree, &classifier, &protected, focus);
        let passed = median < VIEW_TARGET && blocks <= MAX_BLOCKS;
        ok &= passed;
        println!(
            "View at {label}: median {:.3} ms, {blocks} blocks; RNF-2 (< 16 ms, ≤ {MAX_BLOCKS} blocks): {}",
            median.as_secs_f64() * 1e3,
            if passed { "OK" } else { "FAILED" }
        );
        let median = median_list(&tree, &classifier, &protected, focus);
        let passed = median < LIST_TARGET;
        ok &= passed;
        println!(
            "List of {LIST_LIMIT} children at {label}: median {:.3} ms; panel (< 100 ms): {}",
            median.as_secs_f64() * 1e3,
            if passed { "OK" } else { "FAILED" }
        );
    }
    ok & bench_remove(&mut tree, &classifier, &protected, nodes, big_folder)
}

/// Median time of `Tree::remove` (add-folder-deletion, D1): the smallest child of the big
/// folder (the last of 1 M siblings, the worst case for unlinking it) and the deepest folders
/// of the tree; then views and lists after those deletions.
fn bench_remove(
    tree: &mut Tree,
    classifier: &Classifier,
    protected: &ProtectedNodes,
    nodes: usize,
    big_folder: Option<NodeId>,
) -> bool {
    let mut ok = true;
    let mut report = |label: &str, mut times: Vec<Duration>| {
        times.sort();
        let median = times[times.len() / 2];
        let passed = median < VIEW_TARGET;
        ok &= passed;
        println!(
            "Remove {label}: median {:.3} ms; deletion (< 16 ms): {}",
            median.as_secs_f64() * 1e3,
            if passed { "OK" } else { "FAILED" }
        );
    };
    if let Some(folder) = big_folder {
        let mut times = Vec::with_capacity(VIEW_RUNS);
        for _ in 0..VIEW_RUNS {
            let Some(last) = tree.children(folder).last() else {
                break;
            };
            let start = Instant::now();
            tree.remove(last).expect("a node of the tree");
            times.push(start.elapsed());
        }
        if !times.is_empty() {
            report("the smallest child of the big folder", times);
        }
    }
    // Breadth first: the last folders built are the deepest.
    let mut times = Vec::with_capacity(VIEW_RUNS);
    for index in (1..nodes).rev() {
        if times.len() == VIEW_RUNS {
            break;
        }
        let id = NodeId::from_index(index);
        if tree.contains(id) {
            let start = Instant::now();
            tree.remove(id).expect("a node of the tree");
            times.push(start.elapsed());
        }
    }
    report("a deep folder", times);

    let mut targets = vec![("root after deletions", tree.root())];
    targets.extend(big_folder.map(|id| ("big folder after deletions", id)));
    for (label, focus) in targets {
        let (median, blocks) = median_view(tree, classifier, protected, focus);
        let passed = median < VIEW_TARGET && blocks <= MAX_BLOCKS;
        ok &= passed;
        println!(
            "View at {label}: median {:.3} ms, {blocks} blocks; RNF-2 (< 16 ms, ≤ {MAX_BLOCKS} blocks): {}",
            median.as_secs_f64() * 1e3,
            if passed { "OK" } else { "FAILED" }
        );
    }
    ok
}

/// Median time of `VIEW_RUNS` lists of the largest children of `node`.
fn median_list(
    tree: &Tree,
    classifier: &Classifier,
    protected: &ProtectedNodes,
    node: NodeId,
) -> Duration {
    let request = ChildrenRequest {
        node,
        limit: LIST_LIMIT,
    };
    let mut times: Vec<Duration> = (0..VIEW_RUNS)
        .map(|_| {
            let start = Instant::now();
            let list = children_by_size(tree, classifier, protected, request)
                .expect("a folder of the tree");
            let elapsed = start.elapsed();
            std::hint::black_box(list);
            elapsed
        })
        .collect();
    times.sort();
    times[VIEW_RUNS / 2]
}

fn bench_ai_digest(nodes: usize, big: usize) -> bool {
    use barrendero_core::ai::{Budget, DigestInput, digest};

    let start = Instant::now();
    let tree = synthetic_tree(nodes, big).finish(true);
    println!(
        "{} nodes (one folder with {big} children) built in {:.2} s",
        tree.len(),
        start.elapsed().as_secs_f64()
    );
    let classifier = Classifier::new(Os::MacOs, None, true);
    let protected = ProtectedNodes::resolve(
        &Protector::new(Os::MacOs, &ProtectedInputs::default()),
        &tree,
    );
    let input = DigestInput {
        tree: &tree,
        classifier: &classifier,
        protected: &protected,
        os: Os::MacOs,
        home: None,
        budget: Budget::FOLDER,
    };
    let root = tree.root();
    let mut middle = root;
    for _ in 0..3 {
        if let Some(child) = tree
            .children(middle)
            .find(|&c| tree.children(c).next().is_some())
        {
            middle = child;
        }
    }
    let mut targets = vec![("root", root), ("mid depth", middle)];
    targets.extend(
        tree.children(root)
            .find(|&c| tree.name(c) == "big")
            .map(|id| ("big folder", id)),
    );
    let mut ok = true;
    for (label, focus) in targets {
        let mut times = Vec::with_capacity(AI_DIGEST_RUNS);
        let mut bytes = 0;
        for _ in 0..AI_DIGEST_RUNS {
            let start = Instant::now();
            let result = digest(&input, focus).expect("a folder of the tree");
            times.push(start.elapsed());
            bytes = serde_json::to_vec(&result).map_or(0, |json| json.len());
        }
        times.sort_unstable();
        let median = times[AI_DIGEST_RUNS / 2];
        let passed = median < AI_DIGEST_TARGET;
        ok &= passed;
        println!(
            "Digest at {label}: median {:.2} ms, {:.1} KB of JSON; target < {} ms: {}",
            median.as_secs_f64() * 1e3,
            f64::from(u32::try_from(bytes).unwrap_or(u32::MAX)) / 1e3,
            AI_DIGEST_TARGET.as_millis(),
            verdict(passed)
        );
    }
    ok
}

fn bench_ai_drive_digest(
    nodes: usize,
    big: usize,
) -> Result<bool, barrendero_core::suggest::RuleError> {
    use barrendero_core::ai::{Budget, DigestInput, DriveFacts, RuleSuggestion, drive_digest};
    use barrendero_core::suggest::{self, SuggestCtx};

    let rules = suggest::builtin()?;
    let start = Instant::now();
    let mut builder = synthetic_tree(nodes, big);
    add_rule_matches(&mut builder);
    let tree = builder.finish(true);
    println!(
        "{} nodes (one folder with {big} children) built in {:.2} s",
        tree.len(),
        start.elapsed().as_secs_f64()
    );
    // The whole tree is the home folder, as in `bench suggest`: the rules find the most there,
    // and every path of the digest is shortened to `~`.
    let home = tree.root_path().to_path_buf();
    let protected = ProtectedNodes::resolve(
        &Protector::new(
            Os::MacOs,
            &ProtectedInputs {
                home: Some(home.clone()),
                ..ProtectedInputs::default()
            },
        ),
        &tree,
    );
    let classifier = Classifier::new(Os::MacOs, Some(&home), true);
    let ctx = SuggestCtx {
        os: Os::MacOs,
        home: Some(home.clone()),
    };
    // The rules have their own bench (`bench suggest`): they run once, before measuring.
    let plan = suggest::plan(&tree, &protected, &ctx, rules);
    let passed = vec![true; plan.checks().len()];
    let found = suggest::finish(&tree, rules, &plan, &passed, ctx.os);
    let input = DigestInput {
        tree: &tree,
        classifier: &classifier,
        protected: &protected,
        os: Os::MacOs,
        home: Some(&home),
        budget: Budget::DRIVE,
    };
    let mut times = Vec::with_capacity(AI_DIGEST_RUNS);
    let mut bytes = 0;
    for _ in 0..AI_DIGEST_RUNS {
        let start = Instant::now();
        let facts = DriveFacts {
            drive_free: 212_000_000_000,
            trash_bytes: Some(6_800_000_000),
            rule_suggestions: RuleSuggestion::from_suggestions(
                &tree,
                Os::MacOs,
                Some(&home),
                &found,
            ),
        };
        let result = drive_digest(&input, facts).expect("the root is a folder");
        times.push(start.elapsed());
        bytes = serde_json::to_vec(&result).map_or(0, |json| json.len());
    }
    times.sort_unstable();
    let median = times[AI_DIGEST_RUNS / 2];
    let ok = median < AI_DRIVE_DIGEST_TARGET;
    println!(
        "Drive digest (rule suggestions: {}): median {:.2} ms of {AI_DIGEST_RUNS}, {:.1} KB of JSON; target < {} ms: {}",
        found
            .iter()
            .filter(|s| !s.nodes.is_empty())
            .map(|s| format!("{} × {}", s.rule, s.nodes.len()))
            .collect::<Vec<_>>()
            .join(", "),
        median.as_secs_f64() * 1e3,
        f64::from(u32::try_from(bytes).unwrap_or(u32::MAX)) / 1e3,
        AI_DRIVE_DIGEST_TARGET.as_millis(),
        verdict(ok)
    );
    Ok(ok)
}

/// Folders that the built-in rules find under `~` (the root of the synthetic tree), many per
/// rule, so that the drive digest carries the suggestions of the rules at their largest.
fn add_rule_matches(builder: &mut TreeBuilder) {
    let dir = |builder: &mut TreeBuilder, parent, name: &str| {
        builder.add_dir(parent, std::ffi::OsStr::new(name))
    };
    let root = builder.root();
    let library = dir(builder, root, "Library");
    let caches = dir(builder, library, "Caches");
    let developer = dir(builder, library, "Developer");
    let xcode = dir(builder, developer, "Xcode");
    let derived = dir(builder, xcode, "DerivedData");
    let projects = dir(builder, root, "Development");
    for i in 0..50 {
        let app = builder.add_dir(
            caches,
            std::ffi::OsStr::new(&format!("com.example.app{i:02}")),
        );
        builder.add_loose(app, 300_000_000 + i * 1_000_000, 10);
        let build = builder.add_dir(derived, std::ffi::OsStr::new(&format!("App{i:02}-abcdef")));
        builder.add_loose(build, 900_000_000 + i * 1_000_000, 10);
        let project = builder.add_dir(projects, std::ffi::OsStr::new(&format!("project{i:02}")));
        builder.add_file(project, std::ffi::OsStr::new("package.json"), 1_000);
        let modules = builder.add_dir(project, std::ffi::OsStr::new("node_modules"));
        builder.add_loose(modules, 400_000_000 + i * 1_000_000, 1_000);
    }
}

fn bench_suggest(nodes: usize) -> Result<bool, barrendero_core::suggest::RuleError> {
    use barrendero_core::suggest::{self, SuggestCtx};

    let rules = suggest::builtin()?;
    let start = Instant::now();
    let tree = synthetic_tree(nodes, 0).finish(true);
    println!(
        "{} nodes built in {:.2} s",
        tree.len(),
        start.elapsed().as_secs_f64()
    );
    // The whole tree is the home folder, so every `name` rule (`under = "~"`) walks it all.
    let home = tree.root_path().to_path_buf();
    let protector = Protector::new(
        Os::MacOs,
        &ProtectedInputs {
            home: Some(home.clone()),
            ..ProtectedInputs::default()
        },
    );
    let protected = ProtectedNodes::resolve(&protector, &tree);
    let ctx = SuggestCtx {
        os: Os::MacOs,
        home: Some(home),
    };
    let mut times = Vec::with_capacity(SUGGEST_RUNS);
    let mut found = 0;
    for _ in 0..SUGGEST_RUNS {
        let start = Instant::now();
        let plan = suggest::plan(&tree, &protected, &ctx, rules);
        let passed = vec![true; plan.checks().len()];
        found = suggest::finish(&tree, rules, &plan, &passed, ctx.os).len();
        times.push(start.elapsed());
    }
    times.sort_unstable();
    let median = times[SUGGEST_RUNS / 2];
    let ok = median < SUGGEST_TARGET;
    println!(
        "Suggestions ({} rules, {found} found): median {:.1} ms of {SUGGEST_RUNS}; target < {} ms: {}",
        rules.len(),
        median.as_secs_f64() * 1000.0,
        SUGGEST_TARGET.as_millis(),
        verdict(ok)
    );
    Ok(ok)
}
