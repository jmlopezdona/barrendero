# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Licencia**: `Cargo.toml` tiene `license = "UNLICENSED"` y `publish = false` en `[workspace.package]`, que heredan `barrendero-core`, `barrendero-cli` y `src-tauri` (`license.workspace = true`). `package.json` (raíz, `private: true`) y `ui/package.json` no tienen `license`. `src-tauri/tauri.conf.json` tiene `publisher` y `copyright` con el nombre del autor, y no tiene `license`. No hay `LICENSE`.
- **README**: ya tiene «Instalar» (Releases de GitHub, sin firmar, Gatekeeper y SmartScreen, sumas SHA-256) y «Publicar una versión» (`pnpm release`, `gh release create --draft`). Quedan frases viejas: «La explicación de carpetas con IA será opcional…» (existe desde 4.4a) y «`rules/` llega con las sugerencias de limpieza (hito 2)».
- **Datos personales** (revisión del 2026-11-29; sin secretos según gitleaks):
  - el nombre del PC con Windows del autor: en 63 ficheros. Son 4 comentarios o pruebas de `crates/` y el resto está en `docs/02-arquitectura.md`, `docs/03-planificacion.md` y `openspec/changes/archive/*/{design,tasks,proposal}.md` y specs;
  - el usuario de Windows del autor (`C:\Users\<usuario>`): en las pruebas de `crates/barrendero-core/src/ai/locate.rs`;
  - `crates/barrendero-core/tests/fixtures/ai/auth-status-logged-in.json`: `planTier`, `subscriptionType` y `loginExpiresAt` reales;
  - `drive-success.json`: rutas y motivos que nombran apps instaladas por el usuario;
  - los usan `ai/outcome.rs` y `ai/report.rs`.
- **CI** (`.github/workflows/ci.yml`): solo `workflow_dispatch`, `permissions: contents: read`, *actions* por etiqueta mayor (`actions/checkout@v7`, `pnpm/action-setup@v6`, `actions/setup-node@v7`, `Swatinem/rust-cache@v2`).
- **Scripts**: `scripts/release/` en Node sin dependencias, con pruebas `node --test` dentro de `pnpm test:scripts`, y prettier y eslint en `pnpm lint:scripts`.
- `pnpm lint` y `pnpm test` no necesitan red, y debe seguir siendo así.

## Goals / Non-Goals

**Goals:**
- Que el repo se pueda hacer público sin más cambios: licencia clara, cómo avisar de vulnerabilidades, README al día y sin los datos que el usuario quiso quitar.
- Una comprobación repetible de que las dependencias, las de Rust y las npm que acaban en la UI empaquetada, tienen licencias compatibles con la GPL-3.0 y no tienen avisos de seguridad conocidos.
- Que la CI esté lista para reactivarse sin riesgo de que se mueva la etiqueta de una *action*.

**Non-Goals:**
- Cambiar la visibilidad del repo o los ajustes de GitHub: lo hace el usuario.
- Reescribir el historial de git.
- Distribuir los avisos de licencias de terceros dentro de los instaladores (ver la propuesta).

## Decisions

### D1 · GPL-3.0-only y dónde se declara

El identificador SPDX es `GPL-3.0-only`, la lectura literal de «GPL-3.0» que pidió el usuario. Si prefiere permitir versiones posteriores, basta con cambiarlo por `GPL-3.0-or-later` en los mismos sitios antes de archivar.

Se declara en:
- `[workspace.package] license` de `Cargo.toml`;
- `license` de `package.json` y de `ui/package.json`;
- `bundle.license` de `tauri.conf.json`, que es metadato del paquete y no añade una página de licencia al instalador NSIS. Esa página no es obligatoria en la GPL y añadiría un paso a la instalación.

`LICENSE` lleva el texto íntegro y sin cambios de <https://www.gnu.org/licenses/gpl-3.0.txt>. El README dice «Copyright © 2026 <autor>», como el `copyright` del paquete.

También se añade `repository = "https://github.com/jmlopezdona/barrendero"` en `[workspace.package]` y en `package.json`. `publish = false` y `private: true` se quedan: no se publica en crates.io ni en npm.

### D2 · `cargo deny` para Rust

`deny.toml` en la raíz:
- **`[advisories]`**: la base de RustSec. Las vulnerabilidades son error; los crates sin mantenimiento, aviso.
- **`[licenses]`**: una lista `allow` de licencias compatibles con la GPL-3.0 (MIT, Apache-2.0, Apache-2.0 WITH LLVM-exception, BSD-2-Clause, BSD-3-Clause, ISC, Zlib, Unicode-3.0, MPL-2.0, CC0-1.0, BSL-1.0, GPL-3.0-only y GPL-3.0-or-later, más las que aparezcan al ejecutarlo de verdad y sean compatibles). Cada excepción se justifica con un comentario.
- **`[bans]`**: versiones duplicadas como aviso.
- **`[sources]`**: solo crates.io.

