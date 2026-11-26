# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Papelera del núcleo** (`delete/`, 2.3a y 2.4): `TrashBin` (`trash`, `restore`) con `SystemTrash` en `delete/sys/` (macOS `NSFileManager` vía `objc2-foundation`; Windows `IFileOperation` en un hilo STA). No hay nada que mida ni vacíe una Papelera.
- **Borrado definitivo**: `delete::remove_permanently(source: &dyn DirSource, item, is_file) -> Removal` recorre de abajo arriba sin seguir enlaces ni cruzar volúmenes y da liberado, lo que queda y los primeros errores (`FailedEntry`). **Medir**: `scanner::scan` con `DirSource` da tamaño en disco con hardlinks contados una vez.
- **Árbol**: `Tree::replace_contents(id, fresh)` injerta un análisis nuevo de una carpeta (lo usa el borrado parcial); `Tree::path(id)`.
- **Rutas protegidas**: `.Trashes` (macOS) y `$Recycle.Bin` (Windows) son protegidas con todo su contenido (RF-PRT-1): la guarda de `delete_nodes` rechaza cualquier cosa dentro. `~/.Trash` no lo es.
- **Sesión** (`src-tauri/src/delete.rs`): `DeleteState { running, trashed: HashMap<drive, u64> }`, guardián `Running` compartido por borrar y deshacer, registro de deshacer en el `Open` del análisis con su `generation`.
- **TCC en macOS**: `~/.Trash` no se puede leer sin «Acceso total al disco» (comprobado: `ls ~/.Trash` → `Operation not permitted` desde un proceso sin el permiso). `<montaje>/.Trashes/<uid>` es del usuario y se lee aunque `.Trashes` no sea legible (`d-wx-wx-wt`). Mover con `trashItemAtURL` y restaurar por ruta exacta funcionan sin el permiso (2.4).
- **UI**: la barra de la unidad usa `summary.trashedBytes` (`+page.svelte`, `usedShown = used − trashed − marked`); el aviso de la Papelera ya es pegajoso con «Deshacer» (2.4); `Dialog` admite `locked`, `danger`, `returnFocus`.
- **Canvas**: el alcance `completo` de `Explorer.dc.html` ya modela «Vaciar Papelera…» en el aviso y en la barra (mesas 3.4 y 3.8) y el diálogo con el desglose (3.5, `ExplorerVaciar.dc.html`). No modela vaciando, vaciada, con fallos ni sin acceso.

## Goals / Non-Goals

**Goals:**
- Vaciar con el mismo rigor que borrar: la ubicación y su validación en código puro probado con una Papelera falsa en `tempfile`; `sys/` solo traduce lo que dice el SO.
- La webview solo da un identificador de unidad; el backend decide qué carpeta vaciar y **nunca** borra fuera de ella.
- No reanalizar el disco: el árbol solo vuelve a leer la carpeta de la Papelera, si está en él.
- Ser honesto sin permiso: `noAccess` en lugar de un tamaño falso.

**Non-Goals:**
- Pedir o guiar el permiso «Acceso total al disco» (3.2).
- Avance por elemento al vaciar (se muestra actividad, no porcentaje): `SHEmptyRecycleBinW` no lo da y en macOS el número de elementos de primer nivel no refleja el trabajo.

## Decisions

### D1 · `TrashLocation`: dónde está la Papelera de una unidad

Código puro en `delete/trash_bin.rs`: `trash_location(drive: &Drive, env: &TrashEnv) -> TrashLocation`, con `TrashEnv { home, uid }` que da `sys/` (`getuid` en macOS, en `delete/sys/macos.rs`).

