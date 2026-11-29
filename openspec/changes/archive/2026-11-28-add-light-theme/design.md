# Design

## Context

- **Tokens**: `ui/src/lib/design/tokens.json` tiene los semánticos bajo `theme.dark` (decisión de 0.2: un tema futuro añade `theme.light` con las mismas claves). `ui/scripts/build-tokens.js` exporta `[['theme','dark'], ['domain'], ['size']]` a `tokens.css` (variables `--bz-*` en `:root`) y a `tokens.ts` (objeto `tokens` con los valores ya resueltos). `global.css` fija `color-scheme: dark` e ignora `prefers-color-scheme` a propósito.
- **Canvas 2D**: `ui/src/lib/viz/icicle/draw.ts` y `ui/src/lib/viz/treemap/draw.ts` leen colores de `tokens` como constantes de módulo (`tokens.kind[…]`, `tokens.focus.ring`, `tokens.overlay['block-edge']`, `tokens.accent.default`, `tokens.text['on-kind']`…). Hoy no hay nada que les diga que el tema ha cambiado.
- **Ventana**: `src-tauri/tauri.conf.json` crea `main` con `"backgroundColor": "#111317"` y `"theme": "Dark"`; `tauri-config.test.ts` comprueba que `backgroundColor` = `bg.canvas`. En el PC con Windows (modo de aplicaciones en claro) ya se midió que no hay destello blanco, con un script de luminosidad (memoria de verificación).
- **Ajustes** (3.5): `crates/barrendero-core/src/settings.rs` con `Settings { language }`, `parse` tolerante campo a campo (`field()`), `to_bytes` con `version: 1`, `save` atómico; `src-tauri/src/settings.rs` con `SettingsState`, `get_language_setting`, `set_language_choice` y `SaveSettingsError { code: "saveFailed", detail }`; `ui/src/routes/SettingsDialog.svelte` con «General › Idioma» (`RadioGroup`) y un `Notice` de no guardado; el mock guarda en `localStorage` (`barrendero.settings.language`) y acepta `&langSaveFail`.
- **Canvas de diseño**: las fuentes de `docs/design-hifi/sources/` (`Main`, `Scan`, `Explorer`, `DesignSystem` y sus envoltorios) llevan los colores en hexadecimal escrito en cada estilo; `design-coverage.test.ts` exige que cada color de las fuentes tenga token. Algunos hexadecimales sirven a varios tokens (p. ej. `#111317` es `bg.canvas` y `text.inverse`; `#3A3326` es `accent.icon-surface` y `accent.disabled-surface`), así que no se puede sacar el tema claro sustituyendo colores a ciegas.

## Goals / Non-Goals

**Goals:**

- Tema claro diseñado y validado en el canvas para las pantallas principales antes de tocar la UI.
- Un único mecanismo de tema: las mismas variables `--bz-*` con el valor del tema activo, sin que ningún componente sepa qué tema hay.
- Seguir al sistema en caliente en macOS y Windows 11, y elegir en Ajustes, sin destello al abrir.
- El tema oscuro no cambia: sus capturas de Playwright y sus mesas salen idénticas.

**Non-Goals:**

- Versión clara de todas las mesas del canvas (solo pantallas principales).
- Temas adicionales (alto contraste) o acentos elegibles.

## Decisions

### D1. Diseño en el canvas primero, con una paleta por tema

Se añade a las fuentes principales del canvas (`Main`, `Scan`, `Explorer`, `DesignSystem` y la de Ajustes) un ajuste «tema» (`oscuro` por defecto) y los colores pasan a leerse de una paleta con los nombres de los tokens (p. ej. `{{c.bgCanvas}}`), con una paleta oscura con los valores actuales y una clara nueva. Así cada color de una mesa clara tiene un token por construcción, y las colisiones de hexadecimales (D-Context) se resuelven por nombre, no por valor.

- **Control**: con «tema» en oscuro, las mesas exportadas antes de este change MUST salir idénticas byte a byte (al menos `01-unidades-macos.png`, `02-analizando.png`, `03-explorador.png`, `03.74`, `04-sugerencias-macos.png`, `05-sistema-de-diseno.png`, `06-ajustes-macos.png`).
- **Mesas nuevas**, página «Tema claro» (numeración 07):

