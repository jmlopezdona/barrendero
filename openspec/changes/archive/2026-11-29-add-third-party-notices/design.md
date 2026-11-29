# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Licencias** (3.10): `deny.toml` tiene la lista `allow` de licencias compatibles con la GPL-3.0 y los tres targets que se distribuyen (`aarch64-apple-darwin`, `x86_64-apple-darwin`, `x86_64-pc-windows-msvc`). `scripts/licenses/` comprueba con esa misma lista las licencias de **todos** los paquetes de `ui/` (`pnpm licenses list --json`, que da la ruta de cada paquete). `pnpm audit:deps` ejecuta las dos comprobaciones y necesita red y `cargo-deny`.
- **Interfaz**: SvelteKit con `adapter-static` compila a `ui/build/`, que Tauri mete en el binario (`frontendDist`). En el paquete acaban las `dependencies` de `ui/` (fuentes `@fontsource-variable/*`, `@lucide/svelte`, `@tauri-apps/api`) y también el *runtime* de Svelte y SvelteKit, que son `devDependencies`.
- **Release** (3.1): `pnpm release` (`scripts/release/release.mjs` y la lógica pura de `plan.mjs`) construye con `tauri build`, copia los instaladores a `dist/release/<versión>/` y escribe `SHA256SUMS-<so>.txt`. `pnpm test:scripts` comprueba que la versión de `Cargo.toml` y la de `ui/package.json` coinciden, y que es `MAJOR.MINOR.PATCH` sin sufijos.
- **Versión**: `0.1.0`. No hay tags ni Releases publicadas.
- `bindings.ts`, `tokens.css` y `tokens.ts` son ficheros generados que se versionan, y una prueba comprueba que están al día.

## Goals / Non-Goals

**Goals:**
- Cada instalador lleva el aviso de copyright y el texto de la licencia de todo lo de terceros que contiene, sin más, para que la lista no tenga ruido.
- El fichero se genera solo y se detecta cuando se queda viejo.
- La primera Release pública sale como 0.9.0.

**Non-Goals:**
- Verlo desde la app (ver la propuesta).
- Avisos de las herramientas de compilación o de pruebas.

## Decisions

### D1 · Un único `THIRD-PARTY-NOTICES.md` generado y versionado

Un solo fichero en Markdown en la raíz. GitHub lo muestra bien y en el equipo se lee como texto. Tiene dos secciones:
- «Rust», que agrupa los crates por licencia, con la lista de crates y versiones y el texto de la licencia una vez;
- «Interfaz», con cada paquete npm, su versión, su licencia y el texto de su fichero de licencia.

Encabeza el fichero una nota: Barrendero es GPL-3.0-only (`LICENSE`) y estos son los componentes de terceros con sus licencias. El fichero se versiona, como `bindings.ts`, para que se pueda leer en el repo y en cada commit, y para que los instaladores no dependan de herramientas que una compilación de depuración no necesita.

*Alternativas:* generarlo solo en `pnpm release` (no se vería en el repo, y una compilación con `tauri build` sin el script fallaría por el recurso que falta); HTML (más pesado de revisar en un diff).

### D2 · Rust con `cargo about`

`about.toml`:
- `accepted` = la misma lista que `allow` de `deny.toml`;
- los tres `targets` de `deny.toml`;
- `ignore-build-dependencies = true` e `ignore-dev-dependencies = true`, porque lo que no se enlaza en el binario no se distribuye;
- los crates propios (`publish = false`) fuera.

Se ejecuta sobre el manifiesto de la app (`-m src-tauri/Cargo.toml`), no sobre todo el *workspace*: `barrendero-cli` no se distribuye y sus dependencias (`clap`…) no van en los instaladores. `tempfile` sí aparece: desde 3.9 es una dependencia normal de `barrendero-core`, no solo de las pruebas.

La plantilla `about.hbs` produce la sección «Rust» en Markdown. `cargo about generate about.hbs` escribe a la salida estándar, y `scripts/licenses/notices.mjs` lo une con la sección de la interfaz.

*Alternativa:* leer las licencias del registro de cargo a mano. Sería reimplementar `cargo about`, que es el estándar y ya resuelve las licencias dobles y las aclaraciones de crates conocidos como `ring`.

### D3 · npm: solo los paquetes que entran en el paquete de la interfaz

Para saber qué acaba en la app de verdad:
- **Recoger los paquetes**: un plugin mínimo de Vite, en `ui/vite.config.ts` y sin dependencias, recoge en `generateBundle` los módulos de `node_modules` que entran en la compilación de producción. Escribe la lista de paquetes (nombre y versión, sacados de la ruta de pnpm) en `ui/.svelte-kit/bundled-packages.json`, fuera de `ui/build/` para que no se distribuya.
- **Leer las licencias**: `notices.mjs` cruza esa lista con `pnpm licenses list --json`, que da la ruta y la licencia de cada paquete, y lee su fichero de licencia (`LICENSE*`, `LICENCE*`, `COPYING*` u `OFL*`, sin distinguir mayúsculas). Si un paquete no tiene fichero, usa el texto estándar de la licencia SPDX y lo dice en una línea.
- **Pruebas**: la lógica que decide el nombre del paquete a partir de una ruta y la que elige el fichero de licencia es pura y se prueba con `node --test` en `scripts/licenses/notices.test.mjs`.

