# Design

## Context

Ver `proposal.md` (Why) para la motivación y las decisiones del usuario que acotan el change (sin firma, construcción local, sin updater).

Estado actual:

- `src-tauri/tauri.conf.json` tiene `bundle.active: true`, `targets: "all"` y los iconos, pero ningún metadato (editor, copyright, categoría, versión mínima de macOS) ni ajuste de instaladores. No lleva `version`, así que Tauri toma la de `src-tauri/Cargo.toml`, que hereda la del workspace (`0.0.1`). `ui/package.json` también dice `0.0.1`, sin nada que lo ate al workspace.
- Solo se ha compilado sin paquetes (`pnpm tauri build --debug --no-bundle`); nunca se ha generado un `.dmg`, `.msi` ni `.exe`.
- `.github/workflows/ci.yml` existe pero está desactivada (solo `workflow_dispatch`). El repositorio de GitHub es **privado**.
- Máquinas disponibles: el MacBook (Apple Silicon) y el PC con Windows (Windows 11 x64). No hay Mac Intel ni Windows ARM64.
- RNF-8 pide macOS 13+ (Apple Silicon e Intel) y Windows 11 x64 y ARM64; RNF-10, `.dmg` firmado y notarizado y `.msi` / `.exe`.
- La app en modo `release` ya se comporta como debe: `BARRENDERO_LANG` y las demás ayudas de depuración están tras `#[cfg(debug_assertions)]` y `main.rs` usa el subsistema `windows` (sin consola). El único riesgo es `VITE_BACKEND=mock`, que se lee al compilar la UI y metería el backend simulado en el instalador.
- La carpeta desde la que se ejecuta la app está protegida (RF-PRT-1): en la app instalada, el `.app` o la carpeta de instalación.

## Goals / Non-Goals

**Goals:**

- Un único comando, `pnpm release`, que en cada SO produce los instaladores de la versión actual, con nombres estables y sumas SHA-256, sin pasos manuales intermedios.
- Una sola fuente de la versión, comprobada por una prueba.
- Instaladores que se abren en una máquina sin herramientas de desarrollo, en el idioma del sistema, con la app en el mismo estado que `pnpm tauri dev` (backend real, sin depuración).
- Que activar la firma más adelante sea añadir configuración y secretos, sin rehacer el script.

**Non-Goals:**

- Firma, notarización, actualizaciones automáticas, GitHub Actions y publicación automática (ver «Fuera de alcance» de `proposal.md`).
- Reproducibilidad bit a bit de los instaladores.

## Decisions

### D1 · Construcción local con un script de Node, no en GitHub Actions

`scripts/release/` en la raíz: `release.mjs` (entrada, efectos: lanzar procesos, copiar, escribir sumas) y `plan.mjs` (lógica pura: qué compilaciones tocan en este SO, cómo se llaman los ficheros, el texto de `SHA256SUMS.txt`, la validación de la versión). `pnpm release` ejecuta `node scripts/release/release.mjs`.

- **Por qué Node**: está en las dos máquinas (Node 22+ es requisito) y funciona igual en zsh y PowerShell; un `Makefile` o un `.sh` no corren en Windows y un `.ps1` no en macOS. Sin dependencias: `node:child_process`, `node:fs`, `node:crypto`.
- **Por qué no en `barrendero-cli`**: la CLI es de depuración del núcleo; orquestar `pnpm tauri build` desde Rust no aporta nada.
- **Alternativa descartada**: `tauri-action` en GitHub Actions (lo que decía `02-arquitectura` §8). Decisión del usuario: el repositorio es privado y los minutos de macOS cuestan 10×; además, las pruebas ya se ejecutan en local en cada change.

### D2 · Qué construye en cada SO

| SO | Target de Rust | Paquetes | Notas |
|---|---|---|---|
| macOS | `universal-apple-darwin` | `app`, `dmg` | Un solo binario para Apple Silicon e Intel (RNF-8). Necesita los targets `aarch64-apple-darwin` y `x86_64-apple-darwin` |
| Windows | `x86_64-pc-windows-msvc` | `nsis` | |

- **Sin ARM64 en Windows** (decisión del usuario durante la implementación, 2026-11-26): no se necesita. Se había previsto un `.exe` NSIS para `aarch64-pc-windows-msvc` (WiX 3 no genera MSI para ARM64), compilado de forma cruzada con el componente «MSVC ARM64 build tools»; añadirlo más adelante es una entrada más en `BUILDS` de `plan.mjs`.
- **Sin `.msi`** (decisión del usuario durante la implementación, 2026-11-26): el `.exe` de NSIS basta. Instala para el usuario sin administrador y lleva los dos idiomas en un fichero; el `.msi` de WiX instalaba para todo el equipo con administrador y se generaba uno por idioma. Se construyó y se comprobó en el PC con Windows antes de quitarlo; volver a añadirlo es `msi` en `bundles` y `bundle.windows.wix`.
- `bundle.targets` pasa de `"all"` a `["app", "dmg", "nsis"]`: Tauri ignora los que no son del SO actual, y el script pasa `--bundles` en cada compilación para no generar de más.
- Si falta un target de Rust, el script se detiene antes de compilar y dice el comando exacto (`rustup target add …`). Con `--only <target>` se construye solo uno (con un solo target por SO apenas se usa, pero sirve si se añaden más).
- Siempre `--release` y con `--ci` (sin preguntas interactivas).

