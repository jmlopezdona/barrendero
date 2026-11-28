//! The user's settings (add-language-setting, design D3): `settings.json` in the app's config
//! folder (the app gives it; tests use `tempfile`).
//!
//! Reading never fails: a missing, unreadable or damaged file, or a field with an unknown value,
//! gives the default of what cannot be read and keeps the rest. Writing is atomic (a temporary
//! file in the same folder, then `rename`), so a crash never leaves the file half written.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::language::Language;

/// Name of the settings file inside the app's config folder.
pub const FILE_NAME: &str = "settings.json";

/// Version of the file's shape, written in `version`.
const VERSION: u64 = 1;

/// Marks the temporary file written before the `rename`.
const TMP_MARK: &str = ".tmp-";

/// The language the user chose in Settings.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum LanguageChoice {
    /// Follow the OS's preferred languages (RNF-9): the default.
    #[default]
    System,
    Es,
    En,
}

/// The appearance the user chose in Settings (add-light-theme).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum AppearanceChoice {
    /// Follow the light or dark mode of macOS / Windows: the default.
    #[default]
    System,
    Light,
    Dark,
}

/// The theme the window is shown with.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Light,
    Dark,
}

/// The Claude model the AI uses (add-ai-folder-explain): an alias of Claude Code's `--model`, so
/// it always means the current model of that family.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum AiModel {
    Fable,
    /// The default (decision of the user, 2026-11-28).
    #[default]
    Opus,
    Sonnet,
    Haiku,
}

impl AiModel {
    /// The value of Claude Code's `--model` for this choice.
    pub fn alias(self) -> &'static str {
        match self {
            AiModel::Fable => "fable",
            AiModel::Opus => "opus",
            AiModel::Sonnet => "sonnet",
            AiModel::Haiku => "haiku",
        }
    }
}

/// «Inteligencia Artificial» in Settings (add-ai-folder-explain): off until the user turns it on.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AiSettings {
    pub enabled: bool,
    pub model: AiModel,
}

/// Everything the user can change in Settings.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Settings {
    pub language: LanguageChoice,
    pub appearance: AppearanceChoice,
    pub ai: AiSettings,
}

/// The theme for a choice and the theme the system gives (dark if the system does not say).
pub fn effective_theme(choice: AppearanceChoice, system: Option<Theme>) -> Theme {
    match choice {
        AppearanceChoice::System => system.unwrap_or(Theme::Dark),
        AppearanceChoice::Light => Theme::Light,
        AppearanceChoice::Dark => Theme::Dark,
    }
}

/// The language the interface uses for a choice and the language the system gives.
pub fn effective_language(choice: LanguageChoice, system: Language) -> Language {
    match choice {
        LanguageChoice::System => system,
        LanguageChoice::Es => Language::Es,
        LanguageChoice::En => Language::En,
    }
}

/// One field of the file, or its default if it is missing or holds something unknown.
fn field<T: for<'de> Deserialize<'de> + Default>(object: &Map<String, Value>, key: &str) -> T {
    object
        .get(key)
        .and_then(|value| T::deserialize(value).ok())
        .unwrap_or_default()
}

/// The settings in the bytes of a settings file. Never fails (see the module docs).
pub fn parse(bytes: &[u8]) -> Settings {
    match serde_json::from_slice::<Value>(bytes) {
        Ok(Value::Object(object)) => Settings {
            language: field(&object, "language"),
            appearance: field(&object, "appearance"),
            ai: parse_ai(object.get("ai")),
        },
        _ => Settings::default(),
    }
}

/// The AI settings, field by field: an unknown model keeps `enabled`, and the other way round.
fn parse_ai(value: Option<&Value>) -> AiSettings {
    match value {
        Some(Value::Object(object)) => AiSettings {
            enabled: field(object, "enabled"),
            model: field(object, "model"),
        },
        _ => AiSettings::default(),
    }
}

