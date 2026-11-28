use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use super::*;
use crate::kind::home_for_tests;
use crate::tree::{NodeId, Tree, TreeBuilder};

fn mac() -> Protector {
    Protector::new(
        Os::MacOs,
        &ProtectedInputs {
            home: Some(home_for_tests(Os::MacOs)),
            standard_dirs: Vec::new(),
            system_drive: String::new(),
            app_dir: Some(PathBuf::from("/Applications/Barrendero.app")),
        },
    )
}

fn win() -> Protector {
    Protector::new(
        Os::Windows,
        &ProtectedInputs {
            home: Some(home_for_tests(Os::Windows)),
            standard_dirs: vec![PathBuf::from(r"C:\Users\ana\OneDrive\Escritorio")],
            system_drive: "C:".to_owned(),
            app_dir: Some(PathBuf::from(r"C:\Program Files\Barrendero")),
        },
    )
}

fn protected(protector: &Protector, path: &str) -> bool {
    protector.check(Path::new(path)).is_some()
}

#[track_caller]
fn assert_protected(protector: &Protector, paths: &[&str]) {
    for path in paths {
        assert!(protected(protector, path), "{path} should be protected");
    }
}

#[track_caller]
fn assert_free(protector: &Protector, paths: &[&str]) {
    for path in paths {
        assert!(
            !protected(protector, path),
            "{path} should not be protected"
        );
    }
}

// Rutas protegidas en macOS

#[test]
fn macos_system_folders_and_what_they_hold() {
    let p = mac();
    assert_protected(
        &p,
        &[
            "/System",
            "/System/Library/Caches",
            "/Library",
            "/Library/Caches",
            "/private",
            "/private/var/folders",
            "/usr/local/bin",
            "/bin",
            "/sbin",
            "/dev",
        ],
    );
    assert_eq!(
        p.check(Path::new("/System/Library/Caches")),
        Some(Protection::Inside("/System".to_owned()))
    );
}

#[test]
fn macos_standard_folders_are_protected_themselves() {
    let p = mac();
    assert_protected(
        &p,
        &[
            "/Users/ana",
            "/Users/ana/Library",
            "/Users/ana/Desktop",
            "/Users/ana/Documents",
            "/Users/ana/Downloads",
            "/Users/ana/Pictures",
            "/Users/ana/Music",
            "/Users/ana/Movies",
            "/Users/ana/Public",
        ],
    );
    assert_free(
        &p,
        &[
            "/Users/ana/Library/Caches",
            "/Users/ana/Library/Developer/Xcode/DerivedData",
            "/Users/ana/Downloads/juego.dmg",
            "/Users/ana/Developer",
        ],
    );
}

#[test]
fn macos_applications_itself() {
    let p = mac();
    assert_eq!(
        p.check(Path::new("/Applications")),
        Some(Protection::Itself)
    );
    assert_free(&p, &["/Applications/Xcode.app"]);
}

#[test]
fn macos_users_and_each_of_its_folders() {
    let p = mac();
    assert_protected(&p, &["/Users", "/Users/Shared", "/Users/otro"]);
    assert_free(&p, &["/Users/Shared/Proyectos", "/Users/otro/Downloads"]);
    assert_eq!(
        p.check(Path::new("/Users")),
        Some(Protection::Itself),
        "a rule itself"
    );
}

#[test]
fn macos_volumes_itself() {
    let p = mac();
    assert_protected(&p, &["/Volumes", "/Volumes/T7"]);
    assert_free(&p, &["/Volumes/T7/Fotos", "/Volumes/T7/System"]);
}

// Rutas protegidas en Windows 11

#[test]
fn windows_system_folders_and_what_they_hold() {
    let p = win();
    assert_protected(
        &p,
        &[
            r"C:\Windows",
            r"C:\Windows\WinSxS",
            r"C:\Program Files",
            r"C:\Program Files\Steam",
            r"C:\Program Files (x86)",
            r"C:\ProgramData",
            r"C:\ProgramData\Microsoft",
        ],
    );
    assert_free(&p, &[r"D:\Windows", r"C:\Games", r"C:\SteamLibrary"]);
}

