//! The app menu of macOS in the active language (add-language-setting, design D5).
//!
//! The same submenus and items as Tauri's `Menu::default` (2.12.7), so the standard shortcuts
//! (⌘Q, ⌘H, ⌘C…) keep working, with the names macOS gives them in each language, plus
//! «Ajustes…» (⌘,), which opens Settings in the UI through [`OpenSettings`]. Windows 11 has no app
//! menu. The labels are the only interface text the backend draws: they never travel over IPC.

use barrendero_core::language::Language;
use serde::{Deserialize, Serialize};

/// «Ajustes…» was chosen in the app menu (or ⌘, pressed): the UI opens Settings.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type, tauri_specta::Event,
)]
#[tauri_specta(event_name = "settings://open")]
pub struct OpenSettings;

/// Id of the «Ajustes…» item, to tell its event apart.
pub const SETTINGS_ITEM_ID: &str = "barrendero.settings";

/// Shortcut of «Ajustes…», the standard one for an app's settings on macOS.
pub const SETTINGS_ACCELERATOR: &str = "CmdOrCtrl+,";

/// The texts of the app menu in one language.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MenuLabels {
    pub about: &'static str,
    pub settings: &'static str,
    pub services: &'static str,
    pub hide: &'static str,
    pub hide_others: &'static str,
    pub quit: &'static str,
    pub file: &'static str,
    pub close_window: &'static str,
    pub edit: &'static str,
    pub undo: &'static str,
    pub redo: &'static str,
    pub cut: &'static str,
    pub copy: &'static str,
    pub paste: &'static str,
    pub select_all: &'static str,
    pub view: &'static str,
    pub fullscreen: &'static str,
    pub window: &'static str,
    pub minimize: &'static str,
    pub zoom: &'static str,
    pub help: &'static str,
}

impl MenuLabels {
    /// Every label, to check them all at once.
    pub fn all(&self) -> [&'static str; 21] {
        [
            self.about,
            self.settings,
            self.services,
            self.hide,
            self.hide_others,
            self.quit,
            self.file,
            self.close_window,
            self.edit,
            self.undo,
            self.redo,
            self.cut,
            self.copy,
            self.paste,
            self.select_all,
            self.view,
            self.fullscreen,
            self.window,
            self.minimize,
            self.zoom,
            self.help,
        ]
    }
}

/// The app menu's texts in `language`, as macOS names these items (glossary of
/// `docs/04-diseno-ui.md` §2.9).
pub fn labels(language: Language) -> MenuLabels {
    match language {
        Language::Es => MenuLabels {
            about: "Acerca de Barrendero",
            settings: "Ajustes…",
            services: "Servicios",
            hide: "Ocultar Barrendero",
            hide_others: "Ocultar otros",
            quit: "Salir de Barrendero",
            file: "Archivo",
            close_window: "Cerrar ventana",
            edit: "Edición",
            undo: "Deshacer",
            redo: "Rehacer",
            cut: "Cortar",
            copy: "Copiar",
            paste: "Pegar",
            select_all: "Seleccionar todo",
            view: "Visualización",
            fullscreen: "Entrar en pantalla completa",
            window: "Ventana",
            minimize: "Minimizar",
            zoom: "Zoom",
            help: "Ayuda",
        },
        Language::En => MenuLabels {
            about: "About Barrendero",
            settings: "Settings…",
            services: "Services",
            hide: "Hide Barrendero",
            hide_others: "Hide Others",
            quit: "Quit Barrendero",
            file: "File",
            close_window: "Close Window",
            edit: "Edit",
            undo: "Undo",
            redo: "Redo",
            cut: "Cut",
            copy: "Copy",
            paste: "Paste",
            select_all: "Select All",
            view: "View",
            fullscreen: "Enter Full Screen",
            window: "Window",
            minimize: "Minimize",
            zoom: "Zoom",
            help: "Help",
        },
    }
}

