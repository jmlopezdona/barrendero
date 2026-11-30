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

### D1. Un `IconButton` de dos estados en pista, no un componente nuevo

`IconButton` gana `pressed?: boolean` y la variante `track`. Con `pressed`, el botón lleva `aria-pressed` y `data-pressed`. Sin `pressed` y con las variantes de siempre no cambia nada para los usos actuales.

- Aspecto (variante `track`): una pista hundida igual que la del `ViewToggle` (`bg.sunken`, borde `stroke.1` en `border.default`, `radius.10`, relleno `space.3`) con dentro un botón de 36 px (`target.dense`) sin borde, `radius.8` y el icono de 14 px, como las opciones del selector. Pulsado, fondo `bg.raised` e icono `text.primary` (como la opción elegida); sin pulsar, fondo transparente e icono `text.secondary`. El anillo de foco va por dentro del botón (`outline-offset` negativo), como en las opciones del selector. Mide lo mismo que el selector por construcción (`target.dense` + 2 × `space.3` + 2 × `stroke.1` = 44 px). Sin tokens nuevos.
- Iconos: `MessageSquareText` activado y `MessageSquareOff` desactivado (`@lucide/svelte`, por `Icon`). El icono lo elige la pantalla según el estado; `IconButton` sigue recibiendo un solo `icon`.
- Nombre accesible fijo («Detalles al pasar el puntero» / «Details on hover»), con el estado en `aria-pressed`. Es el patrón WAI-ARIA del *toggle button*: si el nombre cambiara con el estado, el lector anunciaría dos cosas contradictorias. El mismo texto va en `title`, para quien no sepa qué es el icono.
- Alternativas: (a) un `Switch` nuevo con texto, que no es discreto y obliga a un componente más; (b) una tercera opción dentro del `ViewToggle`, que mezcla una elección exclusiva (la vista) con un sí/no; (c) la variante outline de 44 px con icono de 20 px, probada con capturas el 2026-11-30 y descartada por el usuario: pesaba más que el propio selector, el icono desentonaba con los de 14 px y los dos estados apenas se distinguían.

### D2. Estado recordado en un módulo puro, como la vista

`ui/src/lib/explore/map-tooltips.ts`: clave `barrendero.explorer.tooltips`, valores `on` / `off`, por defecto `on`. Funciones `savedTooltips`, `saveTooltips` e `initialTooltips(search, mock)` con el almacén inyectado y tolerantes a un `localStorage` lleno, bloqueado o con un valor raro (como `map-view.ts`). En el mock, `&tips=off|on` en la URL manda sobre lo recordado y no se guarda.

- Se guarda en la UI (`localStorage` del webview), no en `settings.json`, porque es una preferencia de la vista como el ancho del panel o el mapa elegido, y no está en Ajustes.
- Playwright no necesita `storageState` nuevo: sin preferencia, el tooltip está activado, que es lo que esperan las pruebas actuales.

### D3. Los mapas reciben `tooltips: boolean`

`Icicle` y `Treemap` reciben `tooltips` (por defecto `true`, para el catálogo y las pruebas de componente). Con `false`, `tip` es `undefined` y no se pinta `Tooltip`. `hovered` y el resaltado no cambian. La pantalla lo pasa en `mapProps`, así que cambiar de mapa conserva el estado.

### D4. Sitio en la cabecera del mapa

El selector y el interruptor van juntos en un grupo a la derecha de las migas, separados por `space.8`. El grupo no encoge: las migas se parten en más líneas antes, como hoy con el selector solo. En el orden de Tab, el interruptor va justo después del selector.

### D5. Canvas

