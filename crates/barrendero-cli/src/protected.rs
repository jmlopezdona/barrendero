//! `barrendero-cli protected`: whether each path is protected (RF-PRT-1) and why, with the rules
//! of this machine, plus what the deletion guard (RF-PRT-2) would say. Read-only.

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use barrendero_core::protected::{Protection, Protector};

pub fn run(paths: &[PathBuf]) -> ExitCode {
    let protector = Protector::for_this_machine();
    for path in paths {
        println!("{}", describe(&protector, path));
    }
    ExitCode::SUCCESS
}

/// One line per path: the rule that protects it as written, and the guard's answer, which also
/// checks the real path of its folder on disk.
fn describe(protector: &Protector, path: &Path) -> String {
    let check = match protector.check(path) {
        None => "free".to_owned(),
        Some(protection) => format!("protected ({})", reason(&protection)),
    };
    let guard = match protector.guard(path) {
        Ok(()) => "guard: allowed".to_owned(),
        Err(error) => format!("guard: refused ({})", reason(&error.protection)),
    };
    format!("{}\t{check}\t{guard}", path.display())
}

fn reason(protection: &Protection) -> String {
    match protection {
        Protection::Itself => "itself".to_owned(),
        Protection::Inside(rule) => format!("inside {rule}"),
        Protection::Contains(rule) => format!("contains {rule}"),
    }
}

#[cfg(test)]
mod tests {
    use barrendero_core::kind::Os;
    use barrendero_core::protected::ProtectedInputs;
    use clap::Parser;

    use super::*;
    use crate::{Cli, Command};

    #[test]
    fn parses_several_paths() {
        let cli = Cli::try_parse_from(["barrendero-cli", "protected", "/System/Library", "/tmp"])
            .unwrap();
        let Command::Protected { paths } = cli.command else {
            panic!("not the protected command");
        };
        assert_eq!(
            paths,
            [PathBuf::from("/System/Library"), PathBuf::from("/tmp")]
        );
        assert!(Cli::try_parse_from(["barrendero-cli", "protected"]).is_err());
    }

    #[test]
    fn describes_the_rule() {
        let protector = Protector::new(
            Os::MacOs,
            &ProtectedInputs {
                home: Some(PathBuf::from("/srv/ana")),
                ..ProtectedInputs::default()
            },
        );
        let line = describe(&protector, Path::new("/System/Library"));
        assert!(line.contains("protected (inside /System)"), "{line}");
        assert!(line.contains("guard: refused"), "{line}");
        let line = describe(&protector, Path::new("/srv/ana/Downloads/foo"));
        assert!(line.contains("\tfree\t"), "{line}");
        let line = describe(&protector, Path::new("/srv"));
        assert!(line.contains("protected (contains /srv/ana)"), "{line}");
    }
}
