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

**`unsafe`**: el workspace lo niega (`unsafe_code = "deny"`). Solo los enlaces con el SO de `crates/barrendero-core/src/drives/sys/`, `crates/barrendero-core/src/scanner/sys/` y `crates/barrendero-core/src/delete/sys/` lo permiten (`#![allow(unsafe_code)]` en el fichero que lo necesita; hoy, los de macOS y Windows de `drives/sys/` y los de Windows de `scanner/sys/` y `delete/sys/`). Esos módulos solo traducen lo que dice el SO; la lógica vive fuera y se prueba con datos sintéticos, y cada bloque explica por qué es correcto con un comentario `// SAFETY:` (lo exige `clippy::undocumented_unsafe_blocks` con `-D warnings`).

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
│   ├── barrendero-core/       # lógica: drives, scanner, tree, view, children, kind, language, protected, delete, cache, rules… (unsafe solo en drives/sys/, scanner/sys/ y delete/sys/)
│   └── barrendero-cli/        # CLI de depuración y benchmarks (drives, scan, protected, bench, delete-demo, trash, saved; más adelante dump)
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
│   ├── src/lib/viz/icicle/    # icicle: layout, hit, tween, draw, keys (puros) e Icicle.svelte (treemap en el hito 4)
│   ├── src/lib/explore/       # pantalla Explorador: estado (state.svelte.ts), textos y rutas (texts.ts), panel y menú (panel.ts), teclado de la lista (list-keys.ts)
│   ├── src/lib/format/        # tamaños, porcentajes y cifras por idioma («41,2 GB» / «41.2 GB», «79 %» / «79%»), rutas (path.ts), antigüedad de un análisis (ago.ts)
│   ├── src/lib/i18n/          # idioma activo (index.svelte.ts), diccionarios messages/es.ts y en.ts, regla del mock (pick.ts)
│   ├── src/lib/drives/        # textos y modelo de la tarjeta de unidad, avisos de conexión (puros)
│   ├── src/lib/scan/          # pantalla Analizando: estado a partir de ScanEvent, velocidad y estimación, rutas, anuncios (puros)
│   ├── src/lib/ipc/           # interfaz Backend, tauri.ts, mock.ts (mock-scan.ts: análisis simulado; mock-tree.ts y mock-huge.ts: árboles)
│   │   └── bindings.ts        # GENERADO por tauri-specta (se versiona; no editar a mano)
│   ├── src/routes/            # pantallas (/ = Unidades, scan/[id] = Analizando, explore/[scanId] = Explorador); catalog/ = catálogo (solo dev)
│   ├── e2e/                   # pruebas de Playwright (contra el mock; *.dev.test.ts contra vite dev)
│   └── fixtures/              # datos de ejemplo del mock (drives/: unidades, ?drives=; scan/: análisis, ?scan=, &at=; trees/: árboles, ?tree=; saved/: análisis guardados, ?saved=)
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
    - UUID del volumen (`NSURLVolumeUUIDStringKey`, en la misma lectura) para los análisis guardados (add-scan-cache). En la unidad de arranque se usa el del volumen `Data` (`/System/Volumes/Data`): el de `/` es el volumen de sistema sellado, cuyo UUID cambia con cada actualización de macOS.
  - **Windows**: letras y tipo con `GetLogicalDriveStringsW` + `GetDriveTypeW`; etiqueta y sistema de ficheros con `GetVolumeInformationW` (si falla, una unidad local no tiene medio y se oculta); total y libre para el usuario con `GetDiskFreeSpaceExW`; bus (USB, `FireWire`, SD → externa) y penalización de búsqueda (→ disco duro) con `IOCTL_STORAGE_QUERY_PROPERTY`, cuyos campos se leen por desplazamiento. `SetErrorMode(SEM_FAILCRITICALERRORS)` evita el diálogo «No hay ningún disco». El GUID del volumen (add-scan-cache) con `GetVolumeNameForVolumeMountPointW`, que pregunta al gestor de montajes sin tocar el disco; las unidades de red no lo tienen.
- **`drives/probe.rs`**: consulta cada volumen en su propio hilo con un límite de **2 s** en total. Si una unidad no responde, se lista con `space: None` («No responde»). Su hilo no se mata, pero no se lanza otro para esa unidad hasta que termine: las llamadas que coinciden (el comando de la UI y el hilo de sondeo) esperan el resultado del mismo sondeo.
- **`drives/model.rs`** (puro, probado con volúmenes sintéticos de ambos SO): filtrado, clasificación (red → extraíble → bus externo → interna), nombre del sistema de ficheros (`apfs` → `APFS`, `smbfs` → `SMB`…), `used = total − available`, orden (arranque, internas, externas, extraíbles, red; luego por nombre) y `volume_key` (add-scan-cache): `uuid:<UUID en mayúsculas>` si el SO da un identificador del volumen y `mount:<punto de montaje>` si no (red, o una unidad que no responde). Solo para el backend: `#[serde(skip)]`, no llega a la UI.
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
    flags: Flags,           // FILE, UNREADABLE, LOSSY_NAME, DELETED (add-folder-deletion)
    files: u32,             // ficheros del subárbol (un fichero grande cuenta como uno)
    dirs: u32,              // carpetas del subárbol, sin contar esta
    child_count: u32,       // carpetas y ficheros grandes directamente dentro (add-folder-panel)
    total_bytes: u64,       // tamaño en disco del subárbol
}

pub struct Tree {
    nodes: Vec<Node>,
    own_bytes: Vec<u64>,    // bytes de «Otros ficheros» de cada nodo (plan B de add-folder-views D5)
    prev_sibling: Vec<u32>, // hermano anterior de cada nodo, para quitarlo en O(1) (add-folder-deletion D1)
    names: String,          // nombres en UTF-8 (con LOSSY_NAME si no eran Unicode válido)
    root_path: PathBuf,     // la raíz se llama como la ruta analizada completa
    unreadable: Vec<NodeId>,
    complete: bool,         // false si se canceló el análisis
    generation: u64,        // sube con cada cambio, la UI lo usa para invalidar
}
```

- Hay nodos para **carpetas** y para **ficheros grandes** (≥ umbral, 1 GB por defecto; flag `FILE`, sin hijos). El resto de ficheros se suma en la carpeta («Otros ficheros»). Incluso un disco lleno de ficheros grandes añade solo unos miles de nodos.
- **«Otros ficheros» fuera de `Node`**: sus bytes se guardan en un vector aparte (`own_bytes`, 8 bytes por nodo) que `finish()` rellena antes de sumar los hijos, cuando el total de cada nodo es todavía lo suyo; el número de ficheros sueltos lo deriva `Tree::node()` como `ficheros − Σ hijos`. Así `Node` sigue en 40 bytes y una vista no recorre todos los hijos de una carpeta enorme para saber cuánto ocupan sus ficheros sueltos (en 1.2 se derivaban también los bytes; `bench view` midió 57 ms con una carpeta de 1 M de hijos y se aplicó el plan B de 1.4a). La invariante «total = propios + Σ hijos» la comprueban las pruebas de propiedades.
- **Invariante de orden**: un hijo siempre tiene un índice mayor que su padre, porque se inserta después de él. `TreeBuilder::finish()` suma cada nodo en su padre en **una sola pasada en orden inverso** (O(n)) y después ordena los hijos de cada carpeta por tamaño descendente (empates por nombre).
- **`child_count`** (add-folder-panel) cabe en el relleno: el nodo sigue midiendo 40 bytes. Lo incrementa `TreeBuilder` al añadir cada hijo; sin él, contar los hijos de una carpeta de 1 M recorría la lista enlazada en 61 ms.
- **Memoria**: 40 bytes por nodo + 8 de `own_bytes` + 4 de `prev_sibling` + el nombre (~15 bytes de media) ⇒ ~340 MB para 5 M de nodos (RNF-3: < 600 MB; 320 MB antes de `prev_sibling`). `Tree::heap_bytes()` devuelve la capacidad reservada de los vectores y es lo que mide `barrendero-cli bench tree`.
- Lectura: `root()`, `node(id)` (`NodeInfo` con nombre, padre, banderas, total, propios, ficheros y carpetas), accesos en O(1) sin recorrer hijos (`total_bytes(id)`, `own_bytes(id)`, `flags(id)`, `parent(id)`, `contains(id)`, `child_count(id)`), `children(id)` (de mayor a menor), `path(id)` (subiendo por los padres), `unreadable()`, `is_complete()`.
- **Restar tras borrar** (RF-DEL-4, add-folder-deletion D1): `remove(id) -> Option<Removed>` desengancha el nodo de la lista de su padre en O(1) (con `prev_sibling`), resta su `total_bytes`, `files` y `dirs` a cada antepasado y recoloca cada antepasado entre sus hermanos para que sigan de mayor a menor (avanza desde donde está: pocos pasos). Marca **solo** el nodo quitado con `DELETED`; `contains(id)` sube por los padres buscando esa bandera (O(profundidad)), y las vistas y los hijos nunca llegan a un nodo quitado porque ya no está enlazado. Rechaza la raíz y los nodos que no existen. Los nodos quitados se quedan en la arena hasta cerrar el análisis: compactarla cambiaría los `NodeId` que tiene la UI. `bench view` mide quitar el último de 1 M de hermanos (< 0,001 ms; 63 ms con la lista simple) y una carpeta profunda.
- **Injertar tras un borrado parcial** (RF-DEL-7, add-folder-deletion D2): `replace_contents(id, &fresh)` sustituye lo que hay dentro de la carpeta `id` por `fresh`, un análisis nuevo de su ruta: quita sus hijos antiguos, añade al final de la arena los nodos de `fresh` (con índices mayores que su padre, así que la invariante de orden se mantiene), toma sus «Otros ficheros» y sus carpetas sin permiso, y aplica la diferencia a los antepasados. `id` conserva su `NodeId`. Las protegidas no se recalculan: dentro de un nodo no protegido nada puede estarlo, porque todo antepasado de una ruta protegida lo está.
- **Restaurar tras deshacer** (RF-DEL-6, add-undo-delete D3): `restore(id, &unreadable)` es el inverso de `remove`. Los nodos quitados nunca salen de la arena y solo la cima del subárbol lleva `DELETED`, así que basta con quitar esa bandera, volver a enlazarlo entre sus hermanos (de mayor a menor) y sumar sus bytes, ficheros y carpetas a los antepasados: O(profundidad + hermanos), sin reanalizar. Vuelve a listar las carpetas sin permiso que `remove` olvidó (las devuelve `delete::apply`). `None` si `id` no es la cima de algo quitado o si su padre no está en el árbol. Una prueba comprueba que `remove` + `restore` deja el árbol igual salvo `generation`.
- **Buscar por ruta** (add-empty-trash): `find_path(path)` es el inverso de `path(id)` (desde la raíz, nombre a nombre; `None` si no está o se quitó). Lo usa vaciar la Papelera para encontrar su carpeta en el árbol y volver a leer solo esa.
- **`generation`** sube con cada `remove`, `replace_contents` y `restore`; las vistas, los hijos y el resumen la llevan y la UI descarta lo calculado antes.
- **Vistas recortadas**: ver «Vistas recortadas (`view`)» más abajo.
- **Clasificación `kind`**: ver el apartado siguiente. No está en `Node` (RNF-3: un byte más serían 8 por alineación) y se calcula al leer.

#### Clasificación `kind` (`crates/barrendero-core/src/kind/`)

Seis tipos (`Kind`: `sys`, `docs`, `cache`, `dev`, `media`, `apps`, el sufijo de los tokens `kind.*`) asignados con **reglas fijas** de ruta, nombre y extensión, sin leer el disco (RF-EXP-3). Las reglas son constantes en `kind/rules.rs`; no son editables por el usuario.

- **Precedencia**: el tipo de un nodo es el de la primera regla que lo describe a él: ruta exacta → nombre → sufijo → extensión (solo ficheros). Si ninguna, **hereda** el de su carpeta. La raíz analizada sin regla es **Sistema** si es la raíz de la unidad de arranque y **Documentos** en cualquier otro caso (discos externos, USB, red).
- Comparación **sin distinguir mayúsculas** en los dos SO (APFS y NTFS lo son por defecto). Las reglas de un SO se pueden aplicar en el otro (`Classifier::new(Os::Windows, …)` en el Mac), así se prueban las dos tablas en cualquier máquina.
- `~` es la carpeta personal (`std::env::home_dir()`); sin ella no se aplican esas reglas. Las rutas de Windows son de la unidad del sistema (`%SystemDrive%`, `C:` en las pruebas); en otra unidad solo valen las reglas por nombre, sufijo y extensión.
- **API incremental**: `Classifier::root(raíz)` da el contexto de la raíz (aplicando las reglas desde la cima del volumen) y `Classifier::child(&ctx, nombre, es_fichero)` el de un hijo; `KindCtx` lleva el tipo y la posición en la tabla de rutas conocidas, así que bajar por el árbol no reconstruye rutas. `Classifier::of_path(raíz, ruta)` aplica `child` componente a componente (lo usa el avance del análisis). `Classifier::for_scan(raíz, es_arranque)` crea el de un análisis en esta máquina.

| Tipo | macOS (ruta exacta) | Windows 11 (ruta exacta) | Ambos SO |
|---|---|---|---|
| Sistema | `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin`, `/opt`, `/cores` | `C:\Windows`, `C:\ProgramData`, `C:\$Recycle.Bin`, `C:\Recovery`, `C:\System Volume Information` | ficheros `pagefile.sys`, `swapfile.sys`, `hiberfil.sys`, `sleepimage` |
| Aplicaciones | `/Applications`, `~/Applications` | `C:\Program Files`, `C:\Program Files (x86)`, `~\AppData\Local\Programs` | sufijo `.app`; ficheros `.dmg`, `.pkg`, `.iso`, `.msi`, `.exe`, `.appx`, `.msix` |
| Documentos | `/Users`, `~/Documents`, `~/Desktop`, `~/Downloads`, `~/Library/Mobile Documents`, `~/Library/CloudStorage` | `C:\Users`, `~\Documents`, `~\Desktop`, `~\Downloads`, `~\OneDrive` | — |
| Cachés | `~/Library`, `~/Library/Caches`, `/Library/Caches`, `/private/var/folders` | `~\AppData`, `C:\Windows\Temp`; nombre `AppData` (de cualquier usuario) | nombres `Caches`, `Cache`, `.cache`, `Temp`, `tmp` |
| Desarrollo | `~/Library/Developer`, `~/Development`, `~/Developer`, `~/Library/Containers/com.docker.docker`, `~/Library/Android`, `~/Library/pnpm`, `/Library/Developer`, `~/go`, `~/AndroidStudioProjects` | `~\source`, `~\AppData\Local\Docker`, `~\go`, `~\Development`, `~\scoop`, `~\AndroidStudioProjects` | nombres `node_modules`, `.git`, `DerivedData`, `.gradle`, `.m2`, `.cargo`, `.rustup`, `.npm`, `npm-cache`, `.nuget`, `.docker`, `.pyenv`, `.venv`, `venv`, `.colima`, `.nvm`, `.android`, `.vscode`; `target` solo dentro de algo que ya es Desarrollo; ficheros `Docker.raw`, `.vhdx`, `.vmdk`, `.qcow2` |
| Multimedia | `~/Movies`, `~/Music`, `~/Pictures` | `~\Videos`, `~\Music`, `~\Pictures`; nombres `SteamLibrary` y `XboxGames` en cualquier unidad | sufijos `.photoslibrary`, `.fcpbundle`, `.musiclibrary`; ficheros `.mov`, `.mp4`, `.mkv`, `.avi`, `.m4v`, `.wmv`, `.webm`, `.mpg`, `.mp3`, `.wav`, `.flac`, `.aiff`, `.m4a`, `.aac`, `.heic`, `.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, `.psd`, `.raw`, `.cr3`, `.arw`, `.nef`, `.dng` |

