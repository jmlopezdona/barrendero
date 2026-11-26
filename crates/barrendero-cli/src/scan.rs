//! `barrendero-cli scan`: scans a folder (read-only) and prints a summary.

use std::io::Write;
use std::path::Path;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use barrendero_core::drives::{self, Drive};
use barrendero_core::kind::{Classifier, KindCtx};
use barrendero_core::scanner::{self, Progress, ScanOptions};
use barrendero_core::tree::{Flags, NodeId, Tree, UnreadableReason};

use crate::gb;

/// Set by Ctrl+C; a second Ctrl+C quits at once.
static CANCEL: AtomicBool = AtomicBool::new(false);

/// How many large files and unreadable folders to print.
const LIST_LIMIT: usize = 20;

pub fn run(path: &Path, threshold: u64, top: usize, depth: usize) -> ExitCode {
    let _ = ctrlc::set_handler(|| {
        if CANCEL.swap(true, Ordering::SeqCst) {
            std::process::exit(130);
        }
    });

    let start = Instant::now();
    let progress = |p: &Progress| {
        if !p.done {
            let mut stderr = std::io::stderr().lock();
            let largest = p
                .largest
                .first()
                .map_or_default(|f| format!(" · largest {} {}", gb(f.bytes), f.path.display()));
            let _ = write!(
                stderr,
                "\r\x1b[2K{} · {} files · {} folders · {} unreadable{largest} · {}",
                gb(p.bytes),
                p.files,
                p.dirs,
                p.unreadable,
                p.current_path.display()
            );
            let _ = stderr.flush();
        }
    };
    let options = ScanOptions {
        large_file_threshold: threshold,
    };
    let result = scanner::scan(path, &options, &progress, &CANCEL);
    eprint!("\r\x1b[2K");
    let elapsed = start.elapsed().as_secs_f64();

    match result {
        Ok(tree) => {
            let drive = drives::list_drives()
                .ok()
                .and_then(|list| list.into_iter().find(|d| Path::new(&d.mount_point) == path));
            let is_boot = drive.as_ref().is_some_and(|d| d.is_boot);
            let classifier = Classifier::for_scan(path, is_boot);
            let root = classifier.root(path);
            print_summary(&tree, path, elapsed, threshold, drive.as_ref());
            println!("Kind of the root: {}", root.kind().code());
            print_largest(&tree, &classifier, tree.root(), root, top, depth, 1);
            print_large_files(&tree, threshold);
            print_unreadable(&tree);
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}

#[allow(clippy::cast_precision_loss)]
fn print_summary(tree: &Tree, path: &Path, elapsed: f64, threshold: u64, drive: Option<&Drive>) {
    let root = tree.node(tree.root());
    println!("Scanned {}", path.display());
    if !tree.is_complete() {
        println!("INCOMPLETE: cancelled, partial results");
    }
    println!(
        "Total {} in {} files and {} folders ({} nodes, large files from {})",
        gb(root.total_bytes),
        root.files,
        root.dirs,
        tree.len(),
        gb(threshold)
    );
    println!(
        "{elapsed:.2} s, {:.0} files/s, tree {:.1} MB in memory",
        f64::from(root.files) / elapsed.max(1e-9),
        tree.heap_bytes() as f64 / 1e6
    );
    if let Some(drive) = drive
        && let Some(space) = drive.space
    {
        println!(
            "The OS reports {} used on {}",
            gb(space.used_bytes),
            drive.label.as_deref().unwrap_or(&drive.mount_point)
        );
    }
}

/// The largest folders and large files, `top` per level, `depth` levels down, with their kind.
fn print_largest(
    tree: &Tree,
    classifier: &Classifier,
    id: NodeId,
    ctx: KindCtx,
    top: usize,
    depth: usize,
    level: usize,
) {
    if level > depth {
        return;
    }
    if level == 1 {
        println!("\nLargest:");
    }
    for child in tree.children(id).take(top) {
        let info = tree.node(child);
        let child_ctx = classifier.child(&ctx, info.name, info.flags.contains(Flags::FILE));
        let marker = if info.flags.contains(Flags::FILE) {
            " (file)"
        } else if let Some(reason) = info.flags.unreadable_reason() {
            match reason {
                UnreadableReason::Restricted => " (unreadable: protected by macOS)",
                UnreadableReason::Denied => " (unreadable: access denied)",
                UnreadableReason::Other => " (unreadable)",
            }
        } else {
            ""
        };
        println!(
            "{}{:>10}  {:<5}  {}{marker}",
            "  ".repeat(level),
            gb(info.total_bytes),
            child_ctx.kind().code(),
            info.name
        );
        print_largest(tree, classifier, child, child_ctx, top, depth, level + 1);
    }
}

fn print_large_files(tree: &Tree, threshold: u64) {
    let mut files: Vec<NodeId> = (0..tree.len())
        .map(NodeId::from_index)
        .filter(|&id| tree.node(id).flags.contains(Flags::FILE))
        .collect();
    files.sort_by_key(|&id| std::cmp::Reverse(tree.node(id).total_bytes));
    println!("\nLarge files (≥ {}): {}", gb(threshold), files.len());
    for &id in files.iter().take(LIST_LIMIT) {
        println!(
            "  {:>10}  {}",
            gb(tree.node(id).total_bytes),
            tree.path(id).display()
        );
    }
}

fn print_unreadable(tree: &Tree) {
    let unreadable = tree.unreadable();
    let counts = tree.unreadable_counts();
    println!(
        "\nUnreadable folders: {} ({} protected by macOS, {} access denied, {} other)",
        unreadable.len(),
        counts.restricted,
        counts.denied,
        counts.other
    );
    for &id in unreadable.iter().take(LIST_LIMIT) {
        let reason = match tree.unreadable_reason(id) {
            Some(UnreadableReason::Restricted) => "protected",
            Some(UnreadableReason::Denied) => "denied   ",
            _ => "other    ",
        };
        println!("  {reason}  {}", tree.path(id).display());
    }
    if unreadable.len() > LIST_LIMIT {
        println!("  … and {} more", unreadable.len() - LIST_LIMIT);
    }
}
