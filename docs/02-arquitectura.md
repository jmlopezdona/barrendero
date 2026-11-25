# Barrendero — Documento de arquitectura

> Estado: borrador v0.1 · 2026-11-24 · Requisitos en [01-funcional.md](01-funcional.md)

## 1. Decisiones principales

| # | Decisión | Alternativas descartadas | Motivo |
|---|---|---|---|
| ADR-1 | **Tauri 2** (Rust + webview del sistema) | Electron, Flutter, apps nativas separadas | Un solo código para Mac y Windows, binario ~10 MB, Rust para el recorrido masivo del disco |
| ADR-2 | **Svelte 5 + TypeScript + Vite** para la UI, con **SvelteKit (adapter-static, SPA)** | React; Vite + Svelte sin Kit con un router de terceros | Menos código repetitivo y reactividad fina para animar miles de bloques. SvelteKit en modo SPA (`ssr = false`, `fallback: 'index.html'`) da enrutado por ficheros sin otra dependencia; Tauri sirve `ui/build/` |
| ADR-3 | Icicle dibujado en **Canvas 2D** con capa de accesibilidad en DOM | SVG, WebGL | SVG no aguanta decenas de miles de rectángulos; WebGL es excesivo |
| ADR-4 | El **árbol vive en Rust** y la UI pide vistas recortadas | Mandar el árbol entero a la UI | 5 M de nodos no caben cómodos en el webview; el recálculo es O(profundidad) en Rust |
| ADR-5 | Sugerencias con **reglas fijas en TOML** | LLM / agente | Deterministas, sin conexión, privadas y fiables para la etiqueta «Seguro» |
| ADR-6 | IA solo como explicación opcional y bajo demanda | Agente autónomo | Ver [01-funcional.md §4.9](01-funcional.md) |

## 2. Vista general

```mermaid
flowchart LR
  subgraph UI["Webview · Svelte"]
    Screens["Pantallas<br/>Unidades · Análisis · Explorador · Sugerencias"]
    DS["Sistema de diseño<br/>tokens + componentes"]
    Icicle["Icicle (Canvas)"]
    Store["Stores<br/>foco · selección · marcadas"]
  end

  subgraph App["src-tauri · capa de app"]
    Cmd["Comandos IPC"]
    Ev["Eventos / Channels"]
    Perm["Permisos y elevación"]
  end

  subgraph Core["barrendero-core · Rust puro"]
    Drives["drives"]
    Scanner["scanner<br/>jwalk / MFT"]
    Tree["tree (arena)"]
    Del["delete<br/>papelera / definitivo"]
    Prot["protected"]
    Watch["watch (notify)"]
    Rules["suggest (reglas)"]
    Cache["cache"]
    AI["ai (opcional)"]
  end

  Screens --> Store --> Cmd
  Cmd --> Drives & Scanner & Del & Rules & AI & Cache
  Scanner --> Tree
  Del --> Prot
  Del --> Tree
  Watch --> Tree
  Tree --> Ev --> Store
  Icicle --> Store
```

**Regla de dependencias**: `barrendero-core` no conoce Tauri ni la UI. Se puede probar con `cargo test` y reutilizar desde una CLI de depuración.

**`unsafe`**: el workspace lo niega (`unsafe_code = "deny"`). Solo los enlaces con el SO de `crates/barrendero-core/src/drives/sys/` lo permiten (`#![allow(unsafe_code)]`), y cada bloque explica por qué es correcto con un comentario `// SAFETY:` (lo exige `clippy::undocumented_unsafe_blocks` con `-D warnings`).

## 3. Estructura del repositorio

