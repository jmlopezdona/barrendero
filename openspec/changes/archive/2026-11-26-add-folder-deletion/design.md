# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Árbol** (`crates/barrendero-core/src/tree.rs`): arena de `Node` de 40 bytes con hijos en lista enlazada simple ordenada de mayor a menor, `own_bytes` aparte («Otros ficheros»), `unreadable`, `generation` (siempre 0 hasta ahora) y banderas `FILE`, `UNREADABLE`, `LOSSY_NAME` en un `u8`. Invariante: un hijo tiene índice mayor que su padre. No hay ninguna operación que modifique un `Tree` terminado.
- **Protegidas** (2.1): `Protector::check` / `guard` (la guarda resuelve la carpeta real y, si no es enlace, la ruta real entera) y `ProtectedNodes` por árbol, resuelto al terminar el análisis. Por las reglas, **todo antepasado de una ruta protegida está protegido**: dentro de un nodo no protegido no puede haber nada protegido, exista o no en el disco.
- **Escáner** (1.2): `scanner::scan(root, options, sink, cancel)` analiza cualquier carpeta; `DirSource` (`scanner/sys/`) lista entradas sin seguir enlaces ni puntos de reanálisis y da el volumen de una carpeta (`dir_volume`).
- **Sesión** (`src-tauri/src/scan.rs`): `Mutex<ScanState>` con el análisis en curso (`Running`, que conoce `drive_id`) y el último terminado (`Open`: `tree`, `classifier`, `protected`). Los comandos de lectura toman el cerrojo, calculan y lo sueltan; el avance de `start_scan` va por `Channel<ScanEvent>`; los errores son códigos (`#[serde(tag = "code")]`).
- **UI**: `Backend` (`ui/src/lib/ipc/types.ts`) con dos implementaciones, `tauri.ts` y el mock (`mock.ts`, `mock-tree.ts` con `MockTree.generation = 0` fijo y `NodeStore` para fixtures y el árbol enorme). `Explorer` descarta vistas de una `generation` menor que la del resumen. `ids(cart)` da los nodos marcados.
- **Temporales y reglas reales**: en macOS el directorio temporal está en `/private/var/folders`, protegido con todo su contenido; las pruebas de la guarda usan `Protector::only` (solo en `cfg(test)`). En Windows `%TEMP%` (`AppData\Local\Temp`) no está protegido.

## Goals / Non-Goals

**Goals:**
- Un único camino de borrado en el núcleo (comprobación, guarda, sistema, resultado, árbol), probado con `cargo test` en directorios temporales, que usan igual la app y la CLI.
- Que ningún modo pueda borrar lo que no se pidió: ni una protegida, ni el destino de un enlace, ni otro volumen, ni definitivamente en modo Papelera.
- Árbol coherente tras cualquier secuencia de borrados, con vistas por debajo de 16 ms (RNF-2).
- Dejar a 2.3b un contrato IPC completo y un mock que lo simula, incluidos fallos.

**Non-Goals:**
- UI (2.3b), deshacer (2.4), tamaño y vaciado de la Papelera (2.5).
- Cancelar un borrado en curso: los elementos se tratan de uno en uno y cada uno es rápido en la Papelera; el definitivo de una carpeta enorme puede tardar y se acepta en esta versión (ver riesgos).
- El evento `tree://changed` de la arquitectura: solo hay una ventana y el informe lleva la nueva `generation`. Se reconsiderará con `fs-sync` (3.4).

## Decisions

### D1 · Quitar un nodo del árbol en O(profundidad)

`Tree::remove(id) -> Removed { bytes, files, dirs }`:

1. Desengancha `id` de la lista de hijos de su padre en O(1), con el hermano anterior de `prev_sibling` (ver «Desviación»), y resta 1 a `child_count`.
2. Resta `total_bytes`, `files` y `dirs + 1` (si es carpeta) a cada antepasado.
3. Recoloca cada antepasado que ha encogido dentro de la lista de su padre, avanzando desde donde está hasta su sitio (mayor a menor, empates por nombre, como `sort_children`); tras un injerto (D2) que lo agranda, retrocede.
4. Marca **solo `id`** con la bandera nueva `DELETED` (bit 3 del `u8`; el nodo sigue en 40 bytes). `contains(id)` pasa a ser «en rango y ni él ni un antepasado está `DELETED`»: O(profundidad), y solo lo usan las comprobaciones de las peticiones. Las vistas y los hijos nunca llegan a un nodo quitado porque ya no está enlazado.
5. Quita de `unreadable` los nodos que dejan de existir y sube `generation`.

