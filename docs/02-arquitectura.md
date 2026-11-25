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
    Scanner["scanner<br/>rayon / MFT"]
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

**`unsafe`**: el workspace lo niega (`unsafe_code = "deny"`). Solo los enlaces con el SO de `crates/barrendero-core/src/drives/sys/` y `crates/barrendero-core/src/scanner/sys/` lo permiten (`#![allow(unsafe_code)]` en el fichero que lo necesita; hoy, los de macOS y Windows de `drives/sys/` y el de Windows de `scanner/sys/`). Esos módulos solo traducen lo que dice el SO; la lógica vive fuera y se prueba con datos sintéticos, y cada bloque explica por qué es correcto con un comentario `// SAFETY:` (lo exige `clippy::undocumented_unsafe_blocks` con `-D warnings`).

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
│   ├── barrendero-core/       # lógica: drives, scanner, tree, language, delete, rules… (unsafe solo en drives/sys/ y scanner/sys/)
│   └── barrendero-cli/        # CLI de depuración y benchmarks (drives, scan, bench; más adelante dump)
├── src-tauri/                 # app Tauri: comandos, eventos, permisos, empaquetado
│   ├── tauri.conf.json        # ventana, CSP, comandos de build
│   ├── Info.plist             # se fusiona con el del .app: localizaciones es/en (macOS)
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
│   ├── src/lib/format/        # tamaños, porcentajes y cifras por idioma («41,2 GB» / «41.2 GB», «79 %» / «79%»)
│   ├── src/lib/i18n/          # idioma activo (index.svelte.ts), diccionarios messages/es.ts y en.ts, regla del mock (pick.ts)
│   ├── src/lib/drives/        # textos y modelo de la tarjeta de unidad, avisos de conexión (puros)
│   ├── src/lib/scan/          # pantalla Analizando: estado a partir de ScanEvent, velocidad y estimación, rutas, anuncios (puros)
│   ├── src/lib/ipc/           # interfaz Backend, tauri.ts, mock.ts (y mock-scan.ts: análisis simulado)
│   │   └── bindings.ts        # GENERADO por tauri-specta (se versiona; no editar a mano)
│   ├── src/routes/            # pantallas (/ = Unidades, scan/[id] = Analizando, explore/[scanId] provisional); catalog/ = catálogo (solo dev)
│   ├── e2e/                   # pruebas de Playwright (contra el mock; *.dev.test.ts contra vite dev)
│   └── fixtures/              # datos de ejemplo del mock (drives/: unidades, ?drives=; scan/: análisis, ?scan=, &at=)
├── rules/                     # reglas de sugerencias (*.toml)
├── docs/
└── openspec/                  # specs y changes
```

## 4. Núcleo (`barrendero-core`)

### 4.1 `drives`

Lista las unidades con el espacio que informa el SO, sin analizar nada (`list_drives()`). Tres capas:

- **`drives/sys/`**: la única parte de `drives` que habla con el SO y la que concentra su código `unsafe`. Traduce la tabla de montaje y las propiedades de cada volumen a `MountEntry` / `VolumeDetails` sin decidir nada.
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

Árbol **en arena** (vectores planos, índices `u32`) para reducir memoria y evitar punteros (`crates/barrendero-core/src/tree.rs`):

```rust
pub struct NodeId(u32);

struct Node {               // 40 bytes
    parent: u32,            // u32::MAX en la raíz
    first_child: u32,       // hijos en lista enlazada, ordenados de mayor a menor
    next_sibling: u32,
    name_start: u32,        // offset en el buffer de nombres compartido
    name_len: u16,
    flags: Flags,           // FILE, UNREADABLE, LOSSY_NAME (más adelante PROTECTED, DELETED, TRASHED…)
    files: u32,             // ficheros del subárbol (un fichero grande cuenta como uno)
    dirs: u32,              // carpetas del subárbol, sin contar esta
    total_bytes: u64,       // tamaño en disco del subárbol
}

