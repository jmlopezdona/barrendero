//! The user's settings in the app (add-language-setting, design D4): loaded once from
//! `settings.json` in the app's config folder, kept in memory and saved on each change. The
//! language the system gives is read once at start-up.

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use barrendero_core::language::Language;
use barrendero_core::settings::{
    self, AiModel, AiSettings, AppearanceChoice, LanguageChoice, Settings, effective_language,
};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::{menu, theme};

/// Why a setting could not be saved. A code: the UI writes the text. The setting is applied
/// anyway for this session.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "code", rename_all = "camelCase")]
pub enum SaveSettingsError {
    /// The file could not be written; `detail` is the OS's message, untranslated.
    SaveFailed { detail: String },
}

/// The language setting as Settings shows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct LanguageSetting {
    /// What the user chose.
    pub choice: LanguageChoice,
    /// The language of the interface now.
    pub active: Language,
    /// The language the system gives (for «Igual que el sistema (…)»).
    pub system: Language,
}

/// The settings of this run.
#[derive(Debug)]
pub struct SettingsState {
    /// Where `settings.json` lives; `None` if the OS gave no config folder (nothing is saved).
    dir: Option<PathBuf>,
    settings: Settings,
    system: Language,
}

impl SettingsState {
    /// Loads the settings saved in `dir` (or the defaults).
    pub fn load(dir: Option<PathBuf>, system: Language) -> Self {
        let settings = dir
            .as_deref()
            .map_or_else(Settings::default, settings::load);
        Self {
            dir,
            settings,
            system,
        }
    }

    /// The language of the interface.
    pub fn active(&self) -> Language {
        effective_language(self.settings.language, self.system)
    }

    pub fn language_setting(&self) -> LanguageSetting {
        LanguageSetting {
            choice: self.settings.language,
            active: self.active(),
            system: self.system,
        }
    }

    /// Applies `choice` and saves it. The choice stays applied even if saving fails.
    ///
    /// # Errors
    ///
    /// [`SaveSettingsError::SaveFailed`] if the file cannot be written.
    pub fn set_language(&mut self, choice: LanguageChoice) -> Result<Language, SaveSettingsError> {
        self.settings.language = choice;
        self.save()?;
        Ok(self.active())
    }

    /// The appearance chosen in Settings (add-light-theme).
    pub fn appearance(&self) -> AppearanceChoice {
        self.settings.appearance
    }

    /// Applies `choice` and saves it. The choice stays applied even if saving fails.
    ///
    /// # Errors
    ///
    /// [`SaveSettingsError::SaveFailed`] if the file cannot be written.
    pub fn set_appearance(&mut self, choice: AppearanceChoice) -> Result<(), SaveSettingsError> {
        self.settings.appearance = choice;
        self.save()
    }

    /// «Inteligencia Artificial» in Settings (add-ai-folder-explain).
    pub fn ai(&self) -> AiSettings {
        self.settings.ai
    }

    /// Turns the AI on or off and saves it. Applied even if saving fails.
    ///
    /// # Errors
    ///
    /// [`SaveSettingsError::SaveFailed`] if the file cannot be written.
    pub fn set_ai_enabled(&mut self, enabled: bool) -> Result<(), SaveSettingsError> {
        self.settings.ai.enabled = enabled;
        self.save()
    }

    /// Chooses the model of the AI and saves it. Applied even if saving fails.
    ///
    /// # Errors
    ///
    /// [`SaveSettingsError::SaveFailed`] if the file cannot be written.
    pub fn set_ai_model(&mut self, model: AiModel) -> Result<(), SaveSettingsError> {
        self.settings.ai.model = model;
        self.save()
    }

    /// Writes every setting to `settings.json`.
    fn save(&self) -> Result<(), SaveSettingsError> {
        let saved = match &self.dir {
            Some(dir) => settings::save(dir, &self.settings).map_err(|error| error.to_string()),
            None => Err("no configuration folder".to_owned()),
        };
        saved.map_err(|detail| SaveSettingsError::SaveFailed { detail })
    }
}

/// Locks the settings; a poisoned lock still holds valid settings.
pub fn lock(state: &Mutex<SettingsState>) -> MutexGuard<'_, SettingsState> {
    state
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// The interface language (RNF-9): the one chosen in Settings or, with «Igual que el sistema»,
/// the first of the OS's preferred languages that is Spanish or English, or English.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_language(state: State<'_, Mutex<SettingsState>>) -> Language {
    lock(&state).active()
}

/// The language setting: the choice, the active language and the system's.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_language_setting(state: State<'_, Mutex<SettingsState>>) -> LanguageSetting {
    lock(&state).language_setting()
}

/// Chooses the interface language, saves it and rebuilds the macOS app menu. Returns the active
/// language. If it cannot be saved, it is applied anyway and the promise is rejected.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State and the AppHandle by value"
)]
pub(crate) fn set_language_choice(
    app: tauri::AppHandle,
    state: State<'_, Mutex<SettingsState>>,
    choice: LanguageChoice,
) -> Result<Language, SaveSettingsError> {
    let (result, active) = {
        let mut settings = lock(&state);
        let result = settings.set_language(choice);
        (result, settings.active())
    };
    menu::install(&app, active);
    result
}

