# Tasks

## 1. Diseño (canvas)

- [x] 1.1 `Explorer.dc.html`: valor `2.2` del ajuste «alcance» (como `completo` sin desplegable de unidad, «Sugerencias», «En Papelera», «Vaciar Papelera…» ni «¿Qué es esto?»; «Revisar y borrar…» siempre deshabilitado; línea «→ hasta N GB libres al borrar lo marcado»; ayuda «… · Espacio: marcar»), y en todos los alcances con casillas, «Otros ficheros» sin casilla (hueco reservado) y casilla deshabilitada en las protegidas (D3, D8). Verificar abriendo el canvas: lo que se puede marcar coincide con la tabla de D3
- [x] 1.2 Envoltorios y mesas 3.33–3.41 (sin marcadas, marcadas, menú de un bloque, menú de una protegida con el motivo, dentro de una marcada, Windows 11, menú de una fila protegida en Windows, muchas marcadas recogida y desplegada), barra «Para borrar» al pie en `2.2` y `completo` (D10), y reexportar las del alcance `completo` que cambien, con el procedimiento del README de `design-hifi`. Verificar con una mesa de control idéntica píxel a píxel y con la validación del usuario antes de maquetar

## 2. Lógica del carrito

- [x] 2.1 `ui/src/lib/explore/cart.ts` con `Mark`, `Cart`, `coveringMark`, `markReason`, `toggle`, `remove`, `total`, `ids`, `chainOfBlock` y `chainOfChild` (D1). Verificar con vitest (`cart.test.ts`): marcar y desmarcar, marcar una carpeta quita sus descendientes, lo de dentro de una marcada no se marca, protegida y «Otros ficheros» rechazadas con su motivo, orden de marcado, total sin dobles, cadenas desde la vista y los hijos del mock en macOS y Windows, y la propiedad «ninguna marca es antepasada de otra» tras secuencias aleatorias de `toggle`
- [x] 2.2 `Explorer` (`state.svelte.ts`): `cart`, `toggleMark`, `unmark`, `isMarked`, `markedBytes`; el carrito sobrevive a `focus` y `up` (D2). Verificar con vitest en `explore.test.ts`: marcar, cambiar de foco y volver conserva las marcas
- [x] 2.3 `panel.ts`: `markable`, `marked` e `inherited` en `PanelRow` y «, marcada» / «, marcado» en `itemLabel` (`texts.ts`) (D4, D7). Verificar con vitest en `panel.test.ts` y `explore.test.ts` en los dos idiomas

## 3. Componentes

- [x] 3.1 Textos en `es.ts` y `en.ts`: «Marcar para borrar», «Quitar de «Para borrar»», «Espacio», los tres motivos, nombre de la casilla, «Para borrar», «Revisar y borrar…», «Quitar <nombre>», «+N» / «Ver las N restantes» / «Ver menos», «Marcado», «→ hasta … libres al borrar lo marcado», sufijos accesibles, anuncios de la región viva y la ayuda de uso con «Espacio: marcar»; y al glosario de `docs/04-diseno-ui.md` §2.9. Verificar con `pnpm lint` (claves iguales) e `i18n.test.ts`
- [x] 3.2 `FolderRow`: `marked` (nombre tachado), casilla en `leading` fuera de la `option` con el hueco siempre reservado, y su entrada en `/catalog` con las variantes de la spec (D4). Verificar con `components.dev.test.ts`: capturas, clic en la casilla que no avisa de apertura ni de selección, columnas alineadas; `no-hardcoded-values.test.ts` y `no-literal-text.test.ts` pasan
- [x] 3.3 `ContextMenu` / `menu.ts`: `detail` bajo un elemento deshabilitado, incluido en su nombre accesible, y su variante en `/catalog` (D6). Verificar con `menu.test.ts` y `components.dev.test.ts` (captura y nombre accesible)
- [x] 3.4 `CartBar` nuevo (presentacional: título, total, chips con `Chip` en una línea medida con `ResizeObserver`, «+N» / «Ver menos» con `aria-expanded`, alto máximo desplegada, botón principal con `disabled`, foco al chip siguiente al quitar uno) (D10), exportado en `index.ts` y en `/catalog` con dos elementos, con muchos recogida y desplegada y con nombres largos. Verificar con `components.dev.test.ts` (capturas, «Quitar Caches» avisa con su id, «+N» cuenta bien a varios anchos, desplegada no pasa de su alto máximo)
- [x] 3.5 Tokens del rayado del icicle (`icicle.stripe`, tomados del canvas) en `tokens.json`, `pnpm tokens` y su muestra en `/catalog` (D7). Verificar con `tokens.test.ts` y `design-coverage.test.ts`

