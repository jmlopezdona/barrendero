# Proposal

## Why

Los bordes de los bloques del mapa se ven borrosos, sobre todo en el treemap. El usuario lo vio en su Mac con su disco (captura del 2026-11-30). Al explorarlo salieron dos causas que se suman, y afectan al treemap y al icicle:

1. **El canvas no encaja con los píxeles de la pantalla.** El ancho de la columna del mapa casi nunca es entero (989,64 px a 1440 × 900; 1133,5 × 518,5 a 1611 × 1000), pero el canvas se dimensiona con el ancho redondeado (`clientWidth`). Así se dibuja con 1980 píxeles y el navegador lo encoge a 1979,28 al pintarlo: el reescalado suaviza todo el mapa, también el texto. Con un escalado del 150 % (habitual en Windows), además, el canvas empieza a medio píxel físico (52,5 / 475,5).
2. **Los bordes caen entre dos píxeles físicos.** El treemap reparte el área en proporción a los bytes y el icicle el ancho, así que los bloques tienen coordenadas fraccionarias. El borde interior de 1 px (`stroke.1`, `overlay.block-edge`), el relleno y el velo de las carpetas se reparten entre dos píxeles a medias y forman una franja borrosa en lugar de una línea.

3. **(Ampliado el 2026-11-30, a petición del usuario.)** Con los dos arreglos anteriores el icicle se ve nítido, pero el treemap sigue pareciendo borroso. En su captura los bordes ya son líneas limpias, sin valores intermedios. Quedan dos causas, que el usuario confirmó viendo la app:
   - **Una sombra.** Cada hijo deja el hueco entre hermanos (`treemap.gap`, 3 px) también a la derecha y debajo del último. Dentro de cada carpeta solo hay franja oscura abajo y a la derecha, y repetida en cada nivel parece una sombra proyectada bajo cada caja.
   - **El borde interior de 1 px de todos los bloques** (`overlay.block-edge`, añadido en 4.2 para separar carpetas del mismo tipo). Es un tono intermedio entre el color del bloque y el fondo oscuro: el borde de `_lima` pasa de `91b5f5` a `677fac`, `2c374a` y `212a38`. El ojo lee esa escalera de tonos como desenfoque. El icicle, que el usuario ve nítido, solo pone ese borde en ficheros y en el seleccionado: su bloque salta del color al fondo (`d97fa5` → `0c0e11`).

Medido en Chromium con el backend simulado. Se espera lo mismo en WKWebView (macOS) y WebView2 (Windows), y se comprobará en la app real.

## What Changes

- El canvas del treemap y el del icicle miden exactamente lo mismo que el sitio que ocupan en la pantalla, en píxeles físicos. El navegador nunca lo reescala, con cualquier ancho de ventana o del panel y con escalados del 100 %, 150 % y 200 %.
- Los bordes de cada bloque (relleno, velo de las carpetas del treemap, borde interior, anillo del seleccionado y rayado de lo marcado) se ajustan a píxeles físicos al dibujarse. La separación entre hermanos sigue siendo la misma, con una diferencia máxima de un píxel físico.
- **Treemap con un hueco oscuro alrededor de los hijos por los cuatro lados**, el mismo que hay entre hermanos (3 px), dentro del margen del color de la carpeta. Lo que la vista deja fuera por pequeño sigue dejando su hueco al final.
- **Sin borde interior en las carpetas del treemap**, como en el icicle: solo lo llevan los ficheros grandes y el seleccionado. Cada borde es un salto entre el color del bloque y el oscuro. El hueco oscuro separa ya una carpeta de sus hijos del mismo tipo.
- Cambia el diseño validado del treemap: se actualizan el canvas y las mesas que lo muestran. Se probó y se descartó oscurecer todo el interior de las carpetas, dejándoles el color solo en la cabecera: se perdían las agrupaciones.
- Por lo demás, la disposición (qué bloque va dónde y de qué tamaño), la capa accesible, el teclado, el tooltip, el menú y la animación no cambian. Tampoco cambian Rust, IPC, tokens ni textos. El icicle se ve como en `docs/design-hifi/`, pero nítido.

Cubre RF-EXP-1 (icicle) y RF-EXP-8 (treemap, también su disposición), en el aspecto que fija el diseño validado (RF-EXP-3, color por tipo; RF-EXP-10, borde de los ficheros grandes), y no empeora RNF-2 (fluidez).

**Planificación**: arreglo intercalado por decisión del usuario el 2026-11-30, **4.2d `fix-crisp-map-edges`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 1.4b (icicle), 3.3c `add-resizable-panel` y 4.2 `add-treemap-view`, todos archivados. Es independiente de 4.2c `fix-short-window-layout`, que está en curso. Tamaño S (una o dos sesiones, sobre todo por las capturas de referencia de las dos máquinas).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: cuatro requisitos nuevos. «Hueco alrededor de los hijos en el treemap» exige el hueco oscuro por los cuatro lados. «Bordes del treemap sin tonos intermedios» quita el borde interior de las carpetas. Los otros dos: «Lienzo del mapa a la resolución de la pantalla» exige que el canvas del icicle y el del treemap encajen con los píxeles físicos. «Bordes de los bloques en píxeles enteros» exige que los bordes caigan en píxeles enteros sin cambiar la disposición.

## Fuera de alcance

- Cambiar colores, radios, el velo, el aclarado por nivel, el margen (`treemap.pad`), el hueco entre hermanos (`treemap.gap`) o los tokens.
- Redondear en la disposición: el ajuste a píxeles sigue siendo solo al dibujar. El único cambio de disposición es el hueco alrededor de los hijos en el treemap; el icicle no cambia.
- Otros canvas o gráficos de la app (la barra de espacio de la unidad es DOM).
- El problema de la ventana baja, que es de 4.2c `fix-short-window-layout`.

## Impact

- `ui/src/lib/viz/treemap/Treemap.svelte` y `ui/src/lib/viz/icicle/Icicle.svelte`: medida del sitio del canvas y tamaño de su lienzo.
- `ui/src/lib/viz/treemap/draw.ts` y `ui/src/lib/viz/icicle/draw.ts`: ajuste a píxeles físicos al dibujar. Una función pura compartida para ajustar, con sus pruebas.
- `ui/e2e/`: una prueba nueva de encaje del canvas. Las capturas de referencia que muestran el mapa cambian ligeramente y se regeneran en macOS (`-darwin`) y en Windows (`-win32`), revisándolas una a una.
- `ui/src/lib/viz/treemap/layout.ts` y `layout.test.ts`: el reparto de los hijos dentro de una carpeta.
- `docs/design-hifi/sources/Explorer.dc.html` (canvas versión 53) y las mesas que muestran el treemap (03.75–03.80, 07.4, 07.5, 07.7 y las de IA que lo muestren), reexportadas. También se publica en el canvas de claude.ai.
- Las capturas de referencia de Playwright del treemap, regeneradas en macOS y en Windows.
- `site/` y `docs/images/explorer-*.png`: se vuelven a sacar las capturas públicas, que muestran el mapa.
- `docs/02-arquitectura.md` (`draw.ts`: ajuste a píxeles físicos y tamaño del lienzo; `layout.ts` del treemap: el margen interior), `docs/design-hifi/README.md` (versión 53 del canvas), `docs/03-planificacion.md` (fila 4.2d) y `openspec/specs/folder-explorer/spec.md` (al archivar).
