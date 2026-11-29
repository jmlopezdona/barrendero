# Proposal: harden-permanent-delete

Hito 3 · Robustez y distribución, change **3.8** de `docs/03-planificacion.md`, intercalado por decisión del usuario el 2026-11-29 tras la revisión de seguridad previa a publicar el repo. Depende de 2.3a `add-folder-deletion`, 2.4 `add-undo-delete` y 2.5 `add-empty-trash`, archivados. No depende de 3.7 `add-signed-updates`.

## Why

La revisión de seguridad del 2026-11-29 encontró que el borrado definitivo (y el vaciado de la Papelera en macOS, que usa el mismo recorrido) **puede salirse del elemento confirmado**: comprueba el tipo de cada carpeta al listar su padre, pero la abre y borra lo de dentro **por ruta** más tarde. Si entre medias una subcarpeta se sustituye por un enlace simbólico o una *junction*, se borra el destino del enlace. Es el mismo fallo que el CVE-2022-21658 de `std::fs::remove_dir_all`. Sin mala fe basta un `pnpm install` mientras se borra un `node_modules`; con mala fe, un proceso sin privilegios puede usar Barrendero elevado en Windows (o con «Acceso total al disco» en macOS) para borrar ficheros del sistema. Hay además huecos menores: la guarda comprueba una ruta y no el objeto que se borra, en Windows un nombre acabado en punto o espacio puede borrar a su vecino, y deshacer no mira si la carpeta de destino se ha convertido en un enlace. Esta app borra ficheros de usuarios (RF-DEL-3, RF-DEL-7, RF-PRT-2, RNF-6): conviene cerrarlo antes de publicar el repo.

## What Changes

- **Borrado definitivo por handles que no siguen enlaces** (`barrendero-core::delete`): el recorrido abre cada carpeta **relativa al handle de su padre** y sin seguir enlaces, la lista desde ese handle y borra cada entrada relativa a él. En macOS, `openat(O_NOFOLLOW | O_DIRECTORY)`, `fstatat(AT_SYMLINK_NOFOLLOW)`, `unlinkat` (vía `rustix`, sin `unsafe`); en Windows, `NtCreateFile` relativo al handle del padre con `FILE_OPEN_REPARSE_POINT`, lectura con `GetFileInformationByHandleEx` y borrado por handle con `FileDispositionInfoEx` (POSIX e ignorando solo lectura). Si una subcarpeta se convierte en enlace a mitad del borrado, se borra el enlace y nunca su destino. Lo mismo vale para el vaciado de la Papelera en macOS. Se sigue sin cruzar volúmenes, comparando el volumen de cada handle, y se sigue sin parar en el primer error (RF-DEL-7).
- **La guarda comprueba lo que se va a borrar**: justo antes de cada elemento, se abre sin seguir enlaces y se compara su **ubicación real según el handle** con la que se comprobó en el plan. Si alguna carpeta de encima se ha convertido en enlace (la ruta lleva ahora a otro sitio), el elemento falla con `changed` sin tocar nada. En modo Papelera se pasa al sistema esa ruta real ya comprobada.
- **Nombres acabados en punto o espacio en Windows**: el borrado definitivo los trata bien porque trabaja por handles relativos (sin la normalización de Win32). La Papelera de reciclaje no puede con ellos, así que en modo Papelera fallan con `noTrash` sin tocar nada (y la UI ya ofrece «Eliminar definitivamente lo que no cabe en la Papelera»).
- **Deshacer no restaura a través de un enlace**: si la carpeta de destino, o una de encima, es ahora un enlace o lleva a otro sitio, el elemento se queda en la Papelera con el motivo `parentGone` («su carpeta ya no existe»).
- **Escáner**: `OsDirSource::dir_volume` en Windows deja de seguir *junctions* (`symlink_metadata`), y la lectura de una carpeta abierta se separa de su apertura para que el borrado la reutilice.
- **Pruebas** que simulan el cambio a enlace en mitad del recorrido, con un sistema de ficheros falso (código puro) y con el real en directorios temporales (`tempfile`), en macOS y en Windows.

No hay cambios en la UI, los comandos IPC ni los textos: los códigos `changed`, `noTrash` y `parentGone` ya existen y se traducen.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-deletion`: se modifican «Guarda justo antes de cada elemento» (se comprueba la ubicación real del objeto, no solo la ruta), «Borrado definitivo sin salirse del elemento» (tampoco con enlaces que aparecen durante el borrado; nombres acabados en punto o espacio en Windows), «La Papelera nunca borra definitivamente» (esos nombres fallan con «sin Papelera» en Windows), «Restaurar sin sobrescribir» (no a través de un enlace) y «Vaciar solo dentro de la Papelera de la unidad» (tampoco con enlaces que aparecen durante el vaciado).

## Fuera de alcance

- Cerrar del todo la carrera en **modo Papelera**: `trashItemAtURL` e `IFileOperation` solo aceptan rutas, así que queda una ventana de microsegundos entre la comprobación del handle y la llamada al sistema. Lo movido es recuperable desde la Papelera.
- Ampliar la lista de rutas protegidas (otro macOS arrancable en `/Volumes/X/System`, `C:\Recovery`, `~/Library/Keychains`…): RF-PRT-1 es una decisión cerrada; si se quiere, irá en otro change.
- El resto de hallazgos de la revisión: la IA y los análisis guardados (3.9 `harden-ai-explain`) y la publicación del repo (3.10 `prepare-public-release`).
- Vaciar la Papelera de reciclaje en Windows: ya lo hace `SHEmptyRecycleBinW`, no el recorrido propio.

## Impact

- **Código**: `crates/barrendero-core/src/delete/` (`permanent.rs` pasa a un recorrido sobre un trait de carpetas abiertas; `mod.rs`, la comprobación de la ubicación real antes de cada elemento; `undo.rs`; `trash_bin.rs` reutiliza el recorrido) y `delete/sys/` (las primitivas sin seguir enlaces de cada SO); `crates/barrendero-core/src/scanner/sys/windows.rs` (`dir_volume`, lectura desde un handle ya abierto). `src-tauri` no cambia.
- **Dependencias**: `rustix` (feature `fs`) para macOS, ya presente en `Cargo.lock` por `tempfile`; features nuevas del crate `windows` para `NtCreateFile` (`Wdk_Foundation`, `Wdk_Storage_FileSystem`).
- **Docs**: `docs/02-arquitectura.md` §4.5 y §5 (pruebas), `docs/01-funcional.md` RF-DEL-7 y RF-PRT-2, `docs/03-planificacion.md` (fila 3.8).
- **Riesgo**: el borrado definitivo se reescribe por debajo; las pruebas existentes del borrado (`delete/tests.rs`) deben seguir pasando sin cambios en lo que comprueban.
