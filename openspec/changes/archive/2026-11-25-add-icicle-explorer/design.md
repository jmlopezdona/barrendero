# Design

## Context

- **Datos** (1.4a `add-folder-views`): `getTreeSummary(scanId)`, `getView(scanId, focus, depth, minFraction)` y `getNode(scanId, node)` en `Backend`, con el mismo contrato en `tauri.ts` y en el mock (`mock-tree.ts`). La vista es plana, **ordenada por nivel y por `offset`**, con `offset` y `width` relativos al foco en [0, 1], `parent` como índice en `nodes`, `ancestors` para las migas, `other` para «Otros ficheros» (sin id ni nombre) y como mucho 1.400 bloques. La raíz se llama como la ruta analizada (`/`, `C:\`); la UI la nombra como la unidad. Los rechazos son `TreeError` (`scanNotOpen`, `noSuchNode`, `invalidDepth`, `invalidFraction`, `notAFolder`).
- **Pantalla provisional** (1.3): `routes/explore/[scanId]` lee el resumen de `lib/scan/session.ts`, que rellena la pantalla Analizando con `rememberResult`. Tras recargar no hay nada.
- **Componentes base** disponibles: `Breadcrumbs`, `UsageBar` (`stacked` con `trash` y `marked` opcionales), `Badge`, `Card`, `Button`, `IconButton`, `Icon`, `Skeleton`, `PathBox` (ruta recortada por el centro con `truncateMiddle` de `lib/scan/paths.ts`). Tokens del icicle ya existentes: `bg.sunken`, `kind.*`, `text.on-kind`, `focus.ring`, `shadow.block-edge`, `shadow.block-selected`, `overlay.block-edge`, `radius.6`, `stroke.3`, `motion.resize` y `resizeDuration()` en `tokens.ts`.
- **Diseño validado**: `docs/design-hifi/03-explorador.png` (estado inicial) y `03.7-ficheros-grandes.png`, fuente `docs/design-hifi/sources/Explorer.dc.html`. El canvas dibuja el icicle con botones HTML: filas de 48 / 76 / 66 / 58 px, separación de 3 px (`border-right` en `bg.sunken`), radio 6, etiqueta (nombre 13/600 + tamaño mono) solo si el bloque mide > 6,5 % del ancho, relleno 8 × 10 px si > 3 %, «Otros ficheros» con opacidad 0,55, fichero con borde interior `overlay.block-edge` e icono, seleccionado con anillo interior de 3 px `focus.ring`, «↑ » delante del nombre del foco si no es la raíz. Clic en fila 0 sube; con hijos, entra; si no, selecciona. Los tipos del canvas van a mano y difieren de las reglas del núcleo (anotado en 1.4a).
- **Decisiones del usuario** para este change: columna derecha solo con la tarjeta de selección (04-diseno-ui §2.6); profundidad fija en 4; cabecera mínima (sin selector de unidad ni «Sugerencias»; con «Reanalizar»); barra de la unidad solo con «En uso» y «Libre»; flechas del icicle adelantadas de 1.5.

## Goals / Non-Goals

**Goals:**

- Sustituir la pantalla provisional por el Explorador del diseño validado, alimentado solo por el backend (vale tras recargar en la app real, porque el árbol vive en Rust).
- Un icicle en Canvas 2D reutilizable por 1.5 (selección y teclado compartidos con la lista) y 2.x (marcadas, recálculo animado), con la lógica (geometría, búsqueda, interpolación, navegación) en TypeScript puro probado con vitest.
- RNF-2 medido con 2 M de nodos.

**Non-Goals:**

- Lista de hijos, menú contextual, marcar, Papelera, candado: 1.5 y hito 2.
- Cambiar el núcleo o los comandos.
- Cachear vistas en la UI más allá de la actual y la anterior (para la animación).

## Decisions

### D1 · Mesas del Explorador en el canvas, antes de maquetar

Regla de 04-diseno-ui §5.1: no se maqueta sin mesa. En la página «Explorador · estados» del canvas se añaden, partiendo de `Explorer.dc.html` con un ajuste nuevo `alcance = "1.4b"` que oculta lo que aún no existe (lista de hijos, «Para borrar», segmentos de borrado, «Vaciar Papelera…», «Sugerencias», desplegable de unidad):

| # | Mesa (`Explorer*.dc.html`) | Captura |
|---|---|---|
| 3.9 | Normal (1.4b): cabecera mínima, barra En uso / Libre, icicle, leyenda, ayuda «Clic: entrar · flechas: moverse · Retroceso: subir», tarjeta de selección (`ExplorerAlcance`) | `03.9-explorador-1.4b.png` |
| 3.10 | Nombres muy largos, tildes, eñes y emoji, carpeta sin permiso (`ExplorerNombres`) | `03.10-nombres-largos.png` |
| 3.11 | Foco profundo: 12 niveles, migas en dos líneas (`ExplorerProfundo`) | `03.11-foco-profundo.png` |
| 3.12 | Carpeta con un solo hijo (`ExplorerUnHijo`) | `03.12-un-hijo.png` |
| 3.13 | Carpeta con 2.000 hijos pequeños: solo el foco y el hueco (`ExplorerMiles`) | `03.13-miles-de-hijos.png` |
| 3.14 | Tooltip de un bloque sin etiqueta, reflejado junto al borde derecho (`ExplorerTooltip`) | `03.14-tooltip.png` |
| 3.15 | Cargando: esqueleto de cabecera, barra, icicle y tarjeta (`ExplorerCargando`) | `03.15-cargando.png` |
| 3.16 | Análisis parcial: badge en la cabecera (`ExplorerParcial`) | `03.16-parcial.png` |
| 3.17 | Sin análisis abierto (`ExplorerSinAnalisis`) | `03.17-sin-analisis.png` |
| 3.18 | Windows 11: `C:`, rutas `C:\…` (`ExplorerWindows14b`) | `03.18-windows.png` |

*Al implementar*: el caso «1 hijo / 2.000 hijos» y «foco profundo / nombres largos» se separaron en una mesa cada uno (10 mesas en lugar de 8). Las mesas de casos extremos usan el árbol de `ui/fixtures/trees/edge-cases.json` en una unidad externa «Casos extremos» de 500 GB (`seedEdge` en el canvas, `ui/fixtures/drives/edge-cases.json` en el mock). El tooltip se coloca **debajo del bloque** (no del puntero), alineado con el puntero y reflejado si no cabe, para no tapar el bloque. Versiones 15 a 17 del canvas (en la 16 y la 17, el árbol de casos extremos se alineó con el fixture: carpetas de 5 MB, «Miles de carpetas» antes que «Una sola carpeta» por nombre, como en el núcleo, y 7.659 ficheros).

- Los tipos de `seedMac` y `seedWin` se alinean con las reglas del núcleo (`~/Library/Developer` Desarrollo, `Application Support/Docker` Cachés, `.iso` Aplicaciones); se reexportan las mesas 3 y 3.1–3.8 afectadas por el cambio de color. Las mesas 3–3.8 siguen siendo la referencia de 1.5 y del hito 2.
- El usuario valida las mesas antes de la tarea de maquetación. Se exportan con el método de `docs/design-hifi/README.md` y se guardan las fuentes y la versión nueva del canvas en `sources/`.
- **Alternativa descartada**: maquetar directamente con `Explorer.dc.html` ocultando partes a ojo; los estados de carga, error, tooltip y casos límite no existen en el canvas y la regla lo prohíbe.

### D2 · Tokens nuevos del icicle

Valores del canvas que aún no son tokens, añadidos a `tokens.json` (grupo `size`, salvo indicación) antes de usarse y visibles en `/catalog`:

- `icicle.row-0` … `icicle.row-4` = 48, 76, 66, 58, 52 px (alto de cada fila; la 4 solo con profundidad 5). Nombres planos (`row-0`, no `row.0`) para que `/catalog` los liste como el resto de tamaños.
- `icicle.gap = 3` (alias de `stroke.3`): separación entre bloques y entre filas.
- `icicle.label-min = 64` px: ancho mínimo para dibujar la etiqueta (02-arquitectura §6.3; el canvas usa 6,5 % ≈ 89 px a 1.370 px, y 64 px es lo documentado y deja leer «Libr…»). `icicle.pad-min = 40` px: ancho mínimo para el relleno de la etiqueta.
- `opacity.other = 0.55` (nuevo grupo `size.opacity`, tipo `number`, `--bz-opacity-other`): «Otros ficheros».
- `tooltip.max = 360` px: ancho máximo del tooltip.

`design-coverage.test.ts` no cambia (no hay colores nuevos). El Canvas lee `tokens.*` de `tokens.ts`; el CSS, `--bz-*`.

### D3 · Componentes base `Legend` y `Tooltip`

- `Legend`: `items: { color: string /* nombre de token kind.* */; label: string }[]`, `fileLabel?: string` (añade el elemento con el icono `file` de Lucide), `label: string` (nombre accesible de la lista, `<ul>`). Muestras de 10 × 10 px, `radius.3`, `aria-hidden`.
- `Tooltip`: `name`, `size`, `path` (completo; se recorta con `truncateMiddle` a `tooltip.max`), `x`, `y`, `bounds: { width; height }`; `role="tooltip"`, `pointer-events: none`, sobre `bg.raised` con `border.strong` y `shadow.menu`. Se coloca a 12 px abajo-derecha del punto y se refleja en cada eje si no cabe. La lógica de colocación es una función pura (`placeTooltip`) probada aparte. *Al implementar*: recibe el bloque (`anchor`) y la `x` del puntero en lugar de un punto, y se coloca **debajo del bloque** (`space.6` de separación) para no taparlo; la ruta se recorta a 44 caracteres (`maxPathChars`), lo que cabe en `tooltip.max` en `mono-sm`.
- Los dos entran en `/catalog` y en `ui/e2e/components.dev.test.ts` (capturas y, en `Tooltip`, el reflejo junto al borde) antes de usarse en la pantalla. Sin textos propios (los recibe), sin IPC.
- `truncateMiddle` se mueve de `lib/scan/paths.ts` a `lib/format/path.ts` porque ya lo usan tres sitios; `lib/scan/paths.ts` lo reexporta o se actualizan los imports.

### D4 · Icicle: módulo `lib/viz/icicle/`

Separado en lógica pura (vitest, sin DOM) y un componente fino:

- **`layout.ts`**: de `View` + ancho en px + alturas de fila → `Block[]` con `x`, `y`, `w`, `h` en px CSS, índice de fila, `showLabel` (`w ≥ icicle.label-min`) y `pad`. Conserva el orden de la vista (nivel, offset), así que cada fila es un tramo contiguo: `rows[i] = { start, end }`.
- **`hit.ts`**: `blockAt(layout, x, y)`: fila por `y` (alturas acumuladas) y búsqueda binaria por `x` en su tramo. O(log n). Los huecos devuelven `undefined`.
- **`tween.ts`**: interpolación entre la vista anterior y la nueva. Los bloques se emparejan por `id` (los «Otros ficheros», por `parent` id + `other`). Al **entrar** en un bloque, la vista anterior se transforma con la escala que lleva ese bloque a `[0, 1]` y la fila de ese bloque a la fila 0, y los bloques nuevos parten de ahí; al **subir**, al revés (la vista nueva se calcula y los bloques del foco antiguo parten de su posición dentro del nuevo). Los que solo existen en una de las dos vistas aparecen o desaparecen con opacidad. Curva `cubic-bezier(.2,.8,.2,1)` evaluada en TS; duración `resizeDuration()` (0 con «reducir movimiento»: se pinta la vista final).
- **`draw.ts`**: dibuja una lista de bloques en un `CanvasRenderingContext2D` escalado por `devicePixelRatio`: rectángulo redondeado (`radius.6`) del color `kind.*`, opacidad de «Otros ficheros», borde interior de fichero (`overlay.block-edge`, 2 px), anillo del seleccionado (`focus.ring`, 3 px interior), etiqueta (nombre `type.weight.semibold` 13 px Inter y tamaño `mono-sm`, en `text.on-kind`, recortados con «…» midiendo con `measureText`, con caché de medidas por texto), icono de fichero (trazo de Lucide `file` como `Path2D` precalculado) y «↑ » en el foco si no es la raíz. Un fotograma redibuja todo el Canvas (≤ 1.400 rectángulos).
- **`keys.ts`**: navegación pura sobre la vista: `next(view, current, key)` → `{ select?: index; focus?: id; up?: true }`. ←/→ dentro de la fila (sin salir de ella), ↓ primer hijo visible (`parent === current`), ↑ el padre (en la fila 0, nada), Intro entra si `hasChildren` y no es fichero ni `other`, Retroceso sube el foco.
- **`Icicle.svelte`** (en `lib/viz/icicle/`, no en `components/`: tiene estado de animación, pero sigue sin IPC): props `view`, `selected` (índice o id), `labels` (textos de «Otros ficheros», fichero, sin permiso, nombre de la raíz, nombre accesible de la región), `formatSize`, callbacks `onselect`, `onfocus` (entrar), `onup` y `onhover`. Usa `ResizeObserver` para el ancho y `requestAnimationFrame` para la animación; redibuja al cambiar `view`, `selected`, ancho o dpr.
- **Capa accesible** (02-arquitectura §6.5): un `<div role="group">` encima del Canvas con un `<button>` transparente por bloque visible, posicionado con `x/y/w/h`, `tabindex="-1"` salvo el activo (`0`), `aria-label` con nombre, tamaño, «Fichero» / «Otros ficheros» / «sin permiso», `aria-current` en el seleccionado. Recibe clics y teclas, así que el puntero y el teclado comparten la misma lógica (`hit.ts` solo hace falta para el tooltip y el cursor). El foco visible es el anillo del `focus.ring` del propio Canvas más `outline` del botón activo. Una región `aria-live="polite"` anuncia el foco nuevo («Mostrando Users»). Durante la animación los botones ya están en su posición final.
- **Alternativas descartadas**: botones HTML como en el canvas sin Canvas 2D (1.400 nodos DOM animados no llegan a 60 fps y 02-arquitectura §6 fija Canvas); dibujar con WebGL (innecesario para ≤ 1.400 rectángulos); interpolar solo con CSS sobre la capa accesible (la capa no se ve).

### D5 · Pantalla Explorador (`routes/explore/[scanId]`)

- **Carga**: `getTreeSummary(scanId)` y `listDrives()` en paralelo; la unidad es la de `mountPoint === summary.rootPath` (si no está, se nombra por la ruta y no hay barra). Después `getView(scanId, summary.root, 4, 0.003)`. Mientras, el estado de carga (D1, mesa 3.15). *Al implementar*: el esqueleto se dibuja en la pantalla con `bg.raised` y las filas del icicle, sin `Skeleton` (que tiene la forma de `DriveCard`), y el mock gana `&load=<ms>` para capturarlo.
- **Estado** en `lib/explore/state.svelte.ts` (`$state`): `focus`, `selection` (`{ id } | { otherOf: id }`), `view`, `previousView`, `hovered`. Navegar pide la vista nueva; mientras llega no se bloquea la UI, y una respuesta vieja (por `focus` distinto al pedido, o por `generation` menor) se descarta. La selección pide `getNode` (fichero o carpeta) para la ruta completa y los conteos; «Otros ficheros» usa el `getNode` de su carpeta y le añade su tamaño. *Al implementar*: la selección es el **índice del bloque en la vista** y la ruta se construye en la UI con `ancestors` y la cadena de `parent` (`nodePath`), igual que la del tooltip, así que el Explorador no llama a `getNode`: ni una petición por clic ni carreras entre selección y respuesta. `getNode` sigue en el contrato para 1.5 (conteos de ficheros y carpetas del panel).
- **Lógica pura** en `lib/explore/` (recibe `t` y el idioma): `cardTexts` (porcentaje del disco = `bytes / drive.space.totalBytes`, nombre del tipo, ruta), `crumbs` (raíz → nombre de la unidad), `tooltipPath` (ruta construida con `ancestors` + la cadena de `parent` de la vista y el separador del SO, sin pedir nada al backend), `headerMeta` («Analizado hace 2 min · 1,9 M ficheros»; la hora del análisis la da la pantalla Analizando al navegar: se guarda en `sessionStorage` por `scanId`, y si no está se omite «hace…»).
- **Cabecera**: botón de la app (logo, `aria-label` «Volver a Unidades») → `closeScan` y `/`; nombre de la unidad como texto (sin desplegable); meta; `Badge` `review` «Análisis parcial» si `!summary.complete`; «Reanalizar» → `closeScan` y `/scan/<driveId>`.
- **Barra**: `UsageBar mode="stacked"` con `used` y `total` del `Drive`, sin `trash` ni `marked`; leyenda «En uso» / «Libre». Cifra grande «212 GB libres de 995 GB».
- **Columna derecha**: tarjeta de selección (`Card` con color, nombre, `Badge` «Fichero», `PathBox`-like en mono recortada, tamaño grande y «78,0 % del disco · Sistema»). Sin «Dentro de…» ni «Para borrar».
- **Errores**: `scanNotOpen` → mesa 3.17 («No hay ningún análisis abierto» + «Volver a Unidades»); el resto de `TreeError` → mismo estado con el texto de su código. Los textos de los códigos se añaden a `t.treeErrors`.
- **Pantalla Analizando**: deja de llamar a `rememberResult` y navega a `/explore/<scanId>`; se borran `lib/scan/session.ts` y los textos `t.results.*` que ya no se usan.

### D6 · Árbol `huge` y medición de RNF-2

- `mock-tree.ts` gana `?tree=huge`: un árbol **generado en código** (no JSON) de 2 M de carpetas con forma de disco real (raíz con ~10 hijos, ramificación decreciente, tamaños con cola larga por una semilla fija), construido directamente en la arena del mock. Si la arena de objetos de `MockTree` no aguanta 2 M de nodos (memoria o > 3 s de construcción), se pasa a arrays tipados (`Uint32Array` / `Float64Array`) solo en el generador; se anota aquí.
- **Medición**: una prueba Playwright (`ui/e2e/perf.test.ts`, fuera de las capturas) abre el Explorador con `huge`, entra y sube 20 veces y recoge con `performance.now()` el tiempo de cada `draw` (expuesto en `window.__barrenderoIcicleStats` solo con el mock) y del clic a la vista nueva. Criterio: mediana de fotograma < 16 ms y clic → vista < 100 ms. Se anota el resultado de las dos máquinas aquí. En la app real se comprueba a mano con el análisis de la unidad de arranque (tareas de comprobación).

### D7 · Textos

Nuevos en `es.ts` / `en.ts` (grupo `explore`): nombres de los seis tipos (`kind.sys` → «Sistema» / «System», «Documentos» / «Documents», «Cachés» / «Caches», «Desarrollo» / «Development», «Multimedia» / «Media», «Aplicaciones» / «Apps»), «Otros ficheros» / «Other files», «Fichero» / «File», «Fichero ≥ 1 GB» / «File ≥ 1 GB», «Sin permiso» / «No permission», «libres de» / «free of», «En uso» / «Used», «Libre» / «Free», «Análisis parcial» / «Partial scan», «Analizado hace …» / «Scanned … ago», «Reanalizar» / «Rescan», «% del disco» / «of disk», ayuda de uso, «Mostrando …» / «Showing …», nombres accesibles (región del mapa, ruta, leyenda, tarjeta) y `treeErrors.*`. Los términos nuevos (Reanalizar, Otros ficheros, Análisis parcial, tipos) se añaden al glosario de 04-diseno-ui §2.9 antes de usarse.

## Risks / Trade-offs

- **[Animación entre vistas con bloques que aparecen y desaparecen]** puede verse confusa → emparejado por id y fundido de los que no casan; si en la revisión con la mesa no convence, se reduce a interpolar solo los bloques comunes.
- **[Capa accesible con hasta 1.400 botones]** cuesta al reconstruirse en cada vista → se reconstruye solo al cambiar de vista (no en cada fotograma), con `{#each}` por clave; medido en D6.
- **[Etiquetas en Canvas]** no escalan con el zoom del texto del sistema → el lector de pantalla y el tooltip cubren el contenido; el zoom del webview sí escala (dpr).
- **[Tamaño del change]** en el límite de ~3 sesiones → división prevista en la propuesta (animación y `huge` aparte) si se alarga.
- **[Hora del análisis solo en `sessionStorage`]** → tras cerrar la app no hay «hace…»; aceptable hasta 3.3 `add-scan-cache`, que guardará la fecha.
- **[Fuentes en Canvas]** `measureText` antes de que cargue Inter mide con otra fuente → se espera a `document.fonts.ready` antes del primer dibujo.

### Desviaciones al implementar

- **Migas largas**: un nombre de 200 caracteres partía un nivel de la ruta en dos líneas centradas. `Breadcrumbs` recorta cada nivel con «…» a un token nuevo, `crumb.max = 320 px`, con el nombre completo en el `title` (cambia también en Analizando, sin efecto visible allí).
- **Unidad de casos extremos**: el árbol `edge-cases` es de `/Volumes/Casos extremos`; `ui/fixtures/drives/edge-cases.json` (`?drives=edge-cases`) lista esa unidad (500 GB) para ver sus mesas con barra.
- **`MockTree` sobre un `NodeStore`**: 2 M de objetos no caben con holgura en una pestaña; el árbol `huge` vive en arrays tipados (`mock-huge.ts`, ~80 MB, ~1 s de construcción) y `MockTree` lee los nodos a través de una interfaz que también implementan los fixtures. Mismo algoritmo de vista.
- **Medición**: el Explorador anota cada fotograma y cada vista nueva en `window.__barrenderoIcicleStats` solo si existe (lo crea `perf.test.ts`). Resultado con 2 M de carpetas: en el MacBook, mediana de 0,6 ms por fotograma (máximo 2 ms) y 0,2 ms por vista (máximo 0,7 ms); en el PC con Windows, 0,6 ms (máximo 2 ms) y 0,2 ms (máximo 0,3 ms).
- **«Reanalizar» en el mock**: el backend simulado conserva `?scan=` durante la navegación interna, así que el reanálisis de las pruebas termina enseguida y abre `/explore/2`.
- **Tamaños de la leyenda de la barra** en la fuente normal (no monoespaciada), como en la mesa.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `01-funcional.md` | RF-EXP-5: anotar que «En Papelera», «Marcado» y «libre tras borrar» llegan con el hito 2. RF-EXP-7: flechas, Intro y Retroceso del icicle desde 1.4b; Espacio con 2.2 y la lista con 1.5. RF-SCN-4: quitar la frase de la pantalla provisional |
| `02-arquitectura.md` §6 | Icicle real: módulo `lib/viz/icicle` (layout, hit, tween, draw, keys), capa accesible con tabindex itinerante y región `aria-live`, estado en `lib/explore/`, pantalla Analizando que navega al Explorador sin `session.ts`, mock con `?tree=huge`. §7: pruebas de geometría, búsqueda, interpolación y teclado, y medición de fotogramas con resultados |
| `03-planificacion.md` | Fila 1.4b marcada como hecha al archivar; fila 1.5 sin las flechas del icicle (quedan las de la lista y Espacio); §5 «Siguiente paso» |
| `04-diseno-ui.md` | §2.4: tokens `icicle.*`, `opacity.other`, `tooltip.max`, `crumb.max`. §2.6: `Breadcrumbs` recorta cada nivel. §2.6: `Legend`, `Tooltip` e `Icicle` hechos en 1.4b, con sus variantes. §2.7: teclado del icicle tal como queda. §2.9: términos nuevos del glosario. §4 nivel 2: estado del canvas con las mesas 3.9–3.18 |
| `design-hifi/` | Mesas 3.9–3.18 nuevas, mesas 3 y 3.1–3.8 reexportadas con los tipos alineados con el núcleo, fuentes y versión del canvas en `sources/`, sección «Explorador · estados» del `README.md` |
| `ui/fixtures/README.md` | Árbol `huge`, unidad `edge-cases`, `&load=` y quitar la nota de que 1.4b alinea el canvas (hecho) |
| `README.md` (raíz) | Estado del proyecto (el Explorador funciona) |
