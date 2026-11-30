# Design

## Context

Los motivos y las medidas están en «Why» de `proposal.md`. Lo que importa para el cómo:

- `Treemap.svelte` y `Icicle.svelte` siguen el mismo patrón. `.stage` tiene `bind:clientWidth={width}` (un entero, redondeado), el canvas va con `width: 100%` (el ancho fraccionario real) y su lienzo con `Math.round(width * dpr)`. Si el ancho real no es entero, el lienzo y su sitio en pantalla no coinciden, y el navegador reescala.
- El alto: el icicle lo fija en px enteros desde sus filas. El del treemap sale de `bind:clientHeight` (también redondeado), y su `.stage` puede medir 518,5.
- `drawTreemap` y `drawIcicle` reciben rectángulos en px CSS con fracciones (de `layoutTreemap` y de `toPx`), sobre un contexto ya escalado con `setTransform(dpr, …)`, y los dibujan tal cual.
- La capa accesible (botones encima del canvas) y `hit.ts` usan los mismos rectángulos sin ajustar.
- WKWebView (macOS) no tiene `ResizeObserverEntry.devicePixelContentBoxSize`; Chromium y WebView2 (Windows) sí lo tienen.
- Las capturas de Playwright se hacen con `deviceScaleFactor` 1 y `maxDiffPixelRatio: 0.01`.

Capturas de `docs/design-hifi/` que se implementan sin cambios: las del Explorador con el icicle y con el treemap (`03-explorador*.png` y las mesas 3.74–3.80 del treemap). Estados de `docs/04-diseno-ui.md` §3 cubiertos: el Explorador con datos, en los dos mapas y los dos temas. No se añade ningún estado.

## Goals / Non-Goals

**Goals:**
- El lienzo de los dos mapas coincide píxel a píxel con su sitio en la pantalla.
- Los bordes rectos de los bloques caen en píxeles físicos enteros.
- Sin coste apreciable por fotograma (RNF-2): el ajuste son unas pocas operaciones por bloque.

**Non-Goals:**
- Ajustar las esquinas redondeadas, los iconos o el texto: se dibujan con suavizado a propósito.
- Ajustar la capa accesible o la detección del puntero, que se apartan como mucho un píxel físico de lo dibujado.

## Decisions

### D1. Medir el sitio del canvas en px fraccionarios y ponerlo en un marco en píxeles físicos

`.stage` se mide con `getBoundingClientRect()` (con fracciones) en lugar de `bind:clientWidth` / `clientHeight`. Lo hace `watchBox` (`ui/src/lib/viz/pixels.ts`): un `ResizeObserver`, el desplazamiento de la página, `resize` y el cambio de `devicePixelRatio` (`matchMedia('(resolution: <dpr>dppx)')`, la ventana pasa a otro monitor). Además se vuelve a medir antes de cada dibujado, porque el mapa puede moverse sin cambiar de tamaño (p. ej. si cambia el alto de la cabecera). Con la medida, `canvasBox(rect, dpr)` da:

- **Marco**: el canvas, la capa accesible y el tooltip van dentro de un `div.frame` absoluto. Se desplaza dentro de `.stage` lo que falta (menos de un píxel físico) para que su esquina caiga en un píxel físico entero. Con 2× suele ser 0; con 1,5×, por ejemplo, 1/3 px. El desplazamiento va en `transform: translate(…)` y no en `left` / `top`. Chromium guarda `left` / `top` en 1/64 de px y no puede poner nada en 35⅓ px: el canvas quedaba en 52,99 píxeles físicos y el compositor lo remuestreaba, con mezclas del 50 % en los bordes. La `transform` usa coma flotante: medido al 1,5×, quedan mezclas de alrededor del 3 %, invisibles; al 2×, ninguna.
- **Lienzo**: `ceil(ancho × dpr)` × `ceil(alto × dpr)` píxeles, ignorando el ruido de coma flotante. El tamaño CSS del canvas es exactamente ese número de píxeles dividido entre `dpr`, así que el navegador no reescala. Se redondea **hacia arriba**: el canvas sobresale menos de un píxel físico por la derecha y por abajo, sobre el margen del mapa, en vez de recortar el borde del foco.
- **Disposición**: sigue usando el ancho y el alto reales, con fracciones, en coordenadas del marco. El dibujo, los botones, la detección del puntero y el tooltip comparten esas coordenadas. El puntero y el menú contextual se miden respecto al marco.

