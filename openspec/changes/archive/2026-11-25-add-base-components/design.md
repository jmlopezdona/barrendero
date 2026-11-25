# Design

## Context

- 0.2 dejó `ui/src/lib/design/` con `tokens.json` → `tokens.css` (`--bz-*`, `.bz-type-*`) y `tokens.ts`, `global.css` (tema oscuro, `:focus-visible`, `.bz-mono`) y `/catalog` (solo dev) con la página de tokens. No existe `ui/src/lib/components/` ni ningún componente.
- Pruebas actuales: vitest en entorno `node` (`src/**/*.test.ts`) y Playwright con dos proyectos (`preview` en 4173 y `dev` en 5174 para `*.dev.test.ts`), con capturas por plataforma (`-darwin`, `-win32`).
- **Referencia visual**: `docs/design-hifi/05-sistema-de-diseno.png`, sección «Componentes», y su fuente `docs/design-hifi/sources/DesignSystem.dc.html` (líneas ~139–300). El diálogo no está en esa página: sale de `Explorer.dc.html` (líneas ~267 y ~301) y de las capturas `03.3-confirmar.png` y `03.5-vaciar-papelera.png`.
- **Lo que se ha encontrado en las fuentes** y afecta a los tokens:
  - La barra simple en aviso pinta el relleno con `#F08A3C` (el valor de `kind.cache`), mientras que `usage.warning` (`#F6A66A`) es el color del texto del espacio libre.
  - Pistas de barra con `#2A2E36` (`border.default`) en la barra simple y en la de progreso, y `#262A31` (`usage.free`) en la apilada.
  - Tamaños sin token: iconos de 12, 14, 18 y 22 px; casillas y radios de 18 px; anchura máxima del diálogo 520 y 560 px; alturas de barra 10 y 14 px (ya son `space.10` y `space.14`).
  - El texto secundario del toast claro es `#3A3F49` (`border.strong`) sobre `bg.inverse`.
  - Casillas y radios del canvas son controles nativos con `accent-color`.

## Goals / Non-Goals

**Goals:**

- Componentes presentacionales, sin estado de dominio ni IPC: reciben datos ya formateados y notifican acciones con callbacks. Así se pueden usar desde cualquier pantalla y con el mock.
- Accesibilidad resuelta en el componente (roles, `aria-*`, teclado, foco), para que las pantallas no tengan que repetirla.
- Cada componente, con todas sus variantes, en `/catalog`, y protegido por una captura de regresión.

**Non-Goals:**

- Componentes de pantalla (`DriveCard`, `Skeleton`, `Icicle`, `Tooltip`, `Legend`, `FolderRow`, `ContextMenu`), ver la proposal.
- Gestor de toasts (cola, posición, temporizador) y textos por SO.
- Pruebas unitarias de componentes en jsdom (ver D7).

## Decisions

### D1 · Ubicación, API y convenciones

- Un fichero por componente en `ui/src/lib/components/` (`Button.svelte`, `IconButton.svelte`, `Checkbox.svelte`, `RadioGroup.svelte`, `UsageBar.svelte`, `ProgressBar.svelte`, `Badge.svelte`, `Chip.svelte`, `Card.svelte`, `Banner.svelte`, `StatTile.svelte`, `Toast.svelte`, `Dialog.svelte`, `Breadcrumbs.svelte`, `Icon.svelte`) y un `index.ts` que los reexporta. Se importan como `#lib/components/index.ts`.
- **Svelte 5 con runes**: props con `$props()` tipadas, `$bindable()` para `checked` y `value`, contenido con *snippets* (`children`, `actions`, `icon`), eventos como callbacks (`onclick`, `onremove`, `onselect`, `onclose`). Las props no reconocidas se pasan al elemento raíz (`...rest`), para poder añadir `data-testid` o `aria-describedby`.
- **Estilos** en el `<style>` de cada componente, solo con `var(--bz-*)` y las clases `.bz-type-*` / `.bz-mono`. Las variantes son clases o atributos `data-variant`, no estilos en línea.
- **Alternativa descartada: una librería de componentes** (Bits UI, Melt UI, Skeleton). Aportan accesibilidad, pero traen estilos y estructura que habría que neutralizar para coincidir con el canvas, y una dependencia más para ~12 componentes sencillos.

