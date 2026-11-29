# Design

## Context

- **Núcleo** (1.2): `scanner::scan(root, &ScanOptions, &dyn ProgressSink, &AtomicBool) -> Result<Tree, ScanError>`. `WalkScanner` recorre en paralelo con `rayon`, toma `Mutex<TreeBuilder>` una vez por carpeta y lleva contadores atómicos (bytes, ficheros, carpetas) y la última carpeta leída. Un hilo aparte llama a `ProgressSink::progress(&Progress)` cada 100 ms y una última vez con `done: true` y los totales del árbol. Los tamaños por carpeta **no existen hasta `TreeBuilder::finish()`**, que agrega en una pasada inversa: durante el análisis no hay «tamaño parcial de `~/Library`». Las carpetas sin permiso se marcan en el builder (`mark_unreadable`).
- **App**: `src-tauri/src/lib.rs` registra `app_info` y `list_drives` y el evento `drives://changed`, que emite un hilo que sondea `list_drives()` cada 5 s (con límite de 2 s por unidad). Tipos con `specta`, `bindings_are_up_to_date` protege `bindings.ts`.
- **UI**: `/scan/[id]` es la pantalla provisional de 1.1 (`id` = punto de montaje codificado). `Backend` tiene `appInfo`, `listDrives` y `onDrivesChanged`; el mock elige escenario por `?drives=` y expone `window.__barrenderoMock.setDrives`. Componentes disponibles: `Breadcrumbs`, `Button` (con `loading`), `Card`, `ProgressBar` (con brillo), `StatTile`, `Dialog`, `Banner`, `Icon`. `format/size.ts` ya formatea tamaños.
- **Diseño**: solo `docs/design-hifi/02-analizando.png` (fuente `sources/Scan.dc.html`, estado «en curso»). `docs/04-diseno-ui.md` §3 exige también inicio (0 %), con avisos de permisos, cancelando y error fatal (unidad desmontada). La lista «Lo más grande» de la mesa usa colores `kind.*`, que no existen hasta 1.4.
- **Rendimiento medido** (1.2): `bench scan` 4,2 s en el MacBook y 0,55 s en el PC con Windows para 1 M de ficheros.

## Goals / Non-Goals

**Goals:**

- Que la pantalla muestre lo mismo con el backend real y con el simulado, y que cada estado de la mesa se pueda reproducir de forma determinista en Playwright.
- Toda la lógica que decide cifras (porcentaje, estimación, formato, recorte de rutas, carpetas más grandes) en código puro probado: Rust en el núcleo o TypeScript en `ui/src/lib/scan/` y `format/`.
- No empeorar el recorrido: el cálculo en vivo no puede añadir más de un 10 % al `bench scan`.

**Non-Goals:**

- Precisión de la estimación de tiempo: es orientativa («Quedan unos…»); no se modela la estructura del disco.
- Un protocolo de eventos general para otros trabajos largos (borrado definitivo en 2.3 tendrá el suyo).
- Persistir nada en disco (3.3).

## Decisions

### D1 · Diseñar primero los estados de Analizando

Primera tarea del change, como en 1.1. En el canvas «Barrendero — UI/UX» se añade la página **«Analizando · estados»**, con un ajuste «escenario» en `Scan.dc.html` y un envoltorio `Analizando*.dc.html` por estado (mismo método que `Unidades*`):

| Mesa | Estado (`docs/04-diseno-ui.md` §3) | Contenido |
|---|---|---|
| 2 | En curso (actualizada) | La de `02-analizando.png` con las barras de la lista en un solo color (`usage.used`) |
| 2.1 | Inicio (0 %) | «0 %», «Calculando…», cifras a 0, lista con texto de espera, solo el aviso informativo |
| 2.2 | Con avisos de permisos | Aviso «37 carpetas sin permiso de lectura» con «Ver lista» |
| 2.3 | Lista de carpetas sin permiso | `Dialog` sm con las rutas (lista con scroll) y «Cerrar» |
| 2.4 | Cancelando | Título «Cancelando…», ambos botones deshabilitados (el pulsado en `loading`), cifras congeladas |
| 2.5 | Error: unidad desmontada | Tarjeta de error con «Se ha desconectado «Samsung T7»», motivo y «Volver a Unidades»; sin lista ni cifras |
| 2.6 | Windows 11 | En curso en `C:` con rutas `C:\…` y el aviso informativo de Windows |

