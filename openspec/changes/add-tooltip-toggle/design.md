# Design

## Context

Ver proposal.md para el motivo.

Hoy el tooltip de los bloques no se puede apagar. El icicle (`ui/src/lib/viz/icicle/Icicle.svelte`) y el treemap (`ui/src/lib/viz/treemap/Treemap.svelte`) guardan el bloque bajo el puntero en `hovered` y derivan `tip` de él; si hay `tip`, pintan `Tooltip`. `hovered` también sirve para el resaltado y no se toca.

La cabecera del mapa (`.map-head` de `ui/src/routes/explore/[scanId]/+page.svelte`) tiene las migas y, a la derecha, el `ViewToggle` «Treemap / Icicle». La vista elegida se recuerda con un módulo puro, `ui/src/lib/explore/map-view.ts`: clave de `localStorage` `barrendero.explorer.mapView`, valor por defecto, lectura tolerante a fallos y `?viz=` en el mock, que manda sobre lo recordado sin guardarse. El interruptor sigue ese mismo patrón.

`IconButton` (`ui/src/lib/components/IconButton.svelte`) es el botón base de solo icono: variantes ghost / outline, tamaños dense (36 px) y default (44 px, el del engranaje de Ajustes) y `label` obligatoria. No tiene estado pulsado.

Este change parte de 4.2h `fix-tooltip-tall-blocks` ya archivado: los dos tocan `Icicle.svelte`, `Treemap.svelte` y el requisito «Tooltip de bloque», cuya delta aquí incluye el texto de 4.2h.

Pantallas y estados (`docs/04-diseno-ui.md` §3, Explorador): se añaden «tooltip desactivado» e «interruptor con el foco del teclado». Las mesas del canvas que muestran la cabecera del mapa ganan el interruptor: 3.74 (selector), 3.75 (treemap), 3.76 (tooltip del treemap), 3.77–3.80, 3.81 y las posteriores exportadas con el alcance completo. La lista exacta sale del README de `docs/design-hifi/` al implementar.

## Goals / Non-Goals

**Goals:**
- Apagar y encender el tooltip de los dos mapas desde la cabecera del mapa, con un control discreto.
- Que quien no lo toque vea exactamente lo de hoy.
- Recordar la elección como la vista del mapa, sin Rust ni IPC.

**Non-Goals:**
- Ajustes, atajos de teclado, retraso del tooltip u otros tooltips (ver proposal, «Fuera de alcance»).

## Decisions

### D1. Un `IconButton` de dos estados, no un componente nuevo

`IconButton` gana `pressed?: boolean`. Si se pasa, el botón lleva `aria-pressed` y `data-pressed`. Sin `pressed` no cambia nada para los usos actuales.

- Aspecto: variante outline y tamaño default (44 px, el alto exacto del `ViewToggle`: `target.dense` + 2 × `space.3` + 2 × `stroke.1`). Pulsado, el icono en `text.primary`; sin pulsar, en `text.secondary`. El relleno y el borde son los de outline en los dos estados, para que no compita con la opción elegida del selector. Sin tokens nuevos.
- Iconos: `MessageSquareText` activado y `MessageSquareOff` desactivado (`@lucide/svelte`, por `Icon`). El icono lo elige la pantalla según el estado; `IconButton` sigue recibiendo un solo `icon`.
- Nombre accesible fijo («Detalles al pasar el puntero» / «Details on hover»), con el estado en `aria-pressed`. Es el patrón WAI-ARIA del *toggle button*: si el nombre cambiara con el estado, el lector anunciaría dos cosas contradictorias. El mismo texto va en `title`, para quien no sepa qué es el icono.
- Alternativas: (a) un `Switch` nuevo con texto, que no es discreto y obliga a un componente más; (b) una tercera opción dentro del `ViewToggle`, que mezcla una elección exclusiva (la vista) con un sí/no.

### D2. Estado recordado en un módulo puro, como la vista

