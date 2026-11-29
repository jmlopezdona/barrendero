//! A file system in memory for the tests of deleting (harden-permanent-delete, D6). It
//! implements [`NoFollowFs`] like the real ones (handles that keep pointing to the same folder
//! when it is moved, links that are only followed when opening by path) and the scanner's
//! [`DirSource`], and it can replace a folder by a link **right after another one is listed**:
//! the race of CVE-2022-21658 at the exact moment that matters.

use std::collections::BTreeMap;
use std::ffi::{OsStr, OsString};
use std::io;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

use super::{AtEntry, AtKind, NoFollowFs, Opened};
use crate::scanner::{DirSource, EntryKind, RawEntry};

type Id = usize;

#[derive(Debug)]
enum Kind {
    Dir {
        children: BTreeMap<OsString, Id>,
        volume: u64,
    },
    File {
        bytes: u64,
    },
    Link {
        target: PathBuf,
    },
    /// A Windows volume mount point.
    Mount,
}

#[derive(Debug)]
struct Node {
    name: OsString,
    /// `None` once it is no longer in any folder.
    parent: Option<Id>,
    kind: Kind,
}

/// «After listing `listed`, replace its entry `name` by a link to `target`.»
#[derive(Debug)]
struct Hook {
    listed: PathBuf,
    name: OsString,
    target: PathBuf,
}

#[derive(Debug, Default)]
struct State {
    nodes: Vec<Node>,
    hooks: Vec<Hook>,
    /// Removing these paths fails with «permission denied».
    stuck: Vec<PathBuf>,
}

/// A file system in memory. Every path is absolute; the root `/` is on volume 1.
#[derive(Debug)]
pub struct FakeFs {
    state: Mutex<State>,
}

const ROOT: Id = 0;

fn not_found() -> io::Error {
    io::Error::from(io::ErrorKind::NotFound)
}

fn names(path: &Path) -> Vec<OsString> {
    path.components()
        .filter_map(|c| match c {
            Component::Normal(name) => Some(name.to_owned()),
            _ => None,
        })
        .collect()
}

impl State {
    fn children(&self, dir: Id) -> io::Result<&BTreeMap<OsString, Id>> {
        match &self.nodes[dir].kind {
            Kind::Dir { children, .. } => Ok(children),
            _ => Err(io::Error::from(io::ErrorKind::NotADirectory)),
        }
    }

    fn children_mut(&mut self, dir: Id) -> &mut BTreeMap<OsString, Id> {
        match &mut self.nodes[dir].kind {
            Kind::Dir { children, .. } => children,
            _ => panic!("not a folder"),
        }
    }

    fn child(&self, dir: Id, name: &OsStr) -> io::Result<Id> {
        self.children(dir)?.get(name).copied().ok_or_else(not_found)
    }

    /// The node at `path`, following links on the way (and the last one too if `follow`).
    fn resolve(&self, path: &Path, follow: bool) -> io::Result<Id> {
        let mut pending: Vec<OsString> = names(path).into_iter().rev().collect();
        let mut current = ROOT;
        let mut hops = 0;
        while let Some(name) = pending.pop() {
            let next = self.child(current, &name)?;
            match &self.nodes[next].kind {
                Kind::Link { target } if follow || !pending.is_empty() => {
                    hops += 1;
                    if hops > 40 {
                        return Err(io::Error::other("too many links"));
                    }
                    pending.extend(names(target).into_iter().rev());
                    current = ROOT;
                }
                _ => current = next,
            }
        }
        Ok(current)
    }

    fn path_of(&self, node: Id) -> PathBuf {
        let mut parts = Vec::new();
        let mut current = Some(node);
        while let Some(id) = current {
            if id != ROOT {
                parts.push(self.nodes[id].name.clone());
            }
            current = self.nodes[id].parent;
        }
        let mut path = PathBuf::from("/");
        path.extend(parts.iter().rev());
        path
    }

    fn volume_of(&self, dir: Id) -> u64 {
        match self.nodes[dir].kind {
            Kind::Dir { volume, .. } => volume,
            _ => 0,
        }
    }

    fn add(&mut self, parent: Id, name: &OsStr, kind: Kind) -> Id {
        let id = self.nodes.len();
        self.nodes.push(Node {
            name: name.to_owned(),
            parent: Some(parent),
            kind,
        });
        self.children_mut(parent).insert(name.to_owned(), id);
        id
    }

