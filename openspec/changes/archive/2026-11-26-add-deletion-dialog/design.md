# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Backend (2.3a)**: `Backend.deleteNodes(scanId, nodes, mode, onProgress)` → `DeleteReport` (`mode`, `generation` o `null`, `freedBytes`, `trashedBytes` de la unidad, `items` con `outcome` `deleted` / `gone` / `partial` / `failed`), o rechaza la petición entera con `DeleteError` (`scanNotOpen`, `alreadyDeleting`, `empty`, `noSuchNode`, `unreadableName`, `protected`, `failed`). Avance por elemento con `DeleteProgress { done, total, bytes }`. `TreeSummary.trashedBytes` por unidad. El modo no tiene valor por defecto. Todo generado con `specta` (`bindings.ts`).
- **Mock (2.3a, D9)**: árbol mutable con `generation` que sube, fallos simulados en `ui/fixtures/trees/edge-cases.json` (`deleteFails: inUse | permissionDenied | noTrash`, `deletePartial`), rechaza protegidas y raíz con los mismos códigos, `?deleteDelay=ms` para ver el avance y `window.__barrenderoMockActions` con cada `delete`.
- **Explorador** (`ui/src/lib/explore/state.svelte.ts`): `Explorer` con `summary`, `drive`, `view`, `children`, `selection` y `cart`; `focus(id)` descarta vistas de una `generation` menor que la del resumen. El icicle ya anima hacia cada vista nueva con `motion.resize` (sin animación con «reducir movimiento»).
- **Carrito (2.2)**: `Mark` con `id`, `name`, `bytes`, `kind`, `isFile` y `chain` (antepasados), sin ruta; `ids(cart)`. `CartBar` con `actionDisabled` fijo.
- **Componentes**: `Dialog` (modal nativo; Esc avisa con `onclose`; foco de vuelta a quien lo abrió), `RadioGroup` con `appearance: 'card'` y opción `danger` (pensado para este diálogo), `Button` `danger`, `ProgressBar`, `Toast` (éxito con acciones, error), `UsageBar` apilado con segmento `trash` ya dibujado, `truncateMiddle` en `lib/format/path.ts`.
- **Teclado**: cada parte maneja sus teclas (`keys.ts` del icicle, `list-keys.ts`); Retroceso sube el foco en las dos.
- **Canvas**: `Explorer.dc.html` (versión 24) modela la confirmación (`03.3`), el aviso tras la Papelera con «En Papelera» (`03.4`), el de definitivo (`03.6`) y Windows (`03.8`) en el alcance `completo`, con Deshacer y Vaciar; no modela «borrando» ni «borrado parcial».

## Goals / Non-Goals

**Goals:**
- Un único flujo de borrado en la UI (abrir, confirmar, avanzar, resultado, recálculo) en una máquina de estados pura y probada con vitest, que la pantalla solo dibuja.
- Que ninguna acción borre sin la confirmación del diálogo, y que el borrado definitivo sea siempre una elección explícita.
- Que tras cualquier informe (éxito, parcial, fallo, rechazo, análisis cerrado) la pantalla quede coherente con el árbol del backend sin reanalizar.

**Non-Goals:**
- Deshacer (2.4), Vaciar Papelera y el tamaño total de la Papelera (2.5), cancelar un borrado en curso.
- Cambios en el núcleo o en el IPC.

## Decisions

### D1 · Máquina de estados del borrado en `lib/explore/deletion.ts`

```ts
type DeletionState =
  | { step: 'closed' }
  | { step: 'confirm'; items: ConfirmItem[]; mode: DeleteMode }       // ConfirmItem: id, name, path, bytes
  | { step: 'deleting'; items: ConfirmItem[]; mode: DeleteMode; progress: DeleteProgress }
  | { step: 'result'; report: DeleteReport; offer: ConfirmItem[] }     // offer: the noTrash items
  | { step: 'rejected'; error: DeleteError | 'unknown' };
```

Funciones puras: `afterReport(report)` → `'done' | 'result'` (`done` si todos los elementos son `deleted` o `gone`), `noTrashOffer(report, items)`, `remainingCart(cart, report)` (D4), `jumpTarget(view, selection, removedIds)` (D5) y `resultRows(report, texts, language)` (filas ya formateadas para el componente de resultado). La clase `Explorer` gana `deletion = $state<DeletionState>`, `openReview()`, `setMode()`, `confirm()` y `closeDeletion()`, que llaman al backend y avanzan el estado; la pantalla dibuja según `step`.

*Alternativa descartada*: el estado en el `+page.svelte` (ya pasa de 1.100 líneas, y así no se prueba sin Playwright).

### D2 · Rutas de la confirmación con `getNode`

