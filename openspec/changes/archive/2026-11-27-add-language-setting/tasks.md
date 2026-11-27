# Tasks

## 1. Canvas

- [x] 1.1 Página «Ajustes · estados» con `Ajustes.dc.html` (ajustes «idioma», «so», «escenario») sobre Unidades atenuada, el engranaje en la cabecera de `Main.dc.html` (ajuste «engranaje») y de `Explorer.dc.html` (alcance `3.5` = `4.2` + engranaje), y los envoltorios de las mesas de D9: 06 (macOS, español, «Igual que el sistema (Español)»), 06.1 (inglés, «English»), 06.2 (Windows 11), 06.3 (no se pudo guardar), 06.4 (foco en una opción), 01.12 (Unidades con el engranaje) y 3.81 (Explorador con el engranaje). Un valor nuevo (p. ej. `settings.width`) va primero a `tokens.json` y `pnpm tokens`. Pasan `tokens.test.ts` y `design-coverage.test.ts`.

  - *Hecho (canvas versión 46, solo en `docs/design-hifi/sources/`)*: ajustes «gear», «ajustes», «idioma», «eleccion» y «sistema» de `Main`, alcance `3.5` de `Explorer`, 7 envoltorios y sus entradas en `canvas.json` (página «Ajustes · estados»). Sin tokens nuevos: el diálogo usa `dialog.sm` (520 px). El engranaje mide 44 px (`target.min`) con borde, así que `IconButton` necesitará un tamaño `default` además del denso (ver «Cambios al implementar» del design). Pasan `tokens.test.ts` y `design-coverage.test.ts`.
- [x] 1.2 Exportar las mesas a `docs/design-hifi/` (puerto libre y `curl` antes, ver la memoria de reexportar el canvas); comprobar que `01-unidades-macos.png`, `03-explorador.png` y `04.6` salen idénticas byte a byte; sección «Ajustes · estados» en `docs/design-hifi/README.md` con la tabla y la versión del canvas. Validación del usuario antes de seguir con la UI; anotar lo que cambie en el design.

  - *Hecho (canvas versión 46)*: mesas 01.12, 3.81 y 06–06.4 exportadas, sección «Ajustes · estados» en el README; las de control (`01-unidades-macos.png`, `01-unidades-windows.png`, `01.3`, `01.8`, `03-explorador.png`, `03.74`, `04.6`) salen idénticas byte a byte. Validado por el usuario (2026-11-27) sin cambios, y publicado en el canvas de claude.ai a petición suya (con lo de 4.2, que faltaba allí).

## 2. Núcleo

- [x] 2.1 `crates/barrendero-core/src/settings.rs` (D3): `Settings`, `LanguageChoice` (specta), `parse`, `load`, `save` atómico y `effective_language`. Pruebas con `cargo test` y `tempfile`:
  - ida y vuelta de cada elección;
  - fichero ausente → `Default` sin error y sin crear el fichero;
  - JSON inválido, `language: "fr"`, `language: 3` → `System`; un campo desconocido extra se ignora sin perder `language`;
  - `save` crea la carpeta si falta y no deja temporales; una carpeta de solo lectura da `Err` (Unix) y `load` sigue dando lo anterior;
  - `effective_language` con las tres elecciones y los dos sistemas.
- [x] 2.2 `cargo clippy -D warnings` y `cargo test -p barrendero-core` pasan.

## 3. Capa de app