## 4. Pantalla Explorador

- [x] 4.1 Casillas en las filas según D3 y anuncio por una región viva propia al marcar y desmarcar (D4, D7). Verificar con `pnpm dev` comparando con las mesas y con e2e: la casilla de `Developer` marca sin entrar en ella; `System` y `pagefile.sys` no se marcan; dentro de `Developer` marcada, las casillas están marcadas y deshabilitadas
- [x] 4.2 Espacio en el icicle (`keys.ts`, `{ type: 'mark' }`) y en la lista (`list-keys.ts`), con `preventDefault` y el motivo anunciado si no se puede (D5). Verificar con vitest de `keyAction` y `listKey` y con e2e: Espacio marca una sola vez, la página no se desplaza y el foco de teclado no se mueve
- [x] 4.3 «Marcar para borrar» / «Quitar de «Para borrar»» con «Espacio» como primera entrada del menú, deshabilitada con el motivo (D6). Verificar con e2e en un bloque, en una fila con `Shift+F10`, en una protegida y en «Otros ficheros»
- [x] 4.4 Rayado de los bloques marcados y de los de dentro (`DrawState.marked`, líneas de `accent` recortadas al bloque) y «, marcada» en la capa accesible (D7). Verificar con vitest de `draw.test.ts` sobre el contexto que graba las llamadas y con la medida RNF-2 del árbol `huge` (`perf.test.ts`), que no empeora
- [x] 4.5 `CartBar` como fila propia al pie de la pantalla, siempre visible (vacía con la ayuda para marcar), con «Revisar y borrar…» siempre deshabilitado y el `Toast` encima de ella; barra de la unidad con «Marcado», «En uso» sin lo marcado y la línea de «libre tras borrar» (D9, D10). Verificar con e2e: marcar `Developer` y `Caches` da 108 GB y la línea de «libre tras borrar»; quitar un chip actualiza lista, icicle y las dos barras; al marcar la primera y al quitar la última, la lista y la barra no cambian de alto; la página no tiene scroll con la barra visible; el botón no hace nada
- [x] 4.6 Capturas Playwright en `ui/e2e/explore.test.ts` (o un `cart.test.ts` nuevo): sin marcadas, marcadas en `Library`, muchas marcadas recogida y desplegada, menú con «Marcar para borrar», menú de una protegida, dentro de una marcada y `?tree=windows`; y prueba de que ninguna acción llama a una operación de borrado del backend simulado. Verificar con `pnpm test:e2e` comparando cada captura con su mesa
- [x] 4.7 Capturas en inglés de la barra «Para borrar» con marcadas y del menú con el motivo en `ui/e2e/i18n.test.ts`; si algún texto no cabe, acortarlo en `en.ts`. Verificar con `pnpm test:e2e`

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RF-DEL-1 (casilla, menú y Espacio; lo de dentro de una marcada no se marca aparte; «Otros ficheros» no se marca), RF-DEL-2 (barra «Para borrar» al pie), RF-DEL-8 (bloqueo hecho en 2.2), RF-EXP-5 («Marcado» y «libre tras borrar» desde 2.2, Papelera en 2.3) y las decisiones de «Otros ficheros» y de la barra al pie en §7. Verificar que coincide con la spec `folder-deletion`
- [x] 5.2 `docs/02-arquitectura.md`: §6 (carrito en `lib/explore/cart.ts` con la `chain` de cada marca; punto 8 del menú con «Marcar para borrar») y §7 (pruebas del carrito). Verificar que los nombres citados existen en el código
- [x] 5.3 `docs/03-planificacion.md`: fila 2.2 con lo que cubre de verdad y su ✅ al archivar, y §5 «Siguiente paso» a `/openspec-propose add-folder-deletion`. Verificar coherencia con la fila 2.3
- [x] 5.4 `docs/04-diseno-ui.md`: §2.6 (`FolderRow` con casilla y marcada, `ContextMenu` con motivo, `CartBar`, `Icicle` marcado), §2.7 (Espacio; casilla fuera del orden de tabulación), §2.9 (glosario), nota «Explorador en 2.2» y §4 nivel 2 con las mesas nuevas. Verificar que la tabla coincide con el catálogo
- [x] 5.5 `docs/design-hifi/README.md` y `sources/`: alcance `2.2`, barra «Para borrar» al pie, tabla de mesas 3.33–3.41, reexportadas y versiones 22 a 24 del canvas. Verificar que cada captura enlazada existe

