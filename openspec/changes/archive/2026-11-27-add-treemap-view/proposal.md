# Proposal

## Why

El icicle dibuja cada nivel como una fila de 50–75 px de alto, así que una carpeta grande con muchos hijos medianos se lee bien a lo ancho pero el área no cuenta nada: dos carpetas de 40 GB y de 4 GB se distinguen solo por el ancho. Un treemap reparte el área del mapa en proporción al tamaño y deja ver de un vistazo dónde está el espacio, sobre todo con muchos hermanos. RF-EXP-8 lo pide como vista alternativa desde el diseño inicial (decisión 1 de `docs/01-funcional.md` §7), con el mismo estado que el icicle. Se hace ahora porque es el siguiente change de valor añadido cuya dependencia (1.4b `add-icicle-explorer`) está archivada; se adelanta a 3.4 `add-folder-rescan` por decisión del usuario.

## What Changes

- **Treemap anidado con cabeceras** (decisión del usuario): cada carpeta es un rectángulo con una franja de cabecera (nombre y tamaño) y sus hijos dentro, hasta 5 niveles (el máximo de `get_view`; el icicle sigue con 4). Rectángulos *squarified* (lo más cuadrados posible), de mayor a menor. Lo que el backend recorta por pequeño deja su hueco, como en el icicle, para que las áreas sigan siendo proporcionales. Una carpeta sin sitio para sus hijos o para el nombre en su cabecera se pinta lisa, sin sus hijos.
- **Mismo `get_view`, mismo estado**: el treemap consume la vista recortada que pide el Explorador, con 5 niveles en vez de 4 (`get_view(scan, foco, 5, 0,003)`; se cambió al implementar, porque sus bloques grandes quedaban vacíos), y calcula los rectángulos en la UI. Foco, selección, marcadas, carrito, borrado, deshacer y Papelera no cambian: cambiar de vista vuelve a pedir la vista del mismo foco con la profundidad del mapa nuevo y cambia el componente que dibuja. Sin cambios en Rust ni en IPC.
- **Comportamiento del icicle en el treemap**: color por tipo, fichero grande con icono y borde, «Otros ficheros» atenuado, rayado de lo marcado, anillo del seleccionado, resaltado al pasar, tooltip, menú contextual (clic derecho, Mayús+F10, tecla de menú), clic que entra o selecciona, cabecera del foco con «↑» para subir, teclado (←/→, ↑/↓, Intro, Retroceso, Espacio) con un único punto de Tab, capa accesible con los mismos anuncios y animación entre focos con `motion.resize` (sin animación con «reducir movimiento»).
- **Selector Icicle / Treemap** en el Explorador, junto a la ruta de navegación: un control segmentado con icono y nombre, accesible como grupo de opciones. La vista elegida se **recuerda entre arranques** en `localStorage` (decisión del usuario), como el ancho del panel. Sin preferencia, icicle.
- **Alto del treemap**: ocupa el alto que deja la columna del mapa en la ventana, con un mínimo de token; el icicle conserva su alto fijo.
- **Componente base nuevo** `ViewToggle` (presentacional, en `/catalog`) y **tokens nuevos** `treemap.*` (cabecera, relleno, mínimos para anidar y para etiquetar, alto mínimo).
- **Canvas**: alcance `4.2` del Explorador con el selector y mesas nuevas del treemap (normal, foco profundo con ficheros grandes y «Otros ficheros», marcadas con menú, 2.000 hijos, Windows), exportadas a `docs/design-hifi/`. Las mesas de alcances anteriores no cambian.
- **Mock**: `?viz=treemap|icicle` abre el Explorador en esa vista, para desarrollo y pruebas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: requisitos nuevos «Selector Icicle / Treemap», «Vista del mapa recordada», «Treemap anidado», «Alto del treemap», «Entrar y subir en el treemap», «Teclado y alternativa accesible del treemap», «Bloques del treemap como los del icicle», «Animación del treemap» y «Fluidez del treemap con árboles enormes». Se modifica «Selección compartida entre icicle y lista» para que valga para el mapa que esté a la vista.
- `design-system`: requisito nuevo «Selector de vista», el componente base `ViewToggle` con sus estados, su semántica accesible y su entrada en el catálogo.

## Impact

- **Requisitos**: RF-EXP-8 (vista alternativa treemap con el mismo estado). Mantiene en el treemap RF-EXP-2, 3, 7, 9 y 10, RF-DEL-1, 4, 5 y 8, RNF-2 (fluidez), RNF-7 (teclado y lector de pantalla) y RNF-9 (textos en los dos idiomas).
- **Hito y dependencias**: hito 4, change 4.2. Depende de 1.4b `add-icicle-explorer` (archivado); usa además lo de 1.5, 2.2, 2.3b y 3.3c, también archivados. Se hace antes que 3.4 por decisión del usuario.
- **Código**:
  - `ui/src/lib/viz/treemap/`: lógica pura (disposición *squarified* anidada, bloques en px, punto bajo el puntero, animación, dibujo) y `Treemap.svelte`, con las mismas propiedades que `Icicle.svelte`. Reutiliza `icicle/keys.ts`, `icicle/tween.ts` (`cubicBezier`) y `Measurer`.
  - `ui/src/lib/explore/`: preferencia de la vista en `localStorage` (como `panel-width.ts`).
  - `ui/src/lib/components/`: `ViewToggle.svelte`, exportado en `index.ts`.
  - `ui/src/routes/explore/[scanId]/+page.svelte`: selector y elección del componente del mapa.
  - `tokens.json` (y los generados), `/catalog`, diccionarios `es.ts` / `en.ts`, `ui/src/lib/ipc/mock` (`?viz=`).
- **Rust, IPC y formato del análisis guardado**: no cambian.
- **Dependencias nuevas**: ninguna (el *squarified* se escribe a mano, sin `d3-hierarchy`).
- **Capturas**: todas las capturas de Playwright del Explorador cambian por el selector y se regeneran (`-darwin` en el MacBook; `-win32` en el PC con Windows).
- **Docs**:
  - `01-funcional.md`: RF-EXP-8 detallado y decisión 22 de §7;
  - `02-arquitectura.md`: `lib/viz/treemap` en el árbol del repo y la entrada «Treemap» de §6;
  - `03-planificacion.md`: fila 4.2 y paso en §5;
  - `04-diseno-ui.md`: tokens, `Treemap` y `ViewToggle` en el inventario, accesibilidad, estados del Explorador y glosario;
  - `design-hifi/`;
  - `AGENTS.md` y `README.md`: el parámetro `?viz=` del mock.

## Fuera de alcance

- Elegir la profundidad del treemap o del icicle: sigue fija en 4 hasta que exista Ajustes (RF-EXP-1).
- Treemap «cushion» (sombreado 3D) o sin cabeceras, y colorear por otra cosa que el tipo.
- Zoom continuo o desplazamiento dentro del treemap: se entra y se sube como en el icicle.
- Pedir al backend otra fracción mínima para el treemap, o más de 5 niveles (el máximo de `get_view`).
- Recordar la vista por unidad o por análisis: hay una sola preferencia para toda la app.
- Mostrar el treemap en Analizando o en Sugerencias.
