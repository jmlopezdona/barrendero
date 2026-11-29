# Design

## Context

- **Árbol** (1.2, `crates/barrendero-core/src/tree.rs`): arena de `Node` de 40 bytes con índices `u32`, hijos en lista enlazada **ya ordenados de mayor a menor**, un hijo siempre con índice mayor que su padre. `Tree::node(id)` deriva «Otros ficheros» (`own_bytes`, `own_files`) como total − Σ hijos, recorriendo todos los hijos. Banderas `FILE`, `UNREADABLE`, `LOSSY_NAME`. `generation()` existe pero no cambia hasta el hito 2. No hay tipo de contenido en `Node`, y no debe haberlo (RNF-3, 40 bytes).
- **Sesión** (1.3, `src-tauri/src/scan.rs`): `ScanState` guarda el árbol del último análisis terminado (completo o parcial) hasta `close_scan` o el siguiente; `ScanState::tree(id)` ya existe «para 1.4» y devuelve `None` si el análisis sigue en curso, se cerró o fue sustituido. `ScanEvent::Progress.largest` es `Vec<ScanFolder { path, bytes }>`. `start_scan` conoce la `Drive` (con `isBoot`).
- **Errores de comando** (1.3b `add-i18n-foundation`): los motivos que la UI explica al usuario viajan como códigos tipados (`StartScanError`, `#[serde(tag = "code")]`) y la UI los traduce con su diccionario; el backend no envía textos en ningún idioma. `String` solo para detalles técnicos del SO.
- **UI**: `Backend` (`ui/src/lib/ipc/types.ts`) con `tauri.ts` y `mock.ts`; el mock de análisis (`mock-scan.ts`) lee `ui/fixtures/scan/*.json`, cuyo `largest` no lleva tipo. `SizeRow` recibe el color como nombre de token (`usage.used` hoy). `/explore/[scanId]` es la pantalla provisional de 1.3 y sigue igual en este change.
- **Diseño**: el canvas (`docs/design-hifi/sources/Explorer.dc.html`) asigna tipos a mano (`k:'cache'` en `~/Library`, `k:'dev'` en `Development`, `.nuget`, `source`, `npm-cache`…), los hereda a los hijos y recorta los bloques de ancho ≤ 0,3 %. Es la referencia de las reglas y del fixture del mock.

## Goals / Non-Goals

**Goals:**

- Que el icicle de 1.4b, el panel de 1.5 y el treemap de 4.2 consuman el mismo contrato (`get_view`, `get_node`, `get_tree_summary`) sin cambiarlo.
- Toda decisión (tipo, recorte, posiciones, «Otros ficheros») en código puro de `barrendero-core`, probado con árboles sintéticos de macOS y Windows en cualquier máquina.
- Que el mock cumpla el mismo contrato que el backend real, para que 1.4b se desarrolle entero en el navegador.

**Non-Goals:**

- Cachear vistas o tipos entre peticiones: se recalculan en cada `get_view` (D5 justifica que basta).
- Clasificar con heurísticas de contenido (extensiones dominantes de una carpeta, tamaños…): solo reglas fijas de nombre y ruta.
- Cambiar el recorrido ni `Node`.

## Decisions

### D1 · Tipos y reglas de clasificación (`barrendero-core::kind`)

```rust
pub enum Kind { Sys, Docs, Cache, Dev, Media, Apps }   // serde: "sys" | "docs" | … = sufijo de los tokens kind.*
pub enum Os { MacOs, Windows }
pub struct Classifier { os: Os, home: Option<PathBuf>, root_is_system: bool }
```

- `Classifier::new(os, home, root_is_system)` para las pruebas de ambos SO en cualquier máquina; `Classifier::for_scan(root, is_boot)` usa el SO compilado y `std::env::home_dir()`. La comparación de nombres y rutas es **sin distinguir mayúsculas** en los dos SO (APFS y NTFS lo son por defecto).
- **Precedencia**: el tipo de un nodo es el de la **primera regla que lo describe a él** (ruta exacta → nombre → sufijo → extensión si es fichero); si ninguna, el de su carpeta. La raíz sin regla: Sistema si `root_is_system` (unidad de arranque), Documentos si no.
- **Reglas** (constantes en `kind/rules.rs`, una tabla por SO más una común; `~` es la carpeta personal):

