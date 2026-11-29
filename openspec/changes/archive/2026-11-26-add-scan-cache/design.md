# Design: add-scan-cache

## Context

Ver proposal.md («Why»). Estado actual que condiciona el diseño:

- `Tree` (`crates/barrendero-core/src/tree.rs`) es una arena de `Node` de 40 bytes con `own_bytes`, `prev_sibling`, `names` (un `String` con todos los nombres), `unreadable`, `complete` y `generation`. Un borrado **no compacta** la arena: el nodo de arriba del subárbol quitado lleva `Flags::DELETED` y sigue ahí para que `Tree::restore` pueda deshacerlo. `TreeBuilder::finish` agrega totales, ficheros y carpetas en una pasada inversa (los hijos siempre van después del padre) y ordena los hijos por tamaño.
- `ScanState` (`src-tauri/src/scan.rs`) guarda un análisis en curso (`Running`) y el último terminado (`Open`, con `drive_id` = punto de montaje, `Classifier`, `ProtectedNodes`, `Protector`, `ScanOptions` y el registro de deshacer). `begin` libera el `Open` anterior. El árbol cambia en `delete.rs` (`delete_nodes`, `undo_delete`, `refresh_trash_folder` de `empty_trash`), siempre subiendo `generation`.
- `Drive.id` es el punto de montaje (add-drive-listing, D4: «el UUID lo necesitará 3.3»). Las propiedades del volumen se leen en `drives/sys/` con un límite de 2 s por unidad.
- La UI guarda cuándo terminó cada análisis en `sessionStorage` (`lib/explore/scan-time.ts`), y `DriveCard` ya admite un `status` libre y acciones en un snippet; la mesa 01 del canvas ya dibuja «Analizado hace 2 días» y «Ver último análisis».
- La app se identifica como `com.barrendero.desktop` (`tauri.conf.json`), así que el `app_data_dir()` de Tauri es `~/Library/Application Support/com.barrendero.desktop` y `%APPDATA%\com.barrendero.desktop`, no `…/Barrendero` como dice 02-arquitectura §4.8.

## Goals / Non-Goals

**Goals:**

- Un fichero que **nunca** puede producir un árbol incoherente al leerlo, aunque esté dañado o manipulado.
- Abrir 5 M de nodos en < 3 s y no bloquear el Explorador más de 1 s al guardar (spec `scan-cache`), medido con `bench cache`.
- La lógica (formato, validación, nombres de fichero, qué análisis corresponde a qué unidad) en código puro de `barrendero-core`, probado con `tempfile`; `src-tauri` solo decide cuándo guardar y expone los comandos.

**Non-Goals:**

- Compatibilidad entre versiones del formato: un fichero de otra versión se ignora (se reanaliza), no se migra.
- Guardar el estado de la sesión (deshacer, lo movido a la Papelera, el foco o lo marcado).

## Decisions

### D1 · Formato: cabecera legible + recorrido en preorden comprimido

```
"BZSCAN\0\0"  (8 bytes)
u32 LE        versión del formato (1)
u32 LE        longitud de la cabecera
cabecera      postcard(SavedMeta)
cuerpo        zstd(postcard(Vec<SavedNode>))
```

- `SavedMeta`: `volume_key`, `root_path`, `scanned_at` (ms desde 1970, cuando terminó el análisis), `complete`, `bytes`, `files`, `dirs`, `nodes`. Se lee sin descomprimir el cuerpo, para `list_saved_scans`.
- `SavedNode`, en **preorden** desde la raíz, saltando los subárboles con `DELETED`: `parent` (índice en el propio recorrido, siempre menor que el del nodo), `name`, `flags` (`FILE`, `UNREADABLE`, `LOSSY_NAME`), `own_bytes` y `own_files` (los «Otros ficheros» de una carpeta o el tamaño de un fichero grande).
- **Al leer se reconstruye con `TreeBuilder`** (un `add_saved` interno que acepta las banderas), y `finish(complete)` vuelve a calcular totales, ficheros, carpetas, `child_count`, `prev_sibling` y el orden de los hijos. Así los totales nunca se leen del fichero: un fichero manipulado puede dar un árbol *falso*, pero nunca uno *incoherente* (sumas que no cuadran, ciclos, índices fuera de rango). La única validación es local y O(1) por nodo: `parent < índice`, nombre no vacío, sin separadores ni `.`/`..`, banderas conocidas, `FILE` sin hijos, y que el número de nodos coincida con la cabecera. La ruta raíz de la cabecera debe coincidir con el punto de montaje actual de la unidad; si no (el disco se montó en otro sitio), se usa el actual.
- Guardar compacta: los nodos borrados no se escriben, y el árbol reabierto empieza con `generation` 0 y sin nada que deshacer.
- `zstd` nivel 3 (rápido; los nombres comprimen bien) y `postcard` con `serde`, ya dependencia del núcleo.
- **Alternativas**: serializar la arena tal cual (`Vec<Node>` + `names`) sería más rápido de leer, pero obligaría a validar todas las invariantes del árbol a mano y arrastraría los nodos borrados; `bincode` o un formato propio no aportan frente a `postcard`, que ya preveía 02-arquitectura §4.8.