**Alternativas**: marcar todo el subárbol `DELETED` (O(tamaño del subárbol): millones de nodos al borrar `Library`) o reconstruir el árbol (O(n)).

**Desviación (2026-11-25, medida en la tarea 2.4)**: el plan era desenganchar recorriendo los hermanos con la lista simple, pero `bench view` midió **63 ms** para quitar el último de 1 M de hermanos (objetivo < 16 ms). Se aplicó la alternativa prevista, la lista doble, pero con el hermano anterior en un vector aparte (`prev_sibling: Vec<u32>`, como `own_bytes`) en lugar de dentro de `Node`: así el nodo sigue en 40 bytes y cuesta 4 bytes por nodo, no 8 (alinear un `u32` más en `Node` lo llevaría a 48). Resultado en el MacBook: quitar ese nodo, < 0,001 ms; `bench tree` con 5 M de nodos, de 320 a 340 MB (RNF-3: < 600 MB).

Los nodos quitados se quedan en la arena como basura hasta cerrar el análisis: no se compacta, porque compactar cambiaría los `NodeId` que tiene la UI.

### D2 · Sustituir el contenido de una carpeta tras un fallo parcial

`Tree::replace_contents(id, fresh: Tree)`, donde `fresh` es el análisis de la ruta de `id` hecho con las mismas opciones (umbral de fichero grande):

- Desengancha y marca `DELETED` los hijos antiguos de `id`, y fija su `own_bytes` al de la raíz de `fresh`.
- Añade al final de la arena los nodos de `fresh` salvo su raíz, con índices traducidos (siguen siendo mayores que su padre), sus nombres al buffer compartido y sus carpetas sin permiso a `unreadable`.
- Aplica la diferencia de tamaño, ficheros y carpetas a `id` y a sus antepasados, y los recoloca como en D1.

`id` conserva su `NodeId`, así que la UI no pierde la selección. Las protegidas no se recalculan: por la invariante de las reglas (Context), nada dentro de un nodo que pasó la guarda está protegido; una prueba lo comprueba con `Protector::check` sobre los nodos injertados. El tipo (`kind`) se calcula al leer a partir de la ruta, así que también vale para los nodos nuevos.

**Alternativa**: restar lo que el borrado dice haber liberado sin reanalizar. Se descarta porque no sabría en qué subcarpetas queda lo no borrado, y la arquitectura (§4.5) ya fijaba reanalizar esa subcarpeta concreta.

### D3 · Papelera propia en `delete/sys/`, sin el crate `trash`

- **Windows**: `IFileOperation` (COM en un hilo STA propio) con `FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT | FOFX_RECYCLEONDELETE | FOFX_EARLYFAILURE` y un `IFileOperationProgressSink` cuyo `PreDeleteItem` **aborta si el elemento no se va a reciclar** (sin `TSF_DELETE_RECYCLE_IF_POSSIBLE` en las banderas): unidad sin Papelera de reciclaje, Papelera desactivada en esa unidad o elemento demasiado grande para ella. El aborto se informa como `noTrash`. Una operación por elemento, para saber qué pasó con cada uno.
- **macOS**: `NSFileManager.trashItemAtURL:resultingItemURL:error:` vía `objc2-foundation` (ya es dependencia del núcleo). Devuelve la ruta en la Papelera, que 2.4 usará para deshacer; aquí no se guarda. Un volumen sin Papelera devuelve error y no borra (`NSFeatureUnsupportedError` → `noTrash`).

**Por qué no el crate `trash`**: en Windows usa `FOF_ALLOWUNDO | FOF_NOCONFIRMATION` sin vigilar el reciclado, y en una unidad sin Papelera de reciclaje **borra definitivamente sin avisar**, lo que contradice el requisito «La Papelera nunca borra definitivamente»; en macOS su método por defecto es AppleScript a Finder (permiso de Automatización, sonido) y no devuelve la ruta resultante que necesita 2.4.