**Chromium (WebView2) coloca el canvas él solo** (descubierto al probarlo en Windows). En pc-juegos, a 200 % y con el tamaño del texto de Windows al 105 %, WebView2 da `devicePixelRatio` = 2,1. Con el desplazamiento por `transform`, el canvas quedaba medio píxel físico desplazado: Chromium redondea primero la posición del `.stage` (73,48 → 73) y luego suma la `transform` (0,52). Sin la `transform`, Chromium coloca el canvas en un píxel físico por su cuenta. Así que `watchBox` observa también el canvas con `device-pixel-content-box`. Cuando el motor da ese tamaño y cuadra con `devicePixelRatio` (`trustsEngine`, con un margen de un píxel), `canvasBox` deja el canvas en su sitio, sin desplazamiento, con un tamaño CSS de un número entero de píxeles físicos (`round(ancho × dpr) / dpr`) y un lienzo del tamaño que da el motor. Si no lo da (WebKit en macOS) o no cuadra, se usa el marco desplazado de arriba. El Chromium sin ventana de Playwright con `deviceScaleFactor` emulado devuelve el tamaño CSS en vez del físico (990 en lugar de 1485), y en él la `transform` sí funciona, así que la comprobación de coherencia hace que las pruebas e2e sigan usando el cálculo propio. Medido en WebView2 con la captura de pantalla: todos los bordes del canvas pasan a ser saltos limpios.

Las funciones puras (`canvasBox`, `snap`, `snapRect`, `lineWidth`) tienen sus pruebas en `pixels.test.ts`: 989,64 / 2×, 1133,5 × 518,5 / 2×, 989,64 / 1,5× con inicio en 35 / 317, anchos enteros y ruido de coma flotante.

*Alternativas:*
- Lienzo redondeado hacia abajo (`floor`), del primer borrador: descartada al implementar, porque recortaba hasta un píxel físico del borde derecho e inferior del foco.
- `devicePixelContentBoxSize`: descartado, por WKWebView.
- Forzar por CSS que `.stage` tenga un ancho entero: descartado, porque depende del reparto del `flex` y del panel, y no arregla el desplazamiento del 150 %.

### D2. Ajustar a píxeles físicos al dibujar, no en la disposición

Una función pura `snap(v, dpr) = Math.round(v * dpr) / dpr`, en el mismo `pixels.ts`. Al dibujar cada bloque:

- Se ajustan los **dos extremos** (`x0 = snap(x)`, `x1 = snap(x + w)`, lo mismo en `y`) y se dibuja con `w = x1 - x0`. Ajustar `x` y `w` por separado acumularía errores y haría desiguales los huecos.
- Con el rectángulo ajustado se dibujan el relleno, el aclarado por nivel, el rayado, el velo del interior de la carpeta (también con sus extremos ajustados) y el recorte del texto.
- El **grosor del borde** se lleva a píxeles físicos enteros, con un mínimo de uno: `lw = Math.max(1, Math.round(edge * dpr)) / dpr`. El trazo va a media anchura hacia dentro, así que cubre columnas enteras. Al 150 %, un borde de 1 px CSS pasa a 2 píxeles físicos (1,33 px CSS) en lugar de 1,5 a medias.
- El recorte del mapa entero (`ctx.rect(0, 0, ancho, alto)` al empezar a dibujar) también se ajusta a píxeles físicos. Con el ancho fraccionario cortaba la última columna de un bloque cuyo borde se había redondeado hacia fuera: en WebView2, el anillo del foco salía al 80 % en su último píxel.
- `drawTreemap` y `drawIcicle` reciben `dpr` en `DrawState` (opcional; sin él, 1, es decir px CSS enteros), porque son funciones puras que se prueban con el contexto de grabación.

