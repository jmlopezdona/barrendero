# Design: add-suggestions-screen

## Context

- 4.1a dejó listo el backend: `get_suggestions(scanId)` → `SuggestionList { generation, items }`, cada `Suggestion` con `rule`, `group`, `safety`, `nodes` (los 10 000 mayores como mucho), `bytes`, `folders`, `commonPath` y `olderThanDays`. El mock lo da desde `ui/fixtures/suggestions/{macos,windows}.json` (hoy, dos sugerencias por sistema) con `?suggest=none` y `&suggestFail`.
- El flujo de borrado vive en `Explorer` (`ui/src/lib/explore/state.svelte.ts`) y en `deletion.ts`: `openReview()` pide `getNode` de cada marca para su ruta y abre `deletion = { step: 'confirm', items: ConfirmItem[] }`; `confirm()` llama a `deleteNodes`, refresca las vistas, limpia el carrito con `remainingCart` y devuelve el informe para el aviso. El diálogo, el aviso con «Deshacer» / «Vaciar Papelera…», el vaciado y la lectura de la Papelera (`explorer.trash`) están en `ui/src/routes/explore/[scanId]/+page.svelte` (≈ 2.000 líneas).
- El canvas (`docs/design-hifi/sources/Sugerencias.dc.html`, capturas `04-sugerencias-*.png`) es anterior a 4.1a: muestra Docker, simuladores, Windows Update e instaladores (fuera por la decisión 19), la Papelera como sugerencia con casilla y «Mover a la Papelera» como botón directo. Hay que corregirlo antes de implementar.
- Decisiones del usuario del 2026-11-27: ver `proposal.md` (selección propia, «Revisar y borrar…», confirmación por sugerencia, seguras preseleccionadas).

## Goals / Non-Goals

**Goals:**

- Reutilizar el flujo de borrado existente sin duplicarlo: un solo `DeletionState`, un solo diálogo, un solo aviso.
- No pedir nada al backend por nodo al abrir la confirmación (una sugerencia puede tener miles).
- Sin cambios en Rust ni en el contrato IPC.

**Non-Goals:**

- Partir `+page.svelte` en una ruta con `+layout.svelte` (posible más adelante; aquí solo se saca la pantalla nueva a su propio componente).
- Ver o desmarcar los nodos de dentro de una sugerencia.

## Decisions

### D1 · La pantalla vive en la ruta del Explorador (`?view=suggestions`)

`/explore/<scanId>?view=suggestions` muestra Sugerencias en lugar del Explorador, dentro del mismo `+page.svelte`. Al cambiar solo la búsqueda, SvelteKit conserva el componente montado, así que `Explorer` (vistas, foco, carrito, deshacer, Papelera) sigue igual, y el diálogo de borrado, el de vaciar la Papelera y el aviso son los mismos en las dos pantallas. La pantalla es un componente propio, `ui/src/routes/explore/[scanId]/Suggestions.svelte` (sin `+`, no es una ruta), que recibe el `Explorer` y las acciones de la página (`review`, `openEmpty`, `back`).

- «Volver al explorador» y el acceso de la cabecera navegan con `goto` a la misma ruta sin o con `view=suggestions` (con historial: el botón atrás del sistema también vuelve).
- Alternativas: una ruta `explore/[scanId]/suggestions` con un `+layout.svelte` que guarde el `Explorer` y los diálogos (más limpio, pero obliga a mover medio `+page.svelte` en este change), o un almacén global por `scanId` (dos dueños del mismo estado). Se descartan por coste y riesgo; la división en layout queda anotada en `02-arquitectura.md` §6 como mejora posible.

### D2 · Estado de las sugerencias en `Explorer`

`Explorer` gana `suggestions` (una clase `Suggestions` en `ui/src/lib/suggest/state.svelte.ts`):

- `status: 'loading' | 'ready' | 'error'`, `list?: SuggestionList`, `error?: SuggestError`.
- Se pide en segundo plano al cargar el Explorador (no lo hace esperar: el backend puede tardar hasta 2 s en comprobar el disco) y otra vez cada vez que la `generation` del árbol cambia (borrar, deshacer, vaciar la Papelera si reanaliza). Un contador descarta respuestas viejas, como `trashRequest`.
- `selected: Map<rule, boolean>`: la decisión del usuario por regla. Una regla sin entrada usa el valor por defecto (`safety === 'safe'`). Así la selección sobrevive a volver al Explorador y a pedir de nuevo, y «Solo las seguras» / «Ninguna» solo escriben el mapa.
- `scanNotOpen` lleva a `explorer.lost()`, como el resto.