- **Color de la lista** (decisión del usuario): `usage.used` en 1.3 («espacio usado»); 1.4 pasa a `kind.*` y vuelve a exportar la mesa 2. Se anota en `docs/design-hifi/README.md`.
- **Alternativa descartada**: maquetar los estados sin mesa (rompe `04-diseno-ui` §5, regla 1, y deja las capturas sin referencia).

### D2 · Avance ampliado en el núcleo

`Progress` gana cuatro campos. No deriva `specta::Type`: `src-tauri` lo traduce a `ScanEvent::Progress` (D4), con rutas como texto, así que el tipo del núcleo no condiciona el IPC:

```rust
pub struct Progress {
    pub bytes: u64, pub files: u64, pub dirs: u64,
    pub current_path: PathBuf,
    pub elapsed: Duration,              // desde el inicio de scan()
    pub largest: Vec<LiveFolder>,       // ≤ 6, de mayor a menor (D3)
    pub new_unreadable: Vec<PathBuf>,   // carpetas sin permiso desde el aviso anterior
    pub unreadable: u64,                // acumulado
    pub done: bool,
}
pub struct LiveFolder { pub path: PathBuf, pub bytes: u64 }
```

- `new_unreadable`: el `visit` que falla empuja la ruta a un `Mutex<Vec<PathBuf>>` que el hilo de avance vacía en cada aviso (como mucho `MAX_REPORTED_UNREADABLE` = 200 rutas por análisis viajan; el resto solo cuenta). El total completo sigue en `Tree::unreadable()`.
- Implementado en `scanner/largest.rs` (`Candidates`, `in_tree`) y `scanner/walk.rs` (`Building`, `Chain`); `TreeBuilder::path()` da la ruta de un nodo antes de terminar.
- El aviso final (`done`) lleva `largest` calculado sobre el árbol terminado, para que coincida con sus totales.
- `barrendero-cli scan` se adapta (puede mostrar `largest` en su línea de avance; no cambia su salida final).
- **Alternativa descartada**: calcular el porcentaje y la estimación en el núcleo. El núcleo no sabe del usado del SO para la ruta analizada; eso lo junta la app, y el cálculo es puro y se prueba en la UI (D6).

### D3 · Carpetas más grandes en vivo

