# Proposal: prepare-public-release

Hito 3 · Robustez y distribución, change **3.10** de `docs/03-planificacion.md`, intercalado por decisión del usuario el 2026-11-29 tras la revisión de seguridad previa a publicar el repo. Depende de 3.8 `harden-permanent-delete` y 3.9 `harden-ai-explain` (archivados), que cerraban los hallazgos de código de esa revisión, y de 3.1 `add-release-pipeline` (instaladores con `pnpm release`).

## Why

El repo va a pasar de privado a público y las descargas de la app saldrán de las Releases de ese mismo repo (decisión del usuario, 2026-11-29). Hoy no está listo:

- **Licencia.** No tiene licencia (`license = "UNLICENSED"`), así que nadie podría usar ni distribuir el código legalmente.
- **Seguridad.** No dice cómo avisar de una vulnerabilidad.
- **Datos personales.** Conserva algunos que el usuario decidió anonimizar (el nombre de su PC con Windows, su usuario de Windows en pruebas y datos de su cuenta de Claude en fixtures grabados).
- **Dependencias.** Nada comprueba que las licencias de las dependencias sean compatibles con la GPL ni que no tengan vulnerabilidades conocidas.
- **CI.** Usa *actions* sin fijar.

Cubre RNF-6 (privacidad), RNF-8 y RNF-10 (distribución) en lo que toca a publicar.

## What Changes

- **Licencia GPL-3.0** (decisión del usuario):
  - `LICENSE` con el texto de la GPL v3;
  - `license = "GPL-3.0-only"` en `[workspace.package]` de `Cargo.toml` (lo heredan el núcleo, la CLI y `src-tauri`) y `"license": "GPL-3.0-only"` en `package.json` y `ui/package.json`;
  - `bundle.license` en `src-tauri/tauri.conf.json`;
  - `repository` en los metadatos.
- **README para un repo público**:
  - sección «Descargar», que apunta a las Releases del repo, con el aviso de que los instaladores no están firmados (ya descrito en «Instalar»);
  - sección «Licencia»;
  - aviso visible de que la app borra ficheros y se usa bajo la responsabilidad de cada uno (con la Papelera como modo por defecto);
  - cómo informar de fallos y de vulnerabilidades;
  - corregir las frases que han quedado viejas (la IA «será opcional», «`rules/` llega con el hito 2»).
- **`SECURITY.md`**: qué versiones se atienden (la última), cómo avisar en privado (avisos privados de vulnerabilidades de GitHub) y qué cuenta como vulnerabilidad en una app que borra ficheros (saltarse las rutas protegidas, borrar fuera de lo confirmado, salir de la carpeta temporal de la IA…).
- **Anonimización** (decisión del usuario):
  - el nombre del PC con Windows del autor pasa a «el PC con Windows» en `docs/`, en el código y en los changes archivados de `openspec/`;
  - el usuario de Windows del autor pasa a `C:\Users\ana` en las pruebas de `ai/locate.rs`;
  - en `crates/barrendero-core/tests/fixtures/ai/`: el plan y la fecha de caducidad de la sesión en `auth-status-logged-in.json`, y en `drive-success.json` las rutas y los motivos que muestran apps instaladas del usuario. Se sustituyen por equivalentes genéricos y se ajustan las pruebas que los usan;
  - se mantienen el nombre del autor en los metadatos del instalador y el usuario `jomalopez` de los fixtures sintéticos (decisión del usuario).
- **Dependencias**:
  - `deny.toml` para `cargo deny`: avisos de seguridad (RustSec), licencias permitidas compatibles con la GPL-3.0, crates prohibidos u orígenes no permitidos;
  - una comprobación de las licencias de los paquetes npm que acaban en la UI empaquetada;
  - un script `pnpm audit:deps` que ejecuta las dos más `pnpm audit --prod`;
  - Dependabot (`.github/dependabot.yml`) para Cargo, npm y GitHub Actions, con actualizaciones agrupadas y mensuales.
- **CI**: *actions* fijadas por SHA (con la versión en un comentario) y un paso `pnpm audit:deps`. Sigue desactivada (`workflow_dispatch`), como decidió el usuario.
- **Detalles**:
  - el comentario de `Cargo.toml` sobre `unsafe` incluye `permissions/sys`;
  - «Publicar una versión» del README añade `pnpm audit:deps` antes de construir.

## Capabilities

### New Capabilities

Ninguna. Es un change de infraestructura y documentación sin comportamiento observable dentro de la app, así que declara `skip_specs: true` (como 0.1 y 3.1) y se archiva con `--skip-specs`.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- **Cambiar la visibilidad del repo a público**, activar los avisos privados de vulnerabilidades y las alertas de Dependabot en GitHub: lo hace el usuario a mano después de archivar (se deja como lista de comprobación en `tasks.md`).
- **Fichero de avisos de terceros** (`THIRD-PARTY-NOTICES`) dentro de los instaladores, con las licencias MIT/Apache de las dependencias. Conviene antes de la primera Release pública con binarios; queda como change aparte.
- **Firma y notarización**: 3.7 `add-signed-updates`.
- Reescribir el historial de git: no hay secretos (gitleaks, 2026-11-29). Los datos que se anonimizan siguen en commits antiguos y el usuario lo acepta.
- Plantillas de *issues* y *pull requests*, `CONTRIBUTING.md` o código de conducta.

## Impact

- **Ficheros nuevos**: `LICENSE`, `SECURITY.md`, `deny.toml`, `.github/dependabot.yml`, `scripts/licenses/` (comprobación de licencias npm con sus pruebas `node --test`).
- **Ficheros modificados**:
  - `Cargo.toml`, `package.json`, `ui/package.json`, `src-tauri/tauri.conf.json`;
  - `.github/workflows/ci.yml`;
  - `README.md` y `AGENTS.md` (el comando `pnpm audit:deps`);
  - `crates/barrendero-core/src/ai/locate.rs`, `outcome.rs`, `report.rs` y `delete/sys/windows.rs` (comentarios y pruebas);
  - `crates/barrendero-core/tests/fixtures/ai/` (fixtures y su README).
- **Docs**:
  - `docs/02-arquitectura.md` §8, licencia y comprobación de dependencias;
  - `docs/02-arquitectura.md` y `docs/03-planificacion.md`, sustitución del nombre del PC con Windows;
  - `docs/03-planificacion.md`, fila 3.10;
  - los changes archivados de `openspec/changes/archive/`, solo la sustitución.
- **Herramientas**: `cargo-deny` hay que instalarlo una vez por máquina (`cargo install --locked cargo-deny`), y queda documentado en los requisitos previos. `pnpm audit:deps` necesita red para descargar la base de avisos de RustSec y la de npm. No forma parte de `pnpm lint` ni de `pnpm test`, que siguen funcionando sin red.
