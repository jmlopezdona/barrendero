# Tasks

## 0. Antes de empezar

- [x] 0.1 Comprobar que 4.2h `fix-tooltip-tall-blocks` está archivado (`openspec list` no lo muestra y `openspec/specs/folder-explorer/spec.md` tiene su texto en «Tooltip de bloque»). Si no, archivarlo primero (decisión del usuario).

## 1. Diseño en el canvas

- [x] 1.1 En `docs/design-hifi/sources/Explorer.dc.html`: el interruptor junto al selector con el alcance «4.2i» (no en «completo», que no tiene selector: design D5), la propiedad `detalles` (activado / desactivado) y el valor `foco-detalles` del selector (design D5). Iconos `MessageSquareText` / `MessageSquareOff`, variante en pista (botón de 36 px con icono de 14 px dentro de una pista como la del selector) y `space.8` de separación. Verificar abriendo el canvas en los dos temas y en macOS / Windows: el interruptor tiene el mismo alto que el selector y no tapa las migas.
- [x] 1.2 Exportar las mesas nuevas 3.89 (activado), 3.90 (desactivado, con el puntero sobre un bloque sin tooltip) y 3.91 (foco del teclado), y reexportar las mesas con la cabecera del mapa exportadas con el alcance completo (lista en el README). Verificar que las exportadas con alcances anteriores a 4.2i salen idénticas byte a byte. Usar un puerto libre y comprobarlo con `curl` antes de exportar.
- [x] 1.3 Nota de la versión nueva del canvas en `docs/design-hifi/README.md`, filas de 3.89–3.91 y publicación en el canvas de claude.ai. Verificar releyendo el README y abriendo el canvas publicado.

## 2. Componente base

- [x] 2.1 `IconButton`: propiedad opcional `pressed` con `aria-pressed` y `data-pressed`, y variante `track` (pista como la del `ViewToggle`; pulsado, fondo `bg.raised` e icono `text.primary`; sin pulsar, transparente e icono `text.secondary`; anillo de foco por dentro), según design D1. Sin `pressed` y con las otras variantes no cambia nada. Verificar con `pnpm --filter ui check`, `no-hardcoded-values.test.ts` y que la pista mide exactamente lo mismo que el `ViewToggle`.
- [x] 2.2 En `/catalog`, el `IconButton` de dos estados en pista, pulsado y sin pulsar, que se cambia con el ratón y el teclado. Pruebas en `ui/e2e/components.dev.test.ts`: `aria-pressed` cambia con un clic y con Espacio, el nombre no cambia y el aspecto coincide con la captura. Verificar con `pnpm --filter ui exec playwright test e2e/components.dev.test.ts -g IconButton`.

- [x] 2.3 `ViewToggle`: borde con `--bz-border` en lugar del inexistente `--bz-border-default` (design D6), y `no-hardcoded-values.test.ts` falla si un componente usa una variable `--bz-*` que no está en `tokens.css`. Verificar con esa prueba, con la captura del `ViewToggle` del catálogo (regenerada y revisada) y midiendo que el selector y el interruptor miden 44 px.

## 3. Estado recordado

- [x] 3.1 `ui/src/lib/explore/map-tooltips.ts` (design D2) con `map-tooltips.test.ts`: por defecto `on`; lo guardado se lee; un valor raro, un `getItem` o `setItem` que lanza y la falta de `localStorage` dan `on` sin fallar; `?tips=off` manda en el mock y no fuera de él. Verificar con `pnpm --filter ui exec vitest run src/lib/explore/map-tooltips.test.ts`.

## 4. Mapas y pantalla

