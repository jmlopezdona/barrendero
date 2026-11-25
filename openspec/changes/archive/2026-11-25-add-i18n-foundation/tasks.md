# Tasks

## 1. Núcleo y app: idioma del sistema y errores como códigos

- [x] 1.1 Crear `barrendero_core::language` con `Language { Es, En }` (`serde` en minúsculas, `specta::Type`) y `pick_language` (D5). Verificar con `cargo test -p barrendero-core`: `["es-ES"]` → es, `["es_419"]` → es, `["es-MX"]` → es, `["EN-gb"]` → en, `["ca-ES", "es-ES"]` → es, `["de-DE", "en-US"]` → en, `["de-DE"]` → en, `[]` → en
- [x] 1.2 Añadir `sys-locale` a `src-tauri` y el comando `get_language` (lee `sys_locale::get_locales()` y aplica `pick_language`; con `cfg(debug_assertions)`, respeta `BARRENDERO_LANG=es|en`). Separar la lectura de la variable en una función pura y probar que `es`/`en` la fuerzan y que un valor no válido se ignora. Verificar con `cargo test -p barrendero`
- [x] 1.3 Sustituir `ALREADY_RUNNING`, `DRIVE_GONE` y `DRIVE_UNRESPONSIVE` por `StartScanError` (D6) en `scan.rs` y `start_scan`, con el error de `list_drives` dentro de `DrivesUnavailable { detail }`. Adaptar las pruebas de `scan.rs` para comparar variantes. Verificar con `cargo test -p barrendero` que el segundo análisis se rechaza con `AlreadyRunning` y sigue el primero, y que una unidad inexistente o sin espacio da `DriveGone` y `DriveUnresponsive`
- [x] 1.4 Registrar `get_language` en `specta_builder()` y regenerar `bindings.ts` con `pnpm bindings`. Verificar que `bindings_are_up_to_date` pasa y que `Language` y `StartScanError` aparecen en `bindings.ts`
- [x] 1.5 Crear `src-tauri/Info.plist` con `CFBundleLocalizations = [es, en]` y `CFBundleDevelopmentRegion = en` (D11). Verificar con `pnpm tauri build --debug --bundles app` (con `--no-bundle` no se genera el `.app`) que el `Info.plist` de `Barrendero.app` contiene las dos claves

## 2. UI: módulo de idioma

- [x] 2.1 Crear `ui/src/lib/i18n/` con `messages/es.ts` (tipo `Messages`), `messages/en.ts` (`en: Messages`), `index.svelte.ts` (`i18n.language`, `i18n.t`, `setLanguage`, que también cambia `document.documentElement.lang`) y `pick.ts` (la regla de D7). Verificar con vitest que `pick.ts` cumple los mismos casos que 1.1, que `setLanguage('en')` cambia `i18n.t` y el `lang` del documento, y con `pnpm --filter ui check` que una clave que falte en `en.ts` no compila (probarlo quitando una y volviéndola a poner)
- [x] 2.2 Añadir `getLanguage()` a `Backend`: en `tauri.ts`, con `commands.getLanguage`; en el mock, `?lang=es|en` o, si no, `navigator.languages` con `pick.ts`. Adaptar `startScan` a `StartScanError` en los dos. Resolver el idioma en `+layout.ts` antes de pintar (D2). Verificar con `mock.test.ts`: `?lang=en` gana a un navegador en español; sin parámetro, `['de-DE']` da `en`; el escenario de error de `startScan` rechaza con `{ code: … }`
- [x] 2.3 Hacer obligatorio el idioma en `formatBytes`, `formatCount`, `formatRate` y `formatPercent` («79 %» / «79%»), y renombrar `Locale` a `Language` tomando el tipo generado (D3). Verificar con vitest los escenarios de la spec «Formatos numéricos del idioma activo» («41,2 GB» / «41.2 GB», «1.284.311» / «1,284,311») y con `pnpm --filter ui check` que no queda ninguna llamada sin idioma

## 3. UI: extracción y traducción de los textos

