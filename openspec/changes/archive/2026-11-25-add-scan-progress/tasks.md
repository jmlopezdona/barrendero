# Tasks

## 1. Diseño de los estados de Analizando

- [x] 1.1 En el canvas «Barrendero — UI/UX», añadir a `Scan.dc.html` el ajuste «escenario» y crear la página «Analizando · estados» con las mesas 2.1 Inicio, 2.2 Con avisos de permisos, 2.3 Lista de carpetas sin permiso, 2.4 Cancelando, 2.5 Error: unidad desmontada y 2.6 Windows 11, y actualizar la mesa 2 con las barras de la lista en `usage.used` (D1). Verificar con el usuario que las mesas quedan validadas antes de seguir
- [x] 1.2 Exportar las mesas a `docs/design-hifi/02.1-inicio.png` … `02.6-windows.png` y reexportar `02-analizando.png` con el método de `docs/design-hifi/README.md`; copiar las fuentes `.dc.html` y `canvas.json` a `sources/`; añadir la tabla «Analizando · estados», la nota sobre el color de la lista (pasa a `kind.*` en 1.4) y la versión del canvas al `README.md`, y quitar Analizando de «Pendiente». Verificar que las capturas abren y que `design-coverage.test.ts` pasa o nombra los colores nuevos sin token
- [x] 1.3 Añadir a `tokens.json` los tokens que pidan las mesas (p. ej. alto de la barra fina de `SizeRow`), ejecutar `pnpm tokens` y actualizar `docs/04-diseno-ui.md` §2.2/§2.4 si cambian. Verificar que `pnpm --filter ui test` pasa (incluidos `tokens`, `design-coverage` y `contrast`) y que aparecen en `/catalog`
- [x] 1.4 Actualizar `docs/04-diseno-ui.md` §3 (Analizando: estados cubiertos) y §4 nivel 2 (mesas de Analizando validadas). Verificar que cada mesa citada existe en `docs/design-hifi/`

## 2. Núcleo: avance ampliado y carpetas más grandes

- [x] 2.1 Medir la línea base: `cargo run --release -p barrendero-cli -- bench scan` en el MacBook y en el PC con Windows, y anotar la mediana en D3 del design. Verificar que las dos cifras quedan anotadas
- [x] 2.2 Implementar la selección pura de las carpetas más grandes (D3: K candidatas, quitar la carpeta si está su subcarpeta, 6 primeras) con sus pruebas. Verificar con `cargo test -p barrendero-core` los casos «subcarpeta en lugar de su carpeta», orden descendente, menos de 6 candidatas y empates
- [x] 2.3 Ampliar `Progress` con `elapsed`, `largest`, `new_unreadable` y `unreadable` (D2) y llevar en `WalkScanner` los tamaños parciales de las carpetas de nivel ≤ 4 dentro del cerrojo por carpeta (D3); el aviso final calcula `largest` sobre el árbol terminado. Adaptar `barrendero-cli scan`. Verificar con `cargo test -p barrendero-core` (sistema de ficheros falso) los escenarios de la spec: avisos ≤ 31 en 3 s con tiempo monótono, cada carpeta sin permiso en un único aviso y recuento acumulado, tamaños parciales que nunca disminuyen entre avisos, y la última lista igual a los totales del árbol; y que la prueba de propiedades y las de cancelación siguen pasando
- [x] 2.4 Repetir `bench scan` en el MacBook y en el PC con Windows. Verificar que sigue por debajo de 30 s y no supera la línea base en más de un 10 %; si la supera, aplicar el plan B de D3 y anotarlo en el design
- [x] 2.5 Actualizar `docs/02-arquitectura.md` §4.3 «Progreso» (campos nuevos y cálculo en vivo de las carpetas más grandes) y §7 (pruebas del núcleo), y `docs/01-funcional.md` RF-SCN-3 (qué carpetas entran en la lista). Verificar que los nombres citados coinciden con el código

## 3. App: sesión de análisis, comandos y desmontaje