## 6. Verificación final

- [x] 6.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 6.2 Actualizar el estado del proyecto en `README.md`. Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 6.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 6.4 Comprobación manual en macOS (MacBook) con `pnpm tauri dev`: analizar «Macintosh HD», marcar con la casilla, el menú y Espacio en el icicle y en la lista; la casilla no entra en la carpeta; marcar una carpeta que contiene una marcada deja una sola; `System`, `Users` y `~/Library` no se marcan; barra «Para borrar» (aparece, «+N», quitar chips, desaparece), barra de la unidad y «libre tras borrar»; «Revisar y borrar…» deshabilitado; VoiceOver anuncia marcar y desmarcar. **Sin ningún borrado.** Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25)*: `pnpm lint`, `pnpm test` (Rust y 377 de vitest) y `pnpm test:e2e` (161, con `e2e/cart.test.ts` nuevo y las capturas regeneradas con `--update-snapshots=all` y revisadas) pasan en el MacBook. Falta la comprobación a mano en `pnpm tauri dev` (análisis real de «Macintosh HD», casilla, menú, Espacio, barras y VoiceOver).
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el MacBook con `pnpm tauri dev`.
- [x] 6.5 Comprobación manual en Windows 11 (pc-juegos): `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas y revisadas; en `pnpm tauri dev`, analizar `C:` y repetir 6.4 con `AppData\Local\Temp`, `Windows`, `Program Files` y `pagefile.sys`, `Shift+F10` y Narrador. **Sin ningún borrado.** Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25, worktree temporal `C:\Users\Jose\Development\barrendero-wip` con el cambio aplicado, ya borrado)*: `pnpm lint`, `pnpm test` (377 de vitest y Rust) y `pnpm test:e2e` (162) pasan. Capturas `-win32` nuevas (`cart-*`, `cart-bars*`, `en-explore-cart`) y las del Explorador y el catálogo que cambian, regeneradas y revisadas; las de Analizando, los diálogos e `icon-buttons`, que salían distintas solo por ruido, se dejaron como estaban. Encontró una carrera en la prueba de «+N» del catálogo (leía los chips antes de que la barra terminara de medirse): corregida esperando a que los chips y «+N» cuadren. Falta la comprobación a mano en `pnpm tauri dev` (análisis de `C:`, casilla, menú, Espacio, barras y Narrador).
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en pc-juegos con `pnpm tauri dev`.
- [x] 6.6 Ejecutar `openspec validate add-deletion-cart --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-deletion-cart` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se crea la spec `folder-deletion`, se modifican `folder-explorer` y `design-system`, se marca 2.2 como hecho en la tabla del hito 2 y §5 «Siguiente paso» pasa a `/openspec-propose add-folder-deletion` (2.3).
