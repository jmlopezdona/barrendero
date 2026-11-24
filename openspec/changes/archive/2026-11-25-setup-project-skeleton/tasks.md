# Tasks

## 1. Workspace de Rust y núcleo

- [x] 1.1 Crear `Cargo.toml` de workspace (edición 2024, miembros `crates/*` y `src-tauri`) y `rust-toolchain.toml` (canal `1.100`, `rustfmt` y `clippy`); verificar que `cargo metadata --no-deps` lista los tres miembros
- [x] 1.2 Crear `crates/barrendero-core` con `app_info() -> AppInfo { name, version, os, arch }` (D6) y su prueba unitaria; verificar con `cargo test -p barrendero-core`
- [x] 1.3 Crear `crates/barrendero-cli` con `clap` y el subcomando `version`, que imprime el `app_info` del núcleo; verificar con `cargo run -p barrendero-cli -- version` y una prueba de integración que comprueba la salida
- [x] 1.4 Configurar `rustfmt.toml` y lints del workspace; verificar que `cargo fmt --check` y `cargo clippy --workspace --all-targets -- -D warnings` pasan

## 2. UI con SvelteKit y backend simulado

- [x] 2.1 Crear `package.json` (privado, `packageManager: pnpm@12.4.1`, `engines.node >= 22`) y `pnpm-workspace.yaml` en la raíz, y el paquete `ui/` con SvelteKit, Svelte 5, TypeScript y `adapter-static` en modo SPA (`ssr = false`, `fallback: 'index.html'`) (D1, D2); verificar que `pnpm install` termina sin errores y `pnpm --filter ui build` genera `ui/build/index.html`
- [x] 2.2 Definir en `ui/src/lib/ipc/` la interfaz `Backend`, la implementación `mock.ts` y la selección de backend (`window.__TAURI_INTERNALS__` o `VITE_BACKEND=mock`) (D5), y crear `ui/fixtures/` con un `README.md` que explique su uso; verificar con pruebas de `vitest` que cubren la selección y la respuesta del mock
- [x] 2.3 Crear la pantalla provisional `ui/src/routes/+page.svelte`, que muestra nombre, versión y plataforma desde `appInfo()`, con un comentario que indique que es provisional y se sustituye en 1.1 (D10); verificar con `pnpm dev` que en el navegador se ve el resultado del mock
- [x] 2.4 Configurar `prettier`, `eslint` (con el plugin de Svelte) y `svelte-check`; verificar que `pnpm --filter ui lint` y `pnpm --filter ui check` pasan
- [x] 2.5 Configurar Playwright (solo Chromium) contra `vite preview` en modo mock, con una prueba de humo que comprueba que la pantalla muestra «Barrendero» y la versión; verificar con `pnpm test:e2e`

## 3. App Tauri e IPC tipado

- [x] 3.1 Crear `src-tauri/` con Tauri 2: `tauri.conf.json` con identificador `com.barrendero.desktop`, ventana de 1280×800 (mínimo 960×640), `backgroundColor` `#111317`, CSP restrictiva y comandos `before*`, `devUrl` y `frontendDist` de D2/D7, y la *capability* `core:default`; añadir `@tauri-apps/cli` en la raíz; verificar que `pnpm tauri dev` abre la ventana «Barrendero» en macOS
- [x] 3.2 Exponer el comando `app_info` con `tauri-specta` (versiones exactas fijadas) y exportar los tipos a `ui/src/lib/ipc/bindings.ts` en el arranque de depuración (D4); verificar que el fichero se genera y que el tipo `AppInfo` coincide con el de Rust
- [x] 3.3 Implementar `ui/src/lib/ipc/tauri.ts` sobre `bindings.ts`; verificar en `pnpm tauri dev` que la pantalla muestra la versión real y `macos/aarch64`, y que con `VITE_BACKEND=mock` muestra los datos del mock
- [x] 3.4 Añadir la prueba `bindings_are_up_to_date`, que falla si `bindings.ts` no coincide con los tipos actuales; verificar que pasa y que falla al modificar el fichero a mano
- [x] 3.5 Actualizar `docs/02-arquitectura.md`: ADR-2 pasa a «SvelteKit (adapter-static, SPA)», §3 incorpora los ficheros de la raíz y `bindings.ts` (generado), y §5.1 incluye `app_info` como comando de diagnóstico; verificar que las rutas citadas existen en el repo

## 4. Scripts, CI y documentación de uso

