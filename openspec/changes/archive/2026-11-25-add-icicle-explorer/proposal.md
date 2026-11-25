# Proposal

## Why

Desde 1.4a el núcleo entrega vistas recortadas y clasificadas del árbol (`get_view`, `get_node`, `get_tree_summary`), pero el usuario sigue acabando cada análisis en una pantalla provisional con cuatro cifras: no puede ver **qué** ocupa el disco. Este change construye el Explorador: el icicle que es el corazón de la app («el tamaño es la interfaz», 04-diseno-ui §1) y sobre el que 1.5 (panel y menú contextual) y el hito 2 (marcar y borrar) se apoyan.

**Hito 1 · change 1.4b** de `docs/03-planificacion.md`. Depende de 1.4a `add-folder-views` (archivado), que a su vez depende de 1.3 y 1.3b. Desbloquea 1.5 `add-folder-panel` y 4.2 `add-treemap-view`.

Requisitos que cubre (`docs/01-funcional.md` §4.3):

- **RF-EXP-1**: icicle de arriba abajo con 4 niveles (el núcleo acepta 2–5; la UI fija 4 hasta que haya Ajustes).
- **RF-EXP-2**: clic en un bloque con subcarpetas → pasa a ser el foco; clic en la fila superior → sube; ruta de navegación siempre visible.
- **RF-EXP-3**: color por tipo con leyenda (los nombres de los tipos llegan aquí a los diccionarios).
- **RF-EXP-5** (en parte): barra de la unidad con «En uso» y «Libre». Los segmentos «En Papelera» y «Marcado», el «libre tras borrar» y «Vaciar Papelera…» llegan con el hito 2 (2.2, 2.3 y 2.5).
- **RF-EXP-7** (en parte, adelantado de 1.5 por decisión del usuario): teclado en el icicle con un único punto de tabulación (←/→ hermanos, ↓ o Intro entrar, ↑ o Retroceso subir). Espacio (marcar) y el teclado de la lista siguen en 1.5 y 2.2.
- **RF-EXP-10**: los ficheros grandes se ven como bloques de fichero (icono, sin hijos).
- **RF-SCN-4** (cierre): los resultados, completos o parciales, se abren en el Explorador y desaparece la pantalla provisional.
- **RNF-2**: navegación y animaciones a 60 fps con 2 M de nodos cargados (con el backend simulado y con el real).
- **RNF-7**: capa accesible sobre el Canvas, foco visible, «reducir movimiento». **RNF-9**: todo texto nuevo en español y en inglés.

## What Changes

- **Diseño (canvas)**: mesas de los estados del Explorador que toca este change (normal sin marcadas ni Papelera, foco profundo con ruta larga, nombres muy largos, carpeta con 1 hijo, carpeta con 2.000 hijos pequeños, ficheros grandes, tooltip, cargando, análisis parcial, análisis no abierto) y tipos del canvas alineados con las reglas del núcleo (pendiente de 1.4a). Se exportan a `docs/design-hifi/` antes de maquetar.
- **Componentes base** (en `/catalog` antes de usarse): `Legend` (colores por tipo + «Fichero ≥ 1 GB») y `Tooltip` (nombre, tamaño y ruta).
- **Visualización** `ui/src/lib/viz/icicle/`: icicle en Canvas 2D con `devicePixelRatio`, filas del diseño, etiquetas solo en bloques anchos, bloque seleccionado con anillo, «Otros ficheros» atenuado, bloques de fichero con icono; interpolación entre vistas (`motion.resize`, 0 ms con «reducir movimiento»); búsqueda del bloque bajo el puntero por fila; capa accesible de botones sincronizada con los bloques, con tabindex itinerante y flechas.
- **Pantalla Explorador** `routes/explore/[scanId]` (sustituye a la provisional): cabecera (logo que vuelve a Unidades, nombre de la unidad, «Analizado hace … · N ficheros», «Análisis parcial» si lo es, «Reanalizar»), barra de la unidad (En uso / Libre), migas, icicle, leyenda, ayuda de uso y, como única columna derecha, la tarjeta de selección (nombre, ruta, tamaño, % del disco, tipo, badge «Fichero»). Estados: cargando, análisis no abierto (tras recargar o cerrar) y cualquier otro rechazo del backend traducido.
- **Backend simulado**: árbol `huge` generado en código (2 M de carpetas, `?tree=huge`) para medir RNF-2 en el navegador.
- **Se elimina** la pantalla provisional de resultados y `lib/scan/session.ts`: el Explorador lee todo del árbol que guarda el backend.
- **Textos** nuevos en `es.ts` y `en.ts`: nombres de los tipos, «Otros ficheros», migas, cabecera, tarjeta de selección, tooltip, ayuda, estados y los códigos de `TreeError`. Términos nuevos al glosario de 04-diseno-ui §2.9.
- **Sin cambios en Rust**: los comandos de 1.4a bastan. Si el icicle necesitase otro dato, se anota como desviación.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: se añaden los requisitos de la pantalla Explorador (icicle, foco y subir, migas, color y leyenda, ficheros grandes, «Otros ficheros», tarjeta de selección, tooltip, barra de la unidad, teclado y capa accesible, animación, estados de carga y error, rendimiento con 2 M de nodos).
- `disk-scan`: se retira el requisito «Resultados provisionales»; los resultados se abren en el Explorador.
- `design-system`: se añaden los componentes base `Legend` y `Tooltip`.

