# Proposal

## Why

Al pasar el puntero por una carpeta que ocupa casi todo el alto del mapa (p. ej. `Users` en el treemap de macOS), el tooltip se queda pegado arriba del todo del mapa, esté donde esté el puntero: tapa el puntero si está en la cabecera de la carpeta y queda a unos 300 px si está abajo. El usuario lo vio en la app el 2026-11-30.

La causa está en `placeTooltip` (`ui/src/lib/components/tooltip.ts`): coloca el tooltip debajo del bloque o, si no cabe, encima, y si tampoco cabe lo recorta a `y = 0`, sin tener en cuenta la altura del puntero, que ni siquiera recibe. Medido en el backend simulado a 1440 × 900 sobre `Users` (treemap): puntero a 350 → tooltip de 317 a 382 (encima del puntero); puntero a 690 → el mismo sitio. En el icicle, que desde 4.2f llena la columna, puede pasar con filas altas.

## What Changes

- Cuando el tooltip no cabe ni debajo ni encima del bloque bajo el puntero, se coloca junto al puntero: debajo de él, separado por el mismo hueco que ahora, o encima si debajo no cabe. Nunca tapa el puntero y sigue entero dentro del mapa.
- Los casos en los que cabe junto al bloque no cambian: debajo del bloque, empezando en el puntero, reflejado a la izquierda o arriba junto a los bordes.
- Vale igual para el icicle y el treemap, que comparten el componente `Tooltip`. Sin Rust, IPC, tokens ni textos. El canvas coloca igual el tooltip del treemap (versión 57, mesa 3.76 reexportada; decidido al implementar).

Cubre RF-EXP-1 y RF-EXP-8 (el tooltip de los bloques del icicle y del treemap).

**Planificación**: arreglo intercalado por decisión del usuario el 2026-11-30, **4.2h `fix-tooltip-tall-blocks`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 1.4b `add-icicle-explorer` y de 4.2 `add-treemap-view`, archivados. Es independiente de 4.2g `fix-treemap-header-text`, en curso (no tocan el mismo código salvo una línea de `Treemap.svelte`). Tamaño S (una sesión).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: el requisito «Tooltip de bloque» precisa dónde va el tooltip cuando el bloque bajo el puntero no le deja sitio ni debajo ni encima, con escenarios para el icicle y el treemap.
- `design-system`: el requisito «Tooltip» añade que, sin sitio junto al bloque, se coloca junto al punto en vertical sin taparlo.

## Fuera de alcance

- Cambiar el aspecto del tooltip (colores, tamaños, contenido, ancho máximo) o su hueco (`space.6`).
- Usar la cabecera de una carpeta del treemap como ancla (opción descartada en la exploración: no resuelve el borde inferior ni los huecos entre hijos).
- Un tooltip que sigue al cursor en todos los casos (rompería la regla de no tapar el bloque cuando cabe).
- Otros tooltips de la app (`title` del navegador en la lista, la ruta, etc.).

## Impact

- `ui/src/lib/components/tooltip.ts` (`placeTooltip` recibe la Y del puntero) y `tooltip.test.ts`.
- `ui/src/lib/components/Tooltip.svelte` (propiedad nueva `pointerY`), sus usos en `ui/src/lib/viz/icicle/Icicle.svelte`, `ui/src/lib/viz/treemap/Treemap.svelte` y el catálogo (`ui/src/routes/catalog/Components.svelte`).
- Pruebas e2e del treemap (`ui/e2e/`); las capturas de referencia existentes no deberían cambiar.
- `docs/04-diseno-ui.md` (fila `Tooltip` de §2), `docs/03-planificacion.md` (fila 4.2h) y, al archivar, `openspec/specs/folder-explorer/spec.md` y `openspec/specs/design-system/spec.md`.
