## Why

Barrendero ya deja marcar lo que se quiere borrar (2.2) y el backend ya sabe borrarlo con seguridad (2.3a), pero el usuario todavía no puede borrar nada: «Revisar y borrar…» sigue deshabilitado. Este change cierra el ciclo «marcar → confirmar → recálculo» del concepto con la confirmación explícita que exige RF-DEL-3, y enseña lo que pasó de verdad: lo que se borró, lo que no y el espacio que se ha recuperado.

**Hito 2 · change 2.3b** de `docs/03-planificacion.md` (2.3 se dividió en 2.3a / 2.3b por decisión del usuario). Depende de 2.3a `add-folder-deletion` (comando `delete_nodes`, `DeleteReport`, `trashedBytes`, mock con fallos simulados) y de 2.2 `add-deletion-cart` (`ids(cart)`, `CartBar`), los dos archivados. Desbloquea 2.4 `add-undo-delete` (Deshacer en el aviso posterior) y 2.5 `add-empty-trash` (Vaciar Papelera…).

Requisitos que cubre (`docs/01-funcional.md`), parte de UI:

- **RF-DEL-2**: «Revisar y borrar…» se habilita con algo marcado.
- **RF-DEL-3**: diálogo de confirmación con la lista de rutas y la elección *Mover a la Papelera* (preseleccionada) o *Eliminar definitivamente*; si un elemento falla por no tener Papelera, la UI ofrece eliminarlo definitivamente, siempre con otra confirmación.
- **RF-DEL-4**: tras borrar, la vista se recalcula con lo que dice el backend (sin reanalizar) y el cambio se anima.
- **RF-DEL-5**: si se borra el foco o la selección, saltar al antepasado más cercano que siga existiendo.
- **RF-DEL-7**: estado «borrado parcial» que dice qué no se borró y por qué.
- **RF-DEL-9**: segmento «En Papelera» en la barra de la unidad, separado del espacio libre.
- **RF-PRT-2**: si el backend rechaza la petición (una protegida, un nodo que ya no existe…), no se borra nada y se informa.
- **RNF-7** (diálogo, avance y resultado anunciados y operables con teclado), **RNF-8** (macOS y Windows 11: «Papelera» / «Papelera de reciclaje», ⌘⌫ / Supr), **RNF-9** (textos en español y en inglés).

## What Changes

- **Diseño (canvas)**, antes de maquetar y validado por el usuario: alcance `2.3b` de `Explorer.dc.html` (como `completo` sin desplegable de unidad, «Sugerencias», «Vaciar Papelera…», «Deshacer» ni «¿Qué es esto?»); mesas nuevas: confirmar (Papelera y definitivo), borrando, borrado parcial, sin Papelera con la oferta de eliminar definitivamente, aviso tras la Papelera con el segmento «En Papelera», aviso tras definitivo, foco borrado (salto al antepasado) y Windows 11.
- **Pantalla Explorador**:
  - «Revisar y borrar…» habilitado con algo marcado, y ⌘⌫ (macOS) / Supr (Windows) como atajo: los dos **solo abren** la confirmación, nunca borran.
  - Diálogo de confirmación «Borrar N elementos · <total>» con las rutas completas y su tamaño, el modo (Papelera preseleccionada; definitivo en `danger`) y el foco inicial en «Cancelar». El botón principal dice lo que hará («Mover a la Papelera» / «Eliminar definitivamente»).
  - Estado **borrando** en el mismo diálogo: barra de progreso con elementos y bytes, sin poder cerrarlo ni cancelar (cancelar sigue fuera de alcance, 2.3a).
  - Al terminar **sin fallos**, el diálogo se cierra y sale un toast de éxito («Movido a la Papelera: 108 GB» / «Eliminado definitivamente: 108 GB · Ahora tienes 321 GB libres»), sin Deshacer ni Vaciar (2.4 / 2.5).
  - Al terminar **con fallos**, el diálogo pasa a **resultado**: lo borrado, lo borrado en parte (liberado, lo que queda y los primeros errores con su ruta y su motivo) y lo que no se borró; si alguno falló por no tener Papelera, ofrece «Eliminar definitivamente…», que vuelve a la confirmación solo con esos elementos y el modo definitivo preseleccionado.
  - Petición **rechazada** por el backend (protegida, nodo que ya no existe, análisis cerrado, otro borrado en curso): no se borra nada, el diálogo muestra el motivo y el carrito queda igual.
  - **Recálculo**: con la `generation` del informe se vuelven a pedir resumen, vista e hijos, y el icicle anima hacia la nueva vista; si el foco o la selección ya no existen, se salta al antepasado más cercano que sigue existiendo. Se vuelve a leer el espacio de la unidad del sistema.
  - **Carrito**: sale lo borrado (entero, en parte o que ya no estaba) y lo que estaba dentro; lo que falló entero sigue marcado para reintentar.
  - **Barra de la unidad**: segmento y leyenda «En Papelera» (`trashedBytes`), y la línea «… y vaciar la Papelera» cuando hay algo en ella.