pub struct Tree {
    nodes: Vec<Node>,
    names: String,          // nombres en UTF-8 (con LOSSY_NAME si no eran Unicode válido)
    root_path: PathBuf,     // la raíz se llama como la ruta analizada completa
    unreadable: Vec<NodeId>,
    complete: bool,         // false si se canceló el análisis
    generation: u64,        // sube con cada cambio, la UI lo usa para invalidar
}
```

- Hay nodos para **carpetas** y para **ficheros grandes** (≥ umbral, 1 GB por defecto; flag `FILE`, sin hijos). El resto de ficheros se suma en la carpeta («Otros ficheros»). Incluso un disco lleno de ficheros grandes añade solo unos miles de nodos.
- **«Otros ficheros» no se guarda**: `Tree::node()` lo deriva como `total − Σ hijos` (bytes y nº de ficheros). Así `Node` mide 40 bytes en lugar de 48 y la invariante «total = propios + Σ hijos» se cumple por construcción.
- **Invariante de orden**: un hijo siempre tiene un índice mayor que su padre, porque se inserta después de él. `TreeBuilder::finish()` suma cada nodo en su padre en **una sola pasada en orden inverso** (O(n)) y después ordena los hijos de cada carpeta por tamaño descendente (empates por nombre).
- **Memoria**: 40 bytes por nodo + el nombre (~15 bytes de media) ⇒ ~275 MB para 5 M de nodos (RNF-3: < 600 MB). `Tree::heap_bytes()` devuelve la capacidad reservada de los vectores y es lo que mide `barrendero-cli bench tree`.
- Lectura: `root()`, `node(id)` (`NodeInfo` con nombre, padre, banderas, total, propios, ficheros y carpetas), `children(id)`, `path(id)` (subiendo por los padres), `unreadable()`, `is_complete()`.
- **Restar tras borrar** (RF-DEL-4, hito 2): `subtract(node)` recorrerá los antepasados restando `total_bytes`, `files` y `dirs`, y marcará el nodo `DELETED`. O(profundidad).
- **Vistas recortadas** para la UI (1.4): `view(focus, depth, min_fraction)` devolverá solo los nodos visibles (ancho > ~0,3 % del foco), normalmente < 2.000 aunque el árbol tenga millones.
- **Clasificación `kind`** (1.4): por reglas de ruta (`~/Library/Caches` → Cachés, `~/Movies` → Multimedia, `*.app` → Aplicaciones…) heredadas a los hijos salvo que una regla diga otra cosa. Todavía no está en `Node`.

### 4.3 `scanner`

`crates/barrendero-core/src/scanner/`. API: `scan(root, &ScanOptions, &dyn ProgressSink, &AtomicBool) -> Result<Tree, ScanError>`, sobre el trait `Scanner` para poder cambiar de recorrido:

```rust
pub trait Scanner {
    fn scan(&self, root: &Path, options: &ScanOptions, sink: &dyn ProgressSink, cancel: &AtomicBool)
        -> Result<Tree, ScanError>;
}