La lógica pura (agrupar y ordenar, totales por grupo, resumen, filas de la confirmación, textos con plurales) va en `ui/src/lib/suggest/suggest.ts`, probada en `suggest.test.ts` con el diccionario como argumento.

### D3 · Confirmación agrupada sin `getNode` por nodo

`ConfirmItem` (por nodo, con ruta) sigue para «Para borrar». La confirmación pasa a llevar lo que se muestra aparte de lo que se borra:

```ts
type ConfirmRow = { title?: string; path: string; detail?: string; bytes: number };
{ step: 'confirm'; nodes: NodeId[]; rows: ConfirmRow[]; mode; origin: 'cart' | 'suggestions' }
```

- Desde «Para borrar», `rows` son las marcas con su ruta (lo de hoy: `getNode` por marca, son pocas).
- Desde Sugerencias (`Explorer.openSuggested()`): si `list.generation` es menor que la del árbol, primero se vuelven a pedir las sugerencias; después una fila por sugerencia seleccionada con su título (D5), `commonPath` (con `~` en macOS, `displayPath`), el detalle («23 carpetas» si `folders > 1`, «312 elementos» si es una regla de contenido con varios nodos) y `bytes`. Sin `getNode`.
- El título del diálogo: «Borrar N elementos · total» desde el carrito, «Borrar N sugerencias · total» desde Sugerencias.
- `deleting`, `result` y `rejected` no cambian: el avance cuenta nodos («Borrando 3 de 312…») con el total de bytes de las filas; el resultado se pinta con el informe, que ya trae nombre y estado por nodo. Desde Sugerencias el resultado lista los elementos con fallos y resume los borrados enteros en una línea («Se borró todo lo demás: 57,1 GB»), para no pintar cientos de filas iguales.
- «Eliminar definitivamente…» (`noTrashOffer`) pide `getNode` solo de los nodos sin Papelera para sus rutas (pocos) y vuelve a la confirmación con filas por nodo, como hoy.
- `DeletePathList` gana `title` y `detail` opcionales por fila (spec de `design-system`).

Alternativa descartada: una `ConfirmItem` por nodo con `getNode` de cada uno (hasta 10.000 llamadas y una lista ilegible).

### D4 · «Para borrar» tras borrar sugerencias

La selección de Sugerencias no toca el carrito (decisión 1), pero borrar puede afectar a lo marcado:

- Una marca **dentro** de un nodo borrado ya no existe: `remainingCart` la quita si algún id de su `chain` está entre los borrados (`removedIds` del informe), además de las borradas directamente.
- Una marca que **contiene** un nodo borrado encoge: tras un borrado desde Sugerencias se vuelve a pedir `getNode` de las marcas que quedan (pocas) para poner al día sus bytes; si alguna ya no existe, sale con el aviso de hoy.

### D5 · Textos por regla y prueba de cobertura

En `es.ts` y `en.ts`, `suggest.rules: Record<RuleId, { title: (folders: string, n: number) => string; text: (days: string | null) => string }>`, más los grupos (`dev`, `caches`, `system`, `downloads`), las etiquetas de seguridad y los textos de la pantalla. Los títulos siguen el canvas («Xcode DerivedData», «Cachés de usuario», «node_modules (23 carpetas)»); la explicación de una regla con `older_than_days` usa los días que da el backend.

`ui/src/lib/suggest/rules.test.ts` lee `rules/suggestions.toml` del repo (con `node:fs`, en Vitest) y extrae los `id` con una expresión regular (sin dependencia de TOML en la UI): falla si un `id` no tiene textos en `es` o `en`, o si sobra alguno. Una regla que la UI no conozca (un backend más nuevo) se muestra con su `id` como título y sin explicación.

### D6 · Resumen y espacio libre

El resumen usa la misma cuenta que la barra de la unidad del Explorador: libre actual + seleccionado, más lo que hay en la Papelera si hay algo (con el texto que nombra vaciarla). Así «Revisar y borrar…» con la Papelera no promete espacio que no se libera hasta vaciarla. Los textos: «5 de 8 sugerencias · hasta 328 GB libres al borrarlas» y, con Papelera, «… al borrarlas y vaciar la Papelera». Sin unidad (análisis de una carpeta en un disco que ya no está), solo «5 de 8 sugerencias».