    /// The folder at `path`, created with its parents if missing (on the volume of its parent).
    fn make_dir(&mut self, path: &Path) -> Id {
        let mut current = ROOT;
        for name in names(path) {
            current = if let Ok(id) = self.child(current, &name) {
                id
            } else {
                let volume = self.volume_of(current);
                self.add(
                    current,
                    &name,
                    Kind::Dir {
                        children: BTreeMap::new(),
                        volume,
                    },
                )
            };
        }
        current
    }

    fn detach(&mut self, parent: Id, name: &OsStr) -> Option<Id> {
        let id = self.children_mut(parent).remove(name)?;
        self.nodes[id].parent = None;
        Some(id)
    }

    /// Moves `name` of `parent` to `/apartado/<n>` and puts a link to `target` in its place, as
    /// `mv x elsewhere && ln -s target x` would.
    fn swap_for_link(&mut self, parent: Id, name: &OsStr, target: &Path) {
        if let Some(id) = self.detach(parent, name) {
            let aside = self.make_dir(Path::new("/apartado"));
            let new_name = OsString::from(format!("{}", self.nodes.len()));
            self.nodes[id].name.clone_from(&new_name);
            self.nodes[id].parent = Some(aside);
            self.children_mut(aside).insert(new_name, id);
        }
        self.add(
            parent,
            name,
            Kind::Link {
                target: target.to_path_buf(),
            },
        );
    }

    fn check_stuck(&self, dir: Id, name: &OsStr) -> io::Result<()> {
        let path = self.path_of(dir).join(name);
        if self.stuck.contains(&path) {
            Err(io::Error::from(io::ErrorKind::PermissionDenied))
        } else {
            Ok(())
        }
    }
}

impl FakeFs {
    pub fn new() -> Self {
        let root = Node {
            name: OsString::new(),
            parent: None,
            kind: Kind::Dir {
                children: BTreeMap::new(),
                volume: 1,
            },
        };
        Self {
            state: Mutex::new(State {
                nodes: vec![root],
                ..State::default()
            }),
        }
    }

    fn state(&self) -> std::sync::MutexGuard<'_, State> {
        self.state.lock().unwrap()
    }

    /// A folder that is the root of another volume.
    pub fn volume(&self, path: &str, volume: u64) -> &Self {
        let mut state = self.state();
        let id = state.make_dir(Path::new(path));
        if let Kind::Dir { volume: v, .. } = &mut state.nodes[id].kind {
            *v = volume;
        }
        drop(state);
        self
    }

    /// A file of `bytes` (and its folders).
    pub fn file(&self, path: &str, bytes: u64) -> &Self {
        let path = Path::new(path);
        let mut state = self.state();
        let parent = state.make_dir(path.parent().unwrap());
        state.add(parent, path.file_name().unwrap(), Kind::File { bytes });
        drop(state);
        self
    }

    /// A link at `path` to `target`.
    pub fn link(&self, path: &str, target: &str) -> &Self {
        let path = Path::new(path);
        let mut state = self.state();
        let parent = state.make_dir(path.parent().unwrap());
        state.add(
            parent,
            path.file_name().unwrap(),
            Kind::Link {
                target: PathBuf::from(target),
            },
        );
        drop(state);
        self
    }

    /// A Windows volume mount point at `path`.
    pub fn mount(&self, path: &str) -> &Self {
        let path = Path::new(path);
        let mut state = self.state();
        let parent = state.make_dir(path.parent().unwrap());
        state.add(parent, path.file_name().unwrap(), Kind::Mount);
        drop(state);
        self
    }

    /// Removing `path` fails with «permission denied».
    pub fn stuck(&self, path: &str) -> &Self {
        self.state().stuck.push(PathBuf::from(path));
        self
    }

    /// Right after `listed` is listed, its entry `name` is moved away and a link to `target`
    /// takes its place (once).
    pub fn swap_after_listing(&self, listed: &str, name: &str, target: &str) -> &Self {
        self.state().hooks.push(Hook {
            listed: PathBuf::from(listed),
            name: OsString::from(name),
            target: PathBuf::from(target),
        });
        self
    }

    /// Now: the folder at `path` is moved away and a link to `target` takes its place.
    pub fn swap_now(&self, path: &str, target: &str) {
        let path = Path::new(path);
        let mut state = self.state();
        let parent = state.resolve(path.parent().unwrap(), true).unwrap();
        state.swap_for_link(parent, path.file_name().unwrap(), Path::new(target));
    }

    /// Whether something is at `path` (a final link is not followed).
    pub fn exists(&self, path: &str) -> bool {
        self.state().resolve(Path::new(path), false).is_ok()
    }

    /// How many files are under the folder at `path` (0 if it is not one).
    pub fn files_under(&self, path: &str) -> usize {
        let state = self.state();
        let Ok(root) = state.resolve(Path::new(path), true) else {
            return 0;
        };
        let mut stack = vec![root];
        let mut files = 0;
        while let Some(id) = stack.pop() {
            match &state.nodes[id].kind {
                Kind::Dir { children, .. } => stack.extend(children.values()),
                Kind::File { .. } => files += 1,
                _ => {}
            }
        }
        files
    }
}

