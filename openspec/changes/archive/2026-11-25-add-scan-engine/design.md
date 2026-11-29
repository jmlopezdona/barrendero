# Design

## Context

- **Núcleo**: `barrendero-core` tiene `app_info()` y el módulo `drives` (1.1). `drives` ya sigue el patrón que se reutiliza aquí: `sys/` traduce lo que dice el SO detrás de un trait (`VolumeSource`), y la lógica pura vive fuera y se prueba con fuentes sintéticas de ambos SO. `unsafe_code = "deny"` en el workspace, con `#![allow(unsafe_code)]` solo en `drives/sys/` y `clippy::undocumented_unsafe_blocks`.
- **Dependencias actuales**: `libc` y `objc2*` (macOS), `windows` 0.62 con `Win32_Storage_FileSystem` (Windows), `serde`, `specta` opcional. No hay `rayon`, `jwalk` ni `tempfile` todavía.
- **CLI**: `barrendero-cli` con `version` y `drives` (`clap`), y pruebas de integración en `crates/barrendero-cli/tests/`.
- **Arquitectura prevista** (`docs/02-arquitectura.md` §4.2–4.3): arena con `Node { parent, first_child, next_sibling, name, own_bytes, total_bytes, files, dirs, kind, flags }`, recorrido con `jwalk`, tamaño con `st_blocks * 512` / `GetCompressedFileSizeW`, `st_dev` para no cruzar volúmenes, `HashSet<(dev, inode)>` para enlaces duros, trait `Scanner` con `ProgressSink` y `AtomicBool`. Este design concreta y corrige parte de eso (D2, D3).
- **Máquinas**: MacBook (Apple Silicon, APFS, `/` = volumen de sistema sellado + volumen `Data` por firmlinks) y el PC con Windows (Windows 11, `C:` y `D:` NTFS en NVMe), accesible por SSH (memoria `verify-tauri-window`).

## Goals / Non-Goals

**Goals:**

- Un único recorrido, independiente del SO, con todo lo que se puede decidir sin el SO (volúmenes, firmlinks, enlaces, umbral, agregados, cancelación) probado con directorios sintéticos en cualquier máquina.
- La parte por SO reducida a «lee un directorio y dame sus entradas con tamaño en disco, identidad y tipo».
- Medir RNF-1 y RNF-3 en las dos máquinas reales antes de dar el motor por bueno.

**Non-Goals:**

- Comandos IPC, eventos y pantalla (1.3). El API público del núcleo se diseña para que 1.3 lo envuelva sin cambiarlo.
- Vistas recortadas, `kind` y `subtract` (1.4 y hito 2): la arena deja sitio para ellos (campos y banderas reservados) pero no los implementa.
- Lectura de la MFT (4.3): solo se deja el trait que permitirá cambiar de recorrido.

## Decisions

### D1 · Spike de rendimiento antes de cerrar D3–D5

