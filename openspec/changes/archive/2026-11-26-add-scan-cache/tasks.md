# Tasks

## 1. Núcleo: formato del análisis guardado (`barrendero-core/src/cache/`)

- [x] 1.1 Añadir `postcard` y `zstd` a `barrendero-core`; módulo `cache` con `SavedMeta`, `SavedNode`, cabecera `BZSCAN` versión 1 y errores (`NotFound`, `OtherVersion`, `Damaged`, `Io`) (design D1)
- [x] 1.2 Codificar un `Tree` en preorden saltando los subárboles `DELETED` y reconstruirlo con un `TreeBuilder::add_saved` interno + `finish`, con la validación local de D1. Pruebas: ida y vuelta (totales, ficheros, carpetas, sin permiso, nombres con pérdida, ficheros grandes, «Otros ficheros»), tras `remove` (no aparecen los borrados) y tras `restore`; `proptest` con árboles aleatorios
- [x] 1.3 Ficheros dañados: truncado en cada posición de la cabecera y del cuerpo, bytes al azar, `parent` fuera de rango, nombre con `/` o `..`, banderas desconocidas, número de nodos distinto, otra versión. Ninguno produce pánico ni un árbol; otra versión → `OtherVersion`, el resto → `Damaged`
- [x] 1.4 Directorio de análisis: nombre `fnv1a-64(volume_key).bzscan`, escritura atómica (`.tmp-<pid>`, `sync_all`, `rename`), lectura solo de la cabecera, borrar un fichero dañado y limpiar `.tmp-*` huérfanos (D2). Pruebas en `tempfile`: sustituir, escritura interrumpida (queda el anterior), colisión de nombre con otra clave
- [x] 1.5 `SavedScans::for_drives`: qué análisis guardado corresponde a cada unidad montada por `volume_key`, con la raíz actual si se montó en otro sitio (D1, D3). Pruebas con unidades sintéticas: USB con otra letra, otro disco en el mismo punto de montaje, unidad de red con `mount:`, unidad no montada

## 2. Núcleo: clave del volumen (`drives`)

- [x] 2.1 `Drive.volume_key` (`#[serde(skip)]`, fuera de los bindings) con `uuid:` / `mount:`; lógica de la clave en código puro probado
- [x] 2.2 macOS: `NSURLVolumeUUIDStringKey` en la lectura de propiedades de `drives/sys/macos.rs`, dentro del límite de 2 s
- [x] 2.3 Windows: `GetVolumeNameForVolumeMountPointW` en `drives/sys/windows.rs` (`unsafe` con `// SAFETY:`), `mount:` si falla (red); *feature* del crate `windows` si hace falta
  - *Hecho*: compila y pasa `cargo clippy -D warnings` en el PC con Windows (desde el Mac no se puede compilar para Windows: `zstd-sys` necesita las cabeceras de C de MSVC); comprobado con 2.4.