El shell de Windows no acepta rutas con el prefijo `\\?\` (las de `fs::canonicalize`): `shell_path` se lo quita (lo encontró la primera prueba en el PC con Windows). En macOS no hace falta `unsafe`: las funciones de Foundation que se usan son seguras en `objc2-foundation`. Las funciones de `sys/` solo traducen lo que dice el SO (`Result<PathBuf, TrashError>` con `NoTrash` / `InUse` / `PermissionDenied` / `Other(String)`); `delete/sys/` se añade a la lista de sitios con `#![allow(unsafe_code)]` y `// SAFETY:` en cada bloque. Para probar la lógica sin la Papelera real, el núcleo recibe un `trait TrashBin`; las pruebas usan uno falso que mueve a otra carpeta temporal o falla a voluntad, y las de la Papelera real llevan `#[ignore]` y se ejecutan a mano.

### D4 · Borrado definitivo con recorrido propio

No se usa `std::fs::remove_dir_all` porque se para en el primer error y no informa de todos (RF-DEL-7). El recorrido:

- Lista con el `DirSource` del escáner, que ya distingue enlaces, *junctions* y otros puntos de reanálisis sin seguirlos: un enlace se borra como enlace (`remove_file`, o `remove_dir` para el enlace de carpeta o la *junction* en Windows), nunca su destino.
- No entra en una carpeta de otro volumen (`dir_volume` distinto al del elemento): la deja y anota `otherVolume`.
- Borra de abajo arriba, sigue tras cada error y guarda el número de errores y los 20 primeros (ruta completa y código; al implementar se prefirió la completa a la relativa, que la UI puede mostrar o acortar).
- En Windows, antes de reintentar un fichero con `PermissionDenied`, le quita el atributo de solo lectura (`set_permissions`, sin `unsafe`): el usuario ha confirmado la carpeta entera, como hace el Explorador de archivos.
- Códigos: `inUse` (Windows `ERROR_SHARING_VIOLATION` / `ERROR_LOCK_VIOLATION`, macOS `EBUSY`), `permissionDenied`, `otherVolume`, `failed { detail }` con el mensaje del SO.

### D5 · Resultado de cada elemento a partir del disco

Tras la operación de cada elemento (Papelera o definitivo):

| Operación | Ruta en el disco | Resultado | Árbol |
|---|---|---|---|
| bien | no está | `deleted { bytes }` | `remove` |
| error | no está | `deleted { bytes }` | `remove` |
| error | está, el reanálisis mide menos | `partial { freedBytes, remainingBytes, errorCount, errors }` | `replace_contents` |
| error | está, mide lo mismo o más | `failed { reason }` | sin cambios |
| no se intentó: ya no estaba | — | `gone { bytes }` | `remove` |
| no se intentó: cambió de tipo, `noTrash`, guarda | — | `failed { reason }` | sin cambios |

`bytes` y `freedBytes` salen del árbol (total antiguo, o antiguo menos el reanalizado), no de sumar ficheros: así el informe cuadra con lo que la UI ve, también con hardlinks. El espacio libre real lo vuelve a leer la UI del SO (`list_drives`).

### D6 · Comprobación previa de toda la petición

`delete::plan(tree, protected, protector, nodes)` antes de tocar nada:

1. `empty` si no hay nodos; `noSuchNode { node }` si alguno no existe o está quitado.
2. Quita los que están dentro de otro de la petición (subir por los padres, O(n · profundidad)).
3. `protected { node, protection }` si `ProtectedNodes` lo marca (incluida la raíz) o si `Protector::guard` rechaza su ruta; `unreadableName { node }` si él o un antepasado tiene `LOSSY_NAME` (la ruta del árbol no es la real).
4. Devuelve los elementos con su ruta, su tipo y su tamaño, en el orden pedido.

Un fallo en el paso 1 o 3 rechaza la petición entera: la UI nunca debería pedirlo, así que significa que está desincronizada y lo seguro es no tocar nada. Justo antes de cada elemento se repite `guard` (TOCTOU) y se comprueba que la ruta existe y es del mismo tipo (`symlink_metadata`).

### D7 · Sesión de borrado en la app

`src-tauri/src/delete.rs` con su propio `Mutex<DeleteState>` (`running: bool`, `trashed: HashMap<String, u64>` por `drive_id`), separado de `ScanState`:

