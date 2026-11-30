# Design

## Context

Ver proposal.md (Why). Estado actual:

- `crates/barrendero-core/src/view.rs`: `MIN_DEPTH = 2`, `MAX_DEPTH = 5`, `MAX_BLOCKS = 1_400` (cota 1 + 4 × 333). La vista recorre por niveles y omite lo que baja de `min_fraction` (≥ 0,003). `src-tauri` rechaza otra profundidad con su código; el mock (`ui/src/lib/ipc/mock-tree.ts`) repite `MAX_DEPTH = 5`.
- `ui/src/lib/explore/state.svelte.ts`: `DEPTH = 4` para el icicle, `TREEMAP_DEPTH = 5`. `setDepth` vuelve a pedir la vista al cambiar de mapa y `selectionAcross` lleva la selección a su carpeta más cercana con bloque en la vista nueva.
- `ui/src/lib/viz/icicle/layout.ts`: geometría relativa (`Geo`: `x`, `w`, `level` fraccionario y opacidad) y paso a píxeles con una tabla fija `Rows` (`heights` = `icicle.row-0..4`, `gap`). `rowTop` y `rowHeight` interpolan niveles fraccionarios. `Icicle.svelte` anima entre vistas interpolando `Geo` (`transition` / `frameAt`) y su alto es `icicleHeight(depth, ROWS)`.
- Pantalla (`routes/explore/[scanId]/+page.svelte`): `.map.fill` estira solo el treemap. `--map-min` (4.2c) es el alto medido del icicle o, con el treemap, cabecera + pie + `treemap.min-height`. El treemap mide su contenedor con `watchBox` (4.2d).
- Diseño validado: `docs/design-hifi/03-explorador.png` y el resto de mesas `03-*` del icicle (canvas `docs/design-hifi/sources/Explorer*.dc.html`).

## Goals / Non-Goals

**Goals:**
- Que el icicle tenga el mismo contenedor y el mismo alto mínimo que el treemap.
- Que las filas que se muestran dependan del contenido, del ancho y del alto, y se calculen en la UI sin otra petición.
- Que la regla sea pura y se pueda probar con vitest, sin DOM.

**Non-Goals:**
- Cambiar el algoritmo de la vista del núcleo, salvo sus límites.
- Animar el treemap de otra manera o darle más niveles.

## Decisions

### D1. Pedir siempre 8 niveles y recortar en la UI

El icicle pide `get_view(foco, 8, 0.003)` y decide en la UI cuántas filas dibuja. Las filas útiles dependen del ancho en píxeles (¿cabe algún nombre?), que solo conoce la UI y que cambia al arrastrar el divisor. Recortar en la UI evita otra petición en cada redimensión, que es lo que piden los specs.

- *Alternativa*: pedir la profundidad exacta según el ancho (`get_view` con N variable). Habría que repetir la petición al redimensionar y con cada cambio de selección, y meter en la red una regla visual. Descartada.
- *Alternativa*: un límite de 6 o 7 niveles. Con 8 se llega desde la raíz a `…/Xcode/DerivedData` (nivel 6), con un margen de uno. El coste es la cota de bloques: 1 + 7 × 333 = 2.332, y `MAX_BLOCKS` sube a 2.400. La vista sigue siendo O(bloques) y RNF-2 se vuelve a medir con `bench view` a profundidad 8.

`MIN_DEPTH` sigue en 2. `src-tauri` y el mock aceptan 2–8. `bindings.ts` no cambia de forma (la profundidad ya es un número); se regenera por si cambia algún comentario.

### D2. Regla de filas, pura, en `layout.ts`

Función pura (nombre orientativo `icicleRows`) que recibe la vista en geometría relativa, el ancho y el alto en píxeles, el nivel del bloque seleccionado y las métricas de los tokens, y devuelve el número de filas y el alto de cada una:

```
util     = 1 + nivel más profundo con algún bloque de ancho dibujado >= label-min
quiere   = max(util, nivelSeleccionado + 1)
caben    = 1 + floor((alto - row-0) / (row-min + gap))
filas    = min(quiere, caben, niveles de la vista)
alto(0)  = row-0
alto(i)  = (alto - row-0 - (filas-1)*gap) * peso(i) / suma(pesos 1..filas-1)
peso(i)  = row-1, row-2, row-3, row-4 para i = 1..4; row-4 a partir de 5
```

