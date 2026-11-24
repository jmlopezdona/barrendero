# Design

## Context

- El repo solo tiene `docs/`, `openspec/`, `.claude/skills/`, `README.md` y `AGENTS.md`. Ver `proposal.md` (Why).
- Estructura objetivo fijada en `docs/02-arquitectura.md` §3. La regla de dependencias es que `barrendero-core` no conoce Tauri ni la UI.
- Herramientas del Mac de desarrollo: Rust 1.100 (`aarch64-apple-darwin`), Node 24.16, pnpm 12.4, Xcode CLT. El PC con Windows 11 tendrá que instalar Rust, Node, pnpm y los prerrequisitos de Tauri.
- No hay remoto de git, así que la CI se define pero no se puede ejecutar hasta subir el repo.

## Goals / Non-Goals

**Goals:**

- Un único `pnpm install` deja todo listo, y un único comando arranca la app real (`pnpm tauri dev`) o la UI con backend simulado en el navegador (`pnpm dev`).
- El contrato IPC queda tipado de extremo a extremo desde el primer comando, y la CI detecta si los tipos generados están desactualizados.
- Lint, formato y pruebas pasan en local y en CI, en macOS y Windows.

**Non-Goals:**

- Diseño visual: la pantalla provisional no implementa ninguna captura de `docs/design-hifi/` y no tiene estados que cubrir.
- Empaquetado distribuible (`tauri build` con bundle, firma).

## Decisions

### D1 · SvelteKit en modo SPA estático para `ui/`

SvelteKit con `@sveltejs/adapter-static`, `ssr = false` y `fallback: 'index.html'`. Tauri sirve `ui/build/`.

- **Por qué**: la plantilla oficial de Tauri para Svelte usa esta combinación, y el enrutado por ficheros encaja con `ui/src/routes/` de la arquitectura. También permite la ruta `/catalog` solo en desarrollo (change 0.3) sin añadir un router.
- **Alternativa descartada**: Vite + Svelte sin Kit con un router de terceros. Obliga a añadir y mantener otra dependencia para lo mismo.
- Con `ssr = false` evitamos fallos por acceder a `window` durante el prerenderizado.

### D2 · pnpm workspace en la raíz

`package.json` privado en la raíz con `@tauri-apps/cli` y los scripts, más `pnpm-workspace.yaml` con el paquete `ui`. En `tauri.conf.json`:

- `beforeDevCommand: pnpm --filter ui dev`
- `devUrl: http://localhost:5173`
- `beforeBuildCommand: pnpm --filter ui build`
- `frontendDist: ../ui/build`

- **Por qué**: la CLI de Tauri busca `src-tauri/` desde el directorio actual. Con los scripts en la raíz, todos los comandos se lanzan desde el mismo sitio, tanto en el Mac como en Windows.
- Se fija `packageManager: pnpm@12.4.1` y `engines.node >= 22`.

### D3 · Toolchain de Rust fijada

`rust-toolchain.toml` con `channel = "1.100"` y los componentes `rustfmt` y `clippy`. Edición 2024 en el workspace.

- **Por qué**: Mac y PC compilan con exactamente la misma versión. Subirla será un cambio explícito.
- **Alternativa descartada**: `stable` sin fijar. Una versión nueva de clippy podría romper la CI sin haber tocado nada.

### D4 · Tipos IPC con `tauri-specta`

- Los comandos se registran con `tauri_specta::Builder`.
- En compilaciones de depuración, el arranque exporta los tipos a `ui/src/lib/ipc/bindings.ts`, que se versiona.
- Una prueba de Rust (`bindings_are_up_to_date`) genera los tipos en memoria y los compara con el fichero; si no coinciden, falla. Así la CI detecta tipos desactualizados.
- **Alternativa descartada**: `ts-rs` más envoltorios escritos a mano. Duplica la firma de cada comando, justo lo que la arquitectura prohíbe.
- **Riesgo**: `specta`/`tauri-specta` siguen en versión 2.0.0-rc. Se fijan versiones exactas en `Cargo.toml` (ver Risks).

### D5 · Interfaz `Backend` con dos implementaciones

`ui/src/lib/ipc/index.ts` define la interfaz `Backend`, con un método por comando (hoy solo `appInfo()`).

- `tauri.ts` la implementa sobre `bindings.ts`.
- `mock.ts` la implementa con datos fijos y, más adelante, con `ui/fixtures/*.json`.
- **Selección**: si existe `window.__TAURI_INTERNALS__`, se usa Tauri; si no, el mock. `VITE_BACKEND=mock` fuerza el mock incluso dentro de Tauri, útil para depurar la UI.
- **Por qué**: es la base de la estrategia «primero contra el mock» (`docs/04-diseno-ui.md` §4, nivel 3) y permite probar la UI con Playwright en el navegador, porque el WebDriver de Tauri no funciona en macOS.

### D6 · Comando de humo `app_info`