1. Marca `running` (o rechaza con `alreadyDeleting`).
2. Con `ScanState` bloqueado: `plan` sobre el `Open` del análisis (o `scanNotOpen`). `Open` gana `drive_id` y las `ScanOptions` del análisis. Suelta el cerrojo.
3. En un hilo propio (`spawn_blocking`): cada elemento, con su avance por el `Channel<DeleteProgress>` y, si hace falta, su reanálisis. **Sin el cerrojo**, así las vistas siguen respondiendo con el árbol anterior.
4. Con `ScanState` bloqueado otra vez: si el análisis sigue abierto (mismo `scan_id`), aplica `remove` / `replace_contents` en orden; si no, no aplica nada.
5. Suma a `trashed[drive_id]` lo movido a la Papelera, quita `running` y devuelve el informe.

Solo el borrado modifica el árbol y solo hay uno a la vez, así que el plan del paso 2 sigue valiendo en el paso 4 si el `scan_id` coincide. `get_tree_summary` lee `trashed` del `drive_id` del análisis. Los bytes en Papelera viven mientras la app está abierta.

### D8 · Contrato IPC

```ts
type DeleteMode = 'trash' | 'permanent';
deleteNodes(scanId: number, nodes: NodeId[], mode: DeleteMode,
            onProgress: (p: DeleteProgress) => void): Promise<DeleteReport>  // rechaza con DeleteError

DeleteProgress = { done: number; total: number; bytes: number }
DeleteError    = { code: 'scanNotOpen' | 'alreadyDeleting' | 'empty' }
               | { code: 'noSuchNode' | 'unreadableName'; node: NodeId }
               | { code: 'protected'; node: NodeId; protection: Protection }
               | { code: 'failed'; detail: string }   // añadido al implementar: el hilo del borrado se detuvo (un fallo inesperado)
DeleteReport   = { mode; generation; freedBytes; trashedBytes /* total de la unidad */; items: DeletedItem[] }
DeletedItem    = { node; name; path; outcome: Outcome }
Outcome        = { status: 'deleted' | 'gone'; bytes }
               | { status: 'partial'; freedBytes; remainingBytes; errorCount; errors: { path; reason: DeleteFailure }[] }
               | { status: 'failed'; reason: DeleteFailure }
DeleteFailure  = { code: 'noTrash' | 'changed' | 'inUse' | 'permissionDenied' | 'otherVolume' }
               | { code: 'protected'; protection: Protection } | { code: 'failed'; detail: string }
```

Todo generado con `specta` (`bindings.ts`); `TreeSummary` gana `trashedBytes`. `generation` es `null` si el análisis se cerró durante el borrado. El estado `running` se limpia con un guardián que se suelta también si el hilo entra en pánico, así un fallo no deja bloqueados los borrados siguientes. El modo no tiene valor por defecto en el backend: «Papelera por defecto» es la opción preseleccionada del diálogo (2.3b).

### D9 · Backend simulado

- `MockTree` deja de ser inmutable: `generation` sube con cada borrado y `FixtureStore` implementa `remove` (desenganchar, restar a los antepasados, reordenar). El árbol enorme de RNF-2 (`mock-huge.ts`) no borra: su `NodeStore` rechaza el borrado con un `Error` de prueba, porque solo sirve para medir la navegación.
- Los fixtures pueden llevar `deleteFails: 'inUse' | 'permissionDenied' | 'noTrash'` y `deletePartial: <bytes que quedan>` en un nodo, y `ui/fixtures/trees/edge-cases.json` gana un caso de cada; el mock rechaza protegidas, raíz y nodos quitados con los mismos códigos que el backend real (como no conoce las reglas, la protección de una protegida es siempre `itself`). Cada elemento borrado se anota en `window.__barrenderoMockActions` como `delete`, para que las pruebas e2e demuestren que nada se ha borrado.
- Avance con un retardo por elemento configurable (`?deleteDelay=ms`, 0 en vitest) para que 2.3b pueda dibujar «borrando».
- Bytes en Papelera por unidad en la sesión del mock, en el resumen y en el informe.

### D10 · Demostración en la CLI y temporales fuera de `/private`

