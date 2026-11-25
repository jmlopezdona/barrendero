# Proposal

## Why

Tras 1.3 la app ya analiza una unidad y guarda su árbol en memoria, pero nadie puede leerlo: los resultados acaban en una pantalla provisional con cuatro cifras. El Explorador (RF-EXP-1..3, 10) necesita pedir al núcleo vistas recortadas del árbol con el tipo de contenido de cada carpeta, porque el árbol entero (millones de nodos) no cabe en el webview (ADR-4). Este change construye esa base de datos y de IPC, y la prueba sin depender todavía del icicle.

**Hito 1 · change 1.4a** de `docs/03-planificacion.md`. El change 1.4 `add-icicle-explorer` (tamaño L) se divide en dos por decisión del usuario, siguiendo la regla de `openspec/config.yaml` de no superar ~3 sesiones:

- **1.4a `add-folder-views`** (este): clasificación por tipo, vistas recortadas, detalle de nodo, comandos IPC, backend simulado con árboles y colores por tipo en «Lo más grande» de Analizando.
- **1.4b `add-icicle-explorer`**: estados del Explorador en el canvas, icicle en Canvas 2D, foco, migas, `Legend`, `Tooltip`, tarjeta de selección y pantalla Explorador en lugar de la provisional.

Depende de 1.3 `add-scan-progress` y 1.3b `add-i18n-foundation` (archivados): los errores de los comandos nuevos son códigos tipados que la UI traduce, nunca textos en un idioma. Desbloquea 1.4b `add-icicle-explorer`.

Requisitos que cubre (`docs/01-funcional.md` §4.3), en su parte de datos:

- **RF-EXP-1**: vista del árbol a partir de un foco con N niveles (2 a 5; la UI usará 4 hasta que exista una pantalla de Ajustes, decisión del usuario).
- **RF-EXP-3**: tipo de contenido de cada bloque: Sistema, Documentos, Cachés, Desarrollo, Multimedia, Aplicaciones.
- **RF-EXP-10**: los ficheros grandes llegan a la UI distinguidos de las carpetas (sin hijos).
- **RF-SCN-3** (ampliado): las carpetas de «Lo más grande encontrado hasta ahora» se pintan con el color de su tipo, como en el diseño validado.
- **RNF-2** en su parte de datos: una vista se calcula en milisegundos con millones de nodos, para que el icicle pueda navegar a 60 fps.

## What Changes

- **Núcleo** (`barrendero-core`):
  - Módulo de **clasificación por tipo** (`kind`): reglas por SO sobre rutas (`/System` → Sistema, `~/Library/Caches` → Cachés, `node_modules` → Desarrollo, `*.app` → Aplicaciones…) y extensiones de ficheros grandes (`.mov` → Multimedia, `.dmg` → Aplicaciones…), heredadas por los hijos salvo que una regla diga otra cosa. Código puro, sin tocar el disco ni ampliar `Node`.
  - **Vista recortada** de un árbol: desde un foco y con una profundidad, la lista plana de bloques visibles (ancho ≥ 0,3 % del foco) con posición y ancho relativos, tamaño, tipo, si es fichero, si tiene hijos y el pseudo-bloque «Otros ficheros», más la cadena de carpetas hasta el foco para las migas. Acotada por construcción (< 1.400 bloques con 5 niveles).
  - **Detalle de un nodo**: ruta completa, tamaño, ficheros, carpetas, tipo, fichero o carpeta, sin permiso.
  - Clasificar una ruta suelta, para dar tipo a las carpetas más grandes del avance sin tocar el recorrido.
- **App** (`src-tauri`): comandos `get_tree_summary`, `get_view` y `get_node` sobre el árbol que guarda la sesión de análisis, que rechazan un análisis cerrado o un nodo inexistente; `ScanFolder` gana `kind`. `bindings.ts` regenerado.
- **CLI**: `barrendero-cli scan` muestra el tipo de cada carpeta que lista, para comprobar la clasificación con discos reales; `bench view` mide la vista en un árbol de 5 M de nodos.
- **UI**:
  - `Backend` con `getTreeSummary`, `getView` y `getNode` en `tauri.ts` y en el mock; árboles de ejemplo en `ui/fixtures/trees/` (los del diseño validado en macOS y Windows, y uno de casos extremos) asociados a los análisis simulados.
  - Pantalla Analizando: las barras de «Lo más grande» usan `kind.*` en lugar de `usage.used`. Se actualiza la mesa 2 del canvas y se reexporta `02-analizando.png`.
  - La pantalla provisional `/explore/[scanId]` **no cambia**: la sustituye 1.4b.

