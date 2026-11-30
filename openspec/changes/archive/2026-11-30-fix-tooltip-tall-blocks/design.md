# Design

## Context

Ver proposal.md («Why») para el problema y las medidas.

Hoy la colocación vive en una función pura, `placeTooltip(anchor, pointerX, size, bounds, gap)` (`ui/src/lib/components/tooltip.ts`), que usa el componente `Tooltip.svelte` (`bind:clientWidth/Height` para su tamaño). El icicle y el treemap le pasan como `anchor` el rectángulo del bloque bajo el puntero (en el treemap, para el foco, solo su cabecera) y `pointerX = hovered.x`. `hovered` guarda `{ index, x }`: el `y` del puntero ya se calcula en el manejador de `pointermove` para el hit test, pero no se guarda.

Algoritmo actual en vertical:

```
y = anchor.bottom + gap                      (1) debajo del bloque
si no cabe: y = anchor.top - gap - alto      (2) encima del bloque
recorte a [0, bounds.height - alto]          (3) si tampoco cabe -> y = 0
```

El paso (3) es el fallo: ignora el puntero.

Pantallas y estados: es el tooltip del Explorador (`docs/design-hifi/`, mesa 3.14 «tooltip» del icicle y la del treemap con un fichero grande y el tooltip, 3.76). Esos estados no cambian: en ellos el tooltip cabe debajo del bloque. El caso nuevo (bloque que llena el mapa) no tiene mesa propia y no hace falta: el aspecto es el mismo y solo cambia la posición.

## Goals / Non-Goals

**Goals:**
- Que el tooltip nunca acabe lejos del puntero ni encima de él cuando el bloque no le deja sitio.
- Dejar idénticos los casos que hoy funcionan (las capturas de referencia no deben cambiar).

**Non-Goals:**
- Cambiar el ancla del treemap a la cabecera de la carpeta (descartado en la exploración).
- Cambiar el eje horizontal: ya parte del puntero y se refleja bien.

## Decisions

### D1. Tercer paso relativo al puntero, en la función pura

`placeTooltip` recibe el punto completo (`pointer: { x, y }`) en lugar de `pointerX`. Vertical:

```
(1) debajo del bloque:   y = anchor.bottom + gap           si cabe  -> side.y = 'below'
(2) encima del bloque:   y = anchor.top - gap - alto       si cabe  -> side.y = 'above'
(3) debajo del puntero:  y = pointer.y + gap               si cabe  -> side.y = 'below'
(4) encima del puntero:  y = pointer.y - gap - alto        si cabe  -> side.y = 'above'
(5) nada cabe (mapa más bajo que el tooltip): recorte como hoy
```

«Cabe» es `y >= 0` y `y + alto <= bounds.height`. El recorte final se mantiene para el horizontal y para (5).

- Por qué en la función pura: ya está probada sin DOM (`tooltip.test.ts`), el cambio es de una regla de colocación y el icicle y el treemap lo heredan sin lógica propia.
- Por qué un objeto `pointer` y no un `pointerY` suelto: deja claro que es un punto y evita confundir el orden de dos números seguidos. `Tooltip.svelte` sigue la misma forma (`pointer`), y la propiedad `pointerX` desaparece (solo la usan el icicle, el treemap y el catálogo).
- El puntero se guarda en `hovered` como `{ index, x, y }` en los dos mapas; `y` ya está en las mismas coordenadas que `bounds` (las del contenedor posicionado).

Alternativas: (a) en (3) poner el tooltip pegado al borde inferior del mapa: puede quedar igual de lejos del puntero; (b) desplazamiento fijo tipo cursor (p. ej. 16 px abajo a la derecha) en todos los casos: cambia los casos que funcionan y tapa el bloque.

### D2. Mismo hueco

