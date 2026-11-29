//! The file of a saved scan (add-scan-cache, design D1):
//!
//! ```text
//! "BZSCAN\0\0"  8 bytes
//! u32 LE        format version
//! u32 LE        header length
//! header        postcard(SavedMeta)
//! body          zstd(postcard(SavedNode)…), the tree in preorder
//! ```
//!
//! The body never carries totals: reading it rebuilds the tree with [`TreeBuilder`], which adds
//! them up again. A damaged or tampered file can give a wrong tree, but never an inconsistent one.

use std::io::{self, Read};
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::tree::{Flags, NodeId, Tree, TreeBuilder};

/// The first bytes of every saved scan.
pub const MAGIC: [u8; 8] = *b"BZSCAN\0\0";

/// The version of the format: 2 since add-folder-rescan, which added
/// [`SavedMeta::expected_used`]. Version 1 is still read (the body is the same); a file of any
/// other version is ignored (it is scanned again).
pub const FORMAT_VERSION: u32 = 2;

/// The version of add-scan-cache, read without the expected space in use.
const FORMAT_V1: u32 = 1;

/// The header is small (a key, a path and a few numbers); anything bigger is damaged.
const MAX_HEADER: u32 = 64 * 1024;

/// The most one node can take in the body (harden-ai-explain D6): its fixed fields in `postcard`
/// (at most 24 bytes) and a name of up to 1 020 bytes of UTF-8 (255 UTF-16 units on NTFS, 255
/// bytes on APFS), with room to spare.
pub(crate) const MAX_BODY_BYTES_PER_NODE: u64 = 1_100;

/// The body of a scan with few nodes may take this much, whatever their number.
pub(crate) const MIN_BODY_LIMIT: u64 = 64 * 1024;

/// The longest body `nodes` nodes can have: a longer one is damaged, before decompressing it.
fn body_limit(nodes: u32) -> u64 {
    (u64::from(nodes) * MAX_BODY_BYTES_PER_NODE).max(MIN_BODY_LIMIT)
}

/// What a saved scan says about itself, readable without the tree.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedMeta {
    /// The volume it belongs to: `uuid:…` or `mount:…` ([`crate::drives::Drive::volume_key`]).
    pub volume_key: String,
    /// The folder that was scanned, when it was saved.
    pub root_path: String,
    /// When the scan ended, in milliseconds since 1970. Deletions do not change it.
    pub scanned_at: u64,
    pub complete: bool,
    /// Totals of the root, checked against the rebuilt tree.
    pub bytes: u64,
    pub files: u32,
    pub dirs: u32,
    pub nodes: u32,
    /// Length of the body before compression.
    pub body_len: u64,
    /// The space the OS should report in use on the drive if nothing changed outside
    /// Barrendero (RF-SYN-2; add-folder-rescan, D4). `None` for a file of version 1, or when the
    /// drive did not report its space.
    pub expected_used: Option<u64>,
}

/// The header of version 1 (add-scan-cache): [`SavedMeta`] without `expected_used`. `postcard`
/// does not describe itself, so it is read with its own shape.
#[derive(Debug, Serialize, Deserialize)]
struct SavedMetaV1 {
    volume_key: String,
    root_path: String,
    scanned_at: u64,
    complete: bool,
    bytes: u64,
    files: u32,
    dirs: u32,
    nodes: u32,
    body_len: u64,
}

impl From<SavedMetaV1> for SavedMeta {
    fn from(v1: SavedMetaV1) -> Self {
        Self {
            volume_key: v1.volume_key,
            root_path: v1.root_path,
            scanned_at: v1.scanned_at,
            complete: v1.complete,
            bytes: v1.bytes,
            files: v1.files,
            dirs: v1.dirs,
            nodes: v1.nodes,
            body_len: v1.body_len,
            expected_used: None,
        }
    }
}

/// One node of the body. `parent_delta` is how many nodes back its parent is (0 for the root).
#[derive(Debug, Serialize, Deserialize)]
struct SavedNode<'a> {
    parent_delta: u32,
    #[serde(borrow)]
    name: &'a str,
    flags: u8,
    own_bytes: u64,
    own_files: u32,
}

