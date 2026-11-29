# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Árbol** (`crates/barrendero-core/src/tree.rs`): `Tree::remove(id)` desenlaza el nodo de sus hermanos, marca `DELETED` **solo en la raíz del subárbol quitado**, resta a los antepasados y sube `generation`. Los nodos quitados se quedan en la arena con sus ids y su contenido (`contains` sube por los padres buscando `DELETED`). `after_change` olvida las carpetas ilegibles que dejan de estar en el árbol.
- **Borrado** (`delete/`, 2.3a): `plan` → `execute` → `apply`. `TrashBin::trash(path) -> Result<Option<PathBuf>, TrashError>` ya prevé devolver dónde quedó el elemento: `SystemTrash` de macOS lo devuelve (`trashItemAtURL:resultingItemURL:error:`), el de Windows devuelve `None` y su `IFileOperationProgressSink::PostDeleteItem` ignora `psiNewlyCreated`. `delete_item` descarta esa ruta (`Ok(_)`).
- **Sesión** (`src-tauri/src/delete.rs`): `DeleteState { running, trashed: HashMap<drive, u64> }`; un borrado a la vez con el guardián `Running`; el plan con el cerrojo del análisis, el disco sin él, el árbol al final si el análisis sigue abierto (`ScanState::open_mut(scan_id)`). `DeleteReport` sin identificador.
- **UI** (2.3b): `Explorer.confirm()` devuelve el informe solo si `afterReport(report) === 'done'`; la pantalla muestra entonces el aviso con `tell()`, que cierra los de éxito a los `motion.toast.duration` (5 s). `refresh(report)` vuelve a leer resumen y unidades y salta al antepasado que siga existiendo. `Toast` ya admite acciones y `Button` tiene `loading` (ocupado sin cambiar de ancho).
- **Canvas**: `Explorer.dc.html` modela «Deshacer» en el alcance `completo` (mesa 3.4, con «Vaciar Papelera…»): restaura el árbol y «En Papelera», cierra el aviso y no vuelve a marcar nada. No modela deshaciendo, restaurado ni fallos. El alcance `2.3b` oculta «Deshacer».

## Goals / Non-Goals

**Goals:**
- Deshacer con el mismo rigor que borrar: lógica pura en el núcleo probada con una Papelera falsa en directorios temporales, `sys/` solo traduce lo que dice el SO.
- Restaurar **nunca** sobrescribe ni borra; lo que no se puede restaurar se queda en la Papelera, intacto.
- Volver a sumar al árbol en O(profundidad + hermanos), sin reanalizar (RF-DEL-4, RNF-4).
- La webview no puede pedir mover rutas arbitrarias: solo un identificador que el backend emitió.

**Non-Goals:**
- Pila de deshacer de varios pasos, rehacer, deshacer desde el resultado con fallos, ⌘Z (ver propuesta).
- Restaurar lo que se movió en un borrado parcial (su ubicación en la Papelera no es fiable) o lo que el usuario movió desde fuera.

## Decisions

### D1 · La Papelera devuelve y restaura

`TrashBin` gana `restore(&self, from: &Path, to: &Path) -> Result<(), RestoreError>`, con la promesa de **no sobrescribir** (`RestoreError::Occupied` si ya hay algo en `to`), y `trash` pasa a devolver siempre la ubicación cuando el SO la da.

- **macOS**: `NSFileManager.moveItemAtURL:toURL:error:`, que falla si el destino existe (`NSFileWriteFileExistsError`, 516) y, dentro del mismo volumen (la Papelera de un volumen está en él: `~/.Trash` o `/Volumes/X/.Trashes/<uid>`), es un renombrado atómico. Sin `unsafe`, con `objc2-foundation` como ya se usa. Se descartó `std::fs::rename`: en Unix sobrescribe un fichero o una carpeta vacía en el destino sin avisar.
- **Windows**: la ubicación sale de `psiNewlyCreated` en `PostDeleteItem` (`SIGDN_FILESYSPATH`: `C:\$Recycle.Bin\<SID>\$RXXXXXX.ext`). Restaurar es `MoveFileExW($R…, original, 0)` (sin `MOVEFILE_REPLACE_EXISTING`: falla con `ERROR_ALREADY_EXISTS` / `ERROR_FILE_EXISTS`) y, si sale bien, borrar su `$I…` hermano (los metadatos de la Papelera; si no se puede, se ignora: la Papelera no muestra un `$I` sin su `$R`). Se descartó el verbo `undelete` del espacio de nombres de la Papelera (`IContextMenu`): exige enumerar la Papelera y casar elementos por ruta original y fecha, más lento y frágil. También `IFileOperation::MoveItem` desde la ruta `$R`: no quita el `$I` y su comportamiento con un destino ocupado depende de banderas de UI.
- Códigos: `Occupied`, `NotInTrash` (`from` no existe), `ParentGone` (la carpeta de `to` no existe), `PermissionDenied`, `InUse`, `Other(String)`.
- La comprobación previa (`from` existe, `to` libre, carpeta de `to` existe) se hace en código puro antes de llamar al SO, para dar el motivo exacto; la llamada del SO sigue siendo la que garantiza que no se sobrescribe (cubre la carrera entre comprobar y mover).