El hueco entre puntero y tooltip en (3) y (4) es el mismo `gap` que con el bloque (`space.6`). **Al implementar** (comprobación en la app real de macOS) el hueco encima del puntero medía 4 px: `Tooltip.svelte` se medía con `bind:clientWidth/Height`, que no cuentan su borde de 1 px, así que el tooltip era 2 px más alto y más ancho de lo que creía `placeTooltip`. El error ya existía encima del bloque y al reflejarse a la izquierda. Por decisión del usuario (2026-11-30) se arregla aquí: se mide con `bind:offsetWidth/Height` y la prueba e2e de 2.2 exige el hueco de `space.6` (±1 px) por los dos lados. `ContextMenu` mide igual y queda fuera de este change. El puntero del sistema mide unos 16–20 px hacia abajo desde su punta, así que en (3) puede rozar el tooltip: se acepta, porque el tooltip no captura el puntero (`pointer-events: none`) y es lo que hacen los tooltips nativos. Sin tokens nuevos.

### D3. Sin cambios en el canvas

El canvas (`docs/design-hifi/sources/Explorer.dc.html`) coloca el tooltip con posiciones fijas por escenario. **Al implementar** se vio que la mesa 3.76 (`ficheros-tip`) sí tiene un bloque que llena el foco y dibuja el tooltip bajo el mapa, saliéndose de él, algo que la app no ha hecho nunca (antes lo pegaba arriba; ahora, bajo el puntero). Por decisión del usuario (2026-11-30), el canvas pasa a colocar el tooltip del treemap con la misma regla que la app, con el puntero en el centro del bloque y 6 px de hueco: canvas versión 57, mesa 3.76 reexportada (3.74 y 3.75 salieron idénticas como control) y publicada en el canvas de claude.ai.

## Risks / Trade-offs

- [El tooltip parpadea entre arriba y abajo del puntero al moverlo cerca del límite de (3)] → El cambio ocurre en un solo píxel y solo en bloques altos; es el mismo comportamiento que el reflejo horizontal actual. Si molesta, se puede añadir histéresis después.
- [El tooltip tapa contenido del bloque bajo el puntero en (3) y (4)] → Inevitable si el bloque ocupa todo el mapa; la spec lo recoge («si el bloque no le deja sitio»).
- [Las capturas de referencia cambian sin querer] → Las pruebas de `placeTooltip` fijan que (1) y (2) dan lo mismo que antes; `pnpm test:e2e` lo confirma. **Al implementar** cambió una, y con razón: `treemap-files.png` (mesa 3.76). El fichero `entrevista-completa.mov` llena el alto del foco `Downloads`, así que el tooltip estaba pegado arriba, tapando la cabecera y el nombre del fichero; ahora va bajo el puntero. Se regeneró la captura `-darwin`; la `-win32` se regenera en el PC.

## Impacto en docs/

- `docs/04-diseno-ui.md` §2, fila `Tooltip`: «debajo del bloque, alineado con el puntero y reflejado a la izquierda o arriba si no cabe» pasa a añadir «y, si el bloque no le deja sitio, debajo o encima del puntero», con la referencia a 4.2h.
- `docs/03-planificacion.md`: fila nueva 4.2h `fix-tooltip-tall-blocks` en el Hito 4 y su nota en la lista de orden; al archivar, ✅.
- `docs/01-funcional.md`: ninguno; RF-EXP-1 y RF-EXP-8 ya incluyen el tooltip y no dicen dónde va.
- `docs/02-arquitectura.md`: el punto 7 (**Tooltip**) del Explorador describe dónde se coloca; añade el caso del bloque sin sitio. Sin IPC, modelo de datos ni módulos nuevos. (Se vio al revisar docs/ en la tarea 3.3: el design decía «ninguno».)
- `ui/src/lib/components/Tooltip.svelte`: se mide con su borde (`bind:offsetWidth/Height`, D2); ningún documento de `docs/` describe cómo se mide, así que no cambia nada más. Las capturas de referencia no cambiaron en macOS.
- `ui/src/lib/components/menu.ts`: `placeMenu` también usa `placeTooltip`; pasa el punto entero. Como su ancla es el propio punto, los pasos nuevos dan lo mismo que antes (se vio al compilar).
- `docs/design-hifi/`: al implementar (D3), `sources/Explorer.dc.html` (versión 57), `03.76-treemap-ficheros.png` y el README (nota de la versión 57).
- `docs/05-desarrollo.md`, `README.md`, `site/`: ninguno; no cambia lo que hace la app ni sus capturas.