`Mark` no guarda la ruta (2.2). Al abrir la confirmación, `openReview()` pide `getNode` de cada marca en paralelo y abre el diálogo con las rutas completas. Son pocas marcas y la llamada es O(profundidad); si alguna ya no existe (`noSuchNode`), se quita del carrito antes de abrir y se avisa con un toast de error. *Alternativa*: guardar la ruta en `Mark` al marcar (la vista no la trae; habría que pedir `getNode` igualmente).

### D3 · Diálogo en cuatro pasos

Un único `Dialog` cuyo contenido cambia con `step`:

| Paso | Título | Contenido | Botones | Esc |
|---|---|---|---|---|
| `confirm` | «Borrar N elementos · <total>» | descripción «Revisa la lista antes de confirmar.», `DeletePathList`, `RadioGroup` card «Cómo borrar» | «Cancelar» (foco inicial) · principal según el modo (`primary` / `danger`) | cierra |
| `deleting` | «Moviendo a la Papelera…» / «Eliminando…» | `ProgressBar` con «Borrando 1 de 3… · 41,2 GB», región viva `polite` | ninguno | bloqueado (`locked`) |
| `result` | «Borrado con fallos» | `DeleteResult` (resumen «Liberados 2 GB · 1 elemento no se borró» y filas) | «Eliminar definitivamente…» si hay oferta · «Cerrar» | cierra |
| `rejected` | «No se ha borrado nada» | motivo traducido de `DeleteError` (con el nombre del nodo si lo trae) | «Volver a Unidades» si es `scanNotOpen` · «Cerrar» | cierra |

- Si `afterReport` da `done`, el diálogo se cierra y sale el toast de éxito (D6).
- «Eliminar definitivamente…» pasa a `confirm` con los elementos de la oferta y `mode: 'permanent'` (decisión del usuario, 2026-11-26).
- El paso `result` y `rejected` usan `role="alert"` en su contenido para que el lector lo anuncie.
- `Dialog` gana `locked?: boolean`: con él, `cancel` (Esc) se ignora sin avisar. Gana también `returnFocus?: () => HTMLElement | null` para cuando quien lo abrió ya no existe (el chip o la fila borrados): la pantalla devuelve el foco al bloque seleccionado del icicle o a la fila activa.

*Alternativas descartadas*: un toast de error con «Ver detalles» para los fallos (el usuario prefirió que el diálogo pase a resultado, 2026-11-26); cerrar el diálogo al confirmar y mostrar el avance en la barra «Para borrar» (pierde la conexión entre lo confirmado y lo que pasó).

### D4 · Carrito tras borrar

`remainingCart(cart, report)` quita las marcas cuyo nodo tiene `outcome` `deleted`, `gone` o `partial`, y deja las `failed` (decisión del usuario, 2026-11-26). Como una marca absorbe a sus descendientes (2.2), no hay marcas dentro de lo borrado que limpiar. Si la petición se rechaza, el carrito no cambia.

### D5 · Recálculo y salto al antepasado

Tras un informe con `generation` no nula:

1. `summary` = `getTreeSummary` (trae la `generation` nueva y `trashedBytes`), `drive` = `listDrives` (espacio real del sistema).
2. Foco: si `view.ancestors` contiene un nodo borrado (`deleted` / `gone`), el nuevo foco es el antepasado inmediatamente anterior al primero borrado (`jumpTarget`); si no, el mismo. Un `partial` conserva su `NodeId` (2.3a D2), así que no cuenta como borrado.
3. `focus(nuevoFoco)` pide vista e hijos; el icicle anima solo hacia la vista nueva (ya existente). La selección: la misma si sigue en la vista nueva o en los hijos, si no, el foco.
4. Se anuncia el cambio de foco como cualquier otro («Mostrando Library»).

Con `generation: null` (el análisis se cerró durante el borrado), el Explorador pasa a su estado de error `scanNotOpen`, como hoy.

*Alternativa*: preguntar `getNode` de cada antepasado para saber si existe; no hace falta, el informe dice qué se quitó.

### D6 · Toast de éxito y barra de la unidad

- Toast `success` con el título por modo y SO («Movido a la Papelera: 108 GB» / «Movido a la Papelera de reciclaje: …» / «Eliminado definitivamente: 108 GB») y el detalle («Seguirá ocupando espacio hasta que vacíes la Papelera» / «Ahora tienes 321 GB libres», con el libre ya releído del sistema). Sin «Deshacer» ni «Vaciar Papelera…» hasta 2.4 / 2.5. Se va solo como los demás de éxito.
- Lo que ya estaba en la Papelera del sistema antes de la sesión no se conoce hasta 2.5, así que sigue dentro de «En uso»; «En Papelera» empieza en 0 B en cada sesión (canvas versión 25, mesas 3.42–3.53).
- La barra de la unidad recibe `trash = summary.trashedBytes` y `used = max(usedBytes − trashed − marcado, 0)`. Leyenda con «En Papelera» (texto del SO) entre «En uso» y «Marcado», como `03.4`. Línea «libre tras borrar» = libre + marcado + Papelera, con «… y vaciar la Papelera» si `trashedBytes > 0`.

