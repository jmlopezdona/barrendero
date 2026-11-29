# Proposal

## Why

La pantalla Unidades dice cuánto ocupa cada disco, pero no **qué** lo ocupa: «Analizar» lleva a una ruta provisional. Todo lo que viene después (pantalla Analizando, icicle, panel, borrado, sugerencias, caché) trabaja sobre el árbol de carpetas con sus tamaños, así que el motor de análisis es la pieza que bloquea el resto del hito 1. Además, `docs/03-planificacion.md` §4 marca el rendimiento del recorrido como el riesgo principal del plan: hay que medirlo pronto en las dos máquinas reales.

**Hito 1 · change 1.2** de `docs/03-planificacion.md`. Depende de 0.1 `setup-project-skeleton` (archivado). Desbloquea 1.3 `add-scan-progress` (que añade los comandos IPC y la pantalla Analizando), 3.3 `add-scan-cache` y 4.3 `add-ntfs-fast-scan`.

Requisitos que cubre (`docs/01-funcional.md` §4.2 y §6):

- **RF-SCN-1**: analizar una unidad completa construyendo el árbol de carpetas con tamaño en disco agregado, nº de ficheros y nº de carpetas.
- **RF-SCN-5**: no cruzar a otros volúmenes montados; en macOS, no contar dos veces los firmlinks de APFS.
- **RF-SCN-6**: contar una sola vez los ficheros con varios enlaces duros.
- **RF-SCN-7**: registrar las carpetas sin permiso de lectura sin abortar el análisis.
- **RF-SCN-9**: ficheros ≥ umbral (1 GB por defecto) como nodos propios; el resto, en «Otros ficheros» de su carpeta.
- **RNF-1** (1 M de ficheros en SSD en < 30 s, sin MFT) y **RNF-3** (< 600 MB con 5 M de nodos), medidos con `barrendero-cli bench`.
- **RNF-5/RNF-6** en lo que toca al análisis: solo lectura, sin red.
- Prepara **RF-SCN-2** y **RF-SCN-4** (progreso y cancelación) a nivel de núcleo; la pantalla y los resultados parciales en la UI son de 1.3.

## What Changes

- **Spike de rendimiento primero** (riesgo de `docs/03-planificacion.md` §4): un recorrido mínimo en `barrendero-cli scan` sobre el disco de arranque del MacBook y del PC con Windows, comparando tiempo, ficheros/s y total con `df` / Explorador, antes de cerrar las decisiones abiertas del design (enlaces duros en Windows, exactitud del tamaño asignado, contención al construir el árbol).
- **Núcleo** (`barrendero-core`):
  - Módulo `tree`: árbol en arena (índices `u32`, nombres en un buffer compartido) con carpetas y ficheros grandes, tamaños agregados, nº de ficheros y de carpetas, banderas (`FILE`, `UNREADABLE`) y ruta de cada nodo. Medida de su memoria.
  - Módulo `scanner`: recorrido paralelo y de solo lectura con tamaño en disco, sin cruzar volúmenes ni seguir enlaces simbólicos, uniones ni puntos de montaje; firmlinks de APFS una sola vez; enlaces duros una sola vez; carpetas sin permiso registradas; umbral de ficheros grandes configurable; avance y cancelación para 1.3.
  - `scanner/sys/`: lectura de directorios por SO. Segundo sitio del núcleo donde se permite `unsafe`, con las mismas condiciones que `drives/sys/` (solo traduce lo que dice el SO, `// SAFETY:` en cada bloque).
- **CLI**: `barrendero-cli scan <ruta>` (resumen, carpetas más grandes, carpetas sin permiso, comparación con el usado del SO; Ctrl+C cancela y muestra el parcial) y `barrendero-cli bench` (árbol sintético de 1 M de ficheros en un directorio temporal y árbol en memoria de 5 M de nodos).

## Capabilities

### New Capabilities

- `disk-scan`: análisis de una unidad o carpeta que construye el árbol de tamaños en disco sin cruzar volúmenes ni duplicar enlaces, tolera carpetas sin permiso, separa los ficheros grandes, informa del avance y se puede cancelar.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- **Comandos IPC y UI** (`start_scan`, `cancel_scan`, canal `ScanEvent`, pantalla Analizando, abrir con parciales, top-N en vivo de RF-SCN-3): 1.3 `add-scan-progress`. «Analizar» sigue llevando a la ruta provisional.
- **Vistas recortadas** (`get_view`), clasificación `kind` (Sistema, Cachés…) y bloques de fichero en el icicle: 1.4 `add-icicle-explorer`.
- **Restar tras borrar** (`subtract`) y la prueba de propiedades «total = own + Σ hijos tras borrar»: hito 2. Aquí se prueba la invariante tras construir el árbol.
- **Ajuste del umbral en la UI** (pantalla Ajustes): el núcleo y la CLI lo aceptan como opción; la UI llega más adelante.
- **Lectura de la MFT** (RF-SCN-8): 4.3 `add-ntfs-fast-scan`.
- **Volúmenes ocultos del contenedor APFS** (`VM`, `Preboot`…): no se analizan (son otros volúmenes); la diferencia con el usado del SO se explica en la UI más adelante.
- **Clones de APFS**: comparten bloques y no hay forma barata de detectarlos; se cuentan como ficheros distintos, igual que hace Finder.
- **`dump --anonymize`** y fixtures de árboles para el mock: llegan con 1.4, que es quien los consume.
- **Permisos** («Acceso total al disco», elevación): 3.2. Sin ellos, lo inaccesible se registra como sin permiso.

## Tamaño

`docs/03-planificacion.md` lo estima en **L**. Al dejar IPC y UI para 1.3 queda en el núcleo y la CLI, **M-L (≈ 3 sesiones)**: spike, árbol, recorrido por SO y bench. No se divide (decisión del usuario): el árbol sin el recorrido no se puede validar con discos reales. Si el spike muestra que Windows necesita una estrategia distinta para los enlaces duros o el tamaño en disco que no quepa en este change, se separa en `add-scan-engine-windows`.

## Impact

- **Código**: `crates/barrendero-core` (módulos `tree` y `scanner`, `scanner/sys/{macos,windows}.rs`), `crates/barrendero-cli` (subcomandos `scan` y `bench`).
- **Dependencias**: `rayon` en el núcleo; `tempfile` como dependencia de desarrollo del núcleo y normal de la CLI (para `bench`); `ctrlc` en la CLI; nuevas *features* del crate `windows` (`Win32_Storage_FileSystem` ya está; se añaden las que pida la lectura de directorios).
- **Sin cambios** en IPC, `bindings.ts`, `src-tauri` ni `ui/`.
- **Política de `unsafe`**: se amplía de `drives/sys/` a `drives/sys/` y `scanner/sys/` (`AGENTS.md`, `docs/02-arquitectura.md`).
- **Pruebas**: `cargo test` con un origen de directorios sintético (volúmenes, firmlinks, enlaces, permisos en ambos SO) y con `tempfile` (tamaños reales, enlaces duros, carpeta sin permiso en macOS); prueba de integración de solo lectura contra una carpeta real; `bench` a mano en ambas máquinas.
- **Docs**: `01-funcional` (precisión de RF-SCN-9 y lo que no se analiza), `02-arquitectura` §1/§3/§4.2/§4.3/§7, `03-planificacion` (fila 1.2), `README.md` y `AGENTS.md` (ver «Impacto en docs/» del design).