Primera tarea, como pide `docs/03-planificacion.md` §4. Se implementa un recorrido mínimo (D2 + D3 sin enlaces duros ni progreso) y `barrendero-cli scan <ruta>` que imprime tiempo, ficheros/s, total y el usado del SO. Se ejecuta sobre `/` y `~` en el MacBook y sobre `C:\` en el PC con Windows (sin elevar), dos veces (caché fría y caliente), y se anota aquí:

- Ficheros/s con `lstat` por entrada en macOS. Si no llega a ~40.000 ficheros/s (1 M en < 30 s con margen), se cambia a `getattrlistbulk` (D3, alternativa).
- En Windows, diferencia entre el tamaño asignado de la enumeración de directorio y `GetCompressedFileSizeW` sobre una muestra (incluido un fichero comprimido con `compact /c`) para decidir D3.
- Coste de cada opción de D5 (enlaces duros en Windows).
- Si la construcción del árbol con un `Mutex` (D4) aparece en el perfil.

Si algún resultado obliga a cambiar el enfoque, se actualizan este design, la spec y `docs/02-arquitectura.md` antes de seguir.

**Resultado del spike (2026-11-25)**, `barrendero-cli scan` en `--release`, recorrido mínimo (sumas atómicas, sin árbol):

| Máquina · ruta | Ficheros / carpetas | Tiempo | Ficheros/s | Total contado | Usado según el SO |
|---|---|---|---|---|---|
| MacBook · `~` | 3,25 M / 466 k | 20,0 s | 163 k | 282,8 GB | — |
| MacBook · `/` (dos pasadas) | 4,51 M / 817 k | 27,3 s y 28,7 s | 157–165 k | 377,5 GB (381,8 GB contando los enlaces duros cada vez) | 380,3 GB |
| PC con Windows · `C:\`, caché fría | 4,32 M / 529 k | 45,4 s | 95 k | 1.593,7 GB | 1.615,5 GB |
| PC con Windows · `C:\`, caché caliente | 4,32 M / 529 k | 7,4 s | 588 k | 1.595,8 GB (1.661,2 GB contando los enlaces duros cada vez) | 1.615,5 GB |

- **macOS**: `lstat` por entrada da ~160 k ficheros/s, cuatro veces lo que pide RNF-1 (≈ 6 s por millón). **Se queda `lstat`**; `getattrlistbulk` no hace falta y `scanner/sys/` no necesita `unsafe` en macOS. En macOS el caché caliente no cambia el tiempo (el coste es la llamada al sistema, no el disco). El total de `/` queda 2,8 GB por debajo del usado, sin superarlo. Los enlaces duros repetidos suman 4,3 GB (36 k ficheros).
- **Windows**: el tamaño asignado de la enumeración de directorio coincide byte a byte con `GetCompressedFileSizeW` en un fichero comprimido con `compact /c` (13.774.848 bytes de 110,2 MB lógicos). **Se usa el `AllocationSize` de la entrada**; el plan B de D3 no hace falta. En frío, ~95 k ficheros/s (≈ 10,5 s por millón), dentro de RNF-1.
- **Enlaces duros en Windows: opción A.** Con todos los ficheros con datos como candidatos (4,05 M de identidades en el `HashSet`, del orden de 80–100 MB durante el análisis) el coste de tiempo no se aprecia (7,4 s frente a 8,8 s sin deduplicar, dentro del ruido) y se descuentan 365 k ficheros repetidos (65 GB, sobre todo `WinSxS`). Sin deduplicar, el total supera el usado del SO (1.661 > 1.615 GB), lo que confirma que la deduplicación es necesaria. La opción B (abrir cada fichero) no se mide: A ya cumple.
- La sesión SSH del PC con Windows tiene nivel de integridad alto (administrador), por eso no hubo carpetas sin permiso. La prueba sin elevar se hace en la comprobación manual (tarea 5.5) con una tarea programada en la sesión de consola.
- **Contención del `Mutex` del árbol (D4)**, medida con el motor completo (árbol, enlaces duros y avance): MacBook `~` 18,9 s (frente a 20,0 s del spike) y `/` 31,9 s para 4,48 M de ficheros (frente a 27–29 s; ~140 k ficheros/s); PC con Windows `C:\` en caliente 6,2–6,5 s (frente a 7,4 s). La diferencia está dentro del ruido o es pequeña y RNF-1 se cumple con margen: **se queda el `Mutex` por carpeta**.
- **Firmlinks**: en el MacBook (macOS 15), `/` y `/System/Volumes/Data` informan **el mismo `st_dev`**, así que la omisión de `/System/Volumes/Data` no puede depender de que sean volúmenes distintos: con la raíz `/`, se omite por ruta siempre que exista. Lo detectó la primera ejecución del motor completo, que contaba `/` dos veces (748,6 GB); corregido, 379,4 GB frente a 380,3 GB usados.
- **Volúmenes en Windows**: la enumeración no dice en qué volumen está cada entrada, y los otros volúmenes solo se alcanzan por puntos de montaje, que son `Link`. Por eso un punto de montaje en una carpeta **no aparece como nodo** (igual que los enlaces simbólicos y las uniones), en lugar del «nodo vacío» que preveía D5. La spec se ajusta.

### D2 · Recorrido propio sobre `rayon`, no `jwalk`

`scanner::walk` reparte un trabajo por carpeta en el *pool* de `rayon` (`rayon::scope` + `spawn`): cada trabajo lee su carpeta con `DirSource::read_dir`, registra sus entradas en el árbol (D4) y lanza un trabajo por cada subcarpeta que debe recorrerse.

```rust
pub trait DirSource: Send + Sync {
    /// Identity of the root (volume id) and how to treat it.
    fn root(&self, path: &Path) -> io::Result<RootInfo>;
    /// Entries of one directory, without following links. Never recurses.
    fn read_dir(&self, path: &Path) -> io::Result<Vec<RawEntry>>;
}