### D7 · Atajos ⌘⌫ / Supr

Manejador en `svelte:window` de la pantalla: `Meta+Backspace` en macOS y `Delete` en Windows (según `os` de la app), solo si hay marcas, ningún diálogo ni menú abierto y el foco no está en un campo de texto. `preventDefault` para que Retroceso no suba el foco: `keyAction` (icicle) y `listKey` (lista) ignoran Retroceso con `metaKey` (prueba vitest). Abre `openReview()` con la Papelera preseleccionada.

### D8 · Componentes nuevos

- `DeletePathList` (presentacional): filas `{ path, displayPath, size }` sobre `bg.code`, ruta mono recortada por el centro con `truncateMiddle` (completa en el `title` y en el texto accesible), tamaño a la derecha, alto máximo con token nuevo `dialog.list-max` y desplazamiento propio.
- `DeleteResult` (presentacional): resumen (anunciado como alerta) y filas `{ status: 'deleted' | 'partial' | 'failed', statusLabel, name, size, detail, systemDetail?, errors: { path, reason }[], more? }` (las que da `resultRows`), con icono por estado (`circle-check` en `success.text`, `contrast` en `accent`, `circle-x` en `danger`) y texto. Sin botones: «Eliminar definitivamente…» y «Cerrar» van en los del `Dialog`, en una fila como en la mesa 3.46 (cambio al implementar: la spec preveía la acción dentro del componente). La oferta usa `Button` secundario con `tone="danger"` (texto `danger.text`, la mesa lo pinta con `danger`).
- Los dos en `/catalog` (con sus variantes de la spec) y en `components.dev.test.ts` antes de usarse en el Explorador. Los tokens nuevos van primero a `tokens.json` y al catálogo.

### D9 · Textos

`t.explore.deletion.*` en `es.ts` / `en.ts`: título con plural, «Cómo borrar», las dos opciones con su descripción (`03.3`), botones, avance, resultado, motivos de `DeleteFailure` («Sin Papelera en esta unidad», «En uso por otra app», «Sin permiso», «Está en otro volumen», «Cambió desde el análisis», «Protegida», «Error del sistema» con el detalle en mono) y de `DeleteError`, y los toasts. «Papelera» / «Papelera de reciclaje» salen de `t.os.trash[os]`. Glosario de `04-diseno-ui` §2.9 con los términos nuevos.

### D10 · Canvas antes de maquetar

`Explorer.dc.html` gana el valor `2.3b` del ajuste «alcance» (como `completo` sin desplegable de unidad, «Sugerencias», «Vaciar Papelera…» ni «Deshacer» / «Vaciar» en el aviso, ni «¿Qué es esto?») y los escenarios `confirmar-definitivo`, `borrando`, `parcial`, `sin-papelera`, `rechazada` y `foco-borrado`. Mesas nuevas (numeración a continuación de 3.41): confirmar con Papelera, confirmar definitivo, borrando, resultado parcial, sin Papelera con la oferta, rechazada por protegida, tras la Papelera con «En Papelera», tras definitivo, foco borrado (salto a `Library`) y Windows 11 (confirmar y tras la Papelera de reciclaje). El usuario las valida antes de maquetar; las de `completo` (`03.3`–`03.8`) se reexportan solo si cambian.

### Cambios al implementar

- **Mock**: `&protect=<nombre>` hace que `deleteNodes` rechace la petición entera con `protected` si incluye un nodo con ese nombre (la guarda del backend, que ve lo que la UI no, p. ej. un enlace a una carpeta protegida); así la e2e demuestra que una ruta protegida rechazada por el backend no borra nada. `listDrives` devuelve el espacio libre aumentado con lo eliminado definitivamente en la sesión, como lo daría el sistema (lo movido a la Papelera no libera nada). Ambos con pruebas en `mock-tree.test.ts`.
- **Avance**: dice el elemento en curso («Borrando 1 de 2…» desde el principio), mientras la barra y los bytes cuentan lo terminado.
- **Foco**: si el foco está dentro de un elemento borrado en parte, pasa a ese elemento (su contenido se ha reanalizado y los ids de dentro ya no existen).
- **`Dialog`**: `contentKey` recoloca el foco al cambiar de paso y, bloqueado sin nada enfocable, el foco va al propio diálogo; el foco de vuelta tampoco va a un botón deshabilitado («Revisar y borrar…» sin marcas).
- **Resumen del resultado** bajo la cabecera del diálogo, no junto al icono como en la mesa 3.45, para que `DeleteResult` lo anuncie como alerta.
- **Tokens**: `success.text` (icono de «borrado») y `opacity.dim` (lista mientras se borra); `dialog.list-max` (300 px) sirve también para las rutas y el resultado (la mesa usa 220 px en la confirmación).

