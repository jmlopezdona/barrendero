# Tasks

## 1. Tokens, iconos y salvaguardas

- [x] 1.1 Añadir a `ui/src/lib/design/tokens.json` los tokens de D2 (`usage.warning-fill`, `size.icon.*`, `size.control.check`, `size.dialog.*`, `size.bar.*`) con su `$description`, ejecutar `pnpm tokens` y añadir a `contrast.test.ts` los pares nuevos (`border.strong` sobre `bg.inverse`, `accent.text` sobre `accent.chip` y los de badges que falten). Verificar que `pnpm --filter ui test` pasa, que los tokens aparecen en `/catalog` con `pnpm dev` y que la captura de tokens de `catalog.dev.test.ts` se actualiza solo donde aparecen los nuevos
- [x] 1.2 Añadir `@lucide/svelte` y crear `ui/src/lib/components/Icon.svelte` (D6: tamaño de `size.icon.*`, trazo 2, `aria-hidden` por defecto) y `ui/src/lib/components/index.ts`. Verificar con `pnpm --filter ui build` que solo entran en el bundle los iconos importados y que no hay peticiones a otros orígenes
- [x] 1.3 Crear `no-hardcoded-values.test.ts` (vitest, D7) sobre `ui/src/lib/components/*.svelte`. Verificar que pasa con `Icon.svelte` y que falla nombrando fichero y valor al añadir temporalmente `color: #fff` o `width: 13px` a un componente

## 2. Controles

- [x] 2.1 `Button` (primary, secondary, ghost, danger · hover, foco, deshabilitado, cargando con `aria-busy` y ancho estable, tamaño `target.min` / `target.dense`) e `IconButton` (outline, ghost, `label` obligatoria como `aria-label`). Verificar en `/catalog` frente a la tarjeta «Button» de `05-sistema-de-diseno.png` y que `svelte-check` falla si se usa `IconButton` sin `label`
- [x] 2.2 `Checkbox` (D3: nativo con `accent-color`, `checked` enlazable, `indeterminate` por propiedad del DOM, deshabilitado con `text.disabled`) y `RadioGroup` (`fieldset` + `legend`, opción con variante `danger`). Verificar en `/catalog` frente a la tarjeta «Checkbox · Radio · Badge · Chip»
- [x] 2.3 `Badge` (safe, review, neutral, con icono opcional) y `Chip` (texto + botón de quitar «Quitar <texto>» de al menos 28 px, callback `onremove`). Verificar en `/catalog` frente a la misma tarjeta

## 3. Barras y contenedores

- [x] 3.1 Crear `ui/src/lib/components/usage.ts` (D4: segmentos acotados en orden usado → Papelera → marcado, `isWarning` > 85 % estricto) con `usage.test.ts` (vitest): caso 580/90/110 de 1.000, 85 % justo, 91 %, negativos, suma > total y total 0. Verificar que `pnpm --filter ui test` pasa
- [x] 3.2 `UsageBar` (modos `simple` y `stacked`, rayados, `role="img"` con `aria-label`, transición `motion.resize`) y `ProgressBar` (`role="progressbar"` con valores, brillo `motion.shimmer` sin animar con reducir movimiento). Verificar en `/catalog` frente a la tarjeta «UsageBar» y que con reducir movimiento activado en el sistema no hay brillo ni transición
- [x] 3.3 `Card` (surface, accent), `Banner` (warning, info; icono, título, texto y snippet de acción) y `StatTile` (etiqueta + valor en `.bz-mono`). Verificar en `/catalog` frente a la tarjeta «Banner · Breadcrumbs · StatTile»

## 4. Superposiciones y navegación

- [x] 4.1 `Toast` (success con acciones, success simple, error con acción; `role="status"` / `role="alert"`, `shadow.float`). Verificar en `/catalog` frente a la tarjeta «Toast»
- [x] 4.2 `Dialog` (D5: `<dialog>` + `showModal()`, `::backdrop` con `overlay.scrim`, `aria-labelledby`, `initialFocus`, ciclo de Tab, Esc cierra con `onclose`, foco devuelto al que lo abrió, clic en el velo no cierra, anchura `size.dialog.*`). Verificar en `/catalog` con las dos variantes de ejemplo frente a `03.3-confirmar.png` y `03.5-vaciar-papelera.png`
- [x] 4.3 `Breadcrumbs` (`nav` con `aria-label`, niveles como botones, separadores `aria-hidden`, último con `aria-current="page"`, callback `onselect`). Verificar en `/catalog` frente a la tarjeta «Banner · Breadcrumbs · StatTile»

## 5. Catálogo y pruebas de navegador

- [x] 5.1 Añadir la sección «Componentes» a `/catalog` (D8) con todas las variantes y estados, `data-testid` por componente y un registro visible de las acciones notificadas. Verificar con `pnpm dev` que coincide a ojo con la sección «Componentes» de `05-sistema-de-diseno.png`, y que `catalog.test.ts` sigue confirmando el 404 en `vite preview`
- [x] 5.2 Crear `ui/e2e/components.dev.test.ts` (D7): foco visible al recorrer con Tab, botón deshabilitado y cargando, casilla con Espacio e indeterminado `mixed`, flechas en radios, quitar chip, ruta con `aria-current`, `progressbar` y brillo con `reducedMotion: 'reduce'`, diálogo (foco inicial, ciclo de Tab, Esc y foco devuelto, clic en el velo, página inerte) y `role` de los toasts; más capturas `-darwin` de la sección y del diálogo abierto. Verificar que `pnpm test:e2e` pasa