*Alternativas:* `cargo audit`, que solo mira avisos, no licencias. `cargo deny` cubre las dos cosas con una herramienta.

### D3 · Licencias npm: todos los paquetes de la UI

La UI se compila a estáticos que van dentro del binario. Al implementar se vio que no basta con las dependencias de producción de `ui/`: el *runtime* de Svelte y de SvelteKit son `devDependencies` y también acaban en el paquete. Por eso se comprueban **todos** los paquetes de `ui/` (`pnpm licenses list --json` en `ui/`, 181 paquetes). Es un superconjunto, así que es más estricto, y las herramientas de compilación tienen licencias permisivas.

- **Script**: `scripts/licenses/check.mjs` (Node sin dependencias, como `scripts/release/`) compara cada licencia con la lista `allow` de `deny.toml`, que lee del propio fichero para que haya una sola lista. Falla con el paquete y su licencia si alguna no está.
- **Expresiones SPDX**: con `OR` basta una alternativa permitida; con `AND`, todas las partes.
- **Excepciones por paquete** (`EXTRA` en `scripts/licenses/licenses.mjs`, cada una con su motivo):
  - `OFL-1.1` solo para las fuentes `@fontsource*`: ficheros de fuente que se distribuyen junto al código y que la OFL permite empaquetar con cualquier software;
  - `BlueOak-1.0.0` solo para `minimatch` y `@isaacs/*`: licencia permisiva de herramientas de compilación que no llegan a la app.
- **Pruebas**: la lógica pura (leer la lista, evaluar la expresión y decidir) está en `scripts/licenses/licenses.mjs`, probada con `node --test` en `scripts/licenses/check.test.mjs`, que se ejecuta con `pnpm test:scripts`.

### D4 · `pnpm audit:deps`, aparte de `lint` y `test`

`"audit:deps": "cargo deny check && node scripts/licenses/check.mjs && pnpm audit --prod"` en el `package.json` raíz. Necesita red y `cargo-deny`, así que no entra en `pnpm lint` ni en `pnpm test`.

Se ejecuta:
- a mano en cada change que toque dependencias;
- en «Publicar una versión» antes de `pnpm release`;
- en la CI cuando se reactive.

`scripts/release/release.mjs` no lo llama: el script de release ya se ejecuta sin red salvo la descarga de NSIS, y meterlo ahí mezclaría responsabilidades.

### D5 · Dependabot mensual y agrupado

`.github/dependabot.yml` con tres ecosistemas: `cargo` (/), `npm` (/ y /ui) y `github-actions` (/), cada uno mensual. Las actualizaciones menores y de parches se agrupan en un único PR por ecosistema, para no inundar de PRs a un solo mantenedor.

Las alertas y las actualizaciones de seguridad son un ajuste del repo, y las activa el usuario. Como la CI está desactivada, los PRs de Dependabot se prueban en local como cualquier otro cambio.

### D6 · *Actions* fijadas por SHA

En `ci.yml`, cada `uses:` pasa a `owner/action@<sha de 40 caracteres> # vX.Y.Z`, con el SHA de la versión actual de esa etiqueta, resuelto con `gh api repos/<owner>/<action>/git/ref/tags/<tag>` al implementar. Dependabot (D5) las mantiene al día.

`pnpm lint` no pasa prettier por `.github/`, así que el YAML se comprueba a mano con el prettier de `ui/` (lo vio la implementación). Se añaden dos pasos tras `pnpm test:e2e`: `cargo install --locked cargo-deny` y `pnpm audit:deps`. La CI sigue con `workflow_dispatch`.

### D7 · Anonimización

