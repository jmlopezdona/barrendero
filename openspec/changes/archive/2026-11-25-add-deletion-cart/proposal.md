# Proposal

## Why

Barrendero ya enseña qué ocupa el disco y qué no se puede tocar, pero todavía no deja **elegir** qué borrar. El principio «primero ver, luego actuar» (04-diseno-ui §1) pide un paso intermedio sin riesgo: marcar carpetas y ficheros grandes, ver cuánto se liberaría y repasarlos antes de que exista el borrado. Este change crea ese carrito; el diálogo y el borrado real llegan con 2.3.

**Hito 2 · change 2.2** de `docs/03-planificacion.md`. Depende de 2.1 `add-protected-paths` (marca `protected` en la vista, los hijos y el detalle) y de 2.1b `update-panel-navigation` (el clic en la fila entra en la carpeta, así que la casilla tiene que marcar sin entrar), los dos archivados. Desbloquea 2.3 `add-folder-deletion`, que abre el diálogo desde «Revisar y borrar…» con la lista de marcadas.

Requisitos que cubre (`docs/01-funcional.md`):

- **RF-DEL-1**: marcar y desmarcar carpetas y ficheros grandes desde la lista (casilla), desde el menú contextual del icicle y de la lista («Marcar para borrar») y con Espacio; marcar una carpeta desmarca a sus descendientes. Ningún borrado.
- **RF-DEL-2**: barra «Para borrar» con el total y cada marcada, quitables una a una.
- **RF-DEL-8**: las protegidas no se pueden marcar (casilla deshabilitada, entrada del menú deshabilitada con el motivo, Espacio sin efecto).
- **RF-EXP-5** (lo que faltaba): segmento «Marcado» en la barra de la unidad y «libre tras borrar».
- **RF-EXP-7** (Espacio en el icicle y en la lista) y **RF-EXP-9** («Marcar para borrar» en el menú).
- **RNF-7** (marcado anunciado al lector de pantalla y no solo por color), **RNF-8** (mismo comportamiento en macOS y Windows 11), **RNF-9** (textos nuevos en español y en inglés).

## What Changes

- **Diseño (canvas)**: valor `2.2` del ajuste «alcance» de `Explorer.dc.html` (como `completo`, sin lo que llega después: desplegable de unidad, «Sugerencias», segmento «En Papelera», «Vaciar Papelera…», «¿Qué es esto?»; «Revisar y borrar…» siempre deshabilitado). «Otros ficheros» pierde la casilla (conserva su hueco) también en el alcance `completo`. Mesas nuevas (3.33–3.41): sin marcadas, con marcadas, menú con «Marcar para borrar», menú de una protegida con el motivo, dentro de una carpeta marcada, Windows 11 y muchas marcadas (barra recogida y desplegada). El panel «Para borrar» pasa a ser una barra al pie, también en el alcance `completo`. Se reexportan las mesas del alcance `completo` que cambian. El usuario valida las mesas antes de maquetar.
- **Lógica del carrito en la UI** (`ui/src/lib/explore/`, pura y probada con vitest): las marcadas viven solo en la UI hasta confirmar (02-arquitectura §6). Cada marca guarda su nodo, nombre, tamaño, tipo y la cadena de antepasados que ya da la vista, de modo que «¿está dentro de una marcada?», «marcar desmarca a los descendientes» y el total se calculan sin pedir nada al backend. Se descartan las protegidas, «Otros ficheros» y lo que ya está dentro de una marcada.
- **Pantalla Explorador**:
  - Casilla en el hueco `leading` de cada fila (deshabilitada si es protegida; marcada y deshabilitada si está dentro de una marcada; sin casilla en «Otros ficheros»). Un clic en la casilla marca sin entrar en la carpeta ni cambiar el foco.
  - Espacio marca o desmarca la selección en el icicle y en la lista.
  - «Marcar para borrar» / «Quitar de «Para borrar»» (atajo «Espacio») como primera entrada del menú contextual, deshabilitada con el motivo cuando no se puede.
  - Bloques marcados (y los de dentro) con el rayado diagonal del tipo con `accent`; filas marcadas con el nombre tachado; el elemento accesible lo anuncia («, marcada»).
  - Barra «Para borrar» al pie de la pantalla, a todo el ancho y siempre visible (vacía, con la ayuda para marcar, para que la lista no cambie de tamaño; decisión del usuario): total, un `Chip` por marcada con «Quitar …» en una línea (los que no caben, tras «+N», que la despliega) y «Revisar y borrar…» deshabilitado hasta 2.3. Sustituye al panel bajo la lista del canvas validado, que le quitaba alto a la lista (decisión del usuario, 2026-11-25).
  - Barra de la unidad con «Marcado» y «→ hasta N GB libres al borrar lo marcado»; la ayuda de uso gana «Espacio: marcar».