*Alternativas:* todos los paquetes de `ui/` (más de 180, casi todos herramientas que no se distribuyen); solo `dependencies` (se dejaría fuera el *runtime* de Svelte, que sí va dentro); `rollup-plugin-license` (una dependencia más para algo que son unas 20 líneas).

### D4 · `pnpm notices` y la comprobación en `audit:deps`

- `pnpm notices` hace `pnpm build:ui` (para tener la lista de D3 al día), ejecuta `cargo about` y escribe `THIRD-PARTY-NOTICES.md`.
- `pnpm notices --check` genera el texto en memoria y falla si difiere del fichero versionado.
- Como en `check.mjs` / `licenses.mjs`, la lógica pura está en `scripts/licenses/notices.mjs` y lo que ejecuta comandos y escribe, en `scripts/licenses/generate.mjs` (`pnpm notices`). Un paquete sin fichero de licencia toma el texto estándar de `scripts/licenses/texts/<SPDX>.txt`; si falta, el script se detiene y dice qué añadir (hoy ninguno lo necesita).
- `audit:deps` pasa a `cargo deny check && node scripts/licenses/check.mjs && node scripts/licenses/generate.mjs --check && pnpm audit --prod`.

No va en `pnpm lint` ni en `pnpm test`, que siguen sin necesitar red ni `cargo-about`.

### D5 · Dentro de los instaladores y junto a ellos

- **En la app**: `bundle.resources` de `tauri.conf.json` con la forma de mapa, `{"../THIRD-PARTY-NOTICES.md": "THIRD-PARTY-NOTICES.md"}`. En macOS queda en `Barrendero.app/Contents/Resources/THIRD-PARTY-NOTICES.md`; en Windows, el instalador NSIS lo copia a la carpeta de instalación.
- **Junto a los instaladores**: `pnpm release` copia el fichero a `dist/release/<versión>/` y lo incluye en `SHA256SUMS-<so>.txt`. Es el mismo fichero en los dos sistemas, así que al reunir las carpetas no hay conflicto.
- **Comprobación previa**: `release.mjs` se detiene si `THIRD-PARTY-NOTICES.md` no existe. No ejecuta `--check`, que necesitaría red: eso lo hace `audit:deps`, que «Publicar una versión» manda ejecutar antes.

### D6 · Versión 0.9.0 y *pre-release*

- **Versión**: `[workspace.package] version = "0.9.0"` y `"version": "0.9.0"` en `ui/package.json`. `Cargo.lock` se actualiza con `cargo` y la versión sigue sin sufijos (las reglas de 3.1 no los admiten).
- **Beta en GitHub**: que sea una beta se dice al publicar, con `--prerelease` en `gh release create`, mientras la versión sea 0.x. Lo explica «Publicar una versión» de `docs/05-desarrollo.md`.

### D7 · CI

En `ci.yml`, `cargo install --locked --features cli cargo-about` junto a `cargo-deny`, antes de `pnpm audit:deps`. La CI sigue desactivada.

## Risks / Trade-offs

- **[El plugin de Vite deja fuera algún paquete]**: por ejemplo, uno que se copia como recurso estático sin pasar por el grafo de módulos. Mitigación: la prueba de la tarea 2.3 comprueba que estén al menos las `dependencies` de `ui/` y `svelte`, y se revisa la lista a mano la primera vez.
- **[`cargo about` falla con una licencia que no reconoce]** → se añade una aclaración (`[[<crate>.clarify]]`) en `about.toml` con su motivo, como las excepciones de `deny.toml`.
- **[Un fichero grande en el repo]**: decenas de licencias, aunque casi todas MIT y Apache agrupadas, y se regenera solo cuando cambian dependencias.
- **[Un `tauri build` sin el fichero]** fallaría por el recurso que falta. Como se versiona (D1), siempre está.

## Impacto en docs/

- `docs/02-arquitectura.md` §8:
  - avisos de terceros: qué incluyen, cómo se generan (`cargo about` y el plugin de Vite), dónde quedan en cada instalador y cómo se comprueba que están al día;
  - versión 0.9.0 desde 3.11, en lugar de «0.1.0 desde 3.1»;
  - `--prerelease` hasta la 1.0.
- `docs/03-planificacion.md`: la fila 3.11 con lo que cubre; marcarla al archivar.
- `docs/05-desarrollo.md`:
  - `cargo-about` en los requisitos previos;
  - `pnpm notices` en los comandos;
  - en «Publicar una versión», `pnpm notices` y `audit:deps` antes de construir, `THIRD-PARTY-NOTICES.md` entre los adjuntos y `--prerelease`.
- `docs/01-funcional.md`, `docs/04-diseno-ui.md` y `docs/design-hifi/`: ninguno. No cambian requisitos, pantallas ni textos; RNF-10 ya habla de la distribución sin firma.
- `docs/02-arquitectura.md` §3 (estructura del repositorio: `THIRD-PARTY-NOTICES.md`, `about.toml`, `about.hbs`, `scripts/licenses/`) y §7 (pruebas de `scripts/`: las de los avisos y las nuevas del script de release).
- `README.md`, en «Licencia»: el enlace a `THIRD-PARTY-NOTICES.md`; en «Estado», versión 0.9 (beta) en lugar de 0.1. `AGENTS.md`: `pnpm notices` en «Comandos» y en la regla de dependencias.
