# Barrendero 🧹

App de escritorio para **macOS** y **Windows 11** que muestra, de arriba abajo, **qué carpetas ocupan el espacio de cada unidad** y permite borrarlas desde la propia vista. Al borrar, los tamaños del resto de carpetas y el espacio libre se recalculan al instante, sin volver a analizar el disco.

![Explorador de Barrendero](docs/design-hifi/03-explorador.png)

## Qué hace

- **Unidades**: espacio usado y libre de cada disco al momento, con aviso cuando queda poco.
- **Análisis rápido**: recorre la unidad en paralelo con progreso real, cuenta el tamaño en disco y no duplica hardlinks ni volúmenes.
- **Explorador en icicle**: cada fila es un nivel de carpetas y el ancho de cada bloque es su tamaño. Clic para entrar, clic arriba para subir. Los ficheros de 1 GB o más tienen bloque propio.
- **Borrado seguro**: marcas lo que quieres borrar (lista, clic derecho o Espacio), ves cuánto liberarías y confirmas. Por defecto va a la Papelera, con *Deshacer* y *Vaciar Papelera…*. Las carpetas del sistema están protegidas.
- **Sugerencias de limpieza**: detecta con reglas fijas los sitios que suelen acumular basura (`DerivedData`, `node_modules`, Docker, cachés, instaladores…).
- **Sin telemetría.** Nada sale del equipo. La explicación de carpetas con IA será opcional y estará desactivada por defecto.

## Estado

✅ **MVP de solo lectura completo** (hito 1) y **borrado seguro completo** (hito 2, versión 0.1). La app abre en la pantalla **Unidades**, con el espacio de cada disco tal como lo informa el sistema. «Analizar» abre la pantalla **Analizando**: progreso sobre el usado, cifras, las carpetas más grandes en vivo (con el color de su tipo: Sistema, Documentos, Cachés, Desarrollo, Multimedia, Aplicaciones), avisos de carpetas sin permiso, «Cancelar» y «Explorar resultados parciales». Al terminar (o al parar con «Explorar resultados parciales») se abre el **Explorador**: el disco como un icicle de 4 niveles coloreado por tipo, con leyenda, migas, tooltip, tarjeta de la selección y la barra de espacio de la unidad; clic para entrar, clic en la fila de arriba o en las migas para subir, y teclado (flechas, Intro, Retroceso). A la derecha, bajo la tarjeta, el panel «Dentro de …» con los hijos de la carpeta ordenados por tamaño (comparte la selección con el icicle y se recorre con el teclado), y un menú contextual (clic derecho, Mayús+F10 o la tecla de menú) con «Mostrar en Finder / el Explorador» y «Copiar ruta». Las carpetas que Barrendero nunca borrará (las del sistema, la raíz de la unidad, la carpeta personal y sus carpetas estándar…) llevan un candado en la lista y lo dicen en la tarjeta. Las demás se pueden **marcar para borrar** con la casilla de su fila, con «Marcar para borrar» del menú o con Espacio: lo marcado se ve rayado en el icicle, la barra de la unidad dice cuánto quedaría libre y la barra «Para borrar», siempre al pie, lo reúne. «Revisar y borrar…» (o ⌘⌫ en macOS, Supr en Windows) abre la confirmación con las rutas y la elección entre **mover a la Papelera** (por defecto) o **eliminar definitivamente**; el mismo diálogo muestra el avance y, si algo falla, qué se borró y qué no (con «Eliminar definitivamente…» para lo que no cabe en la Papelera). Tras borrar, el icicle y las barras se recalculan sin volver a analizar el disco, y la barra de la unidad muestra lo que hay en la Papelera. El aviso tras mover a la Papelera ofrece **Deshacer** (sin sobrescribir nunca lo que haya ocupado su sitio) y **Vaciar Papelera…**, que también está en la barra de la unidad: pide confirmación con lo movido, lo que ya estaba y lo que se liberará, y vacía solo la Papelera de esa unidad (en macOS sin «Acceso total al disco», ofrece abrirla en Finder). En macOS, sin «Acceso total al disco», Unidades muestra un banner para concederlo (con «Ahora no», que se recuerda) y Analizando separa las carpetas que protege macOS de las demás; en Windows, sin elevar, el aviso de carpetas sin permiso ofrece «Ejecutar como administrador». La interfaz está en español y en inglés, según el idioma del sistema (en inglés si no es ninguno de los dos).

