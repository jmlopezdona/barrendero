# Proposal: add-third-party-notices

Hito 3 · Robustez y distribución, change **3.11** de `docs/03-planificacion.md`. Es el primer paso del plan 0.9 → 1.0 que decidió el usuario el 2026-11-29. Depende de 3.10 `prepare-public-release` (licencia GPL-3.0-only, `pnpm audit:deps`) y de 3.1 `add-release-pipeline` (`pnpm release`), los dos archivados.

## Why

El repo ya es apto para hacerse público, pero todavía no se puede publicar una Release con instaladores. Las licencias de casi todas las dependencias (MIT, Apache-2.0, BSD, ISC, Zlib, Unicode-3.0, la OFL de las fuentes…) exigen que quien distribuye un binario incluya su aviso de copyright y el texto de la licencia. Hoy ni el `.dmg` ni el `.exe` los llevan.

Además, el usuario decidió que la primera Release pública sea una beta, la **0.9.0**, y no una 1.0, porque quedan comprobaciones a mano pendientes en varios changes archivados. Cubre RNF-10 (distribución) y completa lo que empezó 3.10.

## What Changes

- **`THIRD-PARTY-NOTICES.md`** en la raíz del repo: cada dependencia que acaba en la app, con su versión, su licencia y el texto completo de cada licencia. Incluye:
  - los crates de Rust que se compilan en los dos sistemas;
  - los paquetes npm cuyo código o fuentes van en la interfaz empaquetada.
  - Es un fichero **generado** (como `bindings.ts`) y se versiona para que también se vea en GitHub.
- **`pnpm notices`** lo regenera:
  - Rust: con `cargo about`, que se instala una vez por máquina como `cargo-deny`;
  - npm: con los ficheros de licencia de cada paquete, leídos por `scripts/licenses/`.
  - `pnpm audit:deps` falla si el fichero no está al día con las dependencias.
- **Dentro de los instaladores**: el fichero va como recurso de la app (`bundle.resources` de Tauri), así que queda en `Barrendero.app/Contents/Resources/` en macOS y en la carpeta de instalación en Windows. `pnpm release` lo deja también junto a los instaladores en `dist/release/<versión>/`, para adjuntarlo a la Release.
- **Versión 0.9.0** en `[workspace.package]` de `Cargo.toml` y en `ui/package.json`, como primera Release pública.
- **«Publicar una versión»** (`docs/05-desarrollo.md`): `pnpm notices` antes de construir, el fichero de avisos entre los adjuntos, y la 0.9.x publicada como *pre-release* en GitHub (`gh release create … --prerelease`) hasta la 1.0. Esto último es por decisión del usuario.

## Capabilities

### New Capabilities

Ninguna. No cambia nada de lo que hace la app: añade un fichero a los instaladores y sube la versión. Declara `skip_specs: true`, como 3.1 y 3.10, y se archiva con `--skip-specs`.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- **Mostrar los avisos dentro de la app**, con un enlace en Ajustes o en «Acerca de»: es un cambio de UI con textos y diseño, y puede ir en 3.12 `prepare-v1` si se quiere. Para cumplir las licencias basta con incluirlos en lo que se distribuye.
- **Publicar la Release 0.9.0 en GitHub**: la publica el usuario a mano (`gh release create`), como dice «Publicar una versión».
- **Firma, notarización y la 1.0**: 3.7 y 3.12.
- Las herramientas de compilación y de pruebas que no acaban en la app (Vite, Playwright, eslint…): no se distribuyen.

## Impact

- **Ficheros nuevos**:
  - `THIRD-PARTY-NOTICES.md`, generado;
  - `about.toml` y `about.hbs`: configuración y plantilla de `cargo about`;
  - `scripts/licenses/notices.mjs`, con su lógica pura y sus pruebas.
- **Ficheros modificados**:
  - `Cargo.toml`, `Cargo.lock` y `ui/package.json` (versión 0.9.0);
  - `package.json` (scripts `notices` y `audit:deps`);
  - `src-tauri/tauri.conf.json` (`bundle.resources`);
  - `scripts/release/plan.mjs` y `release.mjs` (copiar los avisos a `dist/`);
  - `.github/workflows/ci.yml` (instalar `cargo-about`);
  - `README.md` (enlace a los avisos junto a la licencia), `AGENTS.md` y `docs/05-desarrollo.md`.
- **Docs**: `docs/02-arquitectura.md` §8 (avisos de terceros y versión 0.9.0) y `docs/03-planificacion.md` (fila 3.11).
- **Herramientas**: `cargo-about`, una vez por máquina (`cargo install --locked --features cli cargo-about` o `brew install cargo-about`).
- **Riesgo**: que el fichero generado se quede atrás cuando cambien las dependencias. Lo detecta `pnpm audit:deps`, que ya es obligatorio en los changes que tocan dependencias y antes de cada Release.
