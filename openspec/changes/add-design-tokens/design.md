# Design

## Context

- La UI (SvelteKit 3 en modo SPA, `ui/`) solo tiene la pantalla provisional de 0.1, con CSS mínimo. `src-tauri/tauri.conf.json` fija `backgroundColor` `#111317` a mano, como valor provisional.
- La referencia visual es `docs/design-hifi/05-sistema-de-diseno.png`. Sus fuentes exactas están en `docs/design-hifi/sources/*.dc.html` y la estructura de tokens, en `docs/04-diseno-ui.md` §2.
- **Lo que se ha encontrado en las fuentes del canvas** y no recogen las tablas de §2.2–2.4:
  - Unos 25 colores más (ver D3).
  - Tres sombras distintas.
  - Radios de 2, 3 y 4 px.
  - Huecos de 2, 6, 10 y 14 px, fuera de la escala de 4.
  - Tamaños de letra de 11, 12, 15, 16 y 24 px.
  - El canvas carga las tipografías desde Google Fonts. La app no puede hacerlo (RNF-6).
- Decisión del usuario al proponer: el **tema claro se aplaza** a un change propio (ver proposal).

## Goals / Non-Goals

**Goals:**

- Un único `tokens.json` del que salen el CSS y las constantes del Canvas, comprobado por pruebas igual que `bindings.ts`.
- Que el change 0.3 pueda maquetar cualquier componente de `05-sistema-de-diseno.png` sin escribir un solo valor a mano.
- Estructura preparada para un segundo tema sin tocar los componentes.

**Non-Goals:**

- Componentes, iconos y la página de componentes del catálogo (0.3).
- Tema claro y seguir la preferencia del sistema (`add-light-theme`).

## Decisions

### D1 · `tokens.json` en formato W3C Design Tokens (DTCG)

`ui/src/lib/design/tokens.json` usa `$value`, `$type` y `$description`, con alias del tipo `{gray.900}`. Grupos de primer nivel:

| Grupo | Capa | Contenido |
|---|---|---|
| `primitive` | Primitivos | Paleta (`gray.*`, `amber.*`, `blue.*`…). No se exporta a CSS ni a TS |
| `theme.dark` | Semánticos | `bg.*`, `border.*`, `text.*`, `accent.*`, `danger.*`, `success.*`, `badge.*`, `focus.*`, `overlay.*`, `shadow.*`, todos como alias de primitivos |
| `domain` | De dominio | `kind.*` y `usage.*`. No dependen del tema: el icicle se ve igual en ambos |
| `size` | Escalas | `space.*`, `radius.*`, `type.*` (tamaño, peso, interlineado, tracking, familia), `motion.*`, `target.*` |

- **Por qué DTCG**: es el formato que cita `04-diseno-ui.md` §2.1 y lo leen herramientas de diseño. Con los alias se distingue con claridad un primitivo de un semántico.
- **Por qué los semánticos bajo `theme.dark`**: `add-light-theme` solo tendrá que añadir `theme.light` con las mismas claves. La prueba de D2 exigirá entonces que ambos temas definan exactamente las mismas claves.

### D2 · Generador propio, sin Style Dictionary

`ui/scripts/build-tokens.js` (Node, ESM, sin dependencias) lee `tokens.json`, resuelve los alias y escribe:

- `ui/src/lib/design/tokens.css`:
  - `:root { … }` con las variables `--bz-<grupo>-<nombre>`, p. ej. `--bz-bg-canvas`, `--bz-kind-dev`, `--bz-space-16`, `--bz-motion-resize-duration`.
  - Un bloque `@media (prefers-reduced-motion: reduce)` que pone `--bz-motion-resize-duration: 0ms`.
  - Las clases tipográficas `.bz-type-<estilo>` (`display`, `title-1`…). La monoespaciada lleva `font-variant-numeric: tabular-nums`.
- `ui/src/lib/design/tokens.ts`: un objeto `as const` tipado con los valores ya resueltos (`tokens.kind.dev`, `tokens.motion.resize.duration`…), más `descriptions` (los `$description`, en español, que muestra el catálogo) y `resizeDuration()`, que devuelve 0 si `matchMedia('(prefers-reduced-motion: reduce)')` está activo.

Ambos ficheros llevan la cabecera «GENERADO, no editar» y se versionan. El script se ejecuta con `pnpm tokens` (raíz) o `pnpm --filter ui tokens`. Una prueba de vitest (`tokens.test.ts`) los regenera en memoria y los compara con los del disco, igual que `bindings_are_up_to_date` en Rust.