- Las reglas solo cambian el color: ninguna influye en el borrado ni en las rutas protegidas.

#### Vistas recortadas (`crates/barrendero-core/src/view.rs`)

La UI nunca recibe el árbol entero (ADR-4): pide vistas de un foco con N niveles (RF-EXP-1).

```rust
pub struct ViewRequest { pub focus: NodeId, pub depth: u8 /* 2..=5 */, pub min_fraction: f64 /* 0,003..=1 */ }
pub fn view(tree: &Tree, classifier: &Classifier, request: &ViewRequest) -> Result<View, ViewError>

pub struct View { generation: u64, focus: NodeId, ancestors: Vec<Crumb /* id, name */>, nodes: Vec<ViewNode> }
pub struct ViewNode {
    id: Option<NodeId>,      // None: «Otros ficheros»
    parent: Option<u32>,     // índice en `nodes` del bloque de arriba; None en el foco
    level: u8,               // 0 = foco
    offset: f64, width: f64, // relativos al foco, en [0, 1]
    name: String,            // vacío en «Otros ficheros»: la UI lo nombra en su idioma
    bytes: u64, kind: Kind,
    is_file: bool, has_children: bool, unreadable: bool, other: bool,
}
pub enum ViewError { Depth, Fraction, NotAFolder, NoSuchNode }
```

- **Algoritmo**: el tipo del foco sale de subir a la raíz y bajar aplicando `Classifier::child` (O(profundidad)); de paso se guardan los `ancestors` para las migas. Después, **por niveles**, cada carpeta coloca a sus hijos a partir de su `offset`, de mayor a menor, contiguos; como ya están ordenados, en cuanto uno queda por debajo de `min_fraction` se deja de colocar (todos los demás son menores). «Otros ficheros» (`own_bytes`) entra en su posición por tamaño, con `other: true`, sin id ni nombre y con el tipo de su carpeta. Lo omitido deja su hueco al final de la carpeta: no se reparte entre los visibles.
- **Orden de `nodes`**: por nivel y, dentro del nivel, por `offset` (el icicle busca el bloque bajo el puntero con una búsqueda binaria por fila). El primero es el foco, con `offset` 0 y `width` 1.
- **Cota**: con `min_fraction ≥ 0,003` cada nivel tiene como mucho 333 bloques: con 5 niveles, 1 + 4 × 333 = **1.333 bloques** (< 1.400, `MAX_BLOCKS`), tenga el árbol los nodos que tenga.
- **Rechazos**: profundidad fuera de 2..=5, fracción fuera de 0,003..=1 (o NaN), foco que no existe o que es un fichero. Sin textos: la app los convierte en códigos (§5.1).
- **Coste**: O(bloques visibles + ancestros), sin recorrer los hijos omitidos gracias a `own_bytes`. `has_children` mira solo el primer hijo. Medido con `bench view` (§7): microsegundos también con una carpeta de 1 M de hijos.

#### Hijos de una carpeta (`crates/barrendero-core/src/children.rs`, add-folder-panel)

La lista del panel no sale de la vista, que omite lo que mide menos de 0,003 del foco: una carpeta con 2.000 hijos pequeños no tendría filas.

```rust
pub struct ChildrenRequest { node: NodeId, limit: u32 }   // limit en 1..=1000 (MAX_LIMIT)
pub struct FolderChildren {
    generation: u64, node: NodeId,
    items: Vec<ChildEntry>,   // los `limit` mayores, de mayor a menor (empates por nombre)
    total: u32,               // hijos directos (carpetas y ficheros grandes)
    rest_count: u32, rest_bytes: u64,   // lo que queda fuera por el límite
    loose_bytes: u64,         // «Otros ficheros»
}
pub struct ChildEntry { id, name, bytes, kind, is_file, has_children, unreadable }
pub enum ChildrenError { Limit, NotAFolder, NoSuchNode }
```

- Como los hijos ya están ordenados, `children_by_size` toma los `limit` primeros: O(limit). `total` es `child_count` y `rest_bytes` sale de `total_bytes − own_bytes − mostrados`, sin recorrer el resto. `kind` y `has_children` son los mismos que el bloque de ese hijo en una vista (lo comprueban las pruebas). Medido con `bench view` (§7).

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

Rutas que Barrendero nunca borra (RF-PRT-1) y guarda del borrado (RF-PRT-2), en `crates/barrendero-core/src/protected/` (`add-protected-paths`).

- **Reglas fijas en el código** (`rules.rs`), no en `rules/protected.toml`: son una red de seguridad, no una preferencia. Tres formas:
  - `Subtree`, la carpeta y todo lo que contiene: `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin`, `/dev`; `C:\Windows`, `C:\Program Files`, `C:\Program Files (x86)`, `C:\ProgramData` (con `C:` = la unidad del sistema); la carpeta de la app.
  - `Itself`, la carpeta en sí: `/Applications`, `/Volumes`, `/Users`, `C:\Users`, la carpeta personal y sus carpetas estándar (`~/Library`, Escritorio, Documentos…, `AppData` con `Local`, `LocalLow` y `Roaming`) y las ubicaciones reales de las carpetas estándar.
  - `Children`, cada hijo directo en sí: `/Users/*`, `C:\Users\*`.
  - Por volumen, relativas a la raíz de cada unidad: `.Spotlight-V100`, `.fseventsd`, `.DocumentRevisions-V100`, `.Trashes` (macOS) y `System Volume Information`, `$Recycle.Bin` (Windows) con su contenido; `pagefile.sys`, `hiberfil.sys`, `swapfile.sys` en sí.
  - Además, **toda carpeta que contiene una regla está protegida** (`Protection::Contains`), y la raíz de cada unidad también.
