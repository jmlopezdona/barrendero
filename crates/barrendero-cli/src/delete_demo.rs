//! `barrendero-cli delete-demo`: shows a deletion with the same code as the app (design D10 of
//! `add-folder-deletion`), on a tree it creates itself in a temporary folder. It never deletes
//! anything outside that folder: the folder must pass the guard with the real rules of this
//! machine, and everything it asks to delete is inside it.
//!
//! The temporary folder is in `~/Library/Caches` on macOS, because the system's temporary
//! folder is under `/private`, which is protected with everything inside; on Windows it is in
//! `%TEMP%` (`AppData\Local\Temp`, free).
//!
//! With `--undo` (only with `--mode trash`; add-undo-delete, D8) it then undoes the deletion with
//! the same code as the app, after putting a new folder where `<prefix>-cache` was, so that one
//! item has its place taken and must stay in the Trash, untouched. No item is locked then: an item
//! moved only in part cannot be undone.
//!
//! With `--files <n>` it also creates `<prefix>-many/` with `n` files of one byte, 100 per folder,
//! and prints how long the deletion took (to measure the permanent walk; harden-permanent-delete).

use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::AtomicBool;
use std::time::Instant;

use barrendero_core::delete::{
    self, Context, DeleteFailure, DeleteMode, OsDeleteFs, Outcome, PlanError, SystemTrash,
    UndoFailure, UndoOutcome, UndoRecord,
};
use barrendero_core::protected::{ProtectedNodes, Protector};
use barrendero_core::scanner::{self, NoProgress, OsDirSource, ScanOptions};
use barrendero_core::tree::{NodeId, Tree};
use clap::ValueEnum;

/// The two modes, as written on the command line.
#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum Mode {
    Trash,
    Permanent,
}

const PREFIX: &str = "barrendero-demo";
const KB: usize = 1024;

pub fn run(mode: Mode, undo: bool, files: usize) -> ExitCode {
    if undo && mode != Mode::Trash {
        eprintln!("error: --undo solo vale con --mode trash");
        return ExitCode::FAILURE;
    }
    match demo(mode, undo, files) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}

fn demo(mode: Mode, undo: bool, files: usize) -> Result<(), String> {
    let mode = match mode {
        Mode::Trash => DeleteMode::Trash,
        Mode::Permanent => DeleteMode::Permanent,
    };
    let protector = Protector::for_this_machine();
    let base = base_dir().ok_or("no se encuentra la carpeta de temporales")?;
    let dir = tempfile::Builder::new()
        .prefix(&format!("{PREFIX}-"))
        .tempdir_in(&base)
        .map_err(|e| {
            format!(
                "no se puede crear la carpeta temporal en {}: {e}",
                base.display()
            )
        })?;
    let root = fs::canonicalize(dir.path()).map_err(|e| e.to_string())?;
    // Safety first: the guard, with the real rules, must accept what is inside the folder.
    if let Err(error) = protector.guard(&root.join("x")) {
        return Err(format!(
            "la guarda rechaza la carpeta temporal ({:?}): no se borra nada",
            error.protection
        ));
    }
    println!("Carpeta de la demostración: {}", root.display());
    let layout =
        create(&root, mode, !undo).map_err(|e| format!("no se puede crear el árbol: {e}"))?;
    if files > 0 {
        create_many(&root, files).map_err(|e| format!("no se puede crear el árbol: {e}"))?;
    }

    let options = ScanOptions {
        large_file_threshold: 1_000_000,
    };
    let mut tree = scanner::scan(&root, &options, &NoProgress, &AtomicBool::new(false))
        .map_err(|e| e.to_string())?;
    println!("\nAntes:");
    print(&tree);

    let protected = ProtectedNodes::resolve(&protector, &tree);
    match delete::plan(&tree, &protected, &protector, &[tree.root()]) {
        Err(PlanError::Protected { protection, .. }) => {
            println!("\nBorrar la raíz analizada: rechazado, protegida ({protection:?})");
        }
        other => return Err(format!("la raíz no se rechazó: {other:?}")),
    }

    let nodes: Vec<NodeId> = tree.children(tree.root()).collect();
    let items =
        delete::plan(&tree, &protected, &protector, &nodes).map_err(|e| format!("{e:?}"))?;
    let source = OsDirSource::new();
    let ctx = Context {
        mode,
        protector: &protector,
        trash: &SystemTrash,
        fs: &OsDeleteFs,
        source: &source,
        options: &options,
    };
    println!("\nBorrando {} elementos ({mode:?}):", items.len());
    let started = Instant::now();
    let results = delete::execute(&items, ctx, |done, total, bytes| {
        println!("  {done}/{total} · {} tratados", kib(bytes));
    });
    if files > 0 {
        println!("  Tiempo del borrado: {} ms", started.elapsed().as_millis());
    }
    drop(layout);
    for (item, _) in &results {
        println!("  {} → {}", item.name, describe(&item.outcome));
    }
    let forgotten = delete::apply(&mut tree, &results);
    println!("\nDespués (sin reanalizar, versión {}):", tree.generation());
    print(&tree);
    if undo {
        let record = delete::undo_record(mode, &results, forgotten)
            .ok_or("el sistema no dijo dónde quedó algún elemento: no se puede deshacer")?;
        return undo_demo(&root, &mut tree, &record);
    }
    if mode == DeleteMode::Trash {
        println!("\nLo movido está en la Papelera con nombres que empiezan por «{PREFIX}».");
    }
    Ok(())
}

