//! Tauri layer: exposes `barrendero-core` as IPC commands. No business logic lives here.

use barrendero_core::AppInfo;
use tauri_specta::{Builder, collect_commands};

/// Generated TypeScript bindings consumed by the UI (`ui/src/lib/ipc/bindings.ts`).
pub const BINDINGS_PATH: &str =
    concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/lib/ipc/bindings.ts");

/// Diagnostic command: application name, version and platform.
#[tauri::command]
#[specta::specta]
fn app_info() -> AppInfo {
    barrendero_core::app_info()
}

/// Registers every IPC command. Single source for the invoke handler and the generated types.
pub fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![app_info])
}

/// Exports the TypeScript bindings for the registered commands to `path`.
///
/// # Errors
///
/// Returns an error if the types cannot be rendered or the file cannot be written.
pub fn export_bindings(
    builder: &Builder<tauri::Wry>,
    path: impl AsRef<std::path::Path>,
) -> Result<(), specta_typescript::Error> {
    builder.export(specta_typescript::Typescript::default(), path)
}

/// Starts the desktop application.
///
/// # Panics
///
/// Panics if the bindings cannot be exported (debug builds) or the Tauri runtime fails to start.
pub fn run() {
    let builder = specta_builder();

    // Debug builds refresh the generated bindings on start-up (design D4).
    #[cfg(debug_assertions)]
    export_bindings(&builder, BINDINGS_PATH).expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .invoke_handler(builder.invoke_handler())
        .run(tauri::generate_context!())
        .expect("error while running the Barrendero application");
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Fails when `bindings.ts` is out of date. Regenerate with `pnpm bindings`.
    #[test]
    fn bindings_are_up_to_date() {
        let dir = tempfile::tempdir().unwrap();
        let fresh = dir.path().join("bindings.ts");
        export_bindings(&specta_builder(), &fresh).unwrap();

        let expected = std::fs::read_to_string(fresh).unwrap();
        let actual = std::fs::read_to_string(BINDINGS_PATH).unwrap_or_default();
        assert!(
            expected == actual,
            "ui/src/lib/ipc/bindings.ts is out of date; regenerate it with `pnpm bindings`"
        );
    }

    /// Writes `bindings.ts`. Ignored by default; run through `pnpm bindings`.
    #[test]
    #[ignore = "writes ui/src/lib/ipc/bindings.ts; run with `pnpm bindings`"]
    fn write_bindings() {
        export_bindings(&specta_builder(), BINDINGS_PATH).unwrap();
    }
}
