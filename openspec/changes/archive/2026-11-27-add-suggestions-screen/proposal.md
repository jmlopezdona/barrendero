## Why

Desde 4.1a el backend ya encuentra en el análisis abierto las carpetas que acumulan basura (`get_suggestions`), pero el usuario no las ve: hoy solo salen en `barrendero-cli suggest`. Falta la pantalla que las enseña, explica cada una en su idioma y deja borrarlas con la misma confirmación que el resto. Es el siguiente change del orden acordado el 2026-11-27 (`docs/03-planificacion.md` §5, punto 26).

Hito 4, change **4.1b** de `docs/03-planificacion.md`, la segunda mitad de 4.1 `add-cleanup-suggestions`. Depende de 4.1a `add-suggestion-rules` (reglas, `get_suggestions`, mock) y de 2.5 `add-empty-trash` (`get_trash_info` y el diálogo de vaciar), y a través de ellos de 2.3b `add-deletion-dialog` (la confirmación) y 2.4 `add-undo-delete` (el aviso con «Deshacer»). Todos archivados.

Requisitos que cubre:

- **RF-SUG-1** (UI): la pantalla Sugerencias con lo que las reglas encontraron, por grupos.
- **RF-SUG-2** (UI): «Seguro» o «Revisar» en cada sugerencia, con su título y su explicación en español y en inglés (RNF-9), puestos por la UI a partir del `id` de la regla.
- **RF-SUG-3**: seleccionar sugerencias y borrarlas con la confirmación de RF-DEL-3 (Papelera preseleccionada, avance, resultado con fallos, «Eliminar definitivamente…» para lo que no cabe en la Papelera) y el aviso de RF-DEL-4 con «Deshacer» (RF-DEL-6) y «Vaciar Papelera…» (RF-DEL-10).
- **RF-DEL-10**: la Papelera de la unidad como tarjeta propia de Sugerencias con «Vaciar Papelera…» (no es una regla; decisión 19 de `docs/01-funcional.md` §7).

Respeta RF-PRT-1 / RF-PRT-2 y RNF-5 (nada se borra sin la confirmación; la guarda del backend sigue en `delete_nodes`), RNF-7 (todo con teclado, foco visible, anuncios) y RNF-8 (macOS y Windows 11).

Decisiones del usuario (2026-11-27) que acotan el alcance:

1. **Selección propia de Sugerencias**, independiente de «Para borrar» del Explorador: borrar desde Sugerencias no marca ni desmarca nada en el Explorador, salvo quitar de «Para borrar» lo que ya no existe.
2. **«Revisar y borrar…»** en el resumen de lo seleccionado (el canvas decía «Mover a la Papelera»): abre la confirmación, nunca borra directamente.
3. **Confirmación con una línea por sugerencia** (su título, su carpeta, cuántas carpetas o elementos y su tamaño), no una por nodo: una sugerencia puede tener miles de nodos. El resultado con fallos sigue siendo por elemento.
4. **Las «Seguro» vienen seleccionadas** al abrir Sugerencias; las «Revisar», no.

## What Changes

- **Canvas y `docs/design-hifi/`**: `Sugerencias.dc.html` se alinea con lo que existe tras 4.1a (sin Docker, simuladores, Windows Update ni instaladores; la Papelera como tarjeta propia; «Revisar y borrar…») y gana mesas nuevas: normal, cargando, sin sugerencias, todas desmarcadas, Papelera sin acceso (macOS), confirmación agrupada y Windows. Se regeneran `04-sugerencias-macos.png` y `04-sugerencias-windows.png` y se exportan las nuevas (`04.1`…). `Explorer.dc.html` gana el acceso «Sugerencias» en la cabecera.
- **Componentes base** (catálogo antes que la pantalla): `SuggestionCard` (casilla, título, badge «Seguro» / «Revisar», carpeta en monoespaciada, explicación y tamaño) y `SelectionSummary` (tarjeta de acento con «Seleccionado», el total, la línea de lo seleccionado, «Solo las seguras», «Ninguna», «Revisar y borrar…» y la nota). `DeletePathList` admite un título y un detalle por fila, para la confirmación agrupada.
- **Pantalla Sugerencias** (`/explore/<scanId>?view=suggestions`, dentro de la ruta del Explorador para compartir su estado, sus diálogos y sus avisos):
  - «Volver al explorador», título, explicación con el nombre del SO;
  - grupos «Desarrollo», «Cachés», «Sistema y apps» y «Descargas», cada uno con su total, y sus sugerencias de mayor a menor;
  - la tarjeta de la Papelera de la unidad con su tamaño y «Vaciar Papelera…», o, sin «Acceso total al disco» en macOS, con su explicación; no se selecciona ni suma;
  - el resumen de lo seleccionado, con «Solo las seguras», «Ninguna» y «Revisar y borrar…» (también con ⌘⌫ en macOS y Supr en Windows);
  - estados: cargando, normal, sin sugerencias, todas desmarcadas y error (con «Reintentar»).
