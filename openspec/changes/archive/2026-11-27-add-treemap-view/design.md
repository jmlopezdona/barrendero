# Design

## Context

Ver proposal.md, «Why». Estado actual que condiciona el enfoque:

- **Datos**: `Explorer` (`lib/explore/state.svelte.ts`) pide en cada cambio de foco `get_view(scan, foco, DEPTH = 4, MIN_FRACTION = 0,003)` y `get_children`. La vista es una lista plana en orden por nivel y, dentro de cada nivel, por posición: cada nodo trae `parent` (índice), `level`, `bytes`, `kind`, `isFile`, `other`, `hasChildren`, `unreadable`, `protected`, y `offset` / `width` relativos al foco (pensados para el icicle). Una vista tiene como mucho 1.400 bloques. Lo recortado por pequeño no viene, así que los hijos de una carpeta pueden sumar menos que ella.
- **Estado compartido**: foco, selección (como nodo, con `blockOf` / `selectionOfBlock`), carrito, borrado, deshacer y Papelera viven en `Explorer`, no en el icicle. `Icicle.svelte` solo recibe `view`, `selected` (índice), `marked`, textos y callbacks. Un segundo componente con las mismas propiedades hereda todo el estado sin tocarlo, como prevé `docs/02-arquitectura.md` §6.
- **Icicle** (`lib/viz/icicle/`): `layout.ts` (vista → bloques en px), `tween.ts` (transición entre dos vistas por un bloque común, `cubicBezier`), `draw.ts` (Canvas 2D, `Measurer`, icono de fichero como `Path2D`, rayado de marcadas sin `createPattern`), `hit.ts` (bloque bajo el puntero), `keys.ts` (teclado sobre la vista, sin geometría) e `Icicle.svelte` (Canvas + capa de `<button>` con tabindex itinerante, tooltip, menú, `onframe` para RNF-2).
- **Alto**: `.body` usa `align-items: flex-start`; la columna `.map` mide lo que mide su contenido (ruta, icicle de alto fijo ≈ 257 px, leyenda). La columna derecha tiene el alto de la ventana y la lista se encoge.
- **Preferencias de la UI**: `panel-width.ts` guarda la proporción del panel en `localStorage` con un `Storage` inyectado; mismo patrón aquí.
- **Canvas**: `Explorer.dc.html` tiene el ajuste «alcance» (`1.4b` … `4.1b`); cada mesa fija el suyo, así que un alcance nuevo `4.2` no cambia las capturas anteriores.

## Goals / Non-Goals

**Goals:**

- Toda la geometría del treemap (disposición, px, punto bajo el puntero, transición) en lógica pura probada con vitest, como la del icicle.
- Reutilizar sin copiar lo que no depende de la geometría: `keys.ts`, `cubicBezier`, `Measurer`, el icono de fichero, el rayado, `Tooltip`, los textos accesibles y el menú.
- Ningún cambio en `Explorer`, en Rust ni en IPC.

**Non-Goals:**

- Generalizar el icicle y el treemap en un único componente con «estrategias» de disposición: los dos componentes comparten módulos puros, no un componente.
- Animar el cambio entre icicle y treemap.

## Decisions

### D1. Disposición *squarified* anidada, calculada en la UI desde la misma vista

`lib/viz/treemap/layout.ts`, puro:

```
layoutTreemap(view, { width, height }, metrics) -> Rect[]   // mismo orden que view.nodes
  Rect = { index, key, x, y, w, h, header: boolean, inner?: {x,y,w,h}, drawn: boolean }

  foco          = todo el área; cabecera de treemap.header px arriba; inner = el resto menos treemap.pad
  carpeta       con hijos visibles e inner ≥ treemap.nest-min (ancho y alto): cabecera + hijos
                sin sitio: lisa (header = false), sus descendientes drawn = false
  hijos         squarified (Bruls et al.) dentro de inner, en el orden de la vista (de mayor a menor),
                escalados a bytes del padre: se añade un hueco final = padre.bytes − Σ hijos
                (no se pinta) para que el área siga siendo proporcional
  separación    treemap.gap entre hermanos (se resta del rect de cada uno, como icicle.gap)
```

Se usa `bytes`, no `offset` / `width`: la anchura relativa del icicle es la misma proporción, pero `bytes` es más directo. Las claves (`keysOf` de `icicle/layout.ts`) se reutilizan para la animación.