### D2 · Registro de deshacer en el núcleo

`delete_item` conserva la ubicación devuelta: `TreeChange::Remove` pasa a llevar `trashed_at: Option<PathBuf>`. `delete::undo_record(&results)` construye un `UndoRecord { items: Vec<UndoItem { node, path, trashed_at, bytes }>, unreadable: Vec<NodeId> }` solo si el modo es Papelera, hay al menos un `deleted` y **todos** los `deleted` tienen ubicación (si no, `None`: no se ofrece deshacer a medias por un fallo del SO al informar). Los `gone` no entran (nada se movió). Los `partial` no entran: el registro no se crea si hay alguno (y la UI no ofrece deshacer con fallos).

`unreadable`: las carpetas ilegibles que `after_change` olvidó al quitar (la diferencia de `tree.unreadable()` antes y después de `apply`), para devolverlas al restaurar sin recorrer el subárbol.

### D3 · `delete::undo` y `Tree::restore`

`delete::undo(record, trash) -> Vec<(UndoItem, UndoOutcome)>`: por elemento, la comprobación de D1 y `trash.restore`; `UndoOutcome::Restored { bytes }` o `Failed { reason }`. Toca el disco y no el árbol, como `execute`. `delete::apply_undo(tree, record, results)` llama a `Tree::restore(node, &unreadable_of_it)` para cada restaurado.

`Tree::restore(id) -> Option<Removed>`: el inverso de `remove`. Solo para un nodo con `DELETED` propio cuyo padre está en el árbol: quita `DELETED`, lo enlaza en su sitio entre los hermanos (de mayor a menor, `link_after` + búsqueda desde el principio, O(hermanos)), suma `child_count` al padre y bytes, ficheros y carpetas a los antepasados (`add_to_ancestors`, que ya reposiciona), devuelve las ilegibles y sube `generation`. Probado como inverso exacto: `remove` + `restore` deja un árbol igual (vistas, totales, `assert_links`) salvo `generation`.

### D4 · Validez del registro: la `generation`

El registro guarda la `generation` del árbol justo tras aplicar el borrado y vive en el análisis abierto (`Open.undo: Option<(u32 id, u64 generation, UndoRecord)>` en `ScanState`), con un `undo_id` creciente por app. Se descarta al empezar otro borrado, al cerrar el análisis o al sustituirlo (va con `Open`). `undo_delete` lo rechaza con `nothingToUndo` si el id no coincide o la `generation` del árbol ya no es la guardada: así cualquier cambio futuro del árbol (`fs-sync`, 3.4) lo invalida sin acordarse de borrarlo, y `Tree::restore` nunca encuentra un padre quitado entretanto. Se descartó guardar varios registros: la UI solo ofrece el último y cada registro antiguo complica la coherencia del árbol.

### D5 · Comando `undo_delete`

`undo_delete(scan_id, undo_id) -> UndoReport`, en `src-tauri/src/delete.rs` con el mismo esquema que `delete`: marca `running` (comparte el `alreadyDeleting` con los borrados, así que deshacer y borrar nunca se solapan), toma el registro con el cerrojo del análisis (`take`, así que solo se deshace una vez), mueve **sin** el cerrojo, aplica al árbol con él si el análisis sigue abierto y resta lo restaurado de `trashed[drive]`.

```ts
type UndoReport = {
  generation: number | null;     // null: the scan was closed meanwhile
  restoredBytes: number;
  trashedBytes: number;          // what is left in the Trash for the drive (RF-DEL-9)
  items: { node: NodeId; name: string; path: string;
           outcome: { status: 'restored'; bytes: number }
                  | { status: 'failed'; reason: UndoFailure } }[];
};
type UndoFailure = { code: 'occupied' | 'notInTrash' | 'parentGone' | 'permissionDenied' | 'inUse' }
                 | { code: 'failed'; detail: string };
type UndoError = { code: 'scanNotOpen' | 'alreadyDeleting' | 'nothingToUndo' }
               | { code: 'failed'; detail: string };   // the command stopped unexpectedly, like DeleteError
```