- **Alternativa descartada: Style Dictionary 5.** Añade una dependencia grande para unas 150 líneas de transformación, y su convención de nombres y su salida TS no encajan sin configuración a medida.
- **Alternativa descartada: generar en tiempo de build con un plugin de Vite y no versionar.** El Canvas y las pruebas no verían los valores sin compilar, y los cambios de tokens no se verían en los diffs.

### D3 · Colores del canvas que faltan en `04-diseno-ui.md`

Se añaden como semánticos (nombres provisionales; el nombre definitivo se fija al implementar y se refleja en §2.2):

| Valor | Uso en el canvas | Token |
|---|---|---|
| `#C3C8CF` | Texto de cuerpo en listas y descripciones | `text.body` |
| `#0B0D10` | Texto sobre colores `kind.*` | `text.on-kind` |
| `#111317` | Texto sobre `accent` y sobre el toast claro | `text.inverse` |
| `#FFD27A` | Hover de `accent` y enlaces | `accent.hover` |
| `#F7E3B8` · `#C9BFA8` · `#A89E86` | Texto sobre superficies de acento | `accent.text`, `accent.text-muted`, `accent.text-subtle` |
| `#6B5528` · `#2E2615` · `#8A6420` | Borde fuerte, chip y franja del rayado «marcado» | `accent.border-strong`, `accent.chip`, `usage.marked-stripe` |
| `#4A4F59` | Hover de borde; franja del rayado «En Papelera» | `border.hover`, `usage.trash-stripe` |
| `#20242B` · `#2E333C` · `#14161A` | Hover de fila, hover de menú, caja de ruta | `bg.row-hover`, `bg.menu-hover`, `bg.code` |
| `#3A1D1B` · `#6B2F2A` · `#FBD5D1` · `#E3A9A2` · `#2E1A18` | Toast de error y diálogo definitivo | `danger.surface`, `danger.border`, `danger.text`, `danger.text-muted`, `danger.icon-surface` |
| `#16302A` / `#7EE0B5` · `#33261A` / `#F6B06A` · `#2A2E36` / `#C3C8CF` | Badges «Seguro», «Revisar» y «Protegida» / «Fichero» / «IA» | `badge.safe.*`, `badge.review.*`, `badge.neutral.*` |
| `#3A3326` / `#9C8F74` | Botón principal deshabilitado (no era el badge «IA», como se supuso al proponer) | `accent.disabled-surface`, `accent.disabled-text` |
| `#6B717A` | Elemento de menú deshabilitado | `text.disabled` |
| `#F6A66A` | Barra de la unidad por encima del 85 % | `usage.warning` |
| `#E8EAED` · `#B5BAC1` | Toast claro y su botón | `bg.inverse`, `border.inverse` |
| `#FFFFFF` | Anillo de foco y borde del bloque seleccionado | `focus.ring` |
| `rgba(5,6,8,.72)` · `rgba(11,13,16,.32)` · `rgba(255,255,255,.28)` · `rgba(255,255,255,0)` | Velo del diálogo, borde interior de bloques y brillo de la barra de progreso (con sus extremos transparentes) | `overlay.scrim`, `overlay.block-edge`, `overlay.shine`, `overlay.shine-clear` |

**Sombras**:

| Token | Valor | Uso |
|---|---|---|
| `shadow.float` | `0 12px 32px rgba(0,0,0,.45)` | Toast |
| `shadow.menu` | `0 16px 40px rgba(0,0,0,.55)` | Menú contextual |
| `shadow.dialog` | `0 24px 64px rgba(0,0,0,.5)` | Diálogo |
| `shadow.block-edge` | `inset 0 0 0 2px rgba(11,13,16,.32)` | Bloques de fichero del icicle |
| `shadow.block-selected` | `inset 0 0 0 3px #FFFFFF` | Bloque seleccionado del icicle |

Los ids de `kind.*` son los del canvas: `sys`, `docs`, `cache`, `dev`, `media`, `apps`. Los colores que aparecen solo dentro de sombras los cubren los tokens de sombra. La única exclusión de la prueba de cobertura es el texto del rótulo de `shadow.float` en la página «Sistema de diseño».

La prueba de cobertura (`design-coverage.test.ts`) extrae todos los hexadecimales, `rgba(…)` y `box-shadow` de `docs/design-hifi/sources/*.dc.html` y comprueba que cada uno coincide con algún token. Los valores dentro de comentarios del canvas o en el `<head>` de Google Fonts no cuentan.