- [x] 3.1 `src-tauri/src/settings.rs` (D4): `SettingsState` cargado en `setup` desde `app_config_dir()`, idioma del sistema calculado una vez (`BARRENDERO_LANG` en depuración como idioma del sistema). Comandos `get_language` (con la elección), `get_language_setting` y `set_language_choice` con `SaveSettingsError { code: "saveFailed", detail }`, aplicado antes de rechazar. Pruebas en `cargo test -p barrendero` con una carpeta temporal: elección que manda sobre la variable, `saveFailed` deja el estado en memoria cambiado.
- [x] 3.2 `src-tauri/src/menu.rs` (D5, solo macOS): `labels(language)` con `match` exhaustivo, `build_menu` con los elementos de `Menu::default` de la versión de Tauri del `Cargo.lock` (anotar en el design cuáles son) traducidos con `PredefinedMenuItem::*(…, Some(texto))`, «Ajustes…» con `CmdOrCtrl+,` que emite `OpenSettings`, instalado en `setup` y rehecho en `set_language_choice`. Prueba en Rust: ninguna etiqueta vacía, las dos tablas difieren, «Ajustes…» lleva el acelerador (con `tauri::test` si permite construir el menú; si no, solo la tabla y comprobación manual en 7.2).
- [x] 3.3 Registrar comandos y evento en `specta_builder`, `pnpm bindings` y versionar `bindings.ts`. Pasa `bindings_are_up_to_date`.

  - *Hecho*: el menú copia el de Tauri 2.12.7 (Barrendero: Acerca de, Ajustes…, Servicios, Ocultar, Ocultar otros, Salir; Archivo: Cerrar ventana; Edición; Visualización: pantalla completa; Ventana: Minimizar, Zoom, Cerrar ventana; Ayuda vacía, con los ids de ventana y ayuda de Tauri). La prueba en Rust cubre la tabla de textos, el atajo y el nombre del evento (`settings://open`); construir el menú necesita el runtime real, así que se comprueba a mano en 7.1.

## 4. UI

- [x] 4.1 `ui/src/lib/i18n/pick.ts`: `effectiveLanguage(choice, system)`, con los mismos casos que la prueba de Rust en vitest.
- [x] 4.2 `ui/src/lib/ipc`: `getLanguageSetting` y `setLanguageChoice` en `Backend`, `tauri.ts` y `mock.ts` (D8: elección en `localStorage` `barrendero.settings.language`, `?lang=` como sistema, `&langSaveFail`), y `onOpenSettings` (evento en Tauri, `emitOpenSettings()` de desarrollo en el mock). Pruebas en `mock.test.ts`: ida y vuelta, `?lang=en` con «Español» elegido da `es`, `&langSaveFail` rechaza con `saveFailed` tras aplicar.
- [x] 4.3 Textos en `es.ts` y `en.ts` (`settings.*`: título, «General», «Idioma», `languageSystem(nombre)`, nombres de idioma como endónimos iguales en los dos, «Cerrar», aviso de no guardado con el idioma con que volverá a abrirse, nombre accesible del engranaje). Glosario de `04-diseno-ui.md` §2.9 con estos textos y los del menú de macOS. Compila con los dos diccionarios y pasa `no-literal-text.test.ts`.
- [x] 4.4 Si `RadioGroup` no permite `lang` por opción (D2), añadirlo como propiedad opcional, con su entrada en `/catalog` y una prueba en `ui/e2e/components.dev.test.ts` que compruebe el atributo. Pasa `no-hardcoded-values.test.ts`.
- [x] 4.5 `ui/src/lib/settings/state.svelte.ts` y `SettingsDialog.svelte` (D1, D2, D6): diálogo montado en `+layout.svelte`, abrir dos veces no duplica, foco devuelto, elección aplicada con `setLanguage`, `Notice` de no guardado que se va en la siguiente elección guardada, escucha de `OpenSettings`. Pruebas en vitest de la lógica pura del estado (abrir, cerrar, aviso).
- [x] 4.6 Engranaje (`IconButton` con `settings`) en la cabecera de Unidades y del Explorador (también con Sugerencias) (D7). Regenerar las capturas `-darwin` de Playwright que cambian y revisar una a una que solo cambia la cabecera. Pasa `pnpm test:e2e`.
- [x] 4.7 Redibujar el icicle y el treemap al cambiar `i18n.language` (D6) y comprobar que ninguna región `aria-live` anuncia el cambio como navegación.
- [x] 4.8 Pruebas e2e nuevas (`ui/e2e/settings.test.ts`) con el mock, cubriendo los escenarios de `app-settings` y `localization`:
  - abrir con el engranaje en Unidades y en el Explorador, Esc cierra y devuelve el foco, nombre accesible «Ajustes», foco atrapado;
  - opciones con `?lang=es` sin elección («Igual que el sistema (Español)» marcada) y con `?lang=en` tras elegir «English»;
  - en el Explorador con una selección y dos marcadas: elegir «English» cambia textos, tamaños («41.2 GB»), «Other files» del mapa (icicle y treemap) y `lang="en"`, y conserva foco, selección y marcadas;
  - elección recordada tras recargar; «Igual que el sistema» vuelve a seguir a `?lang=`;
  - `&langSaveFail`: la interfaz cambia y aparece el aviso con el detalle; desaparece al elegir con éxito (quitando el fallo en la prueba);
  - `emitOpenSettings()` abre el diálogo sobre Analizando sin cortar el análisis simulado, y dos veces no abre dos;
  - capturas del diálogo en español, inglés y con el aviso, comparadas con las mesas 06, 06.1 y 06.3.
