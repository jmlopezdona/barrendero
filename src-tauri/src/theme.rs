//! The theme of the window (add-light-theme, design D3 and D4). The UI paints itself from the CSS
//! tokens; the backend only sets what the webview cannot: the native theme of the window (title
//! bar on Windows, `prefers-color-scheme` of the webview) and its background colour, so that
//! opening the window never flashes the other theme.

use barrendero_core::settings::{AppearanceChoice, Theme, effective_theme};
use tauri::window::Color;
use tauri::{Runtime, WebviewWindow};

/// `bg.canvas` of the dark theme. `ui/src/lib/design/tauri-config.test.ts` checks it against
/// `tokens.json`, as it does with `backgroundColor` in `tauri.conf.json`.
pub const BG_CANVAS_DARK: &str = "#111317";

/// `bg.canvas` of the light theme (same check).
pub const BG_CANVAS_LIGHT: &str = "#F4F5F7";

/// The native theme to force on the window: none for «Igual que el sistema».
pub fn window_theme(choice: AppearanceChoice) -> Option<tauri::Theme> {
    match choice {
        AppearanceChoice::System => None,
        AppearanceChoice::Light => Some(tauri::Theme::Light),
        AppearanceChoice::Dark => Some(tauri::Theme::Dark),
    }
}

/// The theme of the system as the core knows it (Tauri's enum is non-exhaustive).
pub fn from_tauri(theme: tauri::Theme) -> Option<Theme> {
    match theme {
        tauri::Theme::Light => Some(Theme::Light),
        tauri::Theme::Dark => Some(Theme::Dark),
        _ => None,
    }
}

/// The window background for a theme.
pub fn background(theme: Theme) -> Color {
    let hex = match theme {
        Theme::Light => BG_CANVAS_LIGHT,
        Theme::Dark => BG_CANVAS_DARK,
    };
    parse_hex(hex).unwrap_or(Color(0x11, 0x13, 0x17, 0xFF))
}

/// `#RRGGBB` as an opaque colour.
fn parse_hex(hex: &str) -> Option<Color> {
    let digits = hex.strip_prefix('#')?;
    if digits.len() != 6 {
        return None;
    }
    let byte = |i: usize| u8::from_str_radix(digits.get(i..i + 2)?, 16).ok();
    Some(Color(byte(0)?, byte(2)?, byte(4)?, 0xFF))
}

/// Applies `choice` to the window: its native theme and the background of the resulting theme.
/// Failures only leave the previous look (the UI still paints the right theme), so they are
/// ignored.
pub fn apply<R: Runtime>(window: &WebviewWindow<R>, choice: AppearanceChoice) {
    let _ = window.set_theme(window_theme(choice));
    let system = window.theme().ok().and_then(from_tauri);
    let _ = window.set_background_color(Some(background(effective_theme(choice, system))));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_fixed_choice_forces_the_window_theme() {
        assert_eq!(window_theme(AppearanceChoice::System), None);
        assert_eq!(
            window_theme(AppearanceChoice::Light),
            Some(tauri::Theme::Light)
        );
        assert_eq!(
            window_theme(AppearanceChoice::Dark),
            Some(tauri::Theme::Dark)
        );
    }

    #[test]
    fn the_background_is_the_canvas_of_each_theme() {
        assert_eq!(background(Theme::Dark), Color(0x11, 0x13, 0x17, 0xFF));
        assert_eq!(background(Theme::Light), Color(0xF4, 0xF5, 0xF7, 0xFF));
    }

    #[test]
    fn a_bad_colour_is_rejected() {
        assert_eq!(parse_hex("111317"), None);
        assert_eq!(parse_hex("#11131"), None);
        assert_eq!(parse_hex("#GG1317"), None);
    }
}
