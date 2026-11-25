# Proposal

## Why

Desde 1.4b el Explorador enseña **qué** ocupa el disco en el icicle, pero solo con el ratón sobre bloques que a menudo son demasiado estrechos para leerse, sin una lista que se pueda recorrer ni ordenar de un vistazo, y sin forma de llegar a una carpeta en Finder o en el Explorador de archivos. El panel lateral con la lista de hijos es además el **equivalente accesible** del icicle (04-diseno-ui §2.7) y el sitio donde 2.1 pondrá el candado y 2.2 las casillas de marcar; el menú contextual es donde 2.2 pondrá «Marcar para borrar». Sin este change el hito 2 no tiene dónde apoyarse.

**Hito 1 · change 1.5** de `docs/03-planificacion.md`. Depende de 1.4b `add-icicle-explorer` (archivado). Cierra el hito 1 y desbloquea 2.1 `add-protected-paths` y 4.4 `add-ai-folder-explain`.

Requisitos que cubre (`docs/01-funcional.md` §4.3):

- **RF-EXP-4**: panel lateral con la carpeta seleccionada (hecho en 1.4b como tarjeta) **y la lista de hijos del foco ordenada por tamaño** (lo nuevo).
- **RF-EXP-6**: «Mostrar en Finder» (macOS) / «Mostrar en el Explorador» (Windows).
- **RF-EXP-7** (lo que queda salvo Espacio): teclado en la lista de hijos.
- **RF-EXP-9** (en parte): menú contextual en cada bloque del icicle y en cada fila de la lista con *Mostrar en Finder / Explorador* y *Copiar ruta*. *Marcar para borrar* llega con 2.2 y *¿Qué es esto?* con 4.4.
- **RNF-7**: la lista es la alternativa en lista del icicle; menú manejable con teclado. **RNF-8**: textos y comportamiento por SO. **RNF-9**: textos nuevos en español y en inglés.

## What Changes

- **Diseño (canvas)**: mesas del Explorador de 1.5 a partir de `Explorer.dc.html` con un nuevo valor del ajuste «alcance» (`1.5`) que muestra el panel «Dentro de …» sin casillas ni candados y sin «Para borrar»: normal, menú contextual del icicle y de la lista (solo *Mostrar en Finder* y *Copiar ruta*), carpeta con 2.000 hijos (lista recortada con fila «y N más»), aviso «Ruta copiada», ruta que ya no existe y variante Windows. Se exportan a `docs/design-hifi/` y el usuario las valida antes de maquetar.
- **Núcleo** (`barrendero-core`): hijos de una carpeta ordenados por tamaño con un límite, sin ordenar todos (`children_by_size`), más lo que queda fuera (cuántos y cuánto) y los ficheros sueltos. Probado con `cargo test` y medido en `bench view` con la carpeta de 1 M de hijos.
- **Comandos IPC** nuevos (los de 02-arquitectura §5.1, con `scan_id`): `get_children(scan_id, node, limit)` → `Children`; `reveal_in_file_manager(scan_id, node)` y `copy_path(scan_id, node)`, que resuelven la ruta **en el backend** a partir del nodo (la UI nunca envía rutas). `get_children` rechaza con `TreeError` (gana `invalidLimit`); las dos acciones, con un código nuevo, `ActionError` (`scanNotOpen`, `noSuchNode`, `pathGone` si la ruta ya no existe en el disco, `failed` con el detalle del SO). Bindings regenerados; mismo contrato en el mock.
- **Componentes base** (en `/catalog` antes de usarse): `FolderRow` (color, nombre, tamaño, barra %, icono de fichero, botón «abrir» para entrar; los huecos de casilla y candado quedan previstos para 2.1 y 2.2) y `ContextMenu` (elementos con icono y atajo, separador, deshabilitado, opcional; teclado de menú y cierre con Esc o clic fuera).
- **Pantalla Explorador**: columna derecha con la tarjeta de selección y debajo el panel «Dentro de <foco> · N elementos» con la lista; selección compartida entre icicle y lista; clic derecho, `Shift+F10` y la tecla de menú abren el menú en un bloque o en una fila; toast «Ruta copiada» / error traducido. La ayuda de uso pasa a «Clic: entrar · clic derecho: acciones · Retroceso: subir».
- **Textos** nuevos en `es.ts` y `en.ts` (panel, menú, avisos, códigos nuevos), con «Copiar ruta», «Dentro de», «elementos» y «Ruta copiada» al glosario de 04-diseno-ui §2.9.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: hijos de una carpeta por tamaño con límite (núcleo + IPC); mostrar en Finder / Explorador y copiar la ruta (backend); panel de hijos, selección compartida, teclado de la lista y menú contextual en el Explorador. Se modifica «Tarjeta de selección» (deja de ser la única columna) y «Estados de carga y error del Explorador» (fallos de las acciones del menú).
- `design-system`: componentes base `FolderRow` y `ContextMenu`.

