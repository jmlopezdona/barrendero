//! Fixed classification rules (design D1 of `add-folder-views`, `docs/02-arquitectura.md` §4.2).
//!
//! Paths start with `~` for the home folder. Windows paths are on the system drive (`C:`). Every
//! comparison ignores case.

use super::Kind;

/// Exact paths on macOS.
pub const MACOS_PATHS: &[(&str, Kind)] = &[
    ("/System", Kind::Sys),
    ("/Library", Kind::Sys),
    ("/private", Kind::Sys),
    ("/usr", Kind::Sys),
    ("/bin", Kind::Sys),
    ("/sbin", Kind::Sys),
    ("/opt", Kind::Sys),
    ("/cores", Kind::Sys),
    ("/Applications", Kind::Apps),
    ("~/Applications", Kind::Apps),
    ("/Users", Kind::Docs),
    ("~/Documents", Kind::Docs),
    ("~/Desktop", Kind::Docs),
    ("~/Downloads", Kind::Docs),
    ("~/Library/Mobile Documents", Kind::Docs),
    ("~/Library/CloudStorage", Kind::Docs),
    ("~/Library", Kind::Cache),
    ("~/Library/Caches", Kind::Cache),
    ("/Library/Caches", Kind::Cache),
    ("/private/var/folders", Kind::Cache),
    ("~/Library/Developer", Kind::Dev),
    ("~/Development", Kind::Dev),
    ("~/Developer", Kind::Dev),
    ("~/Library/Containers/com.docker.docker", Kind::Dev),
    ("~/Library/Android", Kind::Dev),
    ("~/Library/pnpm", Kind::Dev),
    ("/Library/Developer", Kind::Dev),
    ("~/go", Kind::Dev),
    ("~/AndroidStudioProjects", Kind::Dev),
    ("~/Movies", Kind::Media),
    ("~/Music", Kind::Media),
    ("~/Pictures", Kind::Media),
];

/// Exact paths on Windows 11.
pub const WINDOWS_PATHS: &[(&str, Kind)] = &[
    (r"C:\Windows", Kind::Sys),
    (r"C:\ProgramData", Kind::Sys),
    (r"C:\$Recycle.Bin", Kind::Sys),
    (r"C:\Recovery", Kind::Sys),
    (r"C:\System Volume Information", Kind::Sys),
    (r"C:\Program Files", Kind::Apps),
    (r"C:\Program Files (x86)", Kind::Apps),
    (r"~\AppData\Local\Programs", Kind::Apps),
    (r"C:\Users", Kind::Docs),
    (r"~\Documents", Kind::Docs),
    (r"~\Desktop", Kind::Docs),
    (r"~\Downloads", Kind::Docs),
    (r"~\OneDrive", Kind::Docs),
    (r"~\AppData", Kind::Cache),
    (r"C:\Windows\Temp", Kind::Cache),
    (r"~\source", Kind::Dev),
    (r"~\AppData\Local\Docker", Kind::Dev),
    (r"~\go", Kind::Dev),
    (r"~\Development", Kind::Dev),
    (r"~\scoop", Kind::Dev),
    (r"~\AndroidStudioProjects", Kind::Dev),
    (r"~\Videos", Kind::Media),
    (r"~\Music", Kind::Media),
    (r"~\Pictures", Kind::Media),
];

/// Folder or file names, anywhere, on both systems.
pub const COMMON_NAMES: &[(&str, Kind)] = &[
    ("Caches", Kind::Cache),
    ("Cache", Kind::Cache),
    (".cache", Kind::Cache),
    ("Temp", Kind::Cache),
    ("tmp", Kind::Cache),
    ("node_modules", Kind::Dev),
    (".git", Kind::Dev),
    ("DerivedData", Kind::Dev),
    (".gradle", Kind::Dev),
    (".m2", Kind::Dev),
    (".cargo", Kind::Dev),
    (".rustup", Kind::Dev),
    (".npm", Kind::Dev),
    ("npm-cache", Kind::Dev),
    (".nuget", Kind::Dev),
    (".docker", Kind::Dev),
    (".pyenv", Kind::Dev),
    (".venv", Kind::Dev),
    ("venv", Kind::Dev),
    (".colima", Kind::Dev),
    (".nvm", Kind::Dev),
    (".android", Kind::Dev),
    (".vscode", Kind::Dev),
];