- [x] 4.1 Añadir scripts en la raíz: `dev`, `tauri`, `lint` (Rust y UI), `test` (`cargo test` y `vitest`), `test:e2e` (D8); verificar que `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan en local
- [x] 4.2 Crear `.github/workflows/ci.yml` con la matriz `macos-14` / `windows-latest` y los pasos de D9; verificar la sintaxis con `actionlint` (o, si no está disponible, revisando el YAML y anotando que la primera ejecución real queda pendiente de crear el remoto)
- [x] 4.3 Actualizar `README.md`: sección «Desarrollo» con los comandos reales y la tabla de estado; verificar que cada comando documentado se ejecuta tal como está escrito
- [x] 4.4 Actualizar `AGENTS.md`: sección «Comandos» con los comandos, cómo regenerar `bindings.ts` y cómo forzar el backend simulado; verificar que coincide con los scripts de `package.json`
- [x] 4.5 Comprobar que `.gitignore` excluye `target/`, `node_modules/`, `ui/build/`, `ui/.svelte-kit/` y los informes de Playwright, y que `bindings.ts` sí se versiona; verificar con `git status` tras compilar y probar

## 5. Verificación final

- [x] 5.1 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado
- [x] 5.2 Comprobación manual en macOS: clonar en limpio, `pnpm install`, `pnpm tauri dev` muestra la ventana con `macos/aarch64`, y `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan
- [x] 5.3 Comprobación manual en Windows 11: instalar los prerrequisitos (Rust, Node, pnpm, WebView2, Build Tools), clonar, `pnpm install`, `pnpm tauri dev` muestra la ventana con `windows/x86_64` (o `aarch64`), y lint y pruebas pasan; anotar en `README.md` cualquier paso de instalación que faltara
- [x] 5.4 Ejecutar `openspec validate setup-project-skeleton --strict` y verificar que pasa

## Notas de implementación

- 3.1: verificado que `pnpm tauri dev` abre la ventana «Barrendero» de 1280×800 (comprobado con System Events) y que el webview carga la UI.
- 3.3: comprobado por el usuario en macOS: `pnpm tauri dev` muestra `v0.0.1 · macos/aarch64` y `VITE_BACKEND=mock pnpm tauri dev` muestra `v0.0.0-mock · mock/web`. Se añadió `color-scheme: dark` a la pantalla provisional para que el texto se lea sobre el fondo oscuro.
- 5.2: comprobado por el agente en un clon limpio de `f7577cb` en un directorio temporal. `pnpm install`, `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan y `git status` queda limpio. `pnpm tauri dev` abre la ventana «Barrendero» de 1280×800; su texto, leído por accesibilidad (System Events), es «Barrendero» y `v0.0.1 · macos/aarch64`.
- 5.3: comprobado por el agente por SSH en Windows 11 x64 (pc-juegos), sobre un clon de GitHub con una deploy key de solo lectura.
  - Se instalaron con winget Rust (rustup) y pnpm; Node 24, Visual Studio con C++ y WebView2 ya estaban.
  - `pnpm install`, `pnpm lint`, `pnpm test`, `pnpm test:e2e` y `pnpm tauri build --debug --no-bundle` pasan.
  - `pnpm test` fallaba al principio con `STATUS_ENTRYPOINT_NOT_FOUND`; se corrigió incrustando el manifiesto de Windows en todos los binarios (ver design D7).
  - `pnpm tauri dev`, lanzado en la sesión de escritorio con una tarea programada interactiva, muestra la ventana «Barrendero» con `v0.0.1 · windows/x86_64`, leída por UI Automation y en una captura.
  - En `README.md` se añadieron los pasos de instalación con winget, `rustup toolchain install` y el aviso del firewall.
- 4.2: CI desactivada por decisión del usuario: solo `workflow_dispatch`, sin `push` ni `pull_request`. `actionlint` no está instalado. YAML revisado a mano y parseado sin errores; `pnpm tauri build --debug --no-bundle` pasa en local. La primera ejecución real queda pendiente hasta crear el remoto.

## Workflow follow-up

- Archivar con `/openspec-archive-change setup-project-skeleton` (se archiva con `--skip-specs`, ya que el change no tiene specs).
- Al archivar, marcar el change 0.1 como hecho en la tabla del hito 0 de `docs/03-planificacion.md`.
- La CI está desactivada (solo manual). Para activarla, devolver `push` y `pull_request` al bloque `on:` de `ci.yml`.