### D3 · Comprobaciones previas

Antes de compilar, el script se detiene si:

- `VITE_BACKEND` está definida en el entorno: Vite la fija al compilar la UI y `VITE_BACKEND=mock` haría que la app instalada usara siempre el backend simulado. Además, el script lanza `pnpm tauri build` con un entorno copiado del suyo sin esa variable. No sirve buscar después el mock en `ui/build/`: `mock.ts` va siempre en el paquete, porque es el respaldo fuera de Tauri.
- El árbol de git tiene cambios sin confirmar, salvo con `--allow-dirty` (para probar el script). Así cada instalador corresponde a un commit; el commit corto se anota en la salida.
- La versión no es SemVer `MAJOR.MINOR.PATCH` (D4).

No ejecuta `pnpm lint` ni `pnpm test`: es la definición de terminado de cada change y se documenta como paso previo en el procedimiento de publicación (D8).

### D4 · Versión única: la del workspace de Cargo

- Fuente: `[workspace.package] version` en `Cargo.toml`. La heredan `barrendero-core`, `barrendero-cli` y `src-tauri`; Tauri la toma de `src-tauri/Cargo.toml` porque `tauri.conf.json` no lleva `version` (se mantiene así).
- `ui/package.json` repite la versión (npm la exige si se declara); una prueba en `scripts/release/` lee las dos y falla si no coinciden.
- Primera versión publicable: **0.1.0** (el README ya llama «versión 0.1» al hito 2). Subir la versión es editar `Cargo.toml` y `ui/package.json` y confirmar; `Cargo.lock` se actualiza solo.
- Windows guarda la versión del ejecutable y del instalador como números `x.y.z`, por eso D3 rechaza sufijos de prerelease (`-beta`).

### D5 · Metadatos y ajustes del paquete

En `tauri.conf.json`:

- `bundle`: `publisher`, `copyright`, `category: "Utility"`, `shortDescription` y `longDescription` (en inglés, como los identificadores; el instalador no los traduce).
- `bundle.macOS`: `minimumSystemVersion: "13.0"` (RNF-8) y `signingIdentity: "-"` (**firma *ad hoc***). Sin ella, el `.app` universal no lleva una firma sellada y macOS, al abrir un `.dmg` descargado, dice que la app «está dañada» en lugar de ofrecer «Abrir igualmente». Para firmar de verdad bastará con sustituir `"-"` por la identidad Developer ID y añadir la notarización (variables `APPLE_*` que lee la CLI de Tauri).
- `bundle.windows.nsis`: `languages: ["English", "Spanish"]` con el idioma del sistema (sin selector) e `installMode: "currentUser"` (por omisión: sin pedir administrador; instala en `%LOCALAPPDATA%`).
- WebView2: se mantiene el modo por omisión (`downloadBootstrapper`); Windows 11 ya lo trae instalado.
- Para firmar en Windows más adelante: `bundle.windows.signCommand` o `certificateThumbprint`; no se añade nada ahora.

### D6 · Salida: `dist/release/<versión>/`

- El script copia los paquetes desde `target/<target>/release/bundle/…` a `dist/release/<versión>/` con nombre normalizado `Barrendero_<versión>_<so>_<arq>.<ext>`:
  - `Barrendero_0.1.0_macos_universal.dmg`
  - `Barrendero_0.1.0_windows_x64-setup.exe`
- Escribe `SHA256SUMS.txt` (formato de `shasum -a 256`, comprobable con `shasum -c` o `Get-FileHash`) con los ficheros de esa carpeta. Como cada SO construye lo suyo, el fichero de sumas se llama `SHA256SUMS-<so>.txt` para que los de las dos máquinas no se pisen al reunirlos.
- No copia el `.app` suelto (va dentro del `.dmg`).
- `dist/` se añade a `.gitignore`.
- **Alternativa descartada**: dejar los ficheros donde los pone Tauri. Sus nombres no dicen SO ni arquitectura de forma uniforme (`_aarch64`, `_x64`, `_universal`) y están repartidos por `target/`.

### D7 · Pruebas

- `scripts/release/plan.test.mjs` con `node --test` (sin dependencias): plan por SO (macOS → universal; Windows → x64 solo nsis; `--only`), nombres normalizados a partir de las rutas que genera Tauri texto de sumas, validación de versión y coherencia `Cargo.toml` ↔ `ui/package.json`.
- `pnpm test` pasa a incluir `test:scripts` (`node --test "scripts/**/*.test.mjs"`: con un directorio, Node 24 lo toma por un fichero). `pnpm lint` incluye `lint:scripts`: Prettier de la UI (ejecutado desde `ui/` para que encuentre su plugin) y ESLint con `--config ui/eslint.config.js` desde la raíz (desde `ui/`, ESLint ignora lo que queda fuera de su carpeta). Los `.mjs` llevan `// @ts-check` para el editor; ningún paso los compila con `tsc`.
- La compilación real no se prueba de forma automática (tarda minutos y necesita las herramientas de cada SO): se comprueba a mano en cada máquina (tareas finales), incluida la apertura de un `.dmg` en cuarentena para simular la descarga.

