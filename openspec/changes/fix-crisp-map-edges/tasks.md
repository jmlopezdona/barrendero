# Tasks

## 1. Funciones de píxeles (D1, D2)

- [x] 1.1 Crear `ui/src/lib/viz/pixels.ts` con `snap(v, dpr)`, `snapRect(x, y, w, h, dpr)` (los dos extremos ajustados), `lineWidth(edge, dpr)` (píxeles físicos enteros, mínimo uno), `canvasBox(rect, dpr)` (lienzo con `ceil`, tamaño CSS = lienzo / dpr, desplazamiento hasta el píxel físico siguiente) y `watchBox` (D1). Se comprueba con `pixels.test.ts`: 989,64 / 2× da 1980 píxeles y 990 CSS; 1133,5 × 518,5 / 2× da 2267 × 1037; inicio en 35 / 317 a 1,5× da un desplazamiento de 1/3 px; anchos enteros, sin cambio.

## 2. Lienzo que encaja (D1)

- [x] 2.1 En `ui/src/lib/viz/treemap/Treemap.svelte`, sustituir `bind:clientWidth` / `clientHeight` por `watchBox` sobre `.stage`. Poner el canvas, la capa y el tooltip en un `div.frame` desplazado con `transform: translate(left, top)` de `canvasBox`, con el canvas a `cssWidth` × `cssHeight` y su lienzo a `pixelWidth` × `pixelHeight`; la disposición usa el ancho y el alto reales. El puntero y el menú se miden respecto al marco. Se comprueba con la 2.3.
- [x] 2.2 Lo mismo en `ui/src/lib/viz/icicle/Icicle.svelte` (el alto ya es entero; solo el ancho y el desplazamiento). Se comprueba con la 2.3.
- [x] 2.3 Crear `ui/e2e/crisp-map.test.ts` con `deviceScaleFactor` 2 y 1,5, a 1440 × 900 y a 1611 × 1000, en el treemap y en el icicle: `canvas.width` y `canvas.height` son iguales al tamaño del rectángulo del canvas × dpr, y `left` y `top` × dpr son enteros. Añadir el caso de arrastrar el divisor del panel a un ancho fraccionario. Se comprueba con `pnpm test:e2e` en verde, y antes del arreglo debe fallar (falló: el lienzo de 1980 píxeles en 1979,28).

## 3. Bordes en píxeles físicos (D2, D3)

- [x] 3.1 En `ui/src/lib/viz/treemap/draw.ts`, añadir `dpr` a `drawTreemap` y en `drawRect` ajustar con `snapSpan` el rectángulo del relleno, el aclarado, el rayado, el recorte del texto y el velo de `insideOf`; el borde y el anillo, con `lineWidth`. Pasar `dpr` desde `Treemap.svelte`. Se comprueba en `treemap/draw.test.ts` con `dpr` 2 y 1,5: coordenadas de `roundRect` / `rect` de los bloques múltiplos de `1/dpr`, y las pruebas existentes en verde.
- [x] 3.2 Lo mismo en `ui/src/lib/viz/icicle/draw.ts` (`drawIcicle`, `drawBlock`, `drawStripes`) y `Icicle.svelte`. Se comprueba en `icicle/draw.test.ts` con `dpr` 2 y 1,5: extremos múltiplos de `1/dpr` y huecos de una fila que difieren como mucho `1/dpr`.
- [x] 3.3 Comprobar que la fluidez no empeora: `?tree=huge&viz=treemap` y el icicle con la medida de fotograma que ya usan `treemap.test.ts` / `explore.test.ts`, con una mediana similar a la de 4.2 (~1,4 ms). Se comprueba con `pnpm test:e2e`: treemap 1,10 ms de mediana (máx. 3,4), icicle 0,50 ms (máx. 2,3).

## 4. Capturas

- [x] 4.1 Ejecutar `pnpm test:e2e` en macOS sin `--update-snapshots`, regenerar solo las capturas `-darwin` que fallen por el mapa y revisarlas una a una (los bordes más definidos, sin otros cambios). Se comprueba con `pnpm test:e2e` en verde: pasaron las 426 sin regenerar ninguna (los cambios quedan por debajo de `maxDiffPixelRatio: 0.01` a 1×).
- [x] 4.2 Volver a sacar `docs/images/explorer-{dark,light}.png` (árbol `demo`, 1440 × 900 a 2×) y `pnpm site:shots`. Revisar las capturas antes de confirmarlas. Se comprueba viéndolas ampliadas: bordes de una línea, sin franja.

## 5. Documentación

