# Design: add-folder-rescan

## Context

Motivación en `proposal.md` (Why). Lo que ya existe y condiciona el enfoque:

- **Injertar una carpeta ya funciona.** `Tree::replace_contents(id, &fresh)` (`crates/barrendero-core/src/tree.rs:495`) sustituye el contenido de una carpeta por un análisis nuevo de su ruta y ajusta los antepasados en O(profundidad). Lo usan el borrado parcial (`delete::apply`) y el vaciado de la Papelera (`refresh_trash_folder` en `src-tauri/src/delete.rs`), que hoy analiza **de forma síncrona y sin avance** dentro del comando, porque la carpeta de la Papelera suele ser pequeña.
- **Huecos de `replace_contents` que este change destapa:**
  - si la carpeta estaba marcada como sin permiso y ahora se lee, sigue marcada: solo **añade** la marca, nunca la quita;
  - los nodos nuevos reciben índices nuevos al final de la arena y `ProtectedNodes` (`protected/nodes.rs`) se resolvió una vez, al abrir el análisis. Una ruta protegida dentro de lo injertado pierde el candado en la UI (el backend la sigue rechazando: `Protector::guard` comprueba la ruta en cada borrado). Afecta ya al borrado parcial y al vaciado, aunque allí casi nunca hay protegidas dentro.
- **Exclusión entre cambios del árbol.** `DeleteState.running` (`src-tauri/src/delete.rs`) impide que coincidan borrado, deshacer y vaciado (`alreadyDeleting`). El «Deshacer» pendiente guarda la `generation` del árbol y caduca solo si cambia (`nothingToUndo`).
- **Guardado.** `ScanState::save` codifica bajo el candado y escribe en un hilo (3.3). La cabecera `SavedMeta` (`cache/format.rs`) va en `postcard`, que no se describe a sí mismo: añadir un campo rompe la lectura de los ficheros existentes. `FORMAT_VERSION = 1` y cualquier otra versión se trata como «Sin analizar».
- **Espacio de la unidad.** `drives::list_drives()` da `DriveSpace { total, used, available }` por unidad; puede faltar (`space: None`, «No responde»).
- **UI.** El Explorador (`ui/src/routes/explore/[scanId]/+page.svelte`) ya tiene el menú contextual (`menuItems`, `act`), la tarjeta de selección, `Banner`, `Dialog` con modo bloqueado (2.3b), `ProgressBar` y `Toast`. Ya consulta los permisos al montarse y al volver a la ventana (3.3b), y vuelve a pedir resumen, vista, sugerencias y Papelera cuando cambia la `generation` tras un borrado.

## Goals / Non-Goals

**Goals:**
- Reanalizar una carpeta con la misma pieza que el borrado parcial (`scanner::scan` + `replace_contents`), pero asíncrona, con avance y cancelable.
- Que el árbol injertado sea indistinguible de uno analizado de cero en lo que se ve: tamaños, sin permiso y protegidas.
- Detectar el desfase con una comparación barata (un `statfs` / `GetDiskFreeSpaceEx`) y sin falsos positivos por las operaciones de la propia app.
- Abrir los análisis guardados de 3.3 sin perderlos.

**Non-Goals:**
- Compactar la arena tras injertar.
- Explorar o marcar mientras se reanaliza.
- Localizar dónde ha cambiado el disco.

## Decisions

### D1 · Núcleo: injerto completo

- **`replace_contents`** quita la marca de sin permiso (y su motivo) de la carpeta cuando la raíz de `fresh` sí se pudo leer. La quita también de `self.unreadable`. El borrado parcial y el vaciado ganan el arreglo sin cambiar su comportamiento visible: allí la carpeta ya se leía.
- **`ProtectedNodes::resolve`** se vuelve a ejecutar sobre el árbol entero tras cada injerto, en la app (`rescan`, `delete::apply` con `Replace` y `refresh_trash_folder`). Solo baja por las ramas que nombran las reglas, así que cuesta lo mismo que al abrir el análisis (milisegundos con 5 M de nodos, medido en 2.1).
  - *Alternativa descartada*: resolver solo el subárbol injertado. Exige exponer el recorrido parcial del trie y no ahorra nada medible.
