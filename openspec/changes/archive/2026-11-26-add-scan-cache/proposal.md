# Proposal: add-scan-cache

Hito 3 · Robustez y distribución, change **3.3** de `docs/03-planificacion.md`. Depende de 1.2 `add-scan-engine` (árbol en arena) y, en la práctica, de 1.1 `add-drive-listing` (tarjetas de Unidades con la variante analizada), 1.4b `add-icicle-explorer` (cabecera con «Analizado hace…») y del hito 2 (borrado, deshacer y vaciar Papelera cambian el árbol abierto), todos archivados.

## Why

Analizar «Macintosh HD» o `C:\` tarda de 30 a 45 s, y hoy el árbol se pierde al cerrar la app o al volver a Unidades: para mirar otra vez el disco hay que reanalizarlo entero. RF-CCH-1 pide guardar el último análisis de cada unidad para abrirlo al instante, RF-CCH-2 mostrar su antigüedad y permitir reanalizar, y RF-DRV-5 ofrecer «Ver último análisis» con su fecha en la tarjeta de la unidad, que ya está dibujada en la mesa 01 del canvas y en `DriveCard` desde 1.1. Además, «Analizado hace…» del Explorador vive en `sessionStorage` (`ui/src/lib/explore/scan-time.ts`) y desaparece al cerrar la app, a la espera de este change.

## What Changes

- **Núcleo** (`barrendero-core`, módulo nuevo `cache`): guardar y leer un `Tree` en un fichero propio y versionado (cabecera legible sin descomprimir el árbol con la unidad, la ruta analizada, cuándo terminó, si es completo y los totales; cuerpo `postcard` + `zstd`, como prevé 02-arquitectura §4.8). Escritura atómica (fichero temporal + renombrar), lectura que **valida** todo el árbol antes de usarlo (un fichero dañado o de otra versión se descarta, nunca rompe la app) y un fichero por unidad en el directorio de datos de la app.
- **Identidad de la unidad** (decisión del usuario): cada análisis guardado se asocia al **UUID del volumen**, no al punto de montaje, para que un disco externo montado con otro nombre o letra siga encontrando su análisis y otro disco montado en el mismo sitio no reciba uno ajeno. macOS: `NSURLVolumeUUIDStringKey`; Windows: el GUID del volumen (`GetVolumeNameForVolumeMountPointW`). Las unidades sin UUID (red) usan su punto de montaje.
- **Cuándo se guarda**:
  - Al terminar cada análisis, **también el parcial** (cancelado con «Explorar resultados parciales»), marcado como parcial (decisión del usuario). Un análisis que falla o se descarta no sustituye al guardado.
  - **Tras cada cambio del árbol abierto** (borrar, deshacer, vaciar la Papelera), se vuelve a guardar en segundo plano (decisión del usuario): al reabrirlo no aparecen carpetas ya borradas. La fecha del análisis no cambia.
  - Guardar nunca bloquea la navegación del Explorador más de lo que tarda en codificarse el árbol, y un fallo al guardar deja intacto el fichero anterior.
- **App** (`src-tauri`): comandos `list_saved_scans()` → `SavedScan[]` (por cada unidad montada con análisis guardado: `driveId`, `scannedAt`, `complete`) y `open_saved_scan(drive_id)` → `scan_id`, que carga el árbol como el análisis abierto (sustituye al anterior, como `start_scan`) con su clasificador y sus rutas protegidas recalculadas con las reglas actuales. Rechaza con `OpenSavedScanError`: `noSavedScan`, `driveGone`, `alreadyRunning` o `damaged` (y borra el fichero dañado, que es de la app). `TreeSummary` gana `scannedAt`. Sustituye al `open_cached_scan` → `TreeMeta | null` previsto en 02-arquitectura §5.1.
- **UI**:
  - Unidades: la tarjeta de una unidad con análisis guardado muestra «Analizado hace 2 días» (o «Análisis parcial · hace 2 días») y el botón secundario «Ver último análisis», que abre el Explorador; ocupado mientras se abre; aviso de error si no se puede abrir.
  - Explorador: «Analizado hace…» sale de `scannedAt` del resumen (se borra `scan-time.ts`) y sigue tras cerrar y reabrir la app; «Reanalizar» ya existe (RF-CCH-2).
  - Textos nuevos en `es.ts` y `en.ts`.
- **Backend simulado**: análisis guardados por unidad en los fixtures y `?saved=` para los estados (ninguno, parcial, dañado, lento).
- **Canvas**: alcance `3.3` con los estados de Unidades que faltan (abriendo, parcial, no se pudo abrir, Windows) y reexportar las capturas afectadas.
- **CLI**: `barrendero-cli saved` (análisis guardados, solo lectura) y `barrendero-cli bench cache` (guardar y abrir un árbol de 5 M de nodos: tiempo y tamaño del fichero).

## Capabilities

### New Capabilities

- `scan-cache`: guardar el último análisis de cada unidad (al terminar, también el parcial, y tras cada cambio del árbol), identificarlo por el volumen, listarlo, abrirlo sin reanalizar, validar el fichero y descartar el dañado, rendimiento al abrir, privacidad (nunca sale del equipo).

### Modified Capabilities

- `drive-listing`: «Tarjeta de unidad» deja de ser siempre «Sin analizar» y gana «Ver último análisis» (RF-DRV-5).
- `folder-explorer`: «Resumen del árbol analizado» incluye cuándo terminó el análisis; «Cabecera del Explorador» toma de ahí la antigüedad, también para un análisis reabierto (RF-CCH-2).

## Fuera de alcance

- **Detectar cambios externos** y avisar de que el análisis guardado está desfasado (RF-SYN-1, 2): 3.4 `add-fs-sync`. Aquí la antigüedad y «Reanalizar» son el aviso; borrar desde un análisis viejo sigue protegido por las comprobaciones del borrado (`changed`, `gone`, guarda de protegidas).
- Guardar varios análisis por unidad, historial o comparar análisis.
- «Olvidar» un análisis guardado, límite de espacio de la caché o limpiar los de unidades que no se vuelven a ver: con Ajustes.
- Recordar entre sesiones lo movido a la Papelera por Barrendero o el registro de deshacer: siguen en memoria.
- Abrir un análisis guardado de una unidad que no está montada.

## Impact

- `crates/barrendero-core`: módulo `cache/` (formato, escritura atómica, validación) en código puro probado con `tempfile`; serialización de `Tree` sin cambiar su forma en memoria; `drives/sys/` lee el UUID del volumen (cada `unsafe` con su `// SAFETY:`) y `Drive` gana el identificador del volumen. Dependencias nuevas: `postcard` y `zstd`.
- `crates/barrendero-cli`: `saved` y `bench cache`.
- `src-tauri/src/scan.rs`, `delete.rs` y `lib.rs` (guardar al terminar y tras cambiar el árbol con un único hilo que guarda, `list_saved_scans`, `open_saved_scan`, `scannedAt`); `ui/src/lib/ipc/bindings.ts` regenerado.
- UI: `ui/src/lib/ipc` (cliente y mock), pantalla Unidades (`routes/+page.svelte`), Explorador (cabecera), `lib/explore/scan-time.ts` eliminado, diccionarios, pruebas vitest y Playwright.
- `docs/`: 01-funcional (RF-CCH-1, 2, RF-DRV-5), 02-arquitectura (§4.1, §4.8, §5.1, §7), 03-planificacion, 04-diseno-ui (§2.9, §3) y `docs/design-hifi/`.
- Tamaño **M** (~3 sesiones). Si se alarga, el corte natural es núcleo + identidad del volumen + comandos + CLI primero (3.3a) y UI después (3.3b), como 1.4a / 1.4b.
