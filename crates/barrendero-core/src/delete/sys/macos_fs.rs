//! Folders opened without following links on macOS (harden-permanent-delete, D2), with `rustix`:
//! `openat(O_DIRECTORY | O_NOFOLLOW)` relative to the parent's descriptor, `fstatat` with
//! `AT_SYMLINK_NOFOLLOW`, `unlinkat` (with `AT_REMOVEDIR` for empty folders), `fstat` for the
//! volume (`st_dev`) and `fcntl(F_GETPATH)` for the real path. `rustix` gives a safe API: no
//! `unsafe` here.

use std::ffi::{CStr, OsStr};
use std::io;
use std::os::fd::OwnedFd;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use rustix::fs::{AtFlags, Dir, FileType, Mode, OFlags};
use rustix::io::Errno;

use crate::delete::{AtEntry, AtKind, NoFollowFs, Opened};

/// The real file system.
#[derive(Debug, Clone, Copy, Default)]
pub struct OsDeleteFs;

const DIR_FLAGS: OFlags = OFlags::RDONLY
    .union(OFlags::DIRECTORY)
    .union(OFlags::CLOEXEC);

fn kind_of(file_type: FileType) -> Option<AtKind> {
    match file_type {
        FileType::Directory => Some(AtKind::Dir),
        FileType::Symlink => Some(AtKind::Link),
        FileType::Unknown => None,
        _ => Some(AtKind::File),
    }
}

fn os_str(name: &CStr) -> &OsStr {
    OsStr::from_bytes(name.to_bytes())
}

impl NoFollowFs for OsDeleteFs {
    type Dir = OwnedFd;

    fn open_dir(&self, path: &Path) -> io::Result<OwnedFd> {
        Ok(rustix::fs::open(path, DIR_FLAGS, Mode::empty())?)
    }

    fn open_dir_at(&self, dir: &OwnedFd, name: &OsStr) -> io::Result<Opened<OwnedFd>> {
        match rustix::fs::openat(dir, name, DIR_FLAGS | OFlags::NOFOLLOW, Mode::empty()) {
            Ok(fd) => Ok(Opened::Dir(fd)),
            // `ELOOP`: a link (`O_NOFOLLOW`); `ENOTDIR`: not a folder.
            Err(Errno::LOOP | Errno::NOTDIR) => match self.kind_at(dir, name)? {
                AtKind::Link => Ok(Opened::Link),
                AtKind::File | AtKind::Mount => Ok(Opened::NotADir),
                // A folder again: it changed while it was opened. Left alone.
                AtKind::Dir => Err(io::Error::other("changed while it was opened")),
            },
            Err(error) => Err(error.into()),
        }
    }

    fn kind_at(&self, dir: &OwnedFd, name: &OsStr) -> io::Result<AtKind> {
        let stat = rustix::fs::statat(dir, name, AtFlags::SYMLINK_NOFOLLOW)?;
        Ok(kind_of(FileType::from_raw_mode(stat.st_mode)).unwrap_or(AtKind::File))
    }

    fn list(&self, dir: &OwnedFd, out: &mut Vec<AtEntry>) -> io::Result<()> {
        for entry in Dir::read_from(dir)? {
            let entry = entry?;
            let name = os_str(entry.file_name());
            if name == "." || name == ".." {
                continue;
            }
            let kind = match kind_of(entry.file_type()) {
                Some(kind) => kind,
                // The listing does not say (some file systems): ask, without following.
                None => match self.kind_at(dir, name) {
                    Ok(kind) => kind,
                    Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
                    Err(error) => return Err(error),
                },
            };
            out.push(AtEntry {
                name: name.to_owned(),
                kind,
            });
        }
        Ok(())
    }

    fn remove_file_at(&self, dir: &OwnedFd, name: &OsStr) -> io::Result<()> {
        Ok(rustix::fs::unlinkat(dir, name, AtFlags::empty())?)
    }

    fn remove_dir_at(&self, dir: &OwnedFd, name: &OsStr) -> io::Result<()> {
        Ok(rustix::fs::unlinkat(dir, name, AtFlags::REMOVEDIR)?)
    }

    fn remove_link_at(&self, dir: &OwnedFd, name: &OsStr) -> io::Result<()> {
        // `unlinkat` without `AT_REMOVEDIR` removes the link itself, never what it points to.
        Ok(rustix::fs::unlinkat(dir, name, AtFlags::empty())?)
    }

    fn volume(&self, dir: &OwnedFd) -> io::Result<u64> {
        Ok(u64::from(rustix::fs::fstat(dir)?.st_dev.cast_unsigned()))
    }

    fn real_path(&self, dir: &OwnedFd) -> io::Result<PathBuf> {
        let path = rustix::fs::getpath(dir)?;
        Ok(PathBuf::from(os_str(&path)))
    }
}