/// Undoes the deletion of `record` after putting a new folder where `<prefix>-cache` was.
fn undo_demo(root: &Path, tree: &mut Tree, record: &UndoRecord) -> Result<(), String> {
    // Something takes the place of the cache: it must stay in the Trash.
    let taken = root.join(format!("{PREFIX}-cache"));
    fs::create_dir(&taken).map_err(|e| e.to_string())?;
    fs::write(taken.join("nuevo.txt"), b"nuevo").map_err(|e| e.to_string())?;
    println!(
        "\nDeshaciendo (con {} ocupado por una carpeta nueva):",
        taken.display()
    );
    let undone = delete::undo(record, &SystemTrash);
    for item in &undone {
        println!("  {} → {}", item.name, describe_undo(&item.outcome));
    }
    let back = delete::apply_undo(tree, record, &undone);
    println!(
        "\nTras deshacer (sin reanalizar, versión {}, {} de vuelta):",
        tree.generation(),
        kib(back)
    );
    print(tree);
    if undone
        .iter()
        .any(|i| matches!(i.outcome, UndoOutcome::Failed { .. }))
    {
        println!(
            "\nLo que no volvió sigue en la Papelera con nombres que empiezan por «{PREFIX}»."
        );
    }
    Ok(())
}

/// Where the temporary folder goes (see the module docs).
pub(crate) fn base_dir() -> Option<PathBuf> {
    if cfg!(target_os = "macos") {
        std::env::home_dir().map(|home| home.join("Library/Caches"))
    } else {
        Some(std::env::temp_dir())
    }
}

/// `<prefix>-cache/` (3 × 64 KB), `<prefix>-video.bin` (2 MB, a large file) and
/// `<prefix>-bloqueada/` with a file that cannot be deleted while the returned guard lives: a
/// read-only folder on macOS (only for good: moved to the Trash it would stay read-only there),
/// a file open without sharing deletion on Windows.
fn create(root: &Path, mode: DeleteMode, lock: bool) -> std::io::Result<Option<Locked>> {
    let cache = root.join(format!("{PREFIX}-cache"));
    fs::create_dir_all(&cache)?;
    for name in ["a.bin", "b.bin", "c.bin"] {
        fs::write(cache.join(name), vec![1u8; 64 * KB])?;
    }
    fs::write(
        root.join(format!("{PREFIX}-video.bin")),
        vec![2u8; 2_000_000],
    )?;
    let locked = root.join(format!("{PREFIX}-bloqueada"));
    fs::create_dir_all(locked.join("dentro"))?;
    fs::write(locked.join("libre.bin"), vec![3u8; 64 * KB])?;
    fs::write(locked.join("dentro/fijo.bin"), vec![4u8; 64 * KB])?;
    if !lock || (cfg!(unix) && mode == DeleteMode::Trash) {
        return Ok(None);
    }
    Locked::new(&locked.join("dentro")).map(Some)
}

