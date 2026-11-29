# Design

## Context

- **Explorador de 1.4b** (`routes/explore/[scanId]`): cabecera mínima, barra En uso / Libre, migas, icicle (`lib/viz/icicle`), leyenda, ayuda de uso y, como única columna derecha, la tarjeta de selección. Estado en `lib/explore/state.svelte.ts` (`Explorer`): resumen, unidad, vista, foco y **selección como índice del bloque en la vista**; la ruta de un bloque se construye en la UI con `ancestors` + la cadena de `parent` (`lib/explore/texts.ts`), sin `get_node`.
- **Datos**: `get_view` recorta los bloques de menos de 0,003 del foco, así que una carpeta con 2.000 hijos de 5 MB no tiene filas en la vista: **la lista no puede salir de la vista**, necesita su propia petición. 02-arquitectura §5.1 ya prevé `get_children(node, limit)`, `copy_path(node)` y `reveal_in_file_manager(node)`, sin `scan_id`; aquí se añade `scan_id` como en el resto de comandos del árbol.
- **Núcleo**: `Tree::children(id)` (iterador sin orden), `total_bytes`, `own_bytes`, `flags`, `path(id)` en O(profundidad). `ViewError::NotAFolder` y `TreeError` (`scanNotOpen`, `noSuchNode`, `invalidDepth`, `invalidFraction`, `notAFolder`) en `src-tauri/src/scan.rs`.
- **Diseño validado**: `docs/design-hifi/03-explorador.png` (panel «Dentro de Macintosh HD · 5 elementos») y `03.2-menu-contextual.png` (menú con cabecera, «Marcar para borrar · Espacio», «Mostrar en Finder», «Copiar ruta · ⌥⌘C», separador, «¿Qué es esto? · IA»), fuente `sources/Explorer.dc.html` y `ExplorerMenu.dc.html`. Las mesas 3–3.8 incluyen casillas, candados y «Para borrar», que no llegan hasta el hito 2. El ajuste «alcance» de `Explorer.dc.html` (`completo` | `1.4b`) ya sirve para ocultar lo que aún no existe.
- **Componentes base** disponibles: `Card`, `Badge`, `Icon`, `IconButton`, `Toast` (la cola y la posición las gestiona la pantalla), `Tooltip` (`placeTooltip`, colocación reflejada pura), `SizeRow` (patrón de barra fina `bar.xs`). Textos ya en el diccionario: `showInFileManager.macos|windows`.
- **Capacidad de la ventana**: solo `core:default` (RNF-6). Los plugins se usarán desde Rust, sin abrir permisos a la webview.

## Goals / Non-Goals

**Goals:**

- Panel con la lista de hijos del foco, rápido con 1 M de hijos, que sea a la vez el equivalente en lista del icicle (RNF-7) y el soporte de casillas (2.2) y candados (2.1).
- Menú contextual propio, compartido por icicle y lista, que en 2.2 solo tenga que ganar «Marcar para borrar» y en 4.4 «¿Qué es esto?».
- Mostrar en Finder / Explorador y copiar la ruta, con la ruta resuelta en el backend.

**Non-Goals:**

- Marcar, candado, IA (ver propuesta). Atajos globales.
- Paginar o virtualizar la lista: el límite de 200 filas lo evita.
- Cambiar `get_view` o la forma de la selección del icicle más de lo necesario.

## Decisions

### D1 · Mesas del Explorador de 1.5 en el canvas, antes de maquetar

`Explorer.dc.html` gana `alcance = "1.5"`: como `1.4b`, pero con el panel «Dentro de …» **sin casillas ni candados** (su sitio no se reserva visualmente), sin «Para borrar» y con el menú sin «Marcar para borrar» ni «¿Qué es esto?». La ayuda de uso pasa a «Clic: entrar · clic derecho: acciones · Retroceso: subir». Mesas nuevas (envoltorios `Explorer*.dc.html`):

