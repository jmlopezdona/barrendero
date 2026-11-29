# Design

## Context

Motivación en `proposal.md` («Why»); requisitos en `specs/folder-explorer/spec.md`.

Estado actual (4.2 `add-treemap-view`):

- `ui/src/lib/explore/map-view.ts`: `savedMapView` devuelve `'icicle'` si no hay nada guardado en `localStorage` (`barrendero.explorer.mapView`), si el valor no es válido o si el almacenamiento falla. `initialMapView` antepone `?viz=` solo con el backend simulado.
- El selector es `ViewToggle` (`role="radiogroup"`). Pinta las opciones en el orden del array que recibe; las flechas, Inicio y Fin siguen ese orden. El Explorador (`ui/src/routes/explore/[scanId]/+page.svelte`) y el catálogo (`ui/src/routes/catalog/Components.svelte`) le pasan `icicle, treemap`.
- Las pruebas e2e abren el Explorador sin `?viz=` y con un `localStorage` vacío en cada prueba, así que hoy todas parten del icicle. Muchas lo usan (bloques, foco, capturas): `explore`, `cart`, `delete`, `panel`, `panel-width`, `scan`, `theme`, `i18n`, `perf`, `undo`, `rescan`, `ai`…
- En el canvas, `Explorer.dc.html` construye el selector en `viewToggleVals` con el orden icicle, treemap. El selector sale en los alcances `4.2`, `3.5`, `3.4` y `4.4a` (unas 26 mesas: 3.74–3.80, 3.81, 3.82–3.88, 7.x del Explorador en claro y 8–8.6). El ajuste «vista» del canvas vale `icicle` por defecto y cada mesa fija su estado.

## Goals / Non-Goals

**Goals:**

- Que sin preferencia se abra el treemap y que el selector muestre primero el treemap, en la app real y en el mock.
- Que las pruebas sigan probando lo mismo que ahora sin reescribirlas para el treemap.

**Non-Goals:**

- Cambiar el ajuste «vista» por defecto del canvas: las mesas son estados explícitos, no el primer arranque.
- Cambiar `ViewToggle`: el orden es un dato de quien lo usa.

## Decisions

### D1. El valor por defecto cambia en `savedMapView`

Un solo valor de reserva (`'treemap'`) para los tres casos: sin preferencia, preferencia ilegible y almacenamiento que falla. Así lo dice la spec («ilegible» abre con el treemap).

- *Alternativa*: escribir `'treemap'` en `localStorage` en el primer arranque. Se descarta porque no aporta nada y mezcla «nunca eligió» con «eligió el treemap».
- No se migra nada: quien guardó `icicle` lo sigue viendo (fuera de alcance en el proposal).

### D2. El orden del selector lo da el array de opciones

Treemap primero en los dos usos (Explorador y catálogo), sin tocar `ViewToggle`. Con eso, el orden visual, el del lector de pantalla y el del teclado (flechas, Inicio = treemap, Fin = icicle) cambian a la vez, porque `ViewToggle` ya los saca del orden del array.

### D3. Las pruebas e2e parten del icicle con `storageState` en `playwright.config.ts`

En `use` de los proyectos `preview` y `dev`, un `storageState` con `barrendero.explorer.mapView = icicle` para los orígenes de `vite preview` y `vite dev`. Cada prueba sigue empezando con su propio contexto, pero con esa vista ya elegida. Así no hay que añadir `&viz=icicle` en decenas de URL y las pruebas que usan el icicle no cambian.

- Las pruebas de la vista por defecto (`treemap.test.ts`, describe «selector») anulan esa vista con `test.use({ storageState: { cookies: [], origins: [] } })` y comprueban que, sin preferencia, se abre el treemap.
- `?viz=` sigue mandando sobre lo guardado y no se guarda (sin cambios).
- *Alternativa*: dejar que todo parta del treemap y regenerar todas las capturas. Se descarta porque las pruebas del icicle dejarían de probar el icicle, y el trabajo se multiplica por dos sistemas.
- *Alternativa*: un `addInitScript` en cada fichero. Se descarta porque son unos 25 ficheros y es fácil olvidarse en uno nuevo.
- `settings.test.ts` dice que «cada prueba empieza con el almacenamiento vacío». Con D3 solo tiene la vista del mapa, que esa prueba no lee. Se ajusta el comentario.

### D4. Las capturas con el selector se regeneran