### D4 · Escalas

- **Espaciado**: la escala de 4 de §2.4 (`4…48`, más `56`) más `2, 3, 6, 10, 14, 18, 22`, que el canvas usa mucho en huecos de componentes densos (chips, filas, badges). Si se forzaran a la escala de 4, los componentes de 0.3 se desviarían del diseño validado.
- **Radios**: `2, 3, 4` (barras y separadores), `6` (bloque), `8` (control), `10` (botón), `12, 14` (tarjeta), `16` (diálogo) y `999` (chip).
  - La captura rotula el chip como «32», pero las fuentes usan `999px`. Manda la fuente y se corrige el rótulo al volver a exportar la captura. Hecho: en el canvas (versión 9) se cambió el dato `{ v: 32, use: 'chip' }` a `999`; como el radio 32 y el 999 dibujan el mismo círculo en una caja de 64 px, en la captura solo se reescribió ese rótulo (1198 píxeles, en la misma tipografía), sin volver a exportarla entera.
- **Tipografía**:
  - Los siete estilos de §2.3, más todos los tamaños sueltos que usa el canvas (`11` a `28` y `40`) como `type.size.*`. `mono-sm` queda en 12 / 500, como en el canvas.
  - Interlineados `1.2`, `1.45` y `1.5`.
  - Los trackings `-0.03em`, `-0.02em`, `-0.01em` y `0.08em`.
- **Movimiento**:
  - `motion.resize`: 450 ms, `cubic-bezier(.2,.8,.2,1)`.
  - `motion.fast`: 150 ms. El canvas usa también 120 ms en el hover de filas; se unifica en 150 ms porque la diferencia no se percibe y §2.4 define un único valor rápido.
- **Áreas de clic**: `target.min` 44 px y `target.dense` 36 px.
- **Grosores** (`stroke.*`): `1`, `2` y `3` px (bordes, foco, bloque seleccionado), para que tampoco los bordes lleven valores a mano.
- `motion.shimmer`: 1600 ms, el bucle del brillo de la barra de progreso.

### D5 · Tipografías empaquetadas con fontsource

`@fontsource-variable/inter` y `@fontsource-variable/jetbrains-mono` (OFL-1.1) se importan en `ui/src/routes/+layout.svelte`. Vite copia los `.woff2` a `ui/build/` y la CSP actual (`default-src 'self'`) los permite sin cambios.

- Las versiones variables cubren todos los pesos (400–700) con un fichero por familia y subconjunto.
- `type.family.sans` y `type.family.mono` incluyen pilas de respaldo del sistema (`system-ui`, `ui-monospace`), por si algún día no cargaran.
- **Alternativa descartada: copiar los `.woff2` a `ui/static/` a mano.** Habría que vigilar a mano las actualizaciones y la licencia.

### D6 · Estilos globales y tema

`ui/src/lib/design/global.css`, importado en el layout raíz junto a `tokens.css`, define:

- `html { color-scheme: dark; background: var(--bz-bg-canvas); color: var(--bz-text-primary); font: <body> }`. Sustituye la línea `color-scheme: dark` que se añadió a mano en 0.1.
- `:focus-visible { outline: 2px solid var(--bz-focus-ring); outline-offset: 2px }`.
- `.bz-mono`, con `tabular-nums`.

`ui/src/app.html` lleva además `<meta name="color-scheme" content="dark">`, para que el fondo y los controles sean oscuros antes de que cargue el CSS.

El tema oscuro se aplica siempre y no se lee `prefers-color-scheme`. La ventana de Tauri fija además `"theme": "Dark"`, para que la barra de título nativa de Windows y la apariencia de la ventana en macOS tampoco sigan el modo claro del sistema (se vio en la comprobación en Windows 11 con el modo de aplicaciones en «Claro»). En `src-tauri/tauri.conf.json`, `backgroundColor` sigue siendo un valor literal, porque Tauri no puede leer los tokens. Una prueba de vitest comprueba que coincide con `bg.canvas` para que no se desincronicen.

### D7 · Catálogo `/catalog` solo en desarrollo

`ui/src/routes/catalog/+page.ts` lanza `error(404)` cuando `dev` (de `$app/env`) es falso. Así, la ruta existe en el bundle, pero es inaccesible en la app distribuida.

