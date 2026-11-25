# Proposal

## Why

El motor de análisis ya existe en el núcleo (1.2), pero solo se puede usar desde `barrendero-cli`: en la app, «Analizar» lleva a una ruta provisional. Este change conecta el motor con la app y da al usuario lo que pide RF-SCN-2..4: ver cómo avanza el análisis de una unidad, qué carpetas grandes van apareciendo y poder pararlo o seguir con lo encontrado. Sin él, 1.4 `add-icicle-explorer` no tiene un árbol que pintar.

**Hito 1 · change 1.3** de `docs/03-planificacion.md`. Depende de 1.1 `add-drive-listing` y 1.2 `add-scan-engine` (ambos archivados). Desbloquea 1.4 `add-icicle-explorer`.

Requisitos que cubre (`docs/01-funcional.md` §4.2):

- **RF-SCN-2**: progreso real calculado sobre el usado que informa el sistema, más ficheros/s, tiempo y ruta actual.
- **RF-SCN-3**: carpetas más grandes encontradas, en vivo.
- **RF-SCN-4**: cancelar y abrir el explorador con resultados parciales (en este change, la pantalla provisional que lo sustituye hasta 1.4).
- **RF-SCN-7** en la UI: las carpetas sin permiso se muestran como aviso, con su lista.
- **RNF-7**: pantalla manejable con teclado, progreso accesible y anuncios moderados para el lector de pantalla.
- **RNF-8**: mismo comportamiento en macOS y Windows 11 (textos de avisos, unidad desmontada).

## What Changes

- **Diseño primero**: página «Analizando · estados» en el canvas con las mesas que faltan de `docs/04-diseno-ui.md` §3 (inicio 0 %, con avisos de permisos y su lista, cancelando, error fatal por unidad desmontada, variante Windows) y la mesa «en curso» actualizada con barras de un solo color (la clasificación por tipo llega en 1.4, decisión del usuario). Exportadas a `docs/design-hifi/`.
- **Núcleo** (`barrendero-core`): el avance del motor añade el tiempo transcurrido, las carpetas más grandes encontradas hasta el momento (tamaños parciales de las carpetas de los primeros niveles) y las carpetas sin permiso nuevas desde el aviso anterior. Sin perder rendimiento (RNF-1).
- **App** (`src-tauri`): comandos `start_scan` (con un `Channel<ScanEvent>`), `cancel_scan` y `close_scan`; un análisis a la vez; el árbol resultante, completo o parcial, se guarda en el estado de la app para 1.4; si la unidad se desmonta durante el análisis, este termina con un error.
- **UI**:
  - Pantalla **Analizando** en `/scan/[id]` (sustituye a la provisional de 1.1): porcentaje, barra, bytes recorridos frente al usado, tiempo restante estimado, ruta actual, ficheros, carpetas, velocidad, tiempo, «Lo más grande encontrado hasta ahora», avisos, «Cancelar» y «Explorar resultados parciales».
  - Pantalla **provisional** `/explore/[scanId]` con el resumen del análisis (completo o parcial) y «Volver a Unidades», a la que se llega al terminar o con «Explorar resultados parciales». 1.4 la sustituye por el Explorador.
  - Componentes base nuevos en `/catalog`: caja de ruta, fila de tamaño con barra y aviso con icono.
  - Backend simulado con escenarios de análisis reproducibles para desarrollo y capturas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `disk-scan`: el avance del motor incluye tiempo, carpetas más grandes provisionales y carpetas sin permiso nuevas; se añaden los requisitos de la app (iniciar, un análisis a la vez, cancelar con y sin parciales, unidad desmontada) y de la pantalla Analizando (progreso sobre el usado, estimación, cifras, lista en vivo, avisos, accesibilidad, pantalla provisional de resultados).
- `design-system`: componentes base nuevos (caja de ruta, fila de tamaño, aviso con icono).

## Fuera de alcance

- **Explorador** (icicle, `get_view`, foco, breadcrumbs del árbol) y **clasificación `kind`** con sus colores: 1.4 `add-icicle-explorer`. Aquí las barras de la lista son de un solo color.
- **Guardar el análisis** y «Ver último análisis» (RF-CCH-1, RF-DRV-5): 3.3 `add-scan-cache`. El árbol vive solo en memoria hasta cerrar la app o empezar otro análisis.
- **Permisos** (aviso de «Acceso total al disco», relanzar como administrador): 3.2. Aquí solo se cuentan y listan las carpetas sin permiso.
- **Varios análisis simultáneos** o en segundo plano mientras se navega por otra pantalla.
- **Analizar una carpeta concreta** (no una unidad) desde la UI.
- **Umbral de ficheros grandes configurable en la UI** (Ajustes): se usa el de por defecto.
- **Textos en inglés** (3.5): las utilidades de formato aceptan el idioma, pero la pantalla solo está en español.

## Tamaño

`docs/03-planificacion.md` lo estima en **M** (≈ 2–3 sesiones): diseño de los estados, núcleo y comandos, pantalla con mock y conexión a Tauri. El diseño de las mesas y los tres componentes nuevos lo llevan al límite alto de M; no se divide porque la pantalla sin los comandos no se puede probar con discos reales.

## Impact

- **Código**: `crates/barrendero-core/src/scanner/` (avance ampliado), `crates/barrendero-cli` (adaptarse al avance nuevo), `src-tauri/src/` (módulo de análisis, comandos y estado), `ui/src/lib/ipc/` (`Backend`, `tauri.ts`, `mock.ts`), `ui/src/lib/scan/` y `ui/src/lib/format/` (lógica pura), `ui/src/lib/components/` (3 componentes), `ui/src/routes/scan/[id]/` y `ui/src/routes/explore/[scanId]/`, `ui/fixtures/scan/`.
- **IPC**: comandos nuevos `start_scan`, `cancel_scan`, `close_scan` y tipo `ScanEvent`; `bindings.ts` regenerado.
- **Dependencias**: ninguna nueva prevista (`tauri::ipc::Channel` ya está en Tauri 2).
- **Pruebas**: `cargo test` (avance ampliado, carpetas más grandes, sesión de análisis en `src-tauri`), vitest (porcentaje, estimación, formato, mock), Playwright (pantalla por estado con capturas, componentes en `/catalog`), `bench scan` sin regresión.
- **Docs**: `01-funcional` (precisión de RF-SCN-2..4), `02-arquitectura` §4.3/§5.1/§6/§7, `03-planificacion` (fila 1.3), `04-diseno-ui` §2.6/§3/§4, `design-hifi/` (mesas de Analizando), `README.md` (ver «Impacto en docs/» del design).