/// The appearance chosen in Settings: «Igual que el sistema», «Claro» or «Oscuro».
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_appearance_setting(state: State<'_, Mutex<SettingsState>>) -> AppearanceChoice {
    lock(&state).appearance()
}

/// Chooses the appearance: applies the native theme and background to the window and saves it.
/// If it cannot be saved, it is applied anyway and the promise is rejected.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State and the window by value"
)]
pub(crate) fn set_appearance_choice(
    window: tauri::WebviewWindow,
    state: State<'_, Mutex<SettingsState>>,
    choice: AppearanceChoice,
) -> Result<(), SaveSettingsError> {
    let result = lock(&state).set_appearance(choice);
    theme::apply(&window, choice);
    result
}

/// «Inteligencia Artificial» in Settings: whether it is on and the model (add-ai-folder-explain).
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn get_ai_settings(state: State<'_, Mutex<SettingsState>>) -> AiSettings {
    lock(&state).ai()
}

/// Turns the AI on or off. Turning it off does not touch the saved reports. If it cannot be
/// saved, it is applied anyway and the promise is rejected.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn set_ai_enabled(
    state: State<'_, Mutex<SettingsState>>,
    enabled: bool,
) -> Result<(), SaveSettingsError> {
    lock(&state).set_ai_enabled(enabled)
}

/// Chooses the model the AI uses. If it cannot be saved, it is applied anyway and the promise is
/// rejected.
#[tauri::command]
#[specta::specta]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri injects State by value"
)]
pub(crate) fn set_ai_model(
    state: State<'_, Mutex<SettingsState>>,
    model: AiModel,
) -> Result<(), SaveSettingsError> {
    lock(&state).set_ai_model(model)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn without_a_file_it_follows_the_system() {
        let dir = tempfile::tempdir().unwrap();
        let state = SettingsState::load(Some(dir.path().to_owned()), Language::En);
        assert_eq!(
            state.language_setting(),
            LanguageSetting {
                choice: LanguageChoice::System,
                active: Language::En,
                system: Language::En,
            }
        );
    }

    #[test]
    fn a_choice_wins_over_the_system_and_is_remembered() {
        let dir = tempfile::tempdir().unwrap();
        let mut state = SettingsState::load(Some(dir.path().to_owned()), Language::En);
        assert_eq!(state.set_language(LanguageChoice::Es), Ok(Language::Es));
        // The next run, with `BARRENDERO_LANG=en` or an English system, opens in Spanish.
        let next = SettingsState::load(Some(dir.path().to_owned()), Language::En);
        assert_eq!(next.active(), Language::Es);
    }

    #[test]
    fn a_failed_save_keeps_the_choice_in_memory() {
        let mut state = SettingsState::load(None, Language::Es);
        let result = state.set_language(LanguageChoice::En);
        assert!(matches!(result, Err(SaveSettingsError::SaveFailed { .. })));
        assert_eq!(state.active(), Language::En);
        assert_eq!(state.language_setting().choice, LanguageChoice::En);
    }

    #[test]
    fn the_appearance_is_remembered_with_the_language() {
        let dir = tempfile::tempdir().unwrap();
        let mut state = SettingsState::load(Some(dir.path().to_owned()), Language::En);
        assert_eq!(state.appearance(), AppearanceChoice::System);
        assert_eq!(state.set_language(LanguageChoice::Es), Ok(Language::Es));
        assert_eq!(state.set_appearance(AppearanceChoice::Light), Ok(()));
        let next = SettingsState::load(Some(dir.path().to_owned()), Language::En);
        assert_eq!(next.appearance(), AppearanceChoice::Light);
        assert_eq!(next.active(), Language::Es);
    }

    #[test]
    fn a_failed_save_keeps_the_appearance_in_memory() {
        let mut state = SettingsState::load(None, Language::Es);
        let result = state.set_appearance(AppearanceChoice::Dark);
        assert!(matches!(result, Err(SaveSettingsError::SaveFailed { .. })));
        assert_eq!(state.appearance(), AppearanceChoice::Dark);
    }

    #[test]
    fn the_ai_is_remembered_and_kept_in_memory_if_it_cannot_be_saved() {
        let dir = tempfile::tempdir().unwrap();
        let mut state = SettingsState::load(Some(dir.path().to_owned()), Language::Es);
        assert_eq!(state.ai(), AiSettings::default());
        assert_eq!(state.set_ai_enabled(true), Ok(()));
        assert_eq!(state.set_ai_model(AiModel::Sonnet), Ok(()));
        let next = SettingsState::load(Some(dir.path().to_owned()), Language::Es);
        assert_eq!(
            next.ai(),
            AiSettings {
                enabled: true,
                model: AiModel::Sonnet
            }
        );
        let mut unsaved = SettingsState::load(None, Language::Es);
        assert!(unsaved.set_ai_enabled(true).is_err());
        assert!(unsaved.ai().enabled);
    }

    #[test]
    fn the_error_is_a_code_with_the_detail() {
        let json = serde_json::to_value(SaveSettingsError::SaveFailed {
            detail: "No space left on device (os error 28)".to_owned(),
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "code": "saveFailed",
                "detail": "No space left on device (os error 28)"
            })
        );
    }
}