`DeleteReport` gana `undoId: number | null`. Sin progreso: restaurar es un renombrado por elemento dentro del mismo volumen. Sin guarda de rutas protegidas al restaurar: no se borra nada, el destino es exactamente la ruta que la guarda aceptó al borrar y la webview no puede elegirla; el rechazo de protegidas se sigue probando en el camino de borrado (un rechazo no crea registro).

### D6 · UI: aviso con «Deshacer»

- `deletion.ts`: `canUndo(report)` (`mode === 'trash'`, `afterReport === 'done'`, `undoId !== null`), `afterUndo(report)` → `'done' | 'failed'`, `undoFailureRows(report, texts)` (nombre y motivo traducido) y el texto del motivo de cada `UndoFailure` y `UndoError`.
- `Explorer.undo(undoId)`: `undoing = true` (bloquea «Revisar y borrar…» y el atajo, como `deletion.step !== 'closed'`), llama al backend, y con el informe `refresh` (resumen, unidades y la vista del foco actual: los restaurados reaparecen; el foco no cambia porque solo crecen sus antepasados). El carrito no cambia.
- La pantalla: el aviso pasa a ser un objeto con `sticky` y `undoId`. `tell()` no programa el cierre de un aviso `sticky`. «Deshacer» es un `Button` `tone="inverse"` con `loading` mientras `undoing`. Al terminar: `Restaurado desde la <Papelera>: <bytes>` (éxito, se cierra solo) o el aviso de error «No se ha restaurado 1 elemento» / «No se han restaurado N elementos» con una línea por elemento (o el motivo del rechazo). Cuando el aviso con el botón desaparece y el foco estaba en él, el foco va a la selección (`focusFallback`, como el diálogo).
- Otro borrado, cerrar con ✕ u otro aviso sustituyen el aviso y con él el botón; el registro en el backend se queda hasta el siguiente borrado (inofensivo: nadie puede pedirlo sin el id).

### D7 · Backend simulado

El mock guarda, en el árbol mutable, los nodos quitados por el último borrado a la Papelera con un `undoId` y la `generation`; `undoDelete` los vuelve a enlazar y resta de `trashedBytes`. `&undoFail=occupied|notInTrash|parentGone` en la URL hace fallar el último elemento con ese código (como `Caches` en la mesa 3.57); `&undoFail=nothing` rechaza con `nothingToUndo`. `?deleteDelay=ms` también retrasa deshacer, para ver «ocupado». Las acciones quedan en `window.__barrenderoMockActions` (`undo`).

### D8 · CLI

`barrendero-cli delete-demo --mode trash --undo`: tras el borrado de demostración (en su carpeta temporal y con la Papelera real), deshace con el mismo código que la app e imprime el informe y el árbol antes y después; también provoca un «sitio ocupado» creando una carpeta con el mismo nombre antes de deshacer. Sirve para comprobar a mano en el PC con Windows que la Papelera de reciclaje no muestra el elemento restaurado.

### D9 · Canvas antes de maquetar

`Explorer.dc.html` gana el alcance `2.4` (como `2.3b`, con «Deshacer» y sin «Vaciar Papelera…») y los escenarios `deshacer` (aviso con «Deshacer»), `deshaciendo` (botón ocupado), `restaurado` (árbol y «En Papelera» de vuelta, aviso «Restaurado desde la Papelera: 108 GB») y `deshacer-fallos` (aviso de error con `Caches` en sitio ocupado), más Windows del primero. Mesas 3.54–3.58, versión 26 del canvas. La opción de la Papelera recupera «Se puede deshacer…» en el alcance `2.4`.

## Estados de UI cubiertos (04-diseno-ui §3)

Explorador: «toast con Deshacer» (sin «Vaciar Papelera», que llega con 2.5), y los nuevos «deshaciendo», «restaurado» y «deshacer con fallos». Capturas que se implementan: `docs/design-hifi/03.4-tras-papelera.png` (solo la parte de «Deshacer»; «Vaciar Papelera…» es de 2.5) y las nuevas 3.54–3.58.

## Risks / Trade-offs