- **Carpeta que ya no está**: `scanner::scan` sobre una ruta inexistente da `NotFound`. El núcleo lo traduce a `Tree::remove(id)`, como el `gone` de un borrado. Si la ruta existe pero no es una carpeta (fichero o enlace), el reanálisis se rechaza con `notAFolder` sin tocar nada: quitarla del árbol escondería un fichero que ocupa espacio.
- **Función pura** `fs_sync::rescan_outcome(tree, id, scan_result) -> RescanChange` en un módulo nuevo `crates/barrendero-core/src/fs_sync.rs` (`Replace(Tree)` / `Gone` / `NotAFolder`), probada con árboles sintéticos y directorios temporales. Evita repetir en `src-tauri` la lógica de `delete_item`.

### D2 · Comando `rescan_folder` asíncrono, con avance y cancelación

```text
rescan_folder(scanId, node, onProgress: Channel<RescanProgress>) -> Result<RescanReport, RescanError>
cancel_rescan(scanId)
RescanProgress { files, dirs, bytes }                   // cada ≥ 250 ms, del ProgressSink del escáner
RescanReport   { generation, beforeBytes, afterBytes, gone }
RescanError    = scanNotOpen | noSuchNode | notAFolder | busy | cancelled | failed { detail }
```

- **Ejecución.** En `spawn_blocking`, como `delete_nodes`:
  1. bajo el candado de `ScanState`, comprobar el nodo y copiar la ruta y las opciones;
  2. tomar `DeleteState.running`: si ya está tomado, `busy`. Mientras dura, borrar, deshacer y vaciar devuelven su `alreadyDeleting` de siempre;
  3. analizar **sin** el candado, para que las vistas sigan respondiendo y la UI pueda pintar el diálogo;
  4. volver a tomar el candado, comprobar que el análisis sigue abierto (si no, `scanNotOpen` y se descarta el resultado), injertar, resolver las protegidas, ajustar el usado esperado (D4) y guardar (`ScanState::save`).
- **Cancelación.** Un `AtomicBool` en el estado de la app, que `cancel_rescan` activa. Un análisis cancelado se descarta entero: injertar un árbol parcial dejaría la carpeta más pequeña de lo que es.
  - *Alternativa descartada*: injertar lo parcial con la marca de incompleto. El árbol no tiene «incompleto» por carpeta, solo para el análisis entero.
- **Nombre del estado.** `DeleteState.running` pasa a significar «el árbol se está cambiando». Se documenta en el campo; renombrarlo tocaría todos los códigos `alreadyDeleting` de la UI sin ganar nada.
- *Alternativa descartada*: reutilizar `start_scan` con una ruta. Sustituye el análisis abierto (`ScanState::begin` libera `last`) y llevaría a Analizando.

### D3 · Formato del análisis guardado, versión 2

- `FORMAT_VERSION = 2`. `SavedMeta` gana `expected_used: Option<u64>` al final.
- Leer acepta 1 y 2: con la 1 se decodifica la cabecera antigua (`SavedMetaV1`, la estructura actual renombrada) y se convierte con `expected_used: None`. El cuerpo no cambia entre versiones.
- Escribir siempre usa la 2, así que el primer guardado tras abrir un fichero de la 1 lo migra, con `None`.
- `read_meta` (la lista de Unidades) lee las dos.
- *Alternativa descartada*: seguir en la versión 1 y añadir bytes tras la cabecera dentro de su longitud. Funciona, pero esconde un cambio de formato sin que la versión lo diga.

### D4 · Usado esperado y desfase

**Dónde vive.** `Open` gana `expected_used: Option<u64>`. Se fija así:

| Momento | Usado esperado |
|---|---|
| Fin de un análisis (completo o parcial) | `space.used` de la unidad leído al terminar; `None` si no responde |
| Abrir un análisis guardado | el de su cabecera |
| Borrado definitivo | menos los bytes de los elementos borrados del todo, según el árbol |
| Borrado a la Papelera, deshacer | sin cambios: la Papelera está en el mismo volumen |
| Vaciar la Papelera | menos `freed_bytes` |
| Volver a analizar una carpeta | más `afterBytes − beforeBytes` (puede ser negativo) |

Las cuentas son con saturación, sin bajar de 0.

**Cálculo puro.** `fs_sync::drift(expected, space) -> Drift { Unknown | Current { delta } | Stale { delta } }`, con el umbral `max(1 GB, total / 100)` en bytes decimales y la comparación `|delta| ≥ umbral`. Se prueba con tablas. `delta` es con signo: `used − expected`.

**Comando.** `get_scan_drift(scanId) -> Result<ScanDrift, TreeError>`:
- lee `list_drives()` y busca la unidad del análisis por `drive_id`;
- devuelve `{ state: 'unknown' | 'current' | 'stale', deltaBytes }`, con `deltaBytes` como `Number` con signo;
- sin unidad o sin espacio, `unknown`.

Es una llamada barata: una lectura de la tabla de montaje y un `statfs` por unidad, la misma que hace Unidades.

**Por qué no comparar el total del árbol con el usado del SO.** Nunca coinciden: instantáneas de APFS, purgable, metadatos, carpetas sin permiso. RF-SYN-2 ya lo descarta. Se compara el SO consigo mismo en dos momentos.

**Umbral.** 1 GB absorbe el ruido de swap, cachés y registros en un uso normal; el 1 % escala con discos grandes, donde las instantáneas locales de Time Machine mueven varios GB. Queda como constante del núcleo; un ajuste en Ajustes está fuera de alcance.

### D5 · UI del Explorador

**Acción.** `menuItems` gana `{ id: 'rescan', label: t.explore.menu.rescanFolder, icon: RefreshCw }` solo si el objetivo es una carpeta y no es la raíz, y no es «Otros ficheros». El treemap comparte el menú, así que lo hereda.

La tarjeta de selección gana, para los mismos casos, un `Button` fantasma denso con el mismo icono y texto, al pie de la tarjeta. Su sitio exacto lo decide el canvas.

**Lógica pura en `lib/explore/rescan.ts`:**
- `rescanResult(report, dict, lang)`: título y detalle del aviso;
- `pruneCart(cart, rescanned, chainOf)`: quita las marcas de dentro de la carpeta;
- `focusAfterRescan(focusChain, rescanned)`: decide adónde salta el foco.

Se prueba con vitest. Las marcas se reconocen como «de dentro» por la cadena de antepasados que ya guarda cada marca (`MarkTarget.chain`), sin IPC.

**Diálogo de avance.** `Dialog` modal de tamaño `sm`, bloqueado como el de «borrando» de 2.3b, pero con «Cancelar» como única acción y Esc que cancela. Contiene:
- el título «Volviendo a analizar «Library»»;
- la ruta en mono;
- `ProgressBar` indeterminada;
- «12 480 ficheros · 3,1 GB» en vivo, con `aria-live="polite"` y a 1 Hz como mucho para el lector de pantalla.

Si el reanálisis termina en menos de 300 ms (`motion` nuevo en tokens si no hay uno parecido), el diálogo no llega a pintarse, para que una carpeta pequeña no parpadee.

**Resultado.** `Toast`:
- éxito: «Carpeta actualizada: «node_modules»», con «Antes 1,8 GB · ahora 0 B»;
- carpeta desaparecida: aviso informativo «Ya no estaba: «viejo»» y «Se ha quitado del análisis»;
- error: `busy`, `notAFolder`, `failed`, con su texto.