- [x] 2.4 `barrendero-cli drives --raw` muestra la clave del volumen; comprobarla en el MacBook (Macintosh HD, una imagen de disco) y en el PC con Windows (`C:`, una unidad `subst` o VHD)
  - *Hecho*: `drives` añade la clave al final de cada línea y `--raw` el `volume_id` de cada volumen. MacBook: «Macintosh HD» da `uuid:1386ED78-…`, la del volumen Data (la de `/` cambia con cada actualización de macOS); una imagen APFS de prueba conserva su UUID al renombrarla y volver a montarla. PC con Windows: `C:` y `D:` dan `uuid:{…}`, el mismo GUID que `mountvol C:\ /L`, y una unidad `subst` da `mount:Q:\` (no hereda el análisis de `C:`).

## 3. CLI y rendimiento

- [x] 3.1 `barrendero-cli saved [--dir]`: análisis guardados y su unidad, solo lectura (D7)
- [x] 3.2 `barrendero-cli bench cache` con el árbol de 5 M nodos de `bench tree`: codificar, comprimir y escribir, leer y reconstruir; tiempos y tamaño. Ejecutarlo en `--release` en el MacBook y en el PC con Windows y verificar codificar < 1 s y abrir < 3 s; si codificar no cumple, aplicar el plan B de «Risks»
  - *MacBook (2026-11-26)*: 5 M de nodos codificados en 0,16 s, comprimidos y escritos en 0,20 s, 94,3 MB (18,9 bytes por nodo), abiertos en 0,48 s. PC con Windows: 0,21 s, 0,23 s, 94,3 MB y 0,58 s.

## 4. App (`src-tauri`): guardar y abrir

- [x] 4.1 `Open` y `Begun` con `volume_key` y `scanned_at`; `TreeSummary.scannedAt` (ms). Pruebas de `tree_summary`
- [x] 4.2 `Saver` (hilo único, hueco con el último trabajo, `Condvar`) con el directorio `app_data_dir()/scans`; encolar en `ScanState::finish` (completo y parcial, nunca `failed`, `unmounted` ni descartado) y en `delete.rs` cuando sube `generation` (borrar, deshacer, refrescar la Papelera). Pruebas sin Tauri: un análisis terminado se guarda, uno descartado no, varios borrados seguidos dejan el último estado, un fallo de escritura deja el anterior
- [x] 4.3 `list_saved_scans` → `SavedScan[]` con las unidades del sondeo
- [x] 4.4 `open_saved_scan(drive_id)` `async` → `scan_id`, con `Classifier::for_scan`, `Protector` y `ProtectedNodes` como `start_scan`; `OpenSavedScanError` (`noSavedScan`, `driveGone`, `alreadyRunning`, `damaged` y borra el fichero). Pruebas: abrir sustituye al análisis abierto, rechazo con un análisis en curso, dañado
- [x] 4.5 Prueba de seguridad del borrado: desde un análisis reabierto, `delete_nodes` sobre una ruta protegida (`/System/Library` en macOS, `C:\Windows` en Windows, con árboles sintéticos en `tempfile` y un `Protector` de prueba) se rechaza entera sin tocar nada; y un nodo que ya no está en el disco da `gone`
- [x] 4.6 Registrar los comandos en `specta_builder()`, `pnpm bindings` y versionar `ui/src/lib/ipc/bindings.ts`; `bindings_are_up_to_date` pasa

## 5. Canvas y UI

- [x] 5.1 Canvas: alcance `3.3`, mesas 1.6 abriendo, 1.7 no se pudo abrir, 1.8 parcial y 1.9 Windows con análisis guardado (D8); exportar a `docs/design-hifi/` (`01.6-…` a `01.9-…`) y reexportar `01-unidades-windows.png` si cambia
  - *Hecho (2026-11-26)*: canvas versión 31. `Main.dc.html` gana los escenarios `saved`, `opening` y `open-failed`, y los envoltorios `UnidadesAbriendo`, `UnidadesNoSeAbre`, `UnidadesGuardados` y `UnidadesGuardadosWindows`; exportadas a `01.6-abriendo.png`, `01.7-no-se-abre.png`, `01.8-guardados.png` y `01.9-guardados-windows.png`. La mesa de control (`01.3-una-unidad.png`) salió idéntica píxel a píxel. Pendiente: la validación del usuario.
- [x] 5.2 Mock: análisis guardados por unidad en `ui/fixtures/drives/*.json`, `listSavedScans` / `openSavedScan` en `lib/ipc/mock.ts` y `?saved=none|partial|damaged|slow`; cliente Tauri en `lib/ipc/tauri.ts`. Pruebas vitest del mock
- [x] 5.3 Lógica pura de las tarjetas (`lib/drives/`): estado «Sin analizar» / «Analizado hace…» / «(parcial)», `scannedAgo` movido a un sitio común; textos nuevos en `es.ts` y `en.ts` («Ver último análisis», «View last scan», «(parcial)», aviso de error). Pruebas vitest en los dos idiomas
- [x] 5.4 Pantalla Unidades: botón secundario «Ver último análisis» con `aria-label` con la unidad, ocupado mientras abre y los demás deshabilitados, navegación al Explorador, `Toast` de error y lista refrescada; lista pedida al cargar y en `drives://changed`; antigüedad refrescada cada minuto
- [x] 5.5 Explorador: «Analizado hace…» desde `summary.scannedAt`; borrar `lib/explore/scan-time.ts` y sus usos
- [x] 5.6 Playwright (`ui/e2e/saved-scan.test.ts` y casos en inglés en `i18n.test.ts`): tarjeta con análisis guardado y parcial, abrir con ratón y con teclado, abriendo, dañado, cabecera del Explorador; capturas comparadas con las mesas 01 y 1.6–1.9 (`-darwin`)
  - *Hecho en macOS*: `e2e/saved-scan.test.ts` (8) y el caso en inglés de `i18n.test.ts`; `pnpm test:e2e` completo pasa (208). Las `-win32`, en 6.9.

## 6. Documentación y verificación final

- [x] 6.1 `docs/01-funcional.md`: RF-CCH-1 (también el parcial, al día tras borrar, por volumen), RF-CCH-2, RF-DRV-5 («(parcial)») y fila en §7 con las tres decisiones del usuario
- [x] 6.2 `docs/02-arquitectura.md`: §4.1 (`volume_key`), §4.8 `cache` (formato, preorden + `TreeBuilder`, escritura atómica, directorio `com.barrendero.desktop`, hilo escritor), §5.1 (`list_saved_scans`, `open_saved_scan`, sin `open_cached_scan`, `scannedAt`), §7 pruebas, §9 riesgos y las cifras de `bench cache`
- [x] 6.3 `docs/03-planificacion.md`: fila 3.3 con lo que cubre de verdad y su tamaño, y paso en §5
- [x] 6.4 `docs/04-diseno-ui.md`: §2.9 glosario, §3 estados de Unidades, §4 estado del canvas (alcance `3.3`, versión); `docs/design-hifi/README.md` con las mesas 1.6–1.9
- [x] 6.5 `README.md` y `AGENTS.md`: `barrendero-cli saved` y `bench cache`, `?saved=` del mock y estado del proyecto; ejecutar los comandos tal como están escritos
- [x] 6.6 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
  - *Hecho (2026-11-26)*: `pnpm lint`, `pnpm test` (Rust: 203 del núcleo, 61 de la app; 453 de vitest) y `pnpm test:e2e` (208) pasan en el MacBook.
- [x] 6.7 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design (o anotar las desviaciones allí)
  - *Hecho*: revisados `01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui` y `design-hifi/`; las desviaciones están en «Cambios al implementar» del design. La mesa 01 (`01-unidades-macos.png`), que solo gana `aria-label`, sale idéntica píxel a píxel.
- [x] 6.8 Comprobación manual en macOS (MacBook) con `pnpm tauri dev`: analizar una imagen de disco de prueba (`hdiutil`) y «Macintosh HD», cerrar la app y reabrir con «Ver último análisis» (antigüedad correcta, protegidas con candado); cancelar un análisis y ver «(parcial)»; borrar a la Papelera **solo dentro de la imagen de prueba**, cerrar, reabrir y ver que no aparece; desmontar y volver a montar la imagen con otro nombre y que siga ofreciendo su análisis; truncar el fichero guardado y ver el aviso
  - *Primera prueba a mano del usuario (2026-11-26)*: «Ver último análisis» de Macintosh HD daba «estaba dañado». Causa: `\` en un nombre de `~/Library/Logs/OneDrive`, válido en macOS, rechazado por la validación al leer. Corregido (ver «Cambios al implementar» del design) y comprobado guardando y leyendo un análisis real de `/` y de `C:\`.
  - *Validado por el usuario en el MacBook (2026-11-26)* tras la corrección.
- [x] 6.9 Comprobación manual en Windows 11: `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas y revisadas; en `pnpm tauri dev`, repetir 6.8 con un VHD de prueba (también con otra letra) y `C:`, y `bench cache` en `--release`
  - *Parte automática hecha (2026-11-26, worktree `C:\Users\ana\Development\barrendero-wip` con el cambio aplicado; lo que tenía de antes, en `git stash` «before-add-scan-cache»)*: `pnpm lint`, `pnpm test` (Rust y 453 de vitest) y `pnpm test:e2e` (208) pasan; capturas `-win32` nuevas (`saved-*` y `en-drives-saved`) generadas y revisadas; `bench cache` en 2.4 y 3.2. `pnpm tauri dev` en el PC con Windows: *validado por el usuario (2026-11-26)*.
- [x] 6.10 Ejecutar `openspec validate add-scan-cache --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-scan-cache` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Crea la spec `scan-cache` y modifica `drive-listing` y `folder-explorer`; marcar 3.3 como hecho en la tabla de hitos.