Como los tamaños solo se agregan al final, el recorrido lleva **tamaños parciales para las carpetas de los 4 primeros niveles** (`LIVE_DEPTH = 4`; con la raíz `/`, `~/Library/Developer` está en el nivel 4; con `C:\`, `C:\Users\x\AppData\Local`, también):

- Cada trabajo de `visit` conoce, además de su `NodeId`, la lista de sus antepasados de nivel ≤ 4 (como mucho 4 índices, se pasa por valor al `spawn`). Al registrar sus ficheros sueltos y grandes, **dentro del mismo cerrojo del builder que ya toma**, suma esos bytes a un vector `live: Vec<u64>` indexado por una ranura que se asigna a cada carpeta de nivel ≤ 4 al crearla. Coste: O(4) sumas por carpeta, sin cerrojos nuevos.
- El hilo de avance selecciona cada 100 ms con el cerrojo del builder tomado brevemente: ordena parcialmente (`select_nth_unstable`) las ranuras, toma las K = 24 mayores y aplica la regla de la spec: si una carpeta y una subcarpeta suya están entre ellas, se quita la carpeta; se devuelven las 6 primeras que queden. Las rutas se construyen solo para esas 6.
- La regla es pura (`largest::select(candidates, parent_of, n)`) y se prueba con árboles sintéticos, incluido el caso «carpeta sustituida por su subcarpeta» y el monótono entre avisos.
- **Medición**: `bench scan` antes y después en ambas máquinas; si supera el +10 %, se baja la frecuencia de la selección a 500 ms o `LIVE_DEPTH` a 3 y se anota aquí.
  - **Línea base** (2026-11-25, `--release`, mediana de 3, antes de este change): MacBook 4,85 s (4,50 – 5,44 s; 206 k ficheros/s); PC con Windows 0,54 s (1,85 M ficheros/s). En el MacBook la dispersión entre pasadas ya ronda el 20 %, así que la comparación se hace con varias ejecuciones.
  - **Con el cálculo en vivo** (mismo día y método): MacBook 4,43 s (4,30 – 4,59 s), dentro del ruido de la línea base; PC con Windows 0,57 s (+5,6 %). Por debajo del +10 %: no hace falta el plan B.
- **Alternativas descartadas**: sumar en todos los antepasados (O(profundidad) por carpeta y un árbol de contadores entero); agregar el builder parcial cada 100 ms (O(n) con el cerrojo tomado, inviable con millones de nodos); limitar la lista a los hijos directos de la raíz (dice poco: `/Users` siempre gana).

### D4 · Sesión de análisis en `src-tauri`

Módulo `src-tauri/src/scan.rs`, sin lógica de análisis (solo orquesta el núcleo):

```rust
#[serde(tag = "kind", rename_all = "camelCase")]
enum ScanEvent {
    Started  { scan_id: u32, root: String, used_bytes: u64 },
    Progress { bytes, files, dirs, current_path, elapsed_ms, largest: Vec<LiveFolderDto>,
               new_unreadable: Vec<String>, unreadable },
    Finished { complete: bool, bytes, files, dirs, unreadable, elapsed_ms },
    Failed   { reason: ScanFailure, message: String },   // NotFound | Unreadable | Unmounted | Internal
}
```

- **Comandos**: `start_scan(drive_id, channel: Channel<ScanEvent>) -> Result<u32, String>`, `cancel_scan(scan_id)`, `close_scan(scan_id)`. Bytes como `number` con `#[specta(type = Number)]`, como en `Drive`. Rutas como `String` con `to_string_lossy`.
- `start_scan` busca la unidad en `drives::list_drives()` (rechaza si no está o su `space` es `None`), toma `used` de ahí, comprueba que no hay otro análisis en curso, y lanza el análisis en un hilo propio (`std::thread`, no el *pool* async: dura minutos). El `ProgressSink` traduce cada `Progress` a `ScanEvent::Progress` y lo manda por el canal.
- **Estado**: `Mutex<ScanState>` gestionado por Tauri con `{ next_id, running: Option<Running { id, drive_id, cancel: Arc<AtomicBool>, unmounted: Arc<AtomicBool> }>, last: Option<(u32, Tree)> }`. Al empezar otro análisis o con `close_scan`, `last` se suelta. 1.4 leerá `last` para `get_view`.
- **Lógica probada sin Tauri**: la transición de estados (empezar con otro en curso, cancelar uno terminado, cerrar un id que no existe) va en funciones puras de `scan.rs` con pruebas `cargo test`; el análisis real se prueba con una carpeta `tempfile` pasando por la misma función que usa el comando, con un canal de prueba (cierre que guarda los eventos).
- **Alternativas descartadas**: eventos globales (`scan://progress`) en lugar de `Channel` — el canal es por análisis, ordenado y no necesita filtrar por id, y es lo que prevé `02-arquitectura` §5.1; guardar varios árboles — memoria (hasta ~300 MB cada uno) sin un caso de uso.

### D5 · Unidad desmontada

El hilo que ya sondea las unidades cada 5 s (`spawn_drive_watcher`) comprueba también, en cada vuelta, si la unidad del análisis en curso sigue en la lista. Si no, pone `unmounted` y `cancel` a `true`; al terminar el recorrido, el hilo del análisis ve `unmounted`, descarta el árbol y emite `Failed { reason: Unmounted }`. Peor caso: 5 s de intervalo + 2 s de límite del sondeo → < 7 s (spec).

- La comparación «¿sigue montada?» es una función pura (`drive_still_mounted(&[Drive], id)`) probada con listas sintéticas.
- **Comprobación al terminar** (añadida al implementar): si se arranca la unidad, sus carpetas «desaparecen» y el recorrido acaba enseguida, quizá antes de la siguiente vuelta del sondeo. Por eso `run` pregunta también al terminar si la raíz sigue existiendo (`root.exists()`, inyectable para las pruebas); si no, el análisis falla como `unmounted` en lugar de terminar «completo». En la comprobación manual del MacBook, una imagen de disco desmontada con `diskutil unmount force` no se pudo pillar a mitad: 720.000 ficheros se leen en menos de 0,6 s con la caché caliente.
- **Alternativa descartada**: comprobar la raíz con `metadata()` cada segundo desde el hilo de avance: en una unidad de red caída puede bloquearse, justo lo que `drives/probe.rs` ya evita.

### D6 · Lógica pura de la pantalla (`ui/src/lib/scan/`)

- `progress.ts`: estado de la pantalla como *reducer* (`idle → running → stopping → finished | failed`) a partir de los `ScanEvent`; porcentaje entero `min(99, floor(bytes / used × 100))` hasta `Finished` (100); acumula `new_unreadable` (máximo 200 rutas).
- `rate.ts`: ventana deslizante de los últimos 5 s de muestras `(elapsed, bytes, files)` para la velocidad (ficheros/s) y la estimación (`(used − bytes) / bytes/s`). «Calculando…» si `elapsed < 3 s`, si la velocidad en bytes es 0 o si el porcentaje está en 99. Redondeo: < 60 s a múltiplos de 5 s; < 60 min en minutos; después «h min».
- `paths.ts`: `displayPath(path, home, os)` (en macOS, `~` si empieza por la carpeta personal; en Windows, la ruta tal cual) y `truncateMiddle(path, maxChars)` por segmentos, conservando el principio y la última carpeta. La carpeta personal llega en `AppInfo` (se añade `homeDir`).
- `format/number.ts`: `formatCount` (`1.284.311`), `formatRate` (`61 k/s`, `1,2 M/s`), `formatElapsed` (`00:21`, `1:02:03`), con el idioma como parámetro, como `size.ts`.
- `announce.ts`: decide qué anunciar (decenas de porcentaje cruzadas, inicio, cancelación, fin, error).

### D7 · Pantallas y navegación

- `/scan/[id]` (Analizando): al montar llama a `startScan`; si el comando se rechaza, muestra el estado de error con el mensaje. Al recibir `Finished` completo, muestra «100 %» 400 ms (0 ms con «reducir movimiento») y navega a `/explore/<scanId>`. «Cancelar» y la miga «Unidades» → `cancelScan`, estado `stopping`, y al `Finished` → `closeScan` y `/`. «Explorar resultados parciales» → `cancelScan`, `stopping`, y al `Finished` → `/explore/<scanId>`. Si el usuario sale de la ruta por otro medio, se cancela y cierra.
- El resumen final se guarda en un módulo de estado de la UI (`#lib/scan/session.ts`, `$state`) que lee `/explore/[scanId]`; tras recargar no existe y la pantalla muestra «No hay ningún análisis abierto». No se añade un comando para leer el resumen: 1.4 lo sustituye por `get_view` / `get_node`.
- `/explore/[scanId]` (provisional): `Card` con el nombre de la unidad, «Análisis completo» o «Resultados parciales», total, ficheros, carpetas, carpetas sin permiso, y «Volver a Unidades» (`closeScan`). Marcada como PROVISIONAL en un comentario, como la de 1.1.

### D8 · Componentes nuevos

`PathBox` (caja de ruta), `SizeRow` (fila de tamaño) y `Notice` (aviso de lista), presentacionales y solo con tokens, en `/catalog` y `components.dev.test.ts` antes de usarse. `SizeRow` recibe `fraction` y `color` como nombre de token (`'usage.used'`), para que 1.4 pase `kind.*` sin tocar el componente. `ProgressBar` gana la variante `paused` (relleno `text.disabled` y sin brillo) para «Cancelando…» (mesa 2.4). Los demás elementos de la mesa salen de componentes que ya existen (`Breadcrumbs`, `Button`, `Card`, `ProgressBar`, `StatTile`, `Dialog`, `Icon`). Tokens que pida la mesa (p. ej. `type.size.26` ya existe; alto de la barra fina 6 px) se añaden a `tokens.json` antes de usarse.

### D9 · Backend simulado

- `Backend` gana `startScan(driveId, onEvent)`, `cancelScan(id)` y `closeScan(id)`; `tauri.ts` crea el `Channel` y lo pasa a `commands.startScan`.
- El mock genera los eventos a partir de `ui/fixtures/scan/<escenario>.json` (usado, lista de «más grandes» por tramos de porcentaje, rutas sin permiso, rutas actuales) y de un reloj inyectable. Escenario con `?scan=`: `normal` (macOS, ~34 s, para que al 62 % dé las cifras de la mesa), `windows`, `warnings` (37 carpetas sin permiso), `unmounted` (falla al 40 %), `error` (`startScan` se rechaza) y `instant`. `&at=<n>` congela el análisis en el n % para las capturas (con `at=0`, el estado de inicio) y `&stop=<ms>` fija lo que tarda «Cancelar» (400 ms por defecto; las capturas de «Cancelando…» usan uno largo). Cada carpeta del fixture crece entre `from` y `to`. `window.__barrenderoMock.scan` ofrece `advanceTo(pct)`, `finish()` y `unmount()` para Playwright, y `setDrives` sin la unidad la hace fallar como desmontada, igual que el backend real. Implementado en `ui/src/lib/ipc/mock-scan.ts`.
- `mock.test.ts` comprueba que los fixtures encajan con `ScanEvent` y que la secuencia respeta el contrato de la spec (un `Started`, avances monótonos, un único mensaje final).

### D10 · Accesibilidad

- Región `aria-live="polite"` oculta que recibe solo lo que decide `announce.ts`; `ProgressBar` mantiene `aria-valuenow`; la lista y la caja de ruta van sin `aria-live`.
- Orden de Tab: migas («Unidades» y la unidad actual, que en `Breadcrumbs` también es un botón) → «Cancelar» → «Explorar resultados parciales» → «Ver lista». Al pasar a `stopping`, el botón pulsado pasa a `loading` (`aria-disabled` y `aria-busy`, conserva el foco) y el otro se deshabilita. En el estado de error, el foco va a «Volver a Unidades». La lista del diálogo «Ver lista» es enfocable (`tabindex="0"`) para poder desplazarla con el teclado.

## Risks / Trade-offs

- **[Sobrecoste del cálculo en vivo en el recorrido]** → medido con `bench scan` en ambas máquinas (tarea específica); plan B en D3 (menos frecuencia o menos niveles).
- **[El porcentaje no llega a 100 en macOS]**: el usado incluye `VM`, `Preboot`… que no se analizan (RF-SCN-5) → tope de 99 % hasta el final y salto a 100 % con el mensaje final; se ve como un final rápido, no como un atasco.
- **[Estimación errática]**: la velocidad cambia mucho entre carpetas con muchos ficheros pequeños y vídeos grandes → ventana de 5 s, redondeo grueso y «Calculando…» cuando no hay base.
- **[Detección del desmontaje lenta (≤ 7 s)]** → aceptable para un caso raro; mientras tanto, el análisis solo ve carpetas que desaparecen, que no aborta (1.2).
- **[Memoria del árbol guardado]**: hasta ~300 MB con 5 M de nodos hasta cerrar o reanalizar → `close_scan` al cancelar y al volver de la pantalla provisional.
- **[La mesa cambia la lista de colores en 1.4]** → `SizeRow` recibe el token como parámetro; 1.4 solo cambia el dato y reexporta la mesa 2.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `01-funcional.md` | RF-SCN-2: el porcentaje se queda en 99 % hasta el final y la estimación es orientativa. RF-SCN-3: qué carpetas entran (4 primeros niveles, subcarpeta en lugar de su carpeta). RF-SCN-4: «Cancelar» descarta y vuelve a Unidades; los parciales se abren en la pantalla provisional hasta 1.4 |
| `02-arquitectura.md` | §5.1: `homeDir` en `AppInfo`. §4.3 «Progreso»: campos nuevos de `Progress` y cálculo de las carpetas más grandes. §5.1: firmas reales de `start_scan`, `cancel_scan`, `close_scan` y `ScanEvent`; detección de unidad desmontada; un análisis a la vez y árbol en memoria. §3 y §6: `lib/scan/`, rutas `/scan/[id]` y `/explore/[scanId]` (provisional), escenarios `?scan=` del mock. §7: pruebas nuevas |
| `03-planificacion.md` | Fila 1.3 con el alcance real y el tamaño; §5 «Siguiente paso» → 1.4 al archivar. Nota en 1.4: colorear la lista de Analizando con `kind.*` y sustituir `/explore/[scanId]` |
| `04-diseno-ui.md` | §2.4: tokens nuevos `space.28`, `bar.xs` y `dialog.list-max`; §2.6: `PathBox`, `SizeRow`, `Notice` y la variante `paused` de `ProgressBar` (1.3); §3 Analizando: estados implementados (con la lista de carpetas sin permiso y la variante Windows); §4 nivel 2: estado de las mesas de Analizando |
| `design-hifi/` | Mesas 2 (reexportada) y 2.1–2.6, fuentes en `sources/`, tabla «Analizando · estados» en el `README.md` y su sección «Pendiente» actualizada. Canvas versión 13: el «Cancelar» de la mesa 2.4 muestra solo el indicador de carga, como el `Button` en estado cargando (el código obligó a alinear la mesa con el componente) |
| `README.md` (raíz) | Estado del proyecto (se puede analizar una unidad desde la app) y escenarios `?scan=` del mock |
| `ui/fixtures/README.md` | Sección «Análisis (`scan/`)»: escenarios, `&at=`, `&stop=` y los controles del mock (no es de `docs/`, pero documenta el mock) |