La página de tokens reproduce la mitad superior de `05-sistema-de-diseno.png`: semánticos, `kind.*`, `usage.*`, tipografía, espaciado, radios, movimiento y elevación. Se pinta recorriendo `tokens.ts`, de modo que todo token nuevo aparece sin tocar la página.

Playwright guarda capturas del catálogo como referencia de regresión visual. Se ejecuta contra `vite dev`, porque en el build de producción el catálogo está desactivado. Playwright tiene dos proyectos: `preview` (puerto 4173) y `dev` (`*.dev.test.ts`, `vite dev` en el puerto 5174 para no chocar con un `pnpm dev` abierto).

### D8 · Pruebas

| Prueba | Herramienta | Qué comprueba |
|---|---|---|
| `tokens.test.ts` | vitest | `tokens.css` y `tokens.ts` coinciden con lo generado; no hay alias rotos ni circulares; ningún primitivo en el CSS |
| `design-coverage.test.ts` | vitest | Todo color y sombra del canvas validado tiene token (D3) |
| `contrast.test.ts` | vitest | Pares texto/fondo declarados ≥ 4,5:1 (lista explícita en el propio test) |
| `tauri-config.test.ts` | vitest | `backgroundColor` de `tauri.conf.json` = `bg.canvas` y `theme` = `Dark` |
| `motion.test.ts` | vitest | `resizeDuration()` devuelve 0 con reducir movimiento y 450 sin él |
| `catalog.test.ts` | Playwright (dev) | El catálogo muestra los tokens; captura de regresión; ninguna petición a otro origen; `document.fonts.check` para Inter y JetBrains Mono; `/catalog` da 404 en `vite preview` |
| Humo existente | Playwright (preview) | La pantalla provisional sigue mostrando nombre y versión |

## Risks / Trade-offs

- **[Los nombres de D3 no casan con cómo se usarán en 0.3]** → Son provisionales. Renombrar un token es barato mientras no haya componentes, y 0.3 puede ajustarlos actualizando §2.2.
- **[La prueba de cobertura acopla los tokens a las fuentes del canvas]** → Es intencionado: si el diseño cambia, la prueba avisa de los colores nuevos. Si el canvas incorpora valores de prueba o ejemplos ajenos a la UI, se añade una lista de exclusiones con motivo dentro del test.
- **[Capturas de Playwright distintas entre macOS y Windows por el renderizado de fuentes]** → Las capturas de referencia se guardan por plataforma (`-darwin`, `-win32`) con una tolerancia pequeña. En Windows se generan durante la comprobación manual.
- **[El tema claro aplazado deja la app oscura aunque el sistema esté en claro]** → Es el comportamiento acordado y queda en la spec. `add-light-theme` lo cambiará.

## Migration Plan

No aplica: no hay componentes que migrar. La pantalla provisional y `tauri.conf.json` se actualizan dentro del change. Para deshacerlo basta con revertir.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `docs/04-diseno-ui.md` | §2.1: estructura real de `tokens.json`, generador, `pnpm tokens` y prueba de sincronía. §2.2: añadir los colores de D3 con su token. §2.2 «Tema claro»: aplazado a `add-light-theme`. §2.3: fontsource, `mono-sm` 12 / 500 y tamaños sueltos. §2.4: escalas completas de D4 (espaciado, radios, grosores, sombras, movimiento) |
| `docs/03-planificacion.md` | Fila de 0.2 (alcance real, tamaño M) y de 0.3 (su parte de `/catalog`). Añadir `add-light-theme` como 3.6 (capacidad `design-system`, depende de 0.3 y del diseño del tema claro en el canvas) a la tabla del hito 3 y al grafo de dependencias. Al archivar: marcar 0.2 como hecho |
| `docs/02-arquitectura.md` | §3: detallar `ui/src/lib/design/` (`tokens.json`, `tokens.css` y `tokens.ts` generados), `ui/scripts/`, `routes/catalog/` y las pruebas `*.dev.test.ts` |
| `docs/design-hifi/` | `05-sistema-de-diseno.png`: corregir el rótulo del radio del chip (32 → 999) en el canvas y volver a exportar la captura. Además, anotar en `README.md` que los tokens cubren todos los colores de `sources/` |
| `docs/01-funcional.md` | Ninguno: no cambia ningún requisito |
| `README.md` / `AGENTS.md` | Comando `pnpm tokens` y regla «un valor nuevo se añade primero a `tokens.json`, se regenera y aparece en `/catalog`» |