## 6. Documentación

- [x] 6.1 Actualizar `docs/04-diseno-ui.md`: §2.2 `usage.warning-fill` frente a `usage.warning`; §2.4 tokens de tamaño nuevos; §2.5 paquete `@lucide/svelte`; §2.6 estado de cada componente (hecho en 0.3 / change pendiente) y nota de textos ya formateados; §2.7 comportamiento del diálogo. Verificar que cada token citado existe en `tokens.json`
- [x] 6.2 Actualizar `docs/02-arquitectura.md`: §3 `ui/src/lib/components/`, §6 componentes presentacionales sin IPC, §7 pruebas de componentes en Playwright sobre `/catalog` y prueba de valores a mano. Verificar que las rutas citadas existen
- [x] 6.3 Actualizar `docs/03-planificacion.md`: fila 0.3 con el alcance real y filas 1.1, 1.4 y 1.5 con los componentes de pantalla que construyen (`DriveCard`/`Skeleton`, `Tooltip`/`Legend`, `FolderRow`/`ContextMenu`). Verificar que el grafo mermaid no cambia y sigue siendo válido
- [x] 6.4 `docs/design-hifi/`: sin cambios previstos (D9). Si la implementación obliga a cambiar el diseño (p. ej. el grosor de trazo de los iconos), actualizar el canvas, reexportar la captura afectada y anotarlo en D9; si no, dejar constancia en el design de que no hubo cambios
  Hecho: el canvas pasó a la versión 10 (`color-scheme: dark` en `DesignSystem`, `Explorer` y `Sugerencias`) y `sources/` se actualizó. Las 12 capturas afectadas se regeneraron con el método descrito en `docs/design-hifi/README.md` y se revisaron frente a las anteriores: solo cambian las casillas y los radios.
- [x] 6.5 Actualizar `README.md` (estado: componentes base en `/catalog`) y `AGENTS.md` (los componentes viven en `ui/src/lib/components/` y entran en `/catalog` antes de usarse en una pantalla). Verificar que los comandos citados se ejecutan tal como están escritos

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 7.2 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado (nombres definitivos de tokens, API de componentes)
- [x] 7.3 Comprobación manual en macOS:
  - `/catalog` en `pnpm dev` coincide con la sección «Componentes» de `05-sistema-de-diseno.png` (casillas y radios nativos incluidos);
  - en `pnpm tauri dev` (WebKit), recorrer los componentes con Tab muestra el anillo de foco, el diálogo se abre, atrapa el foco, se cierra con Esc y devuelve el foco;
  - con «Reducir movimiento» activo, la barra de progreso no tiene brillo y las barras no se animan.

  Hecho el 2026-11-25 sin intervención manual. En `pnpm tauri dev` (WKWebView, con `devUrl` apuntando a `/catalog`) se manejó la UI con la API de accesibilidad (AX):
  - diálogo: foco inicial en «Cancelar», Tab no sale del diálogo, Esc lo cierra y devuelve el foco a «Confirmar borrado»;
  - Espacio en la casilla, flechas en los radios, quitar chip, botones deshabilitado y cargando, estado «mixto» (AXValue 2);
  - Tab recorre también los botones.

  Lo que no se pudo hacer en la app real, y cómo se cubrió:
  - El anillo de foco no se pudo ver: el agente no tiene permiso de grabación de pantalla. Se compara su CSS en Chromium y el aspecto en Playwright WebKit.
  - «Reducir movimiento» no se pudo activar: macOS no deja escribir esa preferencia. Se emuló en Playwright WebKit: sin brillo y transición de 0 s.

  La comparación en WebKit llevó a aplicar el plan B de D3.
- [x] 7.4 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan y se generan las capturas de referencia `-win32`;
  - en `pnpm tauri dev` (WebView2), el mismo recorrido con Tab, el diálogo y Esc se comportan como en macOS;
  - con «Efectos de animación» desactivado, la barra de progreso no tiene brillo y las barras no se animan.

  Hecho el 2026-11-25 por SSH:
  - `pnpm lint`, `pnpm test` (97 de vitest) y `pnpm test:e2e` (32) pasan;
  - capturas `-win32` regeneradas desde cero.

  En `pnpm tauri dev` (WebView2, `devUrl` en `/catalog`, lanzado con una tarea `/IT`) se manejó la UI con UI Automation y `SendKeys`:
  - diálogo: abre con Intro desde «Confirmar borrado», foco inicial en «Cancelar», Tab y Mayús+Tab no salen del diálogo, la página de detrás no recibe el foco;
  - Esc cierra el diálogo y devuelve el foco a quien lo abrió; confirmar con Intro también lo devuelve;
  - Espacio en la casilla, estado «mixto» (Indeterminate), flechas en los radios, Intro en el chip, botones deshabilitados;
  - con «Efectos de animación» desactivado (`SPI_SETCLIENTAREAANIMATION`), la duración mostrada pasa de 450 ms a 0 ms; el ajuste se restauró al acabar.
- [x] 7.5 Ejecutar `openspec validate add-base-components --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-base-components` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo, se sincroniza la spec `design-system` y se marca 0.3 como hecho en la tabla del hito 0 y en §5 «Siguiente paso».