- **Textos por regla** en `es.ts` y `en.ts`: título y explicación de cada `id` de `rules/suggestions.toml`, con el número de carpetas y los días de antigüedad cuando los hay. Una prueba falla si un `id` del fichero no tiene sus textos (o si sobra alguno).
- **Borrado desde Sugerencias**: los nodos de las sugerencias seleccionadas pasan por la misma confirmación, el mismo avance, el mismo resultado, la misma oferta de «Eliminar definitivamente…» y el mismo aviso con «Deshacer» y «Vaciar Papelera…» que el borrado de «Para borrar». Si el árbol cambió desde que se calcularon, se vuelven a pedir antes de confirmar. Tras borrar, se vuelven a pedir y se conserva la selección por regla.
- **Acceso desde el Explorador**: botón «Sugerencias» en la cabecera, con el total de las sugerencias cuando se conoce.
- **Backend simulado**: fixtures de `ui/fixtures/suggestions/` ampliados para cubrir los grupos que tienen reglas (hoy ninguna es de `downloads`), una «Revisar», una regla de nombre con varias carpetas y una con antigüedad, añadiendo solo las carpetas que falten en los árboles simulados por debajo de lo que se ve al abrir el Explorador.
- **Sin cambios en Rust**: `get_suggestions`, `delete_nodes`, `get_trash_info` y `empty_trash` se usan tal cual.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `cleanup-suggestions`: requisitos nuevos de la pantalla Sugerencias (grupos, selección, resumen, textos por regla en los dos idiomas, borrado con la confirmación de RF-DEL-3, tarjeta de la Papelera, estados).
- `folder-explorer`: la cabecera del Explorador gana el acceso «Sugerencias».
- `design-system`: componentes `SuggestionCard` y `SelectionSummary`; la lista de rutas de la confirmación admite filas con título y detalle.

## Impact

- **Código** (solo UI):
  - `ui/src/routes/explore/[scanId]/` (la pantalla como componente de la ruta, la cabecera, el diálogo de borrado agrupado);
  - `ui/src/lib/suggest/` nuevo (lógica pura: grupos, selección, resumen, filas de la confirmación);
  - `ui/src/lib/explore/` (`state.svelte.ts` y `deletion.ts`: abrir la confirmación con nodos que no vienen del carrito, sin pedir la ruta de cada uno);
  - `ui/src/lib/components/` (`SuggestionCard`, `SelectionSummary`, `DeletePathList`) y `/catalog`;
  - `ui/src/lib/i18n/messages/{es,en}.ts`;
  - `ui/fixtures/suggestions/` y, si hace falta, `ui/fixtures/trees/`.
- **IPC**: ninguno nuevo; sin cambios en `bindings.ts`.
- **Seguridad**: no hay borrado nuevo en el backend. Desde Sugerencias se borra solo con la confirmación y con `delete_nodes`, cuya guarda rechaza una ruta protegida; una prueba lo demuestra con un nodo protegido metido a la fuerza en una sugerencia del mock.
- **Docs**: `01-funcional` (RF-SUG-2, RF-SUG-3, flujo), `02-arquitectura` (§3 y §4.7: pantalla y textos), `03-planificacion` (4.1b hecho, capacidades), `04-diseno-ui` (inventario, estados de Sugerencias sin «herramienta externa», glosario), `design-hifi/` (capturas y `sources/`).

## Fuera de alcance

- Cambiar o añadir reglas, o el motor de 4.1a. Si una regla necesita otro texto, se cambia el texto, no la regla.
- Docker, simuladores, Windows Update e instaladores sueltos (decisión 19): se quitan del canvas en lugar de implementarse.
- Mezclar la selección de Sugerencias con «Para borrar» (decisión 1 de arriba).
- Ver dentro de una sugerencia la lista de sus carpetas o abrirlas en el Explorador; desmarcar una carpeta concreta dentro de una sugerencia.
- Reglas del usuario y Ajustes de las sugerencias (sin change aún).
- Sugerencias de varias unidades a la vez o sin un análisis abierto.