| Tipo | macOS | Windows 11 | Ambos (por nombre o sufijo) |
|---|---|---|---|
| Sistema | `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin`, `/opt`, `/cores` | `C:\Windows`, `C:\ProgramData`, `C:\$Recycle.Bin`, `C:\Recovery`, `C:\System Volume Information` | ficheros `pagefile.sys`, `swapfile.sys`, `hiberfil.sys`, `sleepimage` |
| Aplicaciones | `/Applications`, `~/Applications` | `C:\Program Files`, `C:\Program Files (x86)`, `~\AppData\Local\Programs` | sufijo `.app`; ficheros `.dmg`, `.pkg`, `.iso`, `.msi`, `.exe`, `.appx`, `.msix` |
| Documentos | `/Users`, `~/Documents`, `~/Desktop`, `~/Downloads`, `~/Library/Mobile Documents` | `C:\Users`, `~\Documents`, `~\Desktop`, `~\Downloads`, `~\OneDrive` | — |
| Cachés | `~/Library`, `~/Library/Caches`, `/Library/Caches` | `~\AppData`, `C:\Windows\Temp` | nombres `Caches`, `Cache`, `.cache`, `Temp`, `tmp` |
| Desarrollo | `~/Library/Developer`, `~/Development`, `~/Developer`, `~/Library/Containers/com.docker.docker` | `~\source`, `~\AppData\Local\Docker` | nombres `node_modules`, `.git`, `DerivedData`, `.gradle`, `.m2`, `.cargo`, `.rustup`, `.npm`, `npm-cache`, `.nuget`, `.docker`, `.pyenv`, `.venv`, `venv`, `target` solo bajo Desarrollo; ficheros `Docker.raw`, `.vhdx`, `.vmdk`, `.qcow2` |
| Multimedia | `~/Movies`, `~/Music`, `~/Pictures` | `~\Videos`, `~\Music`, `~\Pictures`, `SteamLibrary` en cualquier unidad | sufijos `.photoslibrary`, `.fcpbundle`, `.musiclibrary`; ficheros de vídeo, audio e imagen (`.mov`, `.mp4`, `.mkv`, `.avi`, `.m4v`, `.mp3`, `.wav`, `.flac`, `.aiff`, `.heic`, `.jpg`, `.png`, `.raw`, `.cr3`, `.arw`…) |

  *Al implementar* (comprobación con `barrendero-cli scan /` y `scan ~` en el MacBook, 7.4), la tabla se amplió con lo que salía mal clasificado: Desarrollo para `.colima` (60 GB de la VM de Docker, salía Documentos), `.nvm`, `.android` y `.vscode` por nombre, y `~/go`, `~/AndroidStudioProjects`, `~/Library/Android`, `~/Library/pnpm` y `/Library/Developer` por ruta (`~\go` y `~\AndroidStudioProjects` también en Windows); Documentos para `~/Library/CloudStorage` (salía Cachés); Cachés para `/private/var/folders` (salía Sistema). Con `scan C:\` en el PC con Windows (7.5): Desarrollo para `~\Development` y `~\scoop` (salían Documentos), Multimedia para `XboxGames` (salía Sistema, 185 GB de juegos) y Cachés para `AppData` de cualquier usuario (el de otros usuarios salía Documentos). Queda en Cachés la distro de WSL en `AppData\Local\Packages\CanonicalGroupLimited.Ubuntu_<id>` (105 GB): su nombre lleva un sufijo variable y las reglas no tienen prefijos; se revisará si molesta. Ficheros de extensión por tipo: también `.jpeg`, `.wmv`, `.webm`, `.mpg`, `.m4a`, `.aac`, `.tif`, `.tiff`, `.psd`, `.nef` y `.dng`. La tabla completa está en `02-arquitectura.md` §4.2.

  Las rutas de Windows son relativas a la unidad de sistema (`C:` en las pruebas); en otra unidad solo aplican las comunes. `target` solo cuenta como Desarrollo dentro de algo que ya lo es (si no, una carpeta «target» de documentos cambiaría de color). La tabla final queda en el código y en `docs/02-arquitectura.md` §4.2.
- **API incremental**: `Classifier::child(&self, parent: &KindCtx, name: &str, is_file: bool) -> KindCtx`, donde `KindCtx` lleva el tipo y en qué parte de las rutas conocidas se está (componentes desde la raíz y desde `~`), para no reconstruir rutas al bajar por el árbol. `Classifier::of_path(root, path)` aplica `child` componente a componente (lo usan el avance y las pruebas).
- **Alternativas descartadas**: guardar el tipo en `Node` (+1 byte se convierte en +8 por alineación: 48 bytes, contra RNF-3 y la decisión de 1.2); reglas en TOML como las sugerencias (sin requisito de que el usuario las edite y añade carga y errores de formato en arranque); clasificar en la UI (duplicaría reglas en TS y necesita rutas completas).

### D2 · Vista recortada (`barrendero-core::view`)

```rust
pub struct ViewRequest { pub focus: NodeId, pub depth: u8 /* 2..=5 */, pub min_fraction: f64 /* ≥ 0.003 */ }
pub struct View { pub generation: u64, pub focus: NodeId, pub ancestors: Vec<Crumb>, pub nodes: Vec<ViewNode> }
pub struct Crumb { pub id: NodeId, pub name: String }
pub struct ViewNode {
    pub id: Option<NodeId>,   // None: «Otros ficheros»
    pub parent: Option<u32>,  // índice en `nodes` del bloque padre
    pub level: u8,            // 0 = foco
    pub offset: f64, pub width: f64,   // relativos al foco, en [0, 1]
    pub name: String, pub bytes: u64, pub kind: Kind,
    pub is_file: bool, pub has_children: bool, pub unreadable: bool, pub other: bool,
}
pub fn view(tree: &Tree, classifier: &Classifier, req: &ViewRequest) -> Result<View, ViewError>
```

- **Recorrido**: primero el tipo del foco, subiendo a la raíz y aplicando `Classifier::child` de arriba abajo (O(profundidad)); de paso salen los `ancestors`. Después, **por niveles** (cola), cada carpeta coloca a sus hijos a partir de su `offset`, de mayor a menor; como los hijos ya están ordenados, en cuanto uno queda por debajo de `min_fraction` se deja de colocar (todos los siguientes son menores) y se calcula «Otros ficheros» con `own_bytes`, que se inserta en su posición por tamaño. Los bloques omitidos dejan su hueco (la carpeta no se reparte entre los visibles), como en el canvas.
- **Orden de `nodes`**: por nivel y, dentro del nivel, por `offset`. Es el que necesita el icicle para buscar el bloque bajo el puntero con una búsqueda binaria por fila (02-arquitectura §6, paso 4).
- **Cota**: con `min_fraction ≥ 0,003`, cada nivel tiene como mucho 333 bloques: con 5 niveles, 1 + 4 × 333 = 1.333 < 1.400. `ViewError::{Depth, Fraction, NotAFolder, NoSuchNode}`, sin mensajes: D3 los convierte en códigos.
- **Foco en fichero**: `NotAFolder`. En 1.4b un clic en un fichero lo selecciona sin cambiar el foco.
- **`has_children`**: el nodo tiene algún hijo en el árbol, aunque ninguno sea visible; «Otros ficheros», los ficheros y las carpetas sin permiso, `false`. El icicle lo usa para decidir si un clic entra.
- **«Otros ficheros»**: `name` vacío y `other: true`. El núcleo no pone nombres para el usuario; la UI lo nombra en el idioma activo («Otros ficheros» / «Other files», en 1.4b).
- **Nombre de la raíz**: el del árbol (la ruta analizada, `/` o `C:\`); la UI lo sustituye por el nombre de la unidad, como hacen las migas del diseño.
- **Alternativas descartadas**: devolver la vista anidada (la UI tendría que aplanarla para dibujar y buscar); calcular posiciones en la UI con los tamaños (02-arquitectura §6 decide que llegan calculadas, y el treemap usará otra disposición con los mismos nodos: se añadirá entonces un campo o una petición, no se rompe esta); repartir el hueco de lo omitido entre los visibles (falsea proporciones).

### D3 · Comandos en `src-tauri`

| Comando | Entrada | Salida / rechazo |
|---|---|---|
| `get_tree_summary` | `scan_id` | `TreeSummary { root, rootPath, complete, bytes, files, dirs, unreadable, generation }` |
| `get_view` | `scan_id`, `focus`, `depth`, `min_fraction` | `View` (D2) |
| `get_node` | `scan_id`, `node` | `NodeDetail { id, name, path, bytes, files, dirs, kind, isFile, unreadable }` |

- Todos toman el cerrojo de `ScanState`, buscan `tree(scan_id)` y rechazan con un **`TreeError`**, un código como `StartScanError` (`#[serde(tag = "code", rename_all = "camelCase")]`):
  - `scanNotOpen`: no hay árbol (cerrado, sustituido o en curso);
  - `noSuchNode`: el id no existe en el árbol;
  - `invalidDepth`, `invalidFraction` y `notAFolder`: los `ViewError` de la petición.

  La UI escribe el texto con su diccionario (1.4b). Las funciones son puras sobre `&ScanState` y se prueban sin Tauri.