En `docs/design-hifi/sources/Explorer.dc.html`, el interruptor se pinta en pista (design D1) junto al selector con el alcance nuevo «4.2i» (el de 4.4a más el interruptor). No va en «completo», porque ese alcance no tiene selector (es el de las mesas del hito 2). Un `detalles` (activado / desactivado) cambia su estado, y el selector gana el valor `foco-detalles` para el anillo de foco en el interruptor. Mesas nuevas:
- 3.89, el interruptor activado junto al selector (treemap);
- 3.90, desactivado, con el puntero sobre un bloque sin tooltip;
- 3.91, el interruptor con el foco del teclado.

Ninguna mesa exportada usa «4.2i», así que no se reexporta ninguna. Las mesas de control 3.74, 3.75, 3.76, 3.79, 3.81 y 3.87 salen idénticas byte a byte (el selector va ahora en un grupo con el interruptor, sin cambiar de sitio). Desvío respecto al plan, anotado el 2026-11-30: el plan decía que el interruptor también iría en «completo» y que se reexportarían sus mesas.

### D6. El borde del selector, arreglado de paso

`ViewToggle.svelte` usaba `var(--bz-border-default)`, un token que no existe. El navegador descartaba la declaración y el selector de la app medía 42 px y no tenía borde, frente a los 44 px con borde del canvas (desde 4.2 `add-treemap-view`). Se detectó al implementar este change, el 2026-11-30, y el usuario decidió arreglarlo aquí: pasa a `--bz-border`, como el canvas, y el selector y la pista del interruptor miden 44 px. El mapa baja 2 px, y las capturas del Explorador se regeneran de todos modos por el interruptor. Para que no vuelva a pasar, `no-hardcoded-values.test.ts` comprueba además que toda variable `--bz-*` usada en `ui/src/lib/components/` existe en `tokens.css`.

## Risks / Trade-offs

- [Cambian muchas capturas de referencia: todas las del Explorador que muestran la cabecera del mapa, en los dos SO] → Es el coste de un control visible. Se regeneran solo las que fallan por la cabecera, revisándolas una a una, y una prueba comprueba que, sin tocar el interruptor, el tooltip sigue apareciendo igual.
- [Un usuario apaga el tooltip y luego no recuerda por qué no aparece] → El interruptor está junto al mapa y su icono tachado lo dice; el `title` lo nombra.
- [La cabecera se queda sin sitio en ventanas estrechas] → Son el ancho de la pista (44 px) + `space.8` más. Las migas ya se parten en varias líneas; se comprueba con el ancho mínimo de la ventana.

## Impacto en docs/

- `docs/04-diseno-ui.md`: además, la fila de `ViewToggle` dice que lleva el borde `border` (D6), si la fila menciona su aspecto.

- `docs/01-funcional.md`: RF-EXP-11 (interruptor del tooltip, Hito 4) y decisión 29 en §7 (interruptor discreto junto al selector, activado por defecto, recordado, sin Ajustes).
- `docs/02-arquitectura.md`: en el Explorador, el punto 7 (Tooltip) dice que se puede apagar, y `map-tooltips.ts` se añade junto a `map-view.ts`.
- `docs/03-planificacion.md`: fila 4.2i `add-tooltip-toggle` en el Hito 4 y su nota en la lista de orden; al archivar, ✅.
- `docs/04-diseno-ui.md`: fila `IconButton` (`pressed`), nota del Explorador en 4.2i, estados del Explorador en §3 y nota de la versión del canvas.
- `docs/design-hifi/`: `sources/Explorer.dc.html`, mesas 3.89–3.91 y el README (versión 58). No se reexportó ninguna mesa (design D5).
- `docs/05-desarrollo.md`: `&tips=off|on` en la lista de escenarios del backend simulado, junto a `&viz=`.
- `AGENTS.md`: `&tips=off` y la clave `barrendero.explorer.tooltips`, junto a lo del treemap.
- `README.md`, `docs/images/` y `site/`: las capturas del Explorador, del icicle, del borrado y la `og` ganan el interruptor (`pnpm site:shots`). El texto de la web no cambia, porque no enumera los controles del mapa, y el del README tampoco.