`ui/src/lib/explore/map-tooltips.ts`: clave `barrendero.explorer.tooltips`, valores `on` / `off`, por defecto `on`. Funciones `savedTooltips`, `saveTooltips` e `initialTooltips(search, mock)` con el almacén inyectado y tolerantes a un `localStorage` lleno, bloqueado o con un valor raro (como `map-view.ts`). En el mock, `&tips=off|on` en la URL manda sobre lo recordado y no se guarda.

- Se guarda en la UI (`localStorage` del webview), no en `settings.json`, porque es una preferencia de la vista como el ancho del panel o el mapa elegido, y no está en Ajustes.
- Playwright no necesita `storageState` nuevo: sin preferencia, el tooltip está activado, que es lo que esperan las pruebas actuales.

### D3. Los mapas reciben `tooltips: boolean`

`Icicle` y `Treemap` reciben `tooltips` (por defecto `true`, para el catálogo y las pruebas de componente). Con `false`, `tip` es `undefined` y no se pinta `Tooltip`. `hovered` y el resaltado no cambian. La pantalla lo pasa en `mapProps`, así que cambiar de mapa conserva el estado.

### D4. Sitio en la cabecera del mapa

El selector y el interruptor van juntos en un grupo a la derecha de las migas, separados por `space.8`. El grupo no encoge: las migas se parten en más líneas antes, como hoy con el selector solo. En el orden de Tab, el interruptor va justo después del selector.

### D5. Canvas

En `docs/design-hifi/sources/Explorer.dc.html`, el interruptor se pinta junto al selector con el alcance nuevo «4.2i» y con «completo». Un `detalles` (activado / desactivado) cambia su estado, y el selector gana el valor `foco-detalles` para el anillo de foco en el interruptor. Mesas nuevas:
- 3.89, el interruptor activado junto al selector (treemap);
- 3.90, desactivado, con el puntero sobre un bloque sin tooltip;
- 3.91, el interruptor con el foco del teclado.

Se reexportan las mesas con la cabecera del mapa que se exportaron con el alcance completo. Las exportadas con alcances anteriores a 4.2i no cambian.

## Risks / Trade-offs

- [Cambian muchas capturas de referencia: todas las del Explorador que muestran la cabecera del mapa, en los dos SO] → Es el coste de un control visible. Se regeneran solo las que fallan por la cabecera, revisándolas una a una, y una prueba comprueba que, sin tocar el interruptor, el tooltip sigue apareciendo igual.
- [Un usuario apaga el tooltip y luego no recuerda por qué no aparece] → El interruptor está junto al mapa y su icono tachado lo dice; el `title` lo nombra.
- [La cabecera se queda sin sitio en ventanas estrechas] → Son 44 px + `space.8` más. Las migas ya se parten en varias líneas; se comprueba con el ancho mínimo de la ventana.
- [Icono de 20 px junto a los de 14 px del selector] → Es el tamaño del engranaje de Ajustes (`size="default"`). Si en el canvas se ve grande, se decide allí y se anota aquí.

## Impacto en docs/

- `docs/01-funcional.md`: RF-EXP-11 (interruptor del tooltip, Hito 4) y decisión 29 en §7 (interruptor discreto junto al selector, activado por defecto, recordado, sin Ajustes).
- `docs/02-arquitectura.md`: en el Explorador, el punto 7 (Tooltip) dice que se puede apagar, y `map-tooltips.ts` se añade junto a `map-view.ts`.
- `docs/03-planificacion.md`: fila 4.2i `add-tooltip-toggle` en el Hito 4 y su nota en la lista de orden; al archivar, ✅.
- `docs/04-diseno-ui.md`: fila `IconButton` (`pressed`), nota del Explorador en 4.2i, estados del Explorador en §3 y nota de la versión del canvas.
- `docs/design-hifi/`: `sources/Explorer.dc.html`, mesas 3.89–3.91, las reexportadas y el README.
- `docs/05-desarrollo.md`: ninguno, salvo que describa los parámetros del mock (se revisa en la tarea de docs).
- `AGENTS.md`: `&tips=off` y la clave `barrendero.explorer.tooltips`, junto a lo del treemap.
- `README.md`, `docs/images/` y `site/`: las capturas del Explorador ganan el interruptor (`pnpm site:shots`). El texto de la web solo se toca si enumera los controles del mapa.
