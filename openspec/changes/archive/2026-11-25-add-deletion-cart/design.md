# Design

## Context

Lo que ya existe y condiciona el enfoque:

- **Estado del Explorador** (`ui/src/lib/explore/state.svelte.ts`): clase `Explorer` con la vista (`View`: `ancestors` del foco y `nodes` con `parent` como índice), los hijos del foco (`FolderChildren`) y la selección como nodo (`{ node } | { otherOf }`). Cada cambio de foco sustituye vista e hijos.
- **Datos que ya llegan del backend**: `id`, `name`, `bytes`, `kind`, `isFile` y `protected` en `ViewNode`, `ChildEntry` y `NodeDetail`; el espacio de la unidad en `Drive.space`. La protección es una marca del backend (2.1), heredada al bajar, y **todo antepasado de una protegida está protegido**: marcar una carpeta libre nunca arrastra una protegida.
- **Panel** (`panel.ts`): `PanelRow` con `selection`, `locked`, `dim`, `enter`, `label`. `FolderRow` reserva el hueco `leading` para la casilla (2.1b dejó el clic en la `option`, así que la casilla queda fuera de ella).
- **Menú** (`menu.ts`, `ContextMenu.svelte`): `MenuItem` con `disabled` y `shortcut`, sin motivo. `nextEnabled` ya salta los deshabilitados.
- **Icicle** (`lib/viz/icicle/`): dibujo en Canvas 2D con `DrawState`, teclas puras en `keys.ts` (`keyAction`), capa accesible con `blockLabel(index)` y una región viva (`announcement`).
- **`UsageBar`** ya pinta el segmento `marked` rayado; el Explorador le pasa solo `used`. **`Chip`** y **`Checkbox`** existen desde 0.3.
- **Canvas**: `Explorer.dc.html` (versión 21) ya modela el marcado en el alcance `completo` (`blockReason`, `toggle`, `cart`), con casilla deshabilitada en «Otros ficheros» y «Quitar de «Para borrar»».

02-arquitectura §6 fija que **las marcadas viven solo en la UI hasta confirmar**. Este change no toca el núcleo ni el IPC.

## Goals / Non-Goals

**Goals:**
- Una sola fuente de verdad del carrito, pura y probada con vitest, que usan la lista, el icicle, el menú, Espacio, la barra «Para borrar» y la barra de la unidad.
- Saber si algo está dentro de una marcada en O(profundidad), sin pedir nada al backend.
- Que 2.3 reciba la lista de `NodeId` marcados sin rehacer nada.

**Non-Goals:**
- Comprobar la protección en el backend: no hay borrado. La guarda (`Protector::guard`) la llama `delete_nodes` en 2.3, con su prueba de ruta protegida rechazada.
- Persistir el carrito o sincronizarlo con el árbol tras un borrado (2.3 lo vacía o lo poda al recibir la nueva `generation`).

## Decisions

### D1 · Carrito puro en `lib/explore/cart.ts`

```ts
type Mark = { id: NodeId; name: string; bytes: number; kind: Kind; isFile: boolean;
              /** Ids from the root to the parent of `id`. */ chain: NodeId[] };
type Cart = { marks: Mark[] };   // in marking order (the order of the chips)
```

Funciones puras (inmutables, devuelven un `Cart` nuevo):

- `coveringMark(cart, chain, id)`: la marca que es `id` o uno de sus antepasados (`chain`), o `undefined`. Con un `Set` de ids marcados es O(profundidad).
- `markReason(item, cart, chain)`: `'protected' | 'loose' | 'inside' | undefined` — el motivo para no poder marcar (el orden importa: protegida, ficheros sueltos, dentro de una marcada), como `blockReason` del canvas.
- `toggle(cart, item, chain)`: si `item` está marcado, lo quita; si `markReason` da motivo, no cambia nada (defensa en profundidad, aunque la UI ya deshabilite); si no, lo añade y quita toda marca cuya `chain` contenga `item.id` (sus descendientes).
- `remove(cart, id)`, `total(cart)`, `ids(cart)` (para 2.3).

La `chain` sale de lo que ya hay: para una fila de la lista, `view.ancestors` (ids hasta el foco, incluido); para un bloque del icicle, `view.ancestors` sin el foco más la cadena de `parent` dentro de la vista. `chainOfBlock(view, index)` y `chainOfChild(view)` viven en `cart.ts` y se prueban con las vistas del mock.