| # | Mesa | Fuente |
|---|---|---|
| 07 | Sistema de diseño en claro (tokens y componentes) | `DesignSystem` |
| 07.1 | Unidades (macOS), con un análisis guardado y una unidad casi llena | `Main` |
| 07.2 | Unidades (Windows 11) | `Main` |
| 07.3 | Analizando con avisos de permisos | `Scan` |
| 07.4 | Explorador con el icicle, una carpeta seleccionada, marcadas y la barra «Para borrar» | `Explorer` |
| 07.5 | Explorador con el treemap y el menú contextual | `Explorer` |
| 07.6 | Confirmación de borrado (Papelera) | `Explorer` |
| 07.7 | Tras la Papelera: aviso con «Deshacer» y «En Papelera» en la barra | `Explorer` |
| 07.8 | Sugerencias | `Explorer` |
| 07.9 | Ajustes con «Apariencia», en claro | Ajustes |

- Ajustes en oscuro (06–06.4) gana la fila «Apariencia» y se reexporta.
- **Validación del usuario** de la página «Tema claro» antes de pasar a los tokens (como en 3.5). Lo que cambie al validar se anota aquí.

Alternativa descartada: sustituir colores con un mapa hexadecimal oscuro → claro sobre las mesas exportadas: rompe con las colisiones y no deja un diseño editable.

**Pautas para la paleta clara** (a confirmar en el canvas): `accent` (`#F5B544`) se mantiene como relleno de marca y de botón principal con `text.inverse` oscuro encima; como texto o enlace sobre fondo claro no llega a 4,5:1, así que `accent.hover` y los textos `accent.text*` llevan tonos oscuros del mismo ámbar. `focus.ring` pasa a un tono oscuro (blanco sobre claro no se ve). `kind.*` se mantienen (con `text.on-kind` oscuro ya cumplen AA y la identidad del mapa no cambia de un tema a otro); `overlay.block-edge` y `overlay.depth` se revisan sobre `bg.sunken` claro. El toast «claro» del tema oscuro (`bg.inverse`) se convierte en oscuro en el tema claro: es el mismo token, invertido.

### D2. Tokens: `theme.light` y tokens de dominio por tema solo si el diseño lo pide

- `tokens.json` gana `theme.light` con las mismas claves que `theme.dark`. Los tokens de dominio que el diseño necesite distintos por tema (previsiblemente `usage.free`, `usage.trash`, `usage.trash-stripe`, `usage.marked-stripe`) **se mueven a `theme.*`** con la misma ruta de variable (`--bz-usage-free` no cambia de nombre): la regla es que lo que cambia con el tema vive en `theme`, y `domain` queda solo para lo común.
- `build-tokens.js` genera:
  - `tokens.css`: `:root { …oscuro…; color-scheme: dark }`, `@media (prefers-color-scheme: light) { :root:not([data-theme='dark']) { …claro…; color-scheme: light } }` y `:root[data-theme='light'] { …claro…; color-scheme: light }`. Una variable por token; solo cambia su valor.
  - `tokens.ts`: `tokens` con lo común (tamaños, tipografía, movimiento, dominio común) y `palettes: { dark, light }` con los colores resueltos de cada tema, más el tipo `Palette`. Los colores dejan de estar en `tokens` para que el Canvas no pueda leer el tema equivocado sin darse cuenta (lo detecta TypeScript).
- `global.css` deja de fijar `color-scheme` (lo pone `tokens.css` por tema) y su comentario de «oscuro siempre».
- Pruebas: `tokens.test.ts` (generados al día y **mismas claves** en `theme.dark` y `theme.light`, nombrando la que falta), `contrast.test.ts` (cada par de `PAIRS` en los dos temas), `design-coverage.test.ts` (también los colores de la paleta clara del canvas), y el catálogo.

Alternativa descartada: dos ficheros CSS cargados según el tema. Habría que cambiar de hoja al cambiar de tema y el Canvas seguiría necesitando sus constantes.

### D3. Quién decide el tema: CSS + `data-theme`, y el backend solo para lo nativo