- **Entradas** (`ProtectedInputs`): carpeta personal, carpetas estándar donde estén de verdad, unidad del sistema y carpeta de la app (el `.app` en macOS; la carpeta del ejecutable en Windows y en desarrollo, `app_dir_of`). `src-tauri` las toma del `PathResolver` de Tauri, que en Windows usa las *Known Folders* (sigue a OneDrive); la CLI, de `ProtectedInputs::from_env()`. Las reglas de macOS y de Windows se prueban en cualquier máquina.
- **Normalización** (`normalize`): componentes en minúsculas y NFC (`unicode-normalization`), sin `.` ni `..` (que no sube de la raíz de la unidad); en Windows sin `\\?\` ni `\\?\UNC\` y con `/` como `\`; en macOS sin el firmlink `/System/Volumes/Data` (antes de comparar, para que `/System/Volumes/Data/Users/…` no caiga dentro de `/System`) y con `/etc`, `/var` y `/tmp` bajo `/private`. Las reglas se guardan en un trie de esos componentes.
- **Por ruta** (`Protector::check`): `None` o el motivo (`Itself`, `Inside(regla)`, `Contains(regla)`). Puro: no lee el disco.
- **Guarda** (`Protector::guard`): `check` de la ruta tal cual, de `canonicalize(carpeta)` + nombre si su carpeta existe, y de `canonicalize(ruta)` si la ruta existe y no es un enlace (en Windows las *junctions* cuentan como enlace). Así se resuelven los enlaces del camino, las *junctions* y los nombres cortos 8.3 en cualquier posición (`C:\PROGRA~1`), pero nunca se sigue un enlace que se va a borrar: borrarlo no toca su destino. Rechaza con `ProtectedError { path, protection }`. **El borrado (2.3a, §4.5) la llama al comprobar toda la petición y otra vez antes de cada ruta**, aunque la UI ya lo impida.
- **Por nodo** (`ProtectedNodes`): al terminar un análisis (completo o parcial), `src-tauri` resuelve las reglas contra el árbol una vez, bajando solo por las ramas que nombran las reglas (comparando nombres ASCII sin crear copias). Guarda dos conjuntos de `NodeId` (`itself` y `subtree`; la raíz analizada siempre en `itself`), así que saber si un nodo lo está cuesta O(profundidad), y `view` y `children_by_size` lo heredan bajando, O(1) por bloque. Una prueba compara, en cada nodo de árboles de macOS y de Windows, la marca por nodo con `check` de su ruta. `bench view` mide el peor caso sintético (carpeta personal con 1 M de hijos, objetivo < 250 ms): 81 ms en el MacBook y 132 ms en pc-juegos; la vista sigue en microsegundos. Con un disco real solo se recorren unas decenas de carpetas.
- La CLI lo expone en `barrendero-cli protected <ruta>…` (motivo y respuesta de la guarda).

### 4.5 `delete`

Borrado de carpetas y ficheros grandes del árbol analizado (`crates/barrendero-core/src/delete/`, `add-folder-deletion`). La app y `barrendero-cli delete-demo` siguen el mismo camino:

1. **Plan** (`delete::plan`): comprueba **toda** la petición antes de tocar nada y la rechaza entera (`PlanError`) si está vacía (`empty`), si un nodo no existe o ya se quitó (`noSuchNode`), si él o una carpeta de encima tiene un nombre que no era Unicode válido (`unreadableName`: la ruta del árbol no sería la real) o si está protegido, por la marca del árbol (`ProtectedNodes`, que incluye la raíz analizada) o por la guarda sobre su ruta real (`Protector::guard`) (`protected` con su `Protection`). Quita los nodos que están dentro de otro de la petición. Un rechazo significa que la UI está desincronizada: lo seguro es no tocar nada.
2. **Ejecución** (`delete::execute`), elemento a elemento y con avance: la guarda **otra vez** justo antes de cada uno (por si la ruta cambió desde el plan); si ya no está en el disco, `gone`; si es de otro tipo que en el análisis (una carpeta que ahora es un fichero o un enlace), `failed { changed }`; si no, la Papelera o el borrado definitivo.
   - **Papelera** (`TrashBin`; `SystemTrash` en `delete/sys/`, el tercer sitio del núcleo con `unsafe`): en macOS `NSFileManager.trashItemAtURL:resultingItemURL:error:` vía `objc2-foundation` (sin `unsafe`), que devuelve la ruta en la Papelera; en Windows, `IFileOperation` con `FOF_ALLOWUNDO | FOFX_RECYCLEONDELETE`, una operación por elemento en un hilo propio con COM en STA, y un `IFileOperationProgressSink` cuyo `PreDeleteItem` cancela si las banderas no traen `TSF_DELETE_RECYCLE_IF_POSSIBLE` y cuyo `PostDeleteItem` da la ruta en la Papelera de reciclaje (`psiNewlyCreated`, `SIGDN_FILESYSPATH`: `C:\$Recycle.Bin\<SID>\$RXXXXXX`; add-undo-delete). Las dos rutas se guardan para deshacer. **El modo Papelera nunca borra definitivamente**: sin Papelera en esa unidad (USB, unidad `subst`, Papelera desactivada, elemento demasiado grande) el elemento falla con `noTrash` sin tocarlo. No se usa el crate `trash`: en Windows borra definitivamente sin avisar cuando no se puede reciclar, y en macOS usa por defecto AppleScript a Finder y no da la ruta resultante. El shell de Windows no acepta rutas `\\?\` (las de `canonicalize`): se les quita el prefijo. Las pruebas usan una Papelera falsa; las de la real llevan `#[ignore]` (`cargo test -p barrendero-core --lib -- --ignored trash`, con `BARRENDERO_NO_TRASH_DIR` apuntando a una unidad sin Papelera para la segunda).
   - **Definitivo** (`remove_permanently`): recorrido propio en vez de `remove_dir_all`, que se para en el primer error. Lista con el `DirSource` del escáner, borra de abajo arriba y sigue tras cada error, contando todos y guardando los 20 primeros (`FailedEntry`: ruta completa y código). Nunca sigue un enlace ni una *junction* (borra el enlace; en Windows con `remove_dir` si es de carpeta), no entra en otro volumen (`otherVolume`; en Windows, un punto de montaje de volumen es un enlace a `\\?\Volume{…}` y se deja) y, en Windows, quita el atributo de solo lectura y reintenta (los ficheros de `.git/objects` lo tienen). Códigos: `inUse` (Windows `ERROR_SHARING_VIOLATION` / `ERROR_LOCK_VIOLATION`, macOS `EBUSY`), `permissionDenied`, `otherVolume`, `failed { detail }` con el mensaje del SO.
3. **Resultado** de cada elemento, decidido por lo que hay en el disco después (D5 de `add-folder-deletion`): si la ruta ya no está, `deleted { bytes }` (aunque la operación diera error); si sigue y es una carpeta, se **reanaliza solo esa carpeta** (`scanner::scan`): si mide menos, `partial { freedBytes, remainingBytes, errorCount, errors }` y su contenido se sustituye en el árbol (`Tree::replace_contents`); si mide lo mismo, `failed { reason }` sin tocar el árbol. Los bytes salen del árbol, no de sumar ficheros, así que cuadran con lo que ve la UI también con hardlinks.
4. **Árbol** (`delete::apply`): `Tree::remove` o `Tree::replace_contents` (§4.2), sin reanalizar el disco (RF-DEL-4).

- **Sesión en la app** (`src-tauri/src/delete.rs`): un borrado a la vez (`alreadyDeleting`); el plan se hace con el cerrojo del análisis, el disco se toca **sin** él (las vistas siguen respondiendo con el árbol anterior) y el árbol se actualiza al final si el análisis sigue abierto. No hay evento `tree://changed`: el informe lleva la nueva `generation` y solo hay una ventana (se reconsiderará con `fs-sync`, 3.4). El espacio libre real lo vuelve a leer la UI del SO (`list_drives`), así que la barra nunca contradice al sistema.
- **Deshacer** (RF-DEL-6, `add-undo-delete`; `delete/undo.rs`):
  - **Registro** (`delete::undo_record`): tras un borrado a la Papelera, cada elemento movido entero con su ruta en la Papelera y las carpetas sin permiso que el árbol olvidó (`delete::apply` las devuelve). No hay registro si el borrado fue definitivo, si no se movió nada, si algún elemento se movió en parte o si el SO no dijo dónde quedó alguno de los movidos (no se deshace a medias por un fallo al informar). Los que ya no estaban (`gone`) no entran: no se movieron.
  - **Restaurar** (`delete::undo`, D1): por elemento, comprobación previa en código puro para dar el motivo exacto (`notInTrash` si ya no está en la Papelera, `parentGone` si su carpeta ya no existe, `occupied` si hay algo en su sitio) y después `TrashBin::restore`, que **nunca sobrescribe**: en macOS `NSFileManager.moveItemAtURL:toURL:error:` (falla con el destino ocupado; no `rename`, que en Unix sustituye un fichero o una carpeta vacía sin avisar); en Windows `MoveFileExW` sin `MOVEFILE_REPLACE_EXISTING` (falla con `ERROR_ALREADY_EXISTS`; tampoco copia a otro volumen) y después se borra el `$I…` hermano del `$R…` (los metadatos de la Papelera de reciclaje; si no se puede, la Papelera lo ignora). Lo que no vuelve se queda en la Papelera, intacto, con su motivo (`UndoFailure`: `occupied`, `notInTrash`, `parentGone`, `inUse`, `permissionDenied`, `failed` con `detail`). No se pasa la guarda de rutas protegidas: no se borra nada, el destino es exactamente la ruta que la guarda aceptó al borrar y la UI no puede elegirla.
  - **Árbol** (`delete::apply_undo`): `Tree::restore` (§4.2) de cada restaurado, sin reanalizar.
  - **Validez** (D4): la app guarda solo el registro del **último** borrado a la Papelera del análisis abierto, con la `generation` del árbol tras aplicarlo; cualquier otro cambio del árbol, otro borrado, cerrar el análisis o sustituirlo lo invalida. Ver `undo_delete` en §5.1. `barrendero-cli delete-demo --mode trash --undo` lo demuestra con la Papelera real en su carpeta temporal, con un elemento cuyo sitio ocupa una carpeta nueva (se queda en la Papelera).