```
barrendero/
├── Cargo.toml                 # workspace (edición 2024, lints comunes)
├── rust-toolchain.toml        # versión de Rust fijada (1.100, rustfmt, clippy)
├── rustfmt.toml
├── package.json               # pnpm: scripts de desarrollo y @tauri-apps/cli
├── pnpm-workspace.yaml        # paquete ui
├── .github/workflows/ci.yml   # CI macos-14 + windows-latest (desactivada: solo manual)
├── crates/
│   ├── barrendero-core/       # lógica: drives (drives/sys/ = único código unsafe), scanner, tree, delete, rules…
│   └── barrendero-cli/        # CLI de depuración y benchmarks (drives; más adelante scan, dump, bench)
├── src-tauri/                 # app Tauri: comandos, eventos, permisos, empaquetado
│   ├── tauri.conf.json        # ventana, CSP, comandos de build
│   └── capabilities/          # permisos de Tauri (solo core:default)
├── ui/                        # SvelteKit (SPA) + Vite; configuración de Kit en vite.config.ts
│   ├── scripts/
│   │   └── build-tokens.js    # generador de tokens (`pnpm tokens`)
│   ├── src/lib/design/        # sistema de diseño (ver 04-diseno-ui §2.1)
│   │   ├── tokens.json        # fuente única de tokens (W3C Design Tokens)
│   │   ├── tokens.css         # GENERADO: variables --bz-* y clases .bz-type-*
│   │   ├── tokens.ts          # GENERADO: constantes para el Canvas y resizeDuration()
│   │   └── global.css         # estilos globales (tema oscuro, foco, .bz-mono)
│   ├── src/lib/components/    # componentes base (Button, Dialog, UsageBar…; ver 04-diseno-ui §2.6)
│   │   ├── index.ts           # punto de entrada: #lib/components/index.ts
│   │   └── usage.ts           # lógica pura de la barra de uso (con usage.test.ts)
│   ├── src/lib/viz/           # icicle (y treemap)
│   ├── src/lib/format/        # tamaños y porcentajes («41,2 GB», «79 %») con size.test.ts
│   ├── src/lib/drives/        # textos y modelo de la tarjeta de unidad, avisos de conexión (puros)
│   ├── src/lib/ipc/           # interfaz Backend, tauri.ts, mock.ts
│   │   └── bindings.ts        # GENERADO por tauri-specta (se versiona; no editar a mano)
│   ├── src/routes/            # pantallas (/ = Unidades, scan/[id] provisional); catalog/ = catálogo (solo dev)
│   ├── e2e/                   # pruebas de Playwright (contra el mock; *.dev.test.ts contra vite dev)
│   └── fixtures/              # datos de ejemplo del mock (drives/: unidades por escenario, ?drives=)
├── rules/                     # reglas de sugerencias (*.toml)
├── docs/
└── openspec/                  # specs y changes
```

## 4. Núcleo (`barrendero-core`)

### 4.1 `drives`

Lista las unidades con el espacio que informa el SO, sin analizar nada (`list_drives()`). Tres capas:

- **`drives/sys/`**: la única parte que habla con el SO y el único código `unsafe` del núcleo. Traduce la tabla de montaje y las propiedades de cada volumen a `MountEntry` / `VolumeDetails` sin decidir nada.
  - **macOS**:
    - Tabla de montaje con `getfsstat(MNT_NOWAIT)`, que no toca los volúmenes y da el tipo, `MNT_LOCAL` (red), `MNT_ROOTFS` (arranque) y `MNT_DONTBROWSE`. `MNT_DONTBROWSE` oculta los volúmenes de sistema de APFS (`Data`, `VM`, `Preboot`, `Update`…); `volumeIsBrowsable` no sirve porque considera navegable `Data`. `devfs` y `autofs` se descartan por tipo.
    - Detalles con `NSURL.resourceValuesForKeys` (`objc2-foundation`): nombre, extraíble, interno, total y libre «para uso importante». Este libre es el que muestra Finder: incluye el espacio purgable, así que es mayor que el de `df`.
    - SSD / disco duro con `sysinfo` (`IOKit`), en segundo plano y con caché de 60 s, porque `sysinfo` consulta todos los volúmenes, también los de red.
  - **Windows**: letras y tipo con `GetLogicalDriveStringsW` + `GetDriveTypeW`; etiqueta y sistema de ficheros con `GetVolumeInformationW` (si falla, una unidad local no tiene medio y se oculta); total y libre para el usuario con `GetDiskFreeSpaceExW`; bus (USB, `FireWire`, SD → externa) y penalización de búsqueda (→ disco duro) con `IOCTL_STORAGE_QUERY_PROPERTY`, cuyos campos se leen por desplazamiento. `SetErrorMode(SEM_FAILCRITICALERRORS)` evita el diálogo «No hay ningún disco».
