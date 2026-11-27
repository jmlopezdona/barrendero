//! The conditions of a rule that only the disk can answer (D4 of `add-suggestion-rules`): a
//! file next to the folder and how long ago something changed in it. Only the candidates are
//! checked, never the whole tree, and whatever cannot be checked is not suggested.

use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

/// One candidate to check on disk.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Check {
    /// The folder the rule found.
    pub path: PathBuf,
    /// A file that must exist next to it.
    pub sibling: Option<String>,
    /// Nothing in it or directly inside it changed for these days.
    pub older_than_days: Option<u32>,
}

/// What the checks read from disk; a fake one in the tests.
pub trait DiskProbe {
    /// Whether something exists at `path`, without following a link.
    ///
    /// # Errors
    /// When the disk cannot say (no permission, a drive that fails).
    fn exists(&self, path: &Path) -> io::Result<bool>;
    /// The latest modification time among `dir` and the entries directly inside it, without
    /// following links.
    ///
    /// # Errors
    /// When `dir` is not a readable folder.
    fn newest_mtime(&self, dir: &Path) -> io::Result<SystemTime>;
}

/// The real disk, with `std::fs`.
#[derive(Debug, Clone, Copy, Default)]
pub struct OsProbe;

impl DiskProbe for OsProbe {
    fn exists(&self, path: &Path) -> io::Result<bool> {
        match std::fs::symlink_metadata(path) {
            Ok(_) => Ok(true),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(e) => Err(e),
        }
    }

    fn newest_mtime(&self, dir: &Path) -> io::Result<SystemTime> {
        let meta = std::fs::symlink_metadata(dir)?;
        if !meta.is_dir() {
            return Err(io::Error::new(io::ErrorKind::NotADirectory, "not a folder"));
        }
        let mut newest = meta.modified()?;
        for entry in std::fs::read_dir(dir)? {
            // `DirEntry::metadata` does not follow links.
            let modified = entry?.metadata()?.modified()?;
            newest = newest.max(modified);
        }
        Ok(newest)
    }
}

/// Changes when `path` (a file or a folder, not following a link) was last modified: for tests
/// and demos that need old folders. On Windows a folder only opens with
/// `FILE_FLAG_BACKUP_SEMANTICS`, and changing its time needs `FILE_WRITE_ATTRIBUTES`.
///
/// # Errors
/// When `path` cannot be opened or its time cannot be set.
pub fn set_modified(path: &Path, time: SystemTime) -> io::Result<()> {
    let mut options = std::fs::OpenOptions::new();
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_WRITE_ATTRIBUTES: u32 = 0x100;
        const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
        const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;
        options
            .access_mode(FILE_WRITE_ATTRIBUTES)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT);
    }
    #[cfg(not(windows))]
    options.read(true);
    options.open(path)?.set_modified(time)
}

/// Whether each check passes, in order. A check that fails to read, or that the deadline
/// leaves unchecked, does not pass.
pub fn run_checks(
    checks: &[Check],
    probe: &dyn DiskProbe,
    now: SystemTime,
    deadline: Instant,
) -> Vec<bool> {
    checks
        .iter()
        .map(|check| Instant::now() < deadline && passes(check, probe, now).unwrap_or(false))
        .collect()
}

fn passes(check: &Check, probe: &dyn DiskProbe, now: SystemTime) -> io::Result<bool> {
    if let Some(sibling) = &check.sibling {
        let Some(parent) = check.path.parent() else {
            return Ok(false);
        };
        if !probe.exists(&parent.join(sibling))? {
            return Ok(false);
        }
    }
    match check.older_than_days {
        Some(days) => {
            let newest = probe.newest_mtime(&check.path)?;
            let age = Duration::from_secs(u64::from(days) * 24 * 60 * 60);
            Ok(now.checked_sub(age).is_some_and(|limit| newest <= limit))
        }
        None => probe.exists(&check.path),
    }
}

#[cfg(test)]
mod tests {
    use std::fs::{self, File};

    use super::*;

    const DAY: Duration = Duration::from_hours(24);

    fn long_ago(dir: &Path) {
        let old = SystemTime::now() - 90 * DAY;
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_file() {
                set_modified(&path, old).unwrap();
            }
        }
        set_modified(dir, old).unwrap();
    }

    #[test]
    fn newest_time_of_the_folder_and_what_is_directly_inside() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("node_modules");
        fs::create_dir_all(dir.join("pkg")).unwrap();
        fs::write(dir.join(".package-lock.json"), "{}").unwrap();
        long_ago(&dir);
        set_modified(&dir.join("pkg"), SystemTime::now() - 90 * DAY).unwrap();
        let old = OsProbe.newest_mtime(&dir).unwrap();
        assert!(old < SystemTime::now() - 60 * DAY);

        // A recent file directly inside makes the folder recent.
        fs::write(dir.join("fresh"), "x").unwrap();
        assert!(OsProbe.newest_mtime(&dir).unwrap() > SystemTime::now() - DAY);
    }

    #[cfg(unix)]
    #[test]
    fn links_are_not_followed() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("node_modules");
        fs::create_dir(&dir).unwrap();
        let target = tmp.path().join("target-file");
        fs::write(&target, "x").unwrap();
        let link = dir.join("link");
        std::os::unix::fs::symlink(&target, &link).unwrap();
        set_modified(&dir, SystemTime::now() - 90 * DAY).unwrap();
        // The file the link points to is newer than anything in the folder.
        let future = SystemTime::now() + 30 * DAY;
        File::options()
            .write(true)
            .open(&target)
            .unwrap()
            .set_modified(future)
            .unwrap();
        let own = fs::symlink_metadata(&link).unwrap().modified().unwrap();
        assert_eq!(OsProbe.newest_mtime(&dir).unwrap(), own);
        assert!(OsProbe.exists(&link).unwrap());
    }

    #[test]
    fn a_missing_folder_is_an_error_or_absent() {
        let tmp = tempfile::tempdir().unwrap();
        let gone = tmp.path().join("gone");
        assert!(!OsProbe.exists(&gone).unwrap());
        assert!(OsProbe.newest_mtime(&gone).is_err());
    }

    #[test]
    fn real_checks_on_a_temporary_project() {
        let tmp = tempfile::tempdir().unwrap();
        let old = tmp.path().join("old");
        let fresh = tmp.path().join("fresh");
        for project in [&old, &fresh] {
            fs::create_dir_all(project.join("node_modules")).unwrap();
            fs::write(project.join("package.json"), "{}").unwrap();
        }
        long_ago(&old.join("node_modules"));
        let check = |project: &Path| Check {
            path: project.join("node_modules"),
            sibling: Some("package.json".to_owned()),
            older_than_days: Some(60),
        };
        let deadline = Instant::now() + Duration::from_secs(5);
        let results = run_checks(
            &[check(&old), check(&fresh)],
            &OsProbe,
            SystemTime::now(),
            deadline,
        );
        assert_eq!(results, [true, false]);
    }
}