### D8 · Procedimiento de publicación (documentado, no automatizado)

En `README.md`, sección «Publicar una versión»:

1. Subir la versión (D4), `pnpm lint`, `pnpm test`, `pnpm test:e2e` en las dos máquinas; commit y etiqueta `v<versión>`.
2. `pnpm release` en el Mac y en el PC con Windows sobre ese commit.
3. Reunir `dist/release/<versión>/` de las dos máquinas y, si se quiere, `gh release create v<versión> --draft dist/release/<versión>/*`.

Y una sección «Instalar» para quien lo descarga: macOS (abrir el `.dmg`, arrastrar a Aplicaciones; al primer arranque, *Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente*) y Windows (SmartScreen: *Más información → Ejecutar de todas formas*), con la explicación de por qué (sin firma).

## Risks / Trade-offs

- [Gatekeeper bloquea la app sin notarizar; desde macOS 15 ya no vale Ctrl+clic → Abrir] → firma *ad hoc* (D5) para que macOS ofrezca «Abrir igualmente» y no «dañada»; instrucciones en el README; comprobarlo con un `.dmg` en cuarentena (`xattr -w com.apple.quarantine`).
- [SmartScreen avisa en Windows] → instrucciones en el README. La reputación no mejora sin firma.
- [La parte Intel del `.dmg` universal no se prueba en hardware real] → se comprueba que el binario universal contiene las dos arquitecturas (`lipo -archs`). Queda anotado como pendiente.
- [NSIS lo descarga la CLI de Tauri la primera vez] → es red en la máquina de desarrollo, no en la app (RNF-6 no se ve afectado); se avisa en el README.
- [Instalar en `%LOCALAPPDATA%` protege esa carpeta (RF-PRT-1)] → es lo esperado; se comprueba en la prueba manual que la carpeta de instalación sale con candado.
- [Los análisis guardados de `pnpm tauri dev` y de la app instalada comparten carpeta (mismo `identifier`)] → es el comportamiento deseado; el formato lleva versión (3.3) y uno incompatible se ignora.
- [Ocupación de disco: una compilación universal en `--release` añade varios GB a `target/`] → se avisa en el README junto a la nota de `cargo clean` de `02-arquitectura` §8.

## Migration Plan

No hay usuarios con instaladores anteriores. Tras el change: versión 0.1.0, primer `pnpm release` en cada máquina y, si el usuario quiere, primera Release en borrador. Sin vuelta atrás que gestionar: deshacer el change es quitar el script y los metadatos.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `docs/01-funcional.md` | RNF-10: «`.dmg` universal y `.exe` x64 (sin `.msi` ni ARM64), sin firmar por ahora; firma y notarización cuando haya cuenta de Apple Developer y certificado». §7: decisión 14 (2026-11-26) «¿Cómo se distribuye?»: construcción local, sin firma, solo el `.exe` x64 en Windows, sin actualizaciones automáticas (RNF-6), con su motivo |
| `docs/02-arquitectura.md` | §8 «Construcción y distribución»: sustituir la matriz de GitHub Actions y `tauri-action` por `pnpm release` en local (D1, D2), versión única (D4), firma *ad hoc* y dónde se activaría la real (D5), salida en `dist/release/` (D6); el updater pasa a trabajo futuro. §3: añadir `scripts/release/` y `dist/` (ignorada). §7: pruebas del script (`node --test`). §9: riesgos de Gatekeeper / SmartScreen sin firma |
| `docs/03-planificacion.md` | Fila 3.1: alcance real (local, sin firma, sin updater). Nuevo change 3.7 `add-signed-updates` (firma, notarización y actualizaciones; capacidad por decidir, pendiente de cuenta, certificado, la decisión sobre RNF-6 y Ajustes) y su arista `3.1 → 3.7` en el diagrama. Al archivar, marcar 3.1 como hecho y añadirlo a la lista de orden |
| `docs/04-diseno-ui.md`, `docs/design-hifi/` | Ninguno: no cambia ninguna pantalla |
| `README.md` | Comando `pnpm release`; `pnpm lint` y `pnpm test` cubren también `scripts/`; `scripts/release/` en la estructura; sección «Instalar» (Gatekeeper, SmartScreen, sumas, sin actualizaciones automáticas) antes de «Desarrollo»; sección «Publicar una versión» (requisitos por SO, rechazos del script, pasos con `gh release create --draft`); fila del hito 3 con 3.1 |
| `AGENTS.md` | Sección «Comandos»: `pnpm release`, `pnpm lint` / `pnpm test` también sobre `scripts/`, y una nota «Instaladores» (sin firmar, nunca con `VITE_BACKEND`, versión única comprobada por `pnpm test:scripts`) |
