# Barrendero — Sistema de diseño y estrategia de maquetación

> Estado: borrador v0.1 · 2026-11-24
> Punto de partida: [canvas conceptual «Barrendero — UI/UX»](https://claude.ai/artifact/X3ppyBxynjZQefJi9DgsVQ) (Unidades, Analizando, Explorador, Sugerencias)

## 1. Principios

1. **El tamaño es la interfaz.** Lo grande se ve grande: el ancho de cada bloque transmite el dato antes que cualquier número.
2. **Primero ver, luego actuar.** Marcar no borra; siempre se muestra cuánto se liberará antes de confirmar.
3. **Seguro por defecto.** Papelera por defecto, candado en lo protegido, confirmación con la lista de rutas.
4. **Respuesta inmediata.** Cada acción se refleja en < 100 ms; los cambios de tamaño se animan para que se entienda qué ha pasado.
5. **Nativa en ambos SO.** Mismo diseño, pero con las convenciones de cada plataforma (atajos, nombres «Papelera» / «Papelera de reciclaje», «Finder» / «Explorador de archivos»).

## 2. Sistema de diseño

### 2.1 Organización de los tokens

Una única fuente, `ui/src/lib/design/tokens.json` (formato W3C Design Tokens: `$value`, `$type`, `$description` y alias `{grupo.token}`). `pnpm tokens` ejecuta `ui/scripts/build-tokens.js`, que genera:

- `tokens.css` → variables CSS `--bz-*` para los componentes (p. ej. `--bz-bg-canvas`, `--bz-kind-dev`, `--bz-space-16`; el segmento `default` se omite: `accent.default` → `--bz-accent`), el bloque de «reducir movimiento» y las clases tipográficas `.bz-type-*`.
- `tokens.ts` → objeto `tokens` con los valores resueltos para el Canvas del icicle, que no puede leer variables CSS de forma eficiente (px y ms como números), `descriptions` y `resizeDuration()`.

Los dos ficheros generados se versionan y no se editan a mano: `tokens.test.ts` los regenera en memoria y falla si no coinciden. `ui/src/lib/design/global.css` aplica fondo, texto, tipografía por defecto, foco visible y `.bz-mono`. Todo token aparece en el catálogo `/catalog` (solo en `pnpm dev`).

Flujo para un valor nuevo: añadirlo a `tokens.json` → `pnpm tokens` → aparece en `/catalog` → usarlo en el componente.

Grupos de `tokens.json`:

| Grupo | Capa | Ejemplo | Uso |
|---|---|---|---|
| `primitive` | **Primitivos** | `gray.900 = #111317`, `amber.400 = #F5B544` | Solo se usan dentro de los tokens; no se exportan |
| `theme.dark`, `theme.light` | **Semánticos** | `bg.canvas`, `bg.surface`, `text.secondary`, `accent`, `danger`, `usage.free`, `shadow.dialog` | Componentes y pantallas. Los dos temas tienen exactamente las mismas claves (lo comprueba `tokens.test.ts`); la variable CSS es la misma (`--bz-bg-canvas`) y solo cambia su valor (add-light-theme) |
| `domain` | **De dominio** | `kind.cache`, `kind.dev`, `usage.used`, `usage.marked` | Visualizaciones; iguales en los dos temas (desde add-light-theme, `usage.free` y `usage.warning` están en `theme.*`) |
| `size` | Escalas | `space.16`, `radius.10`, `type.style.body`, `motion.resize` | Tamaños, tipografía y movimiento |

Pruebas que protegen los tokens: sincronía de los generados, mismas claves en los dos temas, cobertura del diseño validado (todo color y sombra de `docs/design-hifi/sources/` tiene token), contraste AA de los pares texto/fondo en los dos temas, «reducir movimiento» y `backgroundColor` de `tauri.conf.json` = `bg.canvas`.

**Web pública** (3.13 `add-public-site`): `site/` importa el `tokens.css` generado (`site/src/app.css`), así que usa los mismos colores, tipografías, radios, sombras y movimiento, y sigue los dos temas igual que la app. Lo que solo necesita una portada (tamaños de titular con `clamp()`, ancho del contenido, separación entre secciones, inclinación de la captura) son variables `--site-*` en un único fichero, `site/src/lib/site.css`, apoyadas en `--bz-*`; ningún color propio: solo `var(--bz-*)` o `color-mix()` sobre ellos, y `site/src/lib/no-hardcoded-colors.test.ts` lo comprueba. La web no es una pantalla de la app: no tiene mesa en el canvas ni capturas en `docs/design-hifi/`, y su diseño se valida con las capturas de referencia de `site/e2e/`.

### 2.2 Color (tema oscuro)

| Token semántico | Valor | Uso |
|---|---|---|
| `bg.canvas` | `#111317` | Fondo de ventana |
| `bg.sunken` | `#0C0E11` | Fondo del icicle, rutas |
| `bg.surface` | `#1A1D23` | Tarjetas y paneles |
| `bg.raised` | `#23272F` | Elemento activo, menú contextual |
| `bg.row-hover` / `bg.menu-hover` | `#20242B` / `#2E333C` | Fila y elemento de menú con el puntero encima |
| `bg.code` | `#14161A` | Caja de ruta |
| `bg.inverse` | `#E8EAED` | Toast claro |
| `border.default` | `#2A2E36` | Bordes de tarjeta (`--bz-border`) |
| `border.strong` | `#3A3F49` | Borde fuerte: tooltip, menú, diálogo y radios; el botón secundario neutro usa `button.secondary-*` desde 4.2e |
| `border.hover` | `#4A4F59` | Borde con el puntero encima |
| `border.inverse` | `#B5BAC1` | Botón secundario del toast claro |
| `button.secondary-surface` | `#2E333C` | Relleno del botón secundario neutro y del `IconButton` con borde (4.2e `improve-dialog-close-and-focus`) |
| `button.secondary-border` / `.secondary-border-hover` | `#5A606B` / `#6B717A` | Su borde (2,7:1 sobre `bg.surface`) y su borde con el puntero encima |
| `text.primary` | `#E8EAED` | Texto principal |
| `text.secondary` | `#9AA0A6` | Texto secundario (≥ 4,5:1 sobre todos los `bg.*` oscuros) |
| `text.body` | `#C3C8CF` | Texto de listas y descripciones |
| `text.disabled` | `#6B717A` | Elementos deshabilitados (exentos de AA) |
| `text.on-kind` | `#0B0D10` | Texto sobre los colores `kind.*` |
| `text.inverse` | `#111317` | Texto sobre `accent`, `danger` y `bg.inverse` |
| `text.inverse-muted` | `#3A3F49` | Texto secundario sobre `bg.inverse` (toast claro) |
| `accent` | `#F5B544` | Acción principal, lo marcado, la marca |
| `accent.hover` | `#FFD27A` | Acento y enlaces con el puntero encima |
| `accent.surface` / `accent.border` | `#1E1A12` / `#4A3B1C` | Panel «Para borrar», avisos |
| `accent.border-strong` | `#6B5528` | Botón con borde sobre superficies de acento |
| `accent.chip` | `#2E2615` | Chip eliminable |
| `accent.text` / `accent.text-muted` / `accent.text-subtle` | `#F7E3B8` / `#C9BFA8` / `#A89E86` | Textos sobre superficies de acento |
| `accent.disabled-surface` / `accent.disabled-text` | `#3A3326` / `#9C8F74` | Botón principal deshabilitado |
| `danger` | `#F07167` | Eliminar definitivamente, vaciar Papelera |
| `danger.surface` / `danger.border` | `#3A1D1B` / `#6B2F2A` | Toast de error y su botón |
| `danger.text` / `danger.text-muted` | `#FBD5D1` / `#E3A9A2` | Textos del toast de error |
| `danger.icon-surface` | `#2E1A18` | Icono del diálogo de borrado definitivo |
| `accent.icon-surface` | `#3A3326` | Icono (candado) del diálogo de vaciar la Papelera sin acceso (add-empty-trash) |
| `success` | `#1F7A55` | Confirmaciones en el toast (icono) |
| `success.text` | `#7EE0B5` | Icono de «borrado» en el resultado de un borrado, sobre superficie oscura (2.3b) |
| `badge.safe.surface` / `.text` | `#16302A` / `#7EE0B5` | Badge «Seguro» |
| `badge.review.surface` / `.text` | `#33261A` / `#F6B06A` | Badge «Revisar» |
| `badge.neutral.surface` / `.text` | `#2A2E36` / `#C3C8CF` | Badges «Protegida», «Fichero» e «IA» |
| `focus.ring` | `#FFFFFF` | Anillo de foco y bloque seleccionado del icicle |
| `overlay.scrim` | `rgba(5,6,8,.72)` | Velo del diálogo |
| `overlay.block-edge` | `rgba(11,13,16,.32)` | Borde interior de los bloques de fichero (y de todos los del treemap, a 1 px en las carpetas) |
| `overlay.depth` | `rgba(255,255,255,.1)` | Aclarado de cada nivel anidado del treemap, una vez por nivel bajo el foco |
| `overlay.shine` / `overlay.shine-clear` | `rgba(255,255,255,.28)` / `rgba(255,255,255,0)` | Brillo de la barra de progreso |

**Colores por tipo de contenido** (`kind.*`), elegidos para diferenciarse también en luminosidad y con texto oscuro `text.on-kind` (`#0B0D10`) encima:

| Tipo | Token | Color |
|---|---|---|
| Sistema | `kind.sys` | `#8A919C` |
| Documentos | `kind.docs` | `#E879A6` |
| Cachés | `kind.cache` | `#F08A3C` |
| Desarrollo | `kind.dev` | `#5B9BF8` |
| Multimedia | `kind.media` | `#A78BFA` |
| Aplicaciones | `kind.apps` | `#34C3B0` |

**Barra de la unidad** (`usage.*`): `usage.used = #5B9BF8`, `usage.trash = #6B717A` con rayado fino de `usage.trash-stripe = #4A4F59` (ocupa espacio pero ya está en la Papelera), `usage.marked = accent` rayado con `usage.marked-stripe = #8A6420`, `usage.free = #262A31`. El texto del espacio libre usa `usage.warning = #F6A66A` por encima del 85 %; la barra simple pinta su relleno con `usage.warning-fill = #F08A3C` (mismo valor que `kind.cache`, pero con significado propio). El orden es siempre usado → en Papelera → marcado → libre.

**Marcado para borrar**: rayado diagonal del color del tipo con `accent` (`repeating-linear-gradient(135deg, …)`). No depende solo del color, así que también lo distinguen las personas con daltonismo.

**Tema claro** (add-light-theme, 3.6): la app sigue la apariencia del sistema o la elegida en «Ajustes › Apariencia». En `tokens.css` el oscuro va en `:root` y el claro dentro de `@media (prefers-color-scheme: light)` (sin `data-theme="dark"`) y en `:root[data-theme='light']`; cada uno fija su `color-scheme`. Diseño validado en las mesas 07–07.9 ([design-hifi/](design-hifi/README.md)).

### 2.2b Color (tema claro)

Mismas claves que el oscuro. Todos los pares de texto cumplen AA (el más justo, `accent` sobre `bg.canvas`: 4,92:1).

| Token semántico | Claro | Nota |
|---|---|---|
| `bg.canvas` / `bg.sunken` | `#F4F5F7` / `#E9EBEF` | |
| `bg.surface` / `bg.raised` | `#FFFFFF` | Las tarjetas y lo que flota se separan por borde y sombra |
| `bg.row-hover` / `bg.code` / `bg.menu-hover` | `#F0F2F5` / `#F0F2F5` / `#EAEDF1` | |
| `bg.inverse` | `#1F2329` | El toast de éxito, claro en el oscuro, es oscuro en el claro |
| `border.default` / `.strong` / `.hover` / `.inverse` | `#DFE2E7` / `#C9CDD4` / `#ADB3BB` / `#5A606B` | |
| `button.secondary-surface` / `.secondary-border` / `.secondary-border-hover` | `#DFE2E7` / `#ADB3BB` / `#8A919C` | Botón secundario neutro: un relleno gris, porque `bg.raised` es blanco como `bg.surface` (4.2e) |
| `text.primary` / `.secondary` / `.body` / `.disabled` | `#16191E` / `#5A616B` / `#343A43` / `#9AA0A8` | |
| `text.on-kind` | `#0B0D10` | Igual que en el oscuro |
| `text.inverse` / `.inverse-muted` | `#FFFFFF` / `#C3C8CF` | Sobre `accent`, `danger` y `bg.inverse` |
| `accent` / `accent.hover` | `#9E5A00` / `#7E4700` | Ámbar oscuro: el `#F5B544` del oscuro no llega a 4,5:1 como texto sobre claro |
| `accent.surface` / `.border` / `.border-strong` / `.chip` / `.icon-surface` | `#FDF6E8` / `#EFD9AC` / `#D8B266` / `#F7E7C4` / `#F8EACB` | |
| `accent.text` / `.text-muted` / `.text-subtle` | `#553505` / `#6B5733` / `#7A6640` | |
| `accent.disabled-surface` / `.disabled-text` | `#EEE6D6` / `#9E927A` | |
| `danger` · `.surface` · `.border` · `.text` · `.text-muted` · `.icon-surface` | `#C0362C` · `#FCECEA` · `#F0C3BE` · `#761E17` · `#953A32` · `#FBE2DF` | |
| `success` / `success.text` | `#1F7A55` / `#17704B` | |
| `badge.safe` / `.review` / `.neutral` (fondo / texto) | `#DCF2E7` / `#145C3D` · `#FBEBD6` / `#874A0B` · `#E9EBEF` / `#343A43` | |
| `focus.ring` | `#16191E` | Anillo de foco y bloque seleccionado, casi negro |
| `overlay.scrim` | `rgba(22,25,30,.42)` | `block-edge`, `depth` y `shine*` iguales |
| `usage.free` / `usage.warning` | `#DFE2E7` / `#A44F0C` | |
| `shadow.float` / `.menu` / `.dialog` | color `rgba(22,25,30,.16)` / `.18` / `.22` | Mismas medidas que en el oscuro |

Lo marcado para borrar se raya con `usage.marked` (el ámbar de siempre, igual en los dos temas) también en el icicle y el treemap: con el acento oscuro del tema claro el rayado pesaba demasiado sobre los colores por tipo (add-light-theme; en el oscuro es el mismo valor que `accent`). Los colores por tipo, `usage.used`, `usage.trash*` y `usage.marked*` no cambian.

### 2.3 Tipografía

- **Inter** (interfaz) y **JetBrains Mono** (tamaños, rutas, contadores), **incluidas en la app** con `@fontsource-variable/inter` y `@fontsource-variable/jetbrains-mono` (OFL-1.1). La app funciona sin conexión; nada de Google Fonts.
- Números siempre en monoespaciada con cifras tabulares (`.bz-mono`, `font-variant-numeric: tabular-nums`) para que no «bailen» al recalcular.

| Estilo (`.bz-type-*`) | Tamaño / peso | Uso |
|---|---|---|
| `display` | 40 / 700 mono, −0,03 em | Porcentaje de análisis, total seleccionado |
| `title-1` | 28 / 700, −0,02 em | Título de pantalla |
| `title-2` | 20 / 600 | Título de diálogo, nombre de la selección |
| `body` | 14 / 400 | Texto general |
| `label` | 13 / 500 | Etiquetas, leyendas |
| `overline` | 13 / 600, mayúsculas, +0,08 em | Encabezados de sección |
| `mono-sm` | 12 / 500 mono | Rutas y tamaños |

Tamaños sueltos que usa el diseño (`type.size.*`): 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 26, 28 y 40 px. Interlineados: 1,2 · 1,45 · 1,5. Tracking: −0,03 · −0,02 · −0,01 · 0 · +0,08 em.

Formato numérico según el idioma: `41,2 GB` y `1.284.311` en español, `41.2 GB` y `1,284,311` en inglés; GB decimales (como Finder y el Explorador de Windows 11). Porcentajes: `79 %` en español (con espacio de no separación) y `79%` en inglés.

### 2.4 Espaciado, radios, elevación y movimiento

- **Espaciado** (`space.*`): escala de 4 px → `4, 8, 12, 16, 20, 24, 32, 40, 48, 56`, más `2, 3, 6, 10, 14, 18, 22, 26` para los huecos de componentes densos (chips, filas, badges, botones) y el relleno del diálogo, y `28` para el hueco entre bloques y el relleno de la tarjeta de progreso de Analizando (1.3), tal como los usa el diseño validado.
- **Radios** (`radius.*`): `2, 3, 4` (barras, leyendas, separadores), `6` (bloques del icicle), `8` (controles pequeños), `10` (botones), `12–14` (tarjetas, menús), `16` (diálogos), `full = 999` (chips y badges).
- **Grosores** (`stroke.*`): `1` (bordes), `2` (anillo de foco), `3` (bloque seleccionado, separación entre bloques).
- **Elevación**: solo para lo que flota.
  - `shadow.float = 0 12px 32px rgba(0,0,0,.45)` → toast.
  - `shadow.menu = 0 16px 40px rgba(0,0,0,.55)` → menú contextual.
  - `shadow.dialog = 0 24px 64px rgba(0,0,0,.5)` → diálogo.
  - `shadow.block-edge` y `shadow.block-selected` → bordes interiores de los bloques del icicle.
- **Movimiento**:
  - `motion.resize = 450ms cubic-bezier(.2,.8,.2,1)` → cambios de tamaño (icicle, barras).
  - `motion.fast = 150ms` → hover y foco.
  - `motion.shimmer = 1600ms` → brillo de la barra de progreso.
  - `motion.toast = 5000ms` → tiempo visible del aviso de unidad conectada o desconectada.
  - `motion.reveal.delay = 300ms` → espera antes de mostrar el avance de una operación que suele ser corta, para que no parpadee (diálogo de volver a analizar una carpeta, 3.4).
  - Con «reducir movimiento» activo, las transiciones de tamaño pasan a 0 ms: `--bz-motion-resize-duration` en CSS y `resizeDuration()` en el Canvas.
- **Áreas de clic**: `target.min` ≥ 44 px (`target.dense` ≥ 36 px en controles secundarios dentro de listas densas).
- **Tamaños de componentes** (se exportan sin el prefijo `size`: `--bz-icon-14`, `--bz-control-check`…):
  - `icon.11 · 12 · 14 · 18 · 20 · 22 · 24`: candado de la badge, quitar de un chip, botón de icono y ruta, toast, botón de icono de 44 px (engranaje de Ajustes, 3.5), aviso, logo de la cabecera.
  - `control.check = 18` (casillas y radios) y `control.chip-remove = 28` (botón de quitar de un chip).
  - `dialog.sm = 520` y `dialog.md = 560`: anchura máxima de los diálogos de vaciar Papelera y de confirmar borrado; `dialog.list-max = 300`: alto máximo de una lista con scroll dentro de un diálogo (carpetas sin permiso, 1.3). También las rutas y el resultado del diálogo de borrado (2.3b).
  - `bar.xs = 6`, `bar.sm = 10` y `bar.md = 14`: alto de la barra fina de `SizeRow` (lista «Lo más grande», 1.3), de la barra simple y de la apilada / de progreso.
  - `tile.md = 44` (alias de `target.min`): recuadro del icono de la tarjeta de unidad y del logo.
  - `card.drive-min = 340`: ancho mínimo de la tarjeta de unidad en la rejilla de Unidades.
  - `icicle.row-0` … `icicle.row-4 = 48, 76, 66, 58, 52`: alto de cada fila del icicle (la 4 solo con profundidad 5); desde 4.2f (`adapt-icicle-depth`), `row-0` es el alto fijo de la fila del foco y `row-1` … `row-4` los pesos con que las demás se reparten el alto (`row-4` también para la sexta fila y las siguientes); `icicle.row-min = 44`: ninguna fila bajo el foco mide menos (si no caben todas las útiles, se muestran menos); `icicle.gap = 3` (alias de `stroke.3`): separación entre bloques y filas; `icicle.label-min = 64`: ancho mínimo para dibujar nombre y tamaño de un bloque; `icicle.pad-min = 40`: ancho mínimo para darle relleno (1.4b).
  - `tooltip.max = 360`: ancho máximo del tooltip; `crumb.max = 320`: ancho máximo de un nivel de la ruta de navegación, que se recorta con «…» (1.4b).
  - `opacity.other = 0.55` (número, `--bz-opacity-other`): bloque «Otros ficheros» del icicle (1.4b) y su fila en la lista (1.5); `opacity.dim = 0.7`: lista de rutas del diálogo mientras se borra (2.3b).
  - `menu.width = 290`: ancho del menú contextual; `row.bar = 4` (alias de `space.4`): barra de proporción de una fila; `row.swatch = 9`: muestra de color de una fila; `shadow.row-focus`: foco de teclado de una fila (anillo interior de 2 px en `focus.ring`) (1.5).
  - Ancho del panel del Explorador (3.3c): `explorer.panel-min = 360` (mínimo del panel), `explorer.panel-max = 720` (tope del ancho automático; el divisor puede pasar de él) y `explorer.map-min = 640` (mínimo del icicle junto al panel); `ratio.panel = 0.25` (número, `--bz-ratio-panel`): parte del ancho del Explorador que ocupa el panel automático. Divisor: `splitter.line = 2` (alias de `stroke.2`), `splitter.step = 16` y `splitter.step-large = 64` (pasos de ←/→ sin y con Mayús).
  - Treemap del Explorador (4.2): `treemap.header = 20` (franja de cabecera de una carpeta con sus hijos dentro y del foco), `treemap.pad = 3` (alias de `stroke.3`: margen entre el borde de una carpeta y sus hijos), `treemap.gap = 3` (alias de `icicle.gap`: separación entre hermanos), `treemap.nest-min = 48` (ancho y alto mínimos del interior de una carpeta para dibujar sus hijos; si no, se pinta lisa), `treemap.label-min = 64` (alias de `icicle.label-min`), `treemap.label-line = 28` y `treemap.label-lines = 44` (alto mínimo de un bloque sin hijos para su nombre, y para nombre y tamaño), `treemap.draw-min = 4` (por debajo, el bloque no se dibuja), `treemap.min-height = 320` (alto mínimo del treemap) y `treemap.radius = 4` (alias de `radius.4`). El interior de una carpeta anidada se cubre con `overlay.scrim`. Cada nivel por debajo del foco se aclara una vez más con `overlay.depth`, y todos los bloques llevan borde interior `overlay.block-edge` (`stroke.1` en las carpetas, `stroke.2` en los ficheros), para que una carpeta y sus hijos se distingan aunque sean del mismo tipo. El selector `ViewToggle` no tiene tokens propios: `target.dense`, `space.*`, `radius.10` / `radius.8`, `bg.sunken`, `bg.raised` y `border.default`.
  - Pantalla Sugerencias (4.1b): `suggest.list-min = 600` (base de la columna de las sugerencias), `suggest.summary-min = 300` (base del resumen), `suggest.empty-max = 720` (ancho máximo de la columna sin sugerencias o con un error) y `suggest.total-w = 160` × `suggest.total-h = 48` (forma del total mientras se buscan y alto de «Revisar y borrar…» en el resumen).
- **Indicador de carga**: `motion.spin = 1000ms` (giro del botón en estado cargando; sin giro con «reducir movimiento»).

### 2.5 Iconos

**Lucide** (`@lucide/svelte`, el paquete para Svelte 5; licencia ISC): trazo de 2 px, coherente con los iconos del concepto. Se importa icono a icono (`@lucide/svelte/icons/x`), así que solo entran en el bundle los usados, y se pinta con el componente `Icon` (tamaño de `icon.*`, decorativo con `aria-hidden` salvo que se le dé `label`). Ningún emoji en la interfaz.

**Logo** (escoba mágica): la única excepción a Lucide, porque su escoba (`broom`) no se lee como la de Barrendero y su `brush` es un pincel. Se dibuja a mano en la misma rejilla de 24 × 24 y con el mismo trazo, en `ui/src/lib/icons/MagicBroom.svelte`, y se pinta igual, con `Icon` (cabecera de Unidades y botón de volver del Explorador, sobre el recuadro `tile.md` de `accent`). Es la escoba de bruja con las cerdas abiertas, una estrella de cuatro puntas y un destello. El icono de la app (`src-tauri/icons/`) es el mismo dibujo en `accent` con margen de icono de macOS; su fuente es `src-tauri/icons/source.svg` y los tamaños se regeneran con `pnpm tauri icon` sobre un PNG de 1024 px de ese SVG.

### 2.6 Inventario de componentes

Los componentes base viven en `ui/src/lib/components/` (se importan desde `#lib/components/index.ts`) y se revisan en `/catalog`, sección «Componentes», antes de usarse en una pantalla. Son **presentacionales**: no llaman al backend ni guardan estado de dominio, reciben los textos ya formateados (`41,2 GB`, «Papelera» o «Papelera de reciclaje») y comunican las acciones con callbacks (`onclick`, `onremove`, `onselect`, `onclose`).

| Componente | Variantes / estados | Aparece en | Estado |
|---|---|---|---|
| `Button` | primary, secondary, ghost, danger · `tone` según la superficie (accent, danger, inverse) · `size` default / dense · hover, focus, disabled, loading (`aria-busy`, mantiene el ancho) · `icon` opcional: icono decorativo de `icon.14` antes del texto, con `space.6`, y el texto recortado con puntos suspensivos si no cabe (2.1b) · `iconTone="accent"`: el icono en `accent` (acceso «N carpetas sin acceso» del Explorador, 3.3b) · secondary sin tono con relleno `button.secondary-surface` y borde `button.secondary-border` (`-hover` con el puntero encima), para que se reconozca como botón sobre cualquier fondo; deshabilitado, sin relleno; con tono, sin relleno propio (4.2e) | Todas · desde 4.4a, `ghost` con `tone="accent"` lee como un enlace («Ver lo que se envió», «Informe de Claude · hace 2 días») | ✅ 0.3, icono en 2.1b · secundario con relleno en 4.2e |
| `IconButton` | ghost, outline (desde 4.2e, con el relleno y el borde del `Button` secundario) y track (4.2i: en una pista como la del `ViewToggle`, `bg.sunken` con borde `border` y relleno `space.3`; botón de 36 px con icono de 14 y el anillo de foco por dentro; 44 px en total, como el selector) · `label` obligatoria (es el `aria-label`) · `size` dense (36 px, icono de 14) / default (44 px, `target.min`, radio 10, icono de 20; 3.5) · `pressed` opcional (4.2i): botón de dos estados con `aria-pressed` y el mismo nombre; pulsado, icono en `text.primary` (en la pista, sobre `bg.raised`, como la opción elegida); sin pulsar, en `text.secondary` | Explorador, toast, engranaje de Ajustes en Unidades y el Explorador, interruptor del tooltip | ✅ 0.3 · `size` en 3.5 · outline como el secundario en 4.2e · `pressed` y `track` en 4.2i |
| `Checkbox`, `RadioGroup` | `<input>` nativo dibujado con tokens: normal, marcada, indeterminada, deshabilitada · grupo nativo con flechas, opción `danger`, apariencia `plain` o `card` (diálogo de borrado) · `lang` por opción, para que el lector de pantalla pronuncie una etiqueta en otro idioma («English» en una interfaz en español; 3.5) | Explorador, Sugerencias, diálogo | ✅ 0.3 |
| `UsageBar` | simple (unidad, aviso > 85 % con `usage.warning-fill`) · apilada usado / en Papelera / marcado / libre · `role="img"` con resumen | Unidades, Explorador | ✅ 0.3 |
| `ProgressBar` | determinada con brillo animado (`motion.shimmer`), sin brillo con «reducir movimiento» · `paused`: detenida (relleno `text.disabled`, sin brillo; «Cancelando…») · `indeterminate`: sin total, un segmento de un tercio que recorre la barra (`motion.shimmer`), quieto con «reducir movimiento» y sin `aria-valuenow` (3.4) | Analizando, borrado, volver a analizar una carpeta | ✅ 0.3 · `paused` en 1.3 · `indeterminate` en 3.4 |
| `Badge` | seguro, revisar, neutral (protegida, fichero) · pequeña (IA) · icono opcional | Sugerencias, Explorador | ✅ 0.3 |
| `Chip` | eliminable (nombre accesible del botón en `removeLabel`: «Quitar <nombre>», 28 px) · como mucho `control.chip-max` de ancho: el texto se recorta con «…» (completo en el `title`) y el botón sigue visible (2.2) | Barra «Para borrar» | ✅ 0.3 · recorte en 2.2 |
| `Card` | surface, accent | Todas | ✅ 0.3 |
| `Banner` | aviso (permisos), info · acción opcional (en 3.2, varios `Button` en el mismo snippet: «Abrir Ajustes del Sistema» con `tone="accent"`, «Ahora no» `ghost`) | Unidades | ✅ 0.3 · banner de permisos en 3.2 |
| `StatTile` | etiqueta + valor mono | Analizando | ✅ 0.3 |
| `Breadcrumbs` | con elemento actual (`aria-current="page"`) · cada nivel recortado con «…» a `crumb.max` y completo en el `title` (1.4b) · pasa a varias líneas si no cabe | Analizando, Explorador | ✅ 0.3 · recorte en 1.4b |
| `Toast` | éxito con acciones (Deshacer + Vaciar Papelera), éxito simple, error con acción, `info` con icono propio en `text.inverse-muted` (unidad conectada o desconectada, 1.1) · `role="status"` / `role="alert"`. Cola, posición y tiempo los gestiona la pantalla | Explorador, Unidades | ✅ 0.3 · `info` en 1.1; en 2.3b el aviso tras borrar va sin Deshacer ni Vaciar; «Deshacer» (`Button` `inverse` denso, ocupado mientras deshace) desde 2.4; «Vaciar Papelera…» (`Button` `primary` `inverse` denso) desde 2.5, y el aviso que lo lleva no se cierra solo |
| `Dialog` | modal nativo (`showModal`) · tamaños sm / md · icono opcional en caja de peligro o, con `iconTone="accent"`, de acento (diálogo sin acceso a la Papelera, 2.5) · confirmación de borrado (2.3b) y de vaciar Papelera (2.5) · `locked`: Esc no lo cierra mientras dura una operación, y sin la X · `returnFocus`: a dónde va el foco si quien lo abrió ya no está o se deshabilitó · `contentKey`: al cambiar de paso, el foco vuelve al diálogo (2.3b) · desde 4.2e: la X arriba a la derecha (`IconButton` fantasma denso con el icono `x`, nombre `closeLabel`, obligatorio: «Cerrar» / «Close»), que hace lo mismo que Esc; el foco va al propio diálogo al abrirse, sin ningún botón ni opción resaltados (sin `initialFocus`), e Intro no hace nada hasta elegir un botón; Tab y Mayús+Tab los gestiona el diálogo (igual en WebKit y en WebView2): el primer Tab va a la X | Explorador, Sugerencias · desde 4.4a, tamaño `lg` (720 px, `size.dialog.lg`: Ajustes y el informe de Claude) y alto máximo que descuenta su margen superior, con desplazamiento interno | ✅ 0.3 · bloqueado en 2.3b · `iconTone` en 2.5 |
| `Icon` | Lucide con tamaño `icon.*`, decorativo por defecto | Todas | ✅ 0.3 |
| `DriveCard` | sin analizar · analizada (segunda acción) · poco espacio (> 85 %: `usage.warning-fill` y `usage.warning`) · sin respuesta (`unresponsiveText` «No responde» y `noSpaceText`, sin barra) · nombre largo recortado con puntos suspensivos (completo para el lector de pantalla) · `article` con el nombre como etiqueta, acciones en el snippet `actions` | Unidades | ✅ 1.1 |
| `Skeleton` | `card` (forma de `DriveCard`) · `row` · `suggestion` (forma de `SuggestionCard`, 4.1b) · brillo `motion.shimmer` entre `bg.raised` y `bg.menu-hover`, sin animación con «reducir movimiento» · `aria-hidden` (la región que lo contiene lleva `aria-busy`) | Unidades (carga inicial), Sugerencias (cargando) | ✅ 1.1 · `suggestion` en 4.1b |
| `PathBox` | icono de carpeta + ruta mono sobre `bg.code`, una línea · `text` ya recortado (por el centro) y `path` completo para el lector de pantalla y el `title` · `label` opcional para el lector («Leyendo») | Analizando | ✅ 1.3 |
| `SizeRow` | etiqueta mono recortada con puntos suspensivos (`fullLabel` en el `title`) + tamaño + barra fina (`bar.xs`) de longitud `fraction` (0–1) · `color` es el nombre de un token (`usage.used` por defecto; en Analizando, `kind.*` del tipo de cada carpeta desde 1.4a `add-folder-views`) · anima la longitud con `motion.resize` | Analizando | ✅ 1.3 · `kind.*` en 1.4a |
| `Notice` | aviso de lista sin superficie: `warning` (triángulo en `accent`) e `info` («i» en `text.secondary`) · título, texto y acción opcional con aspecto de enlace (`actionLabel` + `onaction`) · `extra`: una acción propia (un `Button` `dense`) en la misma fila, antes del enlace | Analizando | ✅ 1.3 · `extra` en 3.2 |
| `Tooltip` | nombre + tamaño mono + ruta recortada por el centro (completa en el `title`) · `role="tooltip"`, sin puntero · debajo del bloque, alineado con el puntero y reflejado a la izquierda o arriba si no cabe; si el bloque no le deja sitio ni debajo ni encima (una carpeta tan alta como el mapa), debajo o encima del puntero, sin taparlo (4.2h) (`placeTooltip`, pura) · `bg.raised`, `border.strong`, `shadow.menu`, `tooltip.max` | Icicle | ✅ 1.4b |
| `Legend` | muestras de color de un token (`kind.*`), decorativas · elemento opcional con el icono de fichero («Fichero ≥ 1 GB») · lista con nombre accesible | Explorador | ✅ 1.4b |
| `Icicle` (viz, `lib/viz/icicle/`) | niveles 2–5 (la UI usa 4; desde 4.2f, los que tienen sentido, hasta 8: filas útiles hasta la más profunda con algún nombre visible o la del seleccionado, ninguna por debajo de `icicle.row-min`, la del foco fija y las demás estiradas por pesos; ocupa el alto de su columna como el treemap, con `treemap.min-height` de mínimo; la selección de una fila que deja de caber pasa a su antepasado; filas que aparecen o desaparecen animadas; `data-rows`) · seleccionado (anillo `focus.ring`) · puntero encima (`brightness(1.12)`) · «Otros ficheros» (`opacity.other`) · fichero grande (icono de fichero y borde `overlay.block-edge`, sin hijos) · foco que no es la raíz con «↑ » · animación entre vistas con `motion.resize` · capa accesible de botones con tabindex itinerante · marcado (`marked`: rayado de líneas `accent` a 135° de `icicle.stripe`, también en lo que hay dentro de una marcada; «, marcada» en su elemento accesible; Espacio avisa con `onmark`; 2.2) | Explorador | ✅ 1.4b, marcado en 2.2 |
| `FolderRow` | muestra de color de un token, nombre recortado (completo en el `title`), tamaño mono y barra con la proporción del foco · seleccionada (`bg.raised`, nombre en semibold) · foco visible (`shadow.row-focus`) · atenuada («Otros ficheros», sin icono pero con su hueco reservado para que el tamaño y la barra queden alineados) · `icon` a la derecha: carpeta o fichero (`icon.14` en `text.secondary`, decorativo) · sin botones: con `openable`, el clic avisa de apertura (`onopen`) y no de selección (2.1b; antes, un botón de entrar) · `option` de un `listbox` con tabindex que da la pantalla · protegida (`lockLabel`: candado `lock` de `icon.12` en `text.secondary` tras el nombre, con nombre accesible y `title`, que no se recorta con el nombre; 2.1) · casilla (`mark`: `Checkbox` a la izquierda, fuera de la `option` y sin tabulación; su clic no selecciona ni abre la fila; sin `mark` se reserva su hueco, como en «Otros ficheros»; 2.2) · marcada (`marked`: nombre tachado; 2.2) · hueco `trailing` (otros añadidos tras el nombre) | Explorador | ✅ 1.5, candado en 2.1, icono y clic que entra en 2.1b, casilla y marcada en 2.2 |
| `ContextMenu` | cabecera opcional (nombre, tamaño, ruta recortada por el centro) · elementos con icono, atajo opcional, badge opcional (IA) · separador · deshabilitado · `role="menu"`, foco en el primer elemento habilitado, ↑/↓ (saltando separadores y deshabilitados), Inicio, Fin, Intro o Espacio, Esc / Tab / clic fuera cierran · reflejado si no cabe (`placeMenu`, pura) · motivo de un elemento deshabilitado (`detail`: una línea en `text.secondary` bajo el texto, también en su nombre accesible; 2.2) | Icicle, lista | ✅ 1.5 |
| `DeletePathList` | rutas completas en mono sobre `bg.code` con el tamaño a la derecha · `text` ya recortado por el centro (completa en el `title` y para el lector) · hasta `dialog.list-max` con scroll propio · `dim` (`opacity.dim`) mientras se borra · fila con `title` encima de la ruta y `detail` tras ella («node_modules» · «~/Development · 23 carpetas»; el lector oye título, ruta, detalle y tamaño; 4.1b) · `mark`: el icono `sparkles` en acento delante del título y su texto para el lector («Sugerencia de Claude», 4.4b) | Diálogo de borrado | ✅ 2.3b · título y detalle en 4.1b · `mark` en 4.4b |
| `SuggestionCard` | casilla (toda la tarjeta la cambia), título, `Badge` `safe` / `review`, carpeta en mono (`pathText` ya recortado por el centro, completa en el `title`), explicación opcional y tamaño en mono · borde `border` sin seleccionar, `accent.border-strong` seleccionada, `border.hover` al pasar el puntero · nombre accesible: el título; descripción: etiqueta, carpeta y tamaño · `onchange(checked)` · desde 4.1c, `excluded`: línea de lo que la regla dejó fuera bajo la explicación, en `text.secondary` con un triángulo de aviso decorativo, fuera de la etiqueta de la casilla (no la cambia) y añadida a su descripción; `actionLabel` / `onaction`: enlace al final de esa línea, como el de `Notice` · `blocked`: sin casilla ni tamaño, con un icono de prohibido decorativo en su lugar, título en `text.secondary` y badge neutro atenuado; solo el enlace recibe el foco · desde 4.4b, `source="claude"` (una recomendación de Claude para la unidad: título con el nombre de la carpeta, `verb` en negrita delante del motivo, «Borrar · …», sin verbo cuando es «Revisar»); bloqueada, conserva el tamaño atenuado y su icono es un candado (`locked`, protegida, con «Protegida: no se puede borrar» como `verb`) o el círculo de información (consejo de «Conservar» / «Mover a otro disco») | Sugerencias | ✅ 4.1b · lo excluido y `blocked` en 4.1c · Claude en 4.4b |
| `AiRecommendation` | una recomendación de Claude en el informe de «¿Qué es esto?»: carpeta en mono (`pathText` recortado por el centro, completa en el `title`) que es un botón («Ir a esta carpeta en el Explorador»), tamaño en mono, acción (`actionLabel`, ninguna cuando es «Revisar»), `Badge` `safe` / `review`, candado con «Protegida» y el motivo · **sin casilla**: la IA nunca marca (RF-AI-3) · `ongo` | Explorador (diálogo del informe) | ✅ 4.4a |
| `SelectionSummary` | tarjeta `accent.surface` con «Seleccionado», el total en `bz-type-display` (`accent`; `accent.disabled-text` con `empty`), una línea de detalle (región `status`, se anuncia al cambiar), dos acciones secundarias (`Button` `accent` denso), la principal a todo el ancho (`suggest.total-h` de alto, deshabilitable) y una nota · `busy`: forma `suggest.total-w` × `suggest.total-h` en lugar del total, todo deshabilitado y `aria-busy` · desde 4.4b, `extra`: una línea más de la región `status` con el icono `sparkles` en acento («Incluye 1 sugerencia de Claude») | Sugerencias | ✅ 4.1b · `extra` en 4.4b |
| `UnreadableList` | carpetas sin permiso por motivo sobre `bg.code`: un grupo por motivo con su título (solo si hay varios; con uno, lo nombra el diálogo), rutas en mono recortadas con «…» (completas en el `title`) y «Y N más.» · hasta `dialog.list-max` con scroll propio y foco de teclado · `role="group"` con nombre | Analizando, Explorador | ✅ 3.3b |
| `DeleteResult` | resumen anunciado como alerta · una fila por elemento con icono y texto de estado (`circle-check` en `success.text`, `contrast` en `accent`, `circle-x` en `danger`), nombre, tamaño, qué pasó, mensaje del sistema en mono y los primeros errores con su ruta y «y N más» · hasta `dialog.list-max` con scroll · sin botones (van en el `Dialog`) | Diálogo de borrado | ✅ 2.3b |
| `CartBar` | título, total mono en `accent` y botón principal (puede ir deshabilitado) sobre `accent.surface` con borde `accent.border` · un `Chip` por elemento en una línea (sin elementos, la ayuda `empty` en su sitio, con el mismo alto); los que no caben, tras «+N» (`aria-expanded`, nombre accesible «Ver las N restantes»), que la despliega en varias líneas hasta `cart.open-max` con scroll propio; «Ver menos» la recoge · mide los chips con una copia oculta y `fitCount` (pura) · al quitar un chip, el foco pasa al siguiente | Explorador (al pie, siempre) | ✅ 2.2 |
| `Splitter` | divisor vertical que ocupa el hueco entre dos zonas y cambia el ancho de una de ellas (`edge`: `end` si está a la derecha) · invisible en reposo; línea `accent` de `splitter.line` con el puntero encima, arrastrando o con el foco, más el anillo de `focus.ring` · cursor `col-resize` · arrastre con captura del puntero, limitado a `min` y `max` · `role="separator"` vertical con `aria-valuenow`, `aria-valuemin` y `aria-valuemax`, un punto de Tab · ←/→ (`splitter.step`), con Mayús (`splitter.step-large`), Fin al máximo, Inicio y doble clic piden el ancho automático (`onreset`) · avisa con `onchange` y, al soltar o tras una tecla, `oncommit` | Explorador | ✅ 3.3c |
| `Treemap` (viz, `lib/viz/treemap/`) | una vista como la del icicle, con 5 niveles, como rectángulos *squarified* anidados, de mayor a menor · el foco ocupa todo el mapa; cada carpeta con sus hijos dentro lleva una cabecera de `treemap.header` con «nombre · tamaño» (el foco, «↑ » fuera de la raíz) y su interior cubierto con `overlay.scrim` · cada nivel bajo el foco, aclarado una vez más con `overlay.depth` (hasta 3 veces), y borde interior `overlay.block-edge` en todos los bloques (1 px las carpetas, 2 px los ficheros) · lo recortado por pequeño deja su hueco al final · carpeta sin sitio (`treemap.nest-min`) o más estrecha que su nombre (`treemap.label-min`) lisa, sin sus hijos; bloque por debajo de `treemap.draw-min`, sin dibujar ni elemento accesible · hoja con nombre y tamaño, solo nombre o nada según su alto (`treemap.label-lines`, `treemap.label-line`) · el resto como `Icicle`: color del tipo, «Otros ficheros» (`opacity.other`), fichero grande (icono y borde), seleccionado (anillo `focus.ring`), puntero encima (`brightness(1.12)`), marcado (rayado `accent`), tooltip, menú, capa accesible con tabindex itinerante y animación con `motion.resize` · la cabecera del foco sube; su hueco solo lo selecciona · ocupa el alto que le da su columna, como mínimo `treemap.min-height` | Explorador | ✅ 4.2 |
| `ViewToggle` | grupo de opciones con icono y texto sobre `bg.sunken` con borde `border` (hasta 4.2i usaba un token inexistente, `border.default`, y salía sin borde y con 42 px de alto); la elegida en `bg.raised` y `text.primary`, las demás en `text.secondary` (`bg.row-hover` con el puntero encima) · `role="radiogroup"` con nombre y un `role="radio"` por opción, un punto de Tab en la elegida · ←/→ (y ↑/↓) eligen la anterior o la siguiente (dando la vuelta) y mueven el foco, Inicio y Fin la primera y la última · anillo de `focus.ring` con el foco · avisa con `onchange` y no guarda nada | Explorador | ✅ 4.2 |

> **Explorador en 1.4b** (decisión del usuario): la columna derecha del Explorador tiene solo la tarjeta de selección; el panel con la lista de hijos (`FolderRow`) llega con 1.5. La profundidad del icicle es 4 hasta que Ajustes (3.5) tenga una sección para elegirla (el núcleo acepta de 2 a 5). *Sustituido en 4.2f*: los niveles son automáticos y no hay ajuste (decisión 28 de 01-funcional).
>
> **Explorador en 1.5**: bajo la tarjeta, el panel «Dentro de …» con la lista de hijos del foco (hasta 200 filas y un pie con el resto; la lista se desplaza dentro del panel y la pantalla ocupa el alto de la ventana, sin scroll de página) y, fuera de la raíz, el botón «Subir a …» en su cabecera, sin casillas ni candados (llegan con 2.2 y 2.1); el menú contextual tiene «Mostrar en Finder / el Explorador» y «Copiar ruta», sin «Marcar para borrar» (2.2) ni «¿Qué es esto?» (4.4) ni atajos; los resultados se cuentan en un `Toast` abajo a la izquierda. Mesas 3.19–3.27.

> **Explorador en 2.1** (`add-protected-paths`): como en 1.5, más el candado tras el nombre de las filas protegidas y, en la tarjeta de selección, la línea «Protegida: no se puede borrar desde Barrendero» con un candado de `icon.14`, también para la raíz. Los bloques del icicle no dibujan candado: lo anuncia su elemento accesible («System, 63,8 GB, protegida»). Sin casillas (2.2). Mesas 3.28–3.32 (alcance `2.1` del canvas).

> **Explorador en 2.1b** (`update-panel-navigation`, decisión del usuario): el clic en una fila de la lista entra en la carpeta, como en su bloque del icicle; en un fichero, en «Otros ficheros» o en una carpeta vacía o sin permiso solo selecciona. Las filas no tienen botón de entrar: toda carpeta lleva el icono de carpeta y todo fichero el de fichero. El botón para subir pasa a «↑ Users» (`Button` fantasma denso con icono) en una línea propia encima del título «Dentro de …», que así no se desplaza; se anuncia como «Subir a Users». Canvas versión 21: cambia en todos los alcances y se reexportaron `03-explorador.png`, 3.1–3.8 y 3.19–3.32.

> **Explorador en 2.2** (`add-deletion-cart`): casilla a la izquierda de cada fila (deshabilitada en las protegidas; marcada y deshabilitada dentro de una carpeta marcada; sin casilla, con su hueco, en «Otros ficheros»), nombre tachado en lo marcado, bloques rayados con `accent`, «Marcar para borrar» / «Quitar de «Para borrar»» con «Espacio» como primera entrada del menú (deshabilitada con el motivo) y la ayuda de uso «Clic: entrar · clic derecho: acciones · Espacio: marcar». La barra de la unidad gana «Marcado» y, con algo marcado, «→ hasta N GB libres al borrar lo marcado». «Para borrar» deja de ser un panel bajo la lista y pasa a ser una barra al pie de la pantalla, a todo el ancho y siempre visible, vacía con una ayuda para marcar (decisiones del usuario: el panel le quitaba alto a la lista, y una barra que apareciera al marcar también), con «Revisar y borrar…» deshabilitado hasta 2.3. Mesas 3.33–3.41 (alcance `2.2` del canvas, versiones 22 a 24).

> **Explorador en 2.3b** (`add-deletion-dialog`): «Revisar y borrar…» se habilita con algo marcado y abre el diálogo de confirmación (también ⌘⌫ / Supr): «Borrar N elementos · <total>», las rutas completas, «Cómo borrar» con la Papelera preseleccionada («Se puede recuperar desde la Papelera…»: Deshacer llega con 2.4) y el definitivo en rojo. El mismo diálogo muestra «Moviendo a la Papelera…» / «Eliminando definitivamente…» con el avance, sin poder cerrarse, y, si hubo fallos, «Borrado con fallos» con el resultado por elemento y «Eliminar definitivamente…» para lo que no cabe en la Papelera; si el backend rechaza la petición, «No se ha borrado nada». Sin fallos, se cierra con un aviso sin Deshacer ni Vaciar (2.4, 2.5). La barra de la unidad gana «En Papelera» (lo movido por Barrendero en la sesión). Mesas 3.42–3.53 (alcance `2.3b`, canvas versión 25).

> **Explorador en 2.4** (`add-undo-delete`): el aviso «Movido a la Papelera: 108 GB» gana «Deshacer» cuando el borrado no tuvo fallos y el backend puede deshacerlo, y ya no se cierra solo (se cierra con ✕, con otro aviso o con otro borrado). Mientras deshace, el botón se ve ocupado y «Revisar y borrar…» no abre la confirmación. Al terminar, «Restaurado desde la Papelera: 108 GB» (se cierra solo), con el icicle, la lista y «En Papelera» de vuelta, el foco de la vista igual y nada marcado de nuevo; si algo no volvió, un aviso de error con cada elemento y su motivo («Sigue en la Papelera»). Si el foco del teclado estaba en «Deshacer», pasa a la selección. La opción de la Papelera vuelve a decir «Se puede deshacer». Mesas 3.54–3.58 (alcance `2.4`, canvas versión 26).

> **Explorador en 2.5** (`add-empty-trash`): «En Papelera» es el total de la Papelera de la unidad (lo que ya estaba más lo movido por Barrendero) cuando el backend lo conoce; sin acceso (macOS sin «Acceso total al disco») es solo lo movido. «Vaciar Papelera…» aparece en la barra de la unidad (a la derecha de la leyenda; la fila reserva siempre el alto del botón, así que no hay salto cuando la Papelera pasa a tener algo y el botón queda a la misma distancia de la barra que la leyenda, `space.10`) y en el aviso tras mover a la Papelera, junto a «Deshacer» (ese aviso ya no se cierra solo), siempre que la Papelera tenga algo o no se pueda leer. Abre «¿Vaciar la Papelera de <unidad>?» con «Movido ahora con Barrendero», «Ya estaba en la Papelera» y «Se liberarán» (leídos al abrirlo), el foco en «Cancelar» (desde 4.2e, en el propio diálogo, sin nada resaltado) y «Vaciar Papelera» en `danger`; mientras vacía, «Vaciando la Papelera… · <total>» sin botones y sin poder cerrarse; al terminar, «Papelera vaciada: <bytes> liberados · Ahora tienes <libre> libres» (se cierra solo) o un aviso de error con lo que queda y por qué. Sin acceso, el diálogo es «Vacía la Papelera desde Finder», con el candado en `accent`, solo lo movido y «Abrir la Papelera». Mesas 3.4, 3.5, 3.8 y 3.59–3.63 (alcance `2.5`, canvas versiones 27 y 28).

> **Explorador en 3.3c** (`add-resizable-panel`, decisiones del usuario): el panel derecho ya no se queda en 360 px. Ocupa el 25 % del ancho del Explorador, entre 360 y 720 px (a 1440 px de ventana sigue en 360), y el divisor del hueco entre el icicle y el panel cambia su ancho, de 360 px hasta dejar al icicle 640 px. El divisor no se ve en reposo. El ancho elegido se recuerda entre arranques como proporción, y el doble clic o Inicio vuelven al automático. Si no caben el icicle y el panel lado a lado, el panel baja, como antes, y no hay divisor. Mesas 3.69–3.73 (canvas versión 39).

> **Explorador en 4.2** (`add-treemap-view`, decisiones del usuario): a la derecha de la ruta de navegación, el selector «Treemap / Icicle» (`ViewToggle`, «Vista del mapa»; con el treemap primero desde 4.2b `make-treemap-default-view`, decisión del usuario del 2026-11-29), que cambia el mapa sin cambiar el foco, la selección, las marcadas, la tarjeta, la lista ni «Para borrar» (pide la vista del mismo foco con 5 niveles para el treemap y 4 para el icicle; desde 4.2f, 8 para el icicle; un bloque seleccionado que el icicle no tiene pasa a su carpeta más cercana). La vista elegida se recuerda entre arranques (`localStorage`); sin preferencia, el treemap (desde 4.2b; antes, el icicle). El treemap es anidado con cabeceras (decisión 22 de 01-funcional §7) y ocupa el alto de la fila del cuerpo, con la leyenda debajo; el icicle conserva su alto. La cabecera del foco sube; un clic en su hueco solo lo selecciona. Mesas 3.74–3.80 (canvas versión 45).

> **Explorador en 4.2c** (`fix-short-window-layout`, decisión del usuario del 2026-11-30): en una ventana baja (menos de unos 770 px de alto con el icicle u 825 px con el treemap, a 1280 px de ancho) o estrecha (el panel bajo el mapa), la barra «Para borrar» ya no se pinta encima del mapa ni del panel. El cuerpo del Explorador no baja del alto del mapa (su ruta y su selector, el icicle a su alto o el treemap a su mínimo, la leyenda y la ayuda de uso), la página se desplaza y la barra queda al final. Con el panel debajo, el panel no pasa del alto de la ventana y su lista se desplaza dentro. Se descartó fijar la barra al pie de la ventana con el centro desplazable. Con la ventana a su tamaño no cambia nada, ni en el canvas ni en las capturas.

> **Explorador en 4.2f** (`adapt-icicle-depth`, decisión del usuario del 2026-11-30, decisión 28 de 01-funcional): el icicle y el treemap ocupan el mismo espacio, el alto de la fila del cuerpo con `treemap.min-height` de mínimo, y el icicle muestra los niveles que tienen sentido, sin ajuste: hasta la fila más profunda con algún bloque con sitio para su nombre (`icicle.label-min`) o la del bloque seleccionado, nunca una fila por debajo de `icicle.row-min` (44 px; en una ventana baja se ven menos filas). La fila del foco mide `icicle.row-0` (48 px) y las demás se reparten el resto en la proporción 76 : 66 : 58 : 52 (52 desde la quinta). Pocas filas útiles dan filas altas: es lo elegido frente a dejar hueco. Las filas que aparecen o desaparecen se animan con `motion.resize`. Canvas: el icicle de `Explorer` con la misma regla sobre el mapa de 990 × 580 px del treemap; 92 mesas reexportadas (todas las del Explorador con el icicle, salvo «Cargando» y «Sin análisis», que no lo muestran).

> **Explorador en 4.2i** (`add-tooltip-toggle`, decisión del usuario del 2026-11-30, decisión 29 de 01-funcional): a la derecha del selector «Treemap / Icicle», separado `space.8`, el interruptor del tooltip. Es un `IconButton` de dos estados en la variante `track`, con nombre fijo («Detalles al pasar el puntero» / «Details on hover», también en el `title») y el estado en `aria-pressed`. Activado, muestra `message-square-text` sobre `bg.raised`; desactivado, `message-square-off` sobre la pista. Desactivado, los dos mapas dejan de mostrar el tooltip, pero el bloque bajo el puntero se sigue resaltando y responde igual. Va justo después del selector en el orden de Tab y se recuerda como la vista del mapa. Estados: 03.89–03.91.

Notas de implementación:

- Las casillas y los radios son `<input>` nativos (teclado, formularios y estado «mixto» del webview) dibujados con `appearance: none` y tokens, porque WebKit tiñe `accent-color` y no coincidía con el diseño. Sin marcar: `bg.raised` con borde `border.hover`; marcada o indeterminada: `accent` con check o guion en `text.inverse`; radio marcado: anillo y punto en `accent` (o `danger`). El canvas usa `color-scheme: dark` desde su versión 10 y, desde la 49, el `color-scheme` del tema de cada mesa.
- Hover de los botones (el canvas no lo define): principal → `accent.hover`; secundario → `border.hover`; fantasma → `bg.row-hover`; peligro → `brightness(1.12)`, como los segmentos del icicle.

> **Explorador en 3.4** (`add-folder-rescan`): «Volver a analizar esta carpeta» (`refresh-cw`) es la última entrada del menú contextual de una carpeta que no es la raíz (también protegida: no borra nada) y un botón fantasma denso al pie de la tarjeta de selección. Abre un `Dialog` `sm` «Volviendo a analizar «…»» con la ruta, una `ProgressBar` indeterminada, «N ficheros · tamaño» y «Cancelar»; se muestra tras `motion.reveal.delay` (300 ms) para que una carpeta pequeña no parpadee. Termina en un `Toast` de éxito («Carpeta actualizada», antes y ahora) o informativo («Ya no estaba»). El aviso de desfase es un `Banner` bajo la cabecera con el icono `circle-alert` y dos acciones, «Reanalizar» (`tone="accent"`) y «Cerrar» (fantasma), como el aviso de permisos de Unidades.

### 2.7 Accesibilidad

- Contraste AA en todos los textos, incluidos los grises de 11–13 px.
- Foco visible: anillo blanco de 2 px (dentro del bloque en el icicle). Desde 4.2e, solo con el teclado: tras un clic (o el trackpad, o el tacto), el foco que la app mueve por su cuenta (al volver de Sugerencias, al cerrar un diálogo, al quitar un chip, en el menú contextual abierto con clic derecho) no se pinta, ni con el anillo ni con la sombra de las filas ni con el fondo del elemento del menú, hasta que se pulsa cualquier tecla. Lo lleva `data-input="pointer" | "keyboard"` en `<html>` (`lib/focus/modality.ts`) y lo aplican `global.css`, `FolderRow` y `ContextMenu`.
- Icicle manejable con teclado (1.4b): un único punto de Tab que lleva al bloque seleccionado; ←/→ hermanos de la misma fila, ↓ primer hijo, ↑ bloque de arriba, Intro entra en una carpeta con algo dentro, Retroceso sube el foco y Espacio marca o desmarca el bloque (2.2; si no se puede, se anuncia el motivo). Cada bloque se anuncia con su nombre, su tamaño y si es un fichero, «Otros ficheros» o una carpeta sin permiso; el cambio de foco se anuncia («Mostrando Users»).
- Lista de hijos manejable con teclado (1.5): el botón «↑ <carpeta de arriba>» encima del título del panel es un punto de Tab propio (se anuncia «Subir a …»); la lista es otro único punto de Tab (la fila seleccionada o la primera); ↑/↓ mueven la selección sin entrar, Inicio y Fin van a la primera y a la última, Intro entra en una carpeta con algo dentro, Retroceso sube y Espacio marca o desmarca la fila (2.2). La casilla de cada fila no es un punto de Tab: con el teclado se marca con Espacio sobre la fila, y cada marca o desmarque se anuncia por una región viva («Caches marcada para borrar. Total: 108 GB»). Con el ratón, el clic en una carpeta con algo dentro entra y en lo demás selecciona (2.1b). Cada fila se anuncia como su bloque.
- Menú contextual (1.5): clic derecho, Mayús+F10 o la tecla de menú en un bloque o en una fila; el foco va al primer elemento, ↑/↓ e Intro, y Esc lo cierra y devuelve el foco a donde estaba.
- El icicle tiene un **equivalente en lista** (el panel lateral) y una capa de botones accesibles por encima del Canvas.
- El divisor entre el icicle y el panel (3.3c) es un punto de Tab propio, entre los dos: un separador vertical «Ancho del panel» que anuncia su ancho en px. ←/→ lo mueven 16 px (64 con Mayús), Fin lleva el panel al máximo e Inicio lo devuelve al ancho automático, como el doble clic. Con el foco muestra la línea `accent` y el anillo de `focus.ring`; en reposo no se ve, pero el cursor cambia a `col-resize` sobre el hueco.
- El treemap (4.2) se maneja con las mismas teclas que el icicle, sobre la misma vista: un único punto de Tab en el bloque activo, ←/→ al anterior o siguiente del mismo nivel (saltando los que no se dibujan por falta de sitio), ↓ al primer hijo dibujado, ↑ a su carpeta, Intro entra, Retroceso sube y Espacio marca; cada bloque dibujado tiene un botón con el mismo nombre accesible que en el icicle, y Mayús+F10 abre el menú en su esquina inferior izquierda. El selector «Vista del mapa» es un grupo de opciones (`radiogroup`) con un punto de Tab: ←/→ (y ↑/↓, Inicio y Fin) eligen la vista y mueven el foco.
- Volver a analizar una carpeta (3.4): desde el menú (teclado incluido) o desde la tarjeta. El diálogo pone el foco en sí mismo, sin nada resaltado (desde 4.2e; antes, en «Cancelar»); Esc y la X cancelan y el foco vuelve a lo que lo abrió; lo contado se anuncia con `aria-live="polite"` y la barra indeterminada no anuncia un valor. Si al terminar se quitan marcas de dentro de la carpeta, se anuncia cuántas. El aviso de desfase tiene `role="status"`.
- El diálogo de borrado (2.3b) se abre con «Revisar y borrar…», ⌘⌫ (macOS) o Supr (Windows), con el foco en el propio diálogo y nada resaltado (desde 4.2e; antes, en «Cancelar»), así que Intro no confirma nada; mientras se borra, Esc no lo cierra y el avance se anuncia (`role="status"`); el resultado con fallos y el rechazo se anuncian como alerta. Al cerrarse, el foco vuelve a «Revisar y borrar…» o, si ya está deshabilitado o desapareció, a la fila o al bloque seleccionado.
- Ajustes (3.5) es un `Dialog` «Ajustes» que abre el engranaje de la cabecera (Unidades y Explorador; `aria-haspopup="dialog"`, con `title`) y, en macOS, «Ajustes…» o ⌘,. El foco va al propio diálogo (desde 4.2e; antes, a la opción marcada de «Idioma», un `RadioGroup` con su `legend`): el primer Tab lleva a la X y el segundo a «Idioma»; al cerrarse vuelve a quien lo abrió. Cada opción de idioma declara su `lang`. En Unidades el engranaje es la primera parada de Tab, antes del banner y las tarjetas.
- Los diálogos (`Dialog`, `<dialog>` nativo con `showModal()`) dejan inerte el resto de la página y, al abrirse, ponen el foco en el propio diálogo, que se anuncia por su título, sin ningún botón ni opción enfocados ni resaltados (desde 4.2e; antes, en «Cancelar» o en el primer control): así Intro no confirma nada por accidente. El primer Tab lleva a la X de arriba a la derecha («Cerrar»), Tab y Mayús+Tab recorren solo el diálogo dando la vuelta, se cierran con Esc o con la X y devuelven el foco a quien los abrió. **Un clic en el velo no los cierra**, para que una confirmación de borrado no se pierda por accidente.
- Botones de un diálogo (4.2e): el botón principal es la acción a la que lleva el diálogo. En una confirmación, la acción confirmada (principal o `danger`) y «Cancelar» secundario. Cuando cerrar es la salida natural (Ajustes, «Avisos del análisis», «Ver lo que se envió», el resultado o el rechazo de un borrado), «Cerrar» es el principal y lo demás («Eliminar definitivamente…», «Volver a Unidades») secundario; en la vista «lo enviado» de «¿Qué es esto?», «Volver al informe», su única salida, también es principal.

### 2.8 Adaptación a cada SO

| Aspecto | macOS | Windows 11 |
|---|---|---|
| Barra de título | Superpuesta, semáforos a la izquierda; dejar 80 px libres | Nativa con botones a la derecha |
| Atajos | ⌘⌫ abre la confirmación de borrado (nunca borra sin ella; 2.3b), ⌘R reanalizar, ⌘, abre Ajustes (menú de la app, 3.5) | Supr abre la confirmación (2.3b), Ctrl+R; Ajustes solo con el engranaje |
| Menú de la app | Propio, en el idioma activo (3.5): «Barrendero» (Acerca de, Ajustes…, Servicios, Ocultar, Ocultar otros, Salir), Archivo, Edición, Visualización, Ventana y Ayuda | Sin menú |
| Textos | «Papelera», «Mostrar en Finder» (en inglés, ver §2.9) | «Papelera de reciclaje», «Mostrar en el Explorador» (en inglés, ver §2.9) |
| Permisos | «Acceso total al disco» | «Ejecutar como administrador» |

### 2.9 Textos e idioma

La interfaz está en español y en inglés (RNF-9; `add-i18n-foundation`). Arranca en el idioma del sistema si es uno de los dos y, si no, en inglés.

- **Ningún texto escrito a mano** en pantallas ni componentes: todo sale de `ui/src/lib/i18n/messages/es.ts` y `en.ts`, incluidos los nombres accesibles y lo que se anuncia al lector de pantalla. Los componentes base reciben sus textos como propiedades. Lo comprueba `no-literal-text.test.ts`; `/catalog` queda fuera.
- **Mayúsculas**: solo la primera palabra y los nombres propios, en los dos idiomas («Explorar resultados parciales», «Explore partial results»).
- **Tono**: tú en español («Vuelve a conectarla»); imperativo directo en inglés («Reconnect it»). Frases cortas.
- **Comillas**: «…» en español y “…” en inglés. Apóstrofo tipográfico (’) en inglés.
- **Detalles técnicos** del sistema (mensajes de error del SO): se muestran como llegan, en monoespaciada, debajo de un título y un texto traducidos.
- El diseño de referencia (`docs/design-hifi/`) está en español. El inglés se revisa con las capturas de `ui/e2e/i18n.test.ts`: si un texto en inglés no cabe, se acorta antes de tocar el diseño.

Glosario (un término nuevo se añade aquí antes de usarlo):

| Español | Inglés | Notas |
|---|---|---|
| Unidades / unidad | Drives / drive | |
| Analizar · Analizando · Sin analizar | Scan · Scanning · Not scanned | |
| Análisis | Scan | «Análisis completo» → «Scan complete» |
| Carpeta · fichero | Folder · file | |
| Libre(s) · usado | Free · used | «212 GB libres» → «212 GB free» |
| Disco local (D:) | Local Disk (D:) | Unidad de Windows sin etiqueta, como la llama el Explorador |
| SSD interno · disco duro · extraíble · unidad de red | Internal SSD · hard disk · removable · network drive | |
| No responde | Not responding | |
| Sin permiso de lectura | Without read permission | |
| Papelera (macOS) | Trash | |
| Papelera de reciclaje (Windows) | Recycle Bin | |
| Mostrar en Finder | Show in Finder | |
| Mostrar en el Explorador | Show in File Explorer | |
| Acceso total al disco | Full Disk Access | Ajuste de privacidad de macOS |
| Ajustes del Sistema (macOS) · Configuración (Windows) | System Settings · Settings | |
| Ejecutar como administrador | Run as administrator | |
| Protegida por macOS | Protected by macOS | Carpeta sin permiso por `EPERM` (privacidad de macOS o SIP), 3.2 |
| Ajustes del Sistema | System Settings | Ajustes de macOS 13+ |
| Volver a Unidades | Back to Drives | |
| Reintentar | Try again | |
| Reanalizar | Rescan | Explorador (1.4b): la unidad entera |
| Volver a analizar esta carpeta | Rescan this folder | Menú contextual y tarjeta de selección: solo esa carpeta (3.4). No usar «Reanalizar» para esto |
| Volviendo a analizar «…» · Carpeta actualizada · Antes … · ahora … · Ya no estaba · Se ha quitado del análisis. | Rescanning “…” · Folder updated · Before … · now … · No longer there · It has been taken out of the scan. | Diálogo y avisos de volver a analizar una carpeta (3.4) |
| El disco ha cambiado desde el análisis · Hay … más / menos en uso que cuando se analizó. | This drive has changed since the scan · … more / less in use than when it was scanned. | Aviso de desfase del Explorador (3.4); se habla del espacio en uso, no de «cambios» concretos |
| Análisis parcial | Partial scan | Badge del Explorador tras «Explorar resultados parciales» |
| carpetas sin acceso | folders not accessible | Acceso de la cabecera del Explorador a los avisos del análisis (3.3b) |
| Avisos del análisis | Scan notices | Diálogo del Explorador con los avisos y la lista de carpetas sin permiso (3.3b) |
| Otros ficheros | Other files | Bloque de los ficheros sueltos de una carpeta |
| Fichero (badge) · Fichero ≥ 1 GB | File · File ≥ 1 GB | Ficheros grandes (RF-EXP-10) |
| Sistema · Documentos · Cachés · Desarrollo · Multimedia · Aplicaciones | System · Documents · Caches · Development · Media · Apps | Tipos de contenido (RF-EXP-3) |
| En uso · Libre · libres de | Used · Free · free of | Barra de la unidad del Explorador |
| % del disco | % of disk | Tarjeta de selección («78,0 % del disco · Sistema») |
| Analizado hace 2 min | Scanned 2 min ago | |
| Analizado hace 3 h (parcial) | Scanned 3 h ago (partial) | Análisis guardado que se paró (add-scan-cache) |
| Ver último análisis | View last scan | Abre el análisis guardado sin analizar (RF-DRV-5) |
| Mapa de carpetas | Folder map | Nombre accesible del icicle |
| Dentro de Users · 5 elementos | Inside Users · 5 items | Panel con la lista de hijos del foco (1.5) |
| y 1.800 más | and 1,800 more | Pie del panel cuando la lista se recorta a 200 filas |
| No hay nada dentro | Nothing inside | Panel de una carpeta vacía |
| Subir a Users | Up to Users | Nombre accesible del botón «↑ Users» del panel para subir un nivel (el texto visible es solo el nombre de la carpeta) |
| Ancho del panel | Panel width | Nombre accesible del divisor entre el icicle y el panel (3.3c) |
| Vista del mapa · Treemap · Icicle | Map view · Treemap · Icicle | Selector junto a la ruta del Explorador y sus opciones, en ese orden (4.2, 4.2b); «icicle» y «treemap» no se traducen |
| Copiar ruta · Ruta copiada | Copy path · Path copied | Menú contextual y su aviso |
| Protegida · Protegida: no se puede borrar desde Barrendero | Protected · Protected: Barrendero can’t delete this | Candado de las filas y línea de la tarjeta de selección (2.1); «protegido» para un fichero |
| Marcar para borrar · Quitar de «Para borrar» · Espacio | Mark for deletion · Remove from “To delete” · Space | Menú contextual y casilla de las filas (2.2); «marcada» / «marcado» en lo que se anuncia |
| Para borrar · Revisar y borrar… · Quitar Caches | To delete · Review and delete… · Remove Caches | Barra al pie del Explorador (2.2) y botón de quitar de cada chip |
| +12 · Ver las 12 restantes · Ver menos | +12 · Show the other 12 · Show less | Chip que despliega la barra «Para borrar» y su nombre accesible |
| Marcado · hasta 320 GB libres al borrar lo marcado | Marked · up to 320 GB free after deleting what’s marked | Barra de la unidad del Explorador (2.2) |
| Protegida: no se puede borrar · Ficheros sueltos: no se pueden marcar en bloque · Ya incluida en una carpeta marcada | Protected: can’t be deleted · Loose files: can’t be marked as a block · Already inside a marked folder | Motivo bajo «Marcar para borrar» deshabilitado y anuncio de Espacio (2.2) |
| Sugerencias · Sugerencias de limpieza · Volver al explorador | Suggestions · Cleanup suggestions · Back to the explorer | Acceso de la cabecera del Explorador («Sugerencias · 98,3 GB») y pantalla (4.1b) |
| Seguro · Revisar | Safe · Review | Badge de cada sugerencia (RF-SUG-2) |
| Desarrollo · Cachés · Sistema y apps · Descargas | Development · Caches · System and apps · Downloads | Grupos de Sugerencias |
| Seleccionado · Solo las seguras · Ninguna | Selected · Only the safe ones · None | Resumen de Sugerencias |
| 4 de 5 sugerencias · hasta 314 GB libres al borrarlas | 4 of 5 suggestions · up to 314 GB free after deleting them | Resumen; «y vaciar la Papelera» → «and emptying the Trash» |
| Borrar 4 sugerencias · 95,1 GB | Delete 4 suggestions · 95.1 GB | Título de la confirmación desde Sugerencias |
| Sin contar 12 carpetas sin permiso · Sin contar 1 carpeta protegida · 2,1 GB (unidos con «y») | Not counting 12 folders without permission · Not counting 1 protected folder · 2.1 GB (joined with “and”) | Línea de lo que una regla dejó fuera en su tarjeta (4.1c) |
| No se ha podido leer: 1 carpeta sin permiso · Protegida: no se puede borrar · 7,2 GB · No se puede sugerir: … | Couldn’t be read: 1 folder without permission · Protected: can’t be deleted · 7.2 GB · Can’t be suggested: … | Tarjeta sin casilla de una regla sin nada que borrar (4.1c) |
| Ver los avisos del análisis | See the scan notices | Enlace de la tarjeta cuando lo excluido es por permiso; abre «Avisos del análisis» (4.1c) |
| Títulos de las reglas («Cachés de usuario», «Archivos de Xcode», «node_modules (3 carpetas)») | Rule titles (“User caches”, “Xcode archives”, “node_modules (3 folders)”) | Uno por `id` de `rules/suggestions.toml`; los nombres de herramientas (Xcode, npm, Cargo, Homebrew, NuGet, Gradle) no se traducen |
| Ya no está en el disco | It’s no longer on the disk | Aviso de error: se movió o borró desde fuera tras el análisis |
| Borrar 2 elementos · 108 GB · Revisa la lista antes de confirmar · Cómo borrar | Delete 2 items · 108 GB · Check the list before you confirm · How to delete | Diálogo de confirmación del borrado (2.3b) |
| Mover a la Papelera · Eliminar definitivamente · Cancelar | Move to Trash · Delete permanently · Cancel | Opciones y botones de la confirmación; «Papelera de reciclaje» / «Recycle Bin» en Windows |
| Se puede deshacer. Sigue ocupando espacio hasta que vacíes la Papelera · Libera el espacio al momento. No se puede deshacer | You can undo it. It still takes up space until you empty the Trash · Frees the space right away. Can’t be undone | Descripción de cada opción (en 2.3b decía «Se puede recuperar desde la Papelera»; «Se puede deshacer» desde 2.4) |
| Moviendo a la Papelera… · Eliminando definitivamente… · Borrando 1 de 2… | Moving to Trash… · Deleting permanently… · Deleting 1 of 2… | Estado «borrando» |
| Borrado con fallos · Se han liberado 15,9 GB · Se borró en parte · No se borró · Sigue en «Para borrar» | Deleted with problems · 15.9 GB freed · Partly deleted · Not deleted · Still in “To delete” | Resultado de un borrado con fallos |
| En uso por otra app · Sin permiso · Hay otro volumen montado dentro · Ha cambiado desde el análisis · Esta unidad no tiene Papelera o no cabe en ella · Error del sistema | In use by another app · No permission · Another volume is mounted inside · It changed after the scan · This drive has no Trash, or it doesn’t fit · System error | Motivos de fallo (códigos `DeleteFailure`) |
| Eliminar definitivamente… | Delete permanently… | Oferta del resultado para lo que no cabe en la Papelera; vuelve a pedir confirmación |
| No se ha borrado nada | Nothing was deleted | Petición rechazada por el backend (códigos `DeleteError`) |
| Movido a la Papelera: 108 GB · Eliminado definitivamente: 108 GB · Ahora tienes 321 GB libres | Moved to Trash: 108 GB · Deleted permanently: 108 GB · You now have 321 GB free | Toast tras borrar sin fallos |
| En Papelera · y vaciar la Papelera | In Trash · and emptying the Trash | Segmento de la barra de la unidad y línea de «libre tras borrar» (2.3b) |
| Deshacer · Restaurado desde la Papelera: 108 GB | Undo · Restored from the Trash: 108 GB | Botón del toast tras mover a la Papelera y su aviso al terminar (2.4) |
| No se ha restaurado 1 elemento · Caches: ya hay algo con ese nombre en su sitio. Sigue en la Papelera · ya no está en la Papelera · su carpeta ya no existe | 1 item wasn’t restored · Caches: something with that name is already in its place. It’s still in the Trash · it’s no longer in the Trash · its folder no longer exists | Toast de error al deshacer con fallos (códigos `UndoFailure`) |
| No se ha podido deshacer · Este borrado ya no se puede deshacer desde aquí. Lo movido sigue en la Papelera | Couldn’t undo · This deletion can no longer be undone from here. What was moved is still in the Trash | Deshacer rechazado por el backend (códigos `UndoError`) |
| Vaciar Papelera… · ¿Vaciar la Papelera de Macintosh HD? · Vaciar Papelera | Empty Trash… · Empty the Trash on Macintosh HD? · Empty Trash | Barra de la unidad, aviso y diálogo de vaciar (2.5); «Papelera de reciclaje» / «Recycle Bin» en Windows |
| Movido ahora con Barrendero · Ya estaba en la Papelera · Se liberarán | Moved now with Barrendero · Already in the Trash · Will be freed | Desglose del diálogo de vaciar (2.5) |
| Vaciando la Papelera… · Papelera vaciada: 115 GB liberados · Papelera vaciada en parte: 113 GB liberados · Quedan 2,0 GB en la Papelera | Emptying the Trash… · Trash emptied: 115 GB freed · Trash partly emptied: 113 GB freed · 2.0 GB is still in the Trash | Estado «vaciando» y avisos al terminar (2.5) |
| Vacía la Papelera desde Finder · Abrir la Papelera | Empty the Trash in Finder · Open the Trash | Diálogo sin «Acceso total al disco» (Full Disk Access) en macOS (2.5) |
| No se ha vaciado la Papelera | The Trash wasn’t emptied | Vaciar rechazado por el backend (códigos `EmptyTrashError`) |
| Concede «Acceso total al disco» a Barrendero · Abrir Ajustes del Sistema · Ahora no · Reabrir Barrendero | Give Barrendero Full Disk Access · Open System Settings · Not now · Reopen Barrendero | Banner de Unidades en macOS (3.2) |
| 193 carpetas protegidas por macOS · Muchas se pueden leer si concedes «Acceso total al disco» a Barrendero · Las protege la Protección de la integridad del sistema (SIP); ningún permiso las abre | 193 folders protected by macOS · Many can be read if you give Barrendero Full Disk Access · System Integrity Protection (SIP) protects them; no permission opens them | Aviso de Analizando en macOS, sin el permiso y con él (3.2) |
| ¿Abrir Barrendero como administrador? · Abrir como administrador · No se ha concedido el permiso de administrador | Open Barrendero as administrator? · Open as administrator · Administrator permission wasn’t given | Confirmación de relanzar en Windows y UAC rechazada (3.2) |
| Ajustes · General · Idioma · Se aplica al momento en toda la app. · Igual que el sistema (Español) · Español · English · Cerrar | Settings · General · Language · Applies right away to the whole app. · Same as system (Español) · Español · English · Close | Ajustes (3.5); los nombres de idioma van siempre en su propio idioma; el engranaje se llama «Ajustes» |
| Apariencia · «Igual que el sistema» sigue el modo claro u oscuro de macOS. · Igual que el sistema · Claro · Oscuro | Appearance · “Same as system” follows the light or dark mode of macOS. · Same as system · Light · Dark | Ajustes (3.6); «Windows» en lugar de «macOS» en Windows 11, los nombres que usan los dos sistemas |
| No se ha podido guardar la elección · Barrendero seguirá en español hasta que lo cierres y volverá a abrirse en inglés. · Se aplica ahora, pero no se recordará al volver a abrir Barrendero. | Couldn’t save your choice · Barrendero will stay in Spanish until you close it, and will open in English next time. · It applies now, but Barrendero won’t remember it next time it opens. | Aviso de Ajustes con el mensaje del sistema debajo, sin traducir (3.5) |
| Acerca de Barrendero · Ajustes… · Servicios · Ocultar Barrendero · Ocultar otros · Salir de Barrendero · Archivo · Cerrar ventana · Edición · Deshacer · Rehacer · Cortar · Copiar · Pegar · Seleccionar todo · Visualización · Entrar en pantalla completa · Ventana · Minimizar · Zoom · Ayuda | About Barrendero · Settings… · Services · Hide Barrendero · Hide Others · Quit Barrendero · File · Close Window · Edit · Undo · Redo · Cut · Copy · Paste · Select All · View · Enter Full Screen · Window · Minimize · Zoom · Help | Menú de la app en macOS (3.5), con los nombres de macOS; los textos viven en `src-tauri/src/menu.rs` |
| Inteligencia Artificial · Usar Claude · Modelo · Fable · Opus · Sonnet · Haiku · Comprobar de nuevo · Claude Code 2.1.332 · sesión iniciada (Max) | Artificial Intelligence · Use Claude · Model · Fable · Opus · Sonnet · Haiku · Check again · Claude Code 2.1.332 · signed in (Max) | Ajustes (4.4a). «Claude» y «Claude Code» no se traducen; los modelos, tampoco |
| ¿Qué es esto? · IA · Ya hay una consulta en curso | What is this? · AI · Another query is running | Menú contextual de una carpeta, con la IA activada (4.4a) |
| ¿Qué es «…»? · Preguntando a Claude (Opus)… 0:24 · Para ahorrar espacio · Ver lo que se envió · Volver a preguntar · Volver al informe · Informe de Claude · hace 2 días | What is “…”? · Asking Claude (Opus)… 0:24 · To save space · See what was sent · Ask again · Back to the report · Claude’s report · 2 days ago | Diálogo del informe y tarjeta de selección (4.4a). «Informe», no «análisis»: el análisis es el del disco |
| Borrar · Vaciar su contenido · Revisar · Conservar · Mover a otro disco · Seguro · Revisar · Protegida | Delete · Empty its contents · Review · Keep · Move to another drive · Safe · Review · Protected | Acción y badge de cada recomendación de Claude (4.4a); las badges, las mismas que Sugerencias |
| Sugerencias de Claude · Analizar la unidad con Claude · Analizando la unidad con Claude (Opus)… · Volver a analizar con Claude | Claude’s suggestions · Analyze the drive with Claude · Analyzing the drive with Claude (Opus)… · Analyze again with Claude | Sección de Claude en Sugerencias (4.4b) |
| Incluye 1 sugerencia de Claude · Sugerencia de Claude · Protegida: no se puede borrar | Includes 1 Claude suggestion · Claude suggestion · Protected: can’t be deleted | Resumen, fila de la confirmación y tarjeta protegida de Claude (4.4b) |
| La unidad ha cambiado desde el análisis de Claude · Claude no ha encontrado nada más que liberar | The drive has changed since Claude’s analysis · Claude found nothing else to free | Desfase y análisis vacío (4.4b) |
| No se encuentra Claude Code · Claude Code no tiene la sesión iniciada · Has llegado al límite de uso de tu suscripción · La respuesta de Claude no es válida · Claude ha tardado demasiado | Claude Code not found · Claude Code isn’t signed in · You’ve reached your subscription’s usage limit · Claude’s answer isn’t valid · Claude took too long | Errores de la IA (4.4a), siempre con la orden o el paso que lo resuelve; el detalle de Claude Code, sin traducir |

## 3. Pantallas y estados

Cada pantalla debe diseñarse y probarse en **todos** sus estados, no solo en el ideal del concepto:

| Pantalla | Estados obligatorios |
|---|---|
| Unidades | normal · cargando · error al listar · sin «Acceso total al disco» en macOS, y reabrir tras abrir Ajustes (3.2; en Windows no hay banner) · unidad casi llena · unidad desconectada · solo una unidad · unidad de red que no responde · con análisis guardados, uno parcial (3.3) · abriendo el último análisis · no se pudo abrir el último análisis (dañado) |
| Analizando | inicio (0 %) · en curso · con avisos de permisos, por motivo (3.2) · lista de carpetas sin permiso (diálogo, agrupada por motivo) · sin «Acceso total al disco» con «Abrir Ajustes del Sistema» (3.2) · Windows sin elevar con «Ejecutar como administrador» y su confirmación (3.2) · cancelando · error fatal (unidad desmontada) · variante Windows |
| Explorador | normal · foco profundo (ruta larga) · nombres muy largos · carpeta con 1 hijo · carpeta con 2.000 hijos pequeños · con ficheros grandes · menú contextual abierto · con marcadas · diálogo abierto (Papelera / definitivo) · borrando · borrado parcial · toast con Deshacer (2.4) y Vaciar Papelera (2.5) · deshaciendo · restaurado · deshacer con fallos · diálogo de vaciar Papelera · vaciando · Papelera vaciada · vaciado con fallos · vaciar sin acceso (macOS) · barra con segmento «En Papelera» · con carpetas sin permiso: «N carpetas sin acceso» en la cabecera y el diálogo «Avisos del análisis» sin el permiso, con el permiso ya concedido y en Windows sin elevar, con la confirmación de relanzar (3.3b) · análisis desfasado: aviso por el cambio del espacio usado, cerrado y en Windows (3.4; 03.87, 03.88) · volver a analizar una carpeta: la acción en el menú y en la tarjeta, volviendo a analizar con «Cancelar», carpeta actualizada, ya no estaba y rechazado (3.4; 03.82–03.86) · panel ancho en un monitor grande (3.3c) · divisor del panel con el puntero encima, arrastrando y con el foco · ventana estrecha: el panel bajo el icicle, sin divisor (desde 4.2c, la página se desplaza y «Para borrar» queda bajo el panel) · ventana baja (4.2c): el mapa a su alto (el treemap a su mínimo), la página se desplaza y «Para borrar» queda al final, sin tapar nada · treemap (4.2): selector «Treemap / Icicle» (treemap primero desde 4.2b) con el icicle y con el foco, treemap en la raíz con una selección, con un fichero grande, «Otros ficheros» y el tooltip, con marcadas y el menú, carpeta con 2.000 hijos (solo la cabecera del foco), foco profundo con la ruta en varias líneas y el selector a la vista, y Windows · interruptor del tooltip (4.2i): activado junto al selector con el tooltip de un fichero (03.89), desactivado con el bloque resaltado y sin tooltip (03.90) y con el foco del teclado (03.91) · «¿Qué es esto?» (4.4a): menú con la entrada y su badge «IA» (08), preguntando a Claude con «Cancelar» (08.1), informe con recomendaciones (una protegida) (08.2), informe guardado y desfasado abierto desde la línea de la tarjeta (08.3), «Ver lo que se envió» (08.4), sin sesión en macOS (08.5), sin Claude Code en Windows con «Abrir Ajustes» (08.6), informe sin recomendaciones, informe en otro idioma y el resto de errores (límite de uso, fallo del servicio, respuesta no válida, tiempo agotado) |
| Sugerencias | normal (las «Seguro» seleccionadas) · cargando · sin sugerencias (con la tarjeta de la Papelera si tiene algo) · todas desmarcadas («0 B», «Revisar y borrar…» deshabilitado) · error al calcularlas, con «Reintentar» · Papelera sin «Acceso total al disco» (macOS) · confirmación con una fila por sugerencia, y el resto del borrado como en el Explorador · variante Windows (4.1b; sin «herramienta externa no disponible»: Docker y los simuladores quedan fuera, decisión 19) · con exclusiones (4.1c): la tarjeta con lo que su regla dejó fuera («Sin contar 12 carpetas sin permiso», «Sin contar 1 carpeta protegida · 2,1 GB») y, si es por permiso, «Ver los avisos del análisis», que abre el diálogo de avisos del Explorador; la tarjeta sin casilla de una regla que solo encontró carpetas excluidas («No se ha podido leer: 1 carpeta sin permiso»), que no cuenta en la selección, en «N de M sugerencias» ni en el total de su grupo; en Windows, la caché de Windows Update siempre así, protegida y sin enlace («Protegida: no se puede borrar · 7,2 GB»); en macOS sin «Acceso total al disco» y en Windows sin elevar (mesas 4.7 y 4.8) · **«Sugerencias de Claude» (4.4b, mesas 4.9–4.14)**: con la IA activada o con un análisis guardado, tras los grupos y antes de la Papelera (sin las dos cosas no aparece y la pantalla queda como antes); sin análisis, qué se envía y «Analizar la unidad con Claude»; analizando, el modelo y el tiempo, una barra indeterminada y «Cancelar», con el resto de la pantalla usable y el análisis anterior debajo; el análisis: visión general, «Claude Opus 5.5 · hace 3 h · Ver lo que se envió · Volver a analizar con Claude» (sin «Volver a analizar» con la IA desactivada), aviso de desfase, tarjetas con casilla nunca marcada o sin casilla (protegida o consejo), «Claude no ha encontrado nada más que liberar», la línea de descartados y el recordatorio de que Barrendero no selecciona nada por su cuenta; error: el aviso con la orden que lo resuelve, el detalle de Claude Code y «Reintentar» (o «Abrir Ajustes» si falta Claude Code), conservando el análisis anterior; una de Claude seleccionada a mano, con «Incluye 1 sugerencia de Claude» en el resumen; la confirmación con una fila por recomendación de Claude y el icono `sparkles` delante del nombre; «Ver lo que se envió» en un diálogo `lg`; en Windows, las rutas completas con `\` |
| Ajustes | general › idioma y apariencia (3.6), con los grupos de opciones en horizontal, con «Igual que el sistema» marcada (06) · apariencia «Claro» en el tema claro (07.9) · en inglés con «English» (06.1) · Windows 11 (06.2) · no se pudo guardar la elección (06.3) · foco del teclado en una opción (06.4) · el engranaje en la cabecera de Unidades (01.12) y del Explorador (3.81); desde 4.4a, 720 px de ancho y la sección «Inteligencia Artificial»: desactivada (06.5), activada con Claude Code listo y el modelo (06.6), sin Claude Code en Windows (06.7), sin sesión, comprobando y estado desconocido; se desplaza por dentro si no cabe; más adelante: actualizaciones (3.7), umbral de ficheros grandes (la profundidad del icicle ya no es un ajuste desde 4.2f) |
| Primer arranque (nueva) | bienvenida + permisos (fuera de 3.2 por decisión del usuario: los permisos se piden en Unidades y Analizando) |

## 4. Estrategia de maquetación

Se avanza en **cuatro niveles de fidelidad**, cada uno validado antes de pasar al siguiente.

### Nivel 1 · Concepto (hecho)

Canvas con las 4 pantallas y el Explorador interactivo. Valida el flujo, la jerarquía visual y la mecánica de marcar → confirmar → recálculo. Sustituido por el nivel 2; su versión queda en el historial del canvas.

**Al cerrar cada nivel de diseño en el canvas**, se vuelven a exportar sus capturas a `docs/` para que el repositorio no dependa del enlace.

### Nivel 2 · Alta fidelidad en el canvas (en curso)

> **Estado 2026-11-25**: validados el flujo principal, los 8 estados del Explorador (incluida la variante Windows), la página «Sistema de diseño» y los estados de Unidades (cargando, error al listar, solo una unidad, unidad desconectada y unidad de red que no responde; `add-drive-listing`) y los de Analizando (inicio, avisos de permisos y su lista, cancelando, unidad desmontada y variante Windows; `add-scan-progress`, canvas versión 12) y los del Explorador de 1.4b (normal, nombres largos, foco profundo, un hijo, 2.000 hijos, tooltip, cargando, parcial, sin análisis y Windows; mesas 3.9–3.18, `add-icicle-explorer`, canvas versión 17) y de 1.5 (panel, menú de un bloque y de una fila, 2.000 hijos en la lista, nombres largos, ruta copiada, ya no está en el disco, carpeta vacía y Windows; mesas 3.19–3.27, `add-folder-panel`, canvas versiones 18 y 19) y de 2.1 (candados en la lista de macOS y de Windows, carpeta protegida seleccionada y carpeta personal; mesas 3.28–3.32, `add-protected-paths`, canvas versión 20) y el clic en la fila, el icono de carpeta y el botón «↑ Users» del panel (`update-panel-navigation`, canvas versión 21) y el marcado para borrar de 2.2 (sin marcadas, marcadas, menú de un bloque y de una protegida, dentro de una marcada, Windows y muchas marcadas, con la barra «Para borrar» al pie; mesas 3.33–3.41, `add-deletion-cart`, canvas versiones 22 a 24) y el borrado de 2.3b (confirmar con la Papelera y definitivo, borrando, borrado parcial, sin Papelera con la oferta, rechazada, tras la Papelera y tras definitivo, foco borrado y Windows; mesas 3.42–3.53, `add-deletion-dialog`, canvas versión 25) y el deshacer de 2.4 (aviso con «Deshacer», deshaciendo, restaurado, deshacer con fallos y Windows; mesas 3.54–3.58, `add-undo-delete`, canvas versión 26) y el vaciado de la Papelera de 2.5 (vaciando, vaciada, con fallos, sin acceso en macOS y Windows; mesas 3.59–3.63, `add-empty-trash`, canvas versiones 27 y 28) y los análisis guardados de 3.3 en Unidades (con análisis guardados y uno parcial, abriendo el último análisis, no se pudo abrir y Windows; mesas 1.6–1.9, `add-scan-cache`, canvas versión 31) y los permisos de 3.2 (banner de «Acceso total al disco» y reabrir en Unidades, avisos por motivo, lista agrupada, Windows sin elevar y la confirmación de relanzar; mesas 1.10, 1.11 y 2.7–2.10, `add-permissions-onboarding`, canvas versiones 34 y 35; validados por el usuario el 2026-11-26) y los avisos del análisis en el Explorador de 3.3b (acceso en la cabecera, diálogo sin el permiso, con el permiso concedido y en Windows sin elevar, y la confirmación de relanzar; mesas 3.64–3.68, `add-explorer-scan-notices`, canvas versiones 37 y 38; validados por el usuario el 2026-11-26) y el ancho del panel del Explorador de 3.3c (panel ancho en un monitor grande, divisor con el puntero encima, arrastrando y con el foco, y Windows; mesas 3.69–3.73, `add-resizable-panel`, canvas versión 39; el divisor invisible en reposo es decisión del usuario del 2026-11-27). Instantánea en [design-hifi/](design-hifi/README.md). Y los estados de Sugerencias de 4.1b (normal, cargando, sin sugerencias, todas desmarcadas, Papelera sin acceso, confirmación agrupada, Windows y el acceso en la cabecera del Explorador; mesas 4–4.6, `add-suggestions-screen`, canvas versión 40; validados por el usuario el 2026-11-27) y las exclusiones de 4.1c (tarjeta con lo no contado y su enlace a los avisos, tarjeta sin casilla, macOS sin «Acceso total al disco» y Windows sin elevar; mesas 4.7 y 4.8, `add-suggestion-exclusions`, canvas versiones 41 a 44; validados por el usuario el 2026-11-27) y el treemap de 4.2 (selector «Icicle / Treemap» con el icicle y con el foco, treemap en la raíz, con un fichero grande y el tooltip, con marcadas y el menú, con 2.000 hijos y en Windows; mesas 3.74–3.80, `add-treemap-view`, canvas versión 45; validados por el usuario el 2026-11-27) y Ajustes de 3.5 (el diálogo con el idioma en macOS, en inglés, en Windows, sin poder guardar y con el foco, y el engranaje en las cabeceras; mesas 01.12, 3.81 y 06–06.4, `add-language-setting`, canvas versiones 46 y 47; validados por el usuario el 2026-11-27 y publicados en el canvas de claude.ai con lo de 4.2, que faltaba allí) y volver a analizar una carpeta y el desfase de 3.4 (menú y tarjeta con la acción, el diálogo con su avance, carpeta actualizada, carpeta que ya no estaba y el aviso de desfase en macOS y Windows; mesas 3.82–3.88, `add-folder-rescan`, canvas versión 48; validados por el usuario el 2026-11-27) y el tema claro de 3.6 (paleta por token en las fuentes del canvas y la página «Tema claro» con el sistema de diseño, Unidades en macOS y Windows, Analizando con avisos, el Explorador con el icicle y con el treemap, confirmar el borrado, el aviso con «Deshacer», Sugerencias y Ajustes con «Apariencia»; mesas 07–07.9, `add-light-theme`, canvas versión 49; validados por el usuario el 2026-11-27, con las opciones de Ajustes en horizontal) y la IA de 4.4a (Ajustes con «Inteligencia Artificial» desactivada, lista y sin Claude Code en Windows, y la página «IA» con el menú, preguntando, el informe, el informe guardado y desfasado, lo enviado y los errores sin sesión y sin Claude Code; mesas 06.5–06.7 y 08–08.6, `add-ai-folder-explain`, canvas versión 50; validados por el usuario el 2026-11-28, con «Inteligencia Artificial» como título de la sección y Ajustes a 720 px) y «Sugerencias de Claude» de 4.4b (sin análisis, analizando con una regla seleccionada, el análisis con una de Claude seleccionada a mano, desfasado con descartados, la confirmación con la fila de Claude y el error sin sesión en Windows; mesas 4.9–4.14, `add-ai-drive-analysis`, canvas versión 51; validados por el usuario el 2026-11-28 y publicados en el canvas de claude.ai) y, en la versión 53 (`fix-crisp-map-edges`, 2026-11-30), el treemap nítido: un hueco oscuro alrededor de los hijos de cada carpeta por los cuatro lados y sin el borde interior de 1 px en las carpetas, solo en los ficheros y en el seleccionado, como en el icicle (mesas 3.75–3.77, 3.79, 3.80 y 7.5 reexportadas) y, en la versión 54 (`improve-dialog-close-and-focus`, 4.2e, 2026-11-30, publicada en el canvas de claude.ai), la X arriba a la derecha de los diálogos, nada resaltado al abrirlos, el botón secundario con relleno (`button.secondary-*`, validado por el usuario) y «Cerrar» como principal donde cerrar es la salida natural (149 mesas reexportadas) y, en la versión 56 (`fix-treemap-header-text`, 4.2g, 2026-11-30), el texto de la cabecera del treemap centrado en la parte de la franja que se ve, también bajo el anillo del seleccionado (mesas 3.75 y 3.78–3.80 reexportadas) y, en la versión 57 (`fix-tooltip-tall-blocks`, 4.2h, 2026-11-30), el tooltip del treemap junto al puntero cuando el bloque no le deja sitio (mesa 3.76 reexportada) y, en la versión 58 (`add-tooltip-toggle`, 4.2i, 2026-11-30, publicada en el canvas de claude.ai), el interruptor del tooltip en pista junto al selector, activado, desactivado y con el foco (mesas 3.89–3.91; la variante en pista la eligió el usuario frente al botón con borde de 44 px). Pendiente: primer arranque.

En el mismo canvas, una **página por pantalla** con:

1. Una mesa por cada estado de la tabla §3.
2. Variantes macOS / Windows donde cambian (cabecera, textos, permisos).
3. Tema claro de las pantallas principales (hecho en 3.6: mesas 07–07.9).
4. Una página **«Sistema de diseño»** con tokens y componentes (el inventario §2.6) como referencia visual.

Debe reflejar las decisiones de producto de [01-funcional.md §7](01-funcional.md): menú contextual, segmento «En Papelera», vaciar Papelera y bloques de fichero grande (ya incorporados en las mesas validadas).

### Nivel 3 · Componentes reales con backend simulado

Ya en código, dentro de los changes `add-design-tokens` y `add-base-components`:

- **Catálogo en la propia app** (`/catalog`, solo en desarrollo): cada componente con todas sus variantes. Es más ligero que Storybook y usa exactamente el mismo entorno.
- **Desarrollo en el navegador**: `pnpm dev` levanta la UI en Vite con el **backend simulado** (`lib/ipc/mock`) y **fixtures** JSON:
  - `fixtures/mac-dev.json`: el árbol de ejemplo de [design-hifi/sources](design-hifi/README.md) (~995 GB).
  - `fixtures/windows-c.json`: unidad C: casi llena.
  - `fixtures/huge.json`: 2 M de carpetas generadas para medir rendimiento.
  - `fixtures/edge-cases.json`: nombres largos, Unicode, 1 hijo, 2.000 hijos.
  - Los árboles de `fixtures/trees/` llevan el tipo de cada carpeta y, desde 2.1, qué está protegido (`"protected": "self" | "tree"`): el mock no duplica las reglas del núcleo.
- Los fixtures reales se generan con `barrendero-cli dump --anonymize` (nombres cambiados por otros genéricos) desde el Mac y el PC.

### Nivel 4 · Pantallas integradas

Cada change de pantalla (1.1, 1.3, 1.4, 1.5, 2.2, 2.3b, 4.1…):

1. En `design.md` enlaza su página del canvas y lista los estados que cubre.
2. Se maqueta primero contra el backend simulado y se compara con la mesa.
3. Las **capturas de Playwright** por estado (`tests/visual/<pantalla>/<estado>.png`) quedan como referencia de regresión.
4. Solo después se conecta al backend real y se prueba en ambos SO.

```
Concepto ─▶ Hi-fi + estados (canvas) ─▶ Catálogo + mock (código) ─▶ Pantalla real (Tauri)
   ✔            changes 0.2/0.3 empiezan aquí           cada change de pantalla
```

## 5. Reglas de trabajo diseño ⇄ código

1. **No se propone un change de pantalla sin su mesa hi-fi cerrada** (nivel 2).
2. **Los tokens mandan.** Ningún color, tamaño o duración escritos a mano en componentes; un valor nuevo se añade primero a `tokens.json`.
3. **Si el código obliga a cambiar el diseño**, se actualiza la mesa del canvas en el mismo change y se anota en `design.md`.
4. **Cada componente nuevo entra en el catálogo** antes de usarse en una pantalla.

## 6. Próximos entregables de diseño

1. Página «Sistema de diseño» en el canvas con tokens y componentes.
2. Estados del Explorador (es la pantalla más compleja y la de más riesgo).
3. Primer arranque (Ajustes, hecho en 3.5 con solo el idioma).
4. ~~Tema claro~~ (hecho en 3.6 `add-light-theme`).