| # | Mesa (envoltorio `Explorer*.dc.html`, escenario) | Captura |
|---|---|---|
| 3.19 | Normal con panel: tarjeta + «Dentro de Macintosh HD · 5 elementos» (`ExplorerPanel`, `inicial`) | `03.19-panel.png` |
| 3.20 | Menú contextual en un bloque del icicle (`DerivedData`, como 3.2) (`ExplorerMenu15`, `menu`) | `03.20-menu-bloque.png` |
| 3.21 | Windows: menú de la fila `AppData` abierto con el teclado (foco visible en la fila y en el primer elemento) (`ExplorerMenuFila`, `menu-fila`) | `03.21-menu-fila.png` |
| 3.22 | Carpeta con 2.000 hijos: lista con scroll, pie «y 1.800 más · 9,0 GB» y fila seleccionada sin bloque en el icicle (`ExplorerMilesPanel`, `miles-fila`) | `03.22-miles-panel.png` |
| 3.23 | Nombres muy largos en la lista (`ExplorerNombresPanel`, `nombres`) | `03.23-nombres-panel.png` |
| 3.24 | Aviso «Ruta copiada» (`ExplorerCopiada`, `copiada`) | `03.24-ruta-copiada.png` |
| 3.25 | Aviso de error «Ya no está en el disco» (`ExplorerYaNoEsta`, `ya-no-esta`) | `03.25-ya-no-esta.png` |
| 3.26 | Carpeta vacía: «No hay nada dentro», sin contador (`ExplorerVacia`, `vacia`) | `03.26-vacia.png` |
| 3.27 | Windows 11: panel con rutas `C:\…` (`ExplorerWindows15`, `inicial`) | `03.27-windows.png` |

*Al implementar* (canvas versión 18; versión 19 tras el feedback del usuario: botón «Subir a …» en la cabecera del panel cuando el foco no es la raíz, también en el alcance `completo`, y reexportadas las mesas 3.1–3.8, 3.20–3.22 y 3.24–3.26; las de la raíz no cambian): 9 mesas en lugar de 8 (los dos avisos van por separado: la pantalla muestra uno cada vez, y los nombres largos tienen mesa propia). La fila de resto pasa a ser un **pie fijo del panel** bajo la lista con scroll (alto máximo 560 px), para que se vea sin llegar al final. El contador desaparece en una carpeta vacía. El árbol de casos extremos gana `Carpeta vacía` (también en el fixture). Las mesas 3–3.18 salen idénticas píxel a píxel con la versión 18.

- Las mesas 3–3.8 siguen siendo la referencia del hito 2 (casillas, candado, «Marcar para borrar»).
- El usuario valida las mesas antes de la maquetación; se exportan con el método de `docs/design-hifi/README.md` y se guardan las fuentes y la versión nueva del canvas en `sources/`.
- **Alternativa descartada**: maquetar con la mesa 3 ocultando a ojo; la regla 04-diseno-ui §5.1 lo prohíbe y los estados de 2.000 hijos, avisos y vacía no existen.

### D2 · Hijos por tamaño en el núcleo

En `barrendero-core` (módulo `children.rs`, junto a `view.rs`), función pura:

```rust
pub struct ChildrenRequest { pub node: NodeId, pub limit: u32 }  // 1..=1000
pub struct Children {
    pub generation: u64,
    pub items: Vec<ChildEntry>,   // id, name, bytes, kind, is_file, has_children, unreadable
    pub total: u32,               // hijos directos (carpetas + ficheros grandes)
    pub rest_count: u32,          // total - items.len()
    pub rest_bytes: u64,
    pub loose_bytes: u64,         // own_bytes: «Otros ficheros»
}
pub fn children_by_size(tree: &Tree, cls: &Classifier, req: ChildrenRequest) -> Result<Children, ChildrenError>
```