/// Names, anywhere, only on Windows.
pub const WINDOWS_NAMES: &[(&str, Kind)] = &[
    ("SteamLibrary", Kind::Media),
    ("XboxGames", Kind::Media),
    // Of any user, not only the one running the app.
    ("AppData", Kind::Cache),
];

/// Folder names that are caches and nothing else, anywhere (harden-ai-explain D1): what is in
/// one of them may keep Claude's «safe». Not `~/Library` nor `AppData`, which are Cache in the
/// legend but also hold the data of apps.
pub const STRICT_CACHE_NAMES: &[&str] = &["Caches", "Cache", ".cache", "Temp", "tmp"];

/// Exact cache paths on macOS, with the same meaning.
pub const MACOS_STRICT_CACHE_PATHS: &[&str] = &[
    "~/Library/Caches",
    "/Library/Caches",
    "/private/var/folders",
];

/// Exact cache paths on Windows 11, with the same meaning.
pub const WINDOWS_STRICT_CACHE_PATHS: &[&str] = &[r"C:\Windows\Temp"];

/// Names that only count inside something that is already Development.
pub const DEV_ONLY_NAMES: &[&str] = &["target"];

/// File names, anywhere.
pub const FILE_NAMES: &[(&str, Kind)] = &[
    ("pagefile.sys", Kind::Sys),
    ("swapfile.sys", Kind::Sys),
    ("hiberfil.sys", Kind::Sys),
    ("sleepimage", Kind::Sys),
    ("Docker.raw", Kind::Dev),
];

/// Name endings (bundles and libraries), for folders and files.
pub const SUFFIXES: &[(&str, Kind)] = &[
    (".app", Kind::Apps),
    (".photoslibrary", Kind::Media),
    (".fcpbundle", Kind::Media),
    (".musiclibrary", Kind::Media),
];

/// File extensions, without the dot.
pub const EXTENSIONS: &[(&str, Kind)] = &[
    // Installers and disk images.
    ("dmg", Kind::Apps),
    ("pkg", Kind::Apps),
    ("iso", Kind::Apps),
    ("msi", Kind::Apps),
    ("exe", Kind::Apps),
    ("appx", Kind::Apps),
    ("msix", Kind::Apps),
    // Virtual machine disks.
    ("vhdx", Kind::Dev),
    ("vmdk", Kind::Dev),
    ("qcow2", Kind::Dev),
    // Video.
    ("mov", Kind::Media),
    ("mp4", Kind::Media),
    ("mkv", Kind::Media),
    ("avi", Kind::Media),
    ("m4v", Kind::Media),
    ("wmv", Kind::Media),
    ("webm", Kind::Media),
    ("mpg", Kind::Media),
    // Audio.
    ("mp3", Kind::Media),
    ("wav", Kind::Media),
    ("flac", Kind::Media),
    ("aiff", Kind::Media),
    ("m4a", Kind::Media),
    ("aac", Kind::Media),
    // Images and camera raw files.
    ("heic", Kind::Media),
    ("jpg", Kind::Media),
    ("jpeg", Kind::Media),
    ("png", Kind::Media),
    ("tif", Kind::Media),
    ("tiff", Kind::Media),
    ("psd", Kind::Media),
    ("raw", Kind::Media),
    ("cr3", Kind::Media),
    ("arw", Kind::Media),
    ("nef", Kind::Media),
    ("dng", Kind::Media),
];