/// `<prefix>-many/` with `files` files of one byte, 100 per folder.
fn create_many(root: &Path, files: usize) -> std::io::Result<()> {
    let many = root.join(format!("{PREFIX}-many"));
    for index in 0..files {
        let folder = many.join(format!("d{:05}", index / 100));
        if index % 100 == 0 {
            fs::create_dir_all(&folder)?;
        }
        fs::write(folder.join(format!("f{index}")), b"x")?;
    }
    Ok(())
}

/// Keeps a file from being deleted until dropped.
struct Locked {
    #[cfg(unix)]
    dir: PathBuf,
    #[cfg(windows)]
    _file: fs::File,
}

impl Locked {
    #[cfg(unix)]
    fn new(dir: &Path) -> std::io::Result<Self> {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(dir, fs::Permissions::from_mode(0o555))?;
        Ok(Self {
            dir: dir.to_path_buf(),
        })
    }

    #[cfg(windows)]
    fn new(dir: &Path) -> std::io::Result<Self> {
        use std::os::windows::fs::OpenOptionsExt;
        let file = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(dir.join("fijo.bin"))?;
        Ok(Self { _file: file })
    }
}

#[cfg(unix)]
impl Drop for Locked {
    fn drop(&mut self) {
        use std::os::unix::fs::PermissionsExt;
        // So that the temporary folder can be removed at the end (wherever it is now).
        let _ = fs::set_permissions(&self.dir, fs::Permissions::from_mode(0o755));
    }
}

fn print(tree: &Tree) {
    println!(
        "  {} · {}",
        tree.name(tree.root()),
        kib(tree.total_bytes(tree.root()))
    );
    for child in tree.children(tree.root()) {
        println!(
            "    {} · {}",
            tree.name(child),
            kib(tree.total_bytes(child))
        );
    }
}

fn describe(outcome: &Outcome) -> String {
    match outcome {
        Outcome::Deleted { bytes } => format!("borrado, {}", kib(*bytes)),
        Outcome::Gone { bytes } => format!("ya no estaba ({})", kib(*bytes)),
        Outcome::Partial {
            freed_bytes,
            remaining_bytes,
            error_count,
            errors,
        } => {
            let first = errors.first().map_or_else(String::new, |e| {
                format!("{} ({})", e.path, failure(&e.reason))
            });
            format!(
                "parcial: {} liberados, quedan {}; {error_count} errores, el primero {first}",
                kib(*freed_bytes),
                kib(*remaining_bytes)
            )
        }
        Outcome::Failed { reason } => format!("no se borró: {}", failure(reason)),
    }
}

fn describe_undo(outcome: &UndoOutcome) -> String {
    match outcome {
        UndoOutcome::Restored { bytes } => format!("restaurado, {}", kib(*bytes)),
        UndoOutcome::Failed { reason } => {
            let why = match reason {
                UndoFailure::Occupied => "ya hay algo con ese nombre en su sitio".to_owned(),
                UndoFailure::NotInTrash => "ya no está en la Papelera".to_owned(),
                UndoFailure::ParentGone => "su carpeta ya no existe".to_owned(),
                UndoFailure::InUse => "en uso".to_owned(),
                UndoFailure::PermissionDenied => "sin permiso".to_owned(),
                UndoFailure::Failed { detail } => detail.clone(),
            };
            format!("no se restauró: {why}")
        }
    }
}

fn failure(reason: &DeleteFailure) -> String {
    match reason {
        DeleteFailure::NoTrash => "sin Papelera".to_owned(),
        DeleteFailure::Changed => "ha cambiado desde el análisis".to_owned(),
        DeleteFailure::InUse => "en uso".to_owned(),
        DeleteFailure::PermissionDenied => "sin permiso".to_owned(),
        DeleteFailure::OtherVolume => "otro volumen".to_owned(),
        DeleteFailure::Protected { protection } => format!("protegida ({protection:?})"),
        DeleteFailure::Failed { detail } => detail.clone(),
    }
}

#[allow(clippy::cast_precision_loss)]
fn kib(bytes: u64) -> String {
    format!("{:.0} KB", bytes as f64 / 1024.0)
}