### D7 · La tarjeta de la Papelera

Sale de `explorer.trash` (`TrashInfo`, ya leído en segundo plano): `available` con `totalBytes > 0` → tarjeta con el tamaño y «Vaciar Papelera…» (llama a `openEmpty`, el mismo diálogo de 2.5); `noAccess` → tarjeta con la explicación y el mismo botón, que abre el diálogo sin acceso con «Abrir la Papelera»; `available` vacía o `noTrash` → sin tarjeta. Mientras se lee, sin tarjeta (no se reserva hueco). Va al final, en su propia sección con el nombre de la Papelera del SO.

### D8 · Componentes y canvas

- `SuggestionCard` (casilla, título, `Badge` safe / review, ruta mono recortada por el centro con `truncateMiddle`, explicación, tamaño) y `SelectionSummary` (tarjeta `accent`, total grande mono, detalle, dos `Button` secundarios, uno principal y la nota) en `ui/src/lib/components/`, con sus pruebas en `components.dev.test.ts` y en `/catalog` antes de usarlos. Si el canvas necesita un tamaño nuevo (el total grande del resumen, el ancho de la columna), se añade antes a `tokens.json`.
- Canvas: `Sugerencias.dc.html` gana un ajuste de escenario (`normal`, `cargando`, `vacia`, `ninguna`, `sin-acceso`, `confirmar`) y envoltorios `Sugerencias*.dc.html` como los del Explorador; `Explorer.dc.html` gana el alcance `4.1b` (el de 3.3c más «Sugerencias · <total>» en la cabecera). Mesas y capturas: `04-sugerencias-macos.png` y `04-sugerencias-windows.png` regeneradas; nuevas `04.1-cargando`, `04.2-sin-sugerencias`, `04.3-ninguna`, `04.4-papelera-sin-acceso`, `04.5-confirmar`, `04.6-explorador-acceso`.

### D9 · Fixtures del mock

Los fixtures de 4.1a nombran rutas del árbol y el mock calcula tamaños y carpetas a partir de él. Para la mesa normal hacen falta más sugerencias:

- macOS: `xcode-derived-data`, `user-caches`, `node-modules` (varias carpetas, 60 días), `simulator-caches` y una «Revisar» (`xcode-archives` o `xcode-device-support`), `homebrew-cache` si cabe.
- Windows: `user-temp`, `nuget-cache`, `node-modules` (varias, bajo `source`).

Las carpetas que falten se añaden partiendo hojas que ya existen (p. ej. `monorepo-api` pasa a tener `node_modules` y el resto como ficheros sueltos), **sin cambiar ningún total** y por debajo de lo que se ve al abrir el Explorador en la raíz. Aun así, las capturas que enseñen esas carpetas pueden cambiar: se revisan una a una antes de regenerarlas.

### D10 · Pruebas

- Vitest: `suggest.test.ts` (grupos y orden, totales, selección por defecto y por regla, resumen con y sin Papelera, filas de la confirmación, detalle por regla), `rules.test.ts` (D5), `deletion.test.ts` (confirmación agrupada, resultado resumido, oferta sin Papelera), `cart.test.ts` (marcas dentro de un nodo borrado).
- Playwright con el mock (`ui/e2e/suggestions.test.ts`): capturas de cada estado en macOS y en Windows (`&drives=windows`), selección inicial, «Solo las seguras», «Ninguna», teclado, confirmación agrupada, borrar a la Papelera con el aviso y «Deshacer», `?suggest=none`, `&suggestFail` con «Reintentar», la tarjeta de la Papelera (`perm=missing` para sin acceso) y una sugerencia con un nodo protegido forzado que el mock rechaza con `protected`. `i18n.test.ts`: la pantalla en inglés.
- Sin pruebas de Rust nuevas: la guarda de `delete_nodes` ya tiene las suyas; se ejecuta `cargo test` igualmente.

## Risks / Trade-offs