- **Clasificador**: `ScanState` guarda junto al árbol el `Classifier` creado en `begin` con `for_scan(root, drive.is_boot)`; así la raíz de `Macintosh HD` o `C:\` es Sistema y la de un disco externo, Documentos.
- **Tipo en el avance**: `progress_event` añade `kind` a cada `ScanFolder` con `Classifier::of_path` (6 rutas cada 100 ms, despreciable). El recorrido no cambia.
- **Serialización**: `u64` con `#[specta(type = specta_typescript::Number)]` como en 1.3; los `f64` (`offset`, `width`, `min_fraction`) también se anotan como `Number`, porque specta los exportaría como `number | null`. `NodeId` viaja como `number`. *Al implementar*: un argumento de comando no admite `#[specta(type = …)]`, así que `min_fraction` llega como `Fraction`, un `f64` envuelto (`#[serde(transparent)]`) que se exporta como `number`. Como en `AppInfo` y `Drive`, specta parte `View` y `ViewNode` en `*_Serialize` / `*_Deserialize` por sus campos `Option`; `types.ts` reexporta los `*_Serialize`.
- `bindings.ts` regenerado con `pnpm bindings`; `types.ts` reexporta los tipos nuevos.
- **Alternativa descartada**: comandos sin `scan_id` que usan «el árbol actual» (como en la tabla provisional de 02-arquitectura §5.1). Con `scan_id`, una pantalla que sobrevive a un reanálisis o a un cierre recibe un rechazo claro en lugar de los datos de otro árbol.

