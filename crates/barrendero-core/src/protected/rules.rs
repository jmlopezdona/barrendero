//! The tables of protected paths (RF-PRT-1, design D1 of `add-protected-paths`). Fixed in the
//! code: they are a safety net, not a preference. On Windows `C:` stands for the system drive.

/// macOS: protected with everything inside.
pub const MACOS_SUBTREE: &[&str] = &[
    "/System", "/Library", "/private", "/usr", "/bin", "/sbin", "/dev",
];

/// macOS: protected themselves, not what they hold.
pub const MACOS_ITSELF: &[&str] = &["/Applications", "/Volumes", "/Users"];

/// macOS: each direct child is protected itself (the users' folders and `Shared`).
pub const MACOS_USERS: &[&str] = &["/Users"];

/// macOS: standard folders of the home folder, protected themselves.
pub const MACOS_HOME: &[&str] = &[
    "Desktop",
    "Documents",
    "Downloads",
    "Pictures",
    "Music",
    "Movies",
    "Public",
    "Library",
];

/// macOS: folders the system keeps at the root of every volume, with everything inside.
pub const MACOS_VOLUME_SUBTREE: &[&str] = &[
    ".Spotlight-V100",
    ".fseventsd",
    ".DocumentRevisions-V100",
    ".Trashes",
];

/// Windows 11: protected with everything inside.
pub const WINDOWS_SUBTREE: &[&str] = &[
    r"C:\Windows",
    r"C:\Program Files",
    r"C:\Program Files (x86)",
    r"C:\ProgramData",
];

/// Windows 11: protected themselves, not what they hold.
pub const WINDOWS_ITSELF: &[&str] = &[r"C:\Users"];

/// Windows 11: each direct child is protected itself (the users' folders, `Public`, `Default`).
pub const WINDOWS_USERS: &[&str] = &[r"C:\Users"];

/// Windows 11: standard folders of the home folder, protected themselves.
pub const WINDOWS_HOME: &[&str] = &[
    "Desktop",
    "Documents",
    "Downloads",
    "Pictures",
    "Music",
    "Videos",
    "AppData",
    r"AppData\Local",
    r"AppData\LocalLow",
    r"AppData\Roaming",
];

/// Windows 11: folders the system keeps at the root of every drive, with everything inside.
pub const WINDOWS_VOLUME_SUBTREE: &[&str] = &["System Volume Information", "$Recycle.Bin"];

/// Windows 11: files at the root of a drive, protected themselves.
pub const WINDOWS_VOLUME_ITSELF: &[&str] = &["pagefile.sys", "hiberfil.sys", "swapfile.sys"];