#[test]
fn windows_caches_inside_appdata() {
    let p = win();
    assert_protected(
        &p,
        &[
            r"C:\Users",
            r"C:\Users\Public",
            r"C:\Users\Default",
            r"C:\Users\ana",
            r"C:\Users\ana\AppData",
            r"C:\Users\ana\AppData\Local",
            r"C:\Users\ana\AppData\LocalLow",
            r"C:\Users\ana\AppData\Roaming",
            r"C:\Users\ana\Desktop",
            r"C:\Users\ana\Documents",
            r"C:\Users\ana\Downloads",
            r"C:\Users\ana\Pictures",
            r"C:\Users\ana\Music",
            r"C:\Users\ana\Videos",
        ],
    );
    assert_free(
        &p,
        &[
            r"C:\Users\ana\AppData\Local\Temp",
            r"C:\Users\ana\Downloads\juego.iso",
            r"C:\Users\ana\source",
        ],
    );
}

#[test]
fn windows_standard_folders_moved_to_onedrive() {
    let p = win();
    assert_protected(
        &p,
        &[
            r"C:\Users\ana\OneDrive\Escritorio",
            r"C:\Users\ana\Desktop",
            // It holds the moved Desktop.
            r"C:\Users\ana\OneDrive",
        ],
    );
    assert_free(&p, &[r"C:\Users\ana\OneDrive\Escritorio\notas.txt"]);
}

#[test]
fn windows_system_drive_other_than_c() {
    let p = Protector::new(
        Os::Windows,
        &ProtectedInputs {
            system_drive: "D:".to_owned(),
            ..ProtectedInputs::default()
        },
    );
    assert_protected(&p, &[r"D:\Windows\System32", r"D:\Users"]);
    assert_free(&p, &[r"C:\Windows\System32"]);
}

// Raíz y carpetas de sistema de cada unidad