- **Contabilidad de la Papelera** (RF-DEL-9, `add-folder-deletion`): lo movido a la Papelera se resta del árbol pero se acumula, por unidad y mientras la app está abierta, en `DeleteState` de la app (y lo restaurado al deshacer se resta, add-undo-delete); llega a la UI como `trashedBytes` en el informe del borrado y en `TreeSummary` (también en un análisis nuevo de la misma unidad), y la UI lo muestra como segmento propio (2.3b). Lo eliminado definitivamente no cuenta.
- **Vaciar Papelera** (RF-DEL-10, add-empty-trash; `delete/trash_bin.rs`). La UI nunca da una ruta: solo la unidad.
  - **Dónde** (`trash_location`, con `TrashEnv`: SO, carpeta personal y `uid`, que da `getuid` en `delete/sys/macos.rs`): en macOS, una carpeta cuyo contenido es la Papelera, `~/.Trash` en el volumen de arranque (con la carpeta personal como ancla de volumen, porque la raíz `/` es otro volumen APFS) y `<montaje>/.Trashes/<uid>` en los demás; en Windows, la Papelera de reciclaje de la raíz de la unidad. Las unidades de red (y las extraíbles en Windows) no tienen Papelera.
  - **¿Es de verdad la Papelera?** (`check_folder` / `judge_trash_dir`, pura y probada con datos sintéticos): una carpeta real, no un enlace (ni ella ni la carpeta que la contiene, `.Trashes` o la personal), en el mismo volumen (`st_dev`) que su ancla y del usuario (`st_uid`). Si no existe, la Papelera está vacía; si no se puede leer, `noAccess`; si no se fía, no se mide ni se vacía. La guarda de rutas protegidas no se usa aquí: rechazaría todo lo de `.Trashes` y `$Recycle.Bin`, que es justo lo que se vacía; borrar desde el árbol algo dentro de ellas sigue rechazado.
  - **Tamaño** (`TrashState`: `available` con `totalBytes` e `items`, `noAccess` o `noTrash`): en macOS, `measure_folder` con el motor de análisis (tamaño en disco, cada hardlink una vez, sin cruzar volúmenes) y los elementos de primer nivel sin contar `.DS_Store`; `~/.Trash` sin «Acceso total al disco» da `noAccess` (TCC: se puede hacer `stat`, no listarla). En Windows, `SHQueryRecycleBinW(raíz)`, que da el tamaño **lógico** y el número de elementos; un error (unidad `subst`, Papelera desactivada) es `noTrash`.
  - **Vaciado**: en macOS, `empty_folder` borra cada entrada de primer nivel con `remove_permanently` (un enlace se borra como enlace, no entra en otro volumen) y deja la carpeta; lo que no se puede borrar se informa como en un borrado parcial (los 20 primeros errores con su ruta y su código). En Windows, `SHEmptyRecycleBinW(raíz, SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND)` tras nuestra confirmación, midiendo antes y después: el shell no dice qué elemento falló, así que lo que queda es un error sin ruta propia. Sin AppleScript a Finder: vacía las papeleras de todas las unidades y pide permiso de Automatización (decisión del usuario, 2026-11-26).
  - `DriveTrashes` (`state`, `empty`, `tree_folder`) es la Papelera de cada unidad: `SystemTrashes` en la app y una falsa en las pruebas de la app. `barrendero-cli trash <unidad>` dice dónde está, si se fía de ella y su estado, sin vaciar nunca. La prueba real es `#[ignore]` y solo actúa sobre la unidad de `BARRENDERO_EMPTY_TRASH_DRIVE` (una imagen de disco o un VHD creados para la prueba; nunca la de arranque).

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

### 4.8 `cache` — análisis guardados (add-scan-cache)

El último análisis de cada unidad, para abrirlo sin recorrer el disco (RF-CCH-1).