*Alternativa:* redondear en `layoutTreemap` / `toPx` (opción B de la exploración). Descartada: toca la capa accesible y las pruebas de disposición, y el redondeo tendría que conocer `dpr`, que no es cosa de la disposición.

### D3. La animación también se ajusta

Durante la animación entre focos (tween), cada fotograma se ajusta igual. Un bloque puede saltar un píxel físico de un fotograma a otro, lo cual a 60 fps no se aprecia y evita que el mapa se emborrone mientras se mueve. Si en la comprobación manual se nota un temblor, se dejará sin ajustar mientras `animating` sea verdadero y se ajustará en el último fotograma.

### D4. Pruebas

- **vitest**: `pixels.test.ts` para `snap` y `canvasBox`. En `treemap/draw.test.ts` e `icicle/draw.test.ts`, con `dpr` 2 y 1,5, todas las coordenadas de `roundRect` y `rect` de los bloques son múltiplos de `1/dpr`, y los huecos entre hermanos de una fila difieren como mucho `1/dpr`.
- **Playwright**: `ui/e2e/crisp-map.test.ts`, con `deviceScaleFactor` 2 y 1,5, a 1440 × 900 y a 1611 × 1000, en el treemap y en el icicle. Comprueba que `canvas.width === canvasRect.width * dpr` y que `canvasRect.left * dpr` es entero. Opcionalmente, con `getImageData`, que un borde vertical conocido ocupa una sola columna de píxeles.
- **Capturas**: las de referencia que muestran el mapa pueden cambiar levemente (con dpr 1 los extremos pasan a px enteros). Se ejecuta `pnpm test:e2e`, y solo se regeneran las que fallan, revisándolas una a una, en macOS y en Windows.

### D5. Un hueco oscuro alrededor de los hijos del treemap (ampliación)

`layoutTreemap` repartía los hijos con `squarify` en el interior de la carpeta (`insideOf`: `pad` a los lados y abajo, la cabecera arriba) y a cada caja le restaba `gap` a la derecha y abajo. El último hijo de cada fila o columna dejaba así un `gap` oscuro junto al borde de su carpeta, pero el primero tocaba el margen. Había franja oscura solo abajo y a la derecha, y se leía como una sombra.

Ahora se reparte en el interior metido un `gap` por arriba y por la izquierda y con el `gap` final dentro: `x + gap`, `y + gap`, `w − gap`, `h − gap`, con el área de ese rectángulo. Después se resta `gap` a cada caja como hasta ahora. Los hermanos siguen a `gap`, y entre el margen y los hijos hay un `gap` por los cuatro lados. Las proporciones no cambian, porque los valores se calculan con el área de ese rectángulo. Lo recortado («rest») sigue siendo la última caja, sin dibujar. `insideOf` (el velo, la detección del hueco de una carpeta y la regla de `nest-min`) no cambia. Cada nivel de anidamiento ocupa 6 px por lado (`pad` + `gap`).

*Alternativas:*
- Que el último hijo termine en el margen, sin `gap` por ningún lado (el primer intento): el margen de color tocaba a los hijos y, sin borde interior (D6), un hijo del mismo tipo se fundía con su carpeta y aparecían muescas oscuras en las esquinas redondeadas.
- Quitar el `pad` y dejar solo el `gap`: se pierde el marco de color que agrupa.

### D6. Sin borde interior en las carpetas del treemap (ampliación)