- [x] 3.1 Crear `src-tauri/src/scan.rs` (D4) con `ScanEvent`, `ScanFailure`, `ScanState` y las transiciones puras (empezar con otro en curso → «Ya hay un análisis en curso», cancelar uno terminado no hace nada, cerrar libera el árbol y un id desconocido no falla). Verificar con `cargo test -p barrendero` las transiciones
- [x] 3.2 Añadir los comandos `start_scan` (rechaza unidad inexistente o sin espacio; análisis en un hilo propio; `Started` con ruta y usado; avance por `Channel`), `cancel_scan` y `close_scan` a `specta_builder()`, y `homeDir` a `AppInfo`; regenerar `bindings.ts` con `pnpm bindings`. Verificar con una prueba que analiza una carpeta `tempfile` por la misma función que el comando y un canal de prueba: primer mensaje `Started`, avances monótonos, un único `Finished` con los totales del último avance y nada después; que cancelar entrega `Finished { complete: false }` en < 1 s y conserva el árbol; y que `bindings_are_up_to_date` pasa
- [x] 3.3 Detección de unidad desmontada en el hilo de sondeo (D5) con `drive_still_mounted` puro. Verificar con `cargo test` la función con listas sintéticas y con la prueba de sesión que, al marcar la unidad como desmontada, llega `Failed { reason: Unmounted }` y no se conserva árbol
- [x] 3.4 Actualizar `docs/02-arquitectura.md` §5.1 (firmas reales de los tres comandos, `ScanEvent`, `homeDir` en `AppInfo`, un análisis a la vez, árbol en memoria, desmontaje) y §7 (pruebas de `src-tauri`). Verificar que coincide con `bindings.ts`

## 4. UI: datos y lógica pura

- [x] 4.1 Ampliar `Backend` con `startScan`, `cancelScan` y `closeScan` e implementarlos en `tauri.ts` con `Channel` (D9). Verificar con `pnpm --filter ui check` que no hay tipos escritos a mano que dupliquen `bindings.ts`
- [x] 4.2 Crear `ui/src/lib/format/number.ts` y `ui/src/lib/scan/{progress,rate,paths,announce}.ts` (D6). Verificar con vitest los escenarios de la spec: «62 %» y el texto de recorrido con 485 de 782 GB; tope de 99 % hasta `Finished`; «Calculando…» antes de 3 s, sin velocidad y en el 99 %; «Quedan unos 15 s» con 300 GB a 20 GB/s y los formatos en min y h; «1.284.311», «212.904», «61 k/s», «00:21» y `1:02:03`; `~/Library/Developer` en macOS y `C:\Users\…` tal cual en Windows; recorte por el centro conservando el principio y la última carpeta; anuncios solo en 10/20/30 % al pasar de 0 a 35 %
- [x] 4.3 Crear `ui/fixtures/scan/{normal,windows,warnings,unmounted}.json` y el análisis simulado del mock con reloj inyectable, `?scan=`, `&at=` y `window.__barrenderoMock.scan` (D9); actualizar `ui/fixtures/README.md`. Verificar con `mock.test.ts` que los fixtures encajan con `ScanEvent`, que cada escenario cumple el contrato (un `Started`, avances monótonos, un único mensaje final; `unmounted` falla al 40 %; `error` rechaza `startScan`) y que `cancelScan` entrega `Finished { complete: false }`

## 5. Componentes `PathBox`, `SizeRow` y `Notice`

- [x] 5.1 Crear `PathBox`, `SizeRow` (color como nombre de token) y `Notice` (D8), exportarlos en `#lib/components/index.ts` y añadirlos con sus variantes a la sección «Componentes» de `/catalog`. Verificar en `components.dev.test.ts` la ruta completa accesible y en `title`, el recorte de la etiqueta larga sin desbordar, `SizeRow` sin animación con `reducedMotion: 'reduce'`, «Ver lista» con clic, Intro y Espacio, más capturas `-darwin`; y que `no-hardcoded-values.test.ts` pasa. Comparar a ojo con `02-analizando.png` y `02.2`
- [x] 5.2 Actualizar `docs/04-diseno-ui.md` §2.6 (`PathBox`, `SizeRow` y `Notice` hechos en 1.3, con sus props reales). Verificar que la tabla coincide con los componentes