### D2 · Tokens nuevos

Se añaden a `tokens.json` (luego `pnpm tokens`, aparecen en `/catalog`, y `docs/04-diseno-ui.md` §2.2/§2.4 se actualiza):

| Token | Valor | Uso |
|---|---|---|
| `usage.warning-fill` (dominio) | alias de `primitive.orange.400` (`#F08A3C`) | Relleno de la barra simple por encima del 85 %. Mismo valor que `kind.cache`, pero con significado propio: si un día cambia el color de las cachés, el aviso no cambia con él |
| `size.icon.12` · `.14` · `.18` · `.22` | 12, 14, 18, 22 px | Iconos de chip, botón de icono y ruta; toast; aviso |
| `text.inverse-muted` | alias de `primitive.gray.700` (`#3A3F49`) | Texto secundario del toast claro. El canvas usa el valor de `border.strong`; un token de texto evita usar un borde como color de texto |
| `size.control.check` · `size.control.chip-remove` | 18, 28 px | Lado de casillas y radios; botón de quitar de un chip (mínimo de la spec) |
| `size.dialog.sm` · `.md` | 520, 560 px | Anchura máxima de los diálogos de vaciar Papelera y de confirmar borrado |
| `size.bar.sm` · `.md` | alias de `space.10`, `space.14` | Alto de la barra simple y de la apilada / progreso |

Los nombres son provisionales hasta implementar; los definitivos se reflejan en §2.4. Los tokens de tamaño se exportan sin el prefijo `size` (`--bz-icon-14`, `--bz-control-check`, `--bz-dialog-md`, `--bz-bar-sm`) y se muestran en `/catalog` en «Tamaños de componentes». Par de contraste nuevo en `contrast.test.ts`: `text.inverse-muted` sobre `bg.inverse` (los de badges y `accent.text` sobre `accent.chip` ya existían).

### D3 · Casillas y radios nativos (`accent-color` → dibujados con `appearance: none`)

`Checkbox` envuelve un `<input type="checkbox">` real dentro de su `<label>`, con `accent-color: var(--bz-accent)` y el tamaño `size.control.check`. `indeterminate` se fija como propiedad del DOM con un `$effect`, así que el navegador anuncia «mixta». `RadioGroup` usa `<fieldset>` + `<legend>` (o `aria-label`) con `<input type="radio">` nativos y la opción de peligro usa `accent-color: var(--bz-danger)`.

- **Por qué**: es lo que hace el canvas, y el teclado (Espacio, flechas dentro del grupo) y la accesibilidad vienen del navegador en WebKit y WebView2.
- **Riesgo**: el aspecto de un control nativo con `accent-color` difiere un poco entre WebKit y Chromium (ver riesgos). Si la diferencia en macOS no es aceptable frente a la captura, se pasa a un control dibujado con `appearance: none` y los mismos tokens, manteniendo el `<input>` nativo.
- **Alternativa descartada**: `role="checkbox"` sobre un `<div>`. Obliga a reimplementar teclado y formularios.
- **Resultado al implementar: se aplicó el plan B.** En WebKit (Playwright WebKit sobre macOS), `accent-color` sale teñido: casilla marcada en dorado apagado con check blanco y radio distinto, lejos de `#F5B544` con check oscuro. Casilla y radio se dibujan con `appearance: none` y tokens, sobre el `<input>` nativo, que conserva teclado, formularios y el estado «mixto». Sin marcar: `bg.raised` con borde `border.hover`; marcada o indeterminada: `accent` con check o guion en `text.inverse`; radio marcado: anillo y punto en `accent` (o `danger`); deshabilitada: `bg.surface` con borde `border.default`. Se ve igual en WebKit y en Chromium/WebView2. El canvas se actualizó a `color-scheme: dark` (versión 10, D9) para que el estado sin marcar también sea oscuro.

