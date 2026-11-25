//! `barrendero-cli bench`: measures the scan (RNF-1) and the memory of the tree (RNF-3).
//!
//! `bench scan` is the only code of the CLI that writes to disk, and only inside the temporary
//! folder it creates (removed at the end).

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

use barrendero_core::scanner::{self, NoProgress, ScanOptions};
use barrendero_core::tree::{NodeId, TreeBuilder};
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
}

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

#[allow(clippy::cast_precision_loss, clippy::cast_possible_truncation)]
fn bench_tree(nodes: usize) {
    let start = Instant::now();
    let mut rng = Lcg(42);
    let mut builder = TreeBuilder::new(Path::new("/bench"));
    let mut dirs = vec![builder.root()];
    let mut name = String::new();
    for i in 1..nodes {
        // Breadth first with ~10 children per folder, names of 8–24 characters.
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