- «Ancho dibujado» es el de `toPx` (ancho menos `gap`), así que la regla coincide con la de mostrar la etiqueta, que ya existe.
- Con una sola fila (2.000 hijos pequeños), el foco mide `row-0` y el resto queda vacío, como dice el spec.
- `Rows` deja de ser una constante: `rowTop` y `rowHeight` reciben la tabla calculada. Se mantiene la extrapolación por encima del foco (bloques que suben al salir) con `row-0`.
- *Alternativa*: alturas máximas por fila, dejando hueco. El usuario eligió estirar (2026-11-30).
- *Alternativa*: contar como útil una fila con cualquier bloque visible, aunque no tenga nombre. Daría casi siempre 8 filas de franjas finas: es justo lo que el usuario llamó «forzar».

### D3. Mismo contenedor que el treemap

La pantalla aplica `.map.fill` a los dos mapas y `--map-min` usa la misma fórmula (cabecera + pie + 2 × `space-12` + `treemap.min-height`) para los dos. `Icicle.svelte` mide su alto con `watchBox`, como el treemap, en lugar de fijarlo con `icicleHeight`. Así, 4.2c (ventana baja) y 4.2d (bordes nítidos) siguen valiendo sin cambios.

- Se reutiliza `treemap.min-height` (320 px) en lugar de crear `icicle.min-height`: el usuario pidió el mismo espacio. Con `row-0 = 48`, `row-min = 44` y `gap = 3`, caben 6 filas en el mínimo (1 + ⌊272 / 47⌋). Por eso el icicle tiene siempre sitio para las 5 filas del treemap, y al cambiar de mapa la selección nunca se pierde en ese sentido.

### D4. Token nuevo `icicle.row-min = 44px`

El alto mínimo de una fila: lo justo para nombre y tamaño en dos líneas con su relleno (hoy la fila más baja mide 52). Va a `tokens.json` → `pnpm tokens` → `/catalog`. `icicle.row-1..4` pasan a describirse como pesos del reparto (y `row-0`, como el alto del foco).

### D5. Selección en una fila que no se muestra

El icicle compara la selección con las filas que muestra. Si queda en una fila oculta, selecciona con `onselect` su antepasado de la última fila visible (`shownAncestor`, pura, en `layout.ts`), como si lo hubiera elegido el usuario, y la pantalla actualiza la tarjeta y la lista. No lo hace antes de haber medido su tamaño: al montarse (por ejemplo, al cambiar del treemap) todavía no sabe cuántas filas caben. La regla de D2 ya conserva la fila de la selección siempre que quepa, así que esto solo ocurre al encoger la ventana. Las marcadas no cambian: una marcada en una fila oculta sigue en «Para borrar» y en el panel. El número de filas mostradas queda en `data-rows` del grupo del mapa, para las pruebas.

*Desviación durante la implementación*: el plan era avisar a la pantalla con un callback `onrows(count)` para que ella moviera la selección. Hacerlo dentro del icicle con el `onselect` que ya existe evita una propiedad y un estado nuevos, y el resultado es el mismo.

Al cambiar del treemap al icicle, la selección del quinto nivel se queda, porque la vista de 8 niveles tiene su bloque. Al cambiar del icicle al treemap, `selectionAcross` hace lo de siempre.

### D6. Animación de filas

Al animar entre dos vistas (o al cambiar el número de filas por un redimensionado), se interpolan también las tablas `Rows`: alto de cada fila y número de filas. Las filas que desaparecen se interpolan hasta alto 0 con opacidad 0, y las que aparecen hacen lo contrario, con la misma curva y duración (`motion.resize`). Con «reducir movimiento», el cambio es directo. Al redimensionar sin cambiar el número de filas, se redibuja sin animar, como ahora.

### D7. Capa accesible y teclado

Solo tienen botón accesible los bloques de las filas dibujadas, así que ↓ en la última fila dibujada no hace nada, igual que en un bloque sin hijos visibles. El tabindex itinerante y el anuncio de cambios no cambian.

## Risks / Trade-offs

- [Más bloques por vista: hasta 2.400 en lugar de 1.400] → La vista es O(bloques) en el núcleo; se mide con `bench view` a 8 niveles en las dos máquinas (RNF-2). En la UI, los bloques de filas no dibujadas no se pintan ni tienen botón. `perf.test.ts` (`?tree=huge`) vigila el tiempo por fotograma.
- [La raíz no pierde filas al estrechar el mapa con el divisor: el mapa no baja de `explorer.map-min` (640 px) y a ese ancho la raíz del mock sigue con 5 filas] → Es lo esperado; las filas se recortan en focos con bloques más estrechos (en el mock, `Users`).
- [El número de filas cambia al redimensionar, lo que puede distraer] → Solo cambia al cruzar un umbral (un nombre que deja de caber), y se anima.
- [Filas muy altas cuando hay pocas útiles (p. ej. 2 filas en 600 px)] → Aceptado por el usuario: mismo espacio que el treemap. El nombre y el tamaño se siguen dibujando arriba, como ahora.
- [Muchas capturas de referencia cambian: todas las e2e con el icicle en macOS y Windows] → Se regeneran y se revisan una a una. Las pruebas de geometría de `layout.test.ts` (4.2c) se ajustan al alto nuevo.

