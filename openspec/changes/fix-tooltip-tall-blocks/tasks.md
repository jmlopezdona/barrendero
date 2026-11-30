# Tasks

## 1. Colocación junto al puntero

- [ ] 1.1 En `ui/src/lib/components/tooltip.ts`, cambiar `placeTooltip(anchor, pointerX, …)` por `placeTooltip(anchor, pointer: { x, y }, …)` y añadir los pasos (3) debajo del puntero y (4) encima del puntero de design D1, con el recorte final solo cuando nada cabe; actualizar el comentario de cabecera. Verificar con `pnpm --filter ui exec vitest run src/lib/components/tooltip.test.ts`: las pruebas actuales pasan adaptadas a `pointer` y con los mismos resultados (debajo, reflejado a la izquierda, encima del bloque, límites más pequeños que el tooltip)
- [ ] 1.2 Añadir a `tooltip.test.ts`: bloque tan alto como `bounds` con el puntero arriba → debajo del puntero (`y = pointer.y + gap`, `side.y = 'below'`); con el puntero abajo → encima del puntero (`y + alto = pointer.y - gap`, `side.y = 'above'`); en los dos casos no se cruza con el puntero y queda dentro de `bounds`; y un bloque con sitio debajo da lo mismo que antes aunque el puntero esté en otro sitio del bloque. Verificar con el mismo `vitest`
- [ ] 1.3 En `ui/src/lib/components/Tooltip.svelte`, sustituir la propiedad `pointerX` por `pointer: { x: number; y: number }` y actualizar su comentario; en `ui/src/routes/catalog/Components.svelte`, pasar `pointer` a los dos tooltips del catálogo. Verificar con `pnpm --filter ui exec playwright test e2e/components.dev.test.ts -g tooltip` (mismo reflejo, misma captura `explorer-parts.png`)

## 2. Icicle y treemap

- [ ] 2.1 En `ui/src/lib/viz/icicle/Icicle.svelte` y `ui/src/lib/viz/treemap/Treemap.svelte`, guardar `y` en `hovered` (`{ index, x, y }`, en las coordenadas de `bounds`) y pasar `pointer={{ x: hovered.x, y: hovered.y }}` al `Tooltip`. Verificar con `pnpm --filter ui check` y `pnpm --filter ui exec playwright test e2e/explore.test.ts -g tooltip` (la captura `explore-tooltip.png` no cambia)
- [ ] 2.2 Añadir una prueba e2e del treemap con el árbol simulado de macOS (`/scan/%2F?scan=instant&viz=treemap`): con el puntero en la cabecera de `Users`, el tooltip de `Users` empieza por debajo del puntero (a no más de `space.6` + 1 px) y no lo contiene; con el puntero en el borde inferior de `Users`, el tooltip termina por encima del puntero y queda dentro del mapa. Verificar con `pnpm --filter ui exec playwright test` sobre ese fichero
- [ ] 2.3 Comprobar en el mock (`pnpm dev`) que en el icicle una fila alta (ventana alta, pocas filas) sigue poniendo el tooltip debajo del bloque, y que solo cambia cuando el bloque no deja sitio; anotar el resultado en esta tarea

## 3. Documentación

- [ ] 3.1 `docs/04-diseno-ui.md` §2, fila `Tooltip`: añadir «y, si el bloque no le deja sitio ni debajo ni encima, debajo o encima del puntero, sin taparlo (4.2h)». Verificar releyendo la fila junto a la del `Treemap`
- [ ] 3.2 `docs/03-planificacion.md`: fila 4.2h `fix-tooltip-tall-blocks` en la tabla del Hito 4 (capacidades `folder-explorer`, `design-system`; RF-EXP-1, RF-EXP-8; depende de 1.4b y 4.2; tamaño S) y la nota del arreglo intercalado en la lista de orden. Verificar que el número no choca con otro change
- [ ] 3.3 Revisar `docs/` frente a lo implementado (01-funcional, 02-arquitectura, 04-diseno-ui, design-hifi/, 05-desarrollo, README y `site/`), confirmando que solo cambian las filas de 3.1 y 3.2 como dice «Impacto en docs/» del design; anotar cualquier desvío en el design

## 4. Cierre

- [ ] 4.1 Pasar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en el Mac sin capturas de referencia nuevas ni cambiadas
- [ ] 4.2 Comprobación manual en macOS (`pnpm tauri dev`, análisis real de Macintosh HD): en el treemap, pasar el puntero por la cabecera y por la parte baja de `Users` y de la carpeta personal; el tooltip queda junto al puntero, sin taparlo. En el icicle, los bloques normales no cambian
- [ ] 4.3 Comprobación manual en Windows 11 (`pnpm tauri dev` en el PC): lo mismo con `C:\Users` y la carpeta personal en el treemap y el icicle, y `pnpm test:e2e` sin capturas `-win32` cambiadas
- [ ] 4.4 `openspec validate fix-tooltip-tall-blocks --strict` sin errores

## Workflow follow-up

- Archivar con `/openspec-archive-change fix-tooltip-tall-blocks` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3), marcando 4.2h como hecha.