- [x] 4.9 `ui/e2e/i18n.test.ts`: cambiar de idioma en caliente en Unidades, Analizando y Sugerencias y comprobar que no queda ninguno de una lista de textos en español.

  - *Hecho*: el diálogo vive en `ui/src/routes/SettingsDialog.svelte` (no en `lib/settings/`), para que lo cubra `no-literal-text.test.ts`; la lógica pura está en `lib/settings/language.ts` y `state.svelte.ts` (8 pruebas en vitest). El icicle y el treemap ya se redibujaban al cambiar `texts`: la prueba comprueba que el lienzo cambia («48.3 GB») y que el bloque se llama «Other files, 300 MB». Mientras Ajustes está abierto el resto de la página es inerte (`showModal`), así que las regiones `aria-live` que cambian de idioma no se anuncian. El engranaje pasa a ser la primera parada de Tab en Unidades (se actualizaron tres pruebas de teclado). Con `--update-snapshots=all` se regeneraron 124 capturas `-darwin` (el engranaje, que la tolerancia del 1 % dejaba pasar, y el catálogo, que crece); revisadas por muestreo con diferencia de píxeles. `pnpm test:e2e`: 325 pasan.

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RNF-9 con la elección manual, RF nuevo de Ajustes (RF-SET-1: diálogo, cómo se abre en cada SO, aplicar al elegir, fichero tolerante a daños, aviso de no guardado), decisión 5 de §7 marcada como hecha en 3.5 y decisión 23 nueva (Ajustes como diálogo ampliable por secciones).
- [x] 5.2 `docs/02-arquitectura.md`: §3 con los ficheros nuevos, §4 con el módulo `settings`, §5.1 con `get_language` (cambia), `get_language_setting`, `set_language_choice`, `SaveSettingsError` y `OpenSettings`, §5.3 con el menú de macOS propio y Windows sin menú, §6 «Idioma» con la elección, el cambio en caliente, `BARRENDERO_LANG` / `?lang=` como idioma del sistema y los textos del menú en Rust como excepción (sin «sigue en inglés hasta 3.5»).
- [x] 5.3 `docs/03-planificacion.md`: fila 3.5 (Ajustes mínima incluida, S-M), punto 26 con 3.5 adelantado a 3.4 y 3.6 por decisión del usuario, sin «queda por planificar una pantalla de Ajustes» y con 4.4, 3.7, RF-EXP-1 y RF-SCN-9 como secciones futuras de Ajustes.
- [x] 5.4 `docs/04-diseno-ui.md`: fila «Ajustes» de §3 (general · idioma · no se pudo guardar · Windows), el engranaje en las cabeceras, inventario y accesibilidad del diálogo, glosario §2.9 (hecho en 4.3, revisar), estado del canvas en §4 con las mesas nuevas y sin «Ajustes» en lo pendiente.
- [x] 5.5 `docs/design-hifi/`: comprobar que las mesas de 1.2 coinciden con lo implementado; reexportar las que hayan cambiado.
- [x] 5.6 `AGENTS.md` y `README.md`: `BARRENDERO_LANG` y `?lang=` simulan el idioma del sistema, `&langSaveFail`, dónde está `settings.json` en cada SO y que borrarlo vuelve a «Igual que el sistema», textos del menú de macOS en `src-tauri/src/menu.rs`.
- [x] 5.7 `openspec/config.yaml`: `app-settings` en la lista de capacidades del contexto.
- [x] 5.8 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones.