- **Orden**: tamaño descendente y, a igual tamaño, nombre ascendente (estable entre llamadas). *Al implementar*: el árbol ya guarda los hijos de cada carpeta en ese orden (`TreeBuilder::finish`), así que basta tomar los `limit` primeros, O(limit). Contar el resto recorriendo la lista enlazada de hermanos costaba 61 ms con 1 M de hijos (fallos de caché), así que el nodo guarda ahora su número de hijos directos (`child_count`, `Tree::child_count`, en el relleno del nodo: sigue midiendo 40 bytes y `bench tree` da los mismos 320 MB con 5 M de nodos); `rest_bytes` sale de `total_bytes - own_bytes - mostrados`, sin sumar el resto. No hace falta la selección parcial prevista. Los tipos se llaman `FolderChildren` y `ChildEntry` (en `children.rs`), para no confundirlos con el iterador `tree::Children`.
- `kind` con el mismo contexto que la vista (`kind_of` del foco y la regla de cada hijo), para que la fila y el bloque tengan siempre el mismo color.
- `ChildrenError`: `NoSuchNode`, `NotAFolder`, `Limit` (fuera de 1..=1000).
- **Medición**: `bench view` añade `children_by_size(limit = 200)` sobre la carpeta de 1 M de hijos; criterio < 100 ms (spec), se anota el resultado de las dos máquinas. *Resultado*: en el MacBook, mediana de 0,008 ms en la carpeta de 1 M de hijos y 0,001 ms en la raíz (PC con Windows: 0,008 ms en la carpeta de 1 M de hijos y 0,001 ms en la raíz).
- **Alternativa descartada**: reutilizar `get_view` con `depth = 2` y `min_fraction` mínima; sigue recortando por fracción y no da el resto.

### D3 · Comandos IPC

En `src-tauri/src/scan.rs` (funciones puras sobre `&ScanState`, probadas sin Tauri) y registrados en `specta_builder()`:

| Comando | Entrada | Salida / rechazo |
|---|---|---|
| `get_children` | `scan_id`, `node`, `limit` | `Children` / `TreeError` (`scanNotOpen`, `noSuchNode`, `notAFolder`, `invalidLimit`) |
| `reveal_in_file_manager` | `scan_id`, `node` | — / `ActionError` |
| `copy_path` | `scan_id`, `node` | — / `ActionError` |