- **`drives/probe.rs`**: consulta cada volumen en su propio hilo con un límite de **2 s** en total. Si una unidad no responde, se lista con `space: None` («No responde»). Su hilo no se mata, pero no se lanza otro para esa unidad hasta que termine: las llamadas que coinciden (el comando de la UI y el hilo de sondeo) esperan el resultado del mismo sondeo.
- **`drives/model.rs`** (puro, probado con volúmenes sintéticos de ambos SO): filtrado, clasificación (red → extraíble → bus externo → interna), nombre del sistema de ficheros (`apfs` → `APFS`, `smbfs` → `SMB`…), `used = total − available` y orden (arranque, internas, externas, extraíbles, red; luego por nombre).
- El nombre que se muestra en Windows («Windows (C:)», «Disco local (D:)») lo compone la UI con `label` y la letra, porque depende del idioma.
- Cambios de montaje: `src-tauri` sondea cada 5 s y emite `drives://changed` (§5.1). La suscripción nativa (`DiskArbitration`, `WM_DEVICECHANGE`) queda para más adelante.

### 4.2 `tree` — modelo de datos

Árbol **en arena** (vectores planos, índices `u32`) para reducir memoria y evitar punteros:

```rust
pub struct NodeId(u32);

pub struct Node {
    parent: Option<NodeId>,
    first_child: Option<NodeId>,
    next_sibling: Option<NodeId>,
    name: NameRef,          // offset + longitud en un buffer de nombres compartido
    own_bytes: u64,         // ficheros sueltos de esta carpeta ("Otros ficheros")
    total_bytes: u64,       // agregado (own + hijos)
    files: u32,
    dirs: u32,
    kind: Kind,             // Sistema, Documentos, Cachés, Desarrollo, Multimedia, Apps
    flags: Flags,           // FILE, PROTECTED, UNREADABLE, DELETED, TRASHED, SYMLINK…
}

pub struct Tree {
    nodes: Vec<Node>,
    names: String,
    root: NodeId,
    generation: u64,        // sube con cada cambio, la UI lo usa para invalidar
}
```

- ~48 bytes por carpeta + nombre ⇒ ~350 MB para 5 M de carpetas (RNF-3). Hay nodos para **carpetas** y para **ficheros grandes** (≥ umbral, 1 GB por defecto; flag `FILE`, sin hijos). El resto de ficheros se suma en `own_bytes` («Otros ficheros»). Incluso un disco lleno de ficheros grandes añade solo unos miles de nodos.
- **Restar tras borrar** (RF-DEL-4): `subtract(node)` recorre los antepasados restando `total_bytes`, `files` y `dirs`, y marca el nodo `DELETED`. O(profundidad).
- **Vistas recortadas** para la UI: `view(focus, depth, min_fraction)` devuelve solo los nodos visibles (ancho > ~0,3 % del foco), normalmente < 2.000 aunque el árbol tenga millones.
- **Clasificación `kind`**: por reglas de ruta (`~/Library/Caches` → Cachés, `~/Movies` → Multimedia, `*.app` → Aplicaciones…) heredadas a los hijos salvo que una regla diga otra cosa.

### 4.3 `scanner`

- **Recorrido paralelo** con `jwalk` (rayon). Cada hilo construye subárboles locales que se fusionan en la arena, evitando un bloqueo global.
- **Tamaño en disco**:
  - Unix: `st_blocks * 512`.
  - Windows: `GetCompressedFileSizeW` (cubre comprimidos y *sparse*); en modo rápido, los atributos de la MFT.