- **«Igual que el sistema»**: `<html>` sin `data-theme`; manda `@media (prefers-color-scheme)`, que el webview ya sigue en vivo (WKWebView con la apariencia de la ventana; WebView2 con el modo de aplicaciones). Sin JavaScript en el arranque, así que no hay destello por esperar al IPC.
- **«Claro» / «Oscuro»**: `<html data-theme="light|dark">`, puesto por la UI al leer `get_appearance_setting` y al elegir en Ajustes.
- **Backend**: al arrancar y en `set_appearance_choice` aplica `WebviewWindow::set_theme(None | Some(Light) | Some(Dark))`, para la barra de título de Windows y la apariencia nativa de la ventana en macOS (y con ella `prefers-color-scheme`). La UI no depende de que WebView2 propague el tema de la ventana: con una elección fija pone `data-theme` igualmente.
- `ui/src/lib/design/theme.svelte.ts`: estado `theme.current: 'light' | 'dark'` (de `data-theme` o, sin él, de `matchMedia('(prefers-color-scheme: light)')` con su `change`), y `palette()` = `palettes[theme.current]`. Es lo único que el Canvas consulta.

Alternativa descartada: que el backend calcule el tema efectivo y lo envíe por evento. El webview ya conoce la apariencia del sistema; pasar por IPC añade una carrera al arrancar y un evento más que traducir.

### D4. Sin destello al abrir

- `tauri.conf.json`: se quita `"theme": "Dark"` y la ventana nace con `"visible": false`. En `setup`, tras cargar `SettingsState`, se calcula el tema efectivo (la elección, o `window.theme()` del sistema con «Igual que el sistema»), se aplican `set_theme` y `set_background_color` con el `bg.canvas` de ese tema y se llama a `show()`. `backgroundColor` del conf sigue siendo el `bg.canvas` oscuro (por si algo falla antes de `setup`).
- El `bg.canvas` claro llega a Rust como constante (`src-tauri/src/theme.rs`); una prueba de vitest (`tauri-config.test.ts`) lee ese fichero y comprueba que coincide con `theme.light.bg.canvas` de `tokens.json`, igual que hoy con el conf. Nada de duplicar a mano sin prueba.
- Si `show()` no llegara a ejecutarse por un error en `setup`, la app ya no arrancaría hoy (el `setup` devuelve el error), así que no se abre un caso nuevo de ventana invisible; aun así, `show()` va antes de cualquier paso de `setup` que pueda fallar después de calcular el tema.
- Comprobación: el script de luminosidad del PC con Windows (40 capturas cada 100 ms) en claro y en oscuro, y a ojo en macOS.

Alternativa: crear la ventana en `setup` con `WebviewWindowBuilder` y quitarla del conf. Más cambio para el mismo resultado; se usa solo si `visible: false` + `show()` deja ver un destello en alguna plataforma.

### D5. Núcleo e IPC: `appearance` en `settings.json`

- `crates/barrendero-core/src/settings.rs`: `AppearanceChoice { System (por defecto), Light, Dark }` (`serde` en minúsculas, `specta`), campo `appearance` en `Settings`, leído con el mismo `field()` tolerante y escrito por `to_bytes`. La `version` del fichero sigue en 1: el campo nuevo es opcional y un fichero de 3.5 se lee igual (sin él, `System`); un 3.5 que lea un fichero nuevo ignora el campo.
- `src-tauri/src/settings.rs`: `appearance_setting()` y `set_appearance(choice)` en `SettingsState`, con el mismo patrón que el idioma (se aplica antes de guardar; `SaveSettingsError` si no se puede). Comandos:
  - `get_appearance_setting() -> AppearanceChoice`.
  - `set_appearance_choice(window, choice) -> Result<(), SaveSettingsError>`: aplica `set_theme` y `set_background_color` a la ventana, guarda y devuelve el error de guardado si lo hay (el tema ya está aplicado).
- Registrados en `specta_builder`; `pnpm bindings` regenera `bindings.ts`.

### D6. Ajustes: «Apariencia» bajo «Idioma»

- `SettingsDialog.svelte`: segundo `RadioGroup` «Apariencia» con «Igual que el sistema», «Claro», «Oscuro» (textos nuevos `settings.appearance*` en `es.ts` y `en.ts`; en inglés «Appearance», «Same as system», «Light», «Dark», como macOS y Windows). Sin «(Claro)» entre paréntesis tras «Igual que el sistema»: a diferencia del idioma, el usuario ve el resultado en la propia ventana.
- Elegir aplica `data-theme` al momento (antes de la respuesta del backend) y llama a `setAppearanceChoice`.
- El aviso de no guardado es **uno solo** para Ajustes: dice que «la elección» no se recordará y aparece tras el último cambio que no se pudo guardar; desaparece en el siguiente cambio guardado (de idioma o de apariencia). Se revisa su texto actual por si nombra el idioma.
- Al arrancar, `+layout.ts` lee `getAppearanceSetting` junto con el idioma y pone `data-theme` antes de mostrar la primera pantalla.