pub trait DirSource: Send + Sync {          // scanner/sys/: OsDirSource; en pruebas, un falso
    fn dir_volume(&self, path: &Path) -> io::Result<u64>;
    fn read_dir(&self, path: &Path, entries: &mut Vec<RawEntry>) -> io::Result<()>;
}
// RawEntry { name, kind: Dir | File | Link | Other, disk_bytes, volume: Option<u64>, file_id: Option<u128> }
```

- **Recorrido paralelo** propio sobre `rayon` (`WalkScanner`), no `jwalk`: un trabajo por carpeta en el *pool* (`rayon::scope` + `spawn`). Cada trabajo lee su carpeta con `DirSource::read_dir` (una llamada al SO por carpeta, nunca recursiva), decide qué es cada entrada y registra en el árbol, con un `Mutex<TreeBuilder>` que se toma **una vez por carpeta**, sus subcarpetas, sus ficheros grandes y la suma de sus ficheros sueltos. `jwalk` se descartó porque lee con `std::fs::read_dir`, que en Windows no da el tamaño asignado. Con `DirSource`, todo lo que no es «leer un directorio» (volúmenes, firmlinks, enlaces, umbral, agregados) es código puro probado con un sistema de ficheros falso en cualquier máquina.
- **Lectura por SO** (`scanner/sys/`):
  - **macOS**: `std::fs::read_dir` + `lstat` por entrada (`DirEntry::metadata`), sin `unsafe`. Tamaño en disco `st_blocks * 512`, volumen `st_dev`, identidad `(st_dev, st_ino)` solo si `st_nlink > 1`. `getattrlistbulk` no hace falta: `lstat` da ~160 k ficheros/s en el MacBook.
  - **Windows**: la carpeta se abre una vez (`CreateFileW` con `FILE_LIST_DIRECTORY` y `FILE_FLAG_BACKUP_SEMANTICS`) y se lee por lotes de 64 KB con `GetFileInformationByHandleEx(FileIdExtdDirectoryInfo)`, que da por entrada el `AllocationSize`, los atributos, la etiqueta de *reparse* y el `FileId` de 128 bits sin abrir los ficheros. El `AllocationSize` coincide con `GetCompressedFileSizeW` (comprimidos y dispersos incluidos). En FAT32 / exFAT, que no tienen `FileId`, se usa `FileFullDirectoryInfo`. Rutas con prefijo `\\?\` para superar los 260 caracteres.
- **Tamaño en disco**, nunca el lógico. Los ficheros de iCloud u OneDrive que no están descargados ocupan 0 y no necesitan un caso especial.
- **No cruzar volúmenes** (RF-SCN-5): solo se entra en carpetas del volumen de la raíz; las de otro volumen (`/Volumes/*`, `/dev`) se omiten. Los enlaces simbólicos, las uniones y los puntos de montaje (`Link`) no se siguen ni son nodos; en Windows, los otros volúmenes solo se alcanzan por puntos de montaje, así que basta con no seguir los *reparse points* de carpeta, salvo los de la nube (`IO_REPARSE_TAG_CLOUD*`, OneDrive), que se recorren.
- **Firmlinks**: el análisis de `Macintosh HD` empieza en `/` y entra en el volumen de datos por los firmlinks (`/Users`, `/Applications`, `/private`…), pero **omite `/System/Volumes/Data` por ruta**, porque en macOS 15 `/` y `/System/Volumes/Data` informan el mismo `st_dev`. El resto de `/System/Volumes/*` (`VM`, `Preboot`…) son otros volúmenes y quedan fuera, así que el total puede quedar algo por debajo del usado que informa el SO (379,4 frente a 380,3 GB en el MacBook).
- **Hardlinks** (RF-SCN-6): `Mutex<HashSet<u128>>` con las identidades ya contadas; el primer enlace que se encuentra cuenta el fichero y los demás se ignoran. En macOS solo entran los ficheros con `st_nlink > 1`. En Windows la enumeración no da el nº de enlaces, así que entran **todos los ficheros con datos** (4 M de identidades en `C:\`, del orden de 100 MB durante el análisis, que se liberan al terminar); sin esto, `WinSxS` haría que `C:\` sumase más que su usado.
- **Ficheros grandes** (RF-SCN-9): un fichero con tamaño en disco ≥ `ScanOptions.large_file_threshold` (por defecto `DEFAULT_LARGE_FILE_THRESHOLD`, 10⁹ bytes) crea un nodo `FILE`; si no, se suma a los ficheros sueltos de su carpeta. Cambiar el umbral requiere reanalizar.
- **Errores**: `ScanError` (`NotFound`, `NotADirectory`, `Unreadable`) solo para la raíz. Por debajo, permiso denegado (o cualquier otro error) → flag `UNREADABLE` y `Tree::unreadable()`; una carpeta que desaparece durante el análisis se omite. Nunca se aborta.
- **Progreso** (RF-SCN-2, 3, 7): contadores atómicos (bytes, ficheros, carpetas) y la última carpeta leída. Un hilo aparte llama a `ProgressSink::progress(&Progress)` cada 100 ms y una última vez al terminar (`done: true`) con los totales del árbol. Además de los contadores, `Progress` lleva:
  - `elapsed`: tiempo desde el inicio.
  - `largest`: las 6 carpetas más grandes encontradas hasta el momento (`LiveFolder { path, bytes }`), de mayor a menor.
  - `new_unreadable` y `unreadable`: las carpetas sin permiso nuevas desde el aviso anterior (cada una sale una vez, como mucho `MAX_REPORTED_UNREADABLE` = 200 rutas por análisis) y el recuento acumulado.
- **Carpetas más grandes en vivo** (`scanner/largest.rs`): los tamaños por carpeta solo se agregan en `finish()`, así que el recorrido lleva aparte el tamaño parcial de las carpetas de los 4 primeros niveles (`LIVE_DEPTH`; con `/`, `~/Library/Developer` es el nivel 4). Cada trabajo conoce las ranuras de sus antepasados de esos niveles y les suma sus bytes **dentro del mismo cerrojo por carpeta** que ya toma para el árbol (O(4) por carpeta). Cada 100 ms se toman las 24 mayores y se quita la carpeta que tenga entre ellas una subcarpeta suya, de modo que la lista nombra `~/Library/Developer` y `~/Library/Caches` en lugar de `~/Library`. El último aviso aplica la misma regla al árbol terminado (`largest::in_tree`), así que sus tamaños son los totales. Coste medido con `bench scan`: dentro del ruido en el MacBook y +5,6 % en pc-juegos.
- El porcentaje sobre el usado del SO y la estimación de tiempo no son del núcleo: los calcula la UI con el usado que manda `src-tauri` (§5.1).
- **Cancelación**: `AtomicBool` comprobado antes de leer cada carpeta; las pendientes no se leen y el árbol parcial se agrega igual, con `Tree::is_complete() == false`. Termina en lo que tardan las lecturas en curso.
- **Rendimiento medido** (`barrendero-cli scan` en `--release`, 2026-11-25): MacBook `/` 4,48 M de ficheros en 31,9 s; pc-juegos `C:\` 4,3 M de ficheros en 45 s con la caché fría y 6,5 s en caliente.
- **Modo rápido NTFS** (RF-SCN-8, 4.3): leer la MFT con `FSCTL_ENUM_USN_DATA` / lectura directa del volumen (requiere administrador), como otra implementación de `Scanner`.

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
| `app_info` | — | `AppInfo` (nombre, versión, SO, arquitectura y `homeDir`, la carpeta personal, para abreviar rutas como `~/…` en macOS) |
| `get_language` | — | `Language` (`"es"` o `"en"`): el primer idioma preferido del SO que sea español o inglés; si no, inglés (RNF-9). En depuración, `BARRENDERO_LANG=es\|en` lo fuerza |
| `list_drives` | — | `Drive[]` (`id` = punto de montaje, `label`, `kind`, `media`, `fileSystem`, `isBoot`, `space` o `null` si no responde en 2 s). Si el SO no puede listar las unidades, la promesa se rechaza con el mensaje |
| `start_scan` | `drive_id`, `on_event: Channel<ScanEvent>` | `scan_id` (número). Se rechaza con un `StartScanError`, un código que la UI traduce: `{ code: "driveGone" }`, `"driveUnresponsive"`, `"alreadyRunning"` o `"drivesUnavailable"` con `detail` (el mensaje técnico del SO, sin traducir) |
| `cancel_scan` | `scan_id` | — (el análisis termina con `finished`, `complete: false`, y conserva el árbol parcial) |
| `close_scan` | `scan_id` | — (libera el árbol; si aún corre, lo para sin conservarlo) |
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

- **Análisis** (`src-tauri/src/scan.rs`, sin lógica de recorrido): un análisis a la vez, en un hilo propio. `ScanEvent` llega por el canal de ese análisis con una etiqueta `kind`: un `started` (`scanId`, `root`, `usedBytes`: el usado que informó el SO al empezar, base del porcentaje), varios `progress` (`bytes`, `files`, `dirs`, `currentPath`, `elapsedMs`, `largest`, `newUnreadable`, `unreadable`; el último con los totales del árbol), y uno solo de `finished` (`complete`, totales, `elapsedMs`) o `failed` (`reason`: `notFound`, `unreadable` o `unmounted`, y `message` técnico). El árbol del último análisis terminado queda en `Mutex<ScanState>` hasta `close_scan` o el siguiente análisis; 1.4 lo leerá para `get_view`.
- **Unidad desmontada**: el hilo que sondea las unidades cada 5 s comprueba también si la del análisis en curso sigue en la lista; si no, lo para, descarta el árbol y el canal recibe `failed` con `unmounted` (< 7 s: 5 s de intervalo + 2 s de límite del sondeo). Durante el análisis no se consulta la raíz, porque en una unidad de red caída podría bloquearse; solo al terminar el recorrido se comprueba que la raíz sigue existiendo, porque al arrancar una unidad sus carpetas desaparecen y el recorrido puede acabar antes de la siguiente vuelta del sondeo.
- `drives://changed` lleva la lista completa (`Drive[]`). Lo emite un hilo de `src-tauri` que sondea `list_drives()` cada 5 s, la primera vez siempre y después solo si la lista cambia (altas, bajas o espacio). Se declara con `tauri_specta::Event` (`#[tauri_specta(event_name = "drives://changed")]`), así que está en `bindings.ts` como `events.drivesChanged`.
- **Tamaños en bytes**: viajan como `number` (exacto hasta 2⁵³ bytes, 9 PB). Los campos `u64` llevan `#[specta(type = specta_typescript::Number)]`, porque `u64` se exportaría como `bigint` y `f64` como `number | null`.
- Un comando que devuelve `Result<T, E>` se genera como una promesa de `T` que se rechaza con `E`. Los errores que la UI explica al usuario son códigos tipados (`StartScanError`), nunca textos en un idioma; `String` solo para detalles técnicos del SO (`list_drives`).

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
- **Pantalla Analizando** (`routes/scan/[id]`, 1.3): llama a `startScan` al abrirse y reduce cada `ScanEvent` a un estado puro (`lib/scan/progress.ts`: `starting → running → stopping → finished | failed`). El porcentaje, la velocidad (ventana de 5 s) y la estimación se calculan en la UI con el usado que llega en `started`. «Cancelar» y «Explorar resultados parciales» llaman a `cancelScan` y esperan el `finished`; «Cancelar» después cierra el análisis (`closeScan`). Al lector de pantalla solo se le anuncian las decenas del porcentaje y los cambios de fase. Los resultados van a `routes/explore/[scanId]`, provisional hasta 1.4, que lee el resumen de `lib/scan/session.ts` (solo en memoria).
- **Icicle** (`lib/viz/icicle`):
  1. Pide `get_view(focus, depth)` y obtiene posiciones relativas ya calculadas en Rust.
  2. Interpola posiciones y anchos entre vistas (≈ 450 ms, `cubic-bezier(.2,.8,.2,1)`, desactivado con *reduced motion*).
  3. Dibuja en Canvas con `devicePixelRatio`; las etiquetas solo si el bloque mide > 64 px.
  4. Detección de clic con búsqueda por fila (array ordenado por `offset`).
  5. **Capa accesible**: lista de `<button>` invisibles sincronizada con los bloques visibles, para lector de pantalla y teclado (RF-EXP-7).
  6. **Menú contextual** (RF-EXP-9): menú propio en HTML (no el nativo) para compartir diseño y lógica entre el icicle y la lista; se abre con clic derecho, `Shift+F10` o la tecla de menú. Solo marca, nunca borra.
- **Treemap** (hito 4): segundo componente en `lib/viz/treemap` que consume el mismo `get_view` y los mismos stores; el selector Icicle / Treemap solo cambia el componente que dibuja.
- **Componentes base** (`lib/components`): presentacionales, sin IPC ni estado de dominio. Reciben textos ya formateados y avisan con callbacks; las pantallas componen sobre ellos y ponen los datos. Solo usan tokens (`var(--bz-*)`), algo que comprueba `no-hardcoded-values.test.ts`. Iconos con `@lucide/svelte` a través de `Icon`.
- **Backend simulado**: `lib/ipc` define la interfaz `Backend` con dos implementaciones, `tauri.ts` (sobre `bindings.ts`) y `mock.ts` (datos de `fixtures/`: unidades con `?drives=` y análisis simulados con `?scan=`, `&at=` y `&stop=`, que cumplen el mismo contrato de `ScanEvent` que el backend real; ver `ui/fixtures/README.md`). Se usa Tauri si existe `window.__TAURI_INTERNALS__`; si no, el mock. `VITE_BACKEND=mock` fuerza el mock incluso dentro de Tauri. Permite desarrollar y probar la UI en el navegador sin Tauri (ver [04-diseno-ui.md](04-diseno-ui.md)).
- **SvelteKit 3**: la configuración de Kit va en `vite.config.ts` (`sveltekit({ adapter })`, no hay `svelte.config.js`); el alias de `src/lib` es `#lib` (campo `imports` de `ui/package.json`) y los imports usan extensión explícita (`#lib/ipc/index.ts`).
- **Idioma** (`lib/i18n`, `add-i18n-foundation`; RNF-9):
  - **Diccionarios tipados**, sin librería: `messages/es.ts` define la forma (`Messages`) y `messages/en.ts` tiene que tener las mismas claves y firmas, o no compila. Los valores son textos o funciones que reciben datos ya formateados (o un número si hay plural). Tono y glosario en [04-diseno-ui.md](04-diseno-ui.md) §2.9.
  - **Idioma activo** en `index.svelte.ts` (`$state`): las pantallas leen `i18n.t` e `i18n.language`, así que cambiar de idioma (3.5) repinta sin recargar. `setLanguage` también pone `lang` en `<html>` para el lector de pantalla. `routes/+layout.ts` lo fija en su `load` con `backend.getLanguage()` antes de pintar la primera pantalla.
  - **Elección**: en la app, el comando `get_language` lee los idiomas preferidos del SO (`sys-locale`: `CFLocaleCopyPreferredLanguages` en macOS, `GetUserPreferredUILanguages` en Windows) y aplica `barrendero_core::language::pick_language`. No se usa `navigator.language`, porque en WKWebView da los idiomas que declara el bundle y no los del sistema. En el mock, `?lang=es|en` o, si no, `navigator.languages` con la misma regla (`pick.ts`, probada con los mismos casos que la de Rust).
  - **Lógica pura** (`lib/drives`, `lib/scan`): recibe el diccionario (`t`) y el idioma como argumentos; no importa el estado global. Las funciones de formato exigen el idioma.
  - **Componentes base**: no tienen textos propios; los reciben como propiedades. `no-literal-text.test.ts` falla si una pantalla (salvo `/catalog`) o un componente escribe un texto o un nombre accesible a mano.
  - **macOS**: `src-tauri/Info.plist` declara las localizaciones `es` y `en`, para que el sistema muestre en el idioma de la app los paneles y alertas que pone él. El menú de la app que crea Tauri sigue en inglés hasta 3.5.

## 7. Pruebas

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Core unitario | `cargo test` | Árbol: agregados, orden de hijos, rutas, banderas. Análisis con un `DirSource` falso que simula ambos SO: agregados, umbral de ficheros grandes, volúmenes, firmlinks, enlaces, hardlinks (incluido `WinSxS`), carpetas sin permiso, avance (tiempo, carpetas más grandes que no encogen y coinciden con el árbol al final, cada carpeta sin permiso una sola vez) y cancelación. Selección de las carpetas más grandes (subcarpeta en lugar de su carpeta, orden, empates). Idioma: elección a partir de listas sintéticas de idiomas preferidos (variantes regionales, primero disponible, inglés por defecto). Unidades: filtrado, clasificación, orden y límite de tiempo con fuentes falsas. Más adelante: protegidas, restar tras borrar |
| App | `cargo test -p barrendero` | Sesión de análisis (`scan.rs`): un análisis a la vez, cancelar uno terminado, cerrar, unidad que no está o no responde (como códigos `StartScanError`), unidad desmontada; y el análisis de una carpeta `tempfile` por la misma función que el comando, con un canal de prueba (`started`, avance monótono, un único mensaje final con los totales). `BARRENDERO_LANG` en depuración. `bindings_are_up_to_date` |
| Core integración | `cargo test` (`crates/*/tests/`) + `tempfile` | `list_drives()` y `barrendero-cli drives` contra las unidades reales de la máquina (solo lectura). `scan()` contra carpetas temporales reales: tamaño en disco, fichero disperso (macOS), hardlinks, enlace simbólico, carpeta sin permiso (macOS), nombre no Unicode (Windows), contenido y fechas intactos; y contra la carpeta del propio crate (solo lectura). `barrendero-cli scan` y `bench tree`. Fichero comprimido NTFS con `compact /c`: `#[ignore]`, a mano en Windows (`-- --ignored`) |
| Core propiedades | `proptest` | Árboles y sistemas de ficheros aleatorios: cada nodo suma exactamente lo insertado bajo él, «total = propios + Σ hijos» y cada fichero con hardlinks contado una vez. En el hito 2, también tras cualquier secuencia de borrados |
| Rendimiento | `barrendero-cli bench` (a mano, en `--release`) | `bench scan`: árbol sintético de 1 M de ficheros en un directorio temporal, que se borra al terminar (RNF-1). `bench tree`: árbol de 5 M de nodos en memoria (RNF-3). `criterion` se añadirá cuando haya funciones calientes que medir (vistas en 1.4, `subtract` en el hito 2) |
| UI unitario | `vitest` | Layout del icicle, cálculo de marcadas, reducers de estado, segmentos de la barra de uso; textos y formatos en los dos idiomas; diccionarios con las mismas claves; `no-hardcoded-values.test.ts` falla si un componente lleva un color, una longitud en px o una duración escritos a mano, y `no-literal-text.test.ts`, si una pantalla o un componente lleva un texto escrito a mano |
| UI componentes | Playwright sobre `/catalog` (`vite dev`) | Teclado, foco, `aria-*`, diálogo modal, «reducir movimiento» y capturas de la sección «Componentes». En un navegador real y no en jsdom, que no implementa `showModal()` ni `inert` |
| UI visual | Playwright sobre Vite + mock | Capturas por pantalla y estado (regresión visual), con el navegador en `es-ES`. `e2e/i18n.test.ts` recorre Unidades, Analizando y resultados en inglés (`?lang=en`): textos, `lang`, que no quede español y que nada desborde; y un navegador en alemán sale en inglés |
| Manual por SO | Checklist en cada change | Comprobación real en el MacBook y en el PC con Windows 11 |