- **No cruzar volúmenes** (RF-SCN-5): comparar `st_dev` con el de la raíz. En macOS el análisis de `Macintosh HD` empieza en `/` y entra en el volumen de datos por los firmlinks (`/Users`, `/Applications`…), pero **omite `/System/Volumes/Data`** para no duplicar.
- **Hardlinks** (RF-SCN-6): `HashSet<(dev, inode)>` solo para ficheros con `nlink > 1`. En Windows, `nNumberOfLinks` + `FileIndex`.
- **Ficheros grandes** (RF-SCN-9): al recorrer, un fichero con tamaño en disco ≥ `ScanOptions.large_file_threshold` crea un nodo `FILE`; si no, se suma a `own_bytes`. Cambiar el umbral requiere reanalizar (o se aplica en el siguiente análisis).
- **Errores**: permisos denegados → flag `UNREADABLE` y aviso; nunca se aborta.
- **Progreso** (RF-SCN-2): `bytes_vistos / bytes_usados_según_SO`, emitido como máximo 10 veces por segundo por un `tauri::ipc::Channel`, junto con contadores, ruta actual y top-N provisional.
- **Cancelación**: `AtomicBool` comprobado por los hilos del recorrido.
- **Modo rápido NTFS** (RF-SCN-8, fase posterior): leer la MFT con `FSCTL_ENUM_USN_DATA` / lectura directa del volumen (requiere administrador). Detrás del trait `Scanner` para poder intercambiarlo:

```rust
pub trait Scanner {
    fn scan(&self, root: &Path, opts: ScanOptions, sink: &dyn ProgressSink, cancel: &AtomicBool) -> Result<Tree>;
}
```

### 4.4 `protected`

- Lista por SO (constantes + `rules/protected.toml`): raíces de unidad, carpeta personal, `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin`, `C:\Windows`, `C:\Program Files*`, `C:\ProgramData`, la propia carpeta de la app, etc.
- `is_protected(path)` normaliza la ruta (resuelve `..`, mayúsculas en Windows, firmlinks) antes de comparar. Se usa en la UI (candado) **y** como guarda obligatoria en `delete` (RF-PRT-2).

### 4.5 `delete`

- **Papelera**: crate `trash`. En macOS se envuelve `NSFileManager.trashItem(at:resultingItemURL:)` vía `objc2` para **guardar la ruta resultante** y poder deshacer moviendo de vuelta; en Windows, `IFileOperation` con `FOFX_RECYCLEONDELETE` y restauración desde la Papelera de reciclaje.
- **Definitivo**: `remove_dir_all` en un hilo de fondo con progreso.
- **Resultado** por carpeta: `Ok`, `Partial { bytes_freed, errors }` o `Failed`. Para un borrado parcial se resta solo lo borrado, reanalizando esa subcarpeta concreta (RF-DEL-7).
- Tras borrar se emite `tree://changed { generation, removed, ancestors_updated }`.
- **Deshacer** (RF-DEL-6): mover de vuelta desde la Papelera y volver a sumar el subárbol guardado (no se descarta de la arena hasta que se cierra el aviso o pasan N minutos).
- **Contabilidad de la Papelera** (RF-DEL-9): lo movido a la Papelera se resta del árbol pero se acumula en `trashed_bytes` por unidad, que la UI muestra como segmento propio. El libre real se vuelve a leer del SO tras cada operación (`statfs` / `GetDiskFreeSpaceExW`), de modo que la barra nunca contradice al sistema.
- **Vaciar Papelera** (RF-DEL-10):
  - Tamaño: suma de la Papelera de esa unidad (`~/.Trash` para el volumen de arranque, `/Volumes/<X>/.Trashes/<uid>` para externos; `SHQueryRecycleBinW` en Windows).
  - Vaciado: en macOS, borrado del contenido de esas carpetas (requiere Acceso total al disco; alternativa: `tell application "Finder" to empty trash`, que pide permiso de Automatización y vacía todas las papeleras). En Windows, `SHEmptyRecycleBinW(raíz_unidad, SHERB_NOCONFIRMATION)` tras nuestra propia confirmación.
  - Al terminar, `trashed_bytes = 0` y se emite `drives://changed`.