- **El nombre del PC con Windows** pasa a «el PC con Windows» o «PC con Windows», ajustando la concordancia, en todos los ficheros donde aparece. En las tablas de rendimiento de `docs/02-arquitectura.md`, la columna de máquina pasa a «PC con Windows (Windows 11, NTFS en NVMe)».
- Los **changes archivados** se editan solo en esa sustitución, sin tocar nada más del registro histórico. Lo mismo en la spec principal `openspec/specs/disk-scan/spec.md`, que citaba la máquina en un escenario (lo vio la implementación).
- **El usuario de Windows del autor** pasa a `C:\Users\ana` en `ai/locate.rs`, como el resto de pruebas, y en las rutas de las carpetas de trabajo temporales del PC con Windows que citan los changes archivados (lo vio la implementación).
- **`auth-status-logged-in.json`**: `loginExpiresAt` pasa a `2099-01-01T00:00:00.000Z`. `subscriptionType` y `planTier` pasan a valores genéricos de la misma forma (`"pro"`, `"pro"`) que el código siga aceptando: el código solo mira `loggedIn` y `authMethod`, y una prueba lo confirma.
- **`drive-success.json`**: las recomendaciones que nombran apps del usuario pasan a rutas genéricas del mismo tipo (`~/Library/Application Support/ExampleEditor/…`, `~/Library/Containers/com.example.App/Data/tmp`…), con sus motivos y el `result` coherentes. El README de los fixtures pasa a decir que es una salida real editada para anonimizarla, y las pruebas de `outcome.rs` y `report.rs` que comparan rutas o recuentos se ajustan.
- **Se mantienen**: `jomalopez` en los fixtures sintéticos y el autor en `publisher` y `copyright` (decisión del usuario).
- **Comprobación final**: una búsqueda con `git grep` de los datos retirados (la lista de términos se guarda fuera del repo, para no volver a publicarlos) no devuelve nada, y gitleaks sigue limpio.

### D8 · `SECURITY.md`

En inglés y en español, porque GitHub lo muestra en la pestaña *Security* a cualquiera. Contiene:
- qué versiones se atienden: la última publicada;
- cómo avisar: «Report a vulnerability» de GitHub, es decir, los avisos privados, que el usuario activa en el repo. Nunca en un *issue* público;
- qué es especialmente relevante: saltarse las rutas protegidas o la guarda del backend, borrar fuera de lo confirmado o a través de enlaces, que la IA haga algo más que leer el resumen, que algo salga del equipo sin activar la IA;
- qué esperar: respuesta en la medida de lo posible, al ser un proyecto personal.

## Risks / Trade-offs

- **[Una dependencia con licencia incompatible con la GPL]** → `cargo deny check licenses` y el script npm lo dirán al implementar. Si aparece, se busca una alternativa o se documenta la excepción antes de archivar, porque bloquea publicar binarios.
- **[Editar changes archivados]** → solo la sustitución de un nombre, revisada con `git diff --stat` y `git grep`. `openspec validate` no mira el archivo.
- **[Anonimizar `drive-success.json` lo hace menos «real»]** → se conserva la forma exacta de la salida de Claude Code. El README del fixture dice qué se cambió.
- **[`pnpm audit:deps` falla por un aviso nuevo en una dependencia transitiva]** → es lo que se busca. Si no hay arreglo, se ignora el aviso concreto en `deny.toml` con un comentario y una fecha de revisión.
- **[Los datos siguen en commits antiguos]** → aceptado por el usuario: no son secretos.

## Impacto en docs/

- `docs/02-arquitectura.md` §8 (Construcción y distribución):
  - la licencia GPL-3.0-only y dónde se declara;
  - `pnpm audit:deps` (cargo-deny y licencias npm) y cuándo se ejecuta;
  - Dependabot y las *actions* fijadas por SHA en la CI desactivada;
  - además, sustitución del nombre del PC con Windows en todo el documento.
- `docs/03-planificacion.md`:
  - la fila 3.10 `prepare-public-release` con lo que cubre y sus dependencias;
  - sustitución del nombre del PC con Windows;
  - al archivar, marcarla y dejar en el «Siguiente paso» la lista de lo que hace el usuario en GitHub.
- `docs/01-funcional.md`, `docs/04-diseno-ui.md` y `docs/design-hifi/`: ninguno. No cambian requisitos, pantallas ni textos de la app; la licencia y la distribución están en §8 de la arquitectura.
- `README.md`: Descargar, Licencia, aviso de uso, seguridad, `cargo-deny` en los requisitos previos, `pnpm audit:deps` en los comandos y en «Publicar una versión», y las frases viejas.
- `README.md`, a fondo (pedido por el usuario durante la implementación):
  - icono de la app y captura actual en los dos temas (`docs/images/`), hecha con un árbol de demostración con datos inventados (`ui/fixtures/trees/demo.json`, `?tree=demo`) para no mostrar un análisis real;
  - solo lo que necesita quien usa la app, más «Invitar a un café» (Ko-fi) y `.github/FUNDING.yml`, como en los demás proyectos del autor;
  - el detalle de desarrollo pasa a un documento nuevo, `docs/05-desarrollo.md`, que se añade a `docs/README.md` y a la tabla de fuentes de `AGENTS.md`.
- `AGENTS.md`: `pnpm audit:deps` en «Comandos» y la regla de ejecutarlo en los changes que toquen dependencias.