pub struct RawEntry {
    pub name: OsString,
    pub kind: EntryKind,        // Dir | File | Link (symlink, junction, mount point…) | Other
    pub disk_bytes: u64,        // allocated size; 0 for Dir / Link
    pub volume: u64,            // st_dev / volume serial
    pub file_id: Option<u128>,  // inode / FileId, only when it may be a hard link (D5)
}
```

- **Por qué no `jwalk`**: lee con `std::fs::read_dir` y pide los metadatos por separado. En Windows `std` da el tamaño lógico, no el asignado, y en macOS impide pasar a `getattrlistbulk`. Con `DirSource` la parte por SO solo devuelve entradas y todo lo demás (volúmenes, firmlinks, enlaces, umbral) es código puro probado con un `FakeDirSource` en memoria, como `VolumeSource` en `drives`.
- `scanner/sys/` implementa `DirSource` para macOS y Windows; es el segundo sitio del núcleo donde se permite `unsafe` (decisión del usuario), con las mismas reglas que `drives/sys/`. En macOS la primera versión no necesita `unsafe` (D3).
- **Alternativas descartadas**: `jwalk` (ver arriba); `walkdir` + `rayon` a mano (secuencial por carpeta y con el mismo problema de metadatos); un hilo por carpeta sin *pool* (explota con millones de carpetas).

### D3 · Tamaño en disco e identidad por SO

| | macOS | Windows 11 |
|---|---|---|
| Lectura | `std::fs::read_dir` + `symlink_metadata` (`lstat`) por entrada | `GetFileInformationByHandleEx(FileIdExtdDirectoryInfo)` sobre el *handle* de la carpeta (abierto con `FILE_FLAG_BACKUP_SEMANTICS`), que devuelve las entradas por lotes |
| Tamaño en disco | `st_blocks * 512` | `AllocationSize` de la entrada |
| Volumen | `st_dev` | número de serie del volumen (`GetFileInformationByHandle` de la raíz) |
| Identidad | `st_ino` (con `st_nlink > 1`) | `FileId` de 128 bits (D5) |
| Enlaces | `S_IFLNK` → `Link` | `FILE_ATTRIBUTE_REPARSE_POINT` con etiqueta `IO_REPARSE_TAG_SYMLINK` o `IO_REPARSE_TAG_MOUNT_POINT` (uniones y puntos de montaje) → `Link`; las etiquetas de la nube (`IO_REPARSE_TAG_CLOUD*`, OneDrive) y el resto se recorren como carpeta o fichero normal |
| Permiso denegado | `EACCES` / `EPERM` (TCC) | `ERROR_ACCESS_DENIED` |
| Desaparecido | `ENOENT` | `ERROR_FILE_NOT_FOUND` / `ERROR_PATH_NOT_FOUND` |

- Los ficheros de iCloud no descargados tienen `st_blocks = 0` y los de OneDrive solo en línea, `AllocationSize = 0`: no hace falta un caso especial.
- **Riesgo de Windows**: el tamaño de las entradas de directorio de NTFS puede ir retrasado para ficheros que se están escribiendo. El spike (D1) lo compara con `GetCompressedFileSizeW`; si la diferencia es relevante fuera de ficheros abiertos, se usa `GetCompressedFileSizeW` solo para los ficheros comprimidos o dispersos (atributos `FILE_ATTRIBUTE_COMPRESSED` / `SPARSE_FILE`).
- **Alternativa para macOS** (solo si D1 lo pide): `getattrlistbulk` con `ATTR_FILE_ALLOCSIZE`, `ATTR_FILE_LINKCOUNT`, `ATTR_CMN_FILEID` y `ATTR_CMN_DEVID`, que lee entradas y metadatos de una vez. Requiere `unsafe` en `scanner/sys/macos.rs`.

### D4 · Árbol en arena construido en paralelo

```rust
pub struct NodeId(u32);