### 4.6 `watch`

- Crate `notify` (FSEvents en macOS, `ReadDirectoryChangesW` en Windows), con rebote (*debounce*) de 2 s.
- Cada evento marca la carpeta como sucia; un trabajador reanaliza solo esa subcarpeta y aplica la diferencia a los antepasados.
- Si los eventos se desbordan (FSEvents `MustScanSubDirs`), se marca el análisis como desfasado (RF-SYN-2).

### 4.7 `suggest`

- Reglas en `rules/*.toml`, incluidas en el binario y sobrescribibles por el usuario:

```toml
[[rule]]
id = "xcode-derived-data"
os = "macos"
title = "Xcode DerivedData"
match = { path = "~/Library/Developer/Xcode/DerivedData" }
safety = "safe"
why = "Xcode la regenera en la siguiente compilación."

[[rule]]
id = "node-modules"
os = "any"
title = "node_modules"
match = { dir_name = "node_modules", sibling = "package.json", older_than_days = 60 }
safety = "safe"
group = "Desarrollo"
```

- Evaluación sobre el árbol en memoria (sin tocar el disco), salvo las reglas de herramientas externas (`docker system df`, `xcrun simctl list`) que se ejecutan con tiempo límite.

### 4.8 `cache`

- Serialización del árbol con `postcard` + `zstd` en el directorio de datos de la app (`~/Library/Application Support/Barrendero`, `%APPDATA%\Barrendero`). Un fichero por unidad, identificado por el UUID del volumen.

### 4.9 `ai` (opcional)

- Trait `Explainer` con implementaciones `ClaudeExplainer` (API de Claude, clave en el llavero del SO: Keychain / Credential Manager) y `OllamaExplainer`.
- Entrada limitada (ruta, tamaño, ≤ 50 nombres de muestra, histograma de extensiones). Sin contenido de ficheros.

## 5. Capa de app (`src-tauri`)

### 5.1 Comandos IPC

| Comando | Entrada | Salida |
|---|---|---|
| `app_info` | — | `AppInfo` (nombre, versión, SO, arquitectura). Diagnóstico |
| `list_drives` | — | `Drive[]` (`id` = punto de montaje, `label`, `kind`, `media`, `fileSystem`, `isBoot`, `space` o `null` si no responde en 2 s). Si el SO no puede listar las unidades, la promesa se rechaza con el mensaje |
| `start_scan` | `drive_id`, `Channel<ScanEvent>` | `scan_id` |
| `cancel_scan` | `scan_id` | — |
| `open_cached_scan` | `drive_id` | `TreeMeta \| null` |
| `get_view` | `focus`, `depth`, `min_fraction` | `ViewNode[]` (plano, con `parent`, `offset`, `width`) |
| `get_children` | `node`, `limit` | `NodeSummary[]` |
| `get_node` | `node` | `NodeDetail` (ruta, tamaño, %, kind, protegida) |
| `delete_nodes` | `node[]`, `mode` | `DeleteReport` |
| `undo_delete` | `delete_id` | `DeleteReport` |
| `get_trash_info` | `drive_id` | `TrashInfo` (total de la Papelera y parte movida por Barrendero) |
| `empty_trash` | `drive_id` | `EmptyTrashReport` |
| `copy_path` | `node` | — (al portapapeles) |
| `reveal_in_file_manager` | `node` | — |
| `get_suggestions` | — | `Suggestion[]` |
| `explain_node` | `node` | `Explanation` (solo con IA activada) |
| `check_permissions` / `open_permission_settings` / `relaunch_elevated` | — | — |