- [`+page.svelte` crece aún más] → la pantalla y la lógica van fuera (`Suggestions.svelte`, `lib/suggest/`); en la página solo el cambio de vista, el acceso de la cabecera y el título agrupado del diálogo.
- [Sugerencias desfasadas: `delete_nodes` rechaza toda la petición si un nodo ya no existe (`noSuchNode`)] → se vuelven a pedir si la `generation` cambió antes de abrir la confirmación; si aun así llega `noSuchNode`, el diálogo lo explica (como hoy) y al cerrarlo se piden de nuevo.
- [Borrar una sugerencia de miles de nodos] → `delete_nodes` ya reporta por nodo y con avance; el resultado se resume (D3). El tope de 10.000 nodos de 4.1a hace que una sugerencia enorme no borre todo lo de su carpeta: la explicación no promete «todo».
- [Preseleccionar las seguras] → sigue habiendo confirmación con la lista y la Papelera preseleccionada; las «Revisar» nunca se preseleccionan.
- [Los árboles simulados cambian (D9)] → solo hojas por debajo del primer nivel visible, mismos totales; se revisan las capturas que cambien.

## Migration Plan

Sin migración: no cambian ficheros guardados, IPC ni reglas. Se puede revertir quitando el acceso de la cabecera.

## Impacto en docs/

- `docs/01-funcional.md`: RF-SUG-2 (textos de cada regla en la UI y etiquetas en los dos idiomas, desde 4.1b), RF-SUG-3 (selección propia, seguras preseleccionadas, «Revisar y borrar…», confirmación por sugerencia), RF-DEL-10 (la tarjeta de la Papelera en Sugerencias) y el flujo de §5 (Explorador ⇄ Sugerencias con «Sugerencias · total»). Decisión nueva en §7 con las cuatro decisiones del usuario.
- `docs/02-arquitectura.md`: §3 / §6 (la pantalla como vista de la ruta del Explorador y `lib/suggest/`; la división en layout como mejora posible), §4.7 (los textos ya están en la UI) y §7 (pruebas nuevas).
- `docs/03-planificacion.md`: 4.1b con la capacidad `folder-explorer` añadida y, al archivar, marcado como hecho con su resumen en §5.
- `docs/04-diseno-ui.md`: §2.6 (`SuggestionCard`, `SelectionSummary`, `DeletePathList` con título y detalle), §2.9 (glosario: «Sugerencias», «Seguro» / «Safe», «Revisar» / «Review», grupos), §3 (estados de Sugerencias sin «herramienta externa no disponible»: cargando, normal, sin sugerencias, todas desmarcadas, error, Papelera sin acceso, confirmación agrupada, Windows) y el estado de validación.
- `docs/design-hifi/`: capturas `04-*` regeneradas y nuevas (D8), `README.md` con las mesas y la versión del canvas, y `sources/` actualizado.
- `ui/fixtures/README.md`, `README.md` y `AGENTS.md`: los fixtures ampliados (D9) y los parámetros nuevos del mock.

### Cambios al implementar

- **Canvas (versión 40)**: las rutas de ejemplo siguen el árbol del canvas y del mock (`~/Library/Developer/DerivedData`, sin `Xcode/`). Sin acceso a la Papelera, el resumen no la cuenta (no se sabe cuánto ocupa). El aviso vacío y la tarjeta de la Papelera comparten columna, de `suggest.empty-max` de ancho.
- **Tokens nuevos** `suggest.*` (`list-min`, `summary-min`, `empty-max`, `total-w`, `total-h`) para el reparto de la pantalla y la forma del total mientras carga.
- **`Skeleton` gana la variante `suggestion`**: la fila no se parecía a la mesa 04.1. Queda en el catálogo, en la tarjeta de Sugerencias.
- **Orden de la confirmación**: el de la pantalla (grupo y tamaño, `inScreenOrder`), no el del backend (solo tamaño).
- **Resultado resumido**: la fila que resume lo borrado entero dice «N elementos más» con lo liberado; solo se resume con dos o más.
- **Mock**: `&suggestDelay=<ms>` (estado cargando) y `&suggestFail=once` (para «Reintentar»).
- **Capturas e2e**: con la tolerancia del 1 % casi ninguna fallaba aunque cambiaran (el botón de la cabecera, el contenido de `CoreSimulator` bajo el velo de un diálogo, y un logo ya desfasado en las de Unidades). Se regeneraron con `--update-snapshots=all` y se revisaron, como pide §7 de `02-arquitectura.md`.