#[test]
fn the_root_of_any_drive() {
    assert_protected(&mac(), &["/", "/Volumes/T7"]);
    assert_protected(&win(), &[r"C:\", r"D:\", "D:", r"\\nas\fotos"]);
    assert_eq!(
        mac().check(Path::new("/Volumes/T7")),
        Some(Protection::Itself)
    );
}

#[test]
fn system_folders_of_every_volume() {
    let p = mac();
    assert_protected(
        &p,
        &[
            "/.Spotlight-V100",
            "/Volumes/T7/.Spotlight-V100/Store-V2",
            "/Volumes/T7/.fseventsd",
            "/Volumes/T7/.DocumentRevisions-V100",
            "/Volumes/T7/.Trashes/501",
        ],
    );
    let p = win();
    assert_protected(
        &p,
        &[
            r"C:\pagefile.sys",
            r"C:\hiberfil.sys",
            r"C:\swapfile.sys",
            r"D:\pagefile.sys",
            r"D:\$Recycle.Bin\S-1-5-21",
            r"E:\System Volume Information",
        ],
    );
    assert_free(&p, &[r"D:\Juegos\pagefile.sys", r"D:\Juegos"]);
}

// La carpeta de la app

#[test]
fn the_app_folder() {
    assert_protected(
        &mac(),
        &[
            "/Applications/Barrendero.app",
            "/Applications/Barrendero.app/Contents",
        ],
    );
    assert_eq!(
        app_dir_of(
            Os::MacOs,
            Path::new("/Applications/Barrendero.app/Contents/MacOS/barrendero")
        ),
        PathBuf::from("/Applications/Barrendero.app")
    );
    assert_eq!(
        app_dir_of(Os::MacOs, Path::new("/repo/target/debug/barrendero")),
        PathBuf::from("/repo/target/debug")
    );
    assert_eq!(
        app_dir_of(
            Os::Windows,
            Path::new(r"C:\Program Files\Barrendero\barrendero.exe")
        ),
        PathBuf::from(r"C:\Program Files\Barrendero")
    );
}

#[test]
fn app_folder_outside_system_folders_protects_its_parents() {
    let p = Protector::new(
        Os::MacOs,
        &ProtectedInputs {
            app_dir: Some(PathBuf::from("/Users/ana/dev/barrendero/target/debug")),
            ..ProtectedInputs::default()
        },
    );
    assert_protected(
        &p,
        &[
            "/Users/ana/dev/barrendero/target/debug/deps",
            "/Users/ana/dev",
        ],
    );
    assert_eq!(
        p.check(Path::new("/Users/ana/dev")),
        Some(Protection::Contains(
            "/Users/ana/dev/barrendero/target/debug".to_owned()
        ))
    );
    assert_free(&p, &["/Users/ana/dev/otro"]);
}

// Antepasados de una ruta protegida

#[test]
fn folders_holding_a_protected_path() {
    let p = Protector::new(
        Os::MacOs,
        &ProtectedInputs {
            home: Some(PathBuf::from("/Volumes/Datos/home/ana")),
            ..ProtectedInputs::default()
        },
    );
    assert_eq!(
        p.check(Path::new("/Volumes/Datos/home")),
        Some(Protection::Contains("/Volumes/Datos/home/ana".to_owned()))
    );
    assert_free(&p, &["/Volumes/Datos/otra"]);
}

// Rutas escritas de otra forma

#[test]
fn windows_case_and_separators() {
    let p = win();
    assert_protected(
        &p,
        &[
            "c:/WINDOWS/system32/",
            r"\\?\C:\Windows\System32",
            r"c:\program files\",
            r"C:\Users\ana\Documents\..\AppData",
        ],
    );
    assert_eq!(
        normalize(Os::Windows, Path::new(r"\\?\UNC\nas\fotos\2024")),
        Normalized {
            names: vec!["nas".into(), "fotos".into(), "2024".into()],
            volume: 2
        }
    );
    // `..` never climbs above the drive.
    assert_eq!(
        normalize(Os::Windows, Path::new(r"C:\..\..\Windows")).names,
        vec!["c:".to_owned(), "windows".to_owned()]
    );
}

#[test]
fn dots_and_trailing_separators() {
    let p = mac();
    assert_eq!(
        p.check(Path::new("/Users/ana/Developer/../../ana")),
        Some(Protection::Itself)
    );
    assert_protected(&p, &["/Users/ana/", "/Users/./ana", "/SYSTEM/library"]);
    assert_free(&p, &["/Users/ana/Library/./Caches/"]);
}

#[test]
fn macos_data_volume_and_aliases() {
    let p = mac();
    assert_free(&p, &["/System/Volumes/Data/Users/ana/Developer"]);
    assert_protected(
        &p,
        &[
            "/System/Volumes/Data/Users/ana",
            "/System/Volumes/Data",
            "/var/folders",
            "/etc/hosts",
            "/tmp/x",
            "/System/Volumes/Preboot",
        ],
    );
}

#[test]
fn accents_in_any_composition() {
    let nfc = "/Users/jos\u{e9}";
    let nfd = "/Users/jose\u{301}";
    for (home, path) in [(nfc, nfd), (nfd, nfc)] {
        let p = Protector::new(
            Os::MacOs,
            &ProtectedInputs {
                home: Some(PathBuf::from(home)),
                ..ProtectedInputs::default()
            },
        );
        assert_eq!(
            p.check(&Path::new(path).join("Library")),
            Some(Protection::Itself)
        );
    }
}

// Reglas de los dos sistemas en cualquier máquina

#[test]
fn rules_of_each_system_do_not_leak() {
    assert_free(&mac(), &[r"C:\Users\ana\Downloads\juego.iso"]);
    assert_protected(&win(), &[r"C:\Windows"]);
    assert_free(&win(), &[r"C:\Users\ana\Downloads\juego.iso", "/System"]);
}

// Guarda del backend antes de borrar (solo directorios temporales)

/// A temporary folder with `protegida/` protected with everything inside and `libre/` free.
fn guarded() -> (tempfile::TempDir, Protector) {
    let dir = tempfile::tempdir().unwrap();
    let root = std::fs::canonicalize(dir.path()).unwrap();
    std::fs::create_dir_all(root.join("protegida/dentro")).unwrap();
    std::fs::create_dir_all(root.join("libre")).unwrap();
    let protector = Protector::only(Os::current(), &[&root.join("protegida")]);
    (dir, protector)
}

#[test]
fn guard_rejects_a_protected_path() {
    let (dir, p) = guarded();
    let root = std::fs::canonicalize(dir.path()).unwrap();
    let target = root.join("protegida/dentro");
    let err = p.guard(&target).unwrap_err();
    assert_eq!(err.path, target);
    assert!(matches!(err.protection, Protection::Inside(_)));
    // The guard only checks: nothing was touched.
    assert!(target.exists());
    // Also the folders that hold it.
    assert!(p.guard(&root).is_err());
}

#[test]
fn guard_accepts_a_free_path() {
    let (dir, p) = guarded();
    let root = std::fs::canonicalize(dir.path()).unwrap();
    assert_eq!(p.guard(&root.join("libre")), Ok(()));
    // Gone from disk: only the check of the path as written.
    assert_eq!(p.guard(&root.join("libre/ya-no-esta")), Ok(()));
}

#[cfg(unix)]
#[test]
fn guard_follows_links_of_the_folder_but_not_the_last_name() {
    let (dir, p) = guarded();
    let root = std::fs::canonicalize(dir.path()).unwrap();
    let link = root.join("libre/enlace");
    std::os::unix::fs::symlink(root.join("protegida"), &link).unwrap();
    assert!(
        p.check(&link.join("dentro")).is_none(),
        "as written, the path is not protected"
    );
    assert!(
        p.guard(&link.join("dentro")).is_err(),
        "its real path is protected"
    );
    assert_eq!(
        p.guard(&link),
        Ok(()),
        "deleting the link leaves its target alone"
    );
}

#[cfg(windows)]
#[test]
fn guard_follows_links_of_the_folder_but_not_the_last_name() {
    let (dir, p) = guarded();
    let root = std::fs::canonicalize(dir.path()).unwrap();
    let link = root.join("libre").join("enlace");
    if std::os::windows::fs::symlink_dir(root.join("protegida"), &link).is_err() {
        // Symbolic links need Developer Mode or administrator rights.
        eprintln!("skipped: cannot create symbolic links");
        return;
    }
    assert!(p.check(&link.join("dentro")).is_none());
    assert!(p.guard(&link.join("dentro")).is_err());
    assert_eq!(p.guard(&link), Ok(()));
}

/// A Windows 8.3 short name in the last position (`C:\PROGRA~1`) names a protected folder that
/// the path as written does not show. Only a check on a real folder of this machine: nothing is
/// touched, and it is skipped where short names are not generated.
#[cfg(windows)]
#[test]
fn guard_resolves_a_short_name_in_the_last_position() {
    let short = Path::new(r"C:\PROGRA~1");
    if !short.exists() {
        eprintln!("skipped: no 8.3 short names on C:");
        return;
    }
    let p = Protector::new(
        Os::Windows,
        &ProtectedInputs {
            system_drive: "C:".to_owned(),
            ..ProtectedInputs::default()
        },
    );
    assert!(p.check(short).is_none(), "as written it names nothing");
    assert!(
        p.guard(short).is_err(),
        "its real path is C:\\Program Files"
    );
}

// Marca de protegida en el árbol analizado

struct Built {
    tree: Tree,
    nodes: Vec<(NodeId, &'static str)>,
}

/// A tree rooted at `root` with every path of `paths` (relative, `/` as separator); the last
/// name of a path ending in `.sys` or `.iso` is a large file.
fn build(root: &str, paths: &[&'static str]) -> Built {
    let mut b = TreeBuilder::new(Path::new(root));
    let mut nodes: Vec<(NodeId, &'static str)> = Vec::new();
    for &path in paths {
        let mut parent = b.root();
        let names: Vec<&str> = path.split('/').collect();
        for (i, name) in names.iter().enumerate() {
            let prefix = names[..=i].join("/");
            if let Some(&(id, _)) = nodes.iter().find(|(_, p)| *p == prefix) {
                parent = id;
                continue;
            }
            let last = i + 1 == names.len();
            let file = Path::new(name)
                .extension()
                .is_some_and(|ext| ext == "sys" || ext == "iso");
            let id = if last && file {
                b.add_file(parent, OsStr::new(name), 2_000_000_000)
            } else {
                let id = b.add_dir(parent, OsStr::new(name));
                b.add_loose(id, 1_000_000, 1);
                id
            };
            nodes.push((id, Box::leak(prefix.into_boxed_str())));
            parent = id;
        }
    }
    Built {
        tree: b.finish(true),
        nodes,
    }
}

const MAC_TREE: &[&str] = &[
    "Users/ana/Library/Caches/com.apple.Safari",
    "Users/ana/Library/Developer/Xcode/DerivedData",
    "Users/ana/Developer/barrendero",
    "Users/ana/Downloads/Instaladores",
    "Users/ana/Movies/Final Cut Library",
    "Users/Shared/Proyectos",
    "Users/otro",
    "Applications/Xcode.app/Contents",
    "Applications/Barrendero.app/Contents/MacOS",
    "System/Library/Caches",
    "Library/Caches",
    "private/var/folders/xy",
    "usr/local",
    "opt/homebrew",
    ".Spotlight-V100/Store-V2",
];

const WIN_TREE: &[&str] = &[
    "Users/ana/AppData/Local/Temp",
    "Users/ana/AppData/Local/Docker",
    "Users/ana/AppData/Roaming/npm-cache",
    "Users/ana/source/monorepo",
    "Users/ana/Downloads/ubuntu.iso",
    "Users/ana/OneDrive/Escritorio/notas",
    "Users/Public/Documents",
    "SteamLibrary/Cyberpunk 2077",
    "Program Files/Steam",
    "Program Files (x86)/Common Files",
    "Windows/WinSxS",
    "ProgramData/Microsoft",
    "$Recycle.Bin/S-1-5-21",
    "pagefile.sys",
    "hiberfil.sys",
    "Games/juego",
];

#[track_caller]
fn assert_coherent(protector: &Protector, built: &Built) {
    let nodes = ProtectedNodes::resolve(protector, &built.tree);
    let root = built.tree.root();
    assert!(nodes.is_protected(&built.tree, root));
    assert!(protector.check(&built.tree.path(root)).is_some());
    for &(id, rel) in &built.nodes {
        // The path as the system of the rules writes it: `Tree::path` joins with the separator
        // of the machine running the tests, and `\\` is an ordinary character in a macOS name.
        let sep = match protector.os() {
            Os::MacOs => "/",
            Os::Windows => "\\",
        };
        let root_path = built.tree.root_path().to_string_lossy();
        let path = PathBuf::from(format!(
            "{}{sep}{}",
            root_path.trim_end_matches(['/', '\\']),
            rel.replace('/', sep)
        ));
        assert_eq!(
            nodes.is_protected(&built.tree, id),
            protector.check(&path).is_some(),
            "node and path disagree on {rel} ({})",
            path.display()
        );
    }
}

#[test]
fn same_answer_for_a_node_and_its_path_on_macos() {
    assert_coherent(&mac(), &build("/", MAC_TREE));
    assert_coherent(&mac(), &build("/Volumes/T7", MAC_TREE));
}

#[test]
fn same_answer_for_a_node_and_its_path_on_windows() {
    assert_coherent(&win(), &build(r"C:\", WIN_TREE));
    assert_coherent(&win(), &build(r"D:\", WIN_TREE));
}

#[test]
fn nodes_of_a_macos_tree() {
    let p = mac();
    let built = build("/", MAC_TREE);
    let nodes = ProtectedNodes::resolve(&p, &built.tree);
    let is = |rel: &str| {
        let &(id, _) = built.nodes.iter().find(|(_, p)| *p == rel).unwrap();
        nodes.is_protected(&built.tree, id)
    };
    for rel in [
        "Users",
        "Users/ana",
        "Users/ana/Library",
        "Users/ana/Downloads",
        "Users/Shared",
        "Users/otro",
        "Applications",
        "Applications/Barrendero.app/Contents/MacOS",
        "System/Library/Caches",
        "private/var/folders/xy",
    ] {
        assert!(is(rel), "{rel} should be protected");
    }
    for rel in [
        "Users/ana/Library/Caches",
        "Users/ana/Developer",
        "Users/Shared/Proyectos",
        "Applications/Xcode.app",
        "opt/homebrew",
    ] {
        assert!(!is(rel), "{rel} should not be protected");
    }
}

#[test]
fn a_scan_inside_a_protected_folder() {
    let p = mac();
    let built = build("/System", &["Library/Caches"]);
    let nodes = ProtectedNodes::resolve(&p, &built.tree);
    for &(id, _) in &built.nodes {
        assert!(nodes.is_protected(&built.tree, id));
    }
}

// Marca en las vistas y en los hijos (spec folder-explorer)

mod in_views {
    use super::*;
    use crate::children::{ChildrenRequest, children_by_size};
    use crate::kind::Classifier;
    use crate::view::{MIN_FRACTION, ViewRequest, view};

    fn id(built: &Built, rel: &str) -> NodeId {
        built.nodes.iter().find(|(_, p)| *p == rel).unwrap().0
    }

    fn protected_names(
        built: &Built,
        protector: &Protector,
        focus: NodeId,
        depth: u8,
    ) -> Vec<String> {
        let classifier = Classifier::new(protector.os(), None, true);
        let nodes = ProtectedNodes::resolve(protector, &built.tree);
        let v = view(
            &built.tree,
            &classifier,
            &nodes,
            &ViewRequest {
                focus,
                depth,
                min_fraction: MIN_FRACTION,
            },
        )
        .unwrap();
        // Same answer as asking the node directly, with loose files never protected.
        for block in &v.nodes {
            match block.id {
                Some(node) => assert_eq!(block.protected, nodes.is_protected(&built.tree, node)),
                None => assert!(!block.protected),
            }
        }
        v.nodes
            .iter()
            .filter(|block| block.protected)
            .map(|block| block.name.clone())
            .collect()
    }

    #[test]
    fn view_of_the_macos_root() {
        let built = build("/", MAC_TREE);
        let names = protected_names(&built, &mac(), built.tree.root(), 2);
        for name in [
            "/",
            "Users",
            "Applications",
            "System",
            "Library",
            "private",
            "usr",
        ] {
            assert!(names.iter().any(|n| n == name), "{name} in {names:?}");
        }
        assert!(!names.iter().any(|n| n == "opt"));
    }

    #[test]
    fn view_inside_a_protected_folder_inherits() {
        let built = build("/", MAC_TREE);
        let names = protected_names(&built, &mac(), id(&built, "System"), 3);
        assert_eq!(names, ["System", "Library", "Caches"]);
    }

    fn children(built: &Built, protector: &Protector, node: NodeId) -> Vec<(String, bool)> {
        let classifier = Classifier::new(protector.os(), None, true);
        let nodes = ProtectedNodes::resolve(protector, &built.tree);
        children_by_size(
            &built.tree,
            &classifier,
            &nodes,
            ChildrenRequest { node, limit: 100 },
        )
        .unwrap()
        .items
        .into_iter()
        .map(|item| (item.name, item.protected))
        .collect()
    }

    #[test]
    fn children_of_the_windows_drive() {
        let built = build(r"C:\", WIN_TREE);
        let list = children(&built, &win(), built.tree.root());
        for (name, protected) in &list {
            let expected = !matches!(name.as_str(), "SteamLibrary" | "Games");
            assert_eq!(*protected, expected, "{name}");
        }
        assert!(list.iter().any(|(n, p)| n == "pagefile.sys" && *p));
    }

    #[test]
    fn children_of_the_windows_home() {
        let built = build(r"C:\", WIN_TREE);
        let list = children(&built, &win(), id(&built, "Users/ana"));
        for (name, protected) in &list {
            let expected = matches!(name.as_str(), "AppData" | "Downloads" | "OneDrive");
            assert_eq!(*protected, expected, "{name}");
        }
        let local = children(&built, &win(), id(&built, "Users/ana/AppData/Local"));
        assert!(local.iter().all(|(_, protected)| !protected), "{local:?}");
    }
}

// Nodes grafted after a partial deletion (add-folder-deletion, D2)

/// Grafts, under the free folder `free` of a tree rooted at `root`, a fresh scan whose folders
/// are named like protected ones, and checks that none of them is protected: inside a folder
/// that is not protected nothing can be, because every ancestor of a protected path is.
fn assert_grafted_nodes_are_free(protector: &Protector, root: &str, free: &[&str]) {
    let mut b = TreeBuilder::new(Path::new(root));
    let mut parent = b.root();
    for name in free {
        parent = b.add_dir(parent, OsStr::new(name));
    }
    let mut tree = b.finish(true);
    let target = NodeId::from_index(free.len());
    let nodes = ProtectedNodes::resolve(protector, &tree);
    assert!(!nodes.is_protected(&tree, target));

    let mut fresh = TreeBuilder::new(&tree.path(target));
    for name in [
        "System",
        "Windows",
        "Library",
        "Desktop",
        "Program Files",
        "Users",
    ] {
        let dir = fresh.add_dir(fresh.root(), OsStr::new(name));
        fresh.add_dir(dir, OsStr::new("Caches"));
    }
    let fresh = fresh.finish(true);
    let before = tree.len();
    assert!(tree.replace_contents(target, &fresh));
    for index in before..tree.len() {
        let id = NodeId::from_index(index);
        let path = tree.path(id);
        assert_eq!(
            protector.check(&path),
            None,
            "{} is protected",
            path.display()
        );
        assert!(
            !nodes.is_protected(&tree, id),
            "{} is marked",
            path.display()
        );
    }
}

#[test]
fn grafted_nodes_are_never_protected() {
    assert_grafted_nodes_are_free(&mac(), "/", &["Users", "ana", "Library", "Developer"]);
    assert_grafted_nodes_are_free(
        &win(),
        r"C:\",
        &["Users", "ana", "AppData", "Local", "Temp"],
    );
}

/// A tree of `root` down to `chain`, the last of which is grafted again with `fresh` names
/// below it (add-folder-rescan, D1). The marks resolved before grafting do not know the new
/// nodes; resolving again does, and the rules keep saying no to them.
fn assert_rescan_keeps_protected(
    protector: &Protector,
    root: &str,
    chain: &[&str],
    fresh: &[&str],
) {
    let mut b = TreeBuilder::new(Path::new(root));
    let mut parent = b.root();
    for name in chain {
        parent = b.add_dir(parent, OsStr::new(name));
    }
    let mut tree = b.finish(true);
    let target = NodeId::from_index(chain.len());
    let mut graft = TreeBuilder::new(&tree.path(target));
    for name in fresh {
        graft.add_dir(graft.root(), OsStr::new(name));
    }
    let graft = graft.finish(true);
    assert!(tree.replace_contents(target, &graft));

    let nodes = ProtectedNodes::resolve(protector, &tree);
    // The path as the rules' OS writes it: `tree.path()` joins with the separator of the machine
    // running the test, so on Windows the macOS tree would come out as `/Users\ana\Desktop`.
    let separator = if root.starts_with('/') { "/" } else { "\\" };
    for child in tree.children(target).collect::<Vec<_>>() {
        let name = tree.name(child);
        let path = format!(
            "{root}{}",
            chain
                .iter()
                .copied()
                .chain([name])
                .collect::<Vec<_>>()
                .join(separator)
        );
        assert!(nodes.is_protected(&tree, child), "{path} is not marked");
        assert!(
            protector.check(Path::new(&path)).is_some(),
            "{path} is not protected"
        );
    }
}

#[test]
fn protected_folders_keep_their_lock_after_a_rescan() {
    assert_rescan_keeps_protected(
        &mac(),
        "/",
        &["Users", "ana"],
        &["Documents", "Library", "Desktop"],
    );
    assert_rescan_keeps_protected(&win(), r"C:\", &["Users", "ana"], &["AppData", "Documents"]);
}