Después el Explorador hace lo mismo que tras un borrado: con la `generation` nueva vuelve a pedir resumen, vista, hijos, sugerencias, Papelera y avisos. También quita las marcas, mueve el foco y anuncia.

**Desfase.** El Explorador llama a `getScanDrift` al montarse, en el mismo manejador de `focus` / `visibilitychange` que ya consulta los permisos y con cada `drives://changed`. Ese evento lo emite el sondeo de unidades que existe desde 1.1 (cada 5 s, solo si cambia la lista o el espacio): no añade lecturas del disco, porque solo consulta los contadores del volumen (`getfsstat(MNT_NOWAIT)` y las propiedades del volumen en macOS, `GetDiskFreeSpaceExW` en Windows), y así el aviso aparece también con la ventana en primer plano (decisión del usuario). Con `stale` y sin cerrar en esta apertura, pinta un `Banner` de aviso entre la cabecera y la barra de la unidad:
- título «El disco ha cambiado desde el análisis»;
- texto «12,4 GB más en uso» o «8 GB menos en uso»;
- acción «Reanalizar», la misma función `rescan()` de la cabecera;
- un `IconButton` «Cerrar».

`Banner` no tiene botón de cerrar hoy: se le añade una propiedad opcional `onclose` con su etiqueta, se registra en `/catalog` y se prueba en `components.dev.test.ts`. El estado «cerrado» vive en la pantalla y se pierde al salir.

**Textos.** Van a `t.explore.rescan.*` y `t.explore.drift.*` en `es.ts` / `en.ts`. Glosario: «Volver a analizar esta carpeta» / «Rescan this folder», que se distingue de «Reanalizar» / «Rescan» de la unidad.

**Mock.**
- `rescanFolder` y `cancelRescan` sobre `MockTree`, reutilizando su `replace`/`remove` de borrado:
  - por defecto, la carpeta encoge a un 10 %;
  - `&rescan=grow|gone|notAFolder|busy|fail` cambia el resultado;
  - `&rescanDelay=<ms>` deja ver el diálogo.
- `getScanDrift`: `current` por defecto; `&drift=more|less|unknown`.

### D6 · Canvas

Las mesas nuevas del Explorador (alcance `3.4`, sobre `Explorer.dc.html` con escenarios y envoltorios `Explorer*.dc.html` nuevos):

| Mesa | Contenido |
|---|---|
| 3.82 | Menú contextual de una carpeta con «Volver a analizar esta carpeta» (macOS) |
| 3.83 | Tarjeta de selección con la acción |
| 3.84 | Diálogo «Volviendo a analizar…» con avance |
| 3.85 | Aviso de carpeta actualizada |
| 3.86 | Aviso de carpeta que ya no estaba |
| 3.87 | Aviso de desfase bajo la cabecera (macOS, «12,4 GB más en uso») |
| 3.88 | Aviso de desfase en Windows 11 («8 GB menos en uso») |

Mesas de control, que deben salir idénticas: `03-explorador.png` y `03.74-selector.png`. Se cierran y las valida el usuario antes de implementar la UI (`04-diseno-ui.md` §5).

Estados cubiertos (`04-diseno-ui.md` §3):
- Explorador con y sin desfase, y el aviso cerrado;
- reanálisis en curso, cancelado, terminado, carpeta desaparecida y rechazado (`busy`, `notAFolder`) o fallido.

## Risks / Trade-offs

