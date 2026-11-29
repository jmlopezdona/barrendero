# Tasks

## 1. Diseño de los estados de Unidades

- [x] 1.1 En el canvas «Barrendero — UI/UX», crear la página «Unidades · estados» con las mesas 1.1 Cargando, 1.2 Error al listar, 1.3 Solo una unidad, 1.4 Unidad desconectada (con `Toast` simple) y 1.5 Unidad de red que no responde (D1), sin aviso de permisos y con los componentes del sistema de diseño. En `Main.dc.html`, quitar la etiqueta de plataforma de la cabecera y cambiar «NVMe interno» por «SSD interno» (D9). Verificar con el usuario que las mesas quedan validadas antes de seguir
- [x] 1.2 Exportar las mesas a `docs/design-hifi/01.1-cargando.png` … `01.5-no-responde.png` y reexportar `01-unidades-macos.png` y `01-unidades-windows.png` con el método de `docs/design-hifi/README.md`; copiar las fuentes `.dc.html` y `canvas.json` a `sources/`; añadir la tabla «Unidades · estados» y la versión del canvas al `README.md`. Verificar que las capturas abren y que `design-coverage.test.ts` falla nombrando cualquier color nuevo sin token
- [x] 1.3 Añadir a `tokens.json` los tokens que pidan las mesas y la pantalla (`motion.toast`, ancho mínimo de la tarjeta de unidad, recuadro de icono de 44 px, colores del esqueleto, logo), ejecutar `pnpm tokens` y actualizar `docs/04-diseno-ui.md` §2.2/§2.4 con sus nombres definitivos. Verificar que `pnpm --filter ui test` pasa (incluidos `design-coverage` y `contrast`) y que aparecen en `/catalog`
- [x] 1.4 Actualizar `docs/04-diseno-ui.md` §3 (Unidades: añadir cargando y error al listar; «sin permisos» en 3.2) y §4 nivel 2 (estado de las mesas de Unidades). Verificar que cada mesa citada existe en `docs/design-hifi/`

## 2. Núcleo: enumeración de unidades

- [x] 2.1 Spike (D2): implementar `drives/sys/macos.rs` y `drives/sys/windows.rs` que devuelven `Vec<RawVolume>` con la API nativa, y `barrendero-cli drives --raw` para volcarlos. Cambiar `unsafe_code` a `deny` en el workspace, `#![allow(unsafe_code)]` solo en `drives/sys/` y activar `clippy::undocumented_unsafe_blocks`. Ejecutarlo en el MacBook (con un disco externo y una unidad SMB si es posible) y en el PC con Windows, comparar con Finder / `df -H` y el Explorador de archivos, y anotar en D2 lo que difiera de lo previsto. Verificar que `cargo clippy --workspace -- -D warnings` pasa en ambos SO
- [x] 2.2 Implementar `drives/model.rs` (D3): `Drive`, `DriveKind`, `DriveMedia`, `DriveSpace` con `specta::Type` bajo la *feature* y bytes como `f64` en TypeScript; filtrado de APFS y de unidades sin medio, nombres («Etiqueta (C:)», «Disco local (D:)»), clasificación, normalización del sistema de ficheros, `used = total − available` y orden. Verificar con `cargo test -p barrendero-core` con volúmenes sintéticos de macOS y Windows que cubren los escenarios de «Listar», «Ocultar volúmenes internos», «Clasificar», «Espacio del sistema» y «Orden» de la spec
- [x] 2.3 Implementar `drives/probe.rs` (D5): consulta por unidad en paralelo con límite de 2 s, `space: None` al pasarse y sin segundo hilo para una unidad con consulta pendiente; `list_drives()` público. Verificar con `cargo test` usando un `VolumeSource` falso que tarda 5 s (la lista vuelve en ≈ 2 s con esa unidad sin espacio) y que se recupera cuando la fuente responde
- [x] 2.4 Prueba de integración de `list_drives()` real (devuelve la unidad de arranque con `is_boot`, total > 0, `used + available ≤ total`, sin escribir nada) y subcomando `barrendero-cli drives` con su prueba en `crates/barrendero-cli/tests/`. Verificar que `cargo test --workspace` pasa en macOS y en el PC con Windows
- [x] 2.5 Actualizar `docs/02-arquitectura.md` §1/§3 (política de `unsafe`), §4.1 (API por SO, límite de 2 s, papel de `sysinfo`) y §7 (pruebas del núcleo), y `docs/01-funcional.md` §4.1 (libre como Finder / Explorador, unidad que no responde). Verificar que los nombres de módulos y APIs citados coinciden con el código

## 3. App: comando, evento y sondeo