- [x] 3.1 Pasar a claves `lib/drives/labels.ts` y `card.ts` (reciben `t` e idioma; D3) y quitar el comentario «Spanish only until add-i18n-english». Verificar con vitest, en los dos idiomas: «Disco local (D:)» / «Local Disk (D:)», tipos de unidad y subtítulo «SSD interno · APFS» / «Internal SSD · APFS»
- [x] 3.2 Pasar a claves `lib/scan/texts.ts` y `announce.ts`. `problemTexts` elige el texto por `StartScanError.code`, y `ScanProblem` guarda el error en lugar del mensaje. Verificar con vitest, en los dos idiomas: avisos de lo que no se recorre en macOS y Windows, «1 carpeta» / «37 carpetas sin permiso de lectura» (y su plural en inglés), los cuatro rechazos de `startScan`, unidad desmontada y los anuncios de fase y porcentaje
- [x] 3.3 Convertir en propiedades los textos de `DriveCard` (`unresponsiveText`, `noSpaceText`) y hacer obligatorio `label` en `Breadcrumbs` (D4). Actualizar `/catalog` con textos de ejemplo. Verificar con `pnpm --filter ui test` y que `components.dev.test.ts` sigue pasando sin cambiar capturas
- [x] 3.4 Pasar a `i18n.t` todos los textos de `routes/+page.svelte`, `routes/scan/[id]/+page.svelte` y `routes/explore/[scanId]/+page.svelte`, incluidos los nombres accesibles y el error de lectura de unidades (título y texto traducidos, detalle técnico debajo; spec «Fallo al leer las unidades»). Escribir `en.ts` siguiendo el glosario de D10. Verificar con `pnpm --filter ui check` y abriendo `pnpm dev` con `?lang=en` en Unidades y en los escenarios de Analizando
- [x] 3.5 Añadir `ui/src/lib/i18n/no-literal-text.test.ts` (D8). Verificar que pasa con el código actual y que falla si se añade a mano un texto literal o un `aria-label` literal en una pantalla (probarlo y deshacerlo)

## 4. Pruebas e2e

- [x] 4.1 Fijar `locale: 'es-ES'` en los dos proyectos de `playwright.config.ts` (D9). Verificar que `pnpm test:e2e` pasa sin cambiar ninguna captura existente
- [x] 4.2 Crear `ui/e2e/i18n.test.ts` con los recorridos en inglés de D9: Unidades (macOS, Windows con unidad sin etiqueta, cargando, error), Analizando (en curso, avisos de macOS y Windows, cancelando, rechazo por análisis en curso, unidad desmontada) y resultados provisionales. Comprobar textos clave, `<html lang="en">`, que no hay frases centinela en español y que no hay desbordes; guardar las capturas de referencia `-darwin`. Añadir la prueba de navegador en `de-DE` sin `?lang`, que da inglés. Verificar con `pnpm test:e2e`
- [x] 4.3 Revisar con el usuario las capturas en inglés de 4.2 y el contenido de `en.ts` (tono, glosario, longitud). Verificar que el usuario da su visto bueno y que los cambios que pida están aplicados y con las pruebas en verde

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: reescribir RNF-9 y añadir la decisión del idioma por defecto a §7 (ver «Impacto en docs/» del design). Verificar que el texto coincide con la spec `localization`
- [x] 5.2 `docs/02-arquitectura.md`: sustituir la línea de i18n de §6 por el diseño real (diccionario tipado, estado reactivo, regla en el núcleo, `get_language`, `Info.plist`), añadir `get_language` y `StartScanError` a la tabla de comandos IPC y las pruebas nuevas a §7. Verificar que los nombres coinciden con `bindings.ts` y con el código
- [x] 5.3 `docs/03-planificacion.md`: añadir la fila 1.3b `add-i18n-foundation` al hito 1 y al diagrama de dependencias, renombrar 3.5 a `add-language-setting` (selector, preferencia guardada, menú nativo traducido; depende de Ajustes) y anotar en 1.4a que sus textos van al diccionario. Verificar que el diagrama de Mermaid se renderiza
- [x] 5.4 `docs/04-diseno-ui.md`: nuevo §2.9 «Textos e idioma» (regla, tono y glosario de D10), remisión desde la fila «Textos» de §2.8 y porcentaje en el formato numérico. Verificar que cada término del glosario coincide con `es.ts` y `en.ts`
- [x] 5.5 `docs/design-hifi/`: sin cambios (el diseño de referencia sigue en español). Verificar que `git status docs/design-hifi` no muestra cambios
- [x] 5.6 `AGENTS.md` («Idioma y nombres» y la regla de arquitectura de textos), `openspec/config.yaml` (capacidad `localization` y la convención de textos de UI) y `README.md` (`?lang=en` y `BARRENDERO_LANG=en pnpm tauri dev`). Verificar con `openspec validate add-i18n-foundation --strict` que la configuración sigue siendo válida
- [x] 5.7 Revisión final de `docs/` frente a lo implementado: comandos IPC, nombres de módulos, glosario y estado de la planificación. Verificar que no queda ninguna mención a `add-i18n-english` ni a «textos de UI solo en español» desactualizada (`grep -rn "add-i18n-english\|paraglide" docs AGENTS.md README.md openspec/config.yaml`)