/// Why a saved scan cannot be used.
#[derive(Debug)]
pub enum CacheError {
    /// There is no saved scan for that volume.
    NotFound,
    /// Saved by another version of the format: treated as no saved scan.
    OtherVersion,
    /// Truncated, corrupted or inconsistent: what did not check out, for the logs.
    Damaged(&'static str),
    Io(io::Error),
}

impl From<io::Error> for CacheError {
    fn from(error: io::Error) -> Self {
        match error.kind() {
            io::ErrorKind::NotFound => Self::NotFound,
            io::ErrorKind::UnexpectedEof | io::ErrorKind::InvalidData => Self::Damaged("truncated"),
            _ => Self::Io(error),
        }
    }
}

/// A tree encoded for saving, before compression. Encoding reads the tree (it is done while the
/// tree cannot change); compressing and writing need only this (design D4).
#[derive(Debug, Clone)]
pub struct Encoded {
    pub meta: SavedMeta,
    body: Vec<u8>,
}

impl Encoded {
    /// The whole file: header and compressed body.
    ///
    /// # Errors
    ///
    /// If compression fails.
    pub fn to_file_bytes(&self) -> io::Result<Vec<u8>> {
        let header = postcard::to_stdvec(&self.meta).map_err(io::Error::other)?;
        let body = zstd::stream::encode_all(self.body.as_slice(), 3)?;
        let mut bytes = Vec::with_capacity(16 + header.len() + body.len());
        bytes.extend_from_slice(&MAGIC);
        bytes.extend_from_slice(&FORMAT_VERSION.to_le_bytes());
        let header_len = u32::try_from(header.len()).map_err(io::Error::other)?;
        bytes.extend_from_slice(&header_len.to_le_bytes());
        bytes.extend_from_slice(&header);
        bytes.extend_from_slice(&body);
        Ok(bytes)
    }
}

/// Encodes `tree` in preorder from its root, leaving out what was removed by a deletion, with
/// the space the drive should have in use (`expected_used`, add-folder-rescan).
///
/// # Panics
///
/// Never in practice: postcard only fails to write into a `Vec` when out of memory.
pub fn encode(
    tree: &Tree,
    volume_key: &str,
    scanned_at: u64,
    expected_used: Option<u64>,
) -> Encoded {
    let mut body = Vec::with_capacity(tree.len() * 24);
    let mut stack: Vec<(NodeId, u32)> = vec![(tree.root(), 0)];
    let mut count: u32 = 0;
    while let Some((id, parent)) = stack.pop() {
        let index = count;
        count += 1;
        let info = tree.node(id);
        let node = SavedNode {
            parent_delta: if id == tree.root() { 0 } else { index - parent },
            // The root is named after the whole path; it is given again when reading.
            name: if id == tree.root() { "" } else { info.name },
            flags: info.flags.bits() & Flags::SAVED.bits(),
            own_bytes: info.own_bytes,
            own_files: info.own_files,
        };
        body = postcard::to_extend(&node, body).expect("encoding into a Vec never fails");
        stack.extend(tree.children(id).map(|child| (child, index)));
    }
    let root = tree.node(tree.root());
    Encoded {
        meta: SavedMeta {
            volume_key: volume_key.to_owned(),
            root_path: tree.root_path().to_string_lossy().into_owned(),
            scanned_at,
            complete: tree.is_complete(),
            bytes: root.total_bytes,
            files: root.files,
            dirs: root.dirs,
            nodes: count,
            body_len: body.len() as u64,
            expected_used,
        },
        body,
    }
}

/// The fixed part before the header: magic, version and header length.
pub(crate) const PREFIX: usize = 16;

/// The header length and the version of the format, after checking the magic and the version
/// of the first [`PREFIX`] bytes.
pub(crate) fn header_len(prefix: &[u8]) -> Result<(usize, u32), CacheError> {
    if prefix.len() < PREFIX || prefix[..8] != MAGIC {
        return Err(CacheError::Damaged("prefix"));
    }
    let version = u32::from_le_bytes(prefix[8..12].try_into().expect("4 bytes"));
    if version != FORMAT_VERSION && version != FORMAT_V1 {
        return Err(CacheError::OtherVersion);
    }
    let len = u32::from_le_bytes(prefix[12..16].try_into().expect("4 bytes"));
    if len > MAX_HEADER {
        return Err(CacheError::Damaged("header length"));
    }
    Ok((len as usize, version))
}

/// The header of a file of `version` (one [`header_len`] accepted).
pub(crate) fn parse_meta(header: &[u8], version: u32) -> Result<SavedMeta, CacheError> {
    let damaged = |_| CacheError::Damaged("header");
    if version == FORMAT_V1 {
        postcard::from_bytes::<SavedMetaV1>(header)
            .map(SavedMeta::from)
            .map_err(damaged)
    } else {
        postcard::from_bytes(header).map_err(damaged)
    }
}

/// Reads only the header of a saved scan.
///
/// # Errors
///
/// [`CacheError::OtherVersion`] or [`CacheError::Damaged`].
pub fn read_meta(bytes: &[u8]) -> Result<SavedMeta, CacheError> {
    let (len, version) = header_len(bytes)?;
    let header = bytes
        .get(PREFIX..PREFIX + len)
        .ok_or(CacheError::Damaged("header"))?;
    parse_meta(header, version)
}

/// Rebuilds the tree of a saved scan, rooted at `root_path` (where the drive is mounted now).
///
/// # Errors
///
/// [`CacheError::OtherVersion`] for another version of the format, [`CacheError::Damaged`] for
/// anything that does not check out.
pub fn decode(bytes: &[u8], root_path: &Path) -> Result<(SavedMeta, Tree), CacheError> {
    let (len, version) = header_len(bytes)?;
    let header = bytes
        .get(PREFIX..PREFIX + len)
        .ok_or(CacheError::Damaged("header"))?;
    let meta = parse_meta(header, version)?;
    // A body longer than its nodes can take is damaged: it is not decompressed, so a forged
    // length cannot make it allocate or read gigabytes (harden-ai-explain D6).
    if meta.body_len > body_limit(meta.nodes) {
        return Err(CacheError::Damaged("body length"));
    }
    let body = decompress(&bytes[PREFIX + len..], meta.body_len)?;
    let tree = rebuild(&meta, &body, root_path).map_err(CacheError::Damaged)?;
    Ok((meta, tree))
}

/// The body, exactly `len` bytes once decompressed (never more: a damaged length cannot make it
/// allocate without bound).
fn decompress(compressed: &[u8], len: u64) -> Result<Vec<u8>, CacheError> {
    let decoder =
        zstd::stream::Decoder::new(compressed).map_err(|_| CacheError::Damaged("compression"))?;
    let mut body = Vec::with_capacity(usize::try_from(len.min(64 << 20)).unwrap_or(0));
    decoder
        .take(len.saturating_add(1))
        .read_to_end(&mut body)
        .map_err(|_| CacheError::Damaged("compression"))?;
    if body.len() as u64 == len {
        Ok(body)
    } else {
        Err(CacheError::Damaged("body length"))
    }
}

/// The characters a name can never hold on this system: its path separators (a name holding one
/// would point somewhere else once joined into a path) and NUL. A backslash is a separator only
/// on Windows; on macOS it is an ordinary character (`ListSync\Business1` in the logs of
/// `OneDrive`).
#[cfg(windows)]
const FORBIDDEN: [char; 3] = ['/', '\\', '\0'];
#[cfg(not(windows))]
const FORBIDDEN: [char; 2] = ['/', '\0'];

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        && u16::try_from(name.len()).is_ok()
        && !name.contains(FORBIDDEN)
}

