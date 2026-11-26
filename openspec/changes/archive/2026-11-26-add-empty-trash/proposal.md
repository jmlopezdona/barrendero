# Proposal: add-empty-trash

Hito 2 · Borrado seguro, change **2.5** de `docs/03-planificacion.md`, el último del hito antes de la versión 0.1. Depende de 2.3a `add-folder-deletion` (Papelera del núcleo, `DeleteState` con los bytes movidos por unidad), 2.3b `add-deletion-dialog` (diálogo, aviso tras borrar, segmento «En Papelera») y 2.4 `add-undo-delete` (aviso con «Deshacer» que no se cierra solo), los tres archivados.

## Why

Mover a la Papelera no libera espacio: hasta que se vacía, lo movido sigue ocupando el disco, y hoy el usuario tiene que salir de Barrendero para vaciarla sin saber cuánto había ya en ella. RF-DEL-10 pide vaciar la Papelera de la unidad desde el aviso tras borrar, con confirmación y con el tamaño **total** de esa Papelera (no solo lo movido por Barrendero), y RF-EXP-5 / RF-DEL-9 dejaron pendiente para este change que «En Papelera» incluya lo que ya estaba. Con esto el flujo «marcar → Papelera → vaciar → espacio libre» queda completo.

## What Changes

- **Núcleo** (`barrendero-core`, módulo nuevo `delete::trash_bin` o similar): saber **dónde está la Papelera de una unidad** y **medirla**, y **vaciarla** sin salirse de ella.
  - macOS: `~/.Trash` para el volumen de arranque y `<montaje>/.Trashes/<uid>` para los demás; se mide con el motor de análisis (tamaño en disco, sin cruzar volúmenes ni seguir enlaces) y se vacía borrando **solo el contenido** de esa carpeta, comprobada antes (carpeta real, no enlace, en el mismo volumen que la unidad, del usuario). `~/.Trash` está protegida por TCC: sin «Acceso total al disco» no se puede leer, y el núcleo lo dice con un código (`noAccess`) en lugar de adivinar.
  - Windows: `SHQueryRecycleBinW` (tamaño y número de elementos) y `SHEmptyRecycleBinW` sin confirmación ni interfaz del sistema, por unidad; sin Papelera de reciclaje en la unidad, `noTrash`.
  - Lo vaciado no se puede deshacer y **nunca** borra fuera de la Papelera de esa unidad: la ruta la calcula el backend a partir de la unidad, la UI no la elige.
- **App** (`src-tauri`): comandos nuevos `get_trash_info(drive_id)` → `TrashInfo` (estado `available` con total y elementos, `noAccess` o `noTrash`, y lo movido por Barrendero en la sesión) y `empty_trash(drive_id, scan_id?)` → `EmptyTrashReport` (liberado, lo que queda y los primeros errores), con `EmptyTrashError` (`notADrive`, `noTrash`, `noAccess`, `alreadyDeleting`, `failed`). Vaciar cuenta como un borrado (nunca a la vez que otro o que deshacer), pone a cero lo movido por Barrendero en esa unidad, invalida el registro de deshacer y, si el análisis abierto contiene la carpeta de la Papelera, la actualiza **sin reanalizar el disco** (solo se vuelve a leer esa carpeta, como en un borrado parcial).
- **UI** (mesas 3.4, 3.5 y 3.8 ya validadas, más las nuevas):
  - «En Papelera» de la barra de la unidad pasa a ser el **total** de su Papelera cuando se conoce (si no, lo movido por Barrendero, como hasta ahora).
  - «Vaciar Papelera…» en el aviso tras mover a la Papelera (junto a «Deshacer») y en la barra de la unidad, solo si hay algo en la Papelera o no se puede saber.
  - Diálogo «¿Vaciar la Papelera de <unidad>?»: «Movido ahora con Barrendero», «Ya estaba en la Papelera», «Se liberarán», foco en «Cancelar» y «Vaciar Papelera» en `danger`; estado «vaciando» bloqueado; aviso «Papelera vaciada: <bytes> liberados · Ahora tienes <libre> libres»; aviso de error si algo no se pudo vaciar.
  - macOS sin «Acceso total al disco»: el diálogo explica que Barrendero no puede ver ni vaciar esa Papelera y ofrece **«Abrir la Papelera»** en Finder para vaciarla allí (decisión del usuario: sin AppleScript ni permiso de Automatización). Comando `open_trash(drive_id)`.
  - «Papelera» / «Papelera de reciclaje» según el SO, textos en español y en inglés.