### D4 · Barras: lógica pura + CSS

- `ui/src/lib/components/usage.ts` (sin Svelte) calcula los segmentos: recibe `{ total, used, trash?, marked? }` en bytes y devuelve porcentajes acotados en el orden usado → en Papelera → marcado (el libre es el resto), más `isWarning` (uso > 85 %, estrictamente). Se prueba con vitest (D7).
- `UsageBar` tiene dos modos: `simple` (pista `border.default`, alto `size.bar.sm`, radio 6; relleno `usage.used` o `usage.warning-fill`) y `stacked` (pista `usage.free`, alto `size.bar.md`, radio 8; rayados con `repeating-linear-gradient(135deg, …)` de `usage.trash`/`usage.trash-stripe` y `usage.marked`/`usage.marked-stripe`, con los anchos de franja del canvas como tokens de espacio).
- Accesibilidad: el contenedor es `role="img"` con un `aria-label` que recibe del llamador (p. ej. «776 GB usados, 6,8 GB en la Papelera, 212 GB libres»), porque el texto formateado lo produce la pantalla.
- `ProgressBar` es `role="progressbar"` con `aria-valuenow/min/max` y `aria-label`; el brillo es un pseudoelemento con un gradiente `overlay.shine-clear → overlay.shine → overlay.shine-clear` animado con `motion.shimmer`, desactivado con `@media (prefers-reduced-motion: reduce)`.
- **Transición de ancho** con `transition: width var(--bz-motion-resize-duration) <easing>`; la variable ya vale 0 ms con «reducir movimiento» (0.2).
- **Alternativa descartada: Canvas** para las barras. No aporta nada a esta escala y perdería accesibilidad y la transición CSS.

### D5 · Diálogo con `<dialog>` nativo y `showModal()`

`Dialog` usa `<dialog>` con `showModal()` cuando `open` pasa a verdadero y `close()` cuando pasa a falso:

- `showModal()` deja el resto de la página inerte (no se puede enfocar ni pulsar), pinta `::backdrop` (con `overlay.scrim`) y dispara `cancel` con Esc. Está en WebKit desde Safari 15.4 (macOS 13 lo incluye) y en WebView2.
- `aria-labelledby` apunta al título (snippet `title`); `initialFocus` opcional elige el elemento que recibe el foco al abrir (por defecto, el primer enfocable; en el diálogo de borrado será «Cancelar», lo decidirá 2.3).
- **Foco atrapado**: con la página inerte, Tab no puede salir al documento, pero sí a la barra de direcciones en un navegador; en Tauri no hay barra. Se añade además un ciclo explícito (Tab en el último → primero, Shift+Tab en el primero → último) para que la prueba de Playwright sea determinista y no dependa del navegador.
- **Devolver el foco**: se guarda `document.activeElement` al abrir y se le devuelve el foco al cerrar, sin confiar en el comportamiento nativo, que varía.
- **Clic en el velo no cierra** (spec): no se escucha el clic en `::backdrop`.
- Posición como en el canvas: arriba con `space.*` de margen (no centrado vertical), radio 16, `bg.surface`, borde `border.strong`, `shadow.dialog`.
- **Alternativa descartada: `<div role="dialog">` con trampa de foco propia.** Habría que reimplementar la inercia de la página (`inert` en el resto del árbol) y Esc.

### D6 · Iconos con `@lucide/svelte`

`@lucide/svelte` (paquete oficial de Lucide para Svelte 5; `lucide-svelte` es el de Svelte 3/4) se importa icono a icono, así que el build solo incluye los usados. `Icon.svelte` envuelve un icono con `size` (de `size.icon.*`), `stroke-width` 2 (el canvas usa 2,2–2,4 en algunas cruces y el check del toast: se unifica en 2 salvo que la comparación visual muestre una diferencia apreciable, en cuyo caso se añade `stroke.icon-bold`) y `aria-hidden="true"` por defecto. Los iconos van en el bundle: no hay peticiones externas (RNF-6).