Eventos: `tree://changed`, `drives://changed`, `scan://stale`.

- `drives://changed` lleva la lista completa (`Drive[]`). Lo emite un hilo de `src-tauri` que sondea `list_drives()` cada 5 s, la primera vez siempre y después solo si la lista cambia (altas, bajas o espacio). Se declara con `tauri_specta::Event` (`#[tauri_specta(event_name = "drives://changed")]`), así que está en `bindings.ts` como `events.drivesChanged`.
- **Tamaños en bytes**: viajan como `number` (exacto hasta 2⁵³ bytes, 9 PB). Los campos `u64` llevan `#[specta(type = specta_typescript::Number)]`, porque `u64` se exportaría como `bigint` y `f64` como `number | null`.
- Un comando que devuelve `Result<T, String>` se genera como una promesa de `T` que se rechaza con el mensaje de error.

Los tipos se generan para TypeScript con `specta` + `tauri-specta` (versiones RC fijadas con `=`), así el cliente de la UI está tipado y no se desincroniza:

- Todos los comandos se registran en `specta_builder()` (`src-tauri/src/lib.rs`), que alimenta tanto el *invoke handler* como la exportación.
- `ui/src/lib/ipc/bindings.ts` se regenera al arrancar en depuración (`pnpm tauri dev`) o con `pnpm bindings`.
- La prueba `bindings_are_up_to_date` falla si el fichero versionado no coincide con los tipos actuales.
- Los tipos de `barrendero-core` derivan `specta::Type` solo con su *feature* `specta`, que activa `src-tauri`.

### 5.2 Permisos

- **macOS**: detectar el Acceso total al disco intentando leer una ruta protegida por TCC (p. ej. `~/Library/Safari`) y abrir `x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles`.
- **Windows**: comprobar el token de elevación; relanzar con `ShellExecuteW(..., "runas", ...)`.
  - Las unidades de red mapeadas pertenecen a la sesión de inicio: una app elevada no las ve salvo que estén mapeadas también en la sesión de administrador (`EnableLinkedConnections`). Tenerlo en cuenta en 3.2 `add-permissions-onboarding`.

### 5.3 Ventana

- macOS: `titleBarStyle: "Overlay"` para integrar los semáforos en la cabecera.
- Windows 11: decoraciones nativas; efecto Mica opcional (`window-vibrancy`).

## 6. Interfaz (`ui/`)

- **Estado**: stores de Svelte (`$state` de runes) para unidad, foco, selección, marcadas, modo de borrado y avisos. **Las marcadas viven solo en la UI** hasta confirmar.
- **Icicle** (`lib/viz/icicle`):
  1. Pide `get_view(focus, depth)` y obtiene posiciones relativas ya calculadas en Rust.
  2. Interpola posiciones y anchos entre vistas (≈ 450 ms, `cubic-bezier(.2,.8,.2,1)`, desactivado con *reduced motion*).
  3. Dibuja en Canvas con `devicePixelRatio`; las etiquetas solo si el bloque mide > 64 px.
  4. Detección de clic con búsqueda por fila (array ordenado por `offset`).
  5. **Capa accesible**: lista de `<button>` invisibles sincronizada con los bloques visibles, para lector de pantalla y teclado (RF-EXP-7).
  6. **Menú contextual** (RF-EXP-9): menú propio en HTML (no el nativo) para compartir diseño y lógica entre el icicle y la lista; se abre con clic derecho, `Shift+F10` o la tecla de menú. Solo marca, nunca borra.
