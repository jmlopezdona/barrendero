# Tasks

## 1. Licencia y metadatos

- [x] 1.1 `LICENSE` con el texto íntegro de la GPL v3; `license = "GPL-3.0-only"` y `repository` en `[workspace.package]` de `Cargo.toml`; `"license": "GPL-3.0-only"` en `package.json` y `ui/package.json` (y `repository` en el raíz); `bundle.license` en `src-tauri/tauri.conf.json` (D1). Verificar con `cargo metadata --format-version 1 --no-deps` (los tres crates con la licencia nueva), `pnpm test` (la prueba de versiones de `scripts/` sigue pasando) y `pnpm tauri build --debug --no-bundle`
- [x] 1.2 Comentario de `Cargo.toml` sobre `unsafe`: incluir `permissions/sys`. Verificar con `cargo clippy --workspace --all-targets -- -D warnings`

## 2. Comprobación de dependencias

- [x] 2.1 `deny.toml` (avisos de RustSec, lista de licencias permitidas compatibles con la GPL-3.0, duplicados como aviso, solo crates.io) (D2). Instalar `cargo-deny` y ajustar la lista a lo que aparezca de verdad, justificando cada excepción con un comentario; si alguna licencia es incompatible, parar y decidirlo con el usuario. Verificar con `cargo deny check`
- [x] 2.2 `scripts/licenses/check.mjs` con su lógica pura en una función y `check.test.mjs` (licencia permitida, no permitida, expresión `OR`, paquete sin licencia) (D3). Verificar con `pnpm test:scripts`, `pnpm lint:scripts` y ejecutándolo contra la UI real (`node scripts/licenses/check.mjs`)
- [x] 2.3 Script `audit:deps` en el `package.json` raíz (D4). Verificar con `pnpm audit:deps` en macOS
- [x] 2.4 `.github/dependabot.yml`: `cargo`, `npm` (raíz y `ui/`) y `github-actions`, mensual y con menores y parches agrupados (D5). Verificar el YAML contra el esquema de Dependabot (`npx --yes @bugron/validate-dependabot-yaml` o revisión manual frente a la documentación de GitHub)
- [x] 2.5 `.github/workflows/ci.yml`: cada `uses:` fijado por SHA con la versión en un comentario (SHAs resueltos con `gh api`), y pasos `cargo install --locked cargo-deny` y `pnpm audit:deps`; sigue con `workflow_dispatch` (D6). Verificar con prettier sobre `.github/` (`pnpm lint` no lo cubre) y `gh workflow view ci.yml`

## 3. Anonimización

- [x] 3.1 Sustituir el nombre del PC con Windows del autor por «el PC con Windows» o «PC con Windows», con la concordancia correcta, en `crates/`, `docs/` y `openspec/` (incluido el archivo), sin cambiar nada más (D7). Verificar con `git grep` del nombre sin resultados y revisando `git diff` por fichero
- [x] 3.2 El usuario de Windows del autor → `C:\Users\ana` en las pruebas de `crates/barrendero-core/src/ai/locate.rs` y en las rutas de las carpetas de trabajo temporales que citan los changes archivados. Verificar con `cargo test -p barrendero-core locate`
- [x] 3.3 Fixtures de `crates/barrendero-core/tests/fixtures/ai/`: `auth-status-logged-in.json` con fecha y plan genéricos; `drive-success.json` con rutas y motivos genéricos en lugar de las apps del usuario, con `result` coherente; README de los fixtures actualizado; ajustar las pruebas de `outcome.rs` y `report.rs` (D7). Verificar con `cargo test -p barrendero-core ai`
- [x] 3.4 Comprobación final de datos personales (D7): una búsqueda con `git grep` de los datos retirados (la lista de términos se guarda fuera del repo, para no volver a publicarlos) sin resultados y `gitleaks git --redact .` sin fugas

## 4. Documentos del repo

- [x] 4.1 `SECURITY.md` en inglés y en español: versiones atendidas, aviso privado por GitHub, qué es especialmente relevante en una app que borra ficheros y qué esperar (D8)
- [x] 4.2 `README.md`:
  - sección «Descargar», que apunta a las Releases del repo, y «Instalar» enlazado desde ahí;
  - aviso de uso: borra ficheros, con la Papelera por defecto y sin garantía;
  - «Licencia» (GPL-3.0-only, copyright) e «Informar de un fallo o una vulnerabilidad» (issues y `SECURITY.md`);
  - `cargo-deny` en los requisitos previos;
  - `pnpm audit:deps` en «Comandos» y en «Publicar una versión»;
  - corregir «La explicación de carpetas con IA será opcional…» y la nota de `rules/`.

  Verificar que los comandos citados se ejecutan tal como están escritos y que los enlaces relativos existen
