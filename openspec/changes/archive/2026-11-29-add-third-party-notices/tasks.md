# Tasks

## 1. Rust: `cargo about`

- [x] 1.1 Instalar `cargo-about`; crear `about.toml` (licencias aceptadas, las de `allow` de `deny.toml`; los tres targets; sin dependencias de compilación ni de pruebas; sin los crates propios) y la plantilla `about.hbs`, que da la sección «Rust» en Markdown con los crates agrupados por licencia y cada texto una vez (D2). Si alguna licencia no se reconoce, añadir una aclaración justificada. Verificar con `cargo about generate about.hbs` sin errores ni avisos de licencia, y revisando que no aparezcan `barrendero*` ni `proptest` (pruebas). `tempfile` sí, porque es dependencia normal de `barrendero-core` desde 3.9 (D2)

## 2. Interfaz: paquetes empaquetados

- [x] 2.1 Plugin mínimo de Vite en `ui/vite.config.ts` que, en la compilación de producción, escribe en `ui/.svelte-kit/bundled-packages.json` los paquetes de `node_modules` que entran en el paquete, con nombre y versión (D3). Verificar con `pnpm build:ui` que existe, que incluye `svelte`, `@sveltejs/kit`, `@lucide/svelte`, `@tauri-apps/api` y las dos fuentes, y que nada nuevo aparece en `ui/build/`
- [x] 2.2 `scripts/licenses/notices.mjs` con la lógica pura (paquete a partir de la ruta de pnpm, elegir el fichero de licencia, componer el Markdown con las dos secciones y la nota de cabecera) y `notices.test.mjs`: ruta de paquete con y sin *scope*, `LICENSE.md` frente a `license`, paquete sin fichero (texto SPDX estándar y nota), orden estable (D1, D3). Verificar con `pnpm test:scripts` y `pnpm lint:scripts`
- [x] 2.3 `pnpm notices` (compila la UI, ejecuta `cargo about` y escribe `THIRD-PARTY-NOTICES.md`) y `--check`, que falla si el fichero no está al día; `audit:deps` con `--check` (D4). Generar y versionar `THIRD-PARTY-NOTICES.md` y revisarlo a mano la primera vez (crates de los dos SO, las fuentes OFL, sin herramientas). Verificar con `pnpm notices --check` en verde y en rojo tras cambiar una línea del fichero

## 3. Instaladores y versión

- [x] 3.1 `bundle.resources` en `src-tauri/tauri.conf.json` (D5). Verificar con `pnpm tauri build --debug` (con paquetes) que `Barrendero.app/Contents/Resources/THIRD-PARTY-NOTICES.md` existe y coincide con el del repo
- [x] 3.2 `scripts/release/`: copiar `THIRD-PARTY-NOTICES.md` a `dist/release/<versión>/`, incluirlo en `SHA256SUMS-<so>.txt` y detenerse si falta, con la lógica en `plan.mjs` y sus pruebas en `plan.test.mjs` (D5). Verificar con `pnpm test:scripts`
- [x] 3.3 Versión 0.9.0 en `[workspace.package]` de `Cargo.toml` y en `ui/package.json`, y `Cargo.lock` actualizado (D6). Verificar con `pnpm test:scripts` (las versiones coinciden) y `cargo metadata --no-deps` (los tres crates en 0.9.0)
- [x] 3.4 `.github/workflows/ci.yml`: `cargo install --locked --features cli cargo-about` antes de `pnpm audit:deps` (D7). Verificar con prettier sobre `.github/`

## 4. Documentación

- [x] 4.1 `docs/02-arquitectura.md` §8:
  - avisos de terceros: contenido, generación, sitio en cada instalador y comprobación;
  - versión 0.9.0 desde 3.11;
  - `--prerelease` hasta la 1.0
- [x] 4.2 `docs/05-desarrollo.md`:
  - `cargo-about` en los requisitos previos;
  - `pnpm notices` en los comandos;
  - «Publicar una versión» con `pnpm notices` y `audit:deps` antes de construir, `THIRD-PARTY-NOTICES.md` entre los adjuntos y `gh release create … --prerelease` para la 0.x
- [x] 4.3 `README.md` («Licencia»: enlace a `THIRD-PARTY-NOTICES.md`) y `AGENTS.md` (`pnpm notices` en «Comandos»; regenerarlo en los changes que toquen dependencias). Verificar que los enlaces existen
- [x] 4.4 `docs/03-planificacion.md`: la fila 3.11 con lo que cubre de verdad
- [x] 4.5 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 4.6 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `05-desarrollo`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizarlo

## 5. Comprobación manual y validación

- [x] 5.1 Comprobación manual en macOS: `pnpm audit:deps` pasa; `pnpm release --allow-dirty` deja en `dist/release/0.9.0/` el `.dmg`, `THIRD-PARTY-NOTICES.md` y las sumas con los dos; al montar el `.dmg`, el fichero está dentro de la app y «Acerca de Barrendero» dice 0.9.0
- [x] 5.2 Comprobación manual en Windows 11 (el PC con Windows): `pnpm lint`, `pnpm test`, `pnpm audit:deps` (con `cargo install --locked --features cli cargo-about`; el `--check` debe dar el mismo fichero que en macOS) y `pnpm release --allow-dirty`; instalar el `.exe` y comprobar que `THIRD-PARTY-NOTICES.md` está en la carpeta de instalación y que la versión es 0.9.0. Hecho el 2026-11-29: `lint`, `test` y `audit:deps` pasan, `notices ok` (mismo SHA-256 que en macOS), y el `.exe` instala `THIRD-PARTY-NOTICES.md` junto a `barrendero.exe` 0.9.0. `cargo install` necesita `--features cli` para instalar el binario de `cargo-about` (corregido en docs y CI)
- [x] 5.3 Ejecutar `openspec validate add-third-party-notices --strict` y verificar que pasa
