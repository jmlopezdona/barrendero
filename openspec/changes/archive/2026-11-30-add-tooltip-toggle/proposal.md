# Proposal

## Why

Al recorrer el mapa con el puntero, el tooltip de cada bloque (nombre, tamaño y ruta) aparece siempre, en el icicle y en el treemap. Cuando el usuario ya sabe lo que mira, el tooltip tapa bloques vecinos y estorba. El 2026-11-30, al revisar 4.2h `fix-tooltip-tall-blocks`, el usuario pidió poder apagarlo con «algo discreto junto a «Treemap / Icicle»».

## What Changes

- Un interruptor discreto, solo con icono, a la derecha del selector «Treemap / Icicle» de la cabecera del mapa del Explorador. Activa o desactiva el tooltip de los bloques, en el icicle y en el treemap a la vez.
- Es un botón de dos estados (`aria-pressed`) con nombre accesible fijo («Detalles al pasar el puntero» / «Details on hover») y el mismo alto que el selector. El icono cambia con el estado (activado / tachado).
- Activado por defecto: quien no lo toca ve lo mismo que hoy.
- Desactivado, ningún bloque muestra tooltip. Todo lo demás sigue igual: resaltado con el puntero, clic, menú contextual, teclado, nombres accesibles de los bloques, tarjeta y lista.
- La elección se recuerda entre arranques, como la vista del mapa (`localStorage`, sin Rust ni IPC). No va a Ajustes.
- En el mock, `&tips=off` en la URL con la que se carga la app lo abre desactivado sin tocar lo recordado (como `&viz=`).
- `IconButton` gana un estado pulsado opcional (`pressed`) y una variante en pista (`track`, con el mismo aspecto que la pista del selector), para que el interruptor sea un componente base del catálogo y no un botón a medida.
- Requisito nuevo RF-EXP-11 y decisión 29 en `docs/01-funcional.md` §7.
- **Visible en capturas**: la cabecera del mapa gana un botón, así que cambian las capturas de referencia del Explorador (`-darwin` y `-win32`), las mesas del canvas que muestran el selector, las capturas de la web (`pnpm site:shots`) y las del README (`docs/images/explorer-{dark,light}.png`).

Cubre RF-EXP-1 y RF-EXP-8 (el tooltip de los bloques del icicle y del treemap) y añade RF-EXP-11 (interruptor del tooltip). Afecta a RNF-7 (accesibilidad: nombre, estado y teclado) y RNF-9 (textos en los dos idiomas).

**Planificación**: intercalado por decisión del usuario el 2026-11-30 como **4.2i `add-tooltip-toggle`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 1.4b `add-icicle-explorer` y 4.2 `add-treemap-view` (archivados) y de 4.2h `fix-tooltip-tall-blocks`: toca los mismos ficheros, así que 4.2h se archiva antes de aplicar este. Tamaño S-M (una o dos sesiones, sobre todo por las capturas).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: el requisito «Tooltip de bloque» depende del interruptor, y hay requisitos nuevos para el interruptor junto al selector y para recordar su estado.
- `design-system`: el requisito «Botones de icono con nombre accesible» añade el estado pulsado (`aria-pressed`) con su aspecto.

## Fuera de alcance

- Llevar el ajuste a la pantalla de Ajustes, o un atajo de teclado para él.
- Retrasar el tooltip, cambiar su aspecto, su contenido o dónde se coloca (lo de 4.2h no cambia).
- Otros tooltips de la app: el `title` del navegador en la lista, la ruta o los botones.
- Un estado distinto para el icicle y para el treemap: es un solo interruptor para los dos mapas.

## Impact

- UI: `ui/src/lib/components/IconButton.svelte` (`pressed`, variante `track`), `ui/src/lib/viz/icicle/Icicle.svelte` y `ui/src/lib/viz/treemap/Treemap.svelte` (propiedad para no mostrar el tooltip), `ui/src/routes/explore/[scanId]/+page.svelte` (el interruptor en `.map-head`), un módulo puro nuevo `ui/src/lib/explore/map-tooltips.ts` (estado recordado, como `map-view.ts`), textos en `ui/src/lib/i18n/messages/es.ts` y `en.ts`, y el catálogo (`ui/src/routes/catalog/Components.svelte`).
- Pruebas: vitest del módulo nuevo, e2e del interruptor en `ui/e2e/` y de `IconButton` en `components.dev.test.ts`; capturas del Explorador regeneradas en los dos SO.
- Sin Rust, IPC ni tokens nuevos (la pista y el estado pulsado usan `bg.sunken`, `border.default`, `bg.raised`, `text.primary` y `text.secondary`, ya existentes).
- Docs: `docs/01-funcional.md` (RF-EXP-11, decisión 29), `docs/02-arquitectura.md` (Explorador), `docs/03-planificacion.md` (fila 4.2i), `docs/04-diseno-ui.md` (`IconButton`, Explorador), canvas `docs/design-hifi/sources/Explorer.dc.html` con mesas nuevas y las del selector reexportadas, `README.md` y `docs/images/`, `site/` (capturas), `AGENTS.md` (`&tips=off` y la clave de `localStorage`).
