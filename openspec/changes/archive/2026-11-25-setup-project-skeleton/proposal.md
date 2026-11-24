# Proposal

## Why

El repositorio solo contiene documentación y no hay ningún código sobre el que implementar los changes siguientes. Este change crea el esqueleto que fijan las decisiones de arquitectura ADR-1 a ADR-4 (Tauri 2, Svelte 5, núcleo en Rust separado de la app). Deja preparadas la compilación, las pruebas y la CI en macOS y Windows desde el primer día, para no descubrir tarde diferencias entre plataformas (RNF-8).

**Hito 0 · change 0.1** de `docs/03-planificacion.md`. No depende de ningún otro change. Desbloquea 0.2 `add-design-tokens`, 1.1 `add-drive-listing` y 1.2 `add-scan-engine`.

## What Changes

- **Workspace de Cargo** con tres miembros:
  - `crates/barrendero-core`: biblioteca de Rust puro, sin Tauri. Solo un módulo mínimo con su prueba.
  - `crates/barrendero-cli`: CLI de depuración con el subcomando `version`.
  - `src-tauri`: app Tauri 2 que abre una ventana «Barrendero» y expone un único comando IPC de humo, `app_info` (versión y plataforma).
- **UI en `ui/`** con SvelteKit (Svelte 5, TypeScript, Vite) en modo SPA estático, que Tauri sirve como frontend. Pantalla provisional que muestra el resultado de `app_info`.
- **Cliente IPC tipado** en `ui/src/lib/ipc/`:
  - Tipos generados desde Rust con `specta` / `tauri-specta`.
  - Dos implementaciones de la misma interfaz: la real (Tauri) y la **simulada** (`mock`), para desarrollar y probar la UI en el navegador sin backend.
  - Carpeta `ui/fixtures/` preparada.
- **Calidad y pruebas**:
  - Rust: `rustfmt`, `clippy -D warnings`, `cargo test`.
  - UI: `prettier`, `eslint`, `svelte-check`, `vitest`, y Playwright con una prueba de humo contra el backend simulado.
- **Scripts de desarrollo** en la raíz (pnpm workspace): `pnpm dev` (UI con mock en el navegador), `pnpm tauri dev` (app real), `pnpm test`, `pnpm lint`.
- **CI** en GitHub Actions con matriz `macos-14` y `windows-latest`: lint, pruebas de Rust y de la UI, y compilación de la app Tauri en modo debug. Queda **desactivada** (solo ejecución manual): las pruebas se ejecutan en local en cada change.

## Capabilities

### New Capabilities

Ninguna. Es un change de infraestructura sin comportamiento de producto observable, así que declara `skip_specs: true`. Las capacidades de producto empiezan en 0.2 (`design-system`) y 1.1 (`drive-listing`).

### Modified Capabilities

Ninguna.

## Fuera de alcance

- Tokens, tipografías incluidas y componentes del sistema de diseño → 0.2 `add-design-tokens` y 0.3 `add-base-components`.
- Cualquier comando IPC real (unidades, análisis, borrado) → hitos 1 y 2.
- Fixtures con árboles de ejemplo → llegan con los changes que los usan (1.4).
- Firma, notarización, instaladores y actualizaciones → 3.1 `add-release-pipeline`.
- Barra de título superpuesta en macOS y Mica en Windows → con las pantallas reales.
- Internacionalización → 3.5 `add-i18n-english`.
- Crear el repositorio remoto en GitHub. La CI queda definida pero desactivada.

## Impact

- **Código nuevo**: `Cargo.toml` (workspace), `crates/`, `src-tauri/`, `ui/`, `package.json` y `pnpm-workspace.yaml` en la raíz, `.github/workflows/ci.yml`, configuración de formato y lint.
- **Dependencias**: Tauri 2, `specta`/`tauri-specta`, `clap`; SvelteKit con `@sveltejs/adapter-static`, Vite, Vitest, Playwright, ESLint, Prettier, `@tauri-apps/cli` y `@tauri-apps/api`.
- **Herramientas necesarias**: Rust estable (instalado en el Mac), Node 22+ y pnpm. En Windows, además, los prerrequisitos de Tauri (WebView2 y Build Tools de Visual Studio).
- **Documentación**: `README.md` y `AGENTS.md` (sección de comandos), `docs/02-arquitectura.md` (precisa SvelteKit en modo SPA y los ficheros de la raíz) y `docs/03-planificacion.md` (marcar el change como hecho al archivar).
- **Tamaño**: M, unas 2 sesiones.