## Migration Plan

Sin datos guardados que migrar: los análisis guardados no tienen profundidad, y la vista elegida en `localStorage` no cambia. Para deshacerlo basta con volver a `DEPTH = 4` y a la tabla fija.

## Impacto en docs/

- `docs/01-funcional.md`: RF-EXP-1 («N niveles automáticos según el contenido y el alto disponible; el núcleo acepta de 2 a 8»), y una decisión nueva en §7 (profundidad automática del icicle, mismo espacio que el treemap, sin opción en Ajustes; decisión del usuario del 2026-11-30).
- `docs/02-arquitectura.md`: vistas (§ get_view: rechazo 2..=8, cota 1 + 7 × 333 = 2.332 < 2.400), pantalla Explorador («profundidad fija en 4» → 8 y recorte en la UI), Treemap («el icicle pide 4» → 8), pruebas (proptest 2–8, `bench view` a profundidad 8 con sus medidas nuevas).
- `docs/03-planificacion.md`: fila 4.2f `adapt-icicle-depth` en la tabla del Hito 4 y nota en el punto 26 (la profundidad del icicle deja de ser una sección futura de Ajustes); marcar como hecho al archivar.
- `docs/04-diseno-ui.md`: tokens `icicle.row-*` y `icicle.row-min`; fila del componente `Icicle` (niveles adaptados, `onrows`, mismo alto que el treemap); nota «Explorador en 4.2f»; la fila de Ajustes («más adelante: … profundidad del icicle») sin esa sección; nota de 1.4b («profundidad 4 hasta Ajustes») marcada como sustituida.
- `docs/design-hifi/`: la mesa base del Explorador (`Explorer.dc.html`) y las mesas `03-*` que muestran el icicle, con el icicle llenando la columna. Se vuelven a exportar las capturas afectadas (al menos `03-explorador.png`, `03.11-foco-profundo.png`, `03.12-un-hijo.png`, `03.13-miles-de-hijos.png`, `03.18-windows.png`).
- `site/`: la captura `icicle` de la web (`pnpm site:shots --only icicle`); los textos no cambian («cada fila es un nivel de carpetas» sigue siendo cierto).
- `README.md`: no cambia (su captura es del treemap).

Hecho durante la implementación:

- `docs/01-funcional.md`: RF-EXP-1 reescrito, decisión 28 en §7 y la decisión 23 sin la profundidad entre las secciones futuras de Ajustes.
- `docs/02-arquitectura.md`: `ViewRequest`, cota y rechazos de `get_view`, tabla de comandos IPC, pantalla Explorador, Treemap, la sección del icicle (`icicleRows`, `trimView`, `shownAncestor`, `lerpRows`, `data-rows`) y las pruebas (cadena de 8 niveles, proptest 2–8, `bench view` a profundidad 8). `bench view` en el MacBook con 8 niveles: 0,003 · 0,006 · < 0,001 ms, como con 5.
- `docs/03-planificacion.md`: fila **4.2f** (la 4.2e la ocupó `improve-dialog-close-and-focus`) y el punto 26.
- `docs/04-diseno-ui.md`: tokens, componente `Icicle`, nota «Explorador en 4.2f», nota de 1.4b y fila de Ajustes.
- `docs/design-hifi/`: canvas versión 55 (`Explorer.dc.html`, publicado en claude.ai) y 92 mesas reexportadas (todas las del Explorador con el icicle; «Cargando» y «Sin análisis» salieron idénticas). `README.md` del canvas con la nota de la versión 55.
- `site/static/shots/icicle-*.png`: regeneradas con el árbol `demo`; los textos de la web no cambian.
- Pruebas: `ui/e2e/icicle-rows.test.ts` nuevo; `explore.test.ts` (vitest) adaptado a que el icicle tiene ahora más niveles que el treemap; 82 capturas `-darwin` regeneradas (66 de pantallas, revisadas en hojas de contactos, y 16 de `/catalog`, que se desplazan por la fila nueva `icicle.row-min`).
- Windows 11: 93 capturas `-win32` regeneradas (todas las e2e pasan en pc-juegos); `bench view` a 8 niveles: 0,003 · 0,013 · < 0,001 ms.
