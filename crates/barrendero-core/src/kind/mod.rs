//! Content type of folders and large files (RF-EXP-3), from fixed rules on their path, name and
//! extension. Pure code: it never reads the disk and adds nothing to the tree's nodes.
//!
//! Precedence (design D1 of `add-folder-views`): the kind of a node is the one of the first rule
//! that describes it (exact path → name → suffix → extension, for files); without one, the kind
//! of its folder. The scanned root without a rule is System on the boot drive and Documents on
//! any other.

mod rules;

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub use rules::{
    COMMON_NAMES, DEV_ONLY_NAMES, EXTENSIONS, FILE_NAMES, MACOS_PATHS, MACOS_STRICT_CACHE_PATHS,
    STRICT_CACHE_NAMES, SUFFIXES, WINDOWS_NAMES, WINDOWS_PATHS, WINDOWS_STRICT_CACHE_PATHS,
};

/// Content type. Serialized as the suffix of the `kind.*` design tokens.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Sys,
    Docs,
    Cache,
    Dev,
    Media,
    Apps,
}

impl Kind {
    /// Every kind, in the order of the legend.
    pub const ALL: [Self; 6] = [
        Self::Sys,
        Self::Docs,
        Self::Cache,
        Self::Dev,
        Self::Media,
        Self::Apps,
    ];

    /// The serialized code (`"sys"`, `"docs"`…).
    pub fn code(self) -> &'static str {
        match self {
            Self::Sys => "sys",
            Self::Docs => "docs",
            Self::Cache => "cache",
            Self::Dev => "dev",
            Self::Media => "media",
            Self::Apps => "apps",
        }
    }
}

/// The system whose rules apply. Any of them can be used on any machine, for tests.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Os {
    MacOs,
    Windows,
}

impl Os {
    /// The system this build runs on.
    pub fn current() -> Self {
        if cfg!(windows) {
            Self::Windows
        } else {
            Self::MacOs
        }
    }
}

/// Where a node stands while going down the tree: its kind and, if its path is still a prefix of
/// some known path, the position in the table of known paths.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct KindCtx {
    kind: Kind,
    at: Option<u32>,
}

impl KindCtx {
    pub fn kind(self) -> Kind {
        self.kind
    }
}

/// One component of the known paths. `children` hold lowercase names.
#[derive(Debug, Clone, Default)]
struct PathNode {
    children: Vec<(String, u32)>,
    kind: Option<Kind>,
}

/// Classifies nodes with the rules of one system and one home folder.
#[derive(Debug, Clone)]
pub struct Classifier {
    os: Os,
    root_is_system: bool,
    /// Known paths as a tree of components; index 0 is the top of a volume.
    paths: Vec<PathNode>,
    /// The exact paths of [`MACOS_STRICT_CACHE_PATHS`] / [`WINDOWS_STRICT_CACHE_PATHS`], as
    /// components.
    strict_caches: Vec<Vec<String>>,
}

impl Classifier {
    /// `home` is the user's home folder; without it the rules under `~` do not apply.
    /// `root_is_system` makes a scanned root without a rule System instead of Documents.
    pub fn new(os: Os, home: Option<&Path>, root_is_system: bool) -> Self {
        Self::with_system_drive(os, home, root_is_system, "C:")
    }

    fn with_system_drive(
        os: Os,
        home: Option<&Path>,
        root_is_system: bool,
        system_drive: &str,
    ) -> Self {
        let mut classifier = Self {
            os,
            root_is_system,
            paths: vec![PathNode::default()],
            strict_caches: Vec::new(),
        };
        let home = home.map(|home| home.to_string_lossy().into_owned());
        let expand = |rule: &str| -> Option<String> {
            Some(if let Some(rest) = rule.strip_prefix('~') {
                format!("{}{rest}", home.as_ref()?)
            } else if let Some(rest) = rule.strip_prefix("C:") {
                format!("{system_drive}{rest}")
            } else {
                rule.to_owned()
            })
        };
        let (table, strict) = match os {
            Os::MacOs => (MACOS_PATHS, MACOS_STRICT_CACHE_PATHS),
            Os::Windows => (WINDOWS_PATHS, WINDOWS_STRICT_CACHE_PATHS),
        };
        for &(rule, kind) in table {
            if let Some(full) = expand(rule) {
                classifier.insert(&full, kind);
            }
        }
        classifier.strict_caches = strict
            .iter()
            .filter_map(|rule| expand(rule))
            .map(|full| {
                components(os, &full)
                    .into_iter()
                    .map(str::to_owned)
                    .collect()
            })
            .collect();
        classifier
    }