- `barrendero_core::app_info()` devuelve `AppInfo { name, version, os, arch }` a partir de `CARGO_PKG_VERSION` y `std::env::consts`.
- `src-tauri` lo expone tal cual como comando.
- **Por qué**: valida de extremo a extremo el camino núcleo → comando → tipos generados → UI → mock, sin adelantar funcionalidad de otros changes. La lógica vive en el núcleo para respetar la regla de dependencias y poder probarla con `cargo test`.

### D7 · Ventana y seguridad base

- Identificador `com.barrendero.desktop`. Se evita que acabe en `.app`, que Tauri desaconseja en macOS, y no lleva datos personales.
- Ventana «Barrendero» de 1280×800, mínimo 960×640, con color de fondo `#111317` para evitar el destello blanco al abrir (valor provisional; en 0.2 se sustituye por el token `bg.canvas`).
- CSP restrictiva (`default-src 'self'`, más `ipc:` y `http://ipc.localhost` en `connect-src`). Sin permisos de red ni de sistema de ficheros en las *capabilities* de Tauri más allá de `core:default`. Coherente con RNF-6 (sin telemetría).

### D8 · Calidad y pruebas

| Ámbito | Herramientas |
|---|---|
| Rust | `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` |
| UI | `prettier --check`, `eslint`, `svelte-check`, `vitest` (selección de backend y mock), Playwright con Chromium contra `vite preview` en modo mock (prueba de humo: la pantalla muestra el nombre y la versión) |

Scripts en la raíz:

- `pnpm lint`: formato y lint de Rust y de la UI.
- `pnpm test`: `cargo test` y `vitest`.
- `pnpm test:e2e`: Playwright.

### D9 · CI

`.github/workflows/ci.yml` con una matriz de `macos-14` y `windows-latest`. En ambos se ejecutan:

1. Instalación de pnpm y Node (con caché).
2. Toolchain de Rust leída de `rust-toolchain.toml`, más `Swatinem/rust-cache`.
3. `pnpm install --frozen-lockfile`.
4. `pnpm --filter ui build`. Tiene que ir antes de compilar `src-tauri`, porque `generate_context!` exige que exista `frontendDist`.
5. `pnpm lint`.
6. `pnpm test`.
7. `pnpm test:e2e`.
8. `pnpm tauri build --debug --no-bundle`.

Linux queda fuera de la matriz (fuera de alcance según `docs/01-funcional.md`).

### D10 · Pantalla provisional

`ui/src/routes/+page.svelte` muestra «Barrendero» y la línea `vX.Y.Z · macos/aarch64` obtenida de `appInfo()`, con CSS mínimo.

La regla de no escribir colores ni tamaños a mano empieza a aplicarse en 0.2. Esta pantalla es provisional y se sustituye en 1.1 por la pantalla Unidades. Se deja anotado en el propio fichero.

## Risks / Trade-offs

- **[`tauri-specta` en RC con cambios de API]** → Versiones exactas fijadas (`=2.0.0-rc.x`). La prueba de D4 avisa si una actualización cambia los tipos. Si la integración da problemas, la alternativa es escribir los tipos con `specta` y la llamada `invoke` a mano para un único comando, documentándolo en este diseño.
- **[CI lenta, sobre todo en Windows (≈10–15 min)]** → Caché de Rust y de pnpm. Playwright solo instala Chromium.
- **[Prerrequisitos de Windows]** → `README.md` enlaza la guía de prerrequisitos de Tauri, y la tarea de comprobación manual en Windows incluye instalarlos desde cero y anotar cualquier paso que falte.
- **[pnpm 12 es reciente y la CI podría usar otra versión]** → La acción de pnpm lee `packageManager` del `package.json`.
- **[Exportar los tipos en el arranque de depuración modifica un fichero versionado]** → Solo cambia si cambian los tipos, y en ese caso el cambio es intencionado y va en el commit. La prueba de D4 evita que se olvide.

## Migration Plan

No aplica: no hay código previo. Para deshacer el change basta con revertir el commit.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `README.md` | Sección «Desarrollo»: comandos reales (`pnpm install`, `pnpm dev`, `pnpm tauri dev`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`) y la tabla de estado (hito 0.1 hecho) |
| `AGENTS.md` | Sección «Comandos»: los mismos comandos, cómo regenerar `bindings.ts` y la selección del backend simulado |
| `docs/02-arquitectura.md` | ADR-2: precisar «SvelteKit (adapter-static, SPA)». §3: añadir los ficheros de la raíz (`package.json`, `pnpm-workspace.yaml`, `rust-toolchain.toml`, `.github/`) y `ui/src/lib/ipc/bindings.ts` (generado). §5.1: añadir `app_info` como comando de diagnóstico |
| `docs/03-planificacion.md` | Al archivar: marcar 0.1 como hecho en la tabla del hito 0 |
| `docs/04-diseno-ui.md`, `docs/design-hifi/` | Ninguno: la pantalla provisional no implementa diseño validado |
| `docs/01-funcional.md` | Ninguno: no cambia ningún requisito |