- [En Windows, `psiNewlyCreated` puede llegar vacío en algunas unidades o versiones] → el informe dice `undoId: null` y el aviso se muestra sin «Deshacer» (D2); se comprueba en el PC con Windows con `delete-demo --undo` y en la app.
- [Restaurar `$R` a mano deja la Papelera de reciclaje con un `$I` huérfano si no se puede borrar] → la Papelera lo ignora; se comprueba en el PC con Windows que no aparece el elemento.
- [El usuario restaura desde Finder o el Explorador y después pulsa «Deshacer»] → `notInTrash` por elemento: no se toca nada y el árbol no lo vuelve a sumar (seguirá sin aparecer hasta reanalizar o `fs-sync`, 3.4). Se acepta.
- [Un elemento restaurado puede haber cambiado en la Papelera (otra app lo tocó)] → se vuelve a sumar con el tamaño del análisis, como el resto del árbol, que ya es una foto del pasado.
- [El aviso pegajoso tapa parte de la lista] → mismo sitio que el de 2.3b (encima de «Para borrar», abajo a la izquierda) y botón de cerrar; se comprueba en las capturas.
- [Tamaño del change: núcleo + app + UI + canvas] → dos sesiones de backend (núcleo, sys de los dos SO, comando) y una de UI y canvas; si el backend se alarga, se puede dividir como 2.3a / 2.3b (`add-undo-delete` con el backend y la UI en un segundo change).

## Migration Plan

Sin datos persistentes: el registro vive en memoria con el análisis. `DeleteReport` gana un campo (`undoId`): `bindings.ts` se regenera y el mock lo rellena. Revertir el change quita el comando y el botón sin efectos en el disco.

## Impacto en docs/

- `docs/01-funcional.md`: RF-DEL-6 (desde 2.4: solo el último borrado a la Papelera del análisis abierto, desde el aviso sin fallos; nunca sobrescribe; lo que no se restaura se queda en la Papelera con su motivo), RF-DEL-4 («sin *Deshacer* … hasta 2.4» pasa a decir que el aviso de la Papelera ofrece *Deshacer* y no se cierra solo) y RF-DEL-10 (*Deshacer* ya existe; *Vaciar Papelera…* llega con 2.5). Si se decide algo nuevo de producto al implementar (p. ej., el aviso pegajoso), se añade a §7.
- `docs/02-arquitectura.md`: §4.2 (`Tree::restore`), §4.5 (la Papelera devuelve la ubicación también en Windows, `TrashBin::restore` por SO, registro de deshacer y su validez por `generation`; sustituir la línea «Deshacer» actual, que habla de «N minutos») y §5.1 (`undo_delete(scan_id, undo_id)` → `UndoReport`, `UndoError`; `DeleteReport.undoId`).
- `docs/03-planificacion.md`: marcar 2.4 como hecho y el siguiente paso.
- `docs/04-diseno-ui.md`: §2.6 (`Toast`: «Deshacer» desde 2.4), §2.9 (textos nuevos: «Deshacer», «Restaurado desde la Papelera», motivos de deshacer; la descripción de la Papelera vuelve a «Se puede deshacer»), §3 (estados nuevos del Explorador) y §4 (estado del canvas, versión 26).
- `docs/design-hifi/`: mesas 3.54–3.58, `sources/` con la versión 26 y `README.md`.
- `README.md`: `delete-demo --undo` en los comandos.
- `AGENTS.md`: `delete-demo --undo` en la lista de comandos.

### Cambios al implementar

- `UndoError` tiene también `failed` con `detail` (el comando se detuvo por un fallo inesperado), como `DeleteError`. Anotado en `02-arquitectura.md` §5.1.
- `&undoFail=` del mock hace fallar el **último** elemento (no el primero), para que la captura coincida con la mesa 3.57 (`Caches`). Anotado en `02-arquitectura.md` §6.
- `02-arquitectura.md` §6 y §7 también cambian: la lógica de deshacer de la UI y las pruebas (`e2e/undo.test.ts`, deshacer en el mock y con la Papelera real).
- `04-diseno-ui.md` gana la nota «Explorador en 2.4» junto a la de 2.3b.
- El aviso pegajoso no se añade a `01-funcional.md` §7: queda descrito en RF-DEL-4 y RF-DEL-6.
- Sin relación con este change: la ✕ de cerrar de los avisos claros se ve muy tenue (`IconButton` no tiene tono `inverse`); ya era así en 2.3b y se deja para otro change.