Aunque las pruebas partan del icicle, el selector cambia de orden y aparece en toda captura del Explorador con alcance actual. Hay que regenerar las referencias `-darwin` y `-win32` que lo contienen y revisar que el único cambio sea el orden del selector (y el treemap en la del primer arranque).

### D5. El canvas solo cambia el orden

En `Explorer.dc.html`, `viewToggleVals` y la plantilla del selector pintan primero el treemap. Se reexportan las mesas con el selector (alcances `4.2`, `3.5`, `3.4` y `4.4a`, también las claras). La mesa 3.74 («Selector Icicle / Treemap, con el icicle») pasa a «Selector Treemap / Icicle», con el icicle elegido. La 3.79 (foco en la opción treemap) mantiene su estado. `03-explorador.png` (alcance `completo`, sin selector) es la mesa de control y debe salir idéntica. La versión del canvas sube a la 52.

## Estados de UI y capturas

Implementa las mesas de `docs/design-hifi/` con el selector: 3.74–3.80 (`03.74-selector.png` … `03.80-treemap-windows.png`), 3.81 (engranaje), 3.82–3.88, las del Explorador en claro de la página «Tema claro» (7.x) y 8–8.6 (IA). Estados de `docs/04-diseno-ui.md` §3 cubiertos: los del Explorador con el treemap (selector con el icicle y con el foco, treemap en la raíz…). No hay estados nuevos: el primer arranque del Explorador muestra el estado «treemap en la raíz» (3.75).

## Risks / Trade-offs

- [Quien nunca tocó el selector ve otro mapa al actualizar] → Es lo que se pide. El selector está a la vista y la elección se recuerda.
- [El `storageState` común oculta que la app abre con el treemap] → Las pruebas de la vista por defecto lo anulan y lo comprueban de forma explícita, y `map-view.test.ts` cubre la lógica.
- [Regenerar capturas puede colar un cambio no buscado] → Revisar cada diferencia antes de aceptarla, y que las mesas de control salgan idénticas.
- [El orden del selector sale en muchas mesas del canvas] → Se reexportan todas las del alcance afectado. Una reexportación «idéntica» indica un servidor viejo en el puerto (memoria del proyecto): puerto libre y `curl` antes de exportar.

## Migration Plan

No hay datos que migrar. Para volver atrás basta con revertir el commit: la clave de `localStorage` y sus valores no cambian.

## Impacto en docs/

- `docs/01-funcional.md`: RF-EXP-8 («sin preferencia, el icicle» pasa a «sin preferencia, el treemap», y el selector pasa a «Treemap / Icicle», con el treemap primero). La decisión 22 de §7 se reabre en lo de la vista por defecto, con fecha 2026-11-29 y «decisión del usuario».
- `docs/03-planificacion.md`: fila 4.2b `make-treemap-default-view` en la tabla de hitos y entrada en la lista ordenada, intercalada sin cambiar lo siguiente (4.3).
- `docs/04-diseno-ui.md`: el párrafo «Explorador en 4.2» (vista por defecto y orden del selector), la fila del glosario («Vista del mapa · Treemap · Icicle») y las menciones al selector «Icicle / Treemap» que describen el estado actual.
- `docs/design-hifi/`: `sources/Explorer.dc.html` con el orden nuevo, las mesas reexportadas y una nota de la versión 52 en `README.md` (la fila 3.74 cambia de título).
- `docs/02-arquitectura.md`: no cambian módulos, IPC ni modelo de datos, pero la revisión final (5.2) encontró que describía el valor por defecto (§ «Treemap», punto 8: ilegible o ausente, `icicle`) y las pruebas visuales. Se actualizan el valor por defecto y el orden del selector, el icicle elegido en las pruebas con `storageState` y lo que prueba `e2e/treemap.test.ts`.
- Nota de implementación (no es un documento de `docs/`): Playwright con la tolerancia del 1 % no detectaba el cambio de orden del selector, así que las capturas se regeneraron con tolerancia 0 y se revisó cada diferencia. Se conservaron las referencias anteriores de las capturas que solo cambiaban por suavizado o por una deriva previa, y no por el selector: los diálogos del catálogo, `drive-cards`, `scan-parts`, Ajustes y cuatro de IA.
- Fuera de `docs/`: `AGENTS.md` («Treemap (4.2)»: selector «Treemap / Icicle» y la vista por defecto) y `README.md` si menciona el selector o el estado del hito 4.