- **Formato** (`cache/format.rs`): `BZSCAN\0\0`, versión del formato (`u32`, hoy 1), longitud de la cabecera, cabecera `postcard(SavedMeta)` (clave del volumen, ruta analizada, `scanned_at` en ms, completo, totales de la raíz, número de nodos y longitud del cuerpo) y cuerpo `zstd` (nivel 3) con los nodos en **preorden** desde la raíz, cada uno `postcard(SavedNode)`: cuántos nodos atrás está su padre, nombre, banderas (`FILE`, `UNREADABLE`, `LOSSY_NAME`), y bytes y ficheros sueltos propios. Los subárboles quitados por un borrado no se escriben (guardar compacta) y no se guardan totales.
- **Leer reconstruye** el árbol con `TreeBuilder` (`add_saved`, `set_saved_root`) y `finish`, que vuelve a sumar los totales, `child_count`, `prev_sibling` y el orden de los hijos. Un fichero dañado o manipulado puede dar un árbol falso, pero nunca uno incoherente. La validación es local: padre anterior al nodo y no un fichero, nombre sin el separador del SO ni NUL y que no sea `.` / `..` (`\` solo es separador en Windows: en macOS es un carácter normal, como en `~/Library/Logs/OneDrive/ListSync\Business1`), banderas conocidas, ficheros grandes con un fichero, sin desbordar, el número de nodos y el cuerpo exactos, y los totales reconstruidos iguales a los de la cabecera. Otra versión del formato se trata como «sin análisis» (se reanaliza, no se migra); el resto, como dañado. Se reconstruye bajo el punto de montaje actual, aunque se analizara en otro.
- **Almacén** (`cache/store.rs`, `ScanStore`): `<app_data_dir>/scans/<fnv1a-64 de la clave>.bzscan`, con `app_data_dir` = `~/Library/Application Support/com.barrendero.desktop` y `%APPDATA%\com.barrendero.desktop` (el identificador de la app). Escritura atómica: `.bzscan.tmp-<pid>`, `sync_all` y `rename` (si falla, el anterior sigue). Listar lee solo cabeceras, comprueba que cada fichero es el de su clave (colisiones) y borra los temporales que dejó otro proceso. Un fichero dañado se borra: es de la app.
- **Qué análisis es de qué unidad**: `cache::for_drives` por `volume_key` (§4.1). Un USB que pasa de `E:` a `F:` encuentra el suyo; otro disco montado en `/Volumes/Untitled` no recibe el del anterior.
- **Rendimiento** (`barrendero-cli bench cache`, 5 M de nodos, MacBook): codificar 0,16 s, comprimir y escribir 0,20 s, 94 MB (19 bytes por nodo), abrir 0,48 s.
- Los nombres de las carpetas quedan en el disco del usuario, como en el propio disco; nunca salen del equipo (RNF-6).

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
| `get_tree_summary` | `scan_id` | `TreeSummary` (`root`, `rootPath`, `complete`, `bytes`, `files`, `dirs`, `unreadable`, `generation`, desde add-folder-deletion, `trashedBytes`: lo movido a la Papelera desde esa unidad mientras la app está abierta, y desde add-scan-cache, `scannedAt`: cuándo terminó el análisis, en ms, también si se reabrió desde el guardado) |
| `get_view` | `scan_id`, `focus`, `depth` (2–5), `min_fraction` (`Fraction`, ≥ 0,003) | `View` (`generation`, `focus`, `ancestors`: `Crumb[]` con `id` y `name` de la raíz al foco, y `nodes`: `ViewNode[]` plano por nivel y posición, con `id` o `null` en «Otros ficheros», `parent`, `level`, `offset`, `width`, `name`, `bytes`, `kind`, `isFile`, `hasChildren`, `unreadable`, `protected` (siempre `false` en «Otros ficheros», 2.1), `other`; ver §4.2) |
| `get_node` | `scan_id`, `node` | `NodeDetail` (`id`, `name`, `path` completa, `bytes`, `files`, `dirs`, `kind`, `isFile`, `unreadable`, `protected`; §4.4) |
| `list_saved_scans` | — | `SavedScan[]` (`driveId`, `scannedAt` en ms, `complete`): el análisis guardado de cada unidad montada que tiene uno, por su volumen. Solo lee cabeceras (add-scan-cache) |
| `open_saved_scan` | `drive_id` | `scan_id`: abre el análisis guardado en lugar del abierto, sin recorrer el disco, con el tipo de cada carpeta y las protegidas de las reglas actuales. Rechaza sin cambiar nada con `OpenSavedScanError`: `noSavedScan` (tampoco si es de otra versión del formato), `driveGone`, `alreadyRunning` o `damaged` (y borra el fichero) |
| `get_children` | `scan_id`, `node`, `limit` (1–1.000) | `FolderChildren` (`generation`, `node`, `items`: `ChildEntry[]` con `id`, `name`, `bytes`, `kind`, `isFile`, `hasChildren`, `unreadable`, `protected`; `total`, `restCount`, `restBytes`, `looseBytes`; ver §4.2). Rechaza con `TreeError` (`invalidLimit` además de los de `get_view`) |
| `delete_nodes` | `scan_id`, `nodes: NodeId[]`, `mode` (`"trash"` \| `"permanent"`, sin valor por defecto), `on_progress: Channel<DeleteProgress>` (`done`, `total`, `bytes` tras cada elemento) | `DeleteReport` (`mode`, `generation`: la del árbol tras borrar o `null` si el análisis se cerró entretanto, `freedBytes`, `trashedBytes` de la unidad, `undoId`: el identificador para `undo_delete` o `null` si no se puede deshacer (definitivo, nada movido, algo movido en parte o sin ubicación en la Papelera; add-undo-delete) e `items`: `DeletedItem[]` con `node`, `name`, `path` y `outcome`: `{ status: "deleted" \| "gone", bytes }`, `{ status: "partial", freedBytes, remainingBytes, errorCount, errors: { path, reason }[] }` o `{ status: "failed", reason }`, con `reason` un `DeleteFailure`: `noTrash`, `changed`, `inUse`, `permissionDenied`, `otherVolume`, `protected` con su `Protection` o `failed` con `detail`). Rechaza la petición entera, sin tocar nada, con `DeleteError`: `scanNotOpen`, `alreadyDeleting`, `empty`, `noSuchNode` / `unreadableName` con `node`, `protected` con `node` y `protection`, o `failed` con `detail` si el borrado se detuvo por un fallo inesperado (§4.5, add-folder-deletion) |
| `undo_delete` | `scan_id`, `undo_id` (el `undoId` del informe de `delete_nodes`) | `UndoReport` (`generation`: la del árbol tras deshacer o `null` si el análisis se cerró entretanto, `restoredBytes`, `trashedBytes` de la unidad tras restar lo restaurado e `items`: `UndoneItem[]` con `node`, `name`, `path` y `outcome`: `{ status: "restored", bytes }` o `{ status: "failed", reason }`, con `reason` un `UndoFailure`: `occupied`, `notInTrash`, `parentGone`, `inUse`, `permissionDenied` o `failed` con `detail`). Solo el último borrado a la Papelera del análisis abierto, una vez y mientras el árbol no cambie; nunca sobrescribe ni borra. Rechaza sin tocar nada con `UndoError`: `scanNotOpen`, `alreadyDeleting` (deshacer cuenta como un borrado: nunca a la vez que otro), `nothingToUndo`, o `failed` con `detail` si se detuvo por un fallo inesperado (§4.5, add-undo-delete) |
| `get_trash_info` | `drive_id` | `TrashInfo` (`driveId`, `state`: `{ status: "available", totalBytes, items }`, `{ status: "noAccess" }` (macOS sin «Acceso total al disco») o `{ status: "noTrash" }`, y `movedBytes`: lo movido por Barrendero en la sesión, nunca más que el total conocido: si el usuario la vació por fuera, baja). Rechaza con `EmptyTrashError` `notADrive` si la unidad no está en la lista, o `failed` si no se pueden listar (§4.5, add-empty-trash) |
| `empty_trash` | `drive_id`, `scan_id` (o `null`) | `EmptyTrashReport` (`freedBytes`, `remainingBytes`: lo que queda en la Papelera, `errorCount`, `errors`: los 20 primeros `FailedEntry` (en Windows, sin ruta propia), `trashedBytes`: lo movido por Barrendero que sigue en ella, y `generation`: la del árbol tras actualizar la carpeta de la Papelera, o `null` si el análisis no está abierto o no la contiene). Vacía solo lo que hay dentro de la Papelera de esa unidad; cuenta como un borrado (nunca a la vez que `delete_nodes` o `undo_delete`); anula el `undoId` de un borrado desde esa unidad; si el análisis abierto contiene la carpeta de la Papelera, vuelve a leer solo esa carpeta (`Tree::find_path` + `replace_contents`), sin reanalizar el resto. No emite `drives://changed`: la UI vuelve a leer el espacio y la Papelera. Rechaza sin tocar nada con `EmptyTrashError`: `notADrive`, `noTrash`, `noAccess`, `notATrash`, `alreadyDeleting` o `failed` con `detail` (§4.5, add-empty-trash) |
| `open_trash` | `drive_id` | — (abre la Papelera de la unidad en Finder, `~/.Trash` aunque Barrendero no la pueda leer, o la Papelera de reciclaje con `explorer.exe shell:RecycleBinFolder`). Solo se ofrece sin acceso. Rechaza con `EmptyTrashError` `notADrive`, `noTrash` o `failed` (add-empty-trash, D5) |
| `copy_path` | `scan_id`, `node` | — (copia la ruta completa al portapapeles del sistema). Rechaza con `ActionError` |
| `reveal_in_file_manager` | `scan_id`, `node` | — (abre Finder o el Explorador de archivos con el elemento seleccionado). Rechaza con `ActionError` (`pathGone` si ya no existe) |
| `get_suggestions` | — | `Suggestion[]` |
| `explain_node` | `node` | `Explanation` (solo con IA activada) |
| `check_permissions` / `open_permission_settings` / `relaunch_elevated` | — | — |

Eventos: `drives://changed`, `scan://stale` y, más adelante, `tree://changed` (add-folder-deletion no lo añade: el informe de `delete_nodes` lleva la nueva `generation` y solo hay una ventana; se reconsiderará con `fs-sync`, 3.4).

- **Análisis** (`src-tauri/src/scan.rs`, sin lógica de recorrido): un análisis a la vez, en un hilo propio. `ScanEvent` llega por el canal de ese análisis con una etiqueta `kind`: un `started` (`scanId`, `root`, `usedBytes`: el usado que informó el SO al empezar, base del porcentaje), varios `progress` (`bytes`, `files`, `dirs`, `currentPath`, `elapsedMs`, `largest` con `path`, `bytes` y `kind` de cada carpeta, `newUnreadable`, `unreadable`; el último con los totales del árbol), y uno solo de `finished` (`complete`, totales, `elapsedMs`) o `failed` (`reason`: `notFound`, `unreadable` o `unmounted`, y `message` técnico). El árbol del último análisis terminado queda en `Mutex<ScanState>` hasta `close_scan` o el siguiente análisis, junto con su **clasificador** (`Classifier::for_scan(raíz, isBoot)` de la unidad, creado al empezar: la raíz de «Macintosh HD» o `C:\` es Sistema, la de un disco externo, Documentos), que también da el `kind` de las carpetas de `largest` con `Classifier::of_path`.
- **Análisis guardados** (`src-tauri/src/saved.rs`, add-scan-cache): un `Saver` con un hilo propio y un hueco para el último trabajo (`Mutex` + `Condvar`): cada trabajo nuevo sustituye al que espera, así que varios borrados seguidos se guardan una vez. `ScanState::save` **codifica** el árbol con el cerrojo de `ScanState` tomado (lee el árbol; 0,16 s con 5 M de nodos) y el hilo **comprime y escribe** sin él. Se guarda al terminar un análisis con árbol (completo o parcial; uno fallido, desmontado o descartado no sustituye al guardado) y tras cada cambio del árbol en `delete.rs` (borrar, deshacer, volver a leer la Papelera tras vaciarla), si la `generation` cambió desde lo último guardado. `Open` guarda `volume_key` y `scanned_at`; un análisis reabierto conserva los del fichero y empieza en la `generation` 0 sin nada que deshacer. El `Saver` y su `ScanStore` se crean en `setup` con `app_data_dir()`; sin directorio de datos no se guarda nada.
- **Lectura del árbol**: `get_tree_summary`, `get_view` y `get_node` toman el cerrojo de `ScanState`, buscan el árbol de `scan_id` y llaman a funciones puras (`tree_summary`, `view`, `node_detail` sobre `&ScanState`, probadas sin Tauri). Rechazan con un **`TreeError`**, un código como `StartScanError`: `{ code: "scanNotOpen" }` si el análisis está en curso, se cerró o fue sustituido; `"noSuchNode"` si el id no está en el árbol; `"invalidDepth"`, `"invalidFraction"` y `"notAFolder"` para una vista mal pedida. Con `scan_id`, una pantalla que sobrevive a un cierre o a otro análisis recibe un rechazo en lugar de datos de otro árbol.
- **Acciones sobre rutas** (add-folder-panel): `reveal_in_file_manager` y `copy_path` reciben solo `scan_id` y `node`; la ruta la construye el backend con `Tree::path`, así que la webview no puede pedir una ruta arbitraria. `reveal_in_file_manager` comprueba antes que la ruta exista (`symlink_metadata`; si no, `pathGone`) y usa la función `reveal_item_in_dir` de `tauri-plugin-opener` (en macOS, `NSWorkspace.activateFileViewerSelectingURLs`; en Windows, `SHOpenFolderAndSelectItems`), que no necesita registrar el plugin. `copy_path` escribe con `tauri-plugin-clipboard-manager` (registrado, usado solo desde Rust). Ninguno añade permisos a la capacidad de la ventana, que sigue con `core:default`. Son comandos síncronos, para que AppKit corra en el hilo principal. Rechazan con un **`ActionError`**: `scanNotOpen`, `noSuchNode`, `pathGone` o `failed` con `detail` (el mensaje del SO, sin traducir). No modifican el disco.
- **Rutas protegidas** (add-protected-paths): `start_scan` construye un `Protector` con las carpetas que da el `PathResolver` de Tauri (`home_dir`, `desktop_dir`, `document_dir`, `download_dir`, `picture_dir`, `audio_dir`, `video_dir`, `public_dir`) y la carpeta de la app, y lo guarda en el análisis; al terminar, `ScanState::finish` resuelve `ProtectedNodes` contra el árbol y lo guarda junto al árbol y al `Classifier`. `get_view`, `get_children` y `get_node` devuelven la marca `protected` (§4.4).
- **Unidad desmontada**: el hilo que sondea las unidades cada 5 s comprueba también si la del análisis en curso sigue en la lista; si no, lo para, descarta el árbol y el canal recibe `failed` con `unmounted` (< 7 s: 5 s de intervalo + 2 s de límite del sondeo). Durante el análisis no se consulta la raíz, porque en una unidad de red caída podría bloquearse; solo al terminar el recorrido se comprueba que la raíz sigue existiendo, porque al arrancar una unidad sus carpetas desaparecen y el recorrido puede acabar antes de la siguiente vuelta del sondeo.
- `drives://changed` lleva la lista completa (`Drive[]`). Lo emite un hilo de `src-tauri` que sondea `list_drives()` cada 5 s, la primera vez siempre y después solo si la lista cambia (altas, bajas o espacio). Se declara con `tauri_specta::Event` (`#[tauri_specta(event_name = "drives://changed")]`), así que está en `bindings.ts` como `events.drivesChanged`.
- **Tamaños en bytes**: viajan como `number` (exacto hasta 2⁵³ bytes, 9 PB). Los campos `u64` llevan `#[specta(type = specta_typescript::Number)]`, porque `u64` se exportaría como `bigint` y `f64` como `number | null`; también los `f64` de las vistas (`offset`, `width`). Un argumento no admite el atributo, así que `min_fraction` es `Fraction`, un `f64` envuelto que se exporta como `number`. `NodeId` viaja como `number`.
- Un comando que devuelve `Result<T, E>` se genera como una promesa de `T` que se rechaza con `E`. Los errores que la UI explica al usuario son códigos tipados (`StartScanError`, `TreeError`), nunca textos en un idioma; `String` solo para detalles técnicos del SO (`list_drives`).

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
- **Carrito de borrado** (2.2, add-deletion-cart): `lib/explore/cart.ts`, puro e inmutable. Cada marca (`Mark`) guarda su nodo, nombre, tamaño, tipo y la cadena de antepasados (`chain`) que ya da la vista (`chainOfChild` para una fila: la raíz hasta el foco; `chainOfBlock` para un bloque: además, la cadena de `parent` dentro de la vista), así que «¿está dentro de una marcada?» (`coveringMark`), «marcar una carpeta desmarca a sus descendientes» (`toggle`), el total y los bloques rayados (`markedBlocks`) se calculan sin pedir nada al backend. `markReason` da por qué no se puede marcar algo: protegido (la marca `protected` del backend), «Otros ficheros» o dentro de una marcada; `toggle` no cambia nada en esos casos aunque la UI ya los deshabilite. `Explorer` (`state.svelte.ts`) guarda el carrito (`cart`, `toggleMark`, `unmark`, `isMarked`, `markedBytes`) mientras el análisis está abierto; `ids(cart)` es lo que recibirá `delete_nodes` (2.3a) desde el diálogo de 2.3b. La pantalla marca desde la casilla de `FolderRow` (fuera de la `option`, sin tabulación), el menú y Espacio (`keys.ts` y `list-keys.ts` dan `{ type: 'mark' }`; si no se puede, anuncia el motivo por una región viva propia). La barra «Para borrar» (`CartBar`) es una fila propia de la pantalla bajo las dos columnas, siempre visible (vacía, con la ayuda para marcar, para que la lista no cambie de alto); mide sus chips con una copia oculta y `fitCount` (`cart-bar.ts`) decide cuántos caben antes de «+N». El icicle raya los bloques marcados con líneas de `accent` a 135° recortadas al bloque (`icicle.stripe`), sin `createPattern`, para que la prueba con el contexto que graba las llamadas las vea.
- **Borrado** (2.3b, add-deletion-dialog): `lib/explore/deletion.ts`, puro, con los pasos del diálogo (`DeletionState`: `closed`, `confirm`, `deleting`, `result`, `rejected`) y lo que se hace con un informe: `afterReport` (sin fallos se cierra con un aviso; con fallos, resultado), `noTrashOffer` (lo que falló por no tener Papelera, en modo Papelera), `remainingCart` (solo sigue marcado lo que falló entero), `jumpTarget` (el foco pasa al antepasado más cercano que sigue existiendo; dentro de un elemento borrado en parte, a ese elemento) y `keptSelection`, más los textos del resultado (`resultRows`, `resultSummary`) y del rechazo (`rejectionText`). `Explorer` lo usa: `openReview` pide `get_node` de cada marca para mostrar su ruta completa (la marca no la guarda; una que ya no existe sale del carrito con un aviso); `confirm` llama a `deleteNodes` con `ids` y el modo elegido, sigue el avance y, con la `generation` del informe, vuelve a pedir el resumen (bytes en Papelera), la unidad (espacio del sistema), la vista y los hijos del nuevo foco, **sin reanalizar**; el icicle anima solo hacia la vista nueva. Un rechazo (`DeleteError`) no cambia nada. ⌘⌫ (macOS) y Supr (Windows) abren la confirmación igual que «Revisar y borrar…» (`keyAction` y `listKey` ignoran Retroceso con ⌘). El diálogo es un único `Dialog` (bloqueado con `locked` mientras se borra; `contentKey` recoloca el foco al cambiar de paso; `returnFocus` para cuando quien lo abrió ya no está) con `DeletePathList`, `RadioGroup`, `ProgressBar` y `DeleteResult`. La barra de la unidad gana «En Papelera» (`trashedBytes`), y «En uso» lo excluye.
- **Deshacer** (2.4, add-undo-delete): `canUndo` (aviso de un borrado a la Papelera sin fallos con `undoId`), `afterUndo`, `undoFailureNotice` y `undoRejectionNotice` en `lib/explore/deletion.ts`. `Explorer.undo(undoId)` llama a `undoDelete` una vez a la vez (`undoing`, que también impide abrir la confirmación) y vuelve a pedir el resumen, la unidad y la vista del **mismo** foco (solo crecen sus antepasados), sin tocar el carrito. La pantalla guarda el `undoId` en el aviso, que entonces no se cierra solo; «Deshacer» es un `Button` `inverse` denso con `loading`, y si tenía el foco, al desaparecer el foco pasa a la selección.
- **Vaciar la Papelera** (2.5, add-empty-trash): `lib/explore/trash.ts`, puro: `trashShown` (el segmento «En Papelera»: el total si se conoce, si no lo movido), `canEmpty` (algo dentro o sin acceso), `emptyRows` (movido, ya estaba, se liberarán; solo lo movido sin acceso), `afterEmpty`, `emptyPartialNotice` y `emptyRejectionNotice`. `Explorer` guarda `trash` (`TrashInfo`, leído al abrir y en cada `refresh` **en segundo plano** (`trashRead`): medir una Papelera grande tarda y ni la carga ni el diálogo de borrar lo esperan; solo cuenta la última lectura pedida) y el diálogo `empty` (`closed`, `confirm` con la Papelera leída al abrirlo, `emptying`); `busy` impide que borrar, deshacer y vaciar se abran o empiecen a la vez. `emptyTrash()` vacía, vuelve a pedir resumen, unidad, Papelera y vista del mismo foco; `openTrash()` la abre en el gestor de archivos sin acceso. `openEmpty()` sí espera a una lectura nueva, con «Vaciar Papelera…» ocupado (`openingEmpty`) mientras tanto. La pantalla pone «Vaciar Papelera…» en la barra de la unidad (con márgenes negativos, para no cambiar el alto de la fila) y en el aviso tras la Papelera (que con él no se cierra solo).
- **Pantalla Analizando** (`routes/scan/[id]`, 1.3): llama a `startScan` al abrirse y reduce cada `ScanEvent` a un estado puro (`lib/scan/progress.ts`: `starting → running → stopping → finished | failed`). El porcentaje, la velocidad (ventana de 5 s) y la estimación se calculan en la UI con el usado que llega en `started`. «Cancelar» y «Explorar resultados parciales» llaman a `cancelScan` y esperan el `finished`; «Cancelar» después cierra el análisis (`closeScan`). Al lector de pantalla solo se le anuncian las decenas del porcentaje y los cambios de fase. Las barras de «Lo más grande» usan el color `kind.*` que trae cada carpeta (1.4a). Al terminar (o con «Explorar resultados parciales») guarda la hora del análisis en `sessionStorage` (`lib/explore/scan-time.ts`, para «Analizado hace…») y abre el Explorador.
- **Pantalla Explorador** (`routes/explore/[scanId]`, 1.4b): todo sale del árbol que guarda el backend para `scanId` (sigue funcionando tras recargar la ventana en la app real). El estado vive en `lib/explore/state.svelte.ts` (`Explorer`: resumen, unidad, vista, foco, hijos del foco y selección como nodo desde 1.5 (índice de la vista en 1.4b); descarta una vista que llega después de pedir otra o calculada con una `generation` anterior) y la lógica de textos en `lib/explore/texts.ts`, pura y con el diccionario como argumento: nombre de la raíz como la unidad, migas, ruta completa de un bloque (con `ancestors` y la cadena de `parent` de la vista, sin pedir `get_node`), tarjeta de selección («78,0 % del disco · Sistema»), etiqueta accesible de cada bloque y «Analizado hace…». La unidad es la de `listDrives` cuyo `mountPoint` coincide con `rootPath`; si ya no está, se nombra por la ruta y no hay barra. Profundidad fija en 4 (`DEPTH`) y fracción mínima 0,003. `TreeError` → «No hay ningún análisis abierto» (`scanNotOpen`) o el texto de su código.
- **Panel de hijos** (1.5, add-folder-panel): cada cambio de foco pide a la vez `get_view` y `get_children(scan_id, foco, 200)` y descarta las dos respuestas si ya se pidió otro foco o vienen de una `generation` anterior. La **selección es un nodo** (`{ node }` o `{ otherOf }` para «Otros ficheros»), compartida por el icicle y la lista: `blockOf` da su bloque en la vista (o ninguno, si el hijo es demasiado pequeño) y `selectionOfBlock` lo contrario; el icicle sigue recibiendo un índice. `lib/explore/panel.ts` (puro) construye las filas (los hijos y «Otros ficheros» entre ellos por tamaño), «N elementos», el pie «y N más · tamaño», la tarjeta de una fila sin bloque (ruta del foco + nombre) y el destino del menú (en «Otros ficheros», su carpeta). `lib/explore/list-keys.ts`: ↑/↓, Inicio, Fin, Intro y Retroceso de la lista, con tabindex itinerante (una fila con `tabindex=0`). La lista es un `listbox` de `FolderRow` con scroll propio: la pantalla mide `100dvh`, la columna derecha no pasa del alto que queda y la lista se encoge (mínimo tres filas), así que una ventana maximizada no tiene scroll de página. Fuera de la raíz, la cabecera del panel tiene «Subir a …» (`explorer.up()`).
- **Protegidas** (2.1, add-protected-paths): la UI no decide nada; lee `protected` de la vista, los hijos y el detalle. Las filas protegidas llevan el candado de `FolderRow` (`lockLabel`), la tarjeta de selección la línea «Protegida: no se puede borrar desde Barrendero», y la etiqueta accesible de bloques y filas termina en «, protegida» («, protegido» para un fichero; `itemLabel` en `texts.ts`). Impedir marcarlas llega con 2.2.
- **Menú contextual y avisos** (1.5): un único `ContextMenu` en la pantalla, colocado en coordenadas de la pantalla y reflejado si no cabe; lo abren el icicle (`oncontextmenu` con el puntero, o con Mayús+F10 / tecla de menú en la esquina inferior izquierda del bloque) y las filas. Al cerrarse devuelve el foco al bloque o fila de origen. «Mostrar en Finder / el Explorador» se elige por la ruta analizada (`C:\…` → Windows). Las acciones llaman a `revealInFileManager` o `copyPath` con el nodo; el resultado se cuenta en un `Toast` abajo a la izquierda: «Ruta copiada» con la ruta (se va solo, `motion.toast`), o un error que se queda hasta cerrarlo («Ya no está en el disco», «Esa carpeta no está en el análisis» o «No se pudo completar la acción» con el detalle del SO); `scanNotOpen` lleva al estado «No hay ningún análisis abierto».
- **Icicle** (`lib/viz/icicle`, 1.4b; lógica pura probada con vitest y un componente fino `Icicle.svelte`):
  1. La pantalla pide `get_view(scan_id, focus, 4, 0.003)`; las posiciones llegan relativas al foco.
  2. `layout.ts`: de la vista a bloques en px (`icicle.row-*`, `icicle.gap`), con etiqueta si el bloque mide ≥ `icicle.label-min` (64 px) y relleno si mide ≥ `icicle.pad-min`.
  3. `tween.ts`: anima de la vista anterior a la nueva (`motion.resize`, 450 ms, `cubic-bezier(.2,.8,.2,1)`; 0 ms con «reducir movimiento»). Las dos vistas se relacionan por un bloque común (el foco nuevo en la vieja al entrar; el viejo en la nueva al subir): los bloques comunes se mueven, los que solo están en una aparecen o se desvanecen con esa misma transformación; sin bloque común, fundido.
  4. `draw.ts`: Canvas 2D con `devicePixelRatio`, todo desde `tokens.ts` (color `kind.*`, «Otros ficheros» con `opacity.other`, borde interior de fichero, anillo `focus.ring` del seleccionado, icono de fichero de Lucide como `Path2D`, «↑ » en el foco si no es la raíz, nombres recortados con «…» midiendo con `measureText` y caché). Espera a `document.fonts.ready`.
  5. `hit.ts`: bloque bajo el puntero por fila y búsqueda binaria por `x` (para el tooltip y el resaltado).
  6. **Capa accesible**: un `<button>` transparente por bloque encima del Canvas, con `aria-label` («Fichero entrevista-completa.mov, 12,1 GB»), `aria-current` en el seleccionado y **tabindex itinerante** (un único punto de Tab). `keys.ts`: ←/→ en la fila, ↓ primer hijo, ↑ el de arriba, Intro entra en carpetas con algo dentro, Retroceso sube. Los clics van a los mismos botones: fila superior → subir; carpeta con hijos → entrar; fichero, «Otros ficheros» o carpeta vacía → seleccionar. Una región `aria-live` anuncia «Mostrando <carpeta>».
  7. **Tooltip** (`Tooltip`, `placeTooltip`): nombre, tamaño y ruta recortada por el centro, debajo del bloque (sin taparlo) y reflejado si no cabe; se oculta al salir, al hacer clic y con Esc.
  8. **Menú contextual** (RF-EXP-9, 1.5): menú propio en HTML (`ContextMenu`, no el nativo) para compartir diseño y lógica entre el icicle y la lista; se abre con clic derecho, `Shift+F10` o la tecla de menú (la capa accesible avisa con `oncontextmenu` e ignora el `contextmenu` que algunos navegadores lanzan detrás de la tecla). Nunca borra. Desde 2.2, su primera entrada es «Marcar para borrar» / «Quitar de «Para borrar»» con el atajo «Espacio», deshabilitada con el motivo (`MenuItem.detail`, en una línea bajo el texto y en el nombre accesible) cuando no se puede marcar.
- **Treemap** (hito 4): segundo componente en `lib/viz/treemap` que consume el mismo `get_view` y los mismos stores; el selector Icicle / Treemap solo cambia el componente que dibuja.
- **Componentes base** (`lib/components`): presentacionales, sin IPC ni estado de dominio. Reciben textos ya formateados y avisan con callbacks; las pantallas componen sobre ellos y ponen los datos. Solo usan tokens (`var(--bz-*)`), algo que comprueba `no-hardcoded-values.test.ts`. Iconos con `@lucide/svelte` a través de `Icon`.
- **Backend simulado**: `lib/ipc` define la interfaz `Backend` con dos implementaciones, `tauri.ts` (sobre `bindings.ts`) y `mock.ts` (datos de `fixtures/`: unidades con `?drives=`; análisis simulados con `?scan=`, `&at=` y `&stop=`, que cumplen el mismo contrato de `ScanEvent` que el backend real; y árboles de ejemplo en `fixtures/trees/` para `getTreeSummary`, `getView`, `getNode` y `getChildren`, que `mock-tree.ts` convierte en una arena en preorden y recorta con el mismo algoritmo, la misma cota y los mismos códigos de rechazo que el núcleo, comprobado con las mismas propiedades en vitest. Al terminar o parar un análisis simulado se le asocia `macos` o `windows` según la unidad, o el de `?tree=`; el tipo de cada bloque y las rutas protegidas vienen del fixture (`"protected": "self" | "tree"`; la raíz siempre), el mock no duplica las reglas. `?tree=huge` es un árbol de 2 M de carpetas generado en código con semilla fija (`mock-huge.ts`, en arrays tipados: `MockTree` lee los nodos a través de un `NodeStore`) para medir RNF-2 en el navegador, y `&load=<ms>` retrasa el resumen para ver el estado de carga del Explorador. `revealInFileManager` y `copyPath` construyen la ruta como el backend y la anotan en `window.__barrenderoMockActions` (las pruebas la leen); `&gone=<nombre>` hace que rechacen con `pathGone` para ese nombre. `deleteNodes` (2.3a) simula fallos con `deleteFails` / `deletePartial` de los fixtures y el avance con `&deleteDelay=<ms>`; desde 2.3b, `&protect=<nombre>` rechaza la petición entera con `protected` (la guarda del backend), `undoDelete` deshace el último borrado a la Papelera (`&undoFail=occupied|notInTrash|parentGone` deja el último elemento en la Papelera con ese motivo; `&undoFail=nothing` rechaza con `nothingToUndo`; add-undo-delete), la Papelera de cada unidad (vacía por defecto; con `&trashBefore`, 6,8 GB en Macintosh HD y 4,1 GB en `C:` que ya estaban; `&trash=noAccess|noTrash|fail|partial` para sus estados; add-empty-trash) y `listDrives` suma al espacio libre lo eliminado definitivamente. Ver `ui/fixtures/README.md`). Se usa Tauri si existe `window.__TAURI_INTERNALS__`; si no, el mock. `VITE_BACKEND=mock` fuerza el mock incluso dentro de Tauri. Permite desarrollar y probar la UI en el navegador sin Tauri (ver [04-diseno-ui.md](04-diseno-ui.md)).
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
| Core unitario | `cargo test` | Árbol: agregados, orden de hijos, rutas, banderas. Clasificación por tipo con las reglas de macOS y de Windows en cualquier máquina (carpetas conocidas, nombres en cualquier sitio, mayúsculas, herencia, raíz de arranque frente a unidad externa, extensiones, `target` solo bajo Desarrollo). Vistas: raíz con 4 niveles, hermanos contiguos, rechazos, 2.000 hijos iguales omitidos, «Otros ficheros» por tamaño, ficheros grandes, carpetas sin permiso, cadena de ancestros y `generation`. Hijos de una carpeta (1.5): orden por tamaño y nombre, corte en el límite con el resto y su suma, ficheros sueltos, carpeta vacía, rechazos, `child_count` de cada nodo y mismos `kind` / `has_children` que la vista. Análisis con un `DirSource` falso que simula ambos SO: agregados, umbral de ficheros grandes, volúmenes, firmlinks, enlaces, hardlinks (incluido `WinSxS`), carpetas sin permiso, avance (tiempo, carpetas más grandes que no encogen y coinciden con el árbol al final, cada carpeta sin permiso una sola vez) y cancelación. Selección de las carpetas más grandes (subcarpeta en lugar de su carpeta, orden, empates). Idioma: elección a partir de listas sintéticas de idiomas preferidos (variantes regionales, primero disponible, inglés por defecto). Unidades: filtrado, clasificación, orden y límite de tiempo con fuentes falsas. Protegidas (2.1): reglas de macOS y de Windows en cualquier máquina, las tres formas y los antepasados, normalización (mayúsculas, separadores, `..`, NFC / NFD, `\\?\`, firmlink, alias), guarda solo en directorios `tempfile` (ruta protegida rechazada, a través de un enlace de su carpeta, el enlace en sí aceptado) y, en Windows, el nombre corto `C:\PROGRA~1` rechazado (solo se consulta, no se toca), misma respuesta por nodo y por ruta en todos los nodos, y la marca en vistas e hijos. Borrado (add-folder-deletion): `remove` (antepasados, orden de hermanos, `DELETED`, `generation`, `unreadable`), `restore` como inverso exacto (add-undo-delete) y `replace_contents` (`NodeId` conservado, injerto, nodos injertados nunca protegidos); vista e hijos tras borrar; el plan (petición vacía, nodos inexistentes o quitados, raíz, protegida con las reglas de Windows en cualquier máquina, a través de un enlace, nombres no Unicode, nodos dentro de otro); el definitivo **solo en `tempfile`** (carpeta y fichero, enlace simbólico y *junction* sin tocar su destino, solo lectura en Windows, sin permiso en macOS, fichero en uso en Windows); cada fila de la tabla de resultados con una Papelera falsa (borrado, error tras irse, `noTrash` sin tocar nada, `gone`, `changed`, parcial que reanaliza, nada borrado), la guarda repetida con un enlace puesto tras el plan, el avance y los códigos serializados. Deshacer (add-undo-delete), con la Papelera falsa y **solo en `tempfile`**: todo vuelve al disco y al árbol igual que antes; sin registro en definitivo, con un elemento sin ubicación o con uno parcial; los `gone` fuera del registro; el sitio ocupado por un fichero, una carpeta vacía o un enlace no se toca y el elemento sigue en la Papelera; `notInTrash`, `parentGone` y errores del SO; carpetas sin permiso listadas de nuevo; una petición rechazada por una ruta protegida no mueve nada ni deja registro. Papelera de una unidad (add-empty-trash), **solo en `tempfile`**: dónde está en cada SO (con datos sintéticos de los dos), cuándo se fía de ella (con datos sintéticos), medirla (tamaño en disco, hardlink una vez, `.DS_Store` no cuenta, sin permiso → `noAccess`), vaciarla dejando la carpeta, un enlace dentro borrado como enlace, una Papelera enlazada a una carpeta «protegida» o con `.Trashes` enlazada, de otro usuario o que es un fichero rechazada sin tocar nada, y un fichero sin permiso informado. A mano (`#[ignore]`): la Papelera real (mover y restaurar un fichero y una carpeta, y no pisar el sitio ocupado), una unidad sin Papelera (`BARRENDERO_NO_TRASH_DIR`) y medir y vaciar la Papelera de la unidad de `BARRENDERO_EMPTY_TRASH_DRIVE` (una imagen de disco o un VHD de prueba; nunca la de arranque). Análisis guardados (add-scan-cache): ida y vuelta con tamaños, banderas, nombres con pérdida, parcial y otra ruta raíz; tras `remove` y `restore`; truncado en cada byte, otra versión y ficheros forjados (padre fuera de rango, nombre con `/` o `..`, bandera desconocida, hijo de un fichero, totales que no cuadran, desbordamiento) sin pánico; almacén en `tempfile` (sustituir, escritura interrumpida o fallida que deja el anterior, colisión de nombre, temporales huérfanos); qué análisis es de qué unidad; y la clave del volumen |
| App | `cargo test -p barrendero` | Sesión de análisis (`scan.rs`): un análisis a la vez, cancelar uno terminado, cerrar, unidad que no está o no responde (como códigos `StartScanError`), unidad desmontada; y el análisis de una carpeta `tempfile` por la misma función que el comando, con un canal de prueba (`started`, avance monótono, un único mensaje final con los totales). Lectura del árbol de una carpeta `tempfile` analizada: resumen con los totales de `finished`, vista de la raíz, detalle con la ruta completa, `scanNotOpen` tras cerrar, con un análisis sustituido y con uno en curso, `noSuchNode`, `invalidDepth`, `invalidFraction` y `notAFolder`, y `TreeError` serializado como `{ code }`; el último avance con el `kind` de cada carpeta. Hijos (`get_children`) e `invalidLimit`; rutas construidas desde el árbol (y con `\` en Windows); `pathGone` tras borrar una carpeta **dentro del `tempfile`** del análisis; `ActionError` serializado como `{ code }`. Marca `protected` en el detalle, la vista y los hijos de un árbol de Windows leído con las reglas de Windows (2.1). `BARRENDERO_LANG` en depuración. Sesión de borrado (`delete.rs`, add-folder-deletion) en `tempfile` con una Papelera falsa: informe y árbol tras borrar, `trashedBytes` que suma por unidad, no cuenta lo definitivo y sigue en un análisis nuevo de la misma unidad, protegida (la raíz) que rechaza la petición sin tocar nada, `noSuchNode` / `empty` / `scanNotOpen`, tres avances antes del informe y, con la Papelera falsa detenida a mitad, `alreadyDeleting`, una vista que responde con el árbol anterior y el análisis cerrado durante el borrado; `DeleteError` serializado como `{ code, … }`. `bindings_are_up_to_date`. Papelera de la unidad (add-empty-trash), con una Papelera de unidad falsa en `tempfile` que usa el código real del núcleo: lo que ya estaba más lo movido, lo vaciado por fuera deja de contar, vaciar libera todo, pone a cero lo movido, anula deshacer y vuelve a leer solo la carpeta de la Papelera en el árbol, sin análisis abierto no toca el árbol, unidad que no está en la lista, Papelera enlazada a una carpeta «protegida» rechazada sin tocar nada, vaciar y borrar o deshacer nunca a la vez, y los códigos y `TrashInfo` en JSON. Análisis guardados (`saved.rs`, add-scan-cache) en `tempfile`: se guarda al terminar y el parcial lo sustituye, uno fallido no; varios cambios seguidos dejan el último; un guardado que falla no para la app; listar por volumen; abrir sustituye al abierto y conserva la fecha; `alreadyRunning`, `noSavedScan`, `driveGone` y `damaged` (que borra el fichero); y, desde un análisis reabierto, una ruta protegida rechazada en el backend sin tocar nada y una carpeta borrada por fuera que da `gone` y se guarda |
| Core integración | `cargo test` (`crates/*/tests/`) + `tempfile` | `list_drives()` y `barrendero-cli drives` contra las unidades reales de la máquina (solo lectura). `scan()` contra carpetas temporales reales: tamaño en disco, fichero disperso (macOS), hardlinks, enlace simbólico, carpeta sin permiso (macOS), nombre no Unicode (Windows), contenido y fechas intactos; y contra la carpeta del propio crate (solo lectura). `barrendero-cli scan` (con el tipo de cada carpeta: `node_modules` es Desarrollo), `bench tree` y `bench view`. Fichero comprimido NTFS con `compact /c`: `#[ignore]`, a mano en Windows (`-- --ignored`) |
| Core propiedades | `proptest` | Árboles y sistemas de ficheros aleatorios: cada nodo suma exactamente lo insertado bajo él, «total = propios + Σ hijos» y cada fichero con hardlinks contado una vez. Vistas de árboles aleatorios con foco, profundidad (2–5) y fracción (≥ 0,003) aleatorios: foco en el nivel 0 con ancho 1, cada bloque dentro de su padre, hermanos contiguos de mayor a menor, ningún ancho bajo la fracción, ≤ 1.400 bloques, orden por nivel y posición, y anchos de los hijos más lo omitido igual al ancho del padre. Y, desde add-folder-deletion, tras cualquier secuencia de `remove` y `replace_contents`: cada carpeta suma sus propios más sus hijos (bytes y carpetas), hijos de mayor a menor y enlazados en los dos sentidos, `child_count`, carpetas sin permiso vivas, y las vistas cumplen sus invariantes con la nueva `generation` |
| Rendimiento UI | Playwright (`e2e/perf.test.ts`) | RNF-2 en el navegador: con `?tree=huge` (2 M de carpetas), entrar y subir 20 veces; mediana del dibujo de un fotograma < 16 ms y de la vista nueva < 100 ms. La página solo anota los tiempos si la prueba crea `window.__barrenderoIcicleStats` |
| Rendimiento | `barrendero-cli bench` (a mano, en `--release`) | `bench scan`: árbol sintético de 1 M de ficheros en un directorio temporal, que se borra al terminar (RNF-1). `bench tree`: árbol de 5 M de nodos en memoria (RNF-3). `bench view`: el árbol de `bench tree` más una carpeta de 1 M de hijos, el tiempo de resolver las protegidas con esa carpeta como carpeta personal (< 250 ms, 2.1), mediana de 50 vistas de profundidad 5 en la raíz, a media profundidad y en esa carpeta (RNF-2: < 16 ms), y de 50 listas de sus 200 hijos mayores (< 100 ms, add-folder-panel). Desde add-folder-deletion, mediana de `Tree::remove` del hijo menor de la carpeta de 1 M (el último de la lista) y de carpetas profundas (< 16 ms; < 0,001 ms en el MacBook con `prev_sibling`, 63 ms sin él) y vistas tras esos borrados. `bench cache` (add-scan-cache): el árbol de `bench tree` codificado, comprimido y escrito en un directorio temporal, y abierto de nuevo (< 1 s y < 3 s). `criterion` no se ha añadido: la mediana basta para un objetivo de 16 ms |
| UI unitario | `vitest` | Icicle (1.4b): bloques en px dentro de su padre, etiquetas solo a partir del ancho mínimo, búsqueda por fila igual a una lineal, transiciones que empiezan en la vista anterior y acaban en la nueva al entrar, al subir y sin bloque común, curva de `motion.resize`, teclas, dibujo sobre un contexto que graba las llamadas. Explorador: rutas de macOS y Windows, migas, tarjeta de selección, «Analizado hace…», estado (cargar, entrar, subir, descartar vistas viejas, `scanNotOpen`). Panel (1.5): filas, «Otros ficheros» por tamaño, contador y pie en los dos idiomas, tarjeta de una fila sin bloque, destino del menú, teclado de la lista, selección compartida; mock de `getChildren` con las mismas propiedades que el núcleo y acciones con sus rechazos; `placeMenu` y `nextEnabled`. Árbol `huge`: 2 M de carpetas en < 3 s y el contrato de vistas. Carrito (2.2): marcar y desmarcar, orden de marcado, descendientes, protegidas de macOS y Windows, «Otros ficheros», cadenas de filas y bloques frente al árbol real, bloques rayados, «ninguna marca dentro de otra» tras 500 `toggle` aleatorios, estado que sobrevive a la navegación, filas marcadas o heredadas, etiquetas «, marcada» en los dos idiomas, Espacio en `keyAction` y `listKey`, rayado sobre el contexto que graba y `fitCount`. Borrado (2.3b): `deletion.test.ts` (pasos, oferta sin Papelera, carrito tras borrar, salto del foco y la selección, textos del resultado y de los rechazos en los dos idiomas) y el flujo de `Explorer` contra el mock y contra un backend falso que rechaza (`protected`, `alreadyDeleting`, `scanNotOpen`, análisis cerrado durante el borrado), ⌘⌫ que no sube; `&protect=` y el espacio tras el definitivo en el mock. Reducers de estado, segmentos de la barra de uso; textos y formatos en los dos idiomas; diccionarios con las mismas claves; `no-hardcoded-values.test.ts` falla si un componente lleva un color, una longitud en px o una duración escritos a mano, y `no-literal-text.test.ts`, si una pantalla o un componente lleva un texto escrito a mano Papelera de la unidad (add-empty-trash, `trash.test.ts` y el `Explorer` contra el mock): segmento, cuándo se ofrece vaciar, desglose, avisos en los dos idiomas, cancelar sin pedir nada, sin acceso solo abre, nada se solapa y rechazos sin cambios. |
| UI componentes | Playwright sobre `/catalog` (`vite dev`) | Teclado, foco, `aria-*`, diálogo modal (bloqueado y foco alternativo desde 2.3b; `DeletePathList` y `DeleteResult`), «reducir movimiento» y capturas de la sección «Componentes». En un navegador real y no en jsdom, que no implementa `showModal()` ni `inert` |
| UI visual | Playwright sobre Vite + mock | Capturas por pantalla y estado (regresión visual), con el navegador en `es-ES`. `e2e/explore.test.ts`: estados del Explorador (mesas 3.9–3.18), clic, migas, teclado, tooltip, unidad que ya no está, «Reanalizar» y animación con y sin «reducir movimiento». `e2e/panel.test.ts` (1.5): panel y sus estados (mesas 3.19–3.27), selección compartida, entrar desde la lista, teclado de la lista, menú con clic derecho, Mayús+F10 y tecla de menú, foco devuelto, «Copiar ruta», «Otros ficheros» y ruta que ya no existe. **Ojo**: con el umbral de color por defecto de Playwright (0,2) una superficie oscura sobre el fondo oscuro no cuenta como diferencia, así que las capturas no bastan para detectar que falta un panel: las pruebas comprueban además el contenido. Tampoco detectan cambios pequeños (una línea de ayuda, una leyenda): por debajo del 1 % de píxeles distintos la prueba pasa, y `--update-snapshots` a secas solo reescribe las capturas que fallan; tras cambiar algo visible hay que regenerar con `--update-snapshots=all` y revisar qué capturas cambian. `e2e/cart.test.ts` (2.2): marcar con la casilla (sin entrar), el menú y Espacio en el icicle y la lista, protegidas y «Otros ficheros» no marcables con su motivo, carpeta que absorbe a sus descendientes, barra «Para borrar» con «+N», barra de la unidad, Windows 11 y que nada se borra (mesas 3.33–3.41). `e2e/delete.test.ts` (2.3b): confirmación con rutas y la Papelera elegida, Cancelar y Esc sin borrar, definitivo en peligro, ⌘⌫ y Supr, «borrando» con `&deleteDelay=` sin poder cerrar, aviso y recálculo tras la Papelera y tras el definitivo, «En Papelera», salto al antepasado, resultado con fallos del árbol `edge-cases`, oferta de eliminar definitivamente lo que no cabe en la Papelera, petición rechazada con `&protect=` y Windows 11 (mesas 3.42–3.53). `e2e/undo.test.ts` (2.4): aviso con «Deshacer» que no se cierra solo, deshacer con el árbol, la lista y «En Papelera» de vuelta sin marcar nada, botón ocupado con `&deleteDelay=` y un solo `undo`, fallos con `&undoFail=`, definitivo sin «Deshacer» y Windows 11 (mesas 3.54–3.58). `e2e/empty-trash.test.ts` (2.5): «En Papelera» con lo que ya estaba, «Vaciar Papelera…» en la barra y en el aviso, la confirmación con el desglose y Cancelar sin pedir nada, vaciando sin poder cerrarse, vaciada con el espacio libre, con fallos, rechazada, sin acceso con «Abrir la Papelera», unidad sin Papelera y Windows 11 (mesas 3.4, 3.5, 3.8 y 3.59–3.63). `e2e/saved-scan.test.ts` (3.3): tarjetas con análisis guardado y parcial, abrir con el ratón y con el teclado, abriendo, dañado, la cabecera del Explorador y un análisis recién terminado que se ofrece al volver (mesas 1.6–1.9). `e2e/i18n.test.ts` recorre Unidades, Analizando y el Explorador en inglés (`?lang=en`): textos, `lang`, que no quede español y que nada desborde; y un navegador en alemán sale en inglés |
| Manual por SO | Checklist en cada change | Comprobación real en el MacBook y en el PC con Windows 11 |

> El *WebDriver* de Tauri no funciona en macOS, por eso las pruebas automáticas de UI se hacen en el navegador con el backend simulado.

**Resultados de `bench`** (2026-11-25, `--release`):

| Máquina | `bench scan` (1 M de ficheros, mediana de 3) | `bench tree` (5 M de nodos) | `bench view` (raíz · media profundidad · carpeta de 1 M de hijos) |
|---|---|---|---|
| MacBook (Apple Silicon, APFS) | 4,2 s (238 k ficheros/s) | 320 MB (64 bytes por nodo) | 0,003 ms · 0,006 ms · < 0,001 ms; lista de 200 hijos: 0,001 ms · 0,001 ms · 0,008 ms |
| pc-juegos (Windows 11, NTFS en NVMe) | 0,55 s (1,8 M ficheros/s) | 320 MB (64 bytes por nodo) | 0,002 ms · 0,007 ms · < 0,001 ms (1.4b; en 1.5, 0,003 · 0,006 · 0,000 ms); lista de 200 hijos: 0,001 ms · 0,001 ms · 0,008 ms |

**Resultados de `e2e/perf.test.ts`** (2026-11-25, `vite preview`, Chromium de Playwright, 1440 × 1060): MacBook, 1.170 fotogramas con mediana de 0,6 ms (máximo 2 ms) y 40 vistas con mediana de 0,2 ms (máximo 0,7 ms); pc-juegos (Windows 11), 1.167 fotogramas con mediana de 0,6 ms (máximo 2 ms) y 40 vistas con mediana de 0,2 ms (máximo 0,3 ms). Holgura de más de 20 veces sobre los 16 ms.

`bench tree` medía 280 MB (56 bytes por nodo) hasta 1.4a, que añadió `own_bytes` (§4.2). `bench scan` analiza un árbol recién creado (caché caliente); con la caché fría, el análisis real de `C:\` iba a ~95 k ficheros/s (§4.3), también dentro de RNF-1.

## 8. Construcción y distribución

- **Compilación de desarrollo** (2026-11-25): `src-tauri` se compila solo como `rlib` (`staticlib` y `cdylib` son para iOS y Android, que no son plataformas de Barrendero) y las dependencias se compilan sin información de depuración (`[profile.dev.package."*"] debug = false`; los crates propios la conservan). Cargo no borra las compilaciones antiguas de `target/` (una por combinación de órdenes, opciones y variables como `BARRENDERO_LANG`): llegó a 16,7 GB en el MacBook y a 20,5 GB en pc-juegos, y con estos ajustes una compilación completa (lint, pruebas y app) ocupa unos 2,2 GB y 3,5 GB (los `.pdb` de MSVC). Si vuelve a crecer, `cargo clean`.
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
| Análisis guardado desfasado | Medio | La antigüedad siempre a la vista y «Reanalizar»; borrar pasa por las mismas comprobaciones (`changed`, `gone`, guarda de protegidas). La detección de cambios llega con 3.4 `add-fs-sync` |
| Análisis guardados de unidades que no vuelven | Bajo | Uno por volumen (decenas de MB); hasta que haya Ajustes no se borran |
| Vaciar la Papelera en macOS sin permisos | Medio | Con Acceso total al disco se borra directamente; sin él, `~/.Trash` da `noAccess` y el diálogo ofrece abrir la Papelera en Finder para vaciarla allí (sin AppleScript; add-empty-trash). La guía del permiso llega con 3.2 |