    /// The classifier for a scan of `root` on this machine. `is_boot` tells whether `root` is on
    /// the boot drive: then, if `root` is the top of the drive, it is System.
    pub fn for_scan(root: &Path, is_boot: bool) -> Self {
        let os = Os::current();
        let top = components(os, &root.to_string_lossy()).len() <= usize::from(os == Os::Windows);
        let drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_owned());
        Self::with_system_drive(os, std::env::home_dir().as_deref(), is_boot && top, &drive)
    }

    fn insert(&mut self, path: &str, kind: Kind) {
        let mut at = 0usize;
        for name in components(self.os, path) {
            let name = name.to_lowercase();
            at = if let Some(next) = self.path_child(at, &name) {
                next as usize
            } else {
                let next = u32::try_from(self.paths.len()).expect("few rules");
                self.paths[at].children.push((name, next));
                self.paths.push(PathNode::default());
                next as usize
            };
        }
        self.paths[at].kind = Some(kind);
    }

    fn path_child(&self, at: usize, name: &str) -> Option<u32> {
        self.paths[at]
            .children
            .iter()
            .find(|(known, _)| eq_ignore_case(known, name))
            .map(|&(_, next)| next)
    }

    /// The scanned root, with the rules applied from the top of its volume down.
    pub fn root(&self, root: &Path) -> KindCtx {
        let base = KindCtx {
            kind: if self.root_is_system {
                Kind::Sys
            } else {
                Kind::Docs
            },
            at: Some(0),
        };
        components(self.os, &root.to_string_lossy())
            .into_iter()
            .fold(base, |ctx, name| self.child(&ctx, name, false))
    }

    /// The node `name` inside the node described by `parent`.
    pub fn child(&self, parent: &KindCtx, name: &str, is_file: bool) -> KindCtx {
        let at = parent.at.and_then(|at| self.path_child(at as usize, name));
        let kind = at
            .and_then(|at| self.paths[at as usize].kind)
            .or_else(|| self.by_name(name, is_file, parent.kind))
            .or_else(|| by_suffix(name))
            .or_else(|| if is_file { by_extension(name) } else { None })
            .unwrap_or(parent.kind);
        KindCtx { kind, at }
    }

    fn by_name(&self, name: &str, is_file: bool, parent: Kind) -> Option<Kind> {
        let find = |table: &[(&str, Kind)]| {
            table
                .iter()
                .find(|(rule, _)| rule.eq_ignore_ascii_case(name))
                .map(|&(_, kind)| kind)
        };
        (if is_file { find(FILE_NAMES) } else { None })
            .or_else(|| find(COMMON_NAMES))
            .or_else(|| {
                if self.os == Os::Windows {
                    find(WINDOWS_NAMES)
                } else {
                    None
                }
            })
            .or_else(|| {
                (parent == Kind::Dev
                    && DEV_ONLY_NAMES
                        .iter()
                        .any(|rule| rule.eq_ignore_ascii_case(name)))
                .then_some(Kind::Dev)
            })
    }

    /// Whether `path` is, or is inside, a folder that is only a cache (harden-ai-explain D1): one
    /// named like [`STRICT_CACHE_NAMES`], or one of the exact strict cache paths. Unlike
    /// [`Kind::Cache`], not the whole of `~/Library` or `AppData`.
    pub fn is_strict_cache(&self, path: &Path) -> bool {
        let text = path.to_string_lossy();
        let parts = components(self.os, &text);
        parts.iter().any(|name| {
            STRICT_CACHE_NAMES
                .iter()
                .any(|rule| rule.eq_ignore_ascii_case(name))
        }) || self.strict_caches.iter().any(|cache| {
            parts.len() >= cache.len()
                && cache.iter().zip(&parts).all(|(a, b)| eq_ignore_case(a, b))
        })
    }

    /// Kind of the folder at `path`, inside a scan of `root`.
    pub fn of_path(&self, root: &Path, path: &Path) -> Kind {
        let root_text = root.to_string_lossy();
        let root_parts = components(self.os, &root_text);
        let path = path.to_string_lossy();
        let parts = components(self.os, &path);
        let under_root = parts.len() >= root_parts.len()
            && root_parts
                .iter()
                .zip(&parts)
                .all(|(a, b)| eq_ignore_case(a, b));
        let (start, rest) = if under_root {
            (self.root(root), &parts[root_parts.len()..])
        } else {
            (self.root(Path::new("")), &parts[..])
        };
        rest.iter()
            .fold(start, |ctx, name| self.child(&ctx, name, false))
            .kind
    }
}