- **Lógica pura** en `ui/src/lib/explore/` (probada con vitest): resumen del informe, qué queda en el carrito, a qué foco y selección saltar y textos del resultado.
- **Componentes**: `Dialog` gana un modo que no se cierra con Esc (mientras se borra); componentes presentacionales nuevos para la lista de rutas y el resultado del borrado, en `/catalog` antes de usarse.
- **Textos** nuevos en `es.ts` y `en.ts` (modos, avance, resultados, motivos de fallo `DeleteFailure`, errores `DeleteError`), con el glosario de `docs/04-diseno-ui.md` §2.9.

Sin cambios en el núcleo ni en el IPC: todo lo necesario (`deleteNodes`, `DeleteReport`, `DeleteProgress`, `trashedBytes`) llega desde 2.3a.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-deletion`: «Marcar no borra» deja de exigir el botón deshabilitado y pasa a exigir la confirmación; «Barra «Para borrar»» con «Revisar y borrar…» habilitado; «Espacio libre tras borrar» cuenta la Papelera; requisitos nuevos del diálogo de confirmación, los atajos, el estado borrando, el aviso posterior, el resultado con fallos, la oferta de eliminar definitivamente sin Papelera, la petición rechazada, el carrito tras borrar y el recálculo con salto al antepasado.
- `folder-explorer`: «Barra de espacio de la unidad» gana el segmento «En Papelera».
- `design-system`: «Diálogo modal» gana el modo que no se cierra mientras dura una operación; requisitos nuevos de la lista de rutas a borrar y del resultado del borrado.

## Fuera de alcance

- **Deshacer** desde el aviso (RF-DEL-6) → 2.4 `add-undo-delete`.
- **Vaciar Papelera…** en el aviso y en la barra de la unidad, y el tamaño total de la Papelera (RF-DEL-10) → 2.5 `add-empty-trash`. «En Papelera» muestra solo lo que Barrendero movió en esta sesión (2.3a).
- **Cancelar** un borrado en curso.
- Borrar desde Sugerencias (RF-SUG-3) → hito 4.
- Conservar el carrito o los bytes en Papelera entre sesiones (sin caché hasta 3.3).
- Cambios en el núcleo o en el IPC.

## Tamaño

**M** (≈ 2–3 sesiones): mesas del canvas; lógica pura del informe; diálogo con sus cuatro estados; recálculo y salto al antepasado; segmento «En Papelera»; capturas en los dos idiomas y en los dos SO. Si al maquetar se pasa de 3 sesiones, se separa la oferta de eliminar definitivamente sin Papelera en un change propio.

## Impact

- **Código**: `ui/src/lib/explore/` (módulo nuevo de borrado, `state.svelte.ts`, `cart.ts`, `texts.ts`), `ui/src/lib/components/` (`Dialog`, componentes nuevos de la lista de rutas y del resultado, `index.ts`), `ui/src/routes/catalog/`, `ui/src/routes/explore/[scanId]/+page.svelte`, `ui/src/lib/i18n/messages/{es,en}.ts`; posibles tokens nuevos en `tokens.json`.
- **IPC y núcleo**: ninguno.
- **Pruebas**: vitest (informe, carrito tras borrar, salto al antepasado, textos), Playwright con el backend simulado (`?deleteDelay=` para «borrando», fallos de `edge-cases.json`), capturas en español, inglés, macOS y Windows.
- **Docs**: `01-funcional` (RF-DEL-2, 3, 4, 5, 7, 9 y RF-EXP-5 con lo hecho en 2.3b), `02-arquitectura` §6 y §7, `03-planificacion` (fila 2.3b y siguiente paso), `04-diseno-ui` (§2.6, §2.7, §2.8, §2.9, §3, §4), `design-hifi/` (alcance `2.3b`, mesas nuevas y reexportadas), `README.md`.
