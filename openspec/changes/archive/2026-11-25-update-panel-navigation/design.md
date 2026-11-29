# Design

## Context

Hoy, en el panel «Dentro de …» de `routes/explore/[scanId]/+page.svelte`:

- **`FolderRow`**:
  - Es una `option` dentro del `listbox`.
  - Su `onclick` llama a `onselect`.
  - Con `openLabel`, muestra a la derecha un `IconButton` chevron que está fuera del orden de tabulación y llama a `onopen`.
  - Con `file`, muestra el icono de fichero.
- **Modelo de fila** (`ui/src/lib/explore/panel.ts`): `PanelRow` ya trae lo necesario:
  - `enter?: NodeId` (definido solo si la carpeta tiene algo dentro).
  - `file`, `dim` («Otros ficheros») y `selection`.
- **Teclado**: lo resuelve `list-keys.ts` (`listKey`). Intro llama a `enter(row.enter)`, el mismo camino que el chevron.
- **Botón de subir**: es un `IconButton` `ArrowUp` dentro de `.children-head`, a la izquierda del título. Su nombre accesible es `t.explore.panel.up(parentName)`.
- **`Button`**: no admite icono. Solo recibe `children`.

No hay cambios de backend ni de IPC: todo lo que hace falta ya llega en `ChildEntry`.

## Goals / Non-Goals

**Goals:**
- El clic en la fila reutiliza el mismo `enter()` que Intro, para que ratón y teclado lleguen al mismo estado: foco, selección, anuncio y animación del icicle.
- `FolderRow` sigue siendo presentacional y sin textos: la pantalla decide si una fila se puede abrir.

**Non-Goals:**
- Cambiar `listKey`, el icicle o el estado del Explorador (`state.svelte.ts`).
- Mover el foco de teclado tras entrar con el ratón de forma distinta a como ya lo hace Intro.

## Decisions

### D1. API de `FolderRow`: `openable` + `icon`, sin botón

- Se quitan `openLabel` y el `IconButton`.
- Se añade `openable?: boolean`. Con él, el clic en la `option` llama a `onopen`. Sin él, llama a `onselect`.
- `file?: boolean` pasa a ser `icon?: 'folder' | 'file'`. Los dos iconos son decorativos (`aria-hidden`), de `icon.14` y en `text.secondary`, en el hueco de `target.dense` que ya ocupa el de fichero. Sin `icon` («Otros ficheros»), el hueco se reserva vacío para que el tamaño y la barra queden alineados con las demás filas. Esto se decidió al revisar las mesas: sin el hueco, la barra de «Otros ficheros» era más larga que las demás.
- La pantalla calcula los valores a partir de `PanelRow`:
  - `openable = row.enter !== undefined`.
  - `icon`: `'file'` si `row.file`, ninguno si `row.dim`, y `'folder'` en el resto.

*Alternativa descartada*: dejar solo `onselect` y que la pantalla decida dentro si entra o selecciona. Funciona, pero la spec de la fila (`design-system`) dice que avisa de apertura, y en `/catalog` se podrían probar los dos caminos sin pantalla. Un `openable` explícito también es más claro que deducirlo de que exista `onopen`.

### D2. El clic entra por el mismo camino que Intro

`onopen={() => enter(row.enter)}`. Así se hereda todo lo que ya hace Intro:

- Cierra el menú.
- Llama a `explorer.focus()`, que selecciona la carpeta.
- Anima el icicle.
- Anuncia «Mostrando Users».

El clic derecho no cambia: selecciona y abre el menú, también en carpetas que se pueden abrir.

### D3. Botón de subir: `Button` fantasma denso con icono, en su propia línea

- `Button` gana `icon?: Component`: un `Icon` decorativo de `icon.14` antes del texto, del mismo color, con `space.6` de separación. La etiqueta recorta con puntos suspensivos (`min-width: 0`) para que un nombre largo no rompa el panel.
- Se pinta en `.children-head` como primera línea, encima de la fila título + contador:
  - Variante `ghost`, `size="dense"` e `icon={ArrowUp}`.
  - Texto: `parentName`.
  - `aria-label={t.explore.panel.up(parentName)}`.
  - `title={parentName}`.