## 6. Verificación

- [x] 6.1 `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan en macOS. Verificar que no hay avisos de clippy ni de `svelte-check`
- [x] 6.2 Comprobación manual en macOS (MacBook):
  - Con el sistema en español, `pnpm tauri dev` muestra Unidades y Analizando en español.
  - Con `BARRENDERO_LANG=en pnpm tauri dev`, en inglés, con `lang="en"` en el documento.
  - Cambiar el idioma preferido del sistema a inglés (Ajustes del Sistema → General → Idioma y región) y relanzar: la app sale en inglés sin la variable. Volver a dejarlo como estaba.
  - Con el sistema en alemán como primer idioma, sale en inglés.
  - Leer la ventana con la API de accesibilidad para comprobar los textos (ver memoria `verify-tauri-window`).
  Hecho el 2026-11-25 en `pnpm tauri dev` (WKWebView), leyendo la ventana con la API de accesibilidad. En lugar de cambiar el idioma del sistema, se lanzó `target/debug/barrendero` con `-AppleLanguages "(…)"`, que cambia la misma preferencia (`CFLocaleCopyPreferredLanguages`) solo para ese proceso:
  - Sistema en `es-ES`, sin nada más: «Elige una unidad…» y «Analizar Macintosh HD».
  - `BARRENDERO_LANG=en`: «Choose a drive…», «Internal SSD · APFS», «80%», «100 GB free», «Not scanned», «Scan Macintosh HD» y la barra «80% used: 394 GB of 494 GB, 100 GB free».
  - `(de-DE)` → inglés; `(en-GB)` → inglés; `(ca-ES, es-ES)` → español; `(es-MX)` → español.
  - `<html lang>` en WKWebView no se lee por accesibilidad; lo cubre `e2e/i18n.test.ts`.
- [x] 6.3 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan, y se generan las capturas de referencia `-win32` de `i18n.test.ts`.
  - En `pnpm tauri dev` con el idioma de la interfaz en español, la app sale en español y una unidad sin etiqueta se ve como «Disco local (X:)».
  - Con `BARRENDERO_LANG=en`, sale en inglés y se ve «Local Disk (X:)» y «Recycle Bin» donde corresponda.
  - Comprobar con `Get-WinUserLanguageList` y `Get-Culture` que `get_language` sigue al idioma de la interfaz y no al formato regional. Si no es así, aplicar el plan de riesgo del design y anotarlo.
  Hecho en parte el 2026-11-25 por SSH (cambios desde `6bc9688` copiados sin commit y el clon restaurado al terminar):
  - `pnpm lint`, `pnpm test` (244 de vitest y las de Rust) y `pnpm test:e2e` (90) pasan; se generaron las 5 capturas `-win32` de `i18n.test.ts`.
  - `pnpm tauri dev` (WebView2) con tareas `/IT` y UI Automation, con el sistema en `es-ES`: «Elige una unidad…», «Disco local (C:)» y «Disco local (D:)» (sin etiqueta), «80 %», «1,6 TB / 2,0 TB», «411 GB libres», «Analizar Disco local (C:)».
  - Con `BARRENDERO_LANG=en`: «Choose a drive…», «Local Disk (C:)», «Internal SSD · NTFS», «80%», «1.6 TB / 2.0 TB», «411 GB free», «Not scanned», «Scan Local Disk (C:)».
  - «Recycle Bin» no aparece aún en ninguna pantalla (llega con el borrado); lo cubre `i18n.test.ts` (vitest).

  **Pendiente** (se archiva sin ello por decisión del usuario el 2026-11-25; anotado en `docs/03-planificacion.md` §5): en pc-juegos el idioma de la interfaz, la lista de idiomas y el formato regional son todos `es-ES` (`Get-WinUserLanguageList`, `Get-Culture`, `Get-UICulture`), así que no se puede distinguir uno de otro sin cambiar la configuración de Windows. En el código de `sys-locale` 0.3.2 se ha comprobado que usa `GetUserPreferredUILanguages` (idioma de la interfaz), no el formato regional.
- [x] 6.4 Ejecutar `openspec validate add-i18n-foundation --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-i18n-foundation` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se crea la spec `localization`, se modifican `disk-scan` y `drive-listing`, y se marca 1.3b como hecho.
- Después, actualizar 1.4a con `/openspec-update-change add-folder-views` para que sus textos (nombres de tipo, estados) usen el diccionario en los dos idiomas.