## Fuera de alcance

- **Marcar** (casillas, *Marcar para borrar* del menú, Espacio) y el panel «Para borrar»: 2.2 `add-deletion-cart`.
- **Candado** de rutas protegidas en la lista y en el menú: 2.1 `add-protected-paths`.
- ***¿Qué es esto?*** (IA) en el menú: 4.4 `add-ai-folder-explain`.
- Atajos globales (⌘⌫ / Supr, ⌘R / Ctrl+R) y el atajo de «Copiar ruta» que muestra la mesa 3.2 (⌥⌘C): el menú muestra los atajos solo cuando existan; se deja la columna preparada.
- Selector de unidad y «Sugerencias» en la cabecera, elegir la profundidad: igual que en 1.4b.
- Ordenar la lista por otra cosa que el tamaño, buscar o filtrar.

## Tamaño

**M** (≈ 2–3 sesiones): mesas del canvas; núcleo y tres comandos; `FolderRow` y `ContextMenu`; panel, menú y teclado en la pantalla.

## Impact

- **Código**:
  - `crates/barrendero-core/src/view.rs` (o módulo nuevo `children.rs`): hijos por tamaño con límite; `crates/barrendero-cli` (`bench view` mide también `children_by_size`).
  - `src-tauri/src/scan.rs` y `lib.rs`: `get_children`, `reveal_in_file_manager`, `copy_path`, `TreeError::PathGone`; dependencias `tauri-plugin-opener` (revelar) y `tauri-plugin-clipboard-manager` (portapapeles), usados **solo desde Rust** (sin permisos nuevos en la capacidad de la ventana).
  - `ui/src/lib/ipc/` (`types.ts`, `tauri.ts`, `mock.ts`, `mock-tree.ts`, `bindings.ts` regenerado), `ui/src/lib/components/` (`FolderRow`, `ContextMenu`, `index.ts`), `ui/src/routes/catalog/Components.svelte`, `ui/src/lib/explore/` (estado de la lista, textos del panel, lógica pura del menú y del teclado de la lista), `ui/src/lib/viz/icicle/Icicle.svelte` (evento de menú contextual), `ui/src/routes/explore/[scanId]/+page.svelte`, `ui/src/lib/i18n/messages/{es,en}.ts`, `ui/src/lib/design/tokens.json` si hacen falta tamaños nuevos.
- **IPC**: tres comandos nuevos, `invalidLimit` en `TreeError` y el tipo de rechazo `ActionError`.
- **Dependencias**: `tauri-plugin-opener` y `tauri-plugin-clipboard-manager` (oficiales de Tauri 2, sin red).
- **Pruebas**: `cargo test` (orden, límite, resto, ficheros sueltos, ruta que no existe, sin Tauri), vitest (mock con el mismo contrato, teclado de la lista y del menú, textos), Playwright (capturas del panel y del menú por estado, recorridos de teclado, `components.dev.test.ts`, inglés en `i18n.test.ts`).
- **Docs**: `01-funcional` (RF-EXP-7 y RF-EXP-9 por partes), `02-arquitectura` §4.2, §5.1 y §6, `03-planificacion` (fila 1.5, §5), `04-diseno-ui` §2.6, §2.7, §2.9 y §4, `design-hifi/` (mesas de 1.5), `ui/fixtures/README.md` si cambia el mock, `README.md`.