*Alternativas descartadas*:
- **Carrito en el backend** (`mark_node` / `get_cart`): contradice 02-arquitectura §6, añade IPC y no aporta nada en 2.2; el backend volverá a comprobarlo todo al borrar.
- **Pedir `get_node` para conocer la ruta**: un viaje al backend por casilla, y la ruta no basta para saber la ascendencia sin normalizar.
- **Guardar solo ids y preguntar al backend «¿es antepasado?»**: el rayado del icicle lo consulta en cada dibujo.

### D2 · Estado en `Explorer`

`Explorer` gana `cart = $state<Cart>({ marks: [] })` y `toggleMark(target)` / `unmark(id)`, donde `target` es una fila o un bloque (se resuelve a `Mark` + `chain` con D1). Derivados: `markedBytes` y el método `isMarked(id)` (en la implementación, un `Set` derivado chocaba con la regla `svelte/prefer-svelte-reactivity` de ESLint; con pocas marcas, recorrerlas basta). El carrito vive lo que vive el `Explorer`: se pierde al reanalizar, volver a Unidades o recargar la ventana (fuera de alcance en la propuesta).

### D3 · Qué se puede marcar en cada sitio

| Elemento | Casilla | Menú | Espacio |
|---|---|---|---|
| Carpeta o fichero grande libre | habilitada | «Marcar para borrar» | marca |
| Marcado | marcada | «Quitar de «Para borrar»» | desmarca |
| Dentro de una marcada | marcada y deshabilitada | deshabilitado · «Ya incluida en una carpeta marcada» | nada |
| Protegido | deshabilitada | deshabilitado · «Protegida: no se puede borrar» | nada |
| «Otros ficheros» | sin casilla (hueco) | deshabilitado · «Ficheros sueltos: no se pueden marcar en bloque» | nada |
| Foco (fila superior del icicle) | — | según su caso (la raíz siempre está protegida) | según su caso |

Decisión del usuario (2026-11-25): «Otros ficheros» no se marca y no lleva casilla. El canvas la dibujaba deshabilitada; se corrige (D8).

### D4 · Casilla en la fila

- `FolderRow` gana `marked?: boolean` (nombre tachado, `text-decoration: line-through`) y `mark?: { checked, disabled, label, ontoggle }`, que sustituye al snippet `leading` (no lo usaba nadie). La casilla es el `Checkbox` de 0.3, fuera de la `option`, así que su clic no llega al `onclick` de la fila (spec: «La casilla no entra en la carpeta»). Se añade `event.stopPropagation()` por si el `li` gana manejadores.
- El hueco de la casilla se reserva siempre (también sin casilla, «Otros ficheros») con el ancho de `control.check`, el de la propia casilla.
- La casilla tiene `tabindex="-1"`: la lista sigue siendo un único punto de tabulación y se marca con Espacio sobre la fila (RF-EXP-7). Su nombre accesible es «Marcar <nombre> para borrar».
- `PanelRow` gana `target` (lo que marca; ninguno en «Otros ficheros»), `marked`, `inherited` (marcada por un antepasado) y `reason` (por qué no se puede marcar), calculados en `panel.ts` con el carrito y la `chain` del foco.

### D5 · Espacio

- Icicle: `keyAction` devuelve `{ type: 'mark', index }` para `' '`; la pantalla llama a `explorer.toggleMark` y hace `preventDefault` para que la página no se desplace.
- Lista: `listKey` (`list-keys.ts`) gana Espacio con el mismo efecto sobre la fila activa.
- Si el elemento no se puede marcar, Espacio no hace nada pero se anuncia el motivo por la región viva (es la única señal para quien no ve la casilla deshabilitada).

### D6 · Menú contextual

- `MenuItem` gana `detail?: string`: una línea bajo el texto en `text.secondary` (`type.size.12`), parte del nombre accesible (`aria-label` = texto + motivo). Así se dibuja en la mesa 3.2.
- La pantalla antepone `{ id: 'mark', label, icon: SquareCheck, shortcut: t.explore.menu.spaceKey, disabled, detail }` y un separador no hace falta (el canvas no lo tiene).

### D7 · Rayado en el icicle y anuncio

- `DrawState` gana `marked: ReadonlySet<string>` con las claves de los bloques rayados. La pantalla calcula los índices con `markedBlocks` (O(bloques): cada bloque pregunta a su padre) y `Icicle` los pasa a claves, que siguen valiendo mientras la vista anima hacia la siguiente.
- Un bloque marcado se rellena con su `kind.*` y encima se trazan líneas de `accent` a 135°, de `icicle.stripe` (7 px, token nuevo con su entrada en `/catalog`) de grosor y separadas otro tanto, recortadas al bloque (como `repeating-linear-gradient(135deg, …)` del canvas). En la implementación se descartó `ctx.createPattern`: el contexto que graba las llamadas en las pruebas no lo tiene, y con las líneas la prueba ve qué bloques se rayan. El coste es un trazo por bloque marcado.
- `itemLabel` gana `marked` y añade «, marcada» / «, marcado» (después de «protegida», que no puede coincidir).
- Región viva propia de la pantalla para marcar y desmarcar: «Caches marcada para borrar. Total: 108 GB» / «Caches quitada de «Para borrar». Total: 78,7 GB», o el motivo si no se puede marcar. La del icicle sigue anunciando los cambios de foco.