/// The names in a path, with the separators of `os` (a Windows path can be read on a Mac).
fn components(os: Os, path: &str) -> Vec<&str> {
    match os {
        Os::MacOs => path.split('/').filter(|part| !part.is_empty()).collect(),
        Os::Windows => path
            .strip_prefix(r"\\?\")
            .unwrap_or(path)
            .split(['\\', '/'])
            .filter(|part| !part.is_empty())
            .collect(),
    }
}

fn eq_ignore_case(a: &str, b: &str) -> bool {
    a.eq_ignore_ascii_case(b)
        || a.chars()
            .flat_map(char::to_lowercase)
            .eq(b.chars().flat_map(char::to_lowercase))
}

fn ends_with_ignore_ascii_case(name: &str, suffix: &str) -> bool {
    name.len() > suffix.len()
        && name
            .get(name.len() - suffix.len()..)
            .is_some_and(|end| end.eq_ignore_ascii_case(suffix))
}

fn by_suffix(name: &str) -> Option<Kind> {
    SUFFIXES
        .iter()
        .find(|(suffix, _)| ends_with_ignore_ascii_case(name, suffix))
        .map(|&(_, kind)| kind)
}

fn by_extension(name: &str) -> Option<Kind> {
    let (stem, extension) = name.rsplit_once('.')?;
    if stem.is_empty() {
        return None;
    }
    EXTENSIONS
        .iter()
        .find(|(known, _)| known.eq_ignore_ascii_case(extension))
        .map(|&(_, kind)| kind)
}

/// A home folder, for tests and benchmarks.
pub fn home_for_tests(os: Os) -> PathBuf {
    match os {
        Os::MacOs => PathBuf::from("/Users/ana"),
        Os::Windows => PathBuf::from(r"C:\Users\ana"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mac() -> Classifier {
        Classifier::new(Os::MacOs, Some(&home_for_tests(Os::MacOs)), true)
    }

    fn win() -> Classifier {
        Classifier::new(Os::Windows, Some(&home_for_tests(Os::Windows)), true)
    }

    /// harden-ai-explain D1: only what is just a cache, not all of `~/Library` or `AppData`.
    #[test]
    fn strict_caches_are_not_all_of_library_or_appdata() {
        let c = mac();
        for path in [
            "/Users/ana/Library/Caches",
            "/Users/ana/Library/Caches/com.apple.Safari",
            "/Library/Caches/x",
            "/private/var/folders/zz",
            "/Users/ana/dev/app/.cache",
            "/Users/ana/Library/Application Support/Code/Cache",
            "/Users/ana/Library/Containers/x/Data/tmp",
        ] {
            assert!(c.is_strict_cache(Path::new(path)), "{path}");
        }
        for path in [
            "/Users/ana/Library",
            "/Users/ana/Library/Mail",
            "/Users/ana/Library/Application Support",
            "/Users/ana/Library/Developer/Xcode/DerivedData",
            "/Users/ana/Documents/Impuestos",
            "/Users/ana/Documents/Cachets",
        ] {
            assert!(!c.is_strict_cache(Path::new(path)), "{path}");
        }
        let c = win();
        for path in [
            r"C:\Users\ana\AppData\Local\Temp",
            r"C:\Users\ana\AppData\Local\temp\x",
            r"C:\Windows\Temp",
            r"\\?\C:\Windows\Temp\x",
        ] {
            assert!(c.is_strict_cache(Path::new(path)), "{path}");
        }
        for path in [
            r"C:\Users\ana\AppData",
            r"C:\Users\ana\AppData\Roaming\Thunderbird",
            r"C:\Users\ana\Documents",
            r"C:\Windows",
        ] {
            assert!(!c.is_strict_cache(Path::new(path)), "{path}");
        }
    }

    /// Kind of `path` as a folder in a scan of `root`.
    fn dir(classifier: &Classifier, root: &str, path: &str) -> Kind {
        classifier.of_path(Path::new(root), Path::new(path))
    }

    /// Kind of the file `name` inside the folder `folder`, in a scan of `root`.
    fn file(classifier: &Classifier, root: &str, folder: &str, name: &str) -> Kind {
        let root_ctx = classifier.root(Path::new(root));
        let root_parts = components(classifier.os, root).len();
        let ctx = components(classifier.os, folder)[root_parts..]
            .iter()
            .fold(root_ctx, |ctx, part| classifier.child(&ctx, part, false));
        classifier.child(&ctx, name, true).kind()
    }

    #[test]
    fn known_folders_on_macos() {
        let c = mac();
        assert_eq!(c.root(Path::new("/")).kind(), Kind::Sys);
        for (path, kind) in [
            ("/System", Kind::Sys),
            ("/Applications", Kind::Apps),
            ("/Users", Kind::Docs),
            ("/Users/ana", Kind::Docs),
            ("/Users/ana/Library", Kind::Cache),
            ("/Users/ana/Library/Developer", Kind::Dev),
            ("/Users/ana/Movies", Kind::Media),
            ("/Library", Kind::Sys),
            ("/Library/Caches", Kind::Cache),
            ("/Users/ana/Library/Mobile Documents", Kind::Docs),
            ("/Users/ana/Library/Containers/com.docker.docker", Kind::Dev),
            ("/Users/ana/Library/Application Support", Kind::Cache),
            ("/System/Library", Kind::Sys),
        ] {
            assert_eq!(dir(&c, "/", path), kind, "{path}");
        }
    }

    #[test]
    fn known_folders_on_windows() {
        let c = win();
        assert_eq!(c.root(Path::new(r"C:\")).kind(), Kind::Sys);
        for (path, kind) in [
            (r"C:\Windows", Kind::Sys),
            (r"C:\Program Files", Kind::Apps),
            (r"C:\Program Files (x86)", Kind::Apps),
            (r"C:\Users", Kind::Docs),
            (r"C:\Users\ana\AppData", Kind::Cache),
            (r"C:\Users\ana\AppData\Local", Kind::Cache),
            (r"C:\Users\ana\AppData\Local\Programs", Kind::Apps),
            (r"C:\Users\ana\source", Kind::Dev),
            (r"C:\Users\ana\Videos", Kind::Media),
            (r"C:\Windows\Temp", Kind::Cache),
            (r"C:\Windows\System32", Kind::Sys),
        ] {
            assert_eq!(dir(&c, r"C:\", path), kind, "{path}");
        }
    }

    #[test]
    fn names_count_anywhere() {
        let c = mac();
        assert_eq!(dir(&c, "/", "/Users/ana/Documents"), Kind::Docs);
        assert_eq!(
            dir(&c, "/", "/Users/ana/Documents/web/node_modules"),
            Kind::Dev
        );
        assert_eq!(
            dir(&c, "/", "/Users/ana/Documents/web/node_modules/react"),
            Kind::Dev
        );
        assert_eq!(dir(&c, "/", "/Applications/Xcode.app"), Kind::Apps);
        assert_eq!(
            dir(&c, "/", "/Users/ana/Library/Developer/Xcode/DerivedData"),
            Kind::Dev
        );
        assert_eq!(
            dir(&c, "/", "/Users/ana/Pictures/Fotos.photoslibrary"),
            Kind::Media
        );
        assert_eq!(dir(&c, "/", "/Users/ana/Development/x/.cache"), Kind::Cache);
        // SteamLibrary is a Windows rule.
        assert_eq!(dir(&c, "/", "/Users/ana/SteamLibrary"), Kind::Docs);
        assert_eq!(dir(&win(), r"D:\", r"D:\SteamLibrary"), Kind::Media);
    }

    #[test]
    fn rules_added_after_scanning_real_disks() {
        let c = mac();
        for (path, kind) in [
            ("/Users/ana/.colima", Kind::Dev),
            ("/Users/ana/.nvm", Kind::Dev),
            ("/Users/ana/.android", Kind::Dev),
            ("/Users/ana/go", Kind::Dev),
            ("/Users/ana/AndroidStudioProjects", Kind::Dev),
            ("/Users/ana/Library/Android", Kind::Dev),
            ("/Users/ana/Library/pnpm", Kind::Dev),
            ("/Library/Developer/CommandLineTools", Kind::Dev),
            ("/Users/ana/Library/CloudStorage/GoogleDrive", Kind::Docs),
            ("/private/var/folders/xy", Kind::Cache),
            ("/private/var/db", Kind::Sys),
        ] {
            assert_eq!(dir(&c, "/", path), kind, "{path}");
        }
        let w = win();
        assert_eq!(dir(&w, r"C:\", r"C:\Users\ana\go"), Kind::Dev);
        assert_eq!(dir(&w, r"C:\", r"C:\Users\ana\Development"), Kind::Dev);
        assert_eq!(dir(&w, r"C:\", r"C:\Users\ana\scoop"), Kind::Dev);
        assert_eq!(dir(&w, r"C:\", r"C:\XboxGames"), Kind::Media);
        assert_eq!(dir(&w, r"C:\", r"C:\Users\padre\AppData"), Kind::Cache);
        // The macOS rules do not know these Windows names.
        assert_eq!(dir(&c, "/", "/Users/ana/AppData"), Kind::Docs);
        assert_eq!(dir(&w, r"C:\", r"C:\Users\ana\.android\avd"), Kind::Dev);
    }

    #[test]
    fn case_does_not_matter() {
        let c = win();
        assert_eq!(dir(&c, r"C:\", r"c:\PROGRAM FILES"), Kind::Apps);
        assert_eq!(dir(&c, r"c:\", r"C:\users\ANA\appdata"), Kind::Cache);
        assert_eq!(dir(&mac(), "/", "/users/ana/library/DEVELOPER"), Kind::Dev);
        assert_eq!(dir(&mac(), "/", "/Users/ana/x/NODE_MODULES"), Kind::Dev);
    }

    #[test]
    fn non_ascii_home_folders_match_ignoring_case() {
        let c = Classifier::new(Os::MacOs, Some(Path::new("/Users/José")), true);
        assert_eq!(dir(&c, "/", "/Users/JOSÉ/Movies"), Kind::Media);
    }

    #[test]
    fn folders_without_a_rule_inherit() {
        let c = mac();
        assert_eq!(
            dir(&c, "/", "/Users/ana/Library/Caches/com.apple.Safari"),
            Kind::Cache
        );
        assert_eq!(dir(&c, "/", "/System/Volumes/Data"), Kind::Sys);
        assert_eq!(dir(&c, "/", "/Users/ana/Backups"), Kind::Docs);
    }

    #[test]
    fn boot_root_is_system_and_other_drives_are_documents() {
        let external = Classifier::new(Os::MacOs, Some(&home_for_tests(Os::MacOs)), false);
        let root = "/Volumes/Samsung T7";
        assert_eq!(external.root(Path::new(root)).kind(), Kind::Docs);
        assert_eq!(
            dir(&external, root, "/Volumes/Samsung T7/Fotos 2024"),
            Kind::Docs
        );
        let usb = Classifier::new(Os::Windows, Some(&home_for_tests(Os::Windows)), false);
        assert_eq!(usb.root(Path::new(r"E:\")).kind(), Kind::Docs);
        // Windows paths only apply on the system drive.
        assert_eq!(dir(&usb, r"E:\", r"E:\Windows"), Kind::Docs);
        assert_eq!(dir(&usb, r"E:\", r"E:\Program Files"), Kind::Docs);
    }

    #[test]
    fn for_scan_only_makes_the_top_of_the_boot_drive_system() {
        let top = if cfg!(windows) { r"C:\" } else { "/" };
        let below = if cfg!(windows) { r"C:\Users" } else { "/Users" };
        assert_eq!(
            Classifier::for_scan(Path::new(top), true)
                .root(Path::new(top))
                .kind(),
            Kind::Sys
        );
        assert_eq!(
            Classifier::for_scan(Path::new(top), false)
                .root(Path::new(top))
                .kind(),
            Kind::Docs
        );
        assert_eq!(
            Classifier::for_scan(Path::new(below), true)
                .root(Path::new(below))
                .kind(),
            Kind::Docs
        );
    }

    #[test]
    fn large_files_take_the_kind_of_their_extension() {
        let c = mac();
        assert_eq!(dir(&c, "/", "/Users/ana/Downloads"), Kind::Docs);
        assert_eq!(
            file(&c, "/", "/Users/ana/Downloads", "entrevista-completa.mov"),
            Kind::Media
        );
        assert_eq!(file(&c, "/", "/Users/ana/Backups", "copia.bak"), Kind::Docs);
        assert_eq!(
            file(&c, "/", "/Users/ana/Downloads", "Xcode.DMG"),
            Kind::Apps
        );
        assert_eq!(file(&c, "/", "/private/var/vm", "sleepimage"), Kind::Sys);
        assert_eq!(
            file(
                &c,
                "/",
                "/Users/ana/Library/Containers/com.docker.docker/Data/vms/0/data",
                "Docker.raw"
            ),
            Kind::Dev
        );
        // A file without a stem is not an extension.
        assert_eq!(file(&c, "/", "/Users/ana/Downloads", ".mov"), Kind::Docs);
        // Extensions only count for files.
        assert_eq!(dir(&c, "/", "/Users/ana/Documents/fotos.jpg"), Kind::Docs);

        let w = win();
        assert_eq!(
            file(&w, r"C:\", r"C:\Users\ana\Downloads", "Win11_24H2.iso"),
            Kind::Apps
        );
        assert_eq!(file(&w, r"C:\", r"C:\", "pagefile.sys"), Kind::Sys);
        assert_eq!(
            file(&w, r"C:\", r"C:\Users\ana\VMs", "ubuntu.vhdx"),
            Kind::Dev
        );
    }

    #[test]
    fn target_only_counts_inside_development() {
        let c = mac();
        assert_eq!(dir(&c, "/", "/Users/ana/Documents/target"), Kind::Docs);
        assert_eq!(dir(&c, "/", "/Users/ana/Development/app/target"), Kind::Dev);
        // Inside a cache that is inside Development, it is not Development.
        assert_eq!(
            dir(&c, "/", "/Users/ana/Development/app/.cache/target"),
            Kind::Cache
        );
    }

    #[test]
    fn without_a_home_folder_only_absolute_rules_apply() {
        let c = Classifier::new(Os::MacOs, None, true);
        assert_eq!(dir(&c, "/", "/Users/ana/Library"), Kind::Docs);
        assert_eq!(dir(&c, "/", "/Applications"), Kind::Apps);
    }

    #[test]
    fn paths_outside_the_root_are_classified_from_the_top() {
        let c = mac();
        assert_eq!(dir(&c, "/Users/ana", "/Applications"), Kind::Apps);
    }

    #[test]
    fn extended_length_windows_paths_are_understood() {
        let c = win();
        assert_eq!(dir(&c, r"\\?\C:\", r"\\?\C:\Windows"), Kind::Sys);
    }

    #[test]
    fn kinds_serialize_as_token_suffixes() {
        let codes: Vec<String> = Kind::ALL
            .iter()
            .map(|kind| serde_json::to_string(kind).unwrap())
            .collect();
        assert_eq!(
            codes,
            [
                r#""sys""#,
                r#""docs""#,
                r#""cache""#,
                r#""dev""#,
                r#""media""#,
                r#""apps""#
            ]
        );
        for kind in Kind::ALL {
            assert_eq!(
                serde_json::to_string(&kind).unwrap(),
                format!("\"{}\"", kind.code())
            );
        }
    }
}
