# Desarrollo de Barrendero

Guía para compilar, probar y publicar Barrendero. Lo que hace la app y cómo instalarla está en el [README](../README.md); las reglas para agentes de IA, en [AGENTS.md](../AGENTS.md).

## Stack

- [Tauri 2](https://tauri.app): un solo código para macOS y Windows, binario de ~10 MB.
- **Rust** para el núcleo (análisis del disco, árbol en memoria, borrado, reglas).
- **Svelte 5 + TypeScript + Vite** para la interfaz. El icicle se dibuja en Canvas 2D.

Detalles en [docs/02-arquitectura.md](02-arquitectura.md).

## Estructura del repositorio

```
barrendero/
├── crates/
│   ├── barrendero-core/   # lógica en Rust puro (sin Tauri)
│   └── barrendero-cli/    # CLI de depuración y benchmarks
├── src-tauri/             # app Tauri: comandos, permisos, empaquetado
├── ui/                    # interfaz Svelte
├── site/                  # web pública en GitHub Pages (SvelteKit estático)
├── scripts/release/       # `pnpm release`: instaladores de la versión actual
├── scripts/licenses/      # licencias de los paquetes npm de la UI (`pnpm audit:deps`) y avisos de terceros (`pnpm notices`)
├── rules/                 # reglas de sugerencias (TOML)
├── docs/                  # requisitos, arquitectura, planificación, diseño
└── openspec/              # specs y changes (desarrollo guiado por specs)
```

## Requisitos previos

- [Rust](https://rustup.rs) con `rustup`. La versión exacta (1.100) la fija `rust-toolchain.toml`; instálala con `rustup toolchain install` desde la raíz del repo.
- [Node.js](https://nodejs.org) 22+ y [pnpm](https://pnpm.io) 12 (`corepack enable` o `npm i -g pnpm`). pnpm cambia solo a la versión de `packageManager`.
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) (`openspec` CLI)
- [cargo-deny](https://github.com/EmbarkStudios/cargo-deny), para `pnpm audit:deps`: `cargo install --locked cargo-deny` (o `brew install cargo-deny` en macOS)
- [cargo-about](https://github.com/EmbarkStudios/cargo-about), para `pnpm notices` y `pnpm audit:deps`: `cargo install --locked --features cli cargo-about` (o `brew install cargo-about` en macOS)
- macOS: Xcode Command Line Tools · Windows: [requisitos de Tauri](https://tauri.app/start/prerequisites/) (WebView2, Build Tools de Visual Studio con «Desarrollo para el escritorio con C++»)

### Windows 11 desde cero

Comprobado en un PC con Windows 11 x64 (Rust y pnpm instalados así; Node y Visual Studio ya estaban). WebView2 ya viene con Windows 11.

```powershell
winget install -e --id Rustlang.Rustup
winget install -e --id pnpm.pnpm
winget install -e --id OpenJS.NodeJS.LTS            # si no tienes Node 22+
winget install -e --id Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"   # si no tienes Visual Studio con C++
```

Abre una terminal nueva (para que coja el `PATH`) y, en la raíz del repo:

```powershell
rustup toolchain install
pnpm install
pnpm --filter ui exec playwright install chromium
```

No hace falta cambiar `core.autocrlf`: `.gitattributes` fuerza LF en el repo.

La primera vez que ejecutes `pnpm tauri dev`, el Firewall de Windows pregunta si Node.js puede aceptar conexiones de red. Lo provoca el servidor de desarrollo de Vite y la app no necesita red, así que puedes pulsar **Cancelar**.

## Cómo se trabaja

Cada funcionalidad es un **change de OpenSpec**: propuesta → specs → diseño → tareas → implementación → archivo. Los changes están ordenados en [docs/03-planificacion.md](03-planificacion.md) y cada uno deja la app funcionando y la documentación de `docs/` al día.

```bash
openspec list            # changes en curso
openspec view            # panel interactivo
```

## Comandos

Todos desde la raíz del repo:

```bash
pnpm install                         # dependencias (UI + CLI de Tauri)
pnpm --filter ui exec playwright install chromium   # una vez, para las pruebas e2e (sirve también para las de la web)

pnpm dev                             # UI en el navegador con backend simulado → http://localhost:5173
pnpm tauri dev                       # app de escritorio real
BARRENDERO_LANG=en pnpm tauri dev    # app real con el sistema en inglés (solo depuración; es|en; Ajustes manda sobre ella)
pnpm lint                            # formato y lint de Rust, de la UI, de la web y de scripts/
pnpm test                            # pruebas de Rust, de la UI y de la web (vitest) y de scripts/ (node --test)
pnpm test:e2e                        # pruebas e2e con Playwright: la UI contra el backend simulado y la web
pnpm site:dev                        # web pública en el navegador → http://localhost:5180 (pide las Releases a GitHub; SITE_RELEASES=<fichero> para una respuesta guardada)
pnpm site:build                      # web pública en site/build/ (BASE_PATH=/barrendero para probarla como en Pages)
pnpm site:shots                      # regenera las capturas de la web (site/static/shots/) desde la UI con el árbol demo (--skip-build, --only <nombre>)
pnpm bindings                        # regenera los tipos IPC (ui/src/lib/ipc/bindings.ts)
pnpm tokens                          # regenera tokens.css y tokens.ts desde ui/src/lib/design/tokens.json
pnpm release                         # instaladores de este SO en dist/release/<versión>/ (ver «Publicar una versión»)
pnpm notices                         # regenera THIRD-PARTY-NOTICES.md, los avisos de terceros que van en los instaladores (compila la UI; necesita cargo-about)
pnpm audit:deps                      # dependencias: avisos de seguridad (RustSec, npm), licencias compatibles con la GPL-3.0 y THIRD-PARTY-NOTICES.md al día (necesita red, cargo-deny y cargo-about)
cargo run -p barrendero-cli -- version   # CLI de depuración
cargo run -p barrendero-cli -- drives    # unidades con su espacio y la clave de su volumen para los análisis guardados (--raw: tabla de montaje completa)
cargo run --release -p barrendero-cli -- scan <ruta>   # analiza una carpeta (solo lectura): total, carpetas y ficheros más grandes con su tipo, sin permiso; Ctrl+C cancela
cargo run --release -p barrendero-cli -- protected <ruta>…  # ¿está protegida? y por qué regla, más la respuesta de la guarda de borrado (solo lectura)
cargo run --release -p barrendero-cli -- bench scan    # 1 M de ficheros en un directorio temporal (RNF-1)
cargo run --release -p barrendero-cli -- bench tree    # memoria del árbol con 5 M de nodos (RNF-3)
cargo run --release -p barrendero-cli -- bench view    # vistas y listas de hijos con 5 M de nodos y una carpeta de 1 M de hijos (RNF-2: < 16 ms; lista: < 100 ms) y borrar nodos del árbol (< 16 ms)
cargo run -p barrendero-cli -- delete-demo --mode trash|permanent  # borra con el mismo código que la app, solo dentro de una carpeta temporal propia (~/Library/Caches en macOS, %TEMP% en Windows); en la Papelera, lo movido empieza por «barrendero-demo»
cargo run -p barrendero-cli -- delete-demo --mode trash --undo     # además deshace, con un elemento cuyo sitio ocupa una carpeta nueva (ese se queda en la Papelera)
cargo run --release -p barrendero-cli -- delete-demo --mode permanent --files 100000  # además, una carpeta con 100.000 ficheros pequeños, y cuánto tardó el borrado
cargo run -p barrendero-cli -- trash <unidad>   # dónde está la Papelera de una unidad, si Barrendero se fía de ella y su tamaño (solo lectura: nunca la vacía)
cargo run -p barrendero-cli -- permissions      # ¿«Acceso total al disco» (macOS, con cada carpeta sondeada) o administrador (Windows)? Solo lectura; en una terminal, el permiso es el de la terminal
cargo run -p barrendero-cli -- saved            # análisis guardados de la app y a qué unidad montada corresponden (--dir <carpeta> para otra; solo lectura)
cargo run --release -p barrendero-cli -- bench cache   # guardar y abrir un análisis de 5 M de nodos en un directorio temporal (< 1 s codificar, < 3 s abrir)
cargo run --release -p barrendero-cli -- suggest <ruta>  # analiza y muestra las sugerencias de limpieza de rules/suggestions.toml (solo lectura; --home <carpeta> para las reglas con ~; cada línea dice lo que dejó fuera, «left out: 12 unreadable», y las reglas sin nada que borrar, «nothing to delete: …»)
cargo run -p barrendero-cli -- suggest --list-rules  # las reglas: id, sistema, grupo y seguridad
cargo run --release -p barrendero-cli -- bench suggest # las reglas sobre 5 M de nodos, sin mirar el disco (< 1 s)
cargo run --release -p barrendero-cli -- ai-digest <ruta>  # lo que «¿Qué es esto?» enviaría a Claude (solo lectura, sin red; --json para verlo entero)
cargo run -p barrendero-cli -- ai-status          # dónde está Claude Code y si tiene sesión, sin gastar uso
cargo run --release -p barrendero-cli -- ai-explain <ruta> --model haiku  # pregunta de verdad a tu Claude Code (gasta uso de la suscripción; --lang es|en)
cargo run --release -p barrendero-cli -- ai-digest <ruta> --drive  # lo que «Analizar la unidad con Claude» enviaría: la carpeta como raíz de la unidad, con las sugerencias de las reglas, el espacio libre y la Papelera (solo lectura, sin red)
cargo run --release -p barrendero-cli -- ai-explain <ruta> --drive --model haiku  # analiza de verdad la unidad con tu Claude Code, sin lo que ya sugieren las reglas (gasta uso; --save-output <fichero> guarda la salida tal cual, para los fixtures)
cargo run --release -p barrendero-cli -- bench ai-digest  # el resumen para Claude sobre 5 M de nodos y una carpeta de 1 M de hijos (< 50 ms)
cargo run --release -p barrendero-cli -- bench ai-digest --drive  # el resumen de toda la unidad, con las sugerencias de las reglas (< 100 ms)
BARRENDERO_EMPTY_TRASH_DRIVE=<unidad de prueba> cargo test -p barrendero-core --lib -- --ignored trash_of_the_test  # mide y vacía de verdad la Papelera de una imagen de disco o un VHD creados para la prueba (nunca la de arranque)
BARRENDERO_FAT_DIR=<carpeta en FAT32/exFAT> cargo test -p barrendero-core --lib -- --ignored permanent_deletion_on_fat  # Windows: borrado definitivo en una unidad FAT32 (p. ej. un VHD de prueba), dentro de una carpeta temporal creada allí
```

- Catálogo del sistema de diseño: con `pnpm dev`, en http://localhost:5173/catalog (no existe en la app compilada). Muestra los tokens y, en la sección «Componentes», los componentes base de `ui/src/lib/components/` con todas sus variantes. Un valor visual nuevo se añade a `tokens.json`, se regenera con `pnpm tokens` y aparece en el catálogo.
- Idioma: `?lang=es` o `?lang=en` en la URL del backend simulado (sin él, el idioma del navegador; inglés si no es ninguno de los dos). En la app de depuración, `BARRENDERO_LANG=en` (PowerShell: `$env:BARRENDERO_LANG="en"; pnpm tauri dev`). Los dos hacen de idioma del sistema: lo elegido en Ajustes (engranaje de la cabecera, o ⌘, en macOS) manda. En el mock la elección se recuerda en `localStorage` y `&settingsSaveFail` (o `&langSaveFail`) simula que no se puede guardar; en la app, en `settings.json` de la carpeta de configuración (borrarlo vuelve a «Igual que el sistema»).
- Tema claro u oscuro (3.6): sigue la apariencia del sistema; se fija en Ajustes › Apariencia. En el backend simulado, `?theme=light` o `?theme=dark` hace de apariencia del sistema (sin él, la del navegador), y en `/catalog` hay un selector «Oscuro / Claro».
- IA, «¿Qué es esto?» (4.4a): opcional y desactivada por defecto (Ajustes › Inteligencia Artificial). Usa **tu Claude Code** con tu suscripción de Claude, sin pedir ningún token: hace falta tenerlo instalado (`npm install -g @anthropic-ai/claude-code` o su instalador) y con la sesión iniciada (ejecuta `claude` y `/login`). Envía solo nombres y tamaños de la carpeta, nunca el contenido de los ficheros. Una recomendación solo sale como «Seguro» si es una caché o una sugerencia segura de las reglas (3.9): si no, «Revisar». En el backend simulado, `?ai=`, `&aiOn`, `&aiDelay=`, `&aiFail=` y `&aiReports` (ver `AGENTS.md`).
- IA, análisis de la unidad (4.4b): en Sugerencias, «Analizar la unidad con Claude» busca lo que las reglas no cubren, con tu Claude Code. Las sugerencias de Claude se seleccionan a mano (nunca con «Solo las seguras») y se borran con la confirmación de siempre; el último análisis de cada unidad se guarda. En el mock, `&aiOn&aiDrive=saved|stale`.
- Escenarios del backend simulado en `pnpm dev`: `?drives=` para las unidades y, en la pantalla Analizando, `?scan=` (`normal`, `warnings`, `windows`, `unmounted`, `error`, `running`, `instant`), `&at=<porcentaje>` para congelarlo y `&stop=<ms>` para el tiempo que tarda «Cancelar», `?tree=` (`macos`, `windows`, `edge-cases`, `huge` con 2 M de carpetas, `demo` con datos inventados para capturas públicas) para el árbol del análisis terminado, `&load=<ms>` para ver el Explorador cargando y `&gone=<nombre>` para que «Mostrar en Finder» y «Copiar ruta» digan que ese elemento ya no está en el disco; `&trashBefore` para que la Papelera ya tenga algo y `&trash=noAccess|noTrash|fail|partial` para sus estados; `?saved=some|damaged|slow` para los análisis guardados de Unidades (como las mesas 1.6–1.9); `?suggest=none`, `?suggest=excluded` (lo que las reglas dejaron fuera, como las mesas 04.7 y 04.8; p. ej. `/scan/%2F?scan=no-access&instant&perm=missing&trash=noAccess&suggest=excluded`), `&suggestFail` (o `=once`) y `&suggestDelay=<ms>` para la pantalla Sugerencias (se abre con «Sugerencias» en la cabecera del Explorador, o `?view=suggestions` en la ruta del Explorador); `?perm=granted|missing|unknown` para los permisos (banner de Unidades, avisos de Analizando) y `&permFail=settings|cancelled|failed` para que fallen sus acciones; `?scan=no-access` para un análisis de macOS sin «Acceso total al disco»; `&viz=treemap|icicle` para abrir el Explorador en esa vista sin tocar la que se recuerda (p. ej. `/scan/%2F?scan=instant&viz=treemap`); `&tips=off|on` para abrir el Explorador con el tooltip de los bloques apagado o encendido, sin tocar lo que se recuerda (4.2i). Por ejemplo, http://localhost:5173/scan/%2F?scan=warnings&at=62, o el Explorador al momento con http://localhost:5173/scan/%2F?scan=instant. Detalle en `ui/fixtures/README.md`.
- Rutas protegidas en desarrollo: la carpeta desde la que se ejecuta la app está protegida con todo su contenido, y también las carpetas que la contienen. Con `pnpm tauri dev` es `target/debug`, así que el repo y sus carpetas superiores (`~/Development`…) salen con candado. En la app instalada es el `.app` o la carpeta de instalación.
- Para usar el backend simulado dentro de la app: `VITE_BACKEND=mock pnpm tauri dev` (PowerShell: `$env:VITE_BACKEND="mock"; pnpm tauri dev`).
- Web pública (3.13): `site/`, publicada en https://jmlopezdona.github.io/barrendero/ por `.github/workflows/site.yml`, el **único workflow activo**: se lanza al hacer push a `main` de lo que afecta a la web, al publicar, cambiar o borrar una Release, y a mano; solo prueba y compila la web. Los botones de descarga se deciden al compilar, con la API de Releases de GitHub: en local, sin red o con el repo privado, salen desactivados («Próximamente»), y `SITE_RELEASES=fixtures/releases/beta.json pnpm site:build` (ruta relativa a `site/`) usa una respuesta guardada. Las capturas (`pnpm site:shots`) se revisan a ojo antes de confirmarlas; las pruebas e2e de la web compilan dos veces (sin Releases y con la beta) y las sirven bajo `/barrendero` en los puertos 4281 y 4282.
- Cada change ejecuta en local `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y Windows. `pnpm test:e2e` levanta su propio `vite preview` (4173) y `vite dev` (5174, con `--bypass-lock`, porque Vite 8 no deja dos servidores de desarrollo del mismo proyecto), así que funciona aunque esté abierto `pnpm dev` o `pnpm tauri dev`. La CI de GitHub Actions (`.github/workflows/ci.yml`) está definida pero **desactivada**: solo se lanza a mano, y no construye instaladores.

## Publicar una versión

Los instaladores se construyen en local, cada SO en su máquina, con `pnpm release` (detalle en [docs/02-arquitectura.md §8](02-arquitectura.md)):

```bash
pnpm release                                   # instaladores de este SO para la versión actual → dist/release/<versión>/
pnpm release --allow-dirty                     # con cambios sin confirmar, para probar el script
```

| SO | Qué deja en `dist/release/<versión>/` | Requisitos además de los de desarrollo |
|---|---|---|
| macOS | `Barrendero_<versión>_macos_universal.dmg` (Apple Silicon + Intel, firma *ad hoc*), `THIRD-PARTY-NOTICES.md` y `SHA256SUMS-macos.txt` | `rustup target add aarch64-apple-darwin x86_64-apple-darwin` |
| Windows | `Barrendero_<versión>_windows_x64-setup.exe`, `THIRD-PARTY-NOTICES.md` y `SHA256SUMS-windows.txt` | Ninguno (el target `x86_64-pc-windows-msvc` ya viene con Rust en Windows x64) |

El script se niega a construir con cambios sin confirmar, si la versión de `Cargo.toml` y `ui/package.json` no coincide, si falta `THIRD-PARTY-NOTICES.md`, si falta un target de Rust (dice cómo instalarlo) o si `VITE_BACKEND` está definida (la app instalada usaría el backend simulado). `THIRD-PARTY-NOTICES.md` (los avisos de copyright y las licencias de las dependencias, que exigen distribuirse con el binario) va dentro de la app, en `Barrendero.app/Contents/Resources/` en macOS y en la carpeta de instalación en Windows, y también junto a los instaladores para adjuntarlo a la Release. La primera vez, la CLI de Tauri descarga NSIS en Windows. Una compilación universal en `--release` ocupa varios GB más en `target/` (`cargo clean` si crece demasiado).

Pasos para una versión:

1. Sube la versión en `[workspace.package]` de `Cargo.toml` y en `ui/package.json` (las dos iguales, `MAJOR.MINOR.PATCH` sin sufijos).
2. Si cambiaron dependencias, `pnpm notices` y confirma el `THIRD-PARTY-NOTICES.md` resultante.
3. `pnpm lint`, `pnpm test` y `pnpm test:e2e` en las dos máquinas, y `pnpm audit:deps` en una (falla si los avisos no están al día); confirma y etiqueta: `git tag v<versión>`, `git push --tags`.
4. `pnpm release` en el Mac y en el PC con Windows sobre ese commit.
5. Reúne las dos carpetas `dist/release/<versión>/` en una (los dos `THIRD-PARTY-NOTICES.md` son iguales) y, si quieres publicarla: `gh release create v<versión> --draft --title "Barrendero <versión>" dist/release/<versión>/*`, con `--prerelease` mientras la versión sea 0.x (la 0.9.x es una beta hasta la 1.0). Revisa el borrador en GitHub antes de publicarlo.
6. Al publicar el borrador, `site.yml` relanza el despliegue sobre `main` y vuelve a publicar la web sola y sus botones de descarga pasan a la versión nueva (los instaladores deben conservar los nombres de `pnpm release`). Comprueba la web cuando termine el workflow.