## Estados de UI cubiertos (04-diseno-ui §3)

Explorador: «diálogo abierto (Papelera / definitivo)», «borrando», «borrado parcial», «toast» (sin Deshacer ni Vaciar hasta 2.4 / 2.5) y «barra con segmento «En Papelera»», más rechazada y foco borrado. Implementa [03.3-confirmar.png](../../../docs/design-hifi/03.3-confirmar.png), [03.4-tras-papelera.png](../../../docs/design-hifi/03.4-tras-papelera.png), [03.6-tras-definitivo.png](../../../docs/design-hifi/03.6-tras-definitivo.png) y [03.8-windows-papelera.png](../../../docs/design-hifi/03.8-windows-papelera.png) en el alcance `2.3b`, y las mesas nuevas de D10. Quedan para 2.5 «diálogo de vaciar Papelera» (`03.5`).

## Risks / Trade-offs

- [Un fallo de la UI pide borrar algo protegido] → El backend lo rechaza siempre (2.3a); el paso `rejected` lo muestra y no cambia el carrito. Prueba vitest con un backend falso que rechaza con `protected` y e2e con el mock forzando una petición con la raíz.
- [El usuario cierra la app o recarga durante el borrado] → El backend termina el borrado (2.3a D7); al volver, el Explorador lee el árbol ya actualizado. No se intenta más.
- [⌘⌫ choca con Retroceso (subir)] → `keyAction` y `listKey` ignoran Retroceso con `metaKey`; pruebas de teclado.
- [«En Papelera» se queda desfasado si el usuario vacía la Papelera fuera de la app] → Es lo movido por Barrendero en esta sesión (2.3a); `used` se acota a 0. El tamaño real llega con 2.5.
- [El foco se pierde al desaparecer el chip o la fila que abrió el diálogo] → `returnFocus` de `Dialog` (D3) con prueba e2e.
- [El tamaño del change] → Si pasa de 3 sesiones, la oferta de eliminar definitivamente sin Papelera se separa en otro change (proposal).

## Migration Plan

Sin migración: solo UI, estado en memoria. Para deshacer el change basta con revertirlo; el backend de 2.3a sigue sin usarse.

## Impacto en docs/

- `docs/01-funcional.md`: RF-DEL-2 («Revisar y borrar…» habilitado), RF-DEL-3 (diálogo hecho en 2.3b; oferta de eliminar definitivamente lo que no cabe en la Papelera), RF-DEL-4 (animación hecha), RF-DEL-5, RF-DEL-7 (resultado en el diálogo), RF-DEL-9 (segmento hecho), RF-EXP-5 (línea con la Papelera); §7 decisiones 9 a 11: el resultado con fallos en el diálogo (sustituye al toast de error del diseño inicial), las marcas fallidas se quedan en el carrito y la oferta de eliminar definitivamente.
- `docs/02-arquitectura.md`: §6 (flujo de borrado en `lib/explore/deletion.ts`, rutas con `getNode`, recálculo con la `generation` del informe y salto al antepasado, atajos), §7 (pruebas del flujo y e2e con `?deleteDelay=`).
- `docs/03-planificacion.md`: fila 2.3b con lo que cubre y su ✅ al archivar; «Siguiente paso» a `/openspec-propose add-undo-delete` (2.4).
- `docs/04-diseno-ui.md`: §2.6 (`Dialog` con `locked` y `returnFocus`, `DeletePathList` y `DeleteResult` nuevos, `Toast` sin Deshacer hasta 2.4, `UsageBar` con «En Papelera» usado), §2.7 (diálogo bloqueado mientras se borra, foco tras borrar), §2.8 (⌘⌫ / Supr abren la confirmación, no borran), §2.9 (glosario del borrado), §2.2 y §2.4 (tokens `success.text` y `opacity.dim`), §4 nivel 2 (mesas nuevas), nota «Explorador en 2.3b». §3 no cambia: los estados del borrado ya estaban en la tabla.
- `docs/design-hifi/`: alcance `2.3b`, mesas nuevas, reexportadas si cambian y `sources/` con la versión nueva del canvas.
- `README.md`: estado del hito 2 (ya se puede borrar).
- `ui/fixtures/README.md`: `&protect=` y el espacio libre tras borrar definitivamente en el mock.
