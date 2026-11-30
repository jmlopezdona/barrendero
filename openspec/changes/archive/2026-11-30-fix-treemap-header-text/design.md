# Design

## Context

Ver «Why» en `proposal.md`. `drawTreemap` pone `textBaseline = 'top'` para todo el texto, y `drawHeader` coloca la línea en `r.y + HEADER_PAD_Y + (header − 2·HEADER_PAD_Y − HEADER_LINE) / 2`, con `HEADER_LINE = 12 px × 1,2`. Con `top`, lo que se centra es la caja del interlineado, no las letras. El anillo de seleccionado se traza hacia dentro (`lineWidth(stroke.3)`) sobre la franja. En el canvas del diseño, la cabecera es un `<span>` de 14 px de alto con `padding: 3px 8px 0` en el bloque y el anillo es un `box-shadow` interior de 3 px.

Capturas de `docs/design-hifi/` que se implementan: las del treemap (3.75–3.77, 3.79, 3.80 y 7.5). Estados de `docs/04-diseno-ui.md` §3: el treemap en la raíz, con el foco profundo y seleccionado, en los dos temas. No se añade ningún estado.

## Goals / Non-Goals

**Goals:** las mayúsculas de la cabecera centradas en la parte visible de la franja, igual en macOS y en Windows y con cualquier fuente de reserva.

**Non-Goals:** cambiar tamaños, pesos, márgenes horizontales ni el texto de las hojas.

## Decisions

### D1. Centrar por la altura de las mayúsculas, medida

Para la cabecera, `textBaseline = 'alphabetic'` y la línea base en `top + (alto + mayúsculas) / 2`. `mayúsculas` es `actualBoundingBoxAscent` de `measureText('H')` con la fuente del nombre (`HEADER_NAME_FONT`), guardado en `Measurer` por fuente (un método `capHeight(font)` junto a `width`). El tamaño, en mono de 11 px, se escribe en la misma línea base. Así las letras se centran de verdad sea cual sea la fuente que use el sistema (Inter, o una de reserva si no ha cargado), y no se depende del interlineado. Si `actualBoundingBoxAscent` no existe (el contexto de grabación de las pruebas lo puede omitir), se usa `0,72 × tamaño de letra`, la altura de mayúsculas de Inter.

*Alternativa:* `textBaseline = 'middle'`. Centra la caja de la fuente (ascendente y descendente), que en Inter queda por debajo del centro de las mayúsculas, y depende de las métricas de cada fuente.

### D2. La parte visible de la franja

`top` y `alto` son la franja entera (`r.y`, `treemap.header`) o, si el bloque está seleccionado, la franja menos el grosor del anillo arriba (`top = r.y + anillo`, `alto = header − anillo`, con el anillo en píxeles físicos enteros como en 4.2d). La línea base se ajusta a píxeles físicos (`snap`) para que el texto no cambie de posición por medio píxel entre fotogramas.

### D3. El canvas del diseño

En `Explorer.dc.html`, la cabecera conserva su `<span>` de 14 px, pero el margen de arriba del bloque pasa a centrarlo en la parte visible: `(20 − 14) / 2 = 3 px` sin seleccionar y `3 + 3 / 2 = 4,5 px` seleccionado (con `align-items: center` el texto ya se centra en esos 14 px). Es la versión 56 del canvas. Se reexportan las mesas del treemap, con la 3.74 (icicle) como control, y se publica en claude.ai.

## Risks / Trade-offs

- [La medida de `H` difiere entre fuentes y sistemas] → es lo que se quiere: se centra lo que se dibuja. Se comprueba en macOS y en pc-juegos.
- [Las capturas de referencia del treemap cambian en los dos sistemas] → se regeneran solo las que fallen, revisándolas.
- [Las letras con descendentes (`g`, `p`, `j`) bajan de la línea base] → se centran las mayúsculas, como en el resto de la interfaz. Los descendentes ocupan el espacio de abajo.

## Impacto en docs/

- `docs/03-planificacion.md`: fila 4.2g y su punto del §5 al archivar.
- `docs/design-hifi/`: canvas versión 56 (`sources/Explorer.dc.html`) y las mesas del treemap reexportadas; nota de la versión en `README.md` y en `docs/04-diseno-ui.md`.
- `docs/02-arquitectura.md`: en el `draw.ts` del treemap, que el texto de la cabecera se centra por la altura de las mayúsculas medida (`Measurer.capHeight`).
- `docs/01-funcional.md` y `docs/05-desarrollo.md`: ninguno; no cambia ningún requisito ni comando.
- `docs/images/` y `site/`: capturas regeneradas; los textos no cambian.
- Numeración corregida al implementar: el change se propuso como 4.2e y canvas versión 54, pero esos números ya los habían usado `improve-dialog-close-and-focus` (4.2e, v54) y `adapt-icicle-depth` (4.2f, v55). Es 4.2g y la versión 56.
- Mesas reexportadas: 3.75, 3.78, 3.79 y 3.80 (las que tienen una carpeta con cabecera seleccionada). 3.74 (control), 3.76, 3.77 y 7.5 salen iguales; la 7.5 del repo ya difería solo en el suavizado desde la v55 y se dejó.
- Capturas de Playwright: ninguna `-darwin` falló (el texto se mueve 1–2 px, dentro de `maxDiffPixelRatio: 0.01`), así que no se regeneró ninguna.