Desde 4.2 todos los bloques del treemap llevaban un borde interior de 1 px con `overlay.block-edge` (tinta al 32 %), para separar una carpeta de sus hijos del mismo tipo. Ese borde es un tono intermedio entre el color del bloque y el oscuro que lo rodea. Medido en la captura del usuario, el borde de `_lima` es `91b5f5` → `677fac` → `2c374a` → `212a38`: una escalera de tonos que se lee como desenfoque, aunque cada píxel esté en su sitio. El icicle, que se ve nítido, solo pone ese borde en ficheros y en el seleccionado.

`drawRect` deja de trazarlo en carpetas y hojas: solo el anillo del seleccionado (`focus.ring`) y el borde de los ficheros (`stroke.2`). La separación entre una carpeta y sus hijos del mismo tipo la da el hueco oscuro de D5. `stroke.1` deja de usarse en el treemap.

*Alternativas:*
- Oscurecer todo el interior de la carpeta, dejándole el color solo en la cabecera (opción 2, probada en la app): las cajas seguían viéndose borrosas por el borde, y las agrupaciones se veían peor.
- Un borde del color de la carpeta en lugar de `block-edge`: sigue siendo un tono distinto pegado al color del bloque.

El canvas (`Explorer.dc.html`: `treemapLayout` y el `ring` de cada bloque) se cambia igual (versión 53), se reexportan las mesas que muestran el treemap con una del icicle como control (idéntica) y se publica en claude.ai.

## Risks / Trade-offs

- [WKWebView reescala o coloca el canvas de otra forma que Chromium] → con el WebKit de Playwright (webkit-2388), al 2× y al 1,5× y en los dos mapas, el lienzo mide lo mismo que su sitio en píxeles físicos y empieza en un píxel físico entero. Aun así, la comprobación manual en macOS mira la ventana de `pnpm tauri dev` ampliada (como la captura del usuario) antes de dar por buena la tarea. Si sigue borroso, se mide allí `getBoundingClientRect()` con la consola de depuración.
- [El borde al 150 % pasa de 1,5 a 2 píxeles físicos y se ve algo más grueso] → es el precio de que sea una línea limpia. Se valida en pc-juegos.
- [Temblor de un píxel durante la animación] → la salida de D3.
- [Capturas de referencia de dos máquinas que regenerar] → solo las que fallen, revisándolas, y las de Windows en pc-juegos.
- [El canvas sobresale menos de un píxel físico del `.stage`] → cae sobre el margen del mapa (`treemap.pad`, `icicle.gap`), y fuera de lo dibujado es transparente.

## Impacto en docs/

- `docs/02-arquitectura.md`, en el treemap: el hueco alrededor de los hijos (D5) y el borde solo en ficheros y en el seleccionado (D6). En el icicle (`draw.ts`, línea «Canvas 2D con `devicePixelRatio`»): añadir que el lienzo se mide en px fraccionarios y encaja con los píxeles físicos (`pixels.ts`), y que los bordes de los bloques se ajustan a píxeles físicos al dibujar, sin tocar la disposición.
- `docs/03-planificacion.md`: fila 4.2d `fix-crisp-map-edges` en el Hito 4, y su punto en el §5 al archivar.
- `docs/01-funcional.md`: ninguno. No cambia ningún requisito: el diseño validado ya pedía bordes definidos y esto lo cumple.
- `docs/design-hifi/`: canvas versión 53 (`sources/Explorer.dc.html`) con D5 y D6, y las mesas del treemap reexportadas (3.75–3.77, 3.79, 3.80 y 7.5). En `README.md`, la nota de la versión 53 y la descripción del treemap (el hueco y el borde).
- `docs/04-diseno-ui.md`: la nota del estado del canvas (versión 53).
- `docs/images/explorer-{dark,light}.png` y `site/` (`pnpm site:shots`): se vuelven a sacar porque muestran el mapa, ahora nítido. Los textos de la web no cambian.
- `docs/05-desarrollo.md` y `README.md`: ninguno.