### D7. Canvas 2D: paleta del tema activo y redibujo

- `draw.ts` del icicle y del treemap reciben la `Palette` como argumento (como ya reciben los textos), en vez de leer colores de constantes de módulo; las constantes de tamaño siguen en `tokens`.
- `Icicle.svelte` y `Treemap.svelte` leen `theme.current` en el `$effect` que pinta, de modo que un cambio de tema redibuja con la misma vista (sin `get_view`), como ya ocurre al cambiar de idioma en 3.5.
- Prueba: con el mock, cambiar de tema no hace ninguna llamada de vista y cambia el píxel de fondo del lienzo.

### D8. Mock, catálogo y Playwright

- Mock: `?theme=light|dark` simula **la apariencia del sistema** (equivale a `prefers-color-scheme`; se aplica como `data-theme` mientras la elección sea «Igual que el sistema»), la elección se guarda en `localStorage` (`barrendero.settings.appearance`) y `&langSaveFail` pasa a llamarse también `&settingsSaveFail` (el antiguo sigue funcionando para no romper pruebas ni la documentación). `window.__barrenderoMock.setSystemTheme('light')` hace de cambio de apariencia del sistema en vivo.
- `/catalog`: selector «Oscuro / Claro» arriba que pone `data-theme`; las muestras de color leen la paleta del tema activo.
- Playwright: `ui/e2e/theme.test.ts` con `colorScheme: 'light'` (y `?theme=`): Unidades, Analizando, Explorador (icicle y treemap con marcadas y menú), confirmación de borrado, aviso de «Deshacer», Sugerencias y Ajustes en claro, comparadas con las mesas 07–07.9; cambio en caliente (sistema y Ajustes) conservando foco, selección y marcadas; elección recordada; `&settingsSaveFail`. Las capturas oscuras existentes no deben cambiar: se regeneran con `--update-snapshots=all` y se comprueba que solo cambian las de Ajustes (06–06.4) y el catálogo.

### Estados cubiertos (`docs/04-diseno-ui.md` §3)

En claro: Unidades (normal con un análisis guardado; Windows), Analizando (con avisos), Explorador (selección y marcadas con el icicle; treemap con el menú; confirmación de borrado; tras la Papelera con «Deshacer»), Sugerencias (normal) y Ajustes (con «Apariencia»). En oscuro: Ajustes con «Apariencia» (06–06.4 reexportadas). El resto de estados en claro no tiene mesa propia: lo garantizan los tokens (mismas claves, contraste) y las pruebas.

Capturas que implementa: `docs/design-hifi/07-*.png` a `07.9-*.png` (nuevas) y `06-ajustes-macos.png`, `06.1-ajustes-ingles.png`, `06.2-ajustes-windows.png`, `06.3-sin-guardar.png`, `06.4-foco.png` (reexportadas).

## Risks / Trade-offs

- **WebView2 y `prefers-color-scheme`** → con «Igual que el sistema» confiamos en que WebView2 siga el modo de aplicaciones (lo hace por defecto, `PreferredColorScheme = Auto`). Si `set_theme(None)` no lo devolviera a «Auto» tras una elección fija, la UI seguiría mostrando el tema fijo sin `data-theme`: se comprueba en Windows en la tarea manual y, si falla, se pasa el tema del sistema desde el backend (`window.theme()` y `WindowEvent::ThemeChanged`) como `data-theme`.
- **`visible: false` y `show()`** → si una ruta de `setup` no llega a `show()`, la ventana no aparece. Mitigación: `show()` justo después de aplicar el tema, antes de lo demás que pueda fallar, y prueba manual en los dos SO.
- **Amarillo de marca sobre claro** → el ámbar no da contraste como texto sobre blanco; el diseño usa tonos oscuros del mismo ámbar para textos y enlaces, y la prueba de contraste lo vigila.
- **Mover tokens de `domain` a `theme`** → cambia `tokens.ts` (colores en `palettes`), lo que obliga a tocar todos los usos del Canvas; TypeScript los señala todos. Las variables CSS no cambian de nombre.
- **Mesas claras solo de pantallas principales** → un estado secundario en claro (p. ej. «Vaciar Papelera» con fallos) no tiene referencia visual: se revisa en el catálogo y con un recorrido manual en claro; si algo no se ve bien, se ajusta el token (afecta a todos) y se anota.
- **Tamaño** → pasa de S a M. Si el canvas se alarga, se puede archivar en dos (`add-light-theme` con seguir al sistema y `add-appearance-setting` con la elección), pero no se propone dividir de entrada porque la elección reutiliza casi todo lo de 3.5.