### D8 · Canvas

- `Explorer.dc.html`: el ajuste «alcance» gana `2.2`: como `completo`, ocultando lo que llega después (desplegable de unidad, «Sugerencias», segmento y leyenda «En Papelera», «Vaciar Papelera…», «¿Qué es esto?» y su separador), con «Revisar y borrar…» siempre deshabilitado y la línea «→ hasta N GB libres al borrar lo marcado» (sin la Papelera). La ayuda de uso pasa a «Clic: entrar · clic derecho: acciones · Espacio: marcar».
- En todos los alcances con casillas, «Otros ficheros» pierde la casilla (hueco reservado) y las protegidas la tienen deshabilitada.
- El panel «Para borrar» deja la columna derecha y pasa a ser una barra al pie de la pantalla, a todo el ancho, que solo aparece con algo marcado (D10), en los alcances `2.2` y `completo`. Los avisos suben por encima de ella mientras se ve.
- Mesas nuevas (alcance `2.2`, canvas versiones 22 a 24): 3.33 sin marcadas (raíz de macOS, protegidas deshabilitadas, sin barra); 3.34 marcadas (`Developer` y `Caches` en `Library`: rayado, tachado, barra de la unidad y barra «Para borrar»); 3.35 menú de un bloque con «Marcar para borrar» y «Espacio»; 3.36 menú de `System` con el motivo; 3.37 dentro de `Developer` marcada (casillas heredadas, «Otros ficheros» tachado sin casilla); 3.38 Windows 11 con `Docker` y `Temp` marcadas; 3.39 Windows 11, menú de `AppData` con el teclado; 3.40 y 3.41 diecisiete marcadas, barra recogida con «+12» y desplegada con «Ver menos». Se reexportan las del alcance `completo` que cambian (`03-explorador.png`, `03.1`–`03.8`; `03.27` sale distinta solo por el suavizado). El usuario valida las mesas antes de maquetar.

### D10 · Barra «Para borrar» al pie

Decisión del usuario (2026-11-25), al revisar las mesas: el panel bajo la lista competía con ella por el alto (la pantalla mide `100dvh` y la lista se encoge hasta tres filas). La barra:

- Es una fila propia de la rejilla de la pantalla, debajo de las dos columnas, así que nunca tapa la lista ni el icicle; la lista recupera su alto al desaparecer la barra.
- Componente presentacional `CartBar` (en `/catalog` antes de usarse): título, total, chips y botón principal en una fila. Los chips van en una línea (`max-width` de chip y nombre recortado con `title`); cuántos caben lo mide la propia barra con un `ResizeObserver` sobre la lista de chips (no una estimación por caracteres, como en el canvas). Los que no caben se resumen en «+N» (`aria-expanded`, anunciado «Ver las N restantes»), que despliega la barra en varias líneas con alto máximo y desplazamiento propio; «Ver menos» la recoge. Quitar un chip devuelve el foco al chip siguiente (o al anterior, o a la lista si era el último).
- Se ve siempre (decisión del usuario durante la implementación, canvas versión 24): al principio solo aparecía con algo marcado, y entonces la lista encogía al marcar la primera. Sin marcadas muestra «0 B», la ayuda para marcar (`empty`) en el sitio de los chips y el botón deshabilitado; hasta dos líneas de ayuda caben en el alto de la fila de chips (`target.min`), así que el alto no cambia.
- El `Toast` se coloca siempre encima de la barra.

*Alternativas descartadas*: dejar el panel bajo la lista (canvas validado; le quita filas a la lista), meterlo en la tarjeta de espacio (junta causa y efecto, pero la lista de chips necesita un desplegable aparte) y una pestaña en la columna derecha (oculta lo marcado mientras se navega).

### D9 · Barra y «libre tras borrar»

`UsageBar` recibe `used = usedBytes − marcado` (acotado a 0) y `marked`. La línea usa `availableBytes + marcado` y solo se muestra con algo marcado. El total marcado es la suma de las marcas (ya sin descendientes), así que no se cuenta nada dos veces; los hardlinks y los ficheros compartidos entre marcas no se descuentan (ver riesgos). En 2.3, con la Papelera, la línea pasa a decir «y vaciar la Papelera» como en el canvas.