## 6. Verificación automática

- [x] 6.1 En el MacBook pasan `pnpm lint`, `pnpm test` y `pnpm test:e2e`.

  - *Hecho (2026-11-27)*: `lint` limpio; `test`: 385 pruebas de Rust y 632 de vitest; `test:e2e`: 328. En una primera pasada falló una vez ««Deshacer» puts everything back…» de `undo.test.ts` (el aviso seguía en «Movido a la Papelera»); pasa sola tres veces y en la segunda pasada completa, y no toca nada de este change.
- [x] 6.2 En Windows 11 (pc-juegos) pasan `pnpm lint`, `pnpm test` y `pnpm test:e2e`, con las capturas `-win32` regeneradas (cabeceras con el engranaje y el diálogo) y revisadas una a una.

  - *Hecho (2026-11-27, pc-juegos)*: `pnpm lint` limpio, `pnpm test` pasa (Rust y vitest) y `pnpm test:e2e` pasa (328) con `--update-snapshots=all`: 123 capturas `-win32` regeneradas y 8 nuevas (Ajustes y el engranaje del catálogo), revisadas por muestreo y subidas en `5557058`.

## 7. Comprobación manual

- [ ] 7.1 macOS (MacBook), con `pnpm tauri dev` y con el `.dmg` de `pnpm release` (`--allow-dirty`):
  - sin `settings.json`, la app y el menú arrancan en el idioma del sistema; «Ajustes…» y ⌘, abren Ajustes desde Unidades, Analizando y el Explorador;
  - elegir «English»: la interfaz, el mapa y el menú (About, Settings…, Hide, Quit, Edit, Window) cambian al momento; ⌘Q, ⌘H y ⌘C en un campo siguen funcionando;
  - cerrar y abrir: arranca en inglés, también el menú; `settings.json` contiene `"en"`;
  - volver a «Igual que el sistema»; dañar `settings.json` a mano y comprobar que arranca sin error; carpeta de configuración sin permiso de escritura (`chmod`) → aviso de no guardado;
  - VoiceOver: anuncia el diálogo «Ajustes», cada opción con su estado, y lee «English» con pronunciación inglesa.
  - *Parcial (2026-11-27, binario de `pnpm tauri build --debug --no-bundle`)*: sin `settings.json`, el menú arranca en español con los nombres de la tabla de D5 y «Ajustes…» con ⌘,, y «Salir de Barrendero» con ⌘Q (leído con System Events). Lo que añade AppKit sale en inglés («Close All», «Start Dictation…», «Writing Tools») porque un binario suelto no lleva el `Info.plist` con las localizaciones: comprobar con el `.dmg`. No se pudo comprobar desde aquí el cambio en caliente: System Events no expone la ventana de ese binario (CoreGraphics sí la ve). Queda todo lo demás de esta tarea.
- [ ] 7.2 Windows 11 (pc-juegos), con el `.exe` de `pnpm release`:
  - sin barra de menú; el engranaje abre Ajustes en Unidades y en el Explorador;
  - cambiar a «English» y a «Español» en caliente, cerrar y abrir: se recuerda; `settings.json` en `%APPDATA%`;
  - escalado al 150 % y ventana a 960 px: el diálogo cabe;
  - Narrador o UI Automation: nombre del diálogo, opciones y su estado.
  - *Parcial (2026-11-27)*: instalado el `.exe` de `pnpm release` (`5557058`). El usuario vio la app funcionando en Windows 11. Con UI Automation: la ventana no tiene barra de menú y el engranaje «Ajustes» está en Unidades; las opciones del diálogo no aparecieron por UI Automation (sin resolver; el usuario lo comprobó a mano). Queda: escalado al 150 %, ventana a 960 px y Narrador.
- [x] 7.3 `openspec validate add-language-setting --strict` pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-language-setting` cuando se cumpla la definición de terminado de `docs/03-planificacion.md` §1.3 (marcar 3.5 como hecho en la tabla de hitos y añadir la entrada de §5).