## 6. Pantallas

- [x] 6.1 Sustituir `ui/src/routes/scan/[id]/+page.svelte` por la pantalla Analizando (D7): migas, «Cancelar» y «Explorar resultados parciales», tarjeta de progreso con `ProgressBar` y `PathBox`, cuatro `StatTile`, lista con `SizeRow` y texto de espera, avisos con `Notice` por SO y `Dialog` «Ver lista», estados inicio / en curso / cancelando / error, región `aria-live` (D10). Verificar con `pnpm dev` en cada escenario `?scan=` y `&at=` frente a `02-analizando.png` y las mesas `02.1`–`02.6`
- [x] 6.2 Crear la ruta provisional `ui/src/routes/explore/[scanId]/+page.svelte` y `#lib/scan/session.ts` (D7): resumen completo o parcial, «Volver a Unidades» con `closeScan`, y «No hay ningún análisis abierto» sin datos. Verificar navegando en `pnpm dev`: fin completo → resultados; parciales → «Resultados parciales»; recargar → «No hay ningún análisis abierto»
- [x] 6.3 Crear `ui/e2e/scan.test.ts` (proyecto `preview`) y actualizar `drives.test.ts` (ya no hay ruta provisional en `/scan`): inicio, en curso, con avisos y «Ver lista» (Esc devuelve el foco), cancelando, Cancelar → Unidades, miga «Unidades» → Unidades, parciales → resultados parciales, fin completo → resultados, unidad desmontada → error → Unidades, `startScan` rechazado, variante Windows, orden de Tab y anuncios del `aria-live`; capturas `-darwin` por estado. Verificar que `pnpm test:e2e` pasa

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 7.2 Actualizar `docs/01-funcional.md` RF-SCN-2 y RF-SCN-4 (tope de 99 %, estimación orientativa, «Cancelar» descarta, parciales en la pantalla provisional), `docs/02-arquitectura.md` §3/§6 (`lib/scan/`, rutas `/scan/[id]` y `/explore/[scanId]`, escenarios `?scan=`), `docs/03-planificacion.md` (fila 1.3 con alcance y tamaño reales; nota en 1.4: colorear la lista de Analizando con `kind.*` y sustituir `/explore/[scanId]`) y `README.md` (estado del proyecto y escenarios `?scan=`). Verificar que los comandos y rutas citados existen tal como están escritos
- [x] 7.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 7.4 Comprobación manual en macOS (MacBook), en `pnpm tauri dev`:
  - analizar «Macintosh HD»: el porcentaje avanza, se queda en 99 % como mucho hasta el final y salta a 100 %; ficheros, carpetas, velocidad y tiempo coinciden en orden de magnitud con `barrendero-cli scan /`;
  - la lista «Lo más grande» se reordena en vivo con rutas `~/…` y, al terminar, sus tamaños coinciden con `barrendero-cli scan /`;
  - aparece el aviso de carpetas sin permiso (sin «Acceso total al disco») y «Ver lista» muestra rutas reales;
  - «Cancelar» vuelve a Unidades en < 1 s; «Explorar resultados parciales» abre «Resultados parciales»; un análisis completo abre los resultados;
  - con una imagen de disco temporal (`hdiutil attach`) analizada y expulsada a mitad (`hdiutil detach -force`), aparece el error de unidad desmontada en < 7 s;
  - Tab recorre la pantalla con anillo de foco y VoiceOver anuncia el porcentaje solo por decenas.
  Hecho en parte el 2026-11-25 en `pnpm tauri dev` (WKWebView), leyendo la ventana con la API de accesibilidad y pulsando con `AXPress`:
  - Análisis de «Macintosh HD»: a los 7 s, «22 %», «85,6 GB recorridos de los 386 GB…», «Quedan unos 30 s», 1.127.869 ficheros, 161 k/s, ruta actual, lista en vivo con rutas `~/…`, «88 carpetas sin permiso de lectura» con «Ver lista» y el anuncio «20 %» en la región `aria-live`. Al terminar abre los resultados: «Análisis completo», 383 GB, 4.460.704 ficheros, 819.670 carpetas, 446 sin permiso. `barrendero-cli scan /` justo después: 382,9 GB, 4.460.964 ficheros, 819.712 carpetas (lo que cambió el disco entre uno y otro).
  - «Cancelar» al 12 % vuelve a Unidades en menos de 0,6 s. «Explorar resultados parciales» al 10 % abre «Resultados parciales» (55,7 GB, 765.465 ficheros).
  - Unidad desmontada: con una imagen de disco temporal de 720.000 ficheros, el análisis terminó (en < 0,6 s, caché caliente) antes de poder desmontarla; el caso queda cubierto por las pruebas de `scan.rs` (sondeo y comprobación al terminar) y por Playwright.

  **Pendiente con hardware real o a mano** (se archiva sin ello por decisión del usuario el 2026-11-25; anotado en `docs/03-planificacion.md` §5): desmontar un disco externo lento (USB HDD) a mitad de análisis y ver el error en < 7 s; Tab con anillo de foco y VoiceOver en la app (probados en Playwright, no en WKWebView).