/// `None` as soon as anything does not check out.
/// The tree, or what does not check out.
fn rebuild(meta: &SavedMeta, body: &[u8], root_path: &Path) -> Result<Tree, &'static str> {
    let count = meta.nodes as usize;
    if count == 0 || meta.nodes == u32::MAX {
        return Err("node count");
    }
    let mut builder = TreeBuilder::new(root_path);
    builder.reserve(count.min(body.len() / 4), body.len().min(64 << 20));
    // Whether each node is a large file, to refuse children under one.
    let mut is_file: Vec<bool> = Vec::with_capacity(count.min(body.len() / 4));
    let (mut bytes, mut files) = (0u64, 0u64);
    let mut rest = body;
    for index in 0..count {
        let (node, after) =
            postcard::take_from_bytes::<SavedNode>(rest).map_err(|_| "node encoding")?;
        rest = after;
        let flags = Flags::from_saved(node.flags).ok_or("unknown flags")?;
        let file = flags.contains(Flags::FILE);
        if file && node.own_files != 1 {
            return Err("large file with other than one file");
        }
        bytes = bytes.checked_add(node.own_bytes).ok_or("bytes overflow")?;
        files += u64::from(node.own_files);
        if files > u64::from(u32::MAX) {
            return Err("files overflow");
        }
        if index == 0 {
            if node.parent_delta != 0 || !node.name.is_empty() || file {
                return Err("root");
            }
            builder.set_saved_root(flags, node.own_bytes, node.own_files);
        } else {
            let delta = node.parent_delta as usize;
            if delta == 0 || delta > index {
                return Err("parent out of range");
            }
            if !valid_name(node.name) {
                return Err("name");
            }
            let parent = index - delta;
            if is_file[parent] {
                return Err("child of a large file");
            }
            builder.add_saved(
                NodeId::from_index(parent),
                node.name,
                flags,
                node.own_bytes,
                node.own_files,
            );
        }
        is_file.push(file);
    }
    if !rest.is_empty() {
        return Err("bytes after the last node");
    }
    let tree = builder.finish(meta.complete);
    let root = tree.node(tree.root());
    if root.total_bytes != meta.bytes {
        return Err("total bytes");
    }
    if root.files != meta.files {
        return Err("total files");
    }
    if root.dirs != meta.dirs {
        return Err("total folders");
    }
    Ok(tree)
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;
    use std::path::PathBuf;

    use super::*;
    use crate::tree::UnreadableReason;

    fn os(name: &str) -> &OsStr {
        OsStr::new(name)
    }

    /// `/r` with `a` (loose files, `big.mov` 5 GB, `deep/x`), `b` unreadable and loose files at
    /// the root.
    fn sample() -> Tree {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let root = b.root();
        b.add_loose(root, 7, 2);
        let a = b.add_dir(root, os("a"));
        b.add_loose(a, 100, 3);
        b.add_file(a, os("big.mov"), 5_000_000_000);
        let deep = b.add_dir(a, os("deep"));
        let x = b.add_dir(deep, os("x"));
        b.add_loose(x, 40, 1);
        let unreadable = b.add_dir(root, os("b"));
        b.mark_unreadable(unreadable);
        b.finish(true)
    }

    fn find(tree: &Tree, path: &str) -> NodeId {
        tree.find_path(&PathBuf::from(path)).unwrap()
    }

    type Row = (PathBuf, u64, u64, u32, u32, bool, Option<UnreadableReason>);

    fn snapshot(tree: &Tree) -> Vec<Row> {
        let mut out = Vec::new();
        let mut stack = vec![tree.root()];
        while let Some(id) = stack.pop() {
            let n = tree.node(id);
            out.push((
                tree.path(id),
                n.total_bytes,
                n.own_bytes,
                n.files,
                n.dirs,
                n.flags.contains(Flags::FILE),
                n.flags.unreadable_reason(),
            ));
            stack.extend(tree.children(id));
        }
        out.sort();
        out
    }

    fn round_trip(tree: &Tree) -> (SavedMeta, Tree) {
        let file = encode(tree, "uuid:X", 1_700_000_000_000, None)
            .to_file_bytes()
            .unwrap();
        decode(&file, tree.root_path()).unwrap()
    }

    #[test]
    fn round_trip_keeps_sizes_files_and_flags() {
        let tree = sample();
        let (meta, back) = round_trip(&tree);
        assert_eq!(snapshot(&back), snapshot(&tree));
        assert_eq!(meta.volume_key, "uuid:X");
        assert_eq!(meta.scanned_at, 1_700_000_000_000);
        assert_eq!(meta.nodes, 6);
        assert!(back.is_complete());
        assert_eq!(back.unreadable().len(), 1);
        assert_eq!(back.generation(), 0);
        // Largest first, as after a scan.
        let names: Vec<&str> = back.children(back.root()).map(|c| back.name(c)).collect();
        assert_eq!(names, ["a", "b"]);
    }

    #[test]
    fn partial_scan_stays_partial() {
        let mut b = TreeBuilder::new(Path::new("C:\\"));
        let root = b.root();
        b.add_loose(root, 1, 1);
        let tree = b.finish(false);
        let (meta, back) = round_trip(&tree);
        assert!(!meta.complete);
        assert!(!back.is_complete());
    }

    #[test]
    fn removed_nodes_are_not_saved_and_restored_ones_are() {
        let mut tree = sample();
        let a = find(&tree, "/r/a");
        tree.remove(a).unwrap();
        let (meta, back) = round_trip(&tree);
        assert_eq!(snapshot(&back), snapshot(&tree));
        assert_eq!(meta.nodes, 2);
        assert!(back.find_path(Path::new("/r/a")).is_none());
        assert_eq!(back.total_bytes(back.root()), 7);

        tree.restore(a, &[]).unwrap();
        let (_, back) = round_trip(&tree);
        assert_eq!(snapshot(&back), snapshot(&tree));
    }

    #[test]
    fn lossy_names_stay_lossy() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let root = b.root();
        #[cfg(unix)]
        let name = {
            use std::os::unix::ffi::OsStrExt;
            OsStr::from_bytes(b"caf\xe9")
        };
        #[cfg(windows)]
        let name = {
            use std::os::windows::ffi::OsStringExt;
            &std::ffi::OsString::from_wide(&[0x63, 0xD800])
        };
        let dir = b.add_dir(root, name);
        b.add_loose(dir, 1, 1);
        let tree = b.finish(true);
        let (_, back) = round_trip(&tree);
        let child = back.children(back.root()).next().unwrap();
        assert!(back.flags(child).contains(Flags::LOSSY_NAME));
        assert_eq!(back.name(child), tree.name(child));
    }

    /// Found on a real Mac (`~/Library/Logs/OneDrive/ListSync\Business1`): every saved scan of
    /// the boot drive was refused as damaged.
    #[cfg(not(windows))]
    #[test]
    fn a_backslash_is_an_ordinary_character_on_macos() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let root = b.root();
        let dir = b.add_dir(root, os("ListSync\\Business1"));
        b.add_loose(dir, 10, 1);
        let tree = b.finish(true);
        let (_, back) = round_trip(&tree);
        assert_eq!(snapshot(&back), snapshot(&tree));
        assert!(
            back.find_path(Path::new("/r/ListSync\\Business1"))
                .is_some()
        );
    }

    #[cfg(windows)]
    #[test]
    fn a_backslash_is_a_separator_on_windows() {
        let file = forged(
            &meta(2, 5, 0, 1),
            &[node(0, "", 0, 0), node(1, "a\\..\\b", 0, 5)],
        );
        assert!(matches!(
            decode(&file, Path::new("C:\\r")),
            Err(CacheError::Damaged("name"))
        ));
    }

    #[test]
    fn a_new_root_path_is_used() {
        let tree = sample();
        let file = encode(&tree, "uuid:X", 1, None).to_file_bytes().unwrap();
        let (meta, back) = decode(&file, Path::new("/Volumes/Otro")).unwrap();
        assert_eq!(meta.root_path, "/r");
        assert_eq!(back.root_path(), Path::new("/Volumes/Otro"));
        assert!(
            back.find_path(Path::new("/Volumes/Otro/a/deep/x"))
                .is_some()
        );
    }

    #[test]
    fn meta_is_read_without_the_body() {
        let file = encode(&sample(), "mount:/Volumes/Backups", 5, None)
            .to_file_bytes()
            .unwrap();
        let header_end = PREFIX + header_len(&file).unwrap().0;
        let meta = read_meta(&file[..header_end]).unwrap();
        assert_eq!(meta.volume_key, "mount:/Volumes/Backups");
        assert_eq!(meta.bytes, 5_000_000_147);
    }

    #[test]
    fn every_truncation_is_damaged_never_a_panic() {
        let file = encode(&sample(), "uuid:X", 1, None)
            .to_file_bytes()
            .unwrap();
        for len in 0..file.len() {
            let result = decode(&file[..len], Path::new("/r"));
            assert!(
                matches!(result, Err(CacheError::Damaged(_))),
                "truncated at {len}: {result:?}"
            );
        }
    }

    #[test]
    fn the_expected_space_in_use_round_trips() {
        for expected in [Some(300_000_000_000), None] {
            let file = encode(&sample(), "uuid:X", 1, expected)
                .to_file_bytes()
                .unwrap();
            assert_eq!(file[8..12], FORMAT_VERSION.to_le_bytes());
            let (meta, _) = decode(&file, Path::new("/r")).unwrap();
            assert_eq!(meta.expected_used, expected);
            assert_eq!(read_meta(&file).unwrap().expected_used, expected);
        }
    }

    /// The file add-scan-cache wrote for `tree`: version 1 and its header without
    /// `expected_used`.
    fn version_1_file(tree: &Tree) -> Vec<u8> {
        let encoded = encode(tree, "uuid:X", 1_700_000_000_000, Some(1));
        let meta = &encoded.meta;
        let v1 = SavedMetaV1 {
            volume_key: meta.volume_key.clone(),
            root_path: meta.root_path.clone(),
            scanned_at: meta.scanned_at,
            complete: meta.complete,
            bytes: meta.bytes,
            files: meta.files,
            dirs: meta.dirs,
            nodes: meta.nodes,
            body_len: meta.body_len,
        };
        let header = postcard::to_stdvec(&v1).unwrap();
        let v2 = encoded.to_file_bytes().unwrap();
        let v2_header = u32::from_le_bytes(v2[12..16].try_into().unwrap()) as usize;
        let mut file = MAGIC.to_vec();
        file.extend_from_slice(&FORMAT_V1.to_le_bytes());
        file.extend_from_slice(&u32::try_from(header.len()).unwrap().to_le_bytes());
        file.extend_from_slice(&header);
        file.extend_from_slice(&v2[PREFIX + v2_header..]);
        file
    }

    #[test]
    fn a_file_of_version_1_opens_without_the_expected_space() {
        let tree = sample();
        let file = version_1_file(&tree);
        let (meta, back) = decode(&file, Path::new("/r")).unwrap();
        assert_eq!(meta.expected_used, None);
        assert_eq!(meta.scanned_at, 1_700_000_000_000);
        assert_eq!(snapshot(&back), snapshot(&tree));
        let read = read_meta(&file).unwrap();
        assert_eq!((read.expected_used, read.nodes), (None, meta.nodes));
        // Saved again, it is a file of the current version, still without it.
        let again = encode(&back, &meta.volume_key, meta.scanned_at, meta.expected_used)
            .to_file_bytes()
            .unwrap();
        assert_eq!(again[8..12], FORMAT_VERSION.to_le_bytes());
        assert_eq!(read_meta(&again).unwrap().expected_used, None);
    }

    #[test]
    fn every_truncation_of_a_version_1_file_is_damaged() {
        let file = version_1_file(&sample());
        for len in 0..file.len() {
            assert!(
                matches!(
                    decode(&file[..len], Path::new("/r")),
                    Err(CacheError::Damaged(_))
                ),
                "truncated at {len}"
            );
        }
    }

    #[test]
    fn other_version_is_not_damaged() {
        let mut file = encode(&sample(), "uuid:X", 1, None)
            .to_file_bytes()
            .unwrap();
        file[8..12].copy_from_slice(&3u32.to_le_bytes());
        assert!(matches!(
            decode(&file, Path::new("/r")),
            Err(CacheError::OtherVersion)
        ));
        assert!(matches!(read_meta(&file), Err(CacheError::OtherVersion)));
    }

    /// A file with the given meta and nodes, as if written by someone else.
    fn forged(meta: &SavedMeta, nodes: &[SavedNode<'_>]) -> Vec<u8> {
        let mut body = Vec::new();
        for node in nodes {
            body = postcard::to_extend(node, body).unwrap();
        }
        let meta = SavedMeta {
            body_len: body.len() as u64,
            ..meta.clone()
        };
        Encoded { meta, body }.to_file_bytes().unwrap()
    }

    fn node(parent_delta: u32, name: &str, flags: u8, own_bytes: u64) -> SavedNode<'_> {
        SavedNode {
            parent_delta,
            name,
            flags,
            own_bytes,
            own_files: u32::from(flags & Flags::FILE.bits() != 0),
        }
    }

    fn meta(nodes: u32, bytes: u64, files: u32, dirs: u32) -> SavedMeta {
        SavedMeta {
            volume_key: "uuid:X".into(),
            root_path: "/r".into(),
            scanned_at: 1,
            complete: true,
            bytes,
            files,
            dirs,
            nodes,
            body_len: 0,
            expected_used: None,
        }
    }

    #[test]
    fn round_trip_keeps_the_reason_of_each_unreadable_folder() {
        let mut b = TreeBuilder::new(Path::new("/r"));
        let root = b.root();
        let mail = b.add_dir(root, OsStr::new("Mail"));
        let other_user = b.add_dir(root, OsStr::new("bea"));
        let broken = b.add_dir(root, OsStr::new("broken"));
        b.mark_unreadable_for(mail, UnreadableReason::Restricted);
        b.mark_unreadable_for(other_user, UnreadableReason::Denied);
        b.mark_unreadable(broken);
        let tree = b.finish(true);
        let (_, back) = round_trip(&tree);
        assert_eq!(snapshot(&back), snapshot(&tree));
        assert_eq!(back.unreadable_counts(), tree.unreadable_counts());
        assert_eq!(
            back.unreadable_reason(find(&back, "/r/Mail")),
            Some(UnreadableReason::Restricted)
        );
        assert_eq!(
            back.unreadable_reason(find(&back, "/r/bea")),
            Some(UnreadableReason::Denied)
        );
    }

    #[test]
    fn a_file_saved_before_the_reasons_reads_them_as_other() {
        // As written by add-scan-cache: `UNREADABLE` alone.
        let unreadable = Flags::UNREADABLE.bits();
        let file = forged(
            &meta(2, 0, 0, 1),
            &[node(0, "", 0, 0), node(1, "Mail", unreadable, 0)],
        );
        let (_, tree) = decode(&file, Path::new("/r")).unwrap();
        let mail = find(&tree, "/r/Mail");
        assert_eq!(tree.unreadable(), [mail]);
        assert_eq!(tree.unreadable_reason(mail), Some(UnreadableReason::Other));
    }

    #[test]
    fn forged_reasons_are_damaged() {
        let cases: Vec<(&str, Vec<u8>)> = vec![
            (
                "a reason on a readable folder",
                forged(
                    &meta(2, 0, 0, 1),
                    &[node(0, "", 0, 0), node(1, "a", Flags::RESTRICTED.bits(), 0)],
                ),
            ),
            (
                "two reasons",
                forged(
                    &meta(2, 0, 0, 1),
                    &[
                        node(0, "", 0, 0),
                        node(
                            1,
                            "a",
                            Flags::UNREADABLE.bits()
                                | Flags::RESTRICTED.bits()
                                | Flags::DENIED.bits(),
                            0,
                        ),
                    ],
                ),
            ),
            (
                "an unknown flag",
                forged(
                    &meta(2, 0, 0, 1),
                    &[node(0, "", 0, 0), node(1, "a", 1 << 6, 0)],
                ),
            ),
        ];
        for (what, file) in cases {
            assert!(
                matches!(decode(&file, Path::new("/r")), Err(CacheError::Damaged(_))),
                "{what}"
            );
        }
    }

    #[test]
    fn forged_files_are_damaged() {
        let file = Flags::FILE.bits();
        let ok = forged(&meta(2, 5, 0, 1), &[node(0, "", 0, 0), node(1, "a", 0, 5)]);
        assert!(decode(&ok, Path::new("/r")).is_ok());
        let cases: Vec<(&str, Vec<u8>)> = vec![
            (
                "parent out of range",
                forged(&meta(2, 5, 0, 1), &[node(0, "", 0, 0), node(2, "a", 0, 5)]),
            ),
            (
                "own parent",
                forged(&meta(2, 5, 0, 1), &[node(0, "", 0, 0), node(0, "a", 0, 5)]),
            ),
            (
                "slash in name",
                forged(
                    &meta(2, 5, 0, 1),
                    &[node(0, "", 0, 0), node(1, "a/b", 0, 5)],
                ),
            ),
            (
                "dot dot",
                forged(&meta(2, 5, 0, 1), &[node(0, "", 0, 0), node(1, "..", 0, 5)]),
            ),
            (
                "empty name",
                forged(&meta(2, 5, 0, 1), &[node(0, "", 0, 0), node(1, "", 0, 5)]),
            ),
            (
                "unknown flag",
                forged(
                    &meta(2, 5, 0, 1),
                    &[node(0, "", 0, 0), node(1, "a", 1 << 3, 5)],
                ),
            ),
            (
                "child of a file",
                forged(
                    &meta(3, 5, 1, 0),
                    &[node(0, "", 0, 0), node(1, "f", file, 5), node(1, "x", 0, 0)],
                ),
            ),
            (
                "root with a name",
                forged(&meta(1, 0, 0, 0), &[node(0, "r", 0, 0)]),
            ),
            (
                "totals that do not add up",
                forged(&meta(2, 6, 0, 1), &[node(0, "", 0, 0), node(1, "a", 0, 5)]),
            ),
            (
                "more nodes than said",
                forged(&meta(1, 5, 0, 1), &[node(0, "", 0, 0), node(1, "a", 0, 5)]),
            ),
            (
                "fewer nodes than said",
                forged(&meta(3, 5, 0, 1), &[node(0, "", 0, 0), node(1, "a", 0, 5)]),
            ),
            (
                "bytes that overflow",
                forged(
                    &meta(3, 0, 0, 2),
                    &[
                        node(0, "", 0, 0),
                        node(1, "a", 0, u64::MAX),
                        node(2, "b", 0, 1),
                    ],
                ),
            ),
        ];
        for (what, file) in cases {
            assert!(
                matches!(decode(&file, Path::new("/r")), Err(CacheError::Damaged(_))),
                "{what}"
            );
        }
    }

    /// harden-ai-explain D6: 10 nodes cannot take 8 GB. The body is not even decompressed: it
    /// is not zstd here, which would give «compression».
    #[test]
    fn a_body_length_out_of_proportion_is_damaged_without_decompressing() {
        let mut big = meta(10, 0, 0, 10);
        big.body_len = 8_000_000_000;
        let header = postcard::to_stdvec(&big).unwrap();
        let mut file = MAGIC.to_vec();
        file.extend_from_slice(&FORMAT_VERSION.to_le_bytes());
        file.extend_from_slice(&u32::try_from(header.len()).unwrap().to_le_bytes());
        file.extend_from_slice(&header);
        file.extend_from_slice(b"not zstd at all");
        assert!(matches!(
            decode(&file, Path::new("/r")),
            Err(CacheError::Damaged("body length"))
        ));
        // At the limit (64 KiB for so few nodes), it is decompressed (and fails as not zstd).
        big.body_len = MIN_BODY_LIMIT;
        let header = postcard::to_stdvec(&big).unwrap();
        let mut file = MAGIC.to_vec();
        file.extend_from_slice(&FORMAT_VERSION.to_le_bytes());
        file.extend_from_slice(&u32::try_from(header.len()).unwrap().to_le_bytes());
        file.extend_from_slice(&header);
        file.extend_from_slice(b"not zstd at all");
        assert!(matches!(
            decode(&file, Path::new("/r")),
            Err(CacheError::Damaged("compression"))
        ));
    }

    /// The limit leaves room for the longest names of both systems and the largest numbers.
    #[test]
    fn the_longest_names_of_both_systems_fit_under_the_body_limit() {
        // NTFS: 255 UTF-16 units of 3 bytes each in UTF-8; also 1 020 bytes of 4-byte characters
        // (more than either system allows); APFS: 255 bytes.
        let names = [
            "€".repeat(255),
            "😀".repeat(255),
            "a".repeat(255),
            "ñ".repeat(127),
        ];
        let mut b = TreeBuilder::new(Path::new("/r"));
        let mut parent = b.root();
        for i in 0..400 {
            let name = &names[i % names.len()];
            if i % 2 == 0 {
                parent = b.add_dir(parent, OsStr::new(name));
                b.add_loose(parent, u64::MAX / 1_000_000, u32::MAX / 1_000);
            } else {
                b.add_file(parent, OsStr::new(name), u64::MAX / 1_000_000);
            }
        }
        let tree = b.finish(true);
        let encoded = encode(&tree, "uuid:X", 1, None);
        let nodes = u64::from(encoded.meta.nodes);
        assert!(
            encoded.meta.body_len > MIN_BODY_LIMIT,
            "the per-node limit is what counts"
        );
        assert!(
            encoded.meta.body_len <= nodes * MAX_BODY_BYTES_PER_NODE,
            "{} bytes for {nodes} nodes",
            encoded.meta.body_len
        );
        let (_, back) = round_trip(&tree);
        assert_eq!(snapshot(&back), snapshot(&tree));
    }

    #[test]
    fn a_body_longer_than_said_is_damaged() {
        let tree = sample();
        let mut encoded = encode(&tree, "uuid:X", 1, None);
        encoded.meta.body_len -= 1;
        let file = encoded.to_file_bytes().unwrap();
        assert!(matches!(
            decode(&file, Path::new("/r")),
            Err(CacheError::Damaged(_))
        ));
    }

    mod props {
        use proptest::prelude::*;

        use super::*;

        /// Random trees: each node is (parent among the earlier ones, kind, bytes).
        fn tree_from(spec: &[(usize, u8, u32)], removed: &[usize]) -> Tree {
            let mut b = TreeBuilder::new(Path::new("/r"));
            let mut ids = vec![(b.root(), false)];
            for (i, &(parent, kind, bytes)) in spec.iter().enumerate() {
                // Only folders can be parents.
                let folders: Vec<NodeId> =
                    ids.iter().filter(|(_, f)| !f).map(|(id, _)| *id).collect();
                let parent = folders[parent % folders.len()];
                let name = format!("n{i}");
                match kind % 3 {
                    0 => {
                        let id = b.add_file(parent, os(&name), u64::from(bytes));
                        ids.push((id, true));
                    }
                    1 => {
                        let id = b.add_dir(parent, os(&name));
                        b.add_loose(id, u64::from(bytes), 2);
                        ids.push((id, false));
                    }
                    _ => {
                        let id = b.add_dir(parent, os(&name));
                        b.mark_unreadable(id);
                        ids.push((id, false));
                    }
                }
            }
            let mut tree = b.finish(true);
            for &r in removed {
                let id = ids[r % ids.len()].0;
                tree.remove(id);
            }
            tree
        }

        proptest! {
            #[test]
            fn round_trip_any_tree(
                spec in prop::collection::vec((0usize..64, 0u8..3, 0u32..1_000_000), 0..80),
                removed in prop::collection::vec(0usize..100, 0..4),
            ) {
                let tree = tree_from(&spec, &removed);
                let (_, back) = round_trip(&tree);
                prop_assert_eq!(snapshot(&back), snapshot(&tree));
            }

            /// Any name the OS can give comes back as it was (spaces, accents, emoji, `\\` on
            /// macOS, `:`…), not only the ASCII names of the other tests.
            #[test]
            fn any_name_round_trips(names in prop::collection::vec("\\PC{1,24}", 1..20)) {
                let mut b = TreeBuilder::new(Path::new("/r"));
                let root = b.root();
                let mut kept = 0;
                // What the file system allows, written apart from `valid_name` so that the test
                // does not share its mistakes: APFS refuses only `/` and NUL; NTFS also `\\` and
                // `:*?"<>|`.
                let legal = |name: &str| {
                    let forbidden: &[char] = if cfg!(windows) {
                        &['/', '\\', '\0', ':', '*', '?', '"', '<', '>', '|']
                    } else {
                        &['/', '\0']
                    };
                    name != "." && name != ".." && !name.contains(forbidden)
                };
                for (i, name) in names.iter().enumerate() {
                    if !legal(name) {
                        continue;
                    }
                    // Unique, so that each one is found by its path.
                    let unique = format!("{name}{i}");
                    let dir = b.add_dir(root, OsStr::new(&unique));
                    b.add_loose(dir, i as u64 + 1, 1);
                    kept += 1;
                }
                let tree = b.finish(true);
                let (_, back) = round_trip(&tree);
                prop_assert_eq!(back.len(), kept + 1);
                prop_assert_eq!(snapshot(&back), snapshot(&tree));
            }

            #[test]
            fn random_bytes_never_panic(bytes in prop::collection::vec(any::<u8>(), 0..300)) {
                let mut file = MAGIC.to_vec();
                file.extend_from_slice(&FORMAT_VERSION.to_le_bytes());
                file.extend_from_slice(&bytes);
                let _ = decode(&file, Path::new("/r"));
            }
        }
    }
}
