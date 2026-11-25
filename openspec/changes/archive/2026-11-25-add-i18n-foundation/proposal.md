# Proposal

## Why

La interfaz solo existe en español: los textos están escritos tal cual en las pantallas (`routes/*.svelte`), en la lógica pura (`lib/scan/texts.ts`, `lib/drives/labels.ts`), en algún componente base (`DriveCard`, `Breadcrumbs`) e incluso en el backend (`src-tauri/src/scan.rs` devuelve «Ya hay un análisis en curso»). RNF-9 pide inglés como segundo idioma, y estaba previsto para 3.5 `add-i18n-english`. Pero cada pantalla que falta (Explorador, panel, borrado, permisos) añade decenas de textos, y extraerlos todos al final sería caro y arriesgado, sobre todo los del diálogo de borrado. **Decisión del usuario**: adelantar ahora la base del multiidioma, antes de 1.4a `add-folder-views`, para que cada pantalla nueva nazca en los dos idiomas.

**Hito 1 · change 1.3b** de `docs/03-planificacion.md` (nuevo; se intercala entre 1.3 y 1.4a). Depende de 1.3 `add-scan-progress` (archivado). Lo deben respetar 1.4a `add-folder-views` (propuesto, sin empezar) y todos los changes siguientes. El 3.5 `add-i18n-english` pasa a ser **3.5 `add-language-setting`**: elegir el idioma en Ajustes y recordar la elección.

Requisitos que cubre (`docs/01-funcional.md`):

- **RNF-9** (redefinido): la interfaz en español y en inglés; al arrancar, el idioma del sistema operativo si es uno de los dos y, si no, **inglés** (decisión del usuario). La elección manual llega en 3.5.
- **RNF-7**: el documento declara su idioma (`lang`) para que el lector de pantalla pronuncie bien.
- **RNF-8**: detección del idioma y textos que dependen del SO («Papelera» / «Trash», «Papelera de reciclaje» / «Recycle Bin», «Disco local» / «Local Disk») iguales de fiables en macOS y Windows 11.

## What Changes

- **Núcleo** (`barrendero-core`): regla pura que elige el idioma de la app a partir de la lista de idiomas preferidos del sistema (el primero que sea español o inglés; si ninguno lo es, inglés). Sin dependencias del SO.
- **App** (`src-tauri`):
  - Comando `get_language` que lee los idiomas preferidos del SO (crate `sys-locale`) y aplica la regla del núcleo. En compilaciones de depuración, `BARRENDERO_LANG=es|en` lo fuerza para probar.
  - **Errores como códigos**: `start_scan` deja de rechazar con frases en español y devuelve un código tipado (`alreadyRunning`, `driveGone`, `driveUnresponsive`…) que la UI traduce. `bindings.ts` regenerado.
  - `Info.plist` declara las localizaciones `es` y `en`, para que macOS muestre en el idioma de la app los diálogos y menús que pone el sistema.
- **UI**:
  - Módulo `ui/src/lib/i18n/` con un diccionario tipado por idioma (`es.ts` define la forma y `en.ts` tiene que tener las mismas claves: si falta una, falla `svelte-check`), el idioma activo como estado reactivo y `lang` en `<html>`.
  - **Extracción** de todos los textos actuales: pantallas Unidades, Analizando y la provisional de resultados; `texts.ts`, `labels.ts`, `card.ts`, `announce.ts`; los textos fijos de `DriveCard` y `Breadcrumbs` pasan a ser propiedades (los componentes siguen siendo presentacionales). `/catalog` queda fuera: es una herramienta de desarrollo.
  - Las funciones de formato (`formatBytes`, `formatCount`, `formatRate`, `formatPercent`) exigen el idioma en lugar de suponer `'es'`.
  - Backend simulado: idioma según `navigator.languages`, con `?lang=es|en` para forzarlo.
  - Prueba que impide volver a escribir textos literales en pantallas y componentes.