| Fase | Estado |
|---|---|
| Requisitos, arquitectura y planificación | ✅ [docs/](docs/README.md) |
| Diseño de alta fidelidad del flujo principal y sistema de diseño | ✅ [docs/design-hifi/](docs/design-hifi/README.md) |
| OpenSpec configurado | ✅ [openspec/](openspec/config.yaml) |
| Hito 0 · Esqueleto del proyecto | ✅ Hecho (0.1 `setup-project-skeleton` · 0.2 `add-design-tokens` · 0.3 `add-base-components`: componentes base en `/catalog`) |
| Hito 1 · MVP de solo lectura | ✅ 1.1 ✅ `add-drive-listing` (pantalla Unidades; pendiente probar con USB y unidades de red reales) · 1.2 ✅ `add-scan-engine` (motor de análisis en el núcleo y la CLI) · 1.3 ✅ `add-scan-progress` (pantalla Analizando) · 1.3b ✅ `add-i18n-foundation` (español e inglés) · 1.4a ✅ `add-folder-views` (tipos de carpeta, vistas del árbol y colores por tipo en Analizando) · 1.4b ✅ `add-icicle-explorer` (Explorador con el icicle) · 1.5 ✅ `add-folder-panel` (panel con la lista de hijos y menú contextual) |
| Hito 2 · Borrado seguro (v0.1) | ✅ 2.1 ✅ `add-protected-paths` (rutas protegidas: candado en la UI y guarda en el núcleo) · 2.1b ✅ `update-panel-navigation` (clic en la fila para entrar, icono de carpeta y botón «↑ …» en el panel) · 2.2 ✅ `add-deletion-cart` (marcar para borrar con la casilla, el menú y Espacio; barra «Para borrar» al pie) · 2.3a ✅ `add-folder-deletion` (borrado en el backend: Papelera que nunca borra definitivamente, definitivo, fallos parciales, árbol actualizado sin reanalizar, `delete_nodes` y `delete-demo`; sin cambios visibles) · 2.3b ✅ `add-deletion-dialog` (diálogo de confirmación con ⌘⌫ / Supr, avance, resultado con fallos y oferta de eliminar definitivamente lo que no cabe en la Papelera, recálculo sin reanalizar y segmento «En Papelera») · 2.4 ✅ `add-undo-delete` («Deshacer» en el aviso tras la Papelera, sin sobrescribir nunca; `undo_delete` y `delete-demo --undo`) · 2.5 ✅ `add-empty-trash` (tamaño de la Papelera de cada unidad y «Vaciar Papelera…» con confirmación; `get_trash_info`, `empty_trash`, `open_trash` y `barrendero-cli trash`) |
| Hito 3 · Robustez y distribución | 🚧 3.1 ✅ `add-release-pipeline` (instaladores con `pnpm release`: `.dmg` universal y `.exe` x64, sin firmar) · 3.3 ✅ `add-scan-cache` (análisis guardados: «Ver último análisis» en Unidades, sin reanalizar; `list_saved_scans`, `open_saved_scan`, `barrendero-cli saved` y `bench cache`) · 3.2 ✅ `add-permissions-onboarding` (permisos: banner de «Acceso total al disco» en macOS, «Ejecutar como administrador» en Windows, carpetas sin permiso por motivo; `barrendero-cli permissions`) · 3.5 ✅ `add-language-setting` (Ajustes con el idioma: «Igual que el sistema», «Español» o «English», en caliente y recordado; menú de macOS traducido) · 3.6 ✅ `add-light-theme` (tema claro: sigue la apariencia del sistema o se fija en Ajustes › Apariencia) · 3.8 ✅ `harden-permanent-delete` (el borrado definitivo no sigue los enlaces que aparecen mientras borra y comprueba la ubicación real de cada elemento) · 3.9 ✅ `harden-ai-explain` (IA: «Seguro» solo con el aval del núcleo, Claude Code buscado solo en rutas absolutas, topes a su respuesta; análisis guardados con tope de tamaño) |
| Hito 4 · Valor añadido | 🚧 4.1a ✅ `add-suggestion-rules` (sugerencias de limpieza con reglas en `rules/suggestions.toml`: `get_suggestions` y `barrendero-cli suggest`) · 4.1b ✅ `add-suggestions-screen` (pantalla Sugerencias desde la cabecera del Explorador: grupos, selección, resumen, Papelera y borrado con la misma confirmación) · 4.1c ✅ `add-suggestion-exclusions` (cada sugerencia dice lo que dejó fuera por estar protegido o sin permiso, tarjetas sin casilla, enlace a los avisos del análisis y la caché de Windows Update como regla informativa) · 4.2 ✅ `add-treemap-view` (treemap anidado con cabeceras y selector en el Explorador, con la vista recordada) · 4.2b ✅ `make-treemap-default-view` (el treemap como vista por defecto y primero en el selector «Treemap / Icicle») · 4.4a ✅ `add-ai-folder-explain` («¿Qué es esto?» con tu Claude Code: Ajustes › Inteligencia Artificial, informe de una carpeta e informes guardados) · 4.4b ✅ `add-ai-drive-analysis` («Analizar la unidad con Claude» en Sugerencias, sin repetir las reglas y nunca seleccionado por la app; quedan comprobaciones a mano en macOS y Windows, ver 03-planificacion) |