/// The bytes of a settings file for `settings`.
pub fn to_bytes(settings: &Settings) -> Vec<u8> {
    let value = serde_json::json!({
        "version": VERSION,
        "language": settings.language,
        "appearance": settings.appearance,
        "ai": settings.ai,
    });
    let mut bytes = serde_json::to_vec_pretty(&value).unwrap_or_default();
    bytes.push(b'\n');
    bytes
}

/// The settings file in `dir`.
pub fn file_in(dir: &Path) -> PathBuf {
    dir.join(FILE_NAME)
}

/// The settings saved in `dir`, or the defaults if there is no file or it cannot be read.
pub fn load(dir: &Path) -> Settings {
    fs::read(file_in(dir)).map_or_else(|_| Settings::default(), |bytes| parse(&bytes))
}

/// Saves `settings` in `dir`, creating the folder if needed and replacing the file only once the
/// new one is whole on disk.
///
/// # Errors
///
/// If the folder cannot be created or the file cannot be written (no permission, disk full).
pub fn save(dir: &Path, settings: &Settings) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let target = file_in(dir);
    let tmp = dir.join(format!("{FILE_NAME}{TMP_MARK}{}", std::process::id()));
    let written = (|| {
        let mut file = File::create(&tmp)?;
        file.write_all(&to_bytes(settings))?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp, &target)
    })();
    if written.is_err() {
        // Best effort: a leftover temporary file is harmless, but there is no reason to keep it.
        let _ = fs::remove_file(&tmp);
    }
    written
}

#[cfg(test)]
mod tests {
    use super::*;

    const CHOICES: [LanguageChoice; 3] = [
        LanguageChoice::System,
        LanguageChoice::Es,
        LanguageChoice::En,
    ];

    const APPEARANCES: [AppearanceChoice; 3] = [
        AppearanceChoice::System,
        AppearanceChoice::Light,
        AppearanceChoice::Dark,
    ];

    const MODELS: [AiModel; 4] = [
        AiModel::Fable,
        AiModel::Opus,
        AiModel::Sonnet,
        AiModel::Haiku,
    ];

