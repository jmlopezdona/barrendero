# Design

## Context

Ver proposal.md (Why). Estado actual, comprobado en el código:

- Los textos en español están repartidos en tres capas:
  - **Pantallas**: `routes/+page.svelte` (Unidades), `routes/scan/[id]/+page.svelte` (Analizando, ~540 líneas) y `routes/explore/[scanId]/+page.svelte` (provisional).
  - **Lógica pura**: `lib/scan/texts.ts`, `lib/scan/announce.ts`, `lib/drives/labels.ts` y `lib/drives/card.ts`.
  - **Componentes base**: `DriveCard` escribe «No responde» y «Sin datos de espacio»; `Breadcrumbs` tiene `label = 'Ruta'` por defecto.
- El formato ya distingue idioma: `type Locale = 'es' | 'en'` en `lib/format/size.ts`, y `formatBytes`, `formatCount`, `formatRate` y `driveCard` aceptan `locale` con `'es'` por defecto. Nadie les pasa otro valor.
- El backend tiene textos de usuario en `src-tauri/src/scan.rs` (`ALREADY_RUNNING`, `DRIVE_GONE`, `DRIVE_UNRESPONSIVE`), que `start_scan` devuelve como `Err(String)`. La UI los pinta tal cual (`ScanProblem { reason: 'rejected', message }` en `lib/scan/progress.ts` y `problemTexts`). `ScanFailed.message` y el error de `list_drives` son detalles técnicos en inglés o en el idioma del SO.
- `app.html` declara `lang="es"`. `+layout.ts` es SPA (`ssr = false`).
- Playwright usa `devices['Desktop Chrome']`, cuyo idioma es `en-US`. Hay ~210 comprobaciones de texto en `e2e/` que dan por hecho el español.
- 1.4a `add-folder-views` está propuesto y sin empezar. Añadirá textos (nombres de tipo: Sistema, Documentos, Cachés…).

## Goals / Non-Goals

**Goals:**
- Que añadir un texto obligue a traducirlo: una clave sin traducción no compila.
- Que la lógica de textos siga siendo pura y fácil de probar, y que los componentes base sigan siendo presentacionales.
- Que el idioma pueda cambiar en caliente sin rehacer nada en 3.5: estado reactivo desde el primer día, aunque hoy solo se fije al arrancar.
- Detectar el idioma igual de bien en macOS y en Windows 11.

**Non-Goals:**
- Una librería general de i18n (ICU, cargar idiomas bajo demanda, extracción automática).
- Traducir `/catalog`, `barrendero-cli` o los mensajes técnicos del SO.

## Decisions

### D1 · Diccionario tipado propio, sin librería

`ui/src/lib/i18n/messages/es.ts` exporta un objeto anidado por zona (`common`, `drives`, `scan`, `explore`, `errors`). Sus valores son textos o funciones que reciben datos **ya formateados** (o un número cuando hay plural) y devuelven el texto. `es.ts` define la forma: `export type Messages = typeof es` (las propiedades de un literal sin `as const` se ensanchan a `string`). `en.ts` es `export const en: Messages = { … }`: si falta o sobra una clave, o una función tiene otra firma, falla `svelte-check`.

Los plurales son funciones (`folders: (n: number, count: string) => n === 1 ? … : …`). Con dos idiomas que pluralizan igual (uno / otros) no hace falta `Intl.PluralRules`.

**Alternativas**: `paraglide-js` (compila mensajes a funciones y añade un plugin de Vite y un formato propio; mucho aparato para dos idiomas y ~150 claves) y `svelte-i18n` (claves de texto sin tipos y formato ICU en tiempo de ejecución). Descartadas: el diccionario propio da comprobación de tipos completa sin dependencias.

### D2 · Idioma activo como estado reactivo

`ui/src/lib/i18n/index.svelte.ts` guarda `language` en `$state` y expone:

- `i18n.language`: `'es' | 'en'`.
- `i18n.t`: el diccionario del idioma activo (un getter, así que es reactivo).
- `setLanguage(language)`: cambia el estado y `document.documentElement.lang`.