struct Node {                 // 40 bytes
    parent: u32,              // u32::MAX en la raíz
    first_child: u32,         // u32::MAX = sin hijos
    next_sibling: u32,
    name_start: u32,          // offset en `names`
    name_len: u16,
    flags: Flags,             // FILE, UNREADABLE, LOSSY_NAME (bits libres para PROTECTED, DELETED…)
    files: u32,
    dirs: u32,
    total_bytes: u64,
}

pub struct Tree {
    nodes: Vec<Node>,
    names: String,            // nombres en UTF-8 (con pérdida si no son válidos; D7)
    root_path: PathBuf,
    complete: bool,           // false si se canceló
    generation: u64,
}
```

- **Invariante de orden**: un hijo siempre tiene un índice mayor que su padre, porque se inserta después de él. Al terminar, **una sola pasada en orden inverso** suma `total_bytes`, `files` y `dirs` de cada nodo en su padre (O(n)), y otra ordena los hijos de cada carpeta por tamaño descendente (lo usan la CLI y, en 1.4, las vistas).
- **Construcción**: los trabajos de D2 comparten un `Mutex<TreeBuilder>` que se toma **una vez por carpeta** para insertar sus subcarpetas y ficheros grandes y sumar sus ficheros sueltos. Leer una carpeta (llamadas al SO) cuesta decenas de µs; insertar sus entradas, menos de uno, así que la contención es baja. Si D1 muestra lo contrario, se pasa a árboles locales por hilo que se fusionan al final, como preveía `docs/02-arquitectura.md` §4.3.
- **Memoria**: 40 bytes por nodo + nombre (~15 bytes de media) ⇒ ~275 MB para 5 M de nodos, por debajo de RNF-3 (600 MB) con margen para el `Vec` sobredimensionado. `Tree::heap_bytes()` devuelve la capacidad reservada de `nodes` y `names` y es lo que mide el bench (sin `unsafe` ni dependencias para leer la memoria del proceso).
- **«Otros ficheros» derivado** (cambio respecto a `docs/02-arquitectura.md`, que tenía `own_bytes`): con él, `Node` mide 48 bytes por alineación. Sin él, 40. `Tree::node()` lo calcula como `total − Σ hijos` recorriendo los hijos, que es lo que hará igualmente quien lo pida (vistas, panel). Durante la construcción, `total_bytes` acumula los ficheros sueltos y `finish()` suma después los hijos.
- `kind` se deja para 1.4 (necesita las reglas de ruta y la leyenda). Los demás campos de `docs/02-arquitectura.md` §4.2 se mantienen.
- **API pública** (lectura): `root()`, `node(id) -> NodeInfo` (nombre, tamaños, contadores, banderas), `children(id)` (iterador ordenado), `path(id)` (subiendo por los padres), `len()`, `is_complete()`, `unreadable() -> &[NodeId]`.
- **Alternativas descartadas**: un `Vec<Node>` con hijos en `Vec<NodeId>` por nodo (24 bytes y una reserva por carpeta: más memoria y fragmentación); `HashMap<PathBuf, …>` (inviable con millones de rutas).

### D5 · Volúmenes, firmlinks y enlaces duros

- **Volúmenes**: se guarda el volumen de la raíz y solo se entra en carpetas del mismo volumen. Las carpetas de otro volumen se omiten (macOS: `/Volumes/*`, `/dev`, que el usuario no espera ver como carpetas de `Macintosh HD`). `Link` (enlace simbólico, unión, punto de montaje de Windows) nunca se sigue, no cuenta tamaño y no es un nodo (resultado del spike, D1).
- **Firmlinks (macOS)**: si la raíz es `/` y existe `/System/Volumes/Data`, la ruta `/System/Volumes/Data` se omite y, si su volumen es distinto del de `/`, se añade a los volúmenes permitidos `{ dev(/), dev(/System/Volumes/Data) }` (en macOS 15 los dos informan el mismo `st_dev`; ver D1). Así se entra en `/Users`, `/Applications`, `/private`… por sus firmlinks y el volumen de datos se cuenta una vez. El resto de `/System/Volumes/*` (`VM`, `Preboot`…) son otros volúmenes y quedan fuera. Lo que solo es accesible bajo `/System/Volumes/Data` y no tiene firmlink (p. ej. `.Spotlight-V100`, `.fseventsd`) no se cuenta; el spike mide cuánto es.
- **Enlaces duros**: `Mutex<HashSet<u128>>` de identidades ya contadas, consultado solo para ficheros que pueden tener más de un enlace. El primer trabajo que inserta la identidad cuenta el fichero; los demás lo ignoran (por eso «la primera ubicación» depende del orden de recorrido y la spec no fija cuál).
  - **macOS**: solo ficheros con `st_nlink > 1`, que son pocos.
  - **Windows**: la enumeración de directorio no da el nº de enlaces. Opciones, a decidir con los datos del spike (D1):
    - **A** (preferida): guardar el `FileId` de **todos** los ficheros ≥ 1 bloque. Coste: ~16–32 bytes por fichero en el `HashSet` durante el análisis (≈ 32–64 MB para 2 M de ficheros), que se libera al terminar.
    - **B**: abrir cada fichero para leer `NumberOfLinks`. Exacto pero probablemente incompatible con RNF-1.
    - **C**: A solo bajo `C:\Windows` y B en ningún sitio. Rápida, pero falla con enlaces creados por herramientas de usuario (pnpm, `git` en Windows).
- La spec incluye un escenario para WinSxS: es el caso real en el que contar dos veces haría que `C:\Windows` pareciese varias veces mayor de lo que es.

### D6 · Errores, avance y cancelación

- `scan(root, &ScanOptions, &dyn ProgressSink, &AtomicBool) -> Result<Tree, ScanError>`:
  - `ScanOptions { large_file_threshold: u64 }` (por defecto 1.000.000.000).
  - `ScanError` solo para la raíz: no existe, no es una carpeta o no se puede leer. Todo error por debajo de la raíz se registra y no aborta: `PermissionDenied` → nodo `UNREADABLE` y lista `unreadable`; `NotFound` → se omite; cualquier otro error → como `UNREADABLE`, con el mensaje para la CLI.
  - Trait `Scanner` de `docs/02-arquitectura.md` §4.3 con una implementación `WalkScanner<S: DirSource>`; 4.3 añadirá la de la MFT.
- **Avance**: contadores atómicos (`bytes`, `files`, `dirs`) y la última ruta leída. Un hilo aparte llama a `ProgressSink::progress(Progress)` cada 100 ms mientras dure el análisis y una vez más al terminar con los totales finales. El *sink* no bloquea el recorrido. 1.3 lo envolverá en el `Channel` de Tauri.
- **Cancelación**: cada trabajo comprueba el `AtomicBool` antes de leer su carpeta y no lanza más trabajos si está activo. Las carpetas no leídas quedan como nodos con lo que tuvieran (0), el árbol se agrega igual (D4) y se marca `complete = false`. Como cada trabajo es una sola lectura de directorio, el `rayon::scope` termina en cuanto acaban las lecturas en curso (< 1 s salvo una carpeta de red colgada, que no se analiza en este change).

### D7 · Nombres no UTF-8

Los nombres se guardan con `to_string_lossy` (macOS y NTFS los tienen casi siempre en Unicode válido). Para 1.3+ se marca el nodo con la bandera `LOSSY_NAME` cuando hubo pérdida, de modo que el borrado del hito 2 sepa que debe reconstruir la ruta real releyendo el directorio en lugar de fiarse del nombre guardado. En este change basta con guardar la bandera y probarla: en Windows con un nombre con un surrogate suelto, que NTFS admite; en macOS solo con la prueba unitaria de `tree`, porque APFS rechaza los nombres que no son UTF-8.

### D8 · CLI: `scan` y `bench`

- `barrendero-cli scan <ruta> [--threshold <bytes>] [--top <n>] [--depth <n>]`: progreso en una línea de `stderr` (≤ 10/s), y al terminar: total, ficheros, carpetas, nodos, memoria del árbol, duración, ficheros/s, el usado del SO si la ruta es el punto de montaje de una unidad (`drives::list_drives()`), las `--top` carpetas más grandes hasta `--depth` niveles, los ficheros grandes y el nº de carpetas sin permiso (las 20 primeras). Ctrl+C activa la cancelación (crate `ctrlc`) y se imprime el resumen parcial marcado como incompleto. Es de solo lectura.
- `barrendero-cli bench scan [--files 1000000]`: crea en un directorio temporal (`tempfile`, en el disco del sistema) un árbol sintético de N ficheros pequeños en carpetas de 50 ficheros y 10 subcarpetas por nivel, lo analiza tres veces, imprime la mediana y borra el directorio temporal. Es el único código de la CLI que escribe, y solo dentro de su `TempDir` (`AGENTS.md`: borrar solo en directorios temporales).
- `barrendero-cli bench tree [--nodes 5000000]`: construye en memoria un árbol de N nodos con nombres de 8–24 caracteres, lo agrega e imprime `heap_bytes()` y el tiempo de agregado.
- **Alternativa descartada para el bench**: `criterion`. Mide bien funciones pequeñas, pero aquí lo que importa es el tiempo total sobre el disco real y la memoria; `criterion` se añadirá cuando haya funciones calientes que medir (vistas en 1.4, `subtract` en el hito 2).

### D9 · Pruebas

- **Lógica pura** (`cargo test`, cualquier SO): `FakeDirSource` con árboles en memoria que simulan ambos SO: agregados e invariante, carpeta vacía, umbral (por debajo, igual, por encima, configurado), otro volumen dentro (omitido), firmlinks (`/` y `/System/Volumes/Data` con el mismo contenido → contado una vez), `Link` no seguido, carpeta de OneDrive recorrida, enlaces duros (misma identidad en dos carpetas → una vez), `PermissionDenied` (macOS `Mail`, Windows `System Volume Information`), `NotFound` a mitad, cancelación (con una fuente que activa el `AtomicBool` tras N lecturas: árbol incompleto con invariantes), avance (≤ 10/s, monótono, el último coincide con el árbol) y raíz inexistente o que no es carpeta.
- **Propiedades** (`proptest`): árboles aleatorios en `FakeDirSource` → invariante de totales y suma total = Σ ficheros contados una vez.
- **SO real** (`cargo test` con `tempfile`, en macOS y en el PC con Windows): fichero de 1 byte → un bloque; fichero disperso (macOS: `set_len` de 1 GB sin escribir); enlace duro con `std::fs::hard_link` → una vez; enlace simbólico a carpeta → no se sigue; carpeta sin permiso (macOS: `chmod 000`; en Windows se cubre con el falso, porque denegar con ACL desde la prueba es frágil); nombre no Unicode (Windows; APFS no lo admite); contenido y `mtime` intactos tras analizar. Comprimido NTFS: prueba marcada `#[ignore]` que usa `compact /c` y se ejecuta a mano en el PC con Windows. En NTFS un fichero de 1 byte da `AllocationSize = 8` (los datos están dentro del registro de la MFT), así que «un bloque» solo se comprueba en macOS. Las fechas se comparan con `symlink_metadata`, porque en Windows las de `DirEntry::metadata()` vienen del índice del directorio padre, que NTFS actualiza con retraso.
- **Integración** (`crates/barrendero-core/tests/scan.rs`, solo lectura): analizar `env!("CARGO_MANIFEST_DIR")` y comprobar que encuentra `src/lib.rs`, que el total > 0 y que no hay carpetas sin permiso. `crates/barrendero-cli/tests/scan.rs`: `scan` sobre una carpeta temporal imprime el resumen esperado; `bench tree --nodes 10000` termina.
- **Rendimiento** a mano: `bench scan` y `bench tree` en ambas máquinas, con los resultados anotados en `tasks.md` y en `docs/02-arquitectura.md` §7.

## Risks / Trade-offs

- [El tamaño de las entradas de directorio de NTFS puede ir retrasado] → D1 lo compara con `GetCompressedFileSizeW`; plan B acotado a ficheros comprimidos o dispersos (D3).
- [Guardar el `FileId` de todos los ficheros en Windows dispara la memoria durante el análisis] → se mide en D1; con 2 M de ficheros son decenas de MB y se liberan al terminar. Si no cabe, se separa Windows en `add-scan-engine-windows` (proposal).
- [El `Mutex` del árbol limita el paralelismo] → D1 lo mide; alternativa preparada (árboles locales por hilo).
- [El total de `/` en macOS no cuadra con el usado del sistema] → es esperable: el usado incluye `VM`, `Preboot`, instantáneas locales y lo que solo está en `Data` sin firmlink. La CLI imprime ambos y el spike mide la diferencia; la UI la explicará en 1.3/1.4.
- [Sin «Acceso total al disco» o sin administrador falta mucho] → se registra como sin permiso (RF-SCN-7) y lo resuelve 3.2; la CLI muestra cuántas carpetas faltan.
- [Discos duros mecánicos: el recorrido paralelo puede ir más lento que el secuencial] → fuera del alcance de RNF-1 (SSD); se anota si el usuario lo prueba en un HDD.
- [Carpetas de red colgadas bloquean un trabajo de `rayon` indefinidamente] → no se analizan unidades de red en este change (la CLI lo permite bajo responsabilidad de quien la usa); la UI de 1.3 decidirá si las permite.

## Migration Plan

No hay datos ni API previos que migrar: el núcleo añade módulos nuevos y la CLI, subcomandos nuevos. Ni `src-tauri` ni `ui/` cambian.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `docs/01-funcional.md` | §4.2: RF-SCN-9 dice «superan el umbral»; se cambia a «igual o mayor que el umbral (1 GB = 10⁹ bytes)», como §7 y la spec. RF-SCN-5: se añade que no se siguen enlaces simbólicos, uniones ni puntos de montaje, y que en macOS los demás volúmenes del contenedor (`VM`, `Preboot`) no se analizan |
| `docs/02-arquitectura.md` | §1/§2/§3: `scanner` sobre `rayon` + `DirSource` en lugar de `jwalk`; política de `unsafe` ampliada a `scanner/sys/`. §4.2: `Node` real (40 bytes, sin `kind` hasta 1.4, «Otros ficheros» derivado en lugar de `own_bytes`), invariante «hijo > padre», `heap_bytes()`. §4.3: D2–D6 (lectura por SO, firmlinks, enlaces duros en Windows con el resultado del spike, avance cada 100 ms, cancelación). §7: pruebas con `FakeDirSource`, `proptest` y resultados de `bench` en ambas máquinas; `criterion` aplazado. §9: riesgos de rendimiento sin `jwalk`, con lo medido |
| `docs/03-planificacion.md` | Fila 1.2: tamaño M-L y alcance real (sin IPC, que pasa a 1.3); fila 1.3: añade `start_scan`, `cancel_scan` y el canal de avance; fila 3.2: distinguir carpetas sin permiso por privacidad (`EPERM`) y por permisos Unix (`EACCES`), y la comprobación de «Acceso total al disco» que queda pendiente de 1.2; marcar 1.2 como hecho y actualizar §5 al archivar |
| `docs/04-diseno-ui.md` | Ninguno: el change no toca la UI |
| `docs/design-hifi/` | Ninguno: no hay pantallas nuevas |
| `README.md` | Estado del hito 1 y comandos `cargo run -p barrendero-cli -- scan <ruta>` y `-- bench …` |
| `AGENTS.md` | Regla de `unsafe`: `drives/sys/` y `scanner/sys/`; comandos nuevos de la CLI |
