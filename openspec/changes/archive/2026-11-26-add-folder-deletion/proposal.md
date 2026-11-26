## Why

Barrendero ya enseña qué ocupa el disco y deja marcar lo que se quiere borrar (2.2), pero todavía no borra nada: «Revisar y borrar…» está deshabilitado. Antes de que la UI pueda confirmar un borrado (2.3b), el backend necesita borrar de forma segura, en la Papelera o definitivamente, con la guarda de rutas protegidas siempre delante, y reflejar el resultado en el árbol sin volver a analizar el disco.

Hito 2, change **2.3a** de `docs/03-planificacion.md`. El 2.3 `add-folder-deletion` (tamaño L) se divide por decisión del usuario, como se hizo con 1.4a / 1.4b: este change hace el núcleo, el comando IPC, el backend simulado y una demostración en la CLI; **2.3b `add-deletion-dialog`** hará el diálogo, los estados «borrando» y «borrado parcial» del canvas, la animación de recálculo, el aviso posterior y el segmento «En Papelera». Depende de 2.1 `add-protected-paths` (guarda `Protector::guard`, `ProtectedNodes`) y de 2.2 `add-deletion-cart` (los `ids(cart)` que recibirá el comando), ambos archivados.

Requisitos que cubre (parte de backend): **RF-DEL-3** (los dos modos, Papelera y definitivo, como elección explícita), **RF-DEL-4** (restar a los antepasados sin reanalizar), **RF-DEL-7** (fallos parciales: qué no se borró, y recalcular solo con lo realmente borrado), **RF-DEL-9** (contabilidad de lo movido a la Papelera por unidad, que la UI mostrará como segmento), **RF-PRT-2** (la guarda se llama antes de cada borrado). Respeta RNF-2 (las vistas siguen por debajo de 16 ms tras borrar) y RNF-8 (macOS y Windows 11).

## What Changes

- **Árbol** (`barrendero-core::tree`): quitar un nodo y su subárbol restando su tamaño, ficheros y carpetas a todos los antepasados en O(profundidad) y recolocando cada antepasado entre sus hermanos para que sigan de mayor a menor; sustituir el contenido de una carpeta por el de un análisis nuevo de esa carpeta (para los borrados parciales); `generation` sube con cada cambio; un nodo quitado deja de existir para vistas, hijos y detalle (`noSuchNode`).
- **Módulo `delete`** nuevo en el núcleo:
  - Plan de borrado: comprueba **todas** las rutas antes de tocar nada (nodo existente, sin nombre con pérdida, no protegido por `ProtectedNodes` ni por `Protector::guard`) y rechaza la petición entera si una falla; quita las peticiones que ya están dentro de otra.
  - **Papelera**: en macOS `NSFileManager.trashItem` y en Windows `IFileOperation` con reciclado, que **nunca** borra definitivamente: si la unidad no tiene Papelera, ese elemento falla con `noTrash` sin tocarlo. Enlaces con el SO en `delete/sys/` (único sitio nuevo con `unsafe`).
  - **Definitivo**: recorrido propio que borra todo lo que puede sin seguir enlaces ni *junctions*, sin cruzar a otro volumen, y sigue tras un fallo para informar de todos.
  - Resultado por elemento: borrado, ya no estaba, parcial (con lo liberado, lo que queda y los primeros errores con su código) o fallido. Tras un fallo, si la ruta sigue en el disco se reanaliza **solo esa carpeta** y se injerta en el árbol.
  - Guarda repetida justo antes de cada elemento.
- **Capa de app** (`src-tauri`): comando `delete_nodes(scan_id, nodes, mode, on_progress)` → `DeleteReport`, un borrado a la vez, con avance por `Channel`; errores como códigos (`DeleteError`, `DeleteFailure`); bytes movidos a la Papelera por unidad en memoria de la sesión, en `DeleteReport` y en `TreeSummary` (`trashedBytes`). El sistema de ficheros se toca fuera del cerrojo del análisis, así las vistas siguen respondiendo mientras se borra.
- **Backend simulado y tipos** (`ui/src/lib/ipc`): `deleteNodes` en `Backend`, en el mock (árbol mutable, generación que sube, fallos simulados desde los fixtures) y en `tauri.ts`; bindings regenerados. **Sin cambios visibles en la UI**: «Revisar y borrar…» sigue deshabilitado hasta 2.3b.
- **CLI**: `barrendero-cli delete-demo --mode trash|permanent` crea un árbol en un directorio temporal, lo analiza y lo borra con el mismo código que la app (incluido un fallo parcial), para comprobar a mano en las dos máquinas sin tocar nada del usuario.
- **Docs**: planificación dividida en 2.3a / 2.3b; arquitectura (§4.2, §4.5, IPC, pruebas, `unsafe` en `delete/sys/`); `AGENTS.md` y `README.md` (comando nuevo y directorio con `unsafe`).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-deletion`: se añaden los requisitos del borrado en el backend (modos Papelera y definitivo, comprobación previa y guarda, restar sin reanalizar, fallos parciales, contabilidad de la Papelera, un borrado a la vez y avance). El requisito «Marcar no borra» se mantiene: «Revisar y borrar…» sigue deshabilitado hasta 2.3b.
- `folder-explorer`: el resumen del árbol incluye también los bytes movidos a la Papelera desde la unidad analizada.

## Impact

- **Código**: `crates/barrendero-core/src/tree.rs`, nuevo `crates/barrendero-core/src/delete/` (con `sys/` para macOS y Windows), `src-tauri/src/lib.rs` y un módulo nuevo `src-tauri/src/delete.rs`, `crates/barrendero-cli`, `ui/src/lib/ipc/` (`types.ts`, `mock.ts`, `mock-tree.ts`, `tauri.ts`, `bindings.ts` generado), `ui/fixtures/trees/`.
- **Dependencias**: `objc2-foundation` gana las funciones de `NSFileManager` / `NSURL` / `NSError`; `windows` gana `Win32_UI_Shell`, `Win32_System_Com` y afines. No se añade el crate `trash` (ver design D3).
- **IPC**: comando nuevo `delete_nodes`; `TreeSummary` gana `trashedBytes`. El evento `tree://changed` no se añade (el informe lleva la nueva `generation`).
- **Seguridad**: es el primer código que borra. Todas las pruebas que borran lo hacen dentro de directorios `tempfile`; las de la Papelera real se marcan `#[ignore]` y se ejecutan a mano.

## Fuera de alcance

- Toda la UI del borrado: diálogo de confirmación, estados «borrando» y «borrado parcial» (canvas), animación del recálculo, aviso posterior, segmento «En Papelera» en la barra, saltar al antepasado si se borra el foco o la selección (RF-DEL-5) y habilitar «Revisar y borrar…» → **2.3b `add-deletion-dialog`**.
- Deshacer un borrado a la Papelera (RF-DEL-6) → 2.4 `add-undo-delete` (este change ya obtiene la ruta resultante en la Papelera, pero no la usa).
- Tamaño total de la Papelera y vaciarla (RF-DEL-10) → 2.5 `add-empty-trash`.
- Cancelar un borrado en curso.
- Conservar los bytes en Papelera entre sesiones de la app (no hay caché hasta 3.3).
- Borrar desde Sugerencias (RF-SUG-3) → hito 4.