- *Alternativas descartadas*: `d3-hierarchy` (dependencia nueva para ~80 líneas y no deja controlar el hueco de lo recortado como queremos); *slice-and-dice* (rectángulos alargados, peor lectura); pedir al backend una vista propia (más IPC y otra fracción mínima, fuera de alcance).
- *Hueco al final*: el último rectángulo del *squarified* es el resto no pintado. Al ir de mayor a menor, el hueco cae abajo a la derecha, como en el icicle cae a la derecha.

### D2. Etiquetas y mínimos por tokens

- Cabecera de una carpeta anidada: «nombre · tamaño» en una línea, recortado con «…» (`Measurer`), si su ancho ≥ `treemap.label-min`; si no, la franja va sin texto. «↑ » delante en la del foco fuera de la raíz.
- Hoja (fichero, «Otros ficheros», carpeta sin hijos visibles o lisa): nombre y, debajo, tamaño si caben a lo alto y a lo ancho (`treemap.label-min` × `treemap.leaf-label-min-h`), solo nombre si cabe una línea, nada si no.
- Rectángulos con ancho o alto por debajo de `treemap.draw-min` no se pintan ni tienen elemento accesible (`drawn = false`), con sus descendientes.

### D3. Bloques que no se pintan, fuera del teclado

`keys.ts` trabaja con índices de la vista. Un bloque `drawn = false` no debe recibir el foco del teclado (no se vería). `Treemap.svelte` envuelve `keyAction`: si la acción lleva a un índice no dibujado, la descarta (←/→ siguen buscando en la misma dirección el siguiente hermano dibujado del mismo nivel; ↓ busca el primer hijo dibujado). La lógica va a `treemap/keys.ts`, pura, con sus pruebas; `icicle/keys.ts` no cambia. Si la selección (por la lista) apunta a un bloque no dibujado, el treemap no pinta anillo y el Tab va al foco, como el icicle con un hijo sin bloque.

### D4. Componente `Treemap.svelte` con la interfaz de `Icicle.svelte`

Mismas propiedades (`view`, `selected`, `canGoUp`, `texts`, `label`, `blockLabel`, `tooltip`, `announcement`, `onselect`, `onenter`, `onup`, `oncontextmenu`, `marked`, `onmark`, `onframe`), sin `depth` (no tiene filas). La pantalla elige uno u otro con un `{#if}` y les pasa lo mismo, así que no hay lógica de pantalla duplicada: las props se construyen una vez en un objeto y se pasan con *spread*.

Capa accesible: un `<button>` transparente por bloque dibujado, en el orden de la vista (padres antes que hijos, así que los hijos quedan encima). El de una carpeta anidada cubre su cabecera y sus huecos; el del foco, solo su cabecera (clic = subir, D5). El hueco del foco lo atiende un elemento propio que solo selecciona el foco.

Clic: el mismo reparto que el icicle (`canEnter` → entrar; si no, seleccionar; cabecera del foco → `onup`). Puntero: `treemap/hit.ts` da el bloque más profundo bajo el punto (recorrido lineal de los ≤ 1.400 rectángulos en orden inverso; < 0,1 ms, sin índice espacial). Menú: clic derecho en el bloque; Mayús+F10 y la tecla de menú en la esquina inferior izquierda de su rectángulo, como el icicle.

### D5. La cabecera del foco sube; su hueco solo selecciona

En el icicle, la fila superior entera es el foco y un clic sube. En el treemap el foco es todo el mapa, así que «clic en el foco = subir» haría que un clic en el hueco de lo recortado sacara al usuario de la carpeta sin querer. Por eso solo la cabecera del foco sube (con «↑», como la fila superior del icicle) y el hueco selecciona el foco. En una carpeta anidada, cabecera y hueco son la carpeta: entran si tiene algo dentro.

### D6. Animación: transformación afín 2D por un bloque común

`treemap/tween.ts`, con la misma idea que `icicle/tween.ts`: las dos vistas se relacionan por un bloque común (el foco nuevo en la vista vieja al entrar; el viejo en la nueva al subir). La transformación es afín por eje (`x' = sx·x + tx`, `y' = sy·y + ty`) en vez de por posición y nivel. Comunes: de su rect viejo al nuevo; solo en la vieja: con la transformación y desvaneciéndose; solo en la nueva: desde donde la transformación las pone, apareciendo. Sin bloque común, fundido. Tras borrar, deshacer o vaciar (misma clave de foco, `generation` nueva), los comunes se mueven a sus nuevos rects y lo borrado se desvanece. Duración `resizeDuration()` y curva `cubicBezier(...tokens.motion.resize.easing)`, reutilizadas. Las etiquetas se pintan con el rect de cada fotograma, igual que en el icicle.