- **Componentes**: `FolderRow` con la variante marcada (nombre tachado) y la casilla en `leading`; `ContextMenu` con el motivo bajo un elemento deshabilitado; componente nuevo `CartBar` (presentacional, en `/catalog` antes de usarse).
- **Textos** nuevos en `es.ts` y `en.ts`, con «Marcar», «Para borrar» y «Revisar y borrar…» en el glosario de 04-diseno-ui §2.9.

Sin cambios en el núcleo ni en el IPC: todo lo necesario (`id`, `protected`, `isFile`, `bytes`, cadena de antepasados y espacio de la unidad) ya llega a la UI.

## Capabilities

### New Capabilities

- `folder-deletion`: marcar y desmarcar para borrar, reglas del marcado (descendientes, protegidas, «Otros ficheros»), barra «Para borrar» y espacio libre tras borrar. 2.3–2.5 ampliarán esta capacidad con el diálogo, el borrado, deshacer y vaciar la Papelera.

### Modified Capabilities

- `folder-explorer`: «Barra de espacio de la unidad» gana «Marcado» y «libre tras borrar»; «Teclado en el icicle» y «Teclado en la lista de hijos» ganan Espacio; «Menú contextual» gana «Marcar para borrar»; «Filas del panel» gana la casilla y el nombre tachado; «Alternativa accesible al Canvas» anuncia lo marcado.
- `design-system`: «Variantes de la fila de carpeta» gana la casilla y la variante marcada; «Menú contextual» gana el motivo de un elemento deshabilitado; requisito nuevo de la barra «Para borrar» (`CartBar`).

## Fuera de alcance

- **Diálogo de confirmación, borrado, recálculo y llamada a la guarda del backend** (`delete_nodes`, RF-DEL-3, 4, 5, 7, RF-PRT-2): 2.3 `add-folder-deletion`. Aquí «Revisar y borrar…» está siempre deshabilitado y nada se borra; la prueba de la ruta protegida rechazada por el backend la trae 2.3 con el borrado.
- **Segmento «En Papelera», «Vaciar Papelera…» y deshacer** (RF-DEL-6, 9, 10): 2.3–2.5. «Libre tras borrar» no cuenta la Papelera hasta entonces.
- **Marcar «Otros ficheros»**: no son un nodo del árbol y RF-DEL-1 habla de carpetas y ficheros grandes (decisión del usuario, 2026-11-25).
- **Marcar varias a la vez** (Mayús/Cmd+clic, arrastrar) y desmarcar un descendiente de una carpeta marcada: no están en los requisitos.
- **Conservar las marcadas** al reanalizar, al cambiar de unidad o al recargar la ventana: viven en la UI mientras el análisis está abierto.
- **Sugerencias** marcando desde su pantalla (RF-SUG-3): 4.1.

## Tamaño

**M** (≈ 2 sesiones): mesas del canvas; lógica pura del carrito; casilla, menú, Espacio, rayado y barra en el Explorador; capturas en los dos idiomas.

## Impact

- **Código**: `ui/src/lib/explore/` (módulo nuevo `cart.ts`, `state.svelte.ts`, `panel.ts`, `texts.ts`), `ui/src/lib/viz/icicle/` (rayado de lo marcado, Espacio, etiqueta accesible), `ui/src/lib/components/` (`FolderRow`, `ContextMenu`, `menu.ts`, `CartBar` nuevo, `index.ts`), `ui/src/routes/catalog/`, `ui/src/routes/explore/[scanId]/+page.svelte`, `ui/src/lib/i18n/messages/{es,en}.ts`; posibles tokens del rayado del icicle en `tokens.json`.
- **IPC y núcleo**: ninguno.
- **Pruebas**: vitest (carrito, etiquetas, rayado sobre el contexto que graba), Playwright (`explore.test.ts`, `components.dev.test.ts`, `i18n.test.ts`: marcar por casilla, menú y Espacio; casilla que no entra; protegida no marcable; barra «Para borrar»; barra de la unidad).
- **Docs**: `01-funcional` (RF-DEL-1, RF-DEL-8, RF-EXP-5 y la decisión de «Otros ficheros» en §7), `02-arquitectura` §6 y §7, `03-planificacion` (fila 2.2 y §5), `04-diseno-ui` §2.6, §2.9, §3 y §4, `design-hifi/` (alcance `2.2`, mesas nuevas y reexportadas), `README.md` (estado).