- [x] 7.5 Comprobación manual en Windows 11:
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan y se generan las capturas de referencia `-win32`;
  - `bench scan` medido en 2.1 y 2.4;
  - en `pnpm tauri dev`, analizar «Disco local (C:)»: porcentaje, cifras y lista con rutas `C:\…`; al terminar, tamaños como `barrendero-cli scan C:\`; aviso informativo de Windows;
  - «Cancelar» y «Explorar resultados parciales» como en macOS;
  - una unidad simulada con `subst X:` (o un USB) analizada y quitada a mitad: error de unidad desmontada en < 7 s;
  - el recorrido con Tab y el anuncio del porcentaje con Narrador se comportan como en macOS.
  Hecho en parte el 2026-11-25 por SSH (cambios copiados sin commit y el clon restaurado al terminar):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` (78) pasan; se generaron las referencias `-win32` nuevas (`scan-*`, `results-complete`, `scan-parts`) y se actualizaron `catalog`, `components` y `drive-cards`, que cambian con los tokens y la tarjeta nueva del catálogo. Las pruebas del núcleo destaparon que dos pruebas comparaban rutas como texto con `/` (corregido).
  - `bench scan` en 2.1 y 2.4: 0,54 s → 0,57 s (+5,6 %).
  - `pnpm tauri dev` (WebView2) con tareas `/IT` y UI Automation: al 53 % de «Disco local (C:)», «872 GB recorridos de los 1,6 TB…», 679 k/s, rutas `C:\…` en la lista, «1.047 carpetas sin permiso de lectura» con el texto de Windows y «No se siguen enlaces ni otras unidades». «Cancelar» vuelve a Unidades en menos de 1 s. El análisis completo da 1.525,4 GB y 3.874.645 ficheros, lo mismo que `barrendero-cli scan C:\` en la misma sesión de escritorio (por SSH sale más, 1.607,6 GB, porque esa sesión tiene el token de administrador completo y no tiene carpetas sin permiso).

  **Pendiente con hardware real o a mano** (se archiva sin ello por decisión del usuario el 2026-11-25; anotado en `docs/03-planificacion.md` §5): quitar una unidad a mitad de análisis (USB lento; `subst` no sirve porque no se «desmonta» con carpetas abiertas); Tab y Narrador en la app.
- [x] 7.6 Ejecutar `openspec validate add-scan-progress --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-scan-progress` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo, se amplían las specs `disk-scan` y `design-system` y se marca 1.3 como hecho en la tabla del hito 1 y en §5 «Siguiente paso» (→ 1.4 `add-icicle-explorer`).