- **`ActionError`** (código, como `StartScanError`): `{ code: "scanNotOpen" }`, `"noSuchNode"`, `"pathGone"` (la ruta ya no existe: `symlink_metadata` falla con `NotFound`), `"failed"` con `detail` (mensaje técnico del SO, sin traducir). Se separa de `TreeError` porque estas acciones tocan el SO y tienen fallos propios; `TreeError` gana solo `invalidLimit`.
- **Ruta**: `tree.path(node)` en el backend; la UI solo envía `scan_id` y `node`, así no hay forma de pedir una ruta arbitraria desde la webview. «Otros ficheros» no tiene id: la UI envía el de su carpeta (spec).
- **Mostrar**: `tauri-plugin-opener` (`reveal_item_in_dir`): en macOS, `NSWorkspace activateFileViewerSelectingURLs`; en Windows, `SHOpenFolderAndSelectItems`. Se llama desde Rust; el plugin se registra **sin** añadir `opener:*` a la capacidad de la ventana. Las raíces (`/`, `C:\`) se muestran igual (Finder selecciona «Macintosh HD»; el Explorador abre «Este equipo» con `C:` seleccionada); se comprueba a mano.
- **Copiar**: `tauri-plugin-clipboard-manager` (`app.clipboard().write_text`) desde Rust, sin `clipboard-manager:*` en la capacidad. Se prefiere al `navigator.clipboard` de la webview porque en WKWebView exige gesto de usuario reciente y se pierde tras el `await` del menú.
- *Al implementar*: `reveal_in_file_manager` usa la función libre `tauri_plugin_opener::reveal_item_in_dir`, que no necesita registrar el plugin; el de portapapeles sí se registra (`.plugin(tauri_plugin_clipboard_manager::init())`) y se usa con `app.clipboard()`. Ninguno de los dos añade permisos a `capabilities/default.json`: la ventana sigue con `core:default`. Los dos comandos son síncronos, para que AppKit corra en el hilo principal. `ActionError` convierte `TreeError::ScanNotOpen` en `scanNotOpen` y el resto en `noSuchNode`.
- **Alternativa descartada**: crates `opener` / `arboard` directamente; los plugins oficiales cubren los dos SO, ya se mantienen con Tauri y no añaden permisos a la webview si solo se usan desde Rust.
- 02-arquitectura §5.1 se actualiza: firmas con `scan_id`, `Children`, `ActionError`.

### D4 · Backend simulado

- `MockTree.children(node, limit)` con el mismo algoritmo (orden, resto, ficheros sueltos, rechazos), probado en vitest con las mismas propiedades que el núcleo; funciona con `huge` (`NodeStore`).
- `revealInFileManager` y `copyPath` en el mock: resuelven la ruta con la misma lógica que la tarjeta y la anotan en `window.__barrenderoMockActions` (para Playwright). `copyPath` escribe además en `navigator.clipboard` si existe (en el navegador de desarrollo es inofensivo). `&gone=<nombre>` hace que esas acciones rechacen con `pathGone` para ese nombre (mesa 3.24 y pruebas).
- El fixture `edge-cases` ya tiene la carpeta de 2.000 hijos y nombres largos; se añade una carpeta vacía si no existe. *Al implementar*: se añadió `Carpeta vacía` (`children: []`). Una carpeta del fixture sin `children` (contenido sin detallar) devuelve todo como resto (`restCount` = sus carpetas, `restBytes` = su tamaño), que es lo que representa. Con el mock, las acciones también rechazan con `noSuchNode` y `scanNotOpen`.

### D5 · Estado de la pantalla: selección por nodo

La selección de 1.4b es el índice del bloque en la vista; una fila sin bloque no se puede expresar así. Pasa a ser una referencia de nodo:

```ts
type Selection = { node: NodeId } | { otherOf: NodeId };   // «Otros ficheros» de una carpeta
```

- `Explorer` guarda `selection`, `children` (la última respuesta de `getChildren` del foco) y deriva `selectedBlock` (índice en la vista o `undefined`) para el anillo del icicle, y `selectedRow` para la lista.
- La tarjeta toma los datos del bloque si existe, o de la fila (todas las filas son hijos directos del foco: ruta = ruta del foco + separador + nombre, sin `get_node`).
- Al cambiar de foco se piden `getView` y `getChildren(focus, 200)` en paralelo; la respuesta vieja se descarta por foco y `generation`, como la vista. La selección vuelve al foco, como en 1.4b.
- `Icicle.svelte` sigue recibiendo `selected` como índice (sin cambios en `keys.ts`); la pantalla traduce.

### D6 · Componentes `FolderRow` y `ContextMenu`

- **`FolderRow`** (`lib/components/`): props `color` (token `kind.*`), `name`, `size` (texto), `fraction`, `file?`, `dim?` («Otros ficheros»), `selected?`, `openLabel?` (si está, botón `IconButton` con `chevron-right` que llama a `onopen`), `label` (nombre accesible completo), `onselect`, `oncontextmenu`; y huecos `leading` / `trailing` vacíos para la casilla (2.2) y el candado (2.1). Alto `target.min` (44 px). La fila es `role="option"` dentro del `role="listbox"` del panel (`aria-selected`); el botón de abrir es un hermano fuera del árbol de opciones, alcanzable con el ratón (Intro hace lo mismo desde el teclado), para no anidar elementos interactivos.
- **`ContextMenu`**: props `x`, `y`, `bounds`, `header?` (`name`, `size`, `path` completo, recortado con `truncateMiddle`), `items: ({ id, label, icon, shortcut?, disabled?, badge? } | 'separator')[]`, `onselect(id)`, `onclose()`, `label` (nombre accesible). Colocación con una función pura `placeMenu` (reutiliza la lógica de `placeTooltip`: refleja en cada eje). `bg.raised`, `border.strong`, `shadow.menu`, `radius.10`; hover `bg.menu-hover`. Cierre por clic fuera con un `pointerdown` en `window` registrado al abrir.
- *Al implementar*: el icono de fichero de `FolderRow` va a la derecha, en el hueco del botón de abrir (como en la mesa 3.7), y es decorativo (el nombre accesible ya dice «Fichero»). El foco visible de la fila es la sombra `shadow.row-focus` sobre la fila entera (`:has(> .option:focus-visible)`). `ContextMenu` gana `autofocus` (por defecto `true`; el catálogo lo apaga en sus menús estáticos) y localiza sus elementos por `data-index`. `placeMenu` es `placeTooltip` con el punto como ancla y sin separación; `nextEnabled` (pura) salta separadores y deshabilitados.
- Los dos entran en `/catalog` y en `ui/e2e/components.dev.test.ts` (capturas, teclado del menú, reflejo junto al borde) antes de usarse. Tokens nuevos solo si la mesa usa valores que no existan (p. ej. ancho del menú `menu.width` y alto máximo del panel); se añaden a `tokens.json` primero.

### D7 · Panel, teclado de la lista y menú en la pantalla

- *Feedback del usuario* (tras la primera implementación): (1) con la ventana maximizada no debe haber scroll de página: el Explorador mide `100dvh`, el cuerpo ocupa lo que queda, la columna derecha tiene `max-height: 100%` y la lista se encoge con scroll propio (mínimo tres filas); se retira el token `panel.list-max`. En el canvas (mesas de 1440 × 1060) la lista ya llegaba al borde, así que no cambia. (2) Botón «Subir a <carpeta de arriba>» (`IconButton` con flecha arriba) en la cabecera del panel cuando el foco no es la raíz, simétrico al «>» de entrar de cada fila.
- **Panel** (`Card`): título «Dentro de <foco>» (en versalitas como la mesa, con el nombre recortado), «N elementos» (`total` + 1 si `loose_bytes > 0`), lista con scroll propio (alto máximo hasta el final de la ventana). Filas: `items` y «Otros ficheros» intercalado por tamaño; si `rest_count > 0`, fila final no interactiva «y 1.800 más · 9,0 GB». Barra de cada fila: `bytes / foco.bytes`. Botón de entrar solo en carpetas con `has_children`. Carpeta vacía: texto «No hay nada dentro».
- **Teclado de la lista** (`lib/explore/list-keys.ts`, puro): tabindex itinerante en la fila seleccionada (o la primera); ↑/↓, Inicio, Fin seleccionan; Intro entra; Retroceso sube. La fila activa se desplaza a la vista (`scrollIntoView({ block: 'nearest' })`).
- **Menú**: el icicle gana `oncontextmenu(index, x, y)` en la capa accesible (`contextmenu` del ratón y `Shift+F10` / `ContextMenu` del teclado, con la posición del bloque); la fila igual. La pantalla abre un único `ContextMenu` con `header` del elemento y los elementos «Mostrar en Finder» / «Mostrar en el Explorador» (según `appInfo().os`, icono `folder`) y «Copiar ruta» (icono `copy`). Abrir el menú selecciona el elemento. Al cerrar, el foco vuelve al bloque o fila de origen. Los atajos de la mesa 3.2 no se muestran (no existen todavía).
- **Avisos**: un `Toast` en la esquina inferior (cola de uno: el nuevo sustituye al anterior), `success` «Ruta copiada» (3 s) y `error` con el texto de `ActionError` («Ya no está en el disco: se ha movido o borrado desde el análisis»; `failed` → título traducido + `detail` en mono). `scanNotOpen` lleva al estado «No hay ningún análisis abierto» de 1.4b.
- *Al implementar*: «Mostrar en Finder / el Explorador» se elige por la ruta analizada (`C:\…` → Windows), como las rutas, en lugar de `appInfo().os` (el mock devuelve `mock`). El menú vive en coordenadas de la pantalla (`main` con `position: relative`) y el aviso, en una capa fija abajo a la izquierda con un botón «Cerrar aviso». El icicle ignora el `contextmenu` que el navegador puede lanzar justo después de Mayús+F10 (500 ms; el instante inicial es `-Infinity`: con 0, los clics derechos de los primeros 500 ms tras cargar se perdían, lo detectó `e2e/panel.test.ts`). La tarjeta de una fila sin bloque se construye con `rowCard` (ruta del foco + nombre). El estado «carpeta vacía» (mesa 3.26) solo es alcanzable en la raíz de una unidad vacía: una carpeta sin hijos no tiene botón de entrar ni se puede convertir en foco; se prueba con vitest (`panel.test.ts`) y no con Playwright.
- **Alternativa descartada**: menú nativo de Tauri (`Menu::popup`): no comparte diseño con la mesa, no admite la cabecera ni la badge de IA y obliga a pasar los textos traducidos al backend.

### D8 · Textos

Nuevos en `es.ts` / `en.ts` (grupo `explore.panel` y `explore.menu`): «Dentro de {name}» / «Inside {name}», «{n} elementos» / «{n} items» (plural), «y {n} más» / «and {n} more», «No hay nada dentro» / «Nothing inside», «Entrar en {name}» / «Open {name}», nombre accesible de la lista («Contenido de {name}» / «Contents of {name}») y del menú («Acciones de {name}» / «Actions for {name}»), «Copiar ruta» / «Copy path», «Ruta copiada» / «Path copied», `actionErrors.*` («Ya no está en el disco» / «It’s no longer on the disk»…), y la ayuda de uso nueva. «Mostrar en Finder / el Explorador» ya existen. Glosario de 04-diseno-ui §2.9: Copiar ruta, Ruta copiada, Dentro de, elementos.

## Risks / Trade-offs

- **[Selección por nodo en lugar de índice]** toca el estado de 1.4b → `Icicle` y `keys.ts` no cambian; la traducción nodo ↔ índice es una función pura probada.
- **[`reveal` en la raíz de la unidad]** puede comportarse distinto en cada SO → comprobación manual en las dos máquinas; si no es útil, se deshabilita para la raíz y se anota.
- **[Plugins desde Rust sin permisos en la webview]** → si el plugin exigiera permiso aun usado desde Rust, se añade solo el permiso concreto (`opener:allow-reveal-item-in-dir`) y se anota como desviación.
- **[Lista de 200 filas]** en vez de todas → el usuario ve el resto como total; si hace falta ver más, se propone paginar más adelante.
- **[Portapapeles en Linux/CI]** no aplica (solo macOS y Windows); las pruebas de Rust no tocan el portapapeles real: la función pura devuelve la ruta y el comando la escribe.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `01-funcional.md` | RF-EXP-7: la lista llega con 1.5 (queda solo Espacio para 2.2). RF-EXP-9: en 1.5 el menú tiene «Mostrar en…» y «Copiar ruta»; «Marcar para borrar» con 2.2 y «¿Qué es esto?» con 4.4. RF-EXP-4: lista limitada a 200 filas más una fila de resto |
| `02-arquitectura.md` | §4.2: `children_by_size` (orden, selección parcial, coste). §5.1: `get_children`, `reveal_in_file_manager`, `copy_path` con `scan_id`, `Children`, `ActionError`, `TreeError::invalidLimit`, plugins usados desde Rust. §6: panel, selección por nodo, teclado de la lista, menú contextual propio, avisos, mock (`&gone=`, `__barrenderoMockActions`). §7: pruebas nuevas y medición de `bench view` |
| `03-planificacion.md` | Fila 1.5 marcada como hecha al archivar (y alcance real: sin «Marcar» ni IA en el menú); §5 «Siguiente paso» → 2.1 |
| `04-diseno-ui.md` | §2.6: `FolderRow` y `ContextMenu` hechos en 1.5 con sus variantes; nota del Explorador de 1.5. §2.7: teclado de la lista y del menú. §2.9: términos nuevos. §4 nivel 2: mesas 3.19–3.27 |
| `design-hifi/` | Mesas 3.19–3.27, ajuste `alcance = "1.5"` de `Explorer`, fuentes y versión del canvas en `sources/`, sección «Explorador de 1.5» del `README.md` |
| `ui/fixtures/README.md` | `&gone=`, `__barrenderoMockActions`, carpeta vacía en `edge-cases` y hojas sin detallar en el panel |
| `README.md` (raíz) | Estado del proyecto (hito 1 completo) |
