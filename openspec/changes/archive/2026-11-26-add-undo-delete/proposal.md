# Proposal: add-undo-delete

Hito 2 · Borrado seguro, change **2.4** de `docs/03-planificacion.md`. Depende de 2.3a `add-folder-deletion` (borrado en el núcleo, `delete_nodes`, `Tree::remove`) y de 2.3b `add-deletion-dialog` (diálogo, aviso tras borrar), ambos archivados.

## Why

Desde 2.3b, mover a la Papelera ya no se puede deshacer desde la app: el usuario tiene que ir a Finder o al Explorador de archivos, buscar cada elemento y restaurarlo, y aun así Barrendero seguiría mostrando el árbol sin ellos hasta reanalizar. RF-DEL-6 pide deshacer desde el aviso posterior, y es la red de seguridad que completa el flujo «marcar → confirmar → Papelera» antes de la versión 0.1.

## What Changes

- **Núcleo** (`barrendero-core::delete`): la Papelera de cada SO devuelve dónde quedó cada elemento (macOS ya lo da `trashItemAtURL`; en Windows se toma de `PostDeleteItem` del `IFileOperationProgressSink`) y sabe devolverlo a su sitio **sin sobrescribir nunca** lo que haya allí. Una función pura `delete::undo` comprueba cada elemento (sigue en la Papelera, su carpeta existe, su sitio está libre), lo restaura y lo vuelve a sumar al árbol.
- **Árbol**: `Tree::restore`, el inverso de `Tree::remove`: los nodos quitados siguen en la arena, así que se vuelven a enlazar en su padre y se suman a los antepasados en O(profundidad + hermanos), **sin reanalizar** (RF-DEL-4, RNF-4).
- **App** (`src-tauri`): se guarda el registro de deshacer del **último** borrado a la Papelera del análisis abierto; el informe de `delete_nodes` lleva `undoId` (o `null` si no se puede deshacer). Comando nuevo `undo_delete(scan_id, undo_id)` → `UndoReport` (por elemento: restaurado o el motivo: `occupied`, `notInTrash`, `parentGone`, `failed`), que resta lo restaurado de `trashedBytes` de la unidad. Rechaza con `UndoError` (`scanNotOpen`, `alreadyDeleting`, `nothingToUndo`). Cualquier otro cambio del árbol, cerrar el análisis o un análisis nuevo invalidan el registro.
- **UI**: el aviso «Movido a la Papelera: 108 GB» gana el botón **«Deshacer»** cuando todo se movió y el backend dio `undoId`; ese aviso **no se cierra solo** (se cierra con ✕, con otro aviso o con otro borrado). «Deshacer» pasa a ocupado, restaura, anima el icicle y las barras hacia los tamaños nuevos, vuelve a leer el espacio de la unidad y termina con «Restaurado desde la Papelera: 108 GB» o, si algo no se pudo restaurar, con un aviso de error que dice qué y por qué. Lo restaurado **no** vuelve a marcarse.
- La opción «Mover a la Papelera» del diálogo vuelve a decir «Se puede deshacer…» (como el diseño inicial, mesa 3.3).
- **Backend simulado**: deshacer en el mock, con `&undoFail=` para provocar los fallos.
- **Canvas**: alcance `2.4` de `Explorer.dc.html` y mesas nuevas (aviso con «Deshacer», deshaciendo, restaurado, deshacer con fallos, Windows); textos nuevos en español y en inglés.
- **CLI**: `barrendero-cli delete-demo --mode trash --undo` mueve a la Papelera y deshace en su carpeta temporal.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-deletion`: requisitos nuevos de deshacer en el backend (registro del último borrado a la Papelera, restaurar sin sobrescribir, volver a sumar al árbol sin reanalizar, restar de los bytes en Papelera) y en la UI («Deshacer» en el aviso, estados deshaciendo / restaurado / con fallos); se modifican «Aviso tras borrar sin fallos», «Bytes movidos a la Papelera por unidad», «Diálogo de confirmación del borrado» (texto de la opción Papelera) y «Textos del borrado en los dos idiomas».

## Fuera de alcance

- **«Vaciar Papelera…»** en el aviso, tamaño de la Papelera por unidad y su diálogo: 2.5 `add-empty-trash` (RF-DEL-10).
- Deshacer un **borrado definitivo** (imposible) o más de un borrado atrás: solo el último borrado a la Papelera del análisis abierto.
- Deshacer desde el **resultado con fallos** del diálogo: «Deshacer» solo aparece en el aviso de un borrado sin fallos (como en el canvas); lo movido sigue recuperable desde la Papelera del sistema.
- Atajo de teclado ⌘Z / Ctrl+Z para deshacer.
- Volver a marcar lo restaurado.
- Restaurar tras cerrar la app o tras reanalizar (el registro vive con el árbol del análisis abierto); detectar restauraciones hechas desde fuera (3.4 `add-fs-sync`).

## Impact

- `crates/barrendero-core/src/delete/` (`mod.rs`, nuevo `undo.rs`, `sys/macos.rs`, `sys/windows.rs`, pruebas con la Papelera falsa) y `src/tree.rs` (`Tree::restore`).
- `crates/barrendero-cli` (`delete-demo --undo`).
- `src-tauri/src/delete.rs` y `lib.rs`: registro de deshacer, comando `undo_delete`, `DeleteReport.undoId`, tipos `UndoReport` / `UndoError`; `ui/src/lib/ipc/bindings.ts` regenerado.
- UI: `ui/src/lib/ipc` (cliente Tauri y mock), `ui/src/lib/explore/` (`deletion.ts`, `state.svelte.ts`), `routes/explore/[scanId]/+page.svelte`, diccionarios `es.ts` / `en.ts`, pruebas vitest y Playwright.
- `docs/`: 01-funcional (RF-DEL-6, RF-DEL-4, RF-DEL-10), 02-arquitectura (§4.2, §4.5, §5.1), 03-planificacion, 04-diseno-ui (§2.6, §2.9, §3, §4) y `docs/design-hifi/` (canvas y capturas nuevas).
- Sin dependencias nuevas previstas (macOS: `objc2-foundation`, ya usado; Windows: crate `windows`, ya usado, quizá con una *feature* más).