- [x] 5.1 `docs/02-arquitectura.md`, en el punto de `draw.ts` del Explorador: añadir que el lienzo se mide en px fraccionarios y encaja con los píxeles físicos (`lib/viz/pixels.ts`, con el desplazamiento al 150 % y el cambio de monitor), y que los bordes de los bloques se ajustan a píxeles físicos al dibujar sin tocar la disposición. Se comprueba leyendo el párrafo frente al `design.md`.
- [x] 5.2 `docs/03-planificacion.md`: añadir la fila 4.2d `fix-crisp-map-edges` (`folder-explorer`, RF-EXP-1 y RF-EXP-8, intercalado por decisión del usuario el 2026-11-30 tras ver los bordes borrosos con su disco, depende de 1.4b, 3.3c y 4.2, tamaño S). Se comprueba viendo la fila en la tabla del Hito 4.
- [x] 5.3 Revisar `docs/`, `README.md` y `site/` frente a lo implementado. Se espera que `01-funcional`, `04-diseno-ui`, `05-desarrollo`, `design-hifi/` y los textos de `site/` no cambien. Si algo se desvió, actualizarlo y anotarlo en «Impacto en docs/» del `design.md`.

## 7. Treemap nítido: hueco alrededor de los hijos y sin borde en las carpetas (D5, D6, ampliación)

- [x] 7.1 En `ui/src/lib/viz/treemap/layout.ts`, repartir los hijos en el interior metido un `gap` (`x + gap`, `y + gap`, `w − gap`, `h − gap`) y con su área, restando después `gap` a cada caja. En `draw.ts`, trazar el borde interior solo en ficheros y en el seleccionado. Se comprueba en `layout.test.ts` (un solo hijo a un `gap` del margen por los cuatro lados, hijos a `gap` del borde del interior, hermanos a `gap`, áreas proporcionales) y en `draw.test.ts` (bordes solo en ficheros), en verde. El usuario lo vio nítido en la app con su disco.
- [x] 7.2 En `docs/design-hifi/sources/Explorer.dc.html` (`treemapLayout` y el `ring` de los bloques), lo mismo, como versión 53 del canvas. Reexportar las mesas que muestran el treemap con el procedimiento de `docs/design-hifi/README.md`, con la 3.74 (icicle) como control, y revisarlas. Anotar la versión 53 en `docs/design-hifi/README.md` y en `docs/04-diseno-ui.md`. Se comprueba viendo las mesas: 3.74 y 3.78 idénticas byte a byte; 3.75–3.77, 3.79, 3.80 y 7.5 con el hueco y sin el borde.
- [x] 7.3 Publicar la versión 53 en el canvas de claude.ai (pasa de la 51 a la 53, porque la 52 no se había publicado). Se comprueba con la respuesta de la publicación.
- [x] 7.4 Regenerar las capturas `-darwin` del treemap que fallen (`pnpm test:e2e`) y revisarlas una a una; volver a sacar `pnpm site:shots` y `docs/images/explorer-*.png`. Actualizar `docs/02-arquitectura.md` (D5 y D6). Se comprueba con `pnpm test:e2e`, `pnpm lint` y `pnpm test` en verde.

## 6. Verificación

- [x] 6.1 `pnpm lint` y `pnpm test` en verde, y `pnpm test:e2e` en verde.
- [x] 6.2 Comprobación manual en macOS con `pnpm tauri dev` y con el análisis real del usuario: la captura ampliada del treemap y del icicle muestra bordes de una línea, sin franja, y el texto nítido, también tras arrastrar el divisor del panel, tras animar entre focos (sin temblor apreciable) y en los dos temas. En la consola de depuración, `canvas.width` es igual al ancho del rectángulo del canvas × `devicePixelRatio`.
- [x] 6.3 Comprobación manual en Windows 11 (pc-juegos), con `pnpm tauri dev` al 100 % y al 150 %: lo mismo que en la 6.2, y el borde al 150 % se ve como una línea limpia. Ejecutar allí `pnpm test:e2e`, regenerar solo las capturas `-win32` que fallen y revisarlas una a una. Hecho el 2026-11-30 en pc-juegos al 200 % con el texto de Windows al 105 % (escala 2,1 en WebView2), con la app medida píxel a píxel y validada a la vista por el usuario; pasan allí las 426 e2e de la app y las 23 de la web, con las capturas `-win32` del treemap regeneradas. El 150 % no se midió (habría que cambiar el escalado de la pantalla).
- [x] 6.4 `openspec validate fix-crisp-map-edges --strict` sin errores.
