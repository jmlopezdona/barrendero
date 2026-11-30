# Tasks

## 1. Panel al lado: el cuerpo no baja del mapa (D1)

- [x] 1.1 En `ui/src/routes/explore/[scanId]/+page.svelte`, medir el alto natural del mapa (icicle: `.map` con `bind:clientHeight`; treemap: `.map-head` + `.foot` + dos huecos + `--bz-treemap-min-height`), pasarlo a `.body` como `--map-min` (`min-height: var(--map-min, 0)`) y dejar que `.screen` crezca por encima de `100dvh` cuando haga falta. Se comprueba con la 1.2.
- [x] 1.2 Crear `ui/e2e/layout.test.ts` con 1280 × 600 y el icicle, 1280 × 600 y el treemap, y 1280 × 600 con un foco profundo (la ruta en varias líneas). En los tres casos, la parte de arriba de `cart-bar` queda por debajo de la parte de abajo de `explore-map`, la página se puede desplazar, la barra se ve entera tras desplazar hasta el final y el treemap mide al menos `treemap.min-height`. Se comprueba con `pnpm test:e2e` en verde.
- [x] 1.3 Comprobar que `cart.test.ts`, `panel.test.ts` y `treemap.test.ts` (sin scroll a 1440 × 900, el treemap llena el alto, el divisor redibuja) siguen pasando sin regenerar ninguna captura. Se comprueba con `pnpm test:e2e` sin `--update-snapshots`.

## 2. Panel debajo: la pantalla crece con su contenido (D2)

- [x] 2.1 Cuando `fitsSideBySide(bodyWidth)` es falso, dar a `.screen` el modo que se desplaza (`height: auto; min-height: 100dvh`) y al panel `max-height: 100dvh`, para que su lista siga desplazándose dentro con al menos tres filas. Se comprueba con la 2.2.
- [x] 2.2 Añadir a `ui/e2e/layout.test.ts` el caso de 900 × 900 con un foco de 2.000 hijos (`tree=huge` o el fixture que ya usa `panel.test.ts`): el panel está bajo el mapa, `cart-bar` empieza por debajo del panel, el panel mide como mucho 900 px y la lista tiene `scrollHeight > clientHeight`. Se comprueba con `pnpm test:e2e`.

## 3. Aviso flotante (D3)

- [x] 3.1 Añadir a `ui/e2e/layout.test.ts` un caso a 1280 × 600 que provoque un `Toast` (p. ej. «Copiar ruta» desde el menú) y compruebe que `explore-notice` queda dentro de la ventana y por encima de la barra cuando la página está desplazada hasta el final. Si falla, ajustar `.notice` sin cambiar su posición a 1440 × 900. Se comprueba con `pnpm test:e2e`.

## 4. Documentación

- [x] 4.1 `docs/01-funcional.md`: en RF-EXP-4, añadir que, desde 4.2c `fix-short-window-layout`, si el mapa o el panel bajo el mapa no caben en la ventana, la página se desplaza y «Para borrar» queda al final sin taparlos. Se comprueba leyendo el párrafo frente al spec del change.
- [x] 4.2 `docs/03-planificacion.md`: añadir la fila 4.2c `fix-short-window-layout` (`folder-explorer`, RF-EXP-4, 8 y RF-DEL-2, intercalado por decisión del usuario el 2026-11-30, depende de 2.2, 3.3c y 4.2, tamaño S). Se comprueba viendo la fila en la tabla del Hito 4.
- [x] 4.3 `docs/04-diseno-ui.md`: añadir la nota «Explorador en 4.2c» (ventana baja o estrecha: la página se desplaza y la barra queda al final, sin tapar el mapa ni el panel) y el estado «ventana baja» a la lista de estados del Explorador del §3. Se comprueba leyendo la nota y la lista.
- [x] 4.4 Revisar `docs/`, `README.md` y `site/` frente a lo implementado. Se espera que `02-arquitectura`, `05-desarrollo`, `design-hifi/` y `site/` no cambien. Si algo se desvió, actualizarlo y anotarlo en «Impacto en docs/» del `design.md`.

## 5. Verificación

- [x] 5.1 `pnpm lint` y `pnpm test` en verde, y `pnpm test:e2e` en verde sin capturas cambiadas.
- [x] 5.2 Comprobación manual en macOS con `pnpm tauri dev`: la ventana reducida a unos 600 px de alto con el icicle y con el treemap, y estrecha (panel debajo). La barra nunca tapa el mapa ni el panel, la página se desplaza con el trackpad y con Tab hasta «Revisar y borrar…», y maximizada no hay scroll.
- [ ] 5.3 Comprobación manual en Windows 11 (pc-juegos) con `pnpm tauri dev`: lo mismo que en la 5.2 a 1366 × 768 con la barra de tareas, y con el escalado al 150 %. Ejecutar allí también `pnpm test:e2e`.
- [x] 5.4 `openspec validate fix-short-window-layout --strict` sin errores.