### D4 · Backend simulado con árboles

- `Backend` gana `getTreeSummary(scanId)`, `getView(scanId, focus, depth, minFraction)` y `getNode(scanId, node)`; `tauri.ts` llama a `commands.*`.
- **Fixtures** en `ui/fixtures/trees/`, en el formato del canvas (nombre, tamaño en bytes de las hojas, `kind` opcional heredado, `file`, `unreadable`, `children`; «Otros ficheros» como hoja `loose`):
  - `macos.json`: el árbol `seedMac` de `Explorer.dc.html` (776 GB en uso), con carpeta personal `/Users/jomalopez`.
  - `windows.json`: el árbol `seedWin`.
  - `edge-cases.json`: nombres de 200 caracteres, tildes, eñes y emoji en nombres de ficheros, una carpeta con un solo hijo, una con 2.000 hijos pequeños, un foco a 12 niveles de profundidad y una carpeta sin permiso.
- `ui/src/lib/ipc/mock-tree.ts` convierte el fixture en una arena (ids por recorrido en preorden, para que el padre tenga id menor, como en Rust) y calcula la vista con el **mismo algoritmo y la misma cota** que D2. El tipo viene del fixture: el mock no duplica las reglas de D1.
- **Asociación**: cuando un análisis simulado termina (o se para), su árbol es `macos` para los escenarios de macOS y `windows` para `windows`; `?tree=<nombre>` lo cambia. El mock recorta el árbol a lo recorrido en un análisis parcial solo en el resumen (`complete: false`), no en las vistas: basta para las pantallas. `mock.test.ts` comprueba que los totales del `finished` de cada escenario coinciden con la raíz de su árbol.
- Las carpetas de `largest` en `ui/fixtures/scan/*.json` ganan su `kind`.
- **Pruebas del contrato** (vitest), las mismas propiedades que en Rust: el foco en el nivel 0 con ancho 1; hijos contiguos, de mayor a menor, dentro de su padre; ningún bloque por debajo de la fracción; ≤ 1.400 bloques; «Otros ficheros» sin id ni nombre; los rechazos de D3 con los mismos códigos (`{ code: 'scanNotOpen' }`…).

