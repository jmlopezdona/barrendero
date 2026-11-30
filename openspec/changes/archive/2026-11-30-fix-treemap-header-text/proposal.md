# Proposal

## Why

En el treemap, el texto de la cabecera de cada carpeta («nombre · tamaño» y, en el foco, «↑ nombre · tamaño») no está centrado en vertical en su franja de 20 px (`treemap.header`): queda alto. El usuario lo vio en la app el 2026-11-30, al terminar 4.2d `fix-crisp-map-edges`, sobre todo en la cabecera del foco.

Dos causas, medidas en una captura ampliada del backend simulado:

1. `drawHeader` (`ui/src/lib/viz/treemap/draw.ts`) coloca el texto con `textBaseline = 'top'` y un cálculo de interlineado (`HEADER_PAD_Y` y `type.line-height.tight`), no por el centro de las letras. Las mayúsculas quedan entre 1 y 2 px por encima del centro de la franja, en todas las cabeceras.
2. En un bloque seleccionado, el anillo blanco de 3 px (`stroke.3`, `focus.ring`) tapa la parte de arriba de la franja. Al entrar en una carpeta, el foco queda seleccionado y su texto se pega al anillo.

## What Changes

- El texto de la cabecera de una carpeta del treemap se centra en vertical por la altura de sus mayúsculas, en la parte de la franja que se ve: toda la franja, o la franja menos el anillo de arriba si el bloque está seleccionado. El nombre y el tamaño comparten la misma línea base.
- El canvas del diseño (`Explorer.dc.html`) coloca igual el texto de la cabecera, y se reexportan las mesas del treemap.
- Nada más cambia: ni la disposición, ni los colores, ni los tamaños de letra, ni las hojas (nombre y tamaño en dos líneas), ni el icicle. Sin Rust, IPC, tokens ni textos.

Cubre RF-EXP-8 (el treemap, «cada carpeta con sus hijos dentro lleva una cabecera con su nombre y su tamaño»).

**Planificación**: arreglo intercalado por decisión del usuario el 2026-11-30, **4.2g `fix-treemap-header-text`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 4.2 `add-treemap-view` y de 4.2d `fix-crisp-map-edges`, archivados. (Al implementarlo, 4.2e y 4.2f y las versiones 54 y 55 del canvas ya estaban usadas por `improve-dialog-close-and-focus` y `adapt-icicle-depth`: este change es 4.2g y la versión 56.) Tamaño S (una sesión).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: un requisito nuevo, «Texto de la cabecera del treemap centrado», que fija dónde va el texto en la franja de cabecera, también con el anillo de seleccionado.

## Fuera de alcance

- Cambiar el alto de la cabecera (`treemap.header`), el tamaño o el peso de su letra, o el margen horizontal.
- El texto de las hojas del treemap y de los bloques del icicle, que se ven bien.
- La cabecera del panel o la ruta de navegación (DOM).

## Impact

- `ui/src/lib/viz/treemap/draw.ts` (`drawHeader`) y `draw.test.ts`; quizá `ui/src/lib/viz/icicle/draw.ts` si la medida de las mayúsculas se añade a `Measurer`, que comparten.
- `docs/design-hifi/sources/Explorer.dc.html` (canvas versión 56) y las mesas que muestran el treemap, reexportadas y publicadas en claude.ai.
- Capturas de referencia de Playwright del treemap en macOS y en Windows; capturas de la web (`pnpm site:shots`) y del README.
- `docs/03-planificacion.md` (fila 4.2g), `docs/design-hifi/README.md` (versión 56) y `openspec/specs/folder-explorer/spec.md` (al archivar).