    #[test]
    fn every_ai_choice_survives_a_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        for enabled in [false, true] {
            for model in MODELS {
                let settings = Settings {
                    language: LanguageChoice::Es,
                    appearance: AppearanceChoice::Dark,
                    ai: AiSettings { enabled, model },
                };
                save(dir.path(), &settings).unwrap();
                assert_eq!(load(dir.path()), settings);
            }
        }
    }

    #[test]
    fn the_ai_is_off_and_opus_by_default() {
        assert_eq!(
            Settings::default().ai,
            AiSettings {
                enabled: false,
                model: AiModel::Opus
            }
        );
        assert_eq!(AiModel::default().alias(), "opus");
    }

    #[test]
    fn a_file_without_the_ai_keeps_the_rest() {
        // A settings.json written by 3.6 (add-light-theme) has no `ai`.
        let settings = parse(br#"{"version": 1, "language": "en", "appearance": "light"}"#);
        assert_eq!(settings.language, LanguageChoice::En);
        assert_eq!(settings.appearance, AppearanceChoice::Light);
        assert_eq!(settings.ai, AiSettings::default());
    }

    #[test]
    fn an_unknown_model_gives_opus_and_keeps_the_rest() {
        for bytes in [
            &br#"{"language": "es", "ai": {"enabled": true, "model": "gpt"}}"#[..],
            br#"{"language": "es", "ai": {"enabled": true, "model": 4}}"#,
            br#"{"language": "es", "ai": {"enabled": true}}"#,
        ] {
            let settings = parse(bytes);
            assert_eq!(settings.language, LanguageChoice::Es, "{bytes:?}");
            assert!(settings.ai.enabled, "{bytes:?}");
            assert_eq!(settings.ai.model, AiModel::Opus, "{bytes:?}");
        }
    }

    #[test]
    fn a_damaged_ai_section_gives_its_defaults_and_keeps_the_rest() {
        for bytes in [
            &br#"{"appearance": "dark", "ai": "yes"}"#[..],
            br#"{"appearance": "dark", "ai": {"enabled": "yes", "model": "haiku"}}"#,
            br#"{"appearance": "dark", "ai": null}"#,
        ] {
            let settings = parse(bytes);
            assert_eq!(settings.appearance, AppearanceChoice::Dark, "{bytes:?}");
            assert!(!settings.ai.enabled, "{bytes:?}");
        }
        // Each field on its own: a bad `enabled` does not lose a good model.
        let settings = parse(br#"{"ai": {"enabled": "yes", "model": "haiku"}}"#);
        assert_eq!(settings.ai.model, AiModel::Haiku);
    }

    #[test]
    fn saving_the_ai_keeps_the_language_and_the_appearance() {
        let dir = tempfile::tempdir().unwrap();
        let mut settings = Settings {
            language: LanguageChoice::En,
            appearance: AppearanceChoice::Light,
            ..Settings::default()
        };
        save(dir.path(), &settings).unwrap();
        settings.ai = AiSettings {
            enabled: true,
            model: AiModel::Sonnet,
        };
        save(dir.path(), &settings).unwrap();
        let loaded = load(dir.path());
        assert_eq!(loaded.language, LanguageChoice::En);
        assert_eq!(loaded.appearance, AppearanceChoice::Light);
        assert_eq!(loaded.ai.model, AiModel::Sonnet);
    }

    #[test]
    fn the_model_serializes_in_lower_case() {
        let text = String::from_utf8(to_bytes(&Settings {
            ai: AiSettings {
                enabled: true,
                model: AiModel::Haiku,
            },
            ..Settings::default()
        }))
        .unwrap();
        let value: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["ai"]["enabled"], true);
        assert_eq!(value["ai"]["model"], "haiku");
        for model in MODELS {
            assert_eq!(serde_json::to_value(model).unwrap(), model.alias());
        }
    }

    #[test]
    fn every_choice_survives_a_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        for language in CHOICES {
            for appearance in APPEARANCES {
                let settings = Settings {
                    language,
                    appearance,
                    ..Settings::default()
                };
                save(dir.path(), &settings).unwrap();
                assert_eq!(load(dir.path()), settings);
            }
        }
    }

    #[test]
    fn a_file_without_the_appearance_keeps_the_language() {
        // A settings.json written by 3.5 (add-language-setting) has no `appearance`.
        let settings = parse(br#"{"version": 1, "language": "en"}"#);
        assert_eq!(settings.language, LanguageChoice::En);
        assert_eq!(settings.appearance, AppearanceChoice::System);
    }

    #[test]
    fn an_unknown_appearance_gives_the_system_and_keeps_the_language() {
        for bytes in [
            &br#"{"language": "es", "appearance": "sepia"}"#[..],
            br#"{"language": "es", "appearance": 3}"#,
            br#"{"language": "es", "appearance": null}"#,
        ] {
            let settings = parse(bytes);
            assert_eq!(settings.language, LanguageChoice::Es, "{bytes:?}");
            assert_eq!(settings.appearance, AppearanceChoice::System, "{bytes:?}");
        }
    }

    #[test]
    fn saving_one_setting_keeps_the_other() {
        let dir = tempfile::tempdir().unwrap();
        let mut settings = Settings {
            language: LanguageChoice::En,
            ..Settings::default()
        };
        save(dir.path(), &settings).unwrap();
        settings.appearance = AppearanceChoice::Dark;
        save(dir.path(), &settings).unwrap();
        assert_eq!(load(dir.path()), settings);
        settings.language = LanguageChoice::Es;
        save(dir.path(), &settings).unwrap();
        assert_eq!(load(dir.path()).appearance, AppearanceChoice::Dark);
    }

    #[test]
    fn the_effective_theme_follows_the_choice() {
        for system in [Some(Theme::Light), Some(Theme::Dark)] {
            assert_eq!(
                effective_theme(AppearanceChoice::System, system),
                system.unwrap()
            );
            assert_eq!(
                effective_theme(AppearanceChoice::Light, system),
                Theme::Light
            );
            assert_eq!(effective_theme(AppearanceChoice::Dark, system), Theme::Dark);
        }
        assert_eq!(effective_theme(AppearanceChoice::System, None), Theme::Dark);
    }

    #[test]
    fn the_appearance_serializes_in_lower_case() {
        assert_eq!(
            serde_json::to_string(&AppearanceChoice::System).unwrap(),
            "\"system\""
        );
        assert_eq!(serde_json::to_string(&Theme::Light).unwrap(), "\"light\"");
    }

    #[test]
    fn the_file_says_the_version_and_the_choice() {
        let text = String::from_utf8(to_bytes(&Settings {
            language: LanguageChoice::En,
            appearance: AppearanceChoice::Light,
            ..Settings::default()
        }))
        .unwrap();
        let value: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["version"], 1);
        assert_eq!(value["language"], "en");
        assert_eq!(value["appearance"], "light");
    }

    #[test]
    fn no_file_gives_the_defaults_and_creates_nothing() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(load(dir.path()), Settings::default());
        assert_eq!(Settings::default().language, LanguageChoice::System);
        assert!(!file_in(dir.path()).exists());
    }

    #[test]
    fn a_damaged_or_unknown_file_gives_the_defaults() {
        for bytes in [
            &b"not json"[..],
            b"",
            b"[1, 2]",
            b"\"en\"",
            br#"{"language": "fr"}"#,
            br#"{"language": 3}"#,
            br#"{"language": null}"#,
            b"\xff\xfe",
        ] {
            assert_eq!(parse(bytes), Settings::default(), "{bytes:?}");
        }
    }

    #[test]
    fn unknown_fields_are_ignored_without_losing_the_known_ones() {
        let settings = parse(br#"{"version": 7, "zoom": 2, "language": "es"}"#);
        assert_eq!(settings.language, LanguageChoice::Es);
    }

    #[test]
    fn saving_creates_the_folder_and_leaves_no_temporary_file() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("config").join("barrendero");
        save(
            &dir,
            &Settings {
                language: LanguageChoice::Es,
                ..Settings::default()
            },
        )
        .unwrap();
        let names: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        assert_eq!(names, [FILE_NAME]);
    }

    #[test]
    fn saving_over_a_damaged_file_repairs_it() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(file_in(dir.path()), b"{ broken").unwrap();
        save(
            dir.path(),
            &Settings {
                language: LanguageChoice::En,
                ..Settings::default()
            },
        )
        .unwrap();
        assert_eq!(load(dir.path()).language, LanguageChoice::En);
    }

    #[cfg(unix)]
    #[test]
    fn a_read_only_folder_fails_to_save_and_keeps_the_previous_settings() {
        use std::os::unix::fs::PermissionsExt;

        let dir = tempfile::tempdir().unwrap();
        let previous = Settings {
            language: LanguageChoice::Es,
            ..Settings::default()
        };
        save(dir.path(), &previous).unwrap();
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o555)).unwrap();
        let result = save(
            dir.path(),
            &Settings {
                language: LanguageChoice::En,
                ..Settings::default()
            },
        );
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o755)).unwrap();
        assert!(result.is_err());
        assert_eq!(load(dir.path()), previous);
    }

    #[test]
    fn the_effective_language_follows_the_choice() {
        for system in [Language::Es, Language::En] {
            assert_eq!(effective_language(LanguageChoice::System, system), system);
            assert_eq!(effective_language(LanguageChoice::Es, system), Language::Es);
            assert_eq!(effective_language(LanguageChoice::En, system), Language::En);
        }
    }

    #[test]
    fn the_choice_serializes_in_lower_case() {
        assert_eq!(
            serde_json::to_string(&LanguageChoice::System).unwrap(),
            "\"system\""
        );
        assert_eq!(
            serde_json::to_string(&LanguageChoice::Es).unwrap(),
            "\"es\""
        );
    }
}