## Cambios al implementar

- **Canvas (1.1, 1.2)**: las fuentes que no son envoltorios son cinco: también `Sugerencias.dc.html` (Ajustes vive en `Main`). La paleta es un objeto por tema en el script de cada fuente y variables `--c-<token>` en el `style` de su raíz (el runtime del canvas no interpola dentro de `<style>`, pero `var()` sí funciona ahí); los atributos SVG y los textos usan `{{pal.…}}`. También van por tema `color-scheme` y las tres sombras (`shadow.float`, `shadow.menu`, `shadow.dialog`), que pasan a `theme.*` en `tokens.json`.
- **Lo marcado en el mapa usa `usage.marked`, no `accent`**: con el acento oscuro del tema claro, el rayado del icicle y del treemap pesaba demasiado sobre los colores de tipo. En la app, `draw.ts` del icicle y del treemap pasan a `usage.marked` (en oscuro es el mismo valor). También la muestra «Marcado» de la leyenda de la barra.
- **Ajustes en horizontal** (decisión del usuario al validar, 2026-11-27): «Idioma» y «Apariencia» usan `RadioGroup` con `orientation="horizontal"` (ya existía; `SettingsDialog.svelte` pasaba `vertical`), para que el diálogo sea más compacto. Cambian las mesas 06–06.4 y 07.9, y las capturas de Playwright de Ajustes.
- **Núcleo**: además de `AppearanceChoice`, `Theme` y `effective_theme(elección, Option<Theme>)` viven en `barrendero-core::settings` (sin tema del sistema, oscuro); `src-tauri/src/theme.rs` no repite la regla. Con «Igual que el sistema», `WindowEvent::ThemeChanged` cambia también el fondo nativo de la ventana.
- **Playwright con el sistema en oscuro**: Playwright emula por defecto un sistema claro, y con este change la app lo sigue; `playwright.config.ts` fija `colorScheme: 'dark'` (como el idioma `es-ES`) para que las referencias sigan siendo del tema oscuro. `e2e/theme.test.ts` usa `test.use({ colorScheme: 'light' })` o `?theme=light`.
- **`mock-drives.ts`**: `e2e/drives.test.ts` importaba `DRIVE_FIXTURES` de `mock.ts` en Node; como `mock.ts` importa ahora el estado de tema (Svelte, `$state`), los fixtures pasan a `ui/src/lib/ipc/mock-drives.ts` (y `mock.ts` los reexporta).
- **El texto de ayuda de «Apariencia» nombra el sistema** («… de macOS» / «… de Windows»): Ajustes lo saca de `appInfo().os`; en el mock, `?drives=windows` da `os: "windows"`.
- **Dibujo**: la paleta llega en `DrawState.palette` (no como argumento aparte), y el rayado de lo marcado usa `tokens.usage.marked`, común a los dos temas.
- **Prueba de 3.4 arreglada** (fuera del alcance del tema, a petición del usuario): `protected_folders_keep_their_lock_after_a_rescan` fallaba en Windows porque comprobaba las reglas de macOS con `tree.path()`, que une con `\\`; ahora escribe la ruta con el separador de las reglas.
- **Tokens del tema claro** (validados por el usuario; todos los pares de texto cumplen AA):