`barrendero-cli delete-demo --mode trash|permanent` crea `barrendero-demo-XXXX` con `tempfile` (en macOS dentro de `~/Library/Caches`, porque `/private` está protegido con todo su contenido y la guarda rechazaría el directorio temporal del sistema; en Windows en `%TEMP%`), comprueba que la guarda con las **reglas reales** lo acepta (si no, se para sin borrar), lo analiza, imprime el árbol, pide borrar la raíz (rechazada por protegida), luego una carpeta, un fichero grande (umbral bajo) y una carpeta con un fichero bloqueado (macOS: subcarpeta sin escritura; Windows: fichero abierto sin compartir borrado) e imprime el informe y el árbol después. Al terminar restaura permisos y borra su directorio. En modo Papelera, lo movido queda en la Papelera con el prefijo `barrendero-demo` para comprobarlo a mano.

## Risks / Trade-offs

- [Borrar lo que no se debía es irreversible en modo definitivo] → comprobación previa + guarda por elemento + recorrido sin enlaces ni otros volúmenes, y todas las pruebas automáticas en `tempfile`; las de la Papelera real con `#[ignore]`.
- [La comprobación de reciclado de Windows depende de `PreDeleteItem`] → prueba manual en el PC con Windows con un USB sin Papelera y con la Papelera desactivada en una unidad; si `PreDeleteItem` no recibe las banderas esperadas, el modo Papelera se limita a las unidades con Papelera según `SHQueryRecycleBinW` y la tarea se marca como pendiente.
- [Un definitivo de una carpeta enorme bloquea el borrado sin poder cancelarse] → avance por elemento; cancelar queda fuera de alcance y se anota para 2.3b si en la prueba manual se nota.
- [Recolocar antepasados recorre hermanos; una carpeta de 1 M de hijos lo hace lento] → `bench view` mide `remove` en esa carpeta (objetivo < 16 ms); si no llega, lista doblemente enlazada con el coste de memoria medido en `bench tree`.
- [La arena crece con los injertos y no se compacta] → solo crece con fallos parciales, que reanalizan lo poco que queda; se libera al cerrar el análisis.
- [Reanalizar tras un fallo de Papelera en Windows podría encontrar una carpeta movida a medias] → el reanálisis mide lo que queda y lo da como parcial: el árbol coincide con el disco.

## Impacto en docs/

- `docs/03-planificacion.md`: 2.3 se divide en **2.3a `add-folder-deletion`** (este change) y **2.3b `add-deletion-dialog`** (UI) por decisión del usuario; tabla del hito 2 y «Siguiente paso».
- `docs/02-arquitectura.md`: §4.2 (bandera `DELETED`, `remove` y `replace_contents`, `contains` en O(profundidad), `generation`); §4.5 `delete` (plan, guarda por elemento, Papelera propia en `delete/sys/` y por qué no el crate `trash`, recorrido definitivo, tabla de resultados, bytes en Papelera en la sesión); §5.1 IPC (`delete_nodes` con su firma real, `TreeSummary.trashedBytes`, sin `tree://changed` por ahora); árbol de directorios y regla de `unsafe` (`delete/sys/`); tabla de pruebas (núcleo, propiedades tras borrados, app, `bench view` con `remove`).
- `docs/01-funcional.md`: RF-DEL-3/4/7/9 anotan qué llega con 2.3a y qué con 2.3b; RF-DEL-7 precisa que tras un fallo se reanaliza solo lo que queda del elemento; nota de que el modo Papelera nunca borra definitivamente (sin Papelera, falla).
- `docs/04-diseno-ui.md`: solo dos referencias al número del change, que con la división pasa a ser 2.3b (el contenido del `Dialog` y la lista de changes de pantalla); el diseño no cambia. `docs/design-hifi/`: **ninguno**, este change no cambia nada visible; los estados «borrando» y «borrado parcial» se diseñan en 2.3b.
- Fuera de `docs/`: `AGENTS.md` (`delete/sys/` permite `unsafe`; comandos `delete-demo` y de las pruebas `#[ignore]` de la Papelera), `README.md` (comando nuevo y estado del hito 2), `ui/fixtures/README.md` (`deleteFails` y `deletePartial`) y el comentario de `unsafe_code` en `Cargo.toml`.
- Al implementar también cambió `docs/02-arquitectura.md` §4.2 por la desviación de D1 (`prev_sibling`, memoria de 320 a 340 MB con 5 M de nodos).

## Open Questions

- Texto exacto de los errores parciales en la UI y cuántos mostrar: lo decide 2.3b con los 20 primeros que da el informe.