/// Builds the app menu in `language`.
///
/// # Errors
///
/// If Tauri cannot create a menu item.
#[cfg(target_os = "macos")]
pub fn build<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    language: Language,
) -> tauri::Result<tauri::menu::Menu<R>> {
    use tauri::menu::{
        AboutMetadata, HELP_SUBMENU_ID, Menu, MenuItem, PredefinedMenuItem, Submenu,
        WINDOW_SUBMENU_ID,
    };

    let l = labels(language);
    let info = app.package_info();
    let config = app.config();
    let about = AboutMetadata {
        name: Some(info.name.clone()),
        version: Some(info.version.to_string()),
        copyright: config.bundle.copyright.clone(),
        authors: config.bundle.publisher.clone().map(|p| vec![p]),
        ..Default::default()
    };
    let settings = MenuItem::with_id(
        app,
        SETTINGS_ITEM_ID,
        l.settings,
        true,
        Some(SETTINGS_ACCELERATOR),
    )?;
    let app_menu = Submenu::with_items(
        app,
        info.name.clone(),
        true,
        &[
            &PredefinedMenuItem::about(app, Some(l.about), Some(about))?,
            &PredefinedMenuItem::separator(app)?,
            &settings,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::services(app, Some(l.services))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, Some(l.hide))?,
            &PredefinedMenuItem::hide_others(app, Some(l.hide_others))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some(l.quit))?,
        ],
    )?;
    let file = Submenu::with_items(
        app,
        l.file,
        true,
        &[&PredefinedMenuItem::close_window(
            app,
            Some(l.close_window),
        )?],
    )?;
    let edit = Submenu::with_items(
        app,
        l.edit,
        true,
        &[
            &PredefinedMenuItem::undo(app, Some(l.undo))?,
            &PredefinedMenuItem::redo(app, Some(l.redo))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, Some(l.cut))?,
            &PredefinedMenuItem::copy(app, Some(l.copy))?,
            &PredefinedMenuItem::paste(app, Some(l.paste))?,
            &PredefinedMenuItem::select_all(app, Some(l.select_all))?,
        ],
    )?;
    let view = Submenu::with_items(
        app,
        l.view,
        true,
        &[&PredefinedMenuItem::fullscreen(app, Some(l.fullscreen))?],
    )?;
    // The ids make macOS treat them as the Window and Help menus (window list, search field).
    let window = Submenu::with_id_and_items(
        app,
        WINDOW_SUBMENU_ID,
        l.window,
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some(l.minimize))?,
            &PredefinedMenuItem::maximize(app, Some(l.zoom))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, Some(l.close_window))?,
        ],
    )?;
    let help = Submenu::with_id_and_items(app, HELP_SUBMENU_ID, l.help, true, &[])?;
    Menu::with_items(app, &[&app_menu, &file, &edit, &view, &window, &help])
}

/// Installs the app menu in `language` (replacing the current one) on macOS; nothing elsewhere.
pub fn install<R: tauri::Runtime>(app: &tauri::AppHandle<R>, language: Language) {
    #[cfg(target_os = "macos")]
    match build(app, language) {
        // Failing to build or set the menu leaves the previous one: never worth stopping the app.
        Ok(menu) => {
            let _ = app.set_menu(menu);
        }
        Err(error) => eprintln!("barrendero: could not build the app menu: {error}"),
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, language);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_label_is_empty() {
        for language in [Language::Es, Language::En] {
            for label in labels(language).all() {
                assert!(!label.trim().is_empty(), "{language:?}");
            }
        }
    }

    #[test]
    fn the_two_languages_differ() {
        let (es, en) = (labels(Language::Es), labels(Language::En));
        assert_ne!(es, en);
        assert_eq!(es.quit, "Salir de Barrendero");
        assert_eq!(en.quit, "Quit Barrendero");
        assert_eq!(es.settings, "Ajustes…");
        assert_eq!(en.settings, "Settings…");
    }

    #[test]
    fn settings_has_the_standard_shortcut() {
        assert_eq!(SETTINGS_ACCELERATOR, "CmdOrCtrl+,");
    }

    #[test]
    fn the_event_keeps_the_documented_name() {
        assert_eq!(
            <OpenSettings as tauri_specta::Event>::NAME,
            "settings://open"
        );
    }
}