`+layout.ts` resuelve el idioma en su `load` (`await backend.getLanguage()`) y llama a `setLanguage` **antes** de pintar la primera pantalla, para que no aparezca un instante en el idioma equivocado. `app.html` mantiene `lang="es"` como valor inicial y `setLanguage` lo corrige.

En las pantallas, los textos se leen con `i18n.t.drives.title` y los derivados (`$derived`) dependen del idioma. Así, cuando 3.5 llame a `setLanguage` al cambiar el selector, todo se vuelve a pintar sin recargar.

`Locale` (de `format/size.ts`) pasa a ser `Language` y vive en `lib/i18n/`. Lo genera specta desde Rust (D5), así que no se escribe a mano.

### D3 · Lógica pura con el diccionario como argumento

Las funciones de `texts.ts`, `announce.ts`, `labels.ts` y `card.ts` reciben el diccionario (`t: Messages`) y, si formatean números, el idioma. No importan el estado global. Así siguen siendo puras y se prueban en los dos idiomas sin montar nada (`unreadableTitle(en, 'en', 37)`). Las pantallas les pasan `i18n.t` e `i18n.language`.

Las funciones de formato (`formatBytes`, `formatCount`, `formatRate`, `formatPercent`) dejan de tener `'es'` por defecto: el idioma es obligatorio, para que un olvido no compile. `formatPercent` da «79 %» en español y «79%» en inglés. `formatElapsed` no cambia (`mm:ss` es igual en ambos).

### D4 · Componentes base: los textos entran como propiedades

`DriveCard` recibe `unresponsiveText` y `noSpaceText`. A `Breadcrumbs` se le quita el valor por defecto de `label` y pasa a ser obligatorio. `Chip` (descubierto al implementar) componía «Quitar <nombre>» por dentro: ahora recibe `removeLabel`. El resto de componentes ya recibe todos sus textos. `/catalog` les pasa textos de ejemplo en español: es una herramienta de desarrollo y no se traduce.

### D5 · Elección del idioma en Rust

- **Núcleo**: `barrendero_core::language` con `enum Language { Es, En }` (`serde` en minúsculas y `specta::Type`) y `pick_language<'a>(preferred: impl IntoIterator<Item = &'a str>) -> Language`. Recorre la lista en orden, toma la subetiqueta principal (antes de `-` o `_`, sin distinguir mayúsculas) y devuelve la primera que sea `es` o `en`. Si no hay ninguna, `En`. Es puro y se prueba con listas sintéticas (`es-ES`, `es_419`, `EN-gb`, `["ca-ES", "es-ES"]`, `["de-DE"]`, `[]`).
- **App**: el comando `get_language() -> Language` llama a `sys_locale::get_locales()` (en macOS, `CFLocaleCopyPreferredLanguages`; en Windows, `GetUserPreferredUILanguages`: los idiomas de la interfaz del sistema, no el formato regional) y aplica `pick_language`. Con `cfg(debug_assertions)`, si existe `BARRENDERO_LANG` y vale `es` o `en`, se usa ese valor. En distribución no se lee.

`sys-locale` va en `src-tauri`, no en el núcleo: así el núcleo no consulta el SO, y la CLI no lo necesita. No hace falta `unsafe` propio.

**Alternativas**:
- `navigator.languages` en el webview: WKWebView da los idiomas *que el bundle declara*, no los del sistema, así que un Mac en español puede dar `en-US`.
- `tauri-plugin-os::locale()`: devuelve un solo idioma (no la lista, y en Windows el formato regional), y añade un plugin con permisos.

### D6 · Errores del backend como códigos

`start_scan` pasa de `Result<u32, String>` a `Result<u32, StartScanError>`:

```rust
#[serde(tag = "code", rename_all = "camelCase")]
enum StartScanError { AlreadyRunning, DriveGone, DriveUnresponsive, DrivesUnavailable { detail: String } }
```

Se generan los tipos con specta, y desaparecen las constantes en español de `scan.rs` (sus pruebas comparan variantes). En la UI, `startScan` rechaza con ese objeto, y `ScanProblem` cambia `{ reason: 'rejected', message }` por `{ reason: 'rejected', error: StartScanError }`. `problemTexts(t, problem, drive)` elige el texto por `code`.