> El *WebDriver* de Tauri no funciona en macOS, por eso las pruebas automáticas de UI se hacen en el navegador con el backend simulado.

**Resultados de `bench`** (2026-11-25, `--release`):

| Máquina | `bench scan` (1 M de ficheros, mediana de 3) | `bench tree` (5 M de nodos) |
|---|---|---|
| MacBook (Apple Silicon, APFS) | 4,2 s (238 k ficheros/s) | 280 MB (56 bytes por nodo) |
| pc-juegos (Windows 11, NTFS en NVMe) | 0,55 s (1,8 M ficheros/s) | 280 MB (56 bytes por nodo) |

`bench scan` analiza un árbol recién creado (caché caliente); con la caché fría, el análisis real de `C:\` iba a ~95 k ficheros/s (§4.3), también dentro de RNF-1.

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
| Rendimiento del recorrido en Windows (sin MFT) | Medio | Medido en 1.2: ~95 k ficheros/s con la caché fría (RNF-1 cumplido); MFT como change posterior |
| Lectura de la MFT exige administrador | Bajo | Siempre opcional, con el recorrido normal como alternativa |
| Vaciar la Papelera en macOS sin permisos | Medio | Con Acceso total al disco se borra directamente; sin él, AppleScript a Finder (permiso de Automatización) o abrir la Papelera para que el usuario la vacíe |