### D7 · Pruebas

| Prueba | Herramienta | Qué comprueba |
|---|---|---|
| `usage.test.ts` | vitest | Porcentajes y orden de segmentos, acotado (negativos, suma > total, total 0), umbral del 85 % estricto |
| `no-hardcoded-values.test.ts` | vitest | Lee el `<style>` y los atributos `style` de `ui/src/lib/components/*.svelte` y falla si encuentra hexadecimales, `rgb(a)(…)` o longitudes `px` que no sean `0` ni salgan de `var(--bz-*)`; nombra fichero y valor |
| `contrast.test.ts` | vitest | Pares nuevos de D2 |
| `components.dev.test.ts` | Playwright (`dev`) | Sobre la sección de componentes de `/catalog`: Tab recorre los interactivos con anillo de foco; botón deshabilitado y cargando no disparan la acción; Espacio marca la casilla y el indeterminado expone `mixed`; flechas en el grupo de radios; quitar chip; ruta con `aria-current`; `progressbar` con sus valores; brillo ausente con `reducedMotion: 'reduce'`; diálogo: foco inicial, ciclo de Tab, Esc cierra y devuelve el foco, clic en el velo no cierra, la página de detrás no recibe clics; toasts con `role` correcto |
| Captura | Playwright (`dev`) | Sección de componentes completa por plataforma (`-darwin`, `-win32`) y diálogo abierto |
| `svelte-check` | `pnpm lint` | `IconButton` sin `label` no compila (prop obligatoria) |

- **Alternativa descartada: `@testing-library/svelte` + jsdom en vitest.** jsdom no implementa `showModal()` ni `inert` ni `accent-color`, justo lo que más interesa probar; Playwright sobre `/catalog` prueba los componentes en un navegador real y ya está montado.
- Para que las pruebas sean estables, la sección del catálogo expone `data-testid` por componente y un registro visible de las acciones notificadas («Quitado: Caches», «Ruta: Users»).

### D8 · Catálogo

`ui/src/routes/catalog/+page.svelte` gana una sección «Componentes» tras los tokens, con la misma rejilla de tarjetas que la captura (Button · Checkbox/Radio/Badge/Chip · UsageBar/ProgressBar · Toast · Banner/Breadcrumbs/StatTile) y una tarjeta más para `Dialog` con botones que abren las dos variantes de `03.3` y `03.5` (contenido de ejemplo; el contenido real llega en 2.3). Si la página crece demasiado, la sección pasa a `ui/src/routes/catalog/Components.svelte`. Los textos de ejemplo son los del canvas.

### D9 · Capturas y diseño

La UI debe coincidir con `05-sistema-de-diseno.png` (componentes) y con el diálogo de `03.3-confirmar.png` / `03.5-vaciar-papelera.png`. Estados cubiertos de `docs/04-diseno-ui.md` §2.6: los de cada componente de la tabla, salvo los de los componentes de pantalla excluidos. No se prevé cambiar el diseño; si al implementar algo obliga (p. ej. el grosor del trazo de los iconos de D6), se actualiza el canvas, se reexporta la captura afectada y se anota aquí.

**Resultado de la implementación** (comparado con `05-sistema-de-diseno.png`, `03.3-confirmar.png` y `03.5-vaciar-papelera.png`):