- [x] 3.1 Añadir el comando `list_drives` (`async`, `spawn_blocking`, error como mensaje) y el evento `drives://changed` con `tauri_specta::Event` en `specta_builder()`; regenerar `bindings.ts` con `pnpm bindings`. Verificar que `bindings_are_up_to_date` pasa y que `bindings.ts` contiene `Drive`, `listDrives` y el evento
- [x] 3.2 Arrancar en `setup` el hilo de sondeo cada 5 s que emite `drives://changed` solo cuando la lista cambia (D6). Verificar con una prueba de `cargo test` de la función de comparación y, en `pnpm tauri dev`, que conectar y expulsar un USB emite el evento en ≤ 5 s
- [x] 3.3 Actualizar `docs/02-arquitectura.md` §5.1 (firma real de `list_drives`, nombre y carga del evento, bytes como `f64`) y §5.2 (unidades de red y elevación en Windows). Verificar que coincide con `bindings.ts`

## 4. UI: datos y lógica pura

- [x] 4.1 Ampliar `Backend` con `listDrives()` y `onDrivesChanged()` e implementarlos en `tauri.ts` (D7). Verificar con `pnpm --filter ui check` que no hay tipos escritos a mano que dupliquen `bindings.ts`
- [x] 4.2 Crear los fixtures `ui/fixtures/drives/{macos,windows,single,unresponsive,long-names}.json` y los escenarios del mock (`?drives=`, `loading`, `error` que falla una vez, `window.__barrenderoMock.setDrives`) (D8); actualizar `ui/fixtures/README.md`. Verificar con `mock.test.ts` (vitest) que cada escenario devuelve lo esperado, que `error` falla una vez y que `setDrives` notifica a los suscriptores
- [x] 4.3 Crear `ui/src/lib/format/size.ts` (`formatBytes`, `formatPercent`) y `ui/src/lib/drives/{labels,card,changes}.ts` (D7). Verificar con vitest los escenarios de «Formato de tamaños» (44,5 GB, 476 GB, 1,0 TB, 4,0 TB, 512 MB, 44.5 GB en inglés), los subtítulos de «Clasificar», el aviso al 91 % y no al 85 %, el resumen «79 % usado: 782 GB de 995 GB, 212 GB libres» y los avisos de conexión y desconexión

## 5. Componentes `DriveCard` y `Skeleton`

- [x] 5.1 Crear `Skeleton` (variantes `card` y `row`, `aria-hidden`, brillo sin animación con «reducir movimiento») y añadirlo a la sección «Componentes» de `/catalog`. Verificar en `components.dev.test.ts` que no está en el árbol de accesibilidad y que con `reducedMotion: 'reduce'` no anima, y que `no-hardcoded-values.test.ts` pasa
- [x] 5.2 Crear `DriveCard` (sin analizar, analizada con «Ver último análisis», poco espacio, sin respuesta; nombre recortado con puntos suspensivos) y añadirlo a `/catalog` con sus variantes. Verificar en `components.dev.test.ts` las variantes, el recorte de un nombre largo sin desbordar y el nombre completo accesible, más capturas `-darwin`; comparar a ojo con `01-unidades-macos.png` y las mesas `01.5`
- [x] 5.3 Actualizar `docs/04-diseno-ui.md` §2.6 (`DriveCard` y `Skeleton` hechos en 1.1, con sus variantes y API reales). Verificar que la tabla coincide con las props de los componentes

## 6. Pantallas