## Capabilities

### New Capabilities

- `folder-explorer`: clasificación por tipo de contenido, vistas recortadas del árbol y detalle de nodo que consume el Explorador (1.4b, 1.5 y el treemap de 4.2 la ampliarán).

### Modified Capabilities

- `disk-scan`: «Lo más grande encontrado en la pantalla» pasa de un solo color al color del tipo de cada carpeta.

## Fuera de alcance

- **Textos de la UI del Explorador**: los nombres de los tipos («Sistema» / «System»…), el nombre del bloque «Otros ficheros» / «Other files» y los textos de los rechazos entran en los diccionarios (`ui/src/lib/i18n/messages/`) con 1.4b, que es donde se muestran. Aquí el núcleo solo da códigos (`Kind`, `TreeError`) y la marca `other`.
- **Todo lo visual del Explorador**: icicle en Canvas, animaciones, foco con clic, migas, `Legend`, `Tooltip`, tarjeta de selección, capa accesible, sustituir `/explore/[scanId]` y los estados del Explorador en el canvas: 1.4b `add-icicle-explorer`.
- **Lista de hijos del foco** (`get_children`), panel lateral, menú contextual, Mostrar en Finder / Explorador, Copiar ruta y navegación con flechas: 1.5 `add-folder-panel`.
- **Rutas protegidas** en el detalle (candado): 2.1 `add-protected-paths`.
- **Marcadas**, segmento «En Papelera» y recálculo tras borrar: hito 2.
- **Elegir la profundidad en la UI**: el comando acepta 2–5, pero no hay control hasta que exista una pantalla de Ajustes (no planificada todavía).
- **Reglas de clasificación editables por el usuario** o en fichero de datos: las reglas viven en el código (a diferencia de las sugerencias, RF-SUG-4, no hay requisito de que sean datos).
- **Fixture `huge` de 2 M de carpetas** en el mock: lo usa 1.4b para medir el icicle.

## Tamaño

**M** (≈ 2–3 sesiones): clasificación y vista en el núcleo con pruebas y `bench`, comandos, mock con árboles y el color por tipo en Analizando (con su mesa).

## Impact

- **Código**: `crates/barrendero-core/src/` (módulos nuevos `kind` y `view`), `crates/barrendero-cli/src/` (tipo en `scan`, `bench view`), `src-tauri/src/` (comandos nuevos en `lib.rs`, `scan.rs`), `ui/src/lib/ipc/` (`types.ts`, `tauri.ts`, `mock.ts` y un `mock-tree.ts` nuevo), `ui/src/routes/scan/[id]/` (color de las barras), `ui/fixtures/trees/` y `ui/fixtures/scan/`.
- **IPC**: comandos nuevos `get_tree_summary`, `get_view`, `get_node`; tipos `TreeSummary`, `View`, `ViewNode`, `NodeDetail`, `Kind` y `TreeError` (motivo de rechazo como código); `ScanFolder.kind`.
- **Dependencias**: ninguna nueva prevista.
- **Pruebas**: `cargo test` (clasificación por SO, vista: invariantes de posición y ancho, recorte, «Otros ficheros», ficheros grandes, profundidad 2–5; comandos con análisis cerrado o nodo inexistente), `proptest` sobre vistas de árboles aleatorios, `bench view`, vitest (mock: vistas que cumplen el mismo contrato, fixtures que encajan con los tipos), Playwright (captura de Analizando con colores por tipo).
- **Docs**: `01-funcional` (RF-EXP-1, RF-EXP-3, RF-SCN-3), `02-arquitectura` §4.2/§5.1/§6/§7, `03-planificacion` (división de 1.4 en 1.4a y 1.4b), `04-diseno-ui` §2.6, `design-hifi/` (mesa 2 de Analizando), `README.md` (ver «Impacto en docs/» del design).