- *Alternativa descartada*: animar solo con un zoom de la imagen del Canvas. Se pixela y no vale para los cambios de tamaño tras un borrado.

### D7. Dibujo

`treemap/draw.ts`, sobre el mismo `Ctx` grabable que `icicle/draw.ts` para probarlo con vitest: relleno `kind.*`; cabecera de carpeta con el mismo color oscurecido (`treemap.header-shade`, opacidad de un `overlay` existente o token nuevo) para separar la franja de los hijos; «Otros ficheros» con `opacity.other`; fichero con `overlay.block-edge` e icono; rayado de `marked` (se extrae de `icicle/draw.ts` a una función compartida `stripes(ctx, rect)` sin cambiar su salida); anillo `focus.ring` del seleccionado; `brightness(1.12)` del resaltado; radio `radius.2` (los bloques del icicle usan 6, que en rects pequeños se come el contenido; se valida en el canvas). Espera a `document.fonts.ready`.

### D8. Alto del treemap

Con el treemap a la vista, `.map` pasa a `align-self: stretch` y el treemap ocupa `flex: 1 1 auto` con `min-height: var(--bz-treemap-min-height)` y mide su alto con `bind:clientHeight`. Lado a lado, el alto es el de la fila del cuerpo (el de la columna derecha, que ya llena la ventana); en columna (ventana estrecha), el mínimo. El icicle conserva su alto fijo y `.map` su `align-self` actual, así que las capturas del icicle solo cambian por el selector.

### D9. Selector `ViewToggle` y preferencia

- **Componente** `ui/src/lib/components/ViewToggle.svelte`: `options: { id, label, icon }[]`, `value`, `label` (nombre del grupo), `onchange(id)`. `role="radiogroup"` con un `role="radio"` por opción (`aria-checked`), tabindex itinerante (solo la elegida tiene `tabindex=0`), ←/→ (y ↑/↓) eligen y mueven el foco, Inicio / Fin a la primera / última. Patrón «radio group» de WAI-ARIA: elegir con las flechas es inmediato, porque cambiar de vista no tiene coste. Visual de control segmentado: `bg.sunken` de fondo, la elegida en `bg.raised` con `text.primary`, el resto `text.secondary`; alto `target.min` (denso, como los botones densos); iconos de Lucide `rows-3` (icicle) y `layout-grid` / `layout-dashboard` (treemap), a elegir en el canvas.
- **Lugar**: a la derecha de la ruta de navegación, en la misma línea (la ruta pasa a varias líneas antes que empujar al selector, que no se encoge).
- **Preferencia**: `lib/explore/map-view.ts`, puro: `readMapView(storage)` / `writeMapView(storage, view)` con la clave `barrendero.explorer.mapView` (`'icicle' | 'treemap'`); valor ilegible o ausente → `'icicle'`; sin `localStorage`, no falla. Se escribe al elegir. La pantalla la lee al montar. En el mock, `?viz=treemap|icicle` tiene prioridad sobre lo guardado y no se escribe (para pruebas deterministas).
- *Alternativa descartada*: dos `Button` con `aria-pressed`. Son dos puntos de Tab y no comunican que son excluyentes.

### D10. Tokens nuevos

| Token | Valor inicial | Uso |
|---|---|---|
| `treemap.header` | 20px | Alto de la franja de cabecera de una carpeta (y del foco) |
| `treemap.pad` | alias de `stroke.3` | Margen interior entre el borde de una carpeta y sus hijos |
| `treemap.gap` | alias de `stroke.2` | Separación entre hermanos |
| `treemap.nest-min` | 48px | Ancho y alto mínimos del interior de una carpeta para anidar sus hijos |
| `treemap.label-min` | alias de `icicle.label-min` (64px) | Ancho mínimo para dibujar texto |
| `treemap.leaf-label-min-h` | 36px | Alto mínimo de una hoja para nombre y tamaño en dos líneas |
| `treemap.draw-min` | 4px | Por debajo, el rect no se pinta |
| `treemap.min-height` | 320px | Alto mínimo del treemap |
| `toggle.*` | a definir en el canvas | Relleno horizontal y radio del selector, si no bastan los de `Button` denso |

Los valores se ajustan al diseñar las mesas (tarea 1.1) y se anotan aquí en «Cambios al implementar».

### D11. Estados del canvas

Alcance nuevo `4.2` en `Explorer.dc.html` (el de `4.1b` más el selector) y ajuste «vista» (`icicle` / `treemap`), con un `Treemap` dibujado a partir de las mismas semillas que el icicle del canvas. Mesas:

- 3.74: icicle con el selector (alcance `4.2`), foco en la raíz;
- 3.75: treemap, foco en la raíz, con `Users` seleccionado;
- 3.76: treemap con foco profundo (`Downloads`): fichero grande, «Otros ficheros» y el tooltip;
- 3.77: treemap con marcadas (una carpeta y lo de dentro rayado) y el menú contextual abierto;
- 3.78: treemap con 2.000 hijos pequeños (solo la cabecera del foco);
- 3.79: selector con el foco del teclado sobre «Treemap»;
- 3.80: Windows 11, treemap en `C:`.

Mesas de control, que deben salir idénticas píxel a píxel: `03-explorador.png`, `03.69` y `04.6`.

## Risks / Trade-offs

- [Todas las capturas de Playwright del Explorador cambian por el selector] → se regeneran en un paso propio (tarea 4.x) y se revisan una a una que solo cambia la línea de la ruta. Las `-win32`, en el PC con Windows.
- [Una ruta larga y el selector en la misma línea] → la ruta ya pasa a varias líneas; el selector no se encoge y la prueba de «foco profundo» (13 niveles) lo cubre en las dos vistas.
- [Con 4 niveles y cabeceras, los niveles 2 y 3 quedan diminutos en carpetas pequeñas] → `treemap.nest-min` pinta liso lo que no cabe; es lo esperado en un treemap y el usuario entra para ver más. Se valida con datos reales en las mesas y en la comprobación manual.
- [El anillo del seleccionado en un rect diminuto no se ve] → un bloque no dibujado no se selecciona desde el mapa (D3); desde la lista, sin anillo, como el icicle.
- [Rendimiento del dibujo con 1.400 rectángulos y texto en cada fotograma] → `Measurer` con caché, como el icicle; prueba de RNF-2 con `?tree=huge&viz=treemap` reutilizando `recordFrame`. Si pasara de 16 ms, se cachean las etiquetas por clave y ancho.
- [El hueco de lo recortado se confunde con espacio libre] → va sin pintar sobre `bg.sunken`, igual que el hueco del icicle; la leyenda no cambia. Se revisa en el canvas.
- [Clic en el hueco del foco no sube, a diferencia del icicle] → decisión D5; la cabecera con «↑» lo indica y Retroceso sigue subiendo.

## Cambios al implementar

- **D7 / D10 (canvas, tarea 1.1)**: la cabecera no lleva un color oscurecido. La carpeta se pinta con el color de su tipo, y su interior (bajo la cabecera y dentro del margen) se cubre con `overlay.scrim`, que ya existía. Así la cabecera queda brillante con texto oscuro, como los bloques del icicle, y el hueco de lo recortado se ve oscuro. El foco también lleva ese interior, aunque no tenga hijos visibles (mesa 3.78). No hace falta `treemap.header-shade`.
- **D10**: valores finales: `treemap.gap` es alias de `icicle.gap` (3 px, no 2); `treemap.leaf-label-min-h` se divide en `treemap.label-line` (28 px, solo el nombre) y `treemap.label-lines` (44 px, nombre y tamaño); `treemap.radius` es alias de `radius.4`. El selector no necesita tokens `toggle.*`: usa `target.dense`, `space.*`, `radius.10` / `radius.8`, `bg.sunken`, `bg.raised` y `border.default`.
- **D9**: iconos del selector `rows-3` (icicle) y `layout-dashboard` (treemap).
- **Tooltip**: como `placeTooltip`, se refleja para terminar en el puntero cuando no cabe a la derecha (mesa 3.76).
- **D9 (al implementar)**: iconos del selector de 14 px (`icon.14`, el tamaño de `Icon` más cercano; no hay token de 16). Se ajustó el canvas y se reexportaron 3.74–3.80. Con el backend simulado, `?viz=` se lee de la URL con la que se cargó la app (`launchSearch` de `mock.ts`), como el resto de parámetros del mock: al pasar de Analizando al Explorador la búsqueda se pierde.
- **D7 (al implementar)**: el tamaño de una hoja se escribe entero o no se escribe (en el canvas, «12,8 …» quedaba recortado).
- **D4 (al implementar)**: las props comunes del mapa se construyen con una función de la página (`mapProps(view, rootPath)`), no con un objeto en el marcado. El recorrido inverso de `hitAt` y el orden de los botones (padres antes que hijos) bastan; Playwright hace clic en una carpeta por su cabecera, porque su centro lo tapan sus hijos.
- **Riesgos**: no cambió ninguna captura de Playwright del Explorador (no incluyen la línea de la ruta). Cambiaron 5 de `/catalog` por la tarjeta de `ViewToggle` (medio píxel).
- **D7 (tras la primera revisión del usuario)**: en una carpeta toda del mismo tipo, el treemap se veía plano, sin distinguir los contornos. Ahora cada nivel por debajo del foco se aclara una vez más con `overlay.depth` (nuevo, blanco al 10 %), y todos los bloques llevan un borde interior: 1 px (`stroke.1`) de `overlay.block-edge` en las carpetas y 2 px en los ficheros, como hasta ahora. Se reexportaron 3.75–3.77, 3.79 y 3.80 (3.74, 3.78 y `03-explorador` salieron idénticas) y se regeneraron las capturas de Playwright del treemap.
- **D1 / D10 (tras la segunda revisión del usuario)**: con 4 niveles, los bloques grandes del treemap (`_lima`, 60 GB) quedaban vacíos, y había carpetas anidadas con la franja de cabecera pero sin nombre (más de `nest-min` de interior y menos de `label-min` de ancho). Ahora:
  - el treemap pide 5 niveles, el máximo de `get_view` (`TREEMAP_DEPTH`; el icicle sigue con `DEPTH = 4`). `Explorer` guarda la profundidad (`depth`) y `setDepth` vuelve a pedir la vista del mismo foco al cambiar de mapa; la selección se queda o pasa a su carpeta más cercana con bloque (`selectionAcross`). La pantalla cambia el mapa cuando llega la vista, así el icicle nunca recibe 5 niveles. Contradice lo que decía el selector («sin pedir datos nuevos»): se cambió el requisito;
  - una carpeta solo se anida si su ancho llega a `treemap.label-min`: si no, se pinta lisa y el tooltip la nombra;
  - el aclarado por nivel se limita a 3 aclarados, para que los niveles 4 y 5 no queden lavados.
  Mesas reexportadas: 3.75, 3.79 y 3.80 (el resto y `03-explorador`, idénticas). Fluidez con `?tree=huge&viz=treemap`: mediana de 1,4 ms por fotograma (máximo 2,5) y 0,4 ms por vista.