- [x] 6.1 Sustituir `ui/src/routes/+page.svelte` por la pantalla Unidades (cabecera con logo, sección «Unidades» con lista de `DriveCard`, nota al pie) con los estados cargando, error con «Reintentar» y lista, actualización por `onDrivesChanged` con `Toast` de conexión / desconexión (D7). Verificar con `pnpm dev` en cada escenario `?drives=` frente a `01-unidades-*.png` y las mesas `01.1`–`01.5`
- [x] 6.2 Crear la ruta provisional `ui/src/routes/scan/[id]/+page.svelte` («Analizar <nombre>», texto provisional, «Volver a Unidades», caso de unidad ya desconectada) y enlazarla desde «Analizar». Verificar navegando ida y vuelta en `pnpm dev`
- [x] 6.3 Crear `ui/e2e/drives.test.ts` (proyecto `preview`, D10) y actualizar `smoke.test.ts`: escenarios normal macOS y Windows, casi llena, una unidad, no responde, cargando, error → Reintentar, conexión y desconexión con aviso (`setDrives`), «Analizar» → `/scan/…` → volver, orden de Tab, nombres accesibles «Analizar <nombre>» y resumen de la barra; capturas `-darwin` por estado. Verificar que `pnpm test:e2e` pasa

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 7.2 Actualizar `docs/03-planificacion.md` (fila 1.1: tamaño M y alcance real), `README.md` (estado: pantalla Unidades; comando `cargo run -p barrendero-cli -- drives`) y `AGENTS.md` (regla de `unsafe` solo en `drives/sys/` con `SAFETY:`; comando nuevo). Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 7.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado (nombre del evento, tokens, API de `DriveCard`) y anotarlo allí
- [x] 7.4 Comprobación manual en macOS (MacBook), en `pnpm tauri dev`:
  - las unidades coinciden con Finder: nombre, tipo, sistema de ficheros, total y libre (el libre incluye el espacio purgable);
  - no aparecen volúmenes `/System/Volumes/*`;
  - conectar y expulsar un disco USB actualiza la lista en ≤ 5 s con el aviso;
  - una unidad SMB montada aparece como «Unidad de red · SMB»; con el servidor apagado, la tarjeta pasa a «No responde» sin bloquear la pantalla;
  - Tab recorre los «Analizar» con anillo de foco, y «Analizar» → ruta provisional → «Volver a Unidades».
  Hecho en parte el 2026-11-25, sin intervención manual:
  - `pnpm tauri dev` (WKWebView) leído con la API de accesibilidad: «Macintosh HD», «SSD interno · APFS», 77 %, 379 GB / 494 GB, 115 GB libres, «Sin analizar», «Analizar Macintosh HD». Ningún volumen `/System/Volumes/*`.
  - **Libre frente a Finder** (captura del usuario de «Obtener información»): Disponible 114,27 GB, el mismo valor que la app (`volumeAvailableCapacityForImportantUsage`), y capacidad 494,38 GB, igual byte a byte. El `free space` de AppleScript da otro valor (117,2 GB) y no se usa como referencia. El «Usado» de Finder (359,6 GB) es menor que el de la app (total − disponible, 380 GB) porque no cuenta los demás volúmenes del contenedor APFS; ver Riesgos en el design.
  - Conectar y expulsar, simulado con una imagen de disco temporal (`hdiutil attach` / `detach`): la tarjeta «Prueba BZ» («Extraíble · exFAT») aparece en 3 s con «Se ha conectado «Prueba BZ»» y desaparece en 4 s con «Se ha desconectado «Prueba BZ»».

  **Pendiente con hardware real** (se archiva sin ello por decisión del usuario el 2026-11-25; anotado en `docs/03-planificacion.md` §5):
  - Disco USB real (¿«SSD externo» o «Extraíble»?) y unidad SMB real (con el servidor apagado: «No responde»).
  - Tab y «Analizar» → ruta provisional → «Volver a Unidades» en la app (probado en Playwright y en Windows, no en WKWebView).
- [x] 7.5 Comprobación manual en Windows 11:
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan y se generan las capturas de referencia `-win32`;
  - en `pnpm tauri dev`, las unidades coinciden con el Explorador de archivos (etiqueta y letra, «Disco local» sin etiqueta, sistema de ficheros, total y libre);
  - un lector de tarjetas sin tarjeta no aparece;
  - una unidad de red mapeada aparece como «Unidad de red»;
  - conectar y quitar un USB actualiza la lista en ≤ 5 s con el aviso;
  - el recorrido con Tab y la navegación de «Analizar» se comportan como en macOS.
  Hecho en parte el 2026-11-25 por SSH:
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` (56) pasan, y se generaron las referencias `-win32` (`drives-*`, `drive-cards`, más `catalog`, `components` y los diálogos, que cambian con las tarjetas nuevas del catálogo). Las pruebas de integración destaparon el fallo de sondeos simultáneos (D5, corregido).
  - `pnpm tauri dev` (WebView2) con tareas `/IT` y UI Automation: «Disco local (C:)» y «Disco local (D:)», «SSD interno · NTFS», el mismo total y libre que `Get-Volume`. `D:`, al 86 %, sale con el aviso de poco espacio.
  - Conectar y quitar, simulado con `subst X:`: «Disco local (X:)» aparece en menos de 6 s con «Se ha conectado «Disco local (X:)»» y desaparece en menos de 6 s. El aviso de desconexión ya se había ido (5 s) cuando se leyó la ventana.
  - Tab recorre «Analizar Disco local (C:)» → «(D:)», Intro abre «Analizar Disco local (D:)» y «Volver a Unidades» regresa.

  **Pendiente con hardware real** (se archiva sin ello por decisión del usuario el 2026-11-25; anotado en `docs/03-planificacion.md` §5): lector de tarjetas sin tarjeta, unidad de red mapeada, USB real y ver el aviso de desconexión en pantalla.
- [x] 7.6 Ejecutar `openspec validate add-drive-listing --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-drive-listing` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo, se crea la spec `drive-listing`, se amplía `design-system` y se marca 1.1 como hecho en la tabla del hito 1 y en §5 «Siguiente paso» (→ 1.2 `add-scan-engine`).