- **macOS**: unidad de arranque (`is_boot`) → `<home>/.Trash`; otra unidad local → `<montaje>/.Trashes/<uid>`; red o solo lectura → `None` (`noTrash`).
- **Windows**: la raíz de la unidad (`C:\`); el núcleo no calcula la carpeta `$Recycle.Bin\<SID>`, la API del shell trabaja por raíz.

Se descartó dejar que la UI mande una ruta (aunque sea la de la Papelera): una webview comprometida podría pedir vaciar cualquier carpeta.

### D2 · Medir: `TrashInfo`

`get_trash_info(drive_id) -> TrashInfo`:

```ts
type TrashInfo = {
  driveId: string;
  state: { status: "available"; totalBytes: number; items: number }
       | { status: "noAccess" }
       | { status: "noTrash" };
  movedBytes: number; // moved by Barrendero this session, capped at totalBytes when known
};
```

- **macOS**: si la carpeta no existe → `available` con 0 (nunca se ha tirado nada en ese volumen). `EPERM` / `EACCES` al leerla → `noAccess`. Si no, `validate_trash_dir` (D4) y `scanner::scan` de esa carpeta con el `DirSource` real: tamaño en disco, sin cruzar volúmenes; `items` = entradas de primer nivel.
- **Windows**: `SHQueryRecycleBinW(raíz)` → `i64Size`, `i64NumItems`; un `HRESULT` de error en una unidad sin Papelera (`subst`, extraíble, desactivada) → `noTrash`. `i64Size` es tamaño lógico, no en disco: se acepta (ver riesgos).
- `movedBytes = min(trashed[drive], totalBytes)`; si el total es menor que lo movido, el usuario vació desde fuera y `trashed[drive]` se ajusta al total (escenario «Lo movido ya no está»).

Se mide en un hilo de `spawn_blocking`; la UI lo pide al abrir el Explorador, tras borrar, deshacer y vaciar, y al abrir el diálogo (el total que se confirma es fresco).

### D3 · Vaciar: `empty_trash`

`empty_trash(drive_id, scan_id: number | null) -> EmptyTrashReport`:

```ts
type EmptyTrashReport = {
  freedBytes: number;
  remainingBytes: number;          // still in the Trash
  errorCount: number;
  errors: { path: string; reason: DeleteFailure }[];  // first 20, as in a partial deletion
  generation: number | null;       // tree after updating the Trash folder, or null if not in the scan
};
type EmptyTrashError =
  | { code: "notADrive" } | { code: "noTrash" } | { code: "noAccess" }
  | { code: "notATrash" } | { code: "alreadyDeleting" } | { code: "failed"; detail: string };
```

- `drive_id` se busca en `list_drives` del momento (`notADrive` si no está). Marca `running` (comparte `alreadyDeleting` con borrar y deshacer).
- **macOS**: `validate_trash_dir` (D4) y, por cada entrada de primer nivel, `remove_permanently` (no sigue enlaces: un enlace se borra como enlace; no cruza volúmenes). La carpeta de la Papelera se queda. Liberado y errores se suman de los `Removal`.
- **Windows**: `SHEmptyRecycleBinW(hwnd = null, raíz, SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND)` tras nuestra confirmación; antes y después, `SHQueryRecycleBinW` para dar liberado y lo que queda. La API no da errores por elemento: si queda algo, `errorCount = 1` con `failed` y el `HRESULT`, sin rutas.
- No se usa la guarda de rutas protegidas de `delete_nodes`: rechazaría todo lo de `.Trashes` y `$Recycle.Bin`, que es justo lo que se vacía. La seguridad la dan D1 (la ruta la calcula el backend) y D4 (la ruta es de verdad esa Papelera). La guarda no cambia: borrar desde el árbol algo dentro de `.Trashes` sigue rechazado.
- Al terminar: `trashed[drive] = min(trashed[drive], remainingBytes)`; se descarta el registro de deshacer de cualquier análisis abierto de esa unidad; y si `scan_id` está abierto y su árbol contiene la carpeta de la Papelera (`Tree::find_path`, nuevo, desde la raíz por componentes), se analiza solo esa carpeta y se injerta con `replace_contents` (como en un borrado parcial). En Windows se busca `<raíz>\$Recycle.Bin`.

Se descartó vaciar en macOS con AppleScript a Finder (`empty trash`): vacía las papeleras de todas las unidades y pide permiso de Automatización (decisión del usuario). También borrar la carpeta y recrearla: perdería sus permisos y, en `.Trashes/<uid>`, el dueño.

### D4 · `validate_trash_dir`: la Papelera es de verdad la Papelera

Antes de medir o vaciar en macOS, en código puro sobre `symlink_metadata`: la ruta existe, **no es un enlace** (ni ella ni `.Trashes`), es una carpeta, está en el mismo volumen (`st_dev`) que el punto de montaje de la unidad y pertenece al usuario (`st_uid == uid`). Si algo falla → `notATrash`, sin tocar nada. Probado con una Papelera falsa en `tempfile`: enlace a otra carpeta (el escenario «enlace a `/System`» se prueba con un enlace a una carpeta temporal «protegida» y se comprueba que sigue intacta), fichero en lugar de carpeta, otro dueño no se puede simular sin root y se cubre con datos sintéticos (la regla recibe los metadatos ya leídos).

### D5 · `open_trash`

`open_trash(drive_id)`: macOS, `NSWorkspace.openURL` de la carpeta de la Papelera (`~/.Trash` la abre Finder como «Papelera» aunque Barrendero no la pueda leer); Windows, `explorer.exe shell:RecycleBinFolder`. Solo se ofrece con `noAccess`, pero el comando funciona en las dos plataformas. Rechaza con `notADrive` / `noTrash`.

### D6 · UI: lógica pura y pantalla

- `lib/explore/trash.ts` (puro, con el diccionario como argumento): `trashShown(info, summary)` (total si `available`, si no `movedBytes`), `canEmpty(info)` (`available` con total > 0, o `noAccess` con algo movido o sin poder saber), `emptyRows(info)` (movido / ya estaba / se liberarán), `afterEmpty(report)` (`done` | `partial`) y los textos de cada `EmptyTrashError` y motivo.
- `Explorer` (`state.svelte.ts`): `trash: TrashInfo | undefined`, `loadTrash()`, `emptying` y `emptyTrash()`; mientras `deleting || undoing || emptying`, ninguna de las tres acciones empieza. `refresh` lee también la Papelera.
- Pantalla: «Vaciar Papelera…» en la barra (`Button` secundario con icono `trash-2`, como la mesa 3.4) y en el aviso (`Button` `inverse` primario). El diálogo usa `Dialog` `sm` con icono de peligro, la tabla del desglose y «Vaciar Papelera» en `danger`; con `emptying`, `locked` y «Vaciando la Papelera…» con `Spinner`. Aviso «Papelera vaciada…» de éxito que se cierra solo, aviso de error que no.
- El segmento «En Papelera» de `UsageBar` pasa a `trashShown`; «→ hasta … y vaciar la Papelera» igual.
- Componentes: no hace falta ninguno nuevo; si la tabla del desglose no cabe en lo que hay, se añade `KeyValueList` (o similar) a `ui/src/lib/components/` con su entrada en `/catalog` y sus pruebas antes de usarla.

### D7 · Backend simulado

El mock gana una Papelera por unidad con lo que «ya estaba» (`6,8 GB` en `Macintosh HD`, `4,1 GB` en `C:`; 0 en las demás) más lo movido. Parámetros: `&trash=noAccess|noTrash|fail|partial` (`fail` rechaza con `failed`, `partial` deja 2 GB «en uso») y `?deleteDelay=` también al vaciar. Lleva el registro de acciones (`__barrenderoMockActions`) para comprobar que Cancelar no pide nada.

### D8 · CLI

`barrendero-cli trash <unidad>`, de solo lectura: ubicación, estado (`available` con tamaño y elementos, `noAccess`, `noTrash`) y, en macOS, si `validate_trash_dir` la acepta. **No hay demostración de vaciar en la CLI**: vaciar la Papelera real de una unidad del usuario es irreversible. La prueba real es `#[ignore]` y solo actúa sobre la unidad de `BARRENDERO_EMPTY_TRASH_DRIVE`, que debe ser una imagen de disco o un VHD de prueba (se niega con la unidad de arranque o `C:`).

### D9 · Canvas antes de maquetar

`Explorer.dc.html` gana el alcance `2.5` (igual que `completo` salvo lo que llega después: «Sugerencias», desplegable de unidad, «¿Qué es esto?»), con escenarios `vaciando`, `vaciada`, `vaciar-fallos`, `vaciar-sin-acceso` y `vaciar-windows`. Mesas nuevas 3.59–3.63, canvas versión 27. Las mesas 3.4, 3.5 y 3.8 (alcance `completo`) ya son la referencia del aviso, la barra y el diálogo; si al implementar cambian, se reexportan.

## Estados de UI cubiertos (04-diseno-ui §3)

Explorador: «toast con Deshacer y Vaciar Papelera» (completo), «diálogo de vaciar Papelera», y los nuevos «vaciando», «Papelera vaciada», «vaciado con fallos» y «vaciar sin acceso (macOS)»; «barra con segmento "En Papelera"» con el total. Capturas que se implementan: `docs/design-hifi/03.4-tras-papelera.png`, `03.5-vaciar-papelera.png`, `03.8-windows-papelera.png` y las nuevas 3.59–3.63.

## Risks / Trade-offs

- [Medir `~/.Trash` con muchos ficheros tarda] → se mide en segundo plano; mientras, la barra muestra lo movido por Barrendero y «Vaciar Papelera…» espera al total. Se mide con la cota de RNF-1 (~160 k ficheros/s en el MacBook): una Papelera de 100 k ficheros, < 1 s.
- [`SHQueryRecycleBinW` da tamaño lógico, no en disco] → «Se liberarán» puede diferir algo del espacio libre ganado; el aviso final usa el espacio libre leído del sistema, que es el real. Se anota en 02-arquitectura.
- [Sin «Acceso total al disco», la mayoría de usuarios de macOS no podrán vaciar desde Barrendero el disco de arranque] → «Abrir la Papelera» en Finder cubre el caso; la guía de permisos llega con 3.2.
- [Vaciar es irreversible y masivo] → confirmación con foco en «Cancelar», botón `danger`, total fresco al abrir el diálogo, D1 + D4 en el backend y pruebas solo en `tempfile`, imágenes de disco o VHD. La comprobación a mano **nunca** vacía la Papelera real del disco de arranque ni de `C:`.
- [`.Trashes/<uid>` puede ser enlace o carpeta de otro usuario si alguien manipuló el volumen] → D4 lo rechaza con `notATrash`.
- [Carrera: el usuario tira algo a la Papelera entre abrir el diálogo y vaciar] → se vacía también (es «todo lo que contiene»); el aviso da lo liberado de verdad.
- [Tamaño: la fila de planificación dice S] → con dos SO, árbol, diálogo y canvas es M; cabe en ~3 sesiones. Si se alarga, se divide en backend (núcleo, comandos, CLI) y UI.

## Migration Plan

Sin datos persistentes. `TreeSummary.trashedBytes` sigue significando «movido por Barrendero» (no cambia el contrato); la UI pasa a usar `TrashInfo`. Comandos nuevos: `bindings.ts` se regenera y el mock los implementa. Revertir el change quita los comandos y los botones sin efectos en el disco.

## Impacto en docs/

- `docs/01-funcional.md`: RF-DEL-10 (desde 2.5: «Vaciar Papelera…» en el aviso y en la barra de la unidad; desglose movido / ya estaba / se liberarán; sin acceso en macOS, «Abrir la Papelera»), RF-DEL-9 y RF-EXP-5 («En Papelera» es el total de la Papelera de la unidad cuando se conoce; quitar «lo que ya estaba no se conoce hasta 2.5»), RF-DEL-4 (*Vaciar Papelera…* ya existe) y el flujo de borrado de §5 si cambia. §7: decisión «vaciar en macOS sin permiso → abrir la Papelera en Finder, sin AppleScript» (2026-11-26).
- `docs/02-arquitectura.md`: §4.5 «Vaciar Papelera» (sustituir la versión inicial por D1–D5: ubicación, `validate_trash_dir`, medir, vaciar por SO, sin AppleScript, sin evento `drives://changed`: la UI vuelve a leer), §5.1 (`get_trash_info`, `empty_trash` con `scan_id`, `open_trash`, `TrashInfo`, `EmptyTrashReport`, `EmptyTrashError`), §6 / §7 (lógica de la UI, mock y pruebas) y la fila de riesgos de «Vaciar la Papelera en macOS sin permisos».
- `docs/03-planificacion.md`: fila 2.5 con lo que cubre de verdad (y tamaño M), marcar como hecho y el siguiente paso (hito 3).
- `docs/04-diseno-ui.md`: §2.6 (`Toast` con «Vaciar Papelera…» desde 2.5; `Dialog` de vaciar), §2.9 (textos nuevos en los dos idiomas), §3 (estados nuevos del Explorador), §4 (estado del canvas, versión 27) y nota «Explorador en 2.5».
- `docs/design-hifi/`: mesas 3.59–3.63, `sources/` en la versión 27 y su tabla en `README.md`.
- `README.md` y `AGENTS.md`: `barrendero-cli trash <unidad>` y la prueba `#[ignore]` con `BARRENDERO_EMPTY_TRASH_DRIVE` en los comandos; estado del proyecto (hito 2 terminado).

### Cambios al implementar

- El módulo es `delete/trash_bin.rs`; además de lo previsto exporta `check_folder` / `FolderCheck` (para que `barrendero-cli trash` diga si se fía de la carpeta) y `TrashLocation::None` cubre también las unidades extraíbles de Windows (sin Papelera de reciclaje). Anotado en `02-arquitectura.md` §4.5.
- En el estado (`get_trash_info`), una carpeta en la que no se confía da `noTrash`; al vaciar da `notATrash`.
- `.DS_Store` no cuenta como elemento de la Papelera.
- Lo que se dice al terminar de vaciar (`trashed_bytes`, sin evento `drives://changed`) se documenta con los comandos (§5.1, tarea 3.2).
- `EmptyTrashReport` lleva también `trashedBytes` (lo movido por Barrendero que sigue en la Papelera), como los informes de borrar y deshacer.
- El mock solo tiene «lo que ya estaba» con `&trashBefore`: las mesas y capturas anteriores a 2.5 parten de una Papelera vacía y no cambian (D7).
- `Dialog` gana `iconTone="accent"` y el token `accent.icon-surface` para el candado del diálogo sin acceso (no hizo falta un componente nuevo: el desglose es un `<dl>` de la pantalla, como el del catálogo).
- «Vaciar Papelera…» de la barra de la unidad no cambia el alto de la fila de la leyenda (márgenes negativos): en el canvas la fila crece unos píxeles cuando aparece, lo que en la app sería un salto de toda la pantalla al mover algo a la Papelera. Diferencia de 1–2 px con las mesas 3.4, 3.8 y 3.61; no se reexportaron.
- Fallo encontrado por el usuario en la app real (2026-11-26): hacían falta dos clics en «Mover a la Papelera». Reproducido en la app real con clics de ratón reales sobre una imagen de disco de prueba: el WebKit del sistema contaba dos veces el alto de la `<legend>` «Cómo borrar» en la primera maquetación del diálogo modal (27 px de más); el primer clic provocaba una maquetación nueva, el diálogo encogía, el botón subía 27 px y el clic se perdía. Tocar los radios antes forzaba esa maquetación, y por eso entonces bastaba un clic. Venía de `RadioGroup` (0.3) y del diálogo de 2.3b, no de este change. Arreglo en `RadioGroup`: la leyenda flota (se maqueta como un bloque normal) y las opciones van en una caja propia; aspecto idéntico (ninguna captura cambia en macOS ni en Windows) y un solo clic en la app real. El Chromium de las pruebas y el WebKit de Playwright no tienen el fallo, así que solo se comprueba a mano.
- Al buscar ese fallo también se cambió que la Papelera se lea en segundo plano (`trashRead`, quedándose con la última lectura pedida): ni la carga del Explorador ni el borrado esperan a medir una Papelera grande; «Vaciar Papelera…» sí espera una lectura nueva, con el botón ocupado (`openingEmpty`). Pruebas en `explore.test.ts`.