### D5 · Rendimiento (RNF-2) y `bench view`

- Coste de `view`: O(bloques visibles + hijos recorridos de cada carpeta visible), porque `own_bytes` suma todos los hijos. Con carpetas normales son microsegundos; el caso malo es una carpeta visible con cientos de miles de hijos (una caché con un fichero por entrada), que sigue siendo O(n) en ese nivel y no en el árbol.
- `barrendero-cli bench view`: construye el árbol sintético de `bench tree` (5 M de nodos) **más una carpeta con 1 M de hijos** y mide, en `--release`, la mediana de 50 vistas de profundidad 5 en la raíz, en una carpeta a mitad de profundidad y en la carpeta de 1 M de hijos. Objetivo: < 16 ms (spec). Se anotan aquí los resultados de las dos máquinas.
- Si la carpeta de 1 M de hijos supera el objetivo: guardar «Otros ficheros» por carpeta en un vector aparte calculado en `finish()` (8 bytes por carpeta, no por nodo de `Node`), y anotarlo aquí y en 02-arquitectura §4.2.
- `criterion` no se añade: `bench view` con mediana basta para un objetivo de 16 ms y no añade dependencias.
- **Resultados (2026-11-25, `--release`, árbol de 6 M de nodos: 5 M + una carpeta de 1 M de hijos)**. Sin plan B, la vista de la raíz y la de la carpeta grande tardaban **57,5 ms y 56,0 ms** en el MacBook (recorrer 1 M de hijos en lista enlazada para derivar «Otros ficheros»): **se aplicó el plan B**. `Tree` guarda los bytes propios de cada nodo en un vector aparte (`own_bytes: Vec<u64>`, rellenado en `finish()` antes de sumar los hijos; 8 bytes por nodo, no dentro de `Node`, que sigue en 40). `bench tree` pasa de ~56 a 64 bytes por nodo: 320 MB con 5 M de nodos, dentro de RNF-3 (< 600 MB). Con el plan B:

  | Foco (profundidad 5, fracción 0,003) | MacBook | PC con Windows (Windows 11) |
  |---|---|---|
  | Raíz (52 bloques) | 0,003 ms | 0,002 ms |
  | Media profundidad (140 bloques) | 0,006 ms | 0,007 ms |
  | Carpeta de 1 M de hijos (1 bloque) | < 0,001 ms | < 0,001 ms |

  El número de ficheros sueltos (`own_files`) se sigue derivando en `Tree::node()` (solo lo usa el detalle de un nodo, una vez por petición).

### D6 · «Lo más grande» de Analizando con colores por tipo

- La pantalla pasa `color={\`kind.${folder.kind}\`}` a `SizeRow` en lugar de `usage.used`. Sin componentes nuevos ni tokens nuevos (`kind.*` existen desde 0.2).
- **Canvas**: en `Scan.dc.html` (página «Flujo principal», mesa 2) las barras vuelven a `kind.*` con los tipos de D1 (`~/Library/Developer` Desarrollo, `~/Movies/Final Cut Library` Multimedia, `/System/Library` Sistema, `~/Library/Application Support` Cachés, `~/Development/…` Desarrollo, `~/Library/Caches` Cachés); también en las mesas 2.2, 2.4 y 2.6, que muestran la lista. Se reexportan `02-analizando.png`, `02.2-avisos.png`, `02.4-cancelando.png` y `02.6-windows.png` con el método de `docs/design-hifi/README.md` y se actualizan las capturas de Playwright de `scan.test.ts` y la captura en inglés `en-scan-running` de `i18n.test.ts`.

## Risks / Trade-offs