| Token | Claro | | Token | Claro |
|---|---|---|---|---|
| `bg.canvas` | `#F4F5F7` | | `accent` | `#9E5A00` |
| `bg.sunken` | `#E9EBEF` | | `accent.hover` | `#7E4700` |
| `bg.surface` / `bg.raised` | `#FFFFFF` | | `accent.surface` / `.border` / `.border-strong` | `#FDF6E8` / `#EFD9AC` / `#D8B266` |
| `bg.row-hover` / `bg.code` | `#F0F2F5` | | `accent.chip` / `.icon-surface` | `#F7E7C4` / `#F8EACB` |
| `bg.menu-hover` | `#EAEDF1` | | `accent.text` / `.text-muted` / `.text-subtle` | `#553505` / `#6B5733` / `#7A6640` |
| `bg.inverse` | `#1F2329` | | `accent.disabled-surface` / `.disabled-text` | `#EEE6D6` / `#9E927A` |
| `border.default` / `.strong` / `.hover` | `#DFE2E7` / `#C9CDD4` / `#ADB3BB` | | `danger` | `#C0362C` |
| `border.inverse` | `#5A606B` | | `danger.surface` / `.border` / `.icon-surface` | `#FCECEA` / `#F0C3BE` / `#FBE2DF` |
| `text.primary` | `#16191E` | | `danger.text` / `.text-muted` | `#761E17` / `#953A32` |
| `text.secondary` | `#5A616B` | | `success` / `success.text` | `#1F7A55` / `#17704B` |
| `text.body` | `#343A43` | | `badge.safe` (fondo / texto) | `#DCF2E7` / `#145C3D` |
| `text.disabled` | `#9AA0A8` | | `badge.review` | `#FBEBD6` / `#874A0B` |
| `text.on-kind` | `#0B0D10` (igual) | | `badge.neutral` | `#E9EBEF` / `#343A43` |
| `text.inverse` | `#FFFFFF` | | `focus.ring` | `#16191E` |
| `text.inverse-muted` | `#C3C8CF` | | `overlay.scrim` | `rgba(22,25,30,.42)` |
| `usage.free` | `#DFE2E7` | | `overlay.block-edge`, `.depth`, `.shine*` | iguales |
| `usage.warning` | `#A44F0C` | | `shadow.float` / `.menu` / `.dialog` | `rgba(22,25,30,.16)` / `.18` / `.22` con las mismas medidas |

Los demás de dominio (`kind.*`, `usage.used`, `usage.trash*`, `usage.marked*`, `usage.warning-fill`) son comunes. Pasan a `theme.*` en `tokens.json`: `usage.free`, `usage.warning` y las sombras `float`, `menu` y `dialog`.

## Impacto en docs/

- `docs/01-funcional.md`: RF-SET-4 (apariencia: tres opciones, por defecto el sistema, en caliente, recordada); RNF-7 (contraste AA en los dos temas); decisión 24 de §7 (tema claro siguiendo al sistema y elección en Ajustes; mesas claras solo de las pantallas principales); decisión 23 con «Apariencia» en «General».
- `docs/02-arquitectura.md`: §3 con `theme.svelte.ts` y `src-tauri/src/theme.rs`; §4 `settings` con `appearance`; §5.1 `get_appearance_setting` y `set_appearance_choice`; tokens por tema y su generación; ventana con `visible: false` y tema al arrancar; pruebas nuevas (`theme.test.ts`, contraste por tema, mismas claves).
- `docs/03-planificacion.md`: fila 3.6 (alcance real, tamaño M, mesas 07–07.9), punto de seguimiento al archivar.
- `docs/04-diseno-ui.md`: §2.1 (grupo `theme.light`, tokens de dominio por tema), §2.2 «Color (tema claro)» con la tabla de valores y sin «Tema claro: aplazado», fila de Ajustes en §3 con «Apariencia», §4 (estado del canvas con la página «Tema claro»), §6 sin «Tema claro» pendiente, nota de `color-scheme` del canvas.
- `docs/design-hifi/`: mesas 07–07.9 nuevas y 06–06.4 reexportadas; sección «Tema claro» en `README.md` con la versión del canvas (49); fuentes con la paleta por tema; «Tema claro» fuera de lo pendiente del nivel 2.
- `AGENTS.md` y `README.md`: `?theme=`, `&settingsSaveFail`, `setSystemTheme`, `barrendero.settings.appearance`, el selector del catálogo, que Playwright fija el sistema en oscuro, y cómo probar el tema en la app real (apariencia del sistema / Ajustes). El estado del proyecto del README se actualiza al archivar.