impl NoFollowFs for FakeFs {
    type Dir = Id;

    fn open_dir(&self, path: &Path) -> io::Result<Id> {
        let state = self.state();
        let id = state.resolve(path, true)?;
        state.children(id)?;
        Ok(id)
    }

    fn open_dir_at(&self, dir: &Id, name: &OsStr) -> io::Result<Opened<Id>> {
        let state = self.state();
        let id = state.child(*dir, name)?;
        Ok(match state.nodes[id].kind {
            Kind::Dir { .. } => Opened::Dir(id),
            Kind::Link { .. } => Opened::Link,
            Kind::Mount => Opened::Mount,
            Kind::File { .. } => Opened::NotADir,
        })
    }

    fn kind_at(&self, dir: &Id, name: &OsStr) -> io::Result<AtKind> {
        let state = self.state();
        let id = state.child(*dir, name)?;
        Ok(match state.nodes[id].kind {
            Kind::Dir { .. } => AtKind::Dir,
            Kind::Link { .. } => AtKind::Link,
            Kind::Mount => AtKind::Mount,
            Kind::File { .. } => AtKind::File,
        })
    }

    fn list(&self, dir: &Id, out: &mut Vec<AtEntry>) -> io::Result<()> {
        let mut state = self.state();
        for (name, &id) in state.children(*dir)? {
            let kind = match state.nodes[id].kind {
                Kind::Dir { .. } => AtKind::Dir,
                Kind::Link { .. } => AtKind::Link,
                Kind::Mount => AtKind::Mount,
                Kind::File { .. } => AtKind::File,
            };
            out.push(AtEntry {
                name: name.clone(),
                kind,
            });
        }
        let path = state.path_of(*dir);
        if let Some(index) = state.hooks.iter().position(|h| h.listed == path) {
            let hook = state.hooks.remove(index);
            state.swap_for_link(*dir, &hook.name, &hook.target);
        }
        Ok(())
    }

    fn remove_file_at(&self, dir: &Id, name: &OsStr) -> io::Result<()> {
        let mut state = self.state();
        let id = state.child(*dir, name)?;
        state.check_stuck(*dir, name)?;
        match state.nodes[id].kind {
            Kind::File { .. } | Kind::Link { .. } => {
                state.detach(*dir, name);
                Ok(())
            }
            // `unlink` of a folder.
            _ => Err(io::Error::from(io::ErrorKind::PermissionDenied)),
        }
    }

    fn remove_dir_at(&self, dir: &Id, name: &OsStr) -> io::Result<()> {
        let mut state = self.state();
        let id = state.child(*dir, name)?;
        state.check_stuck(*dir, name)?;
        match &state.nodes[id].kind {
            Kind::Dir { children, .. } if children.is_empty() => {
                state.detach(*dir, name);
                Ok(())
            }
            Kind::Dir { .. } => Err(io::Error::from(io::ErrorKind::DirectoryNotEmpty)),
            _ => Err(io::Error::from(io::ErrorKind::NotADirectory)),
        }
    }

    fn remove_link_at(&self, dir: &Id, name: &OsStr) -> io::Result<()> {
        self.remove_file_at(dir, name)
    }

    fn volume(&self, dir: &Id) -> io::Result<u64> {
        Ok(self.state().volume_of(*dir))
    }

    fn real_path(&self, dir: &Id) -> io::Result<PathBuf> {
        Ok(self.state().path_of(*dir))
    }
}

impl DirSource for FakeFs {
    fn dir_volume(&self, path: &Path) -> io::Result<u64> {
        let state = self.state();
        let id = state.resolve(path, false)?;
        state.children(id)?;
        Ok(state.volume_of(id))
    }

    fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()> {
        let state = self.state();
        let dir = state.resolve(path, true)?;
        for (name, &id) in state.children(dir)? {
            let (kind, disk_bytes, volume) = match state.nodes[id].kind {
                Kind::Dir { volume, .. } => (EntryKind::Dir, 0, Some(volume)),
                Kind::File { bytes } => (EntryKind::File, bytes, None),
                Kind::Link { .. } | Kind::Mount => (EntryKind::Link, 0, None),
            };
            entries.push(RawEntry {
                name: name.clone(),
                kind,
                disk_bytes,
                volume,
                file_id: None,
            });
        }
        Ok(())
    }
}