### D2 · Escritura atómica y nombre del fichero

- Directorio: `<app_data_dir>/scans/`, que `src-tauri` pasa al núcleo (el núcleo no conoce Tauri; las pruebas usan `tempfile`).
- Nombre: `<fnv1a-64 de volume_key en hex>.bzscan`; la cabecera guarda la clave entera y se compara al leer (una colisión se trata como «sin análisis»).
- Se escribe en `<nombre>.tmp-<pid>` en el mismo directorio, `sync_all` y `rename` sobre el definitivo (atómico en APFS y NTFS; en Windows `MoveFileExW` con reemplazo, que es lo que hace `std::fs::rename`). Los `.tmp-*` que queden de un cierre a mitad se borran al listar.
- Un fichero dañado (D1 falla) se borra: es un fichero de la app en su directorio de datos, nunca del usuario.

### D3 · Clave del volumen

- `Drive` gana `volume_key: String`, solo para el backend (`#[serde(skip)]`, no va a `bindings.ts`): `uuid:<UUID>` si el SO lo da y `mount:<punto de montaje>` si no.
- macOS: `NSURLVolumeUUIDStringKey`, en la misma lectura de propiedades del volumen que ya hace `drives/sys/macos.rs` (con su límite de 2 s). Los volúmenes APFS, HFS+, exFAT y FAT lo informan; SMB no.
- Windows: `GetVolumeNameForVolumeMountPointW("E:\\")` → `\\?\Volume{GUID}\` (consulta al gestor de montajes, sin tocar el disco); las unidades de red fallan y usan `mount:`. `unsafe` solo en `drives/sys/windows.rs`, con `// SAFETY:`.
- Qué fichero corresponde a qué unidad (`SavedScans::for_drives(&[Drive])`) es lógica pura, probada con unidades sintéticas.
- **Alternativa descartada**: el número de serie de volumen de `GetVolumeInformationW` toca el volumen (puede colgarse en una unidad lenta) y es de 32 bits.

### D4 · Cuándo y cómo se guarda: un solo hilo escritor

- `src-tauri` tiene un `Saver` con un hueco `Mutex<Option<Job>>` + `Condvar` y un hilo propio: cada `Job` (directorio, `SavedMeta` y los bytes `postcard` del cuerpo **sin comprimir**) sustituye al pendiente, así que varios borrados seguidos se guardan una vez con el último estado.
- **Codificar** (recorrido en preorden a `postcard`) se hace con el cerrojo de `ScanState` tomado, porque lee el árbol; **comprimir y escribir**, en el hilo del `Saver`, sin cerrojo. Así el Explorador solo espera a la codificación (objetivo < 1 s con 5 M de nodos; `bench cache` lo mide). Clonar el árbol para codificar fuera del cerrojo duplicaría ~300 MB de memoria con 5 M de nodos (RNF-3).
- Se encola al terminar un análisis (`ScanState::finish` con árbol, completo o parcial; `failed`, `unmounted` y descartado no llegan ahí) y tras cada cambio del árbol en `delete.rs` (si `generation` subió: borrar, deshacer, refrescar la Papelera tras vaciar).
- `Open` gana `volume_key` y `scanned_at`, tomados de la unidad al empezar y del reloj al terminar; un análisis reabierto conserva los del fichero.
- Un error al escribir se ignora (queda el fichero anterior, spec «Guardar sin bloquear ni perder el anterior»); se registra solo en la consola de depuración.
- Al cerrar la app, el hilo termina el trabajo en curso si le da tiempo; si no, el `.tmp` se queda a medias y se limpia al listar (D2).