- **[La arena crece con cada injerto]** Los nodos sustituidos quedan marcados como borrados. Reanalizar `~` (1 M de nodos) diez veces deja 10 M de nodos muertos. → Se acepta: es un uso raro y reabrir el análisis compacta, porque el guardado solo escribe lo vivo. Una prueba mide la memoria tras 3 reanálisis de un árbol de 1 M para dejar el número anotado. Compactar queda fuera de alcance.
- **[Falsos positivos del desfase]** El usado del SO se mueve por instantáneas, swap, cachés del sistema o actualizaciones. → El umbral relativo y «Cerrar». El aviso no bloquea nada y el borrado ya es seguro con datos viejos (`changed`, `gone`, guarda de protegidas).
- **[Usado esperado aproximado]** El tamaño del árbol es en disco (con hardlinks una vez), `SHQueryRecycleBinW` da el tamaño lógico y APFS comparte bloques entre clones. Los ajustes de D4 no son exactos. → Las diferencias son pequeñas frente al umbral. Se anota en la spec que el aviso habla del espacio del SO, no del árbol.
- **[Reanalizar una carpeta enorme]** `~/Library` puede tardar decenas de segundos. → El diálogo con avance y «Cancelar». Las vistas siguen respondiendo porque el escáner no tiene el candado.
- **[La unidad se desmonta durante el reanálisis]** El escáner da error. → `failed` con el detalle, sin tocar el árbol. El `drives://changed` existente ya cierra el Explorador de una unidad desmontada.
- **[Arreglo de protegidas en borrado parcial y vaciado]** Volver a resolver tras esos injertos cambia un comportamiento existente, aunque sea para corregirlo. → Pruebas de regresión en `delete` (borrado parcial con una protegida dentro sigue rechazado y ahora con candado).

## Migration Plan

- Los ficheros de la versión 1 se leen y se reescriben como versión 2 en el siguiente guardado, sin usado esperado.
- Volver atrás a una versión anterior de Barrendero trataría los ficheros de la versión 2 como «otra versión», es decir, «Sin analizar», que es el comportamiento documentado de 3.3. Se acepta.

## Open Questions

- Si el `Banner` con cierre encaja en el hueco entre la cabecera y la barra de la unidad sin desplazar el mapa de forma molesta, o si el canvas prefiere un `Notice` compacto. Se decide en las mesas 3.87–3.88 sin cambiar specs: la spec solo pide el texto, «Reanalizar» y «Cerrar».

## Cambios al implementar