- Iconos con trazo 2 en todos los casos (el canvas usa 2,2–2,6 en algunas cruces, el check y el candado): la diferencia no se aprecia a tamaño real, así que no se añade `stroke.icon-bold`.
- Casillas y radios dibujados con tokens (D3, plan B); sin marcar se ven oscuros, no blancos como en las capturas antiguas. Con el permiso del usuario se actualizó el canvas (versión 10): `body{…;color-scheme:dark}` en `DesignSystem.dc.html`, `Explorer.dc.html` y `Sugerencias.dc.html`, copiados también a `docs/design-hifi/sources/`. Afecta a todas las capturas con casillas o radios (`03-explorador.png`, `03.1`–`03.8`, `04-sugerencias-*.png` y `05-sistema-de-diseno.png`), que se regeneraron en local: los `.dc.html` de `sources/` servidos con el runtime del canvas y pintados con Playwright a 2×, al tamaño de su artboard. El método está en `docs/design-hifi/README.md`.
- Hover de los botones: el canvas no lo define; se usan `accent.hover`, `border.hover`, `bg.row-hover` y `brightness(1.12)` (como los segmentos del icicle). Documentado en `docs/04-diseno-ui.md` §2.6.
- Tokens añadidos al implementar, además de los de D2: `icon.11` (candado de la badge), `space.26` (relleno del diálogo) y `motion.spin` (indicador de carga del botón, que el canvas no tiene).

## Risks / Trade-offs

- **[Controles nativos distintos entre WebKit y WebView2]** → Capturas por plataforma y comprobación a ojo en ambos SO (tareas 6.3 y 6.4). Plan B de D3 si la diferencia no es aceptable.
- **[`showModal()` en macOS 13 con WebKit antiguo]** → Está desde Safari 15.4; macOS 13 trae Safari 16. Se comprueba en la tarea manual de macOS.
- **[La prueba de valores a mano da falsos positivos]** (p. ej. `1fr`, `100%`, `0`, `calc(…)` con variables) → Solo marca hexadecimales, `rgb(a)` y `px` distintos de `0`; las excepciones justificadas se listan en la propia prueba con su motivo.
- **[El change crece por encima de M]** → División prevista en la proposal (controles y barras / superposiciones).
- **[API de los componentes poco adecuada para las pantallas]** → Es barato ajustarla mientras no hay pantallas; 1.1 es el primer consumidor y puede cambiarla actualizando §2.6.

## Migration Plan

No aplica: no hay pantallas que usen componentes. Para deshacerlo basta con revertir.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `docs/04-diseno-ui.md` | §2.2: `text.inverse-muted`, `usage.warning-fill` (y aclarar que `usage.warning` es el texto). §2.4: `space.26` y `motion.spin`. §2.4: tokens de tamaño nuevos de D2 (`size.icon.*`, `size.control.check`, `size.dialog.*`, `size.bar.*`). §2.5: el paquete es `@lucide/svelte`. §2.6: columna de estado (hecho en 0.3 / pendiente con su change) y nota de que los componentes reciben textos ya formateados. §2.7: comportamiento del diálogo (Esc, foco atrapado y devuelto, clic en el velo no cierra) |
| `docs/02-arquitectura.md` | §3: `ui/src/lib/components/`. §6: componentes presentacionales sin IPC. §7: pruebas de componentes con Playwright sobre `/catalog` y la prueba de valores a mano |
| `docs/03-planificacion.md` | Fila 0.3 con el alcance real (incluye `IconButton`, `ProgressBar` y `StatTile`); filas 1.1, 1.4 y 1.5 citan los componentes de pantalla que construyen (`DriveCard`/`Skeleton`, `Tooltip`/`Legend`, `FolderRow`/`ContextMenu`). Al archivar: 0.3 hecho y §5 «Siguiente paso» apunta a 1.1 |
| `docs/design-hifi/` | `sources/DesignSystem.dc.html`, `Explorer.dc.html` y `Sugerencias.dc.html` con `color-scheme:dark` (canvas v10, D9). Capturas con casillas o radios regeneradas: `03-explorador.png`, `03.1`–`03.8`, `04-sugerencias-macos.png`, `04-sugerencias-windows.png` y `05-sistema-de-diseno.png`. `README.md`: versión del canvas y cómo regenerar las capturas |
| `docs/01-funcional.md` | Ninguno: no cambia ningún requisito |
| `README.md` / `AGENTS.md` | `README.md`: estado del proyecto (componentes base en `/catalog`). `AGENTS.md`: regla «cada componente nuevo entra en `/catalog` antes de usarse» y dónde viven los componentes |