## Fuera de alcance

- **Panel de detalle con la lista de hijos** (`FolderRow`), menú contextual (`ContextMenu`), «Mostrar en Finder / Explorador», «Copiar ruta» y Espacio: 1.5 `add-folder-panel`.
- **Marcar, panel «Para borrar»**, segmentos «Marcado» y «En Papelera» de la barra, «libre tras borrar», «Vaciar Papelera…» y candado de rutas protegidas: hito 2 (2.1–2.5).
- **Selector de unidad** en la cabecera y botón «Sugerencias»: no hay ninguna planificación que los necesite antes de 4.1; para cambiar de unidad se vuelve a Unidades.
- **Elegir la profundidad** del icicle: fija en 4 hasta que exista una pantalla de Ajustes.
- **Estado «análisis desfasado»**: 3.4 `add-fs-sync`. **Treemap**: 4.2.
- **Cambios en el núcleo o en los comandos IPC**.

## Tamaño

**M-L** (≈ 3 sesiones): mesas del canvas; `Legend` y `Tooltip`; el icicle en Canvas con animación, búsqueda y capa accesible; la pantalla con sus estados; medición de RNF-2. Está en el límite de la regla de ~3 sesiones; si el icicle se alarga, la división natural sería sacar la animación entre vistas y la medición con `huge` a un change aparte, y se propondría antes de seguir.

## Impact

- **Código**: `ui/src/lib/viz/icicle/` (nuevo: geometría, dibujo, búsqueda, interpolación, capa accesible), `ui/src/lib/components/` (`Legend`, `Tooltip`, `index.ts`), `ui/src/routes/catalog/Components.svelte`, `ui/src/routes/explore/[scanId]/+page.svelte` (reescrita), `ui/src/routes/scan/[id]/+page.svelte` (deja de usar `session.ts`), `ui/src/lib/scan/session.ts` (se borra), `ui/src/lib/explore/` (lógica pura de la pantalla), `ui/src/lib/ipc/mock-tree.ts` (árbol `huge`), `ui/src/lib/i18n/messages/{es,en}.ts`, `ui/src/lib/design/tokens.json` (alturas de fila y umbral de etiqueta del icicle, si no existen).
- **IPC**: ninguno nuevo; se usan `getTreeSummary`, `getView`, `getNode` y `listDrives`.
- **Dependencias**: ninguna nueva.
- **Pruebas**: vitest (geometría y búsqueda por fila, interpolación, navegación con flechas, ruta del tooltip, textos de la pantalla, `huge`), Playwright (capturas por estado en español, recorridos de clic, migas y teclado, capturas en inglés en `i18n.test.ts`, componentes en `components.dev.test.ts`), medición de fotogramas con `huge`.
- **Docs**: `01-funcional` (RF-EXP-5 y RF-EXP-7 por partes, RF-SCN-4), `02-arquitectura` §6, `03-planificacion` (fila 1.4b y 1.5, §5), `04-diseno-ui` §2.6, §2.9 y §4, `design-hifi/` (mesas del Explorador), `ui/fixtures/README.md`, `README.md` (ver «Impacto en docs/» del design).