- [x] 4.1 `Icicle.svelte` y `Treemap.svelte`: propiedad `tooltips` (por defecto `true`); con `false` no se pinta `Tooltip` y el resaltado sigue (design D3). Verificar con `pnpm --filter ui check` y con las pruebas e2e de tooltip actuales (`explore.test.ts` y `treemap.test.ts -g tooltip`) en verde sin cambios.
- [x] 4.2 Textos `explore.tooltips.label` en `ui/src/lib/i18n/messages/es.ts` («Detalles al pasar el puntero») y `en.ts` («Details on hover»), con el glosario de `docs/04-diseno-ui.md` §2.9. Verificar con `pnpm --filter ui check` y `no-literal-text.test.ts`.
- [x] 4.3 En `ui/src/routes/explore/[scanId]/+page.svelte`, el interruptor junto al `ViewToggle` en un grupo con `space.8` (design D4), con el estado de `initialTooltips`, que se guarda al cambiar y se pasa a `mapProps`. Verificar con `pnpm dev` en `/scan/%2F?scan=instant`, en el treemap y en el icicle, en los dos temas.
- [x] 4.4 Pruebas e2e nuevas (p. ej. `ui/e2e/tooltip-toggle.test.ts`) con el mock de macOS:
  - por defecto, el interruptor está pulsado y el tooltip aparece;
  - al pulsarlo, ningún bloque del treemap ni del icicle muestra tooltip, y el resaltado y el clic siguen;
  - el estado se conserva al cambiar de mapa y al recargar;
  - `&tips=off` lo abre desactivado sin guardarlo;
  - Tab desde el selector llega al interruptor y Espacio lo cambia;
  - en inglés se llama «Details on hover»;
  - y lo mismo con el árbol de Windows (`drives=windows`).

  Verificar con `pnpm --filter ui exec playwright test e2e/tooltip-toggle.test.ts`.

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RF-EXP-11 (interruptor del tooltip, Hito 4, 4.2i) y decisión 29 en §7 (discreto junto al selector, activado por defecto, recordado, sin Ajustes). Verificar releyendo RF-EXP-8 y RF-EXP-11 juntos.
- [x] 5.2 `docs/02-arquitectura.md`: en el Explorador, el punto 7 (Tooltip) dice que se puede apagar con el interruptor, y `map-tooltips.ts` aparece junto a `map-view.ts`. Verificar releyendo esos puntos.
- [x] 5.3 `docs/03-planificacion.md`: fila 4.2i `add-tooltip-toggle` en el Hito 4:
  - capacidades `folder-explorer` y `design-system`;
  - RF-EXP-1, RF-EXP-8, RF-EXP-11, RNF-7 y RNF-9;
  - depende de 1.4b, 4.2 y 4.2h;
  - tamaño S-M.

  Añadir su nota en la lista de orden y comprobar que el número no choca con otro change.
- [x] 5.4 `docs/04-diseno-ui.md`: fila `IconButton` con `pressed` y la variante `track` (§2.6), nota del Explorador en 4.2i, estados «tooltip desactivado» e «interruptor con el foco» del Explorador en §3 y versión del canvas. Verificar releyendo las filas.
- [x] 5.5 `AGENTS.md`: `&tips=off|on` y la clave `barrendero.explorer.tooltips` en el punto del treemap. Verificar releyendo el punto.
- [x] 5.6 Revisar `docs/` frente a lo implementado (01-funcional, 02-arquitectura, 03-planificacion, 04-diseno-ui, design-hifi/, 05-desarrollo), además de `README.md` y `site/`. Anotar cualquier desvío en «Impacto en docs/» del design.

## 6. Capturas y cierre

- [x] 6.1 `pnpm test:e2e` en macOS. Regenerar solo las capturas `-darwin` que fallen por la cabecera del mapa, revisarlas una a una y comprobar que ninguna cambia por otra cosa.
- [x] 6.2 `pnpm site:shots` y copiar `explorer-{dark,light}-es.png` a `docs/images/explorer-{dark,light}.png`. Revisar las capturas antes de confirmarlas: el interruptor se ve y el resto no cambia.
- [x] 6.3 `pnpm lint` y `pnpm test` en verde en macOS.
- [x] 6.4 Si se añadió alguna dependencia (no se espera ninguna: los iconos ya están en `@lucide/svelte`), `pnpm notices` y `pnpm audit:deps`. Verificar con `git diff --stat` de `package.json` y `Cargo.toml`.
- [x] 6.5 Comprobación manual en macOS (`pnpm tauri dev`, análisis real de Macintosh HD):
  - el interruptor junto al selector, con el mismo alto;
  - apagarlo quita el tooltip en el treemap y en el icicle;
  - se recuerda al cerrar y reabrir la app;
  - VoiceOver lo anuncia con su nombre y si está pulsado;
  - en los dos temas.
- [x] 6.6 Comprobación manual en Windows 11 (pc-juegos, `pnpm tauri dev`):
  - lo mismo que en la 6.5, con Narrador o UI Automation;
  - `pnpm test:e2e` regenerando solo las capturas `-win32` que fallen por la cabecera y revisándolas.
- [x] 6.7 `openspec validate add-tooltip-toggle --strict` sin errores.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-tooltip-toggle` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3), marcando 4.2i como hecha.