### D5 · Comandos

| Comando | Entrada | Salida |
|---|---|---|
| `list_saved_scans` | — | `SavedScan[]`: `driveId`, `scannedAt` (ms), `complete`, para las unidades montadas (con la lista del sondeo de unidades). Solo lee cabeceras |
| `open_saved_scan` | `drive_id` | `scan_id`. `async` (lee y reconstruye fuera del hilo principal); comprueba `alreadyRunning` antes de leer y otra vez al instalar el árbol en `ScanState`, que sustituye al `Open` anterior como `begin`. Construye `Classifier::for_scan(raíz, isBoot)` y el `Protector` igual que `start_scan`, y resuelve `ProtectedNodes`. Rechaza con `OpenSavedScanError`: `noSavedScan`, `driveGone`, `alreadyRunning`, `damaged` |

`TreeSummary` gana `scannedAt` (ms). `open_cached_scan` → `TreeMeta | null` de 02-arquitectura §5.1 desaparece: la lista sale de `list_saved_scans` y abrir devuelve el `scan_id`, como `start_scan`.

### D6 · UI

- `lib/drives/`: lógica pura que une `Drive[]` y `SavedScan[]` en el estado de cada tarjeta («Sin analizar», «Analizado hace 2 días», «… (parcial)») reutilizando `scannedAgo` (que pasa de `lib/explore/texts.ts` a un sitio común). La pantalla Unidades pide `list_saved_scans` al cargar y en cada `drives://changed`, y refresca la antigüedad cada minuto.
- «Ver último análisis»: `Button` secundario en el snippet `actions` de `DriveCard` (variante ya en `/catalog`), con `aria-label` «Ver último análisis de Macintosh HD». Al pulsarlo: botón ocupado, demás «Ver último análisis» deshabilitados, `open_saved_scan` → `goto('/explore/[scanId]')`. Con `damaged` / `noSavedScan` / `driveGone`: `Toast` de error y se vuelve a pedir la lista.
- Explorador: «Analizado hace…» sale de `summary.scannedAt`; `scan-time.ts` y `rememberScanTime` se borran.
- Mock (`lib/ipc/mock.ts`): análisis guardados por unidad en `ui/fixtures/drives/*.json` (que abren uno de `ui/fixtures/trees/`), y `?saved=none|partial|damaged|slow` para los estados.

### D7 · CLI

- `barrendero-cli saved [--dir <carpeta>]`: lista los análisis guardados (clave, ruta, fecha, completo, nodos, tamaño del fichero) y a qué unidad montada corresponden. Solo lectura.
- `barrendero-cli bench cache`: árbol sintético de 5 M de nodos (el de `bench tree`) → codificar, comprimir y escribir en un directorio temporal, leer y reconstruir; tiempos y tamaño del fichero. Criterios: codificar < 1 s y abrir < 3 s en las dos máquinas.

### D8 · Canvas antes de maquetar

Alcance `3.3` en la mesa de Unidades: la mesa 01 ya tiene la tarjeta analizada; se añaden 1.6 «Abriendo el último análisis» (botón ocupado), 1.7 «No se pudo abrir el último análisis» (aviso de error, tarjeta vuelta a «Sin analizar»), 1.8 análisis guardado parcial y 1.9 Windows con análisis guardado. Se reexporta `01-unidades-windows.png` si cambia.

## Estados de UI cubiertos (04-diseno-ui §3)

Unidades: con análisis guardado (mesa 01, `docs/design-hifi/01-unidades-macos.png`), abriendo (1.6), no se pudo abrir (1.7), parcial (1.8), Windows (1.9). Explorador: cabecera con la antigüedad de un análisis reabierto (mesa 03, sin cambio visual).

## Risks / Trade-offs

- **[Codificar bloquea el cerrojo]** → medido en `bench cache`; si pasa de 1 s con 5 M de nodos, plan B: codificar por trozos soltando el cerrojo entre ellos y descartando el trabajo si `generation` cambia.
- **[Análisis guardado desfasado]** → la antigüedad está siempre a la vista y «Reanalizar» en la cabecera; borrar pasa por las comprobaciones de siempre (`changed`, `gone`, guarda de protegidas), cubiertas por un escenario de la spec. La detección de cambios llega con 3.4.
- **[Ficheros de unidades que no vuelven]** → crecen sin límite (uno por volumen, decenas de MB); aceptable hasta Ajustes, documentado en fuera de alcance.
- **[El GUID de volumen de Windows es de esta máquina]** → un USB en otro PC tiene otro GUID; no importa, la caché también es de esta máquina.
- **[Disco reformateado con el mismo UUID / restaurado de una imagen]** → se ofrecería un análisis que ya no corresponde; se ve por la antigüedad y borrar sigue protegido.
- **[Nombres de ficheros en claro en el disco del usuario]** → igual que el propio disco; nunca sale del equipo (RNF-6). Se documenta en 02-arquitectura.

