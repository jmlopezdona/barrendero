# Tasks

## 1. Colocación junto al puntero

- [x] 1.1 En `ui/src/lib/components/tooltip.ts`, cambiar `placeTooltip(anchor, pointerX, …)` por `placeTooltip(anchor, pointer: { x, y }, …)` y añadir los pasos (3) debajo del puntero y (4) encima del puntero de design D1, con el recorte final solo cuando nada cabe; actualizar el comentario de cabecera. Verificar con `pnpm --filter ui exec vitest run src/lib/components/tooltip.test.ts`: las pruebas actuales pasan adaptadas a `pointer` y con los mismos resultados (debajo, reflejado a la izquierda, encima del bloque, límites más pequeños que el tooltip)
- [x] 1.2 Añadir a `tooltip.test.ts`: bloque tan alto como `bounds` con el puntero arriba → debajo del puntero (`y = pointer.y + gap`, `side.y = 'below'`); con el puntero abajo → encima del puntero (`y + alto = pointer.y - gap`, `side.y = 'above'`); en los dos casos no se cruza con el puntero y queda dentro de `bounds`; y un bloque con sitio debajo da lo mismo que antes aunque el puntero esté en otro sitio del bloque. Verificar con el mismo `vitest`
- [x] 1.3 En `ui/src/lib/components/Tooltip.svelte`, sustituir la propiedad `pointerX` por `pointer: { x: number; y: number }` y actualizar su comentario; en `ui/src/routes/catalog/Components.svelte`, pasar `pointer` a los dos tooltips del catálogo. Verificar con `pnpm --filter ui exec playwright test e2e/components.dev.test.ts -g tooltip` (mismo reflejo, misma captura `explorer-parts.png`)

## 2. Icicle y treemap

- [x] 2.1 En `ui/src/lib/viz/icicle/Icicle.svelte` y `ui/src/lib/viz/treemap/Treemap.svelte`, guardar `y` en `hovered` (`{ index, x, y }`, en las coordenadas de `bounds`) y pasar `pointer={{ x: hovered.x, y: hovered.y }}` al `Tooltip`. Verificar con `pnpm --filter ui check` y `pnpm --filter ui exec playwright test e2e/explore.test.ts -g tooltip` (la captura `explore-tooltip.png` no cambia)
- [x] 2.2 Añadir una prueba e2e del treemap con el árbol simulado de macOS (`/scan/%2F?scan=instant&viz=treemap`): con el puntero en la cabecera de `Users`, el tooltip de `Users` empieza por debajo del puntero (a no más de `space.6` + 1 px) y no lo contiene; con el puntero en el borde inferior de `Users`, el tooltip termina por encima del puntero y queda dentro del mapa. Verificar con `pnpm --filter ui exec playwright test` sobre ese fichero
- [x] 2.3 Comprobar en el mock (`pnpm dev`) que en el icicle una fila alta (ventana alta, pocas filas) sigue poniendo el tooltip debajo del bloque, y que solo cambia cuando el bloque no deja sitio; anotar el resultado en esta tarea. Resultado (2026-11-30, mock de macOS, 1440 × 900 y 1440 × 1400): `Users`, `jomalopez`, `Library` y `System`, con filas de 86 a 250 px y el puntero arriba y abajo de cada bloque, dejan siempre el tooltip debajo del bloque; la prueba e2e de 2.2 pasa con el arreglo y falla sin él

## 3. Documentación

- [x] 3.1 `docs/04-diseno-ui.md` §2, fila `Tooltip`: añadir «y, si el bloque no le deja sitio ni debajo ni encima, debajo o encima del puntero, sin taparlo (4.2h)». Verificar releyendo la fila junto a la del `Treemap`
- [x] 3.2 `docs/03-planificacion.md`: fila 4.2h `fix-tooltip-tall-blocks` en la tabla del Hito 4 (capacidades `folder-explorer`, `design-system`; RF-EXP-1, RF-EXP-8; depende de 1.4b y 4.2; tamaño S) y la nota del arreglo intercalado en la lista de orden. Verificar que el número no choca con otro change
- [x] 3.3 Revisar `docs/` frente a lo implementado (01-funcional, 02-arquitectura, 04-diseno-ui, design-hifi/, 05-desarrollo, README y `site/`), confirmando que solo cambian las filas de 3.1 y 3.2 como dice «Impacto en docs/» del design; anotar cualquier desvío en el design. Resultado: además, `docs/02-arquitectura.md` (punto 7, Tooltip), anotado en el design; la web dice solo «tooltip con cada carpeta» y no cambia
- [x] 3.4 Canvas (decisión del usuario al implementar): el tooltip del treemap de `docs/design-hifi/sources/Explorer.dc.html` con la regla de D1 (puntero en el centro del bloque, 6 px de hueco); reexportar 3.76 con 3.74 y 3.75 de control; nota de la versión 57 en `docs/design-hifi/README.md` y en `docs/04-diseno-ui.md`; publicar en el canvas de claude.ai. Resultado: 3.76 reexportada con el tooltip bajo el puntero y dentro del mapa, 3.74 y 3.75 idénticas byte a byte, publicada (versión del artefacto 1796047688-a3fe)

## 4. Cierre

- [x] 4.1 Pasar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en el Mac sin capturas de referencia nuevas ni cambiadas, salvo `treemap-files.png` (03.76), que cambia por el propio arreglo (design, «Risks»). Resultado: `lint` y `test` pasan; `test:e2e` pasa con 448 de la app tras regenerar `treemap-files-preview-darwin.png` (la `UnreadableList` falló una vez y pasa sola, con y sin el cambio)
- [ ] 4.2 Comprobación manual en macOS (`pnpm tauri dev`, análisis real de Macintosh HD): en el treemap, pasar el puntero por la cabecera y por la parte baja de `Users` y de la carpeta personal; el tooltip queda junto al puntero, sin taparlo. En el icicle, los bloques normales no cambian
- [ ] 4.3 Comprobación manual en Windows 11 (`pnpm tauri dev` en el PC): lo mismo con `C:\Users` y la carpeta personal en el treemap y el icicle, y `pnpm test:e2e` sin capturas `-win32` cambiadas
- [x] 4.4 `openspec validate fix-tooltip-tall-blocks --strict` sin errores

## Workflow follow-up

- Archivar con `/openspec-archive-change fix-tooltip-tall-blocks` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3), marcando 4.2h como hecha.