- **Pruebas e2e**: Playwright fija el navegador en español (hoy Chromium va en `en-US` y las pruebas dependen de los textos), y se añaden recorridos en inglés de Unidades y Analizando con sus capturas.
- **Glosario** es/en por SO en `docs/04-diseno-ui.md`, para que las traducciones sean coherentes entre changes.

## Capabilities

### New Capabilities

- `localization`: idiomas de la interfaz, idioma inicial según el sistema, formatos numéricos del idioma activo, textos que dependen del SO, errores del backend traducidos en la UI e idioma declarado para la accesibilidad. 3.5 la ampliará con la elección manual. Se crea una capacidad nueva (no prevista en la lista de `openspec/config.yaml`) porque el idioma afecta a todas las pantallas y no encaja en `design-system` (tokens y componentes) ni en ninguna capacidad de dominio; se añade a esa lista en este change.

### Modified Capabilities

- `disk-scan`: el rechazo por «análisis en curso» deja de definirse con una frase en español y pasa a ser un motivo que la UI muestra en el idioma activo.
- `drive-listing`: el nombre genérico de una unidad de Windows sin etiqueta depende del idioma («Disco local (D:)» / «Local Disk (D:)»).

## Fuera de alcance

- **Elegir el idioma** desde la UI y **recordar la elección**: 3.5 `add-language-setting`, junto con la pantalla Ajustes (aún sin diseñar). Hasta entonces el idioma es siempre el del sistema.
- **Menú nativo de macOS** (el que crea Tauri por defecto: «Quit», «Edit», «Copy»…): sigue como lo crea Tauri; traducirlo exige un menú propio y va en 3.5.
- **Capturas en inglés en `docs/design-hifi/`** y mesas en inglés en el canvas: el diseño de referencia sigue en español; el inglés se revisa con las capturas de Playwright.
- **Otros idiomas** además de español e inglés.
- **Detalles técnicos de error** que da el sistema operativo (por ejemplo, el motivo de un fallo al leer las unidades): se muestran como los da el SO, debajo de un título y un texto que sí están en el idioma de la app.
- **`barrendero-cli`**: sigue en inglés, como herramienta de depuración.
- Adaptar los textos de 1.4a `add-folder-views`: se hace al retomar ese change (con `/openspec-update-change`), no aquí.

## Tamaño

**M** (≈ 2 sesiones): la regla y el comando son pequeños; el grueso es extraer ~150 textos, traducirlos con criterio, ajustar las pruebas que dependen de ellos y añadir las de inglés. La estimación S de la antigua 3.5 se queda corta porque ahora incluye detección del SO, errores como códigos y la prueba de textos literales.

## Impact

- **Código**: `crates/barrendero-core/src/` (módulo de idioma), `src-tauri/src/lib.rs` y `scan.rs` (comando `get_language`, errores tipados), `src-tauri/Info.plist` (nuevo), `ui/src/lib/i18n/` (nuevo), `ui/src/lib/format/`, `ui/src/lib/drives/`, `ui/src/lib/scan/`, `ui/src/lib/components/DriveCard.svelte` y `Breadcrumbs.svelte`, `ui/src/lib/ipc/` (`Backend`, `tauri.ts`, `mock.ts`), `ui/src/routes/`, `ui/src/app.html`.
- **IPC**: comando nuevo `get_language` y tipo `Language`; `start_scan` cambia su tipo de error (de `string` a un código). `bindings.ts` regenerado.
- **Dependencias**: `sys-locale` en `src-tauri`.
- **Pruebas**: `cargo test` (regla de elección, códigos de error), vitest (diccionarios, formato con idioma obligatorio, textos por SO, prueba de textos literales), Playwright (configurado en español; recorridos y capturas en inglés).
- **Docs**: `01-funcional` (RNF-9, decisión §7), `02-arquitectura` (§6 i18n, comando IPC), `03-planificacion` (1.3b y 3.5), `04-diseno-ui` (glosario y regla de textos), `AGENTS.md`, `openspec/config.yaml`, `README.md` (ver «Impacto en docs/» del design).