- [x] 4.3 `AGENTS.md`: `pnpm audit:deps` en «Comandos» y la regla de ejecutarlo en los changes que añadan o actualicen dependencias. Verificar coherencia con el README
- [x] 4.4 `docs/02-arquitectura.md` §8: licencia y dónde se declara, `pnpm audit:deps` (cargo-deny, licencias npm, `pnpm audit`) y cuándo se ejecuta, Dependabot y *actions* fijadas por SHA en la CI desactivada
- [x] 4.5 `docs/03-planificacion.md`: la fila 3.10 `prepare-public-release` con lo que cubre y sus dependencias (3.1, 3.8, 3.9), y en «Siguiente paso» la lista de lo que hace el usuario en GitHub (ver 5.3)
- [x] 4.6 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 4.7 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizarlo

- [x] 4.8 README a fondo, pedido por el usuario durante la implementación:
  - cabecera con el icono real de la app (`src-tauri/icons/`) en lugar del emoji;
  - captura nueva del Explorador actual (treemap) en tema oscuro y claro (`docs/images/explorer-{dark,light}.png`, con `<picture>`), con datos inventados y no los de un análisis real: árbol nuevo del backend simulado `ui/fixtures/trees/demo.json` (`?tree=demo`, usuaria `lucia`, 737 GB), con sus rutas añadidas a las sugerencias de macOS y la prueba de esas sugerencias adaptada (cada ruta pertenece a uno de los árboles de su sistema);
  - README corto para quien usa la app: qué hace, privacidad, instalar, estado, contribuir, documentación y licencia;
  - el detalle de desarrollo (stack, estructura, requisitos, Windows desde cero, comandos, backend simulado, publicar una versión) pasa sin cambios a `docs/05-desarrollo.md`, enlazado desde el README, `docs/README.md` y `AGENTS.md`;
  - referencias a secciones del README actualizadas en `AGENTS.md`, `docs/02-arquitectura.md` y `docs/03-planificacion.md`;
  - «Invitar a un café» con Ko-fi, como en smart-bike: sección del README, enlace en la cabecera y `.github/FUNDING.yml` (botón *Sponsor* de GitHub).

  Verificado con una comprobación de que existen los enlaces relativos del README y de `docs/05-desarrollo.md`

## 5. Comprobación manual y validación

- [x] 5.1 Comprobación manual en macOS:
  - `pnpm audit:deps` pasa;
  - `pnpm release --allow-dirty` construye el `.dmg`, y el `Info.plist` y los metadatos del paquete siguen correctos;
  - el README se lee bien en la vista previa de GitHub (enlaces e imágenes)
  - *Hecho (2026-11-29)*: `pnpm audit:deps` pasa; `pnpm release --allow-dirty` deja `Barrendero_0.1.0_macos_universal.dmg` (arm64 + x86_64, `Info.plist` con `com.barrendero.desktop`, 0.1.0, macOS 13.0 y el copyright). La vista previa de GitHub queda para cuando se suba; los enlaces relativos del README existen.
- [x] 5.2 Comprobación manual en Windows 11 (el PC con Windows):
  - `pnpm lint`, `pnpm test` y `pnpm audit:deps` (con `cargo install --locked cargo-deny`);
  - `pnpm release --allow-dirty` construye el `.exe`, y el instalador muestra los mismos datos de editor y copyright
  - *Hecho (2026-11-29, por SSH, en un worktree temporal de `2b5e4f0` con el cambio aplicado como parche)*: `pnpm install --frozen-lockfile`, `cargo install --locked cargo-deny`, `pnpm lint`, `pnpm test` (Rust: 407 del núcleo y el resto; 791 de vitest; 39 de scripts) y `pnpm audit:deps` (sin avisos; 180 paquetes de la UI, uno menos que en macOS por los binarios opcionales de cada SO) pasan; `pnpm release --allow-dirty` deja `Barrendero_0.1.0_windows_x64-setup.exe` con copyright y versión correctos. Después se borraron el worktree y los temporales.
- [x] 5.3 Lista para el usuario tras archivar (no la ejecuta el agente; queda anotada en `docs/03-planificacion.md`):
  - cambiar el repo a público;
  - activar en *Settings › Security* los avisos privados de vulnerabilidades, las alertas de Dependabot y las actualizaciones de seguridad;
  - revisar la pestaña *Security* (debe mostrar `SECURITY.md`) y la licencia detectada por GitHub (GPL-3.0)
  - *Anotada (2026-11-29)* en el punto 39 de `docs/03-planificacion.md`; la hace el usuario.
- [x] 5.4 Ejecutar `openspec validate prepare-public-release --strict` y verificar que pasa