- **Backend simulado**: Papelera por unidad con lo que «ya estaba» y `&trash=noAccess|noTrash|fail|partial` para los estados.
- **Canvas**: alcance `2.5` y mesas nuevas (vaciando, vaciada, con fallos, sin acceso en macOS, diálogo en Windows).
- **CLI**: `barrendero-cli trash <unidad>`, solo lectura (dónde está la Papelera, su tamaño o por qué no se sabe).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-deletion`: requisitos nuevos de la Papelera de una unidad (ubicación, tamaño, sin acceso, sin Papelera), vaciar en el backend (solo dentro de la Papelera, no se solapa, invalida deshacer, pone a cero lo movido, actualiza el árbol sin reanalizar) y en la UI (entradas, diálogo, vaciando, vaciada, con fallos, sin acceso); se modifican «Aviso tras borrar sin fallos», «"Deshacer" en el aviso», «Bytes movidos a la Papelera por unidad», «Espacio libre tras borrar» y «Textos del borrado en los dos idiomas».
- `folder-explorer`: «Barra de espacio de la unidad» pasa a mostrar el total de la Papelera de la unidad (y el botón «Vaciar Papelera…»).
- `design-system`: requisito nuevo del icono del diálogo en caja de peligro o de acento según borre o no (añadido al implementar: el diálogo sin acceso no borra nada).

## Fuera de alcance

- Vaciar **todas** las papeleras a la vez o vaciar vía Finder con AppleScript (descartado: vacía todas las unidades y pide permiso de Automatización).
- El **aviso y la guía de permisos** («Acceso total al disco», abrir Ajustes, relanzar): 3.2 `add-permissions-onboarding`. Aquí solo se detecta `noAccess` y se ofrece abrir la Papelera en Finder.
- Ver o restaurar elementos sueltos de la Papelera, o vaciar solo lo movido por Barrendero.
- Recordar lo movido entre sesiones (vive en memoria mientras la app está abierta) y detectar cambios externos de la Papelera mientras se mira (3.4 `add-fs-sync`); se vuelve a leer al abrir el Explorador, tras cada borrado, deshacer o vaciado, y al abrir el diálogo.
- Papeleras de unidades de red.

## Impact

- `crates/barrendero-core/src/delete/` (Papelera de una unidad y vaciado en código puro con una Papelera falsa en `tempfile`; `delete/sys/macos.rs` con `getuid` y `delete/sys/windows.rs` con `SHQueryRecycleBinW` / `SHEmptyRecycleBinW`, cada `unsafe` con su `// SAFETY:`); quizá una *feature* más del crate `windows`.
- `crates/barrendero-cli` (`trash <unidad>`).
- `src-tauri/src/delete.rs` y `lib.rs`: `get_trash_info`, `empty_trash`, `open_trash`, tipos `TrashInfo`, `EmptyTrashReport`, `EmptyTrashError`; `ui/src/lib/ipc/bindings.ts` regenerado.
- UI: `ui/src/lib/ipc` (cliente Tauri y mock), `ui/src/lib/explore/` (lógica pura del vaciado y estado), `routes/explore/[scanId]/+page.svelte`, diccionarios `es.ts` / `en.ts`, pruebas vitest y Playwright (`ui/e2e/empty-trash.test.ts`).
- `docs/`: 01-funcional (RF-DEL-10, RF-DEL-9, RF-DEL-4, RF-EXP-5, flujo de borrado), 02-arquitectura (§4.5 «Vaciar Papelera», §5.1 comandos, riesgos), 03-planificacion, 04-diseno-ui (§2.6, §2.9, §3, §4) y `docs/design-hifi/`.
- Tamaño: la fila dice S, pero con dos SO, el árbol y el diálogo es más bien **M**; cabe en ~3 sesiones sin dividirlo (si se alarga, el corte natural es núcleo + comandos + CLI primero y UI después).