Plan completo en [docs/03-planificacion.md](docs/03-planificacion.md).

## Stack

- [Tauri 2](https://tauri.app): un solo código para macOS y Windows, binario de ~10 MB.
- **Rust** para el núcleo (análisis del disco, árbol en memoria, borrado, reglas).
- **Svelte 5 + TypeScript + Vite** para la interfaz. El icicle se dibuja en Canvas 2D.

Detalles en [docs/02-arquitectura.md](docs/02-arquitectura.md).

## Estructura del repositorio

```
barrendero/
├── crates/
│   ├── barrendero-core/   # lógica en Rust puro (sin Tauri)
│   └── barrendero-cli/    # CLI de depuración y benchmarks
├── src-tauri/             # app Tauri: comandos, permisos, empaquetado
├── ui/                    # interfaz Svelte
├── scripts/release/       # `pnpm release`: instaladores de la versión actual
├── rules/                 # reglas de sugerencias (TOML)
├── docs/                  # requisitos, arquitectura, planificación, diseño
└── openspec/              # specs y changes (desarrollo guiado por specs)
```

> `rules/` llega con las sugerencias de limpieza (hito 2).

## Instalar

Los instaladores de cada versión (`Barrendero_<versión>_macos_universal.dmg` y `Barrendero_<versión>_windows_x64-setup.exe`) se publican a mano en las Releases de GitHub, con sus sumas en `SHA256SUMS-macos.txt` y `SHA256SUMS-windows.txt`. **Todavía no están firmados** (no hay cuenta de Apple Developer ni certificado de Windows), así que el sistema avisa la primera vez:

- **macOS 13 o posterior** (Apple Silicon o Intel): abre el `.dmg` y arrastra Barrendero a Aplicaciones. Al abrirlo, macOS dice que no puede comprobar si tiene software malicioso: pulsa *Aceptar*, ve a *Ajustes del Sistema → Privacidad y seguridad* y, abajo, pulsa *Abrir igualmente* junto a «Se ha bloqueado Barrendero». Solo hace falta la primera vez.
- **Windows 11** (x64): el `.exe` instala solo para tu usuario, sin pedir administrador, en el idioma del sistema. Si SmartScreen dice «Windows protegió su PC», pulsa *Más información → Ejecutar de todas formas*.

Para comprobar una descarga: `shasum -a 256 -c SHA256SUMS-macos.txt` en macOS o `Get-FileHash <fichero>` en PowerShell y compararlo con la línea de `SHA256SUMS-windows.txt`.

La app no se actualiza sola: para una versión nueva, descarga e instala el nuevo instalador encima.

## Desarrollo

### Requisitos previos

- [Rust](https://rustup.rs) con `rustup`. La versión exacta (1.100) la fija `rust-toolchain.toml`; instálala con `rustup toolchain install` desde la raíz del repo.
- [Node.js](https://nodejs.org) 22+ y [pnpm](https://pnpm.io) 12 (`corepack enable` o `npm i -g pnpm`). pnpm cambia solo a la versión de `packageManager`.
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) (`openspec` CLI)
- macOS: Xcode Command Line Tools · Windows: [requisitos de Tauri](https://tauri.app/start/prerequisites/) (WebView2, Build Tools de Visual Studio con «Desarrollo para el escritorio con C++»)

#### Windows 11 desde cero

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

### Cómo se trabaja

Cada funcionalidad es un **change de OpenSpec**: propuesta → specs → diseño → tareas → implementación → archivo. Los changes están ordenados en [docs/03-planificacion.md](docs/03-planificacion.md) y cada uno deja la app funcionando y la documentación de `docs/` al día.

```bash
openspec list            # changes en curso
openspec view            # panel interactivo
```

### Comandos

Todos desde la raíz del repo:

```bash
pnpm install                         # dependencias (UI + CLI de Tauri)
pnpm --filter ui exec playwright install chromium   # una vez, para las pruebas e2e

pnpm dev                             # UI en el navegador con backend simulado → http://localhost:5173
pnpm tauri dev                       # app de escritorio real
BARRENDERO_LANG=en pnpm tauri dev    # app real con el sistema en inglés (solo depuración; es|en; Ajustes manda sobre ella)
pnpm lint                            # formato y lint de Rust, de la UI y de scripts/
pnpm test                            # pruebas de Rust, de la UI (vitest) y de scripts/ (node --test)
pnpm test:e2e                        # pruebas e2e con Playwright contra el backend simulado
pnpm bindings                        # regenera los tipos IPC (ui/src/lib/ipc/bindings.ts)
pnpm tokens                          # regenera tokens.css y tokens.ts desde ui/src/lib/design/tokens.json
pnpm release                         # instaladores de este SO en dist/release/<versión>/ (ver «Publicar una versión»)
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
- Escenarios del backend simulado en `pnpm dev`: `?drives=` para las unidades y, en la pantalla Analizando, `?scan=` (`normal`, `warnings`, `windows`, `unmounted`, `error`, `running`, `instant`), `&at=<porcentaje>` para congelarlo y `&stop=<ms>` para el tiempo que tarda «Cancelar», `?tree=` (`macos`, `windows`, `edge-cases`, `huge` con 2 M de carpetas) para el árbol del análisis terminado, `&load=<ms>` para ver el Explorador cargando y `&gone=<nombre>` para que «Mostrar en Finder» y «Copiar ruta» digan que ese elemento ya no está en el disco; `&trashBefore` para que la Papelera ya tenga algo y `&trash=noAccess|noTrash|fail|partial` para sus estados; `?saved=some|damaged|slow` para los análisis guardados de Unidades (como las mesas 1.6–1.9); `?suggest=none`, `?suggest=excluded` (lo que las reglas dejaron fuera, como las mesas 04.7 y 04.8; p. ej. `/scan/%2F?scan=no-access&instant&perm=missing&trash=noAccess&suggest=excluded`), `&suggestFail` (o `=once`) y `&suggestDelay=<ms>` para la pantalla Sugerencias (se abre con «Sugerencias» en la cabecera del Explorador, o `?view=suggestions` en la ruta del Explorador); `?perm=granted|missing|unknown` para los permisos (banner de Unidades, avisos de Analizando) y `&permFail=settings|cancelled|failed` para que fallen sus acciones; `?scan=no-access` para un análisis de macOS sin «Acceso total al disco»; `&viz=treemap|icicle` para abrir el Explorador en esa vista sin tocar la que se recuerda (p. ej. `/scan/%2F?scan=instant&viz=treemap`). Por ejemplo, http://localhost:5173/scan/%2F?scan=warnings&at=62, o el Explorador al momento con http://localhost:5173/scan/%2F?scan=instant. Detalle en `ui/fixtures/README.md`.
- Rutas protegidas en desarrollo: la carpeta desde la que se ejecuta la app está protegida con todo su contenido, y también las carpetas que la contienen. Con `pnpm tauri dev` es `target/debug`, así que el repo y sus carpetas superiores (`~/Development`…) salen con candado. En la app instalada es el `.app` o la carpeta de instalación.
- Para usar el backend simulado dentro de la app: `VITE_BACKEND=mock pnpm tauri dev` (PowerShell: `$env:VITE_BACKEND="mock"; pnpm tauri dev`).
- Cada change ejecuta en local `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y Windows. La CI de GitHub Actions (`.github/workflows/ci.yml`) está definida pero **desactivada**: solo se lanza a mano, y no construye instaladores.

### Publicar una versión

Los instaladores se construyen en local, cada SO en su máquina, con `pnpm release` (detalle en [docs/02-arquitectura.md §8](docs/02-arquitectura.md)):

```bash
pnpm release                                   # instaladores de este SO para la versión actual → dist/release/<versión>/
pnpm release --allow-dirty                     # con cambios sin confirmar, para probar el script
```

| SO | Qué deja en `dist/release/<versión>/` | Requisitos además de los de desarrollo |
|---|---|---|
| macOS | `Barrendero_<versión>_macos_universal.dmg` (Apple Silicon + Intel, firma *ad hoc*) y `SHA256SUMS-macos.txt` | `rustup target add aarch64-apple-darwin x86_64-apple-darwin` |
| Windows | `Barrendero_<versión>_windows_x64-setup.exe` y `SHA256SUMS-windows.txt` | Ninguno (el target `x86_64-pc-windows-msvc` ya viene con Rust en Windows x64) |

El script se niega a construir con cambios sin confirmar, si la versión de `Cargo.toml` y `ui/package.json` no coincide, si falta un target de Rust (dice cómo instalarlo) o si `VITE_BACKEND` está definida (la app instalada usaría el backend simulado). La primera vez, la CLI de Tauri descarga NSIS en Windows. Una compilación universal en `--release` ocupa varios GB más en `target/` (`cargo clean` si crece demasiado).

Pasos para una versión:

1. Sube la versión en `[workspace.package]` de `Cargo.toml` y en `ui/package.json` (las dos iguales, `MAJOR.MINOR.PATCH` sin sufijos).
2. `pnpm lint`, `pnpm test` y `pnpm test:e2e` en las dos máquinas; confirma y etiqueta: `git tag v<versión>`, `git push --tags`.
3. `pnpm release` en el Mac y en el PC con Windows sobre ese commit.
4. Reúne las dos carpetas `dist/release/<versión>/` en una y, si quieres publicarla: `gh release create v<versión> --draft --title "Barrendero <versión>" dist/release/<versión>/*`. Revisa el borrador en GitHub antes de publicarlo.

### Para agentes de IA

Las instrucciones para agentes que desarrollan el proyecto están en [AGENTS.md](AGENTS.md).

## Documentación

| Documento | Contenido |
|---|---|
| [01-funcional.md](docs/01-funcional.md) | Qué hace la app: requisitos y decisiones de producto |
| [02-arquitectura.md](docs/02-arquitectura.md) | Cómo está construida |
| [03-planificacion.md](docs/03-planificacion.md) | En qué orden se construye |
| [04-diseno-ui.md](docs/04-diseno-ui.md) | Sistema de diseño y estrategia de maquetación |
| [design-hifi/](docs/design-hifi/README.md) | Diseño validado, pantalla a pantalla |
