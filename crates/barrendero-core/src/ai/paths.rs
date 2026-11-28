//! Paths as Claude sees them: with the separator of the scanned system and the user's home
//! folder shortened to `~`, so that the user name never leaves the machine (RF-AI-2).

use std::path::Path;

use crate::kind::Os;
use crate::tree::{NodeId, Tree};

fn separator(os: Os) -> char {
    match os {
        Os::MacOs => '/',
        Os::Windows => '\\',
    }
}

/// The full path of `id` with the separator of `os`, whatever system runs the code, and the
/// home folder `home` shortened to `~` (`~/Library`, `~\AppData`). Another user's folder is
/// left as it is. On Windows the home folder is compared ignoring case, like the file system.
pub fn display_path(tree: &Tree, os: Os, home: Option<&Path>, id: NodeId) -> String {
    let sep = separator(os);
    let mut names = Vec::new();
    let mut current = id;
    while let Some(parent) = tree.parent(current) {
        names.push(tree.name(current));
        current = parent;
    }
    let mut out = tree.root_path().to_string_lossy().into_owned();
    for name in names.iter().rev() {
        if !out.ends_with(sep) {
            out.push(sep);
        }
        out.push_str(name);
    }
    match home {
        Some(home) => shorten_home(&out, &home.to_string_lossy(), os),
        None => out,
    }
}

/// `path` with `home` at its start replaced by `~`, only on a whole folder name.
fn shorten_home(path: &str, home: &str, os: Os) -> String {
    let sep = separator(os);
    let home = home.trim_end_matches(sep);
    if home.is_empty() || path.len() < home.len() {
        return path.to_owned();
    }
    let (head, tail) = path.split_at(home.len());
    let same = match os {
        Os::MacOs => head == home,
        Os::Windows => head.eq_ignore_ascii_case(home),
    };
    if same && (tail.is_empty() || tail.starts_with(sep)) {
        format!("~{tail}")
    } else {
        path.to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_home_folder_is_shortened_on_macos() {
        let home = "/Users/ana";
        assert_eq!(shorten_home("/Users/ana", home, Os::MacOs), "~");
        assert_eq!(
            shorten_home("/Users/ana/Library/Caches", home, Os::MacOs),
            "~/Library/Caches"
        );
        assert_eq!(
            shorten_home("/Users/anabel/Library", home, Os::MacOs),
            "/Users/anabel/Library"
        );
        assert_eq!(
            shorten_home("/Users/luis/Library", home, Os::MacOs),
            "/Users/luis/Library"
        );
        assert_eq!(shorten_home("/Library", home, Os::MacOs), "/Library");
        assert_eq!(
            shorten_home("/Users/ana/x", "/Users/ana/", Os::MacOs),
            "~/x"
        );
    }

    #[test]
    fn the_home_folder_is_shortened_on_windows_ignoring_case() {
        let home = r"C:\Users\ana";
        assert_eq!(
            shorten_home(r"C:\Users\ana\AppData\Local", home, Os::Windows),
            r"~\AppData\Local"
        );
        assert_eq!(
            shorten_home(r"c:\users\ANA\AppData", home, Os::Windows),
            r"~\AppData"
        );
        assert_eq!(
            shorten_home(r"C:\Users\anabel", home, Os::Windows),
            r"C:\Users\anabel"
        );
        assert_eq!(
            shorten_home(r"C:\Windows", home, Os::Windows),
            r"C:\Windows"
        );
    }

    #[test]
    fn an_empty_home_changes_nothing() {
        assert_eq!(shorten_home("/Users/ana", "", Os::MacOs), "/Users/ana");
        assert_eq!(shorten_home("/a", "/", Os::MacOs), "/a");
    }
}