## Estados de UI cubiertos (04-diseno-ui §3)

Explorador «con marcadas» (y sin marcadas), «menú contextual abierto» con «Marcar para borrar», protegida no marcable, dentro de una marcada, muchas marcadas (barra recogida y desplegada), Windows 11. Implementa las mesas 3.33–3.41 de `docs/design-hifi/` ([03.34-carrito.png](../../../docs/design-hifi/03.34-carrito.png), [03.40-carrito-muchas.png](../../../docs/design-hifi/03.40-carrito-muchas.png)…); las 3.1 y 3.2 del alcance `completo` muestran lo mismo con lo que llega en 2.3–4.4.

## Risks / Trade-offs

- [El total marcado puede sobrestimar lo que se libera (hardlinks, ficheros en uso, APFS con clones)] → El texto dice «hasta»; 2.3 recalcula con lo realmente borrado (RF-DEL-7).
- [Una marca cuya `chain` se construye mal no desmarca a sus descendientes] → Pruebas de `cart.ts` con las vistas del mock en varios focos y la propiedad «nunca hay dos marcas donde una es antepasada de otra» tras secuencias aleatorias de `toggle`.
- [Espacio en la lista entra en conflicto con la casilla nativa] → La casilla no recibe el foco (`tabindex="-1"`); Espacio solo lo maneja `listKey`. Prueba e2e: Espacio marca una vez, no dos.
- [El rayado cuesta en árboles grandes] → Un trazo extra solo en los bloques marcados (como mucho los visibles); la medida RNF-2 del árbol `huge` (`perf.test.ts`) sigue pasando.
- [La UI deja marcar algo protegido por un fallo] → No borra nada en 2.2; en 2.3 la guarda del backend lo rechaza siempre (RF-PRT-2).

## Migration Plan

Sin migración: estado nuevo solo en memoria de la UI. Para deshacer el change basta con revertirlo.

## Impacto en docs/

- `docs/01-funcional.md`: RF-DEL-1 (casilla, menú y Espacio; lo de dentro de una marcada no se marca por separado; «Otros ficheros» no se marca), RF-DEL-8 (bloqueo hecho en 2.2), RF-EXP-5 («Marcado» y «libre tras borrar» desde 2.2, sin Papelera hasta 2.3) y decisión nueva en §7 sobre «Otros ficheros».
- `docs/02-arquitectura.md`: §6 (carrito en `lib/explore/cart.ts`, la `chain` de cada marca, qué se puede marcar, y el punto 8 del menú: «Marcar para borrar» ya existe); §7 pruebas de UI del carrito.
- `docs/03-planificacion.md`: fila 2.2 marcada como hecha con lo que cubre y §5 «Siguiente paso» a 2.3.
- `docs/04-diseno-ui.md`: §2.6 (`FolderRow` con casilla y marcado ✅ 2.2, `ContextMenu` con motivo, `CartBar` nuevo, `Icicle` marcado ✅ 2.2), §2.7 (Espacio en el icicle y la lista; casilla fuera del orden de tabulación), §2.9 glosario («Marcar para borrar», «Quitar de «Para borrar»», «Para borrar», «Revisar y borrar…», motivos), nota «Explorador en 2.2», §4 nivel 2 con las mesas nuevas.
- `docs/design-hifi/`: alcance `2.2`, barra «Para borrar» al pie, mesas 3.33–3.41, reexportadas y `sources/` con las versiones 22 a 24 del canvas.
- `docs/01-funcional.md` §7: decisión nueva sobre la barra «Para borrar» al pie (sustituye al panel del canvas validado).
- `docs/04-diseno-ui.md` §2.9: glosario con «Marcar para borrar», «Quitar de «Para borrar»», «Para borrar», «Revisar y borrar…», «+N» / «Ver las N restantes» / «Ver menos», «Marcado», «libre tras borrar» y los motivos.
- `docs/02-arquitectura.md` §7: nota sobre la tolerancia del 1 % de las capturas y `--update-snapshots=all` (al regenerar las referencias de este change, `--update-snapshots` a secas no reescribía las que pasaban dentro de la tolerancia).
- `README.md`: estado del hito 2 y lo que hace el Explorador.
- Specs del change: el ejemplo de «libre tras borrar» pasa de 320 a 321 GB (la unidad del mock tiene 212,4 GB libres: 212,4 + 108,1 = 320,5).
- `ui/fixtures/README.md`: ninguno (los fixtures no cambian).