- **Treemap** (hito 4): segundo componente en `lib/viz/treemap` que consume el mismo `get_view` y los mismos stores; el selector Icicle / Treemap solo cambia el componente que dibuja.
- **Componentes base** (`lib/components`): presentacionales, sin IPC ni estado de dominio. Reciben textos ya formateados y avisan con callbacks; las pantallas componen sobre ellos y ponen los datos. Solo usan tokens (`var(--bz-*)`), algo que comprueba `no-hardcoded-values.test.ts`. Iconos con `@lucide/svelte` a través de `Icon`.
- **Backend simulado**: `lib/ipc` define la interfaz `Backend` con dos implementaciones, `tauri.ts` (sobre `bindings.ts`) y `mock.ts` (datos fijos y, más adelante, `fixtures/*.json`). Se usa Tauri si existe `window.__TAURI_INTERNALS__`; si no, el mock. `VITE_BACKEND=mock` fuerza el mock incluso dentro de Tauri. Permite desarrollar y probar la UI en el navegador sin Tauri (ver [04-diseno-ui.md](04-diseno-ui.md)).
- **SvelteKit 3**: la configuración de Kit va en `vite.config.ts` (`sveltekit({ adapter })`, no hay `svelte.config.js`); el alias de `src/lib` es `#lib` (campo `imports` de `ui/package.json`) y los imports usan extensión explícita (`#lib/ipc/index.ts`).
- **i18n**: `paraglide-js` o diccionarios simples; es / en.

## 7. Pruebas

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Core unitario | `cargo test` + `tempfile` | Tamaños agregados, hardlinks, no cruzar volúmenes, protegidas, restar tras borrar; unidades: filtrado, clasificación, orden y límite de tiempo con fuentes falsas |
| Core integración | `cargo test` (`crates/*/tests/`) | `list_drives()` y `barrendero-cli drives` contra las unidades reales de la máquina (solo lectura) |
| Core propiedades | `proptest` | «total = own + Σ hijos» tras cualquier secuencia de borrados |
| Rendimiento | `barrendero-cli bench` + `criterion` | RNF-1 a RNF-4 sobre árboles sintéticos de 1–5 M |
| UI unitario | `vitest` | Layout del icicle, cálculo de marcadas, reducers de estado, segmentos de la barra de uso; `no-hardcoded-values.test.ts` falla si un componente lleva un color, una longitud en px o una duración escritos a mano |
| UI componentes | Playwright sobre `/catalog` (`vite dev`) | Teclado, foco, `aria-*`, diálogo modal, «reducir movimiento» y capturas de la sección «Componentes». En un navegador real y no en jsdom, que no implementa `showModal()` ni `inert` |
| UI visual | Playwright sobre Vite + mock | Capturas por pantalla y estado (regresión visual) |
| Manual por SO | Checklist en cada change | Comprobación real en el MacBook y en el PC con Windows 11 |

> El *WebDriver* de Tauri no funciona en macOS, por eso las pruebas automáticas de UI se hacen en el navegador con el backend simulado.

## 8. Construcción y distribución

- GitHub Actions con matriz `macos-14` (universal: `aarch64` + `x86_64`) y `windows-latest` (x64 y ARM64) usando `tauri-action`.
- macOS: firma con *Developer ID* y notarización (requiere cuenta de Apple Developer; sin ella, `.dmg` sin firmar para uso propio).
- Windows: `.msi` (WiX) y `.exe` (NSIS); firma opcional.
- Actualizaciones con `tauri-plugin-updater` sobre GitHub Releases.

## 9. Riesgos técnicos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Deshacer desde la Papelera en macOS | Alto | Envolver `trashItem` vía `objc2` y guardar la URL resultante; si falla, Deshacer no se ofrece |
| Firmlinks y volúmenes APFS mal contados | Medio | Tests con la estructura real de `/`; comparar el total con `df` |
| Memoria con discos de muchos millones de ficheros | Medio | Arena compacta, nombres en buffer único, benchmark temprano |
| Rendimiento de `jwalk` en Windows (sin MFT) | Medio | Medir pronto; MFT como change posterior |
| Lectura de la MFT exige administrador | Bajo | Siempre opcional, con `jwalk` como alternativa |
| Vaciar la Papelera en macOS sin permisos | Medio | Con Acceso total al disco se borra directamente; sin él, AppleScript a Finder (permiso de Automatización) o abrir la Papelera para que el usuario la vacíe |