- **Pruebas**: las de la lógica pura se reparten en `layout.test.ts`, `hit-keys.test.ts`, `tween.test.ts` y `draw.test.ts`; `METRICS` sale de `layout.ts` con los tokens. El rayado del icicle pasa a `drawStripes(ctx, x, y, w, h, radius)` exportada desde `icicle/draw.ts`, junto con `fileIcon`, sin cambiar su salida.

## Migration Plan

Sin migración: sin preferencia guardada el Explorador abre con el icicle, como hoy. Para volver atrás basta con revertir el change; la clave `barrendero.explorer.mapView` que quede no molesta.

## Impacto en docs/

- `docs/01-funcional.md`:
  - RF-EXP-8 detallado: treemap anidado con cabeceras (squarified, mismos 4 niveles, hueco de lo recortado, carpeta lisa sin sitio), mismo comportamiento que el icicle, la cabecera del foco sube, selector junto a la ruta y vista recordada;
  - §7, decisión 22 (2026-11-27): treemap anidado con cabeceras en vez de un solo nivel o sin cabeceras, y la vista elegida se recuerda entre arranques.
- `docs/02-arquitectura.md`:
  - §3: `lib/viz/treemap/` en el árbol del repositorio (y la nota «treemap en el hito 4» del icicle se quita);
  - §6: la entrada «Treemap» pasa de plan a descripción (`layout.ts`, `keys.ts`, `hit.ts`, `tween.ts`, `draw.ts`, `Treemap.svelte`; lo que reutiliza del icicle; alto; preferencia `map-view.ts`) y `?viz=` en la entrada del backend simulado;
  - §7: la prueba de fluidez también con el treemap.
- `docs/03-planificacion.md`: fila 4.2 con el detalle (y ✅ al archivar) y el paso en §5 (adelantado a 3.4 por decisión del usuario).
- `docs/04-diseno-ui.md`:
  - §2.4: tokens `treemap.*` (y `toggle.*` si hacen falta);
  - §2.6: filas `Treemap` y `ViewToggle` del inventario con sus estados, y la nota «Explorador en 4.2»;
  - §2.7: teclado del treemap y del selector;
  - §2.9: «Vista del mapa» / «Map view», «Icicle», «Treemap»;
  - §3: estados del Explorador con el treemap;
  - §4: estado del canvas con las mesas 3.74–3.80.
- `docs/design-hifi/`: las mesas 3.74–3.80, la sección «Explorador de 4.2» del README y la versión del canvas.
- `AGENTS.md` y `README.md`: `?viz=treemap|icicle` en las notas del backend simulado.