- El nombre accesible «Subir a Users» contiene el texto visible «Users», así que cumple WCAG 2.5.3.
- No hacen falta textos nuevos.
- En la raíz no se pinta y la lista sube una línea.

*Alternativas descartadas*:
- Texto visible «Subir a Users»: es más largo y se recorta antes.
- Mantener el `IconButton` y añadir el nombre al lado: serían dos elementos para una sola acción.
- Fila «..» dentro del `listbox`.
- Quitar el botón: RF-EXP-4 lo exige y la lista es la alternativa accesible al Canvas.

### D4. El canvas cambia en todos los alcances

- La fila con icono de carpeta y el botón de subir con texto sustituyen a lo anterior en los alcances `1.5`, `2.1` y `completo` de `Explorer.dc.html`. No se crea un alcance nuevo, porque el diseño anterior deja de ser referencia.
- Se reexportan las mesas cuyos píxeles cambian: 3.19–3.32 y las del alcance `completo` con panel (`03-explorador.png` y 3.1–3.8). Las de 1.4b (3.9–3.18), que no tienen panel, salen idénticas. Es la versión 21 del canvas. Se comprueba con una mesa de control igual píxel a píxel para descartar las que no cambian.
- El usuario valida las mesas antes de maquetar.

### D5. Textos

- Se borra `explore.panel.open` de `es.ts` y `en.ts`.
- `explore.panel.up` no cambia.
- La ayuda de uso del Explorador («Clic: entrar · clic derecho: acciones · Retroceso: subir») ya describe el nuevo comportamiento de la lista, así que no cambia.

## Risks / Trade-offs

- **[Riesgo] Seleccionar un hijo con algo dentro sin entrar en él ya no se puede hacer con el ratón.** → Al entrar, la tarjeta muestra la misma carpeta, y siguen ↑/↓ y el clic derecho. Es lo mismo que pasa en el icicle.
- **[Riesgo] 2.2 pondrá una casilla en `leading`.** → Es hermana de la `option`, no hija, así que su clic no llega a `onopen`. Queda anotado para que 2.2 lo pruebe.
- **[Riesgo] Las capturas `-win32` cambian y hay que regenerarlas en el PC con Windows.** → Va en la tarea de Windows.
- **[Trade-off] Las carpetas vacías o sin permiso llevan el mismo icono que las que se abren**, aunque su clic solo selecciona. Se acepta: el icono dice qué es la fila y el icicle se comporta igual.

## Impacto en docs/

- **`docs/01-funcional.md`**:
  - RF-EXP-2: el clic en una fila de la lista entra, como en un bloque.
  - RF-EXP-4: el botón «Subir a …» muestra el destino en su propia línea.
  - RF-EXP-7: con el teclado se selecciona sin entrar.
  - RF-EXP-10: icono de carpeta y de fichero en la lista.
- **`docs/03-planificacion.md`**:
  - Fila nueva 2.1b `update-panel-navigation` en el hito 2.
  - Lista ordenada y §5 «Siguiente paso»: este change antes de 2.2.
- **`docs/04-diseno-ui.md`**:
  - §2.6: `Button` con icono opcional; `FolderRow` con icono de carpeta o de fichero, `openable` y sin botón.
  - Nota «Explorador en 2.1b».
  - Accesibilidad de la lista: el clic entra y las flechas seleccionan.
  - §2.9: se quita «Entrar en Users / Open Users».
  - §4: versión del canvas.
- **`docs/design-hifi/`**: mesas reexportadas (D4), `sources/Explorer.dc.html` y `README.md` con la versión nueva del canvas y lo que cambia.
- **`docs/02-arquitectura.md`**: no cambia, porque no hay cambios de módulos, IPC ni modelo de datos.