- **Núcleo** (D1): la función pura no es `rescan_outcome(tree, id, resultado)`, sino `fs_sync::rescan_folder(ruta, opciones, avance, cancelar) -> RescanChange` (`Replace` / `Gone` / `NotAFolder` / `Cancelled`), más `rescan_with` con cualquier `Scanner` para las pruebas. `fs_sync` también tiene `drift`, `drift_threshold` y `adjust_expected`.
- **Usado esperado** (D4): un borrado de algo que ya no estaba (`gone`, en cualquier modo) también lo baja en el tamaño que tenía en el árbol. Ese cambio se hizo fuera y el árbol ya no lo cuenta, como al reanalizar una carpeta. `scan::run` recibe `used_now`, que lee el usado de la unidad al terminar (`scan::used_bytes_of`).
- **Protegidas tras un borrado parcial** (D1, tarea 3.3): la regresión no se puede reproducir por `delete_nodes`. `delete::plan` ya rechaza borrar una carpeta que contiene una ruta protegida, así que lo que se injerta tras un borrado parcial o un vaciado nunca contiene protegidas. Se vuelven a resolver igualmente, por coherencia, y la prueba del candado y del rechazo del backend está en el reanálisis (`rescan::tests::a_protected_folder_inside_keeps_its_lock_and_is_refused`).
- **Exclusión** (D2): `delete::try_begin` toma `DeleteState.running` para el reanálisis y `RescanState` (estado de la app) guarda la bandera de cancelar. Antes de injertar se comprueba que la `generation` no ha cambiado; si cambiara, el resultado sería `failed`.
- **Desfase con `drives://changed`** (D5, decisión del usuario tras validar el canvas): el Explorador también vuelve a comparar con cada evento del sondeo de unidades, que no lee el disco, para que el aviso aparezca con la ventana en primer plano. Se añadió a la spec `fs-sync` y a la tarea 6.4.
- **Barra indeterminada** (D5): primero se implementó una barra determinada que medía lo contado contra el tamaño anterior de la carpeta. Engañaba en el caso típico, una carpeta que ha encogido, porque se quedaba casi vacía. `ProgressBar` gana `indeterminate`, como pedía la mesa 3.84, con su delta de `design-system`, su entrada en `/catalog` y su prueba. La espera antes de mostrar el diálogo es el token nuevo `motion.reveal.delay` (300 ms).
- **El foco y la selección dentro de la carpeta** (D5): desde la UI solo se puede reanalizar un bloque visible o una fila, y abrir su menú lo selecciona, así que la selección es siempre la carpeta. El foco solo está «dentro» cuando la carpeta es el propio foco: se queda en ella, o pasa a su padre si ya no estaba. Los escenarios de `folder-explorer` se ajustaron a eso. La lógica de `selectionAfterRescan` se mantiene, probada, por si llega otra vía (p. ej. desde Sugerencias).
- **Botón de la tarjeta** (D5): no se deshabilita mientras hay otra operación, porque un botón deshabilitado no puede recibir el foco de vuelta al cerrar el diálogo. `rescanFolder` ya no hace nada si el Explorador está ocupado.
- **Mesa 3.88 y escenarios**: las cantidades salen con el formato de `lib/format` («8,0 GB»), igual que en el canvas, y la spec `fs-sync` usa ese texto.
- **Validación** (2026-11-27): el usuario validó las mesas 3.82–3.88 y el aviso de desfase con dos botones.
- **Canvas versión 48** (D6): el aviso de desfase usa el aspecto del aviso de permisos de Unidades con dos botones en su acción («Reanalizar» y «Cerrar», como «Ahora no»). `Banner` no necesita un cierre propio, así que se cierra la pregunta abierta y la tarea 5.3 no cambia el componente. El aviso de «ya no estaba» es el aviso claro con una «i» en lugar de la marca de éxito. Las cantidades del canvas salen del formato del canvas («8,0 GB»); la app usará el de `lib/format`.

## Impacto en docs/

- `01-funcional.md`: RF-SYN-1 concreta las carpetas a las que se ofrece (no la raíz, ficheros ni «Otros ficheros»), la carpeta desaparecida y la exclusión con el borrado. RF-SYN-2 concreta el usado esperado y sus ajustes, y el umbral `max(1 GB, 1 %)`. RF-CCH-1 añade que los guardados de la versión anterior se siguen abriendo.
- `02-arquitectura.md`:
  - §4.6, «Cambios externos»: el diseño cerrado (módulo `fs_sync`, D1–D4);
  - la sección del formato del análisis guardado: versión 2 y `expected_used`;
  - §5.1: `rescan_folder`, `cancel_rescan`, `get_scan_drift` y sus tipos;
  - §7: las pruebas nuevas;
  - la tabla de riesgos: el desfase ya tiene mitigación implementada.
- `03-planificacion.md`: la fila 3.4 con lo hecho y ✅ al archivar, y el paso del punto 26 de §5 («Siguiente: 3.6 `add-light-theme`»).
- `04-diseno-ui.md`:
  - §2.4: el token `motion.reveal.delay`;
  - §2.6: `ProgressBar` indeterminada y la nota del Explorador en 3.4 (`Banner` no cambia);
  - §2.7: accesibilidad del diálogo y del aviso;
  - §2.9: glosario («Volver a analizar esta carpeta», «desfase», textos del aviso);
  - §3: estados del Explorador (reanálisis y desfase);
  - §4: estado del canvas.
- `design-hifi/`: mesas 3.82–3.88 con su sección en el README y la versión del canvas (48).
- Fuera de `docs/`:
  - `AGENTS.md`: los parámetros `&rescan=`, `&rescanDelay=` y `&drift=` del mock, y `saved` con el usado esperado;
  - `ui/fixtures/README.md`: lo mismo;
  - `README.md`: no cambia, no hay comandos nuevos.