## Migration Plan

No hay datos previos que migrar. Si en el futuro cambia el formato, se sube la versión y los ficheros viejos se ignoran (se reanaliza).

## Impacto en docs/

- `01-funcional.md`: RF-CCH-1 (también el parcial y al día tras borrar, por volumen), RF-CCH-2 y RF-DRV-5 (texto de la tarjeta, «(parcial)»); fila nueva en §7 con las tres decisiones del usuario (tras borrar, UUID, parciales).
- `02-arquitectura.md`: §4.1 (`volume_key`), §4.8 `cache` reescrito (formato, preorden y `TreeBuilder`, escritura atómica, directorio `com.barrendero.desktop`, hilo escritor), §5.1 (`list_saved_scans`, `open_saved_scan` en lugar de `open_cached_scan`, `scannedAt` en `TreeSummary`), §7 pruebas, §9 riesgos y rendimiento medido de `bench cache`.
- `03-planificacion.md`: fila 3.3 al archivar, paso en §5.
- `04-diseno-ui.md`: §2.9 glosario («Ver último análisis» / «View last scan», «(parcial)» / «(partial)», aviso de error), §3 estados de Unidades, §4 estado del canvas, `DriveCard` en §2.6 si cambia algo.
- `docs/design-hifi/`: mesas 1.6–1.9 y su tabla en `README.md`.
- `README.md`: comandos `saved` y `bench cache` de la CLI; `AGENTS.md`, la lista de comandos.

### Cambios al implementar

- **UUID de la unidad de arranque de macOS** (D3): `/` es el volumen de sistema sellado, cuyo UUID cambia con cada actualización de macOS; para la unidad de arranque se usa el del volumen `Data` (`/System/Volumes/Data`), que es donde están los ficheros del usuario. Comprobado con `diskutil info`. Anotado en 02-arquitectura §4.1.
- **Cuerpo del fichero** (D1): cada nodo se codifica con `postcard` uno tras otro (`to_extend` / `take_from_bytes`) en lugar de un `Vec<SavedNode>`, para no tener en memoria una copia del árbol con 5 M de entradas. La cabecera guarda además la longitud del cuerpo sin comprimir (`body_len`), que limita lo que se descomprime.
- **Unidad que no responde**: si su clave coincide con un análisis guardado (solo las de red, por su punto de montaje), su tarjeta también ofrece «Ver último análisis»; abrirlo no toca la unidad.
- **Directorio de datos**: `com.barrendero.desktop` (el identificador de la app, el `app_data_dir()` de Tauri) en lugar de `Barrendero`, también en la spec `scan-cache`.
- **Ficheros de documentación** además de los previstos: `ui/fixtures/README.md` (escenarios `?saved=`) y el árbol del repositorio de 02-arquitectura §3.
- **`\` en nombres de macOS** (D1, fallo encontrado en la primera prueba a mano del usuario): la validación al leer rechazaba `\` como separador también en macOS, donde es un carácter válido; un fichero de `~/Library/Logs/OneDrive` (`ListSync\Business1`) hacía que todo análisis de «Macintosh HD» se diera por dañado y se descartara. Ahora solo se rechaza el separador del SO (`/` y NUL en macOS; también `\` en Windows). Las pruebas solo usaban nombres ASCII: se añadió una prueba de propiedades con nombres arbitrarios filtrados con las reglas del sistema de ficheros (no con `valid_name`), que falla con el código anterior, y el motivo del rechazo (`Damaged("name")`…) se escribe en la consola de la app. Comprobado guardando y leyendo un análisis real de `/` (723.552 nodos) y de `C:\` en el PC con Windows (537.560).
- **Canvas versión 31**: las mesas 1.6–1.9 se publicaron y se maquetaron sin una validación previa del usuario, que queda pendiente.