`list_drives` sigue devolviendo `Err(String)`. Es siempre un detalle técnico del SO: la pantalla muestra un título y un texto traducidos y, debajo, el detalle sin traducir. Lo mismo pasa con `ScanFailed.message`, que ya se trataba como detalle técnico.

### D7 · Backend simulado

`Backend` gana `getLanguage(): Promise<Language>`. Los rechazos simulados de `startScan` son los mismos códigos que los reales, y hay un escenario nuevo `?scan=running` (rechazo por análisis en curso) para probar ese texto. El mock usa `?lang=es|en` si está en la URL y, si no, `navigator.languages` con la misma regla, portada a `lib/i18n/pick.ts` con los mismos casos de prueba que en Rust. Las dos copias son una función de pocas líneas, y las pruebas compartidas impiden que se separen. La alternativa de pedírselo al núcleo no existe fuera de Tauri.

### D8 · Que no vuelvan los textos literales

`ui/src/lib/i18n/no-literal-text.test.ts`, en la línea de `no-hardcoded-values.test.ts`, recorre `routes/**/*.svelte` (salvo `routes/catalog/`) y `lib/components/*.svelte`, y falla si encuentra:

- un nodo de texto con letras fuera de `{…}`;
- un atributo `aria-label`, `title`, `placeholder` o `alt` con un valor literal que tenga letras.

Los signos sueltos (`·`, `—`, `%`, `/`) están permitidos. Las funciones de `lib/**/*.ts` no se analizan, porque distinguir texto de usuario de identificadores es frágil; las cubre D3 (reciben `t`) y la revisión.

### D9 · Pruebas e2e en los dos idiomas

- `playwright.config.ts` fija `locale: 'es-ES'` en los dos proyectos: las pruebas y capturas actuales no cambian.
- `e2e/i18n.test.ts` (proyecto `preview`) abre con `?lang=en`:
  - Unidades (macOS, Windows con una unidad sin etiqueta, cargando, error).
  - Analizando (en curso, con avisos de macOS y Windows, cancelando, rechazo por análisis en curso, unidad desmontada).
  - Resultados provisionales.

  En cada caso comprueba textos clave, `<html lang="en">`, que no queda ningún texto del diccionario español (búsqueda de unas cuantas frases centinela) y que ningún botón ni título desborda su caja (`scrollWidth <= clientWidth`). Guarda una captura por pantalla, solo como referencia de regresión de Playwright.
- Otra prueba abre sin `?lang` con el navegador en `de-DE` y espera inglés.

### D10 · Glosario y tono

En `docs/04-diseno-ui.md` se añade §2.9 «Textos e idioma» con:

- **Regla**: ningún texto literal en pantallas ni componentes, todo pasa por el diccionario; en los dos idiomas se escribe en *sentence case*.
- **Tono**: tú en español; imperativo directo en inglés.
- **Glosario** por SO. Por ejemplo: Unidades / Drives; Analizar / Scan; Analizando / Scanning; Sin analizar / Not scanned; Papelera / Trash (macOS); Papelera de reciclaje / Recycle Bin (Windows); Mostrar en Finder / Show in Finder; Mostrar en el Explorador / Show in File Explorer; Acceso total al disco / Full Disk Access; Disco local / Local Disk; Ajustes del Sistema / System Settings; unidad de red / network drive; carpeta / folder; fichero / file; «Otros ficheros» / «Other files».

La fila «Textos» de §2.8 remite a ese glosario.

### D11 · `Info.plist` con las localizaciones

`src-tauri/Info.plist` (Tauri lo fusiona con el que genera) declara `CFBundleLocalizations = [es, en]` y `CFBundleDevelopmentRegion = en`. Así, en un Mac en español, AppKit muestra en español lo que pone el sistema (paneles de abrir y guardar, elementos que añade a los menús, alertas del SO). El menú de la app que crea Tauri tiene sus textos fijos en inglés y no cambia (fuera de alcance, va en 3.5).

### Diseño de referencia

Este change no cambia el diseño visual. Implementa en inglés los mismos estados ya validados, con las capturas en español como referencia:

- Unidades: `01-unidades-macos.png`, `01-unidades-windows.png`, `01.1-cargando.png` a `01.5-no-responde.png`.
- Analizando: `02-analizando.png`, `02.1-inicio.png` a `02.6-windows.png`.

Los estados cubiertos son los de `docs/04-diseno-ui.md` §3 para Unidades y Analizando, más la pantalla provisional de resultados. No se exportan capturas nuevas a `docs/design-hifi/`.

## Risks / Trade-offs

- [Los textos en inglés son más largos en algunos sitios («Explore partial results») y pueden desbordar] → Comprobación de desborde y capturas en inglés en D9. Si algo no cabe, se acorta el texto antes de tocar el diseño.
- [Traducciones poco naturales o incoherentes] → Glosario de D10; el usuario revisa `en.ts` antes de archivar (tarea propia).
- [`sys-locale` en Windows podría devolver el formato regional en lugar del idioma de la interfaz] → Prueba manual en el PC con Windows con la interfaz en inglés y el formato regional en español (y al revés). Si falla, se lee `GetUserPreferredUILanguages` en `src-tauri/src/sys/` y se documenta.
- [Las ~210 comprobaciones de texto de e2e dependen del idioma del navegador] → `locale: 'es-ES'` fijo (D9). Las pruebas en inglés son aparte.
- [1.4a `add-folder-views` está escrito pensando en textos literales] → Se actualiza con `/openspec-update-change` antes de implementarlo. Queda anotado en `03-planificacion.md`.
- [Dos copias de la regla de elección (Rust y TS)] → Mismos casos de prueba en las dos; la de TS solo se usa en el backend simulado.
- [Cambiar el tipo de error de `start_scan` rompe la UI si no se regeneran los bindings] → `bindings_are_up_to_date` lo detecta.

## Migration Plan

No hay datos guardados ni preferencias que migrar. El idioma se calcula en cada arranque. Volver atrás es revertir el change.

## Impacto en docs/

- `docs/01-funcional.md`:
  - **RNF-9** pasa a decir: «Interfaz en español y en inglés. Al arrancar, el primer idioma preferido del sistema que sea español o inglés; si no hay ninguno, inglés. Elección manual en Ajustes (3.5)».
  - Nueva fila en §7 «Decisiones de producto»: idioma por defecto según el sistema, con inglés si el sistema no está en ninguno de los dos.
- `docs/02-arquitectura.md`:
  - §6: la línea «i18n: `paraglide-js` o diccionarios simples» se sustituye por el diseño real (diccionario tipado, estado reactivo, regla en el núcleo, `get_language`).
  - Tabla de comandos IPC: `get_language`, y `start_scan` con `StartScanError`.
  - §7 Pruebas: regla de idioma (core), `no-literal-text`, e2e en inglés.
- `docs/03-planificacion.md`:
  - Nueva fila 1.3b `add-i18n-foundation` en el hito 1 y en el diagrama de dependencias.
  - La 3.5 pasa a `add-language-setting` (selector, preferencia guardada y menú nativo traducido; depende de Ajustes).
  - Nota en 1.4a: actualizar sus artefactos para usar el diccionario.
- `docs/04-diseno-ui.md`:
  - Nuevo §2.9 «Textos e idioma» (regla, tono y glosario).
  - §2.8 remite al glosario.
  - El formato numérico de §2.3 cita también el porcentaje («79 %» / «79%»).
- `docs/design-hifi/`: sin cambios (el diseño de referencia sigue en español; ver «Diseño de referencia»).
- Fuera de `docs/`:
  - `AGENTS.md`: «Idioma y nombres» (los textos de la UI van al diccionario en es y en; nunca literales) y la regla de arquitectura de textos.
  - `openspec/config.yaml`: añadir `localization` a las capacidades y ajustar la convención «textos de UI en español».
  - `README.md`: `?lang=en`, `BARRENDERO_LANG=en pnpm tauri dev`, escenario `?scan=running` y estado del hito 1.
  - `ui/fixtures/README.md`: rechazos como códigos y escenario `running`.
  - `docs/04-diseno-ui.md` §2.6: propiedades nuevas de `Chip` (`removeLabel`) y `DriveCard` (`unresponsiveText`, `noSpaceText`).