- **[Reglas que fallan en discos reales]**: carpetas mal clasificadas (p. ej. un `Temp` de un proyecto) → solo afecta al color; se revisa a mano con `barrendero-cli scan` en el MacBook y en el PC con Windows (tarea de comprobación) y se ajusta la tabla. Ninguna regla influye en el borrado.
- **[Carpeta con muchísimos hijos]** → medido en `bench view` con 1 M de hijos; plan B en D5.
- **[El mock diverge del núcleo]**: dos implementaciones de la vista → mismas pruebas de contrato en ambos lados (D4) y el mock no clasifica.
- **[`generation` aún no cambia]**: hasta el hito 2 la versión es siempre la misma; el requisito queda probado solo por igualdad entre resumen y vista → 2.3 añadirá el escenario «vista antigua tras borrar».
- **[Nombres no Unicode]** (`LOSSY_NAME`): se muestran con el carácter de sustitución, como en el resto de la app; las reglas por nombre no los reconocen, lo cual es aceptable.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `01-funcional.md` | RF-EXP-1: la profundidad es configurable de 2 a 5 en el núcleo, la UI usa 4 hasta que haya Ajustes. RF-EXP-3: tipos asignados por reglas fijas de ruta, nombre y extensión, heredados por los hijos. RF-SCN-3: las barras de la lista usan el color del tipo. Quitar «Hasta 1.4» de RF-SCN-4 solo cuando lo haga 1.4b (aquí solo se precisa como «Hasta 1.4b `add-icicle-explorer`») |
| `02-arquitectura.md` | §4.2: «Clasificación `kind`» (D1, con la tabla de reglas) y «Vistas recortadas» (D2) pasan de futuro a hechos, con la cota y el coste. Por el plan B de D5, `Tree` gana `own_bytes` («Otros ficheros» ya no se deriva en bytes) y la memoria por nodo pasa de 56 a 64 bytes (320 MB con 5 M de nodos). §5.1: firmas reales de `get_tree_summary`, `get_view`, `get_node`, `ScanFolder.kind` y el rechazo de análisis cerrado; `get_view` con `scan_id`. §6: `Backend` y mock con `?tree=` y `ui/fixtures/trees/`. §7: pruebas de clasificación y vista (unitarias, `proptest`, contrato del mock) y resultados de `bench view` |
| `03-planificacion.md` | Hito 1: la fila 1.4 se divide en **1.4a `add-folder-views`** (este) y **1.4b `add-icicle-explorer`** (icicle, foco, migas, `Legend`, `Tooltip`, tarjeta de selección, estados del Explorador en el canvas, sustituir `/explore/[scanId]`), con el diagrama de dependencias y §5 «Siguiente paso» actualizados |
| `04-diseno-ui.md` | §2.6: `SizeRow` usa `kind.*` en Analizando desde 1.4a; las filas de `Tooltip`, `Legend` e `Icicle` pasan a 1.4b `add-icicle-explorer` (sin cambio de nombre); nota de que la columna derecha del Explorador en 1.4b solo tiene la tarjeta de selección (decisión del usuario) |
| `design-hifi/` | Mesas 2, 2.2, 2.4 y 2.6 reexportadas con `kind.*`; fuentes y versión del canvas en `sources/`; nota del `README.md` sobre el color de la lista actualizada |
| `README.md` (raíz) | Estado del proyecto y `barrendero-cli bench view` en la lista de comandos (también en `AGENTS.md`, que lista los comandos) |
| `02-arquitectura.md` §6 (desviación) | La pantalla Analizando pinta las barras con el `kind` de cada carpeta y la pantalla provisional sigue «hasta 1.4b» |
| `ui/fixtures/README.md` | Sección «Árboles (`trees/`)» con los fixtures y `?tree=` (no es de `docs/`, pero documenta el mock). *Al implementar*: los tipos de `macos.json` y `windows.json` salen de las reglas de D1 y no de las del canvas, que los pone a mano y difiere en `~/Library/Developer` (Cachés en el canvas), `Application Support/Docker` (Desarrollo en el canvas) y el `.iso` de Windows; 1.4b alinea el canvas del Explorador. Las carpetas sin `children` de los fixtures representan contenido no detallado (tienen hijos, ninguno visible) |
