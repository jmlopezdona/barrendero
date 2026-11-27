# Design

## Context

- **Idioma hoy** (1.3b `add-i18n-foundation`): `get_language` (`src-tauri/src/lib.rs`) lee los idiomas preferidos con `sys-locale` y aplica `barrendero_core::language::pick_language`; en depuración, `BARRENDERO_LANG` lo fuerza. `routes/+layout.ts` lo fija una vez con `setLanguage` antes de pintar. El estado (`lib/i18n/index.svelte.ts`) ya es reactivo «para 3.5»: las pantallas leen `i18n.t` e `i18n.language`, así que cambiarlo repinta sin recargar. El mock da `languageFromEnvironment()` (`?lang=` o `navigator.languages`, con la misma regla que Rust, `pick.ts`).
- **Menú de macOS**: no se define ninguno; Tauri 2 pone su menú por defecto en inglés (`Menu::default`: «Barrendero» con About, Services, Hide, Hide Others, Show All y Quit; File con Close Window; Edit con Undo, Redo, Cut, Copy, Paste y Select All; View con Fullscreen; Window con Minimize, Zoom y Close Window; Help). `Info.plist` declara `es` y `en`, así que lo que añade AppKit (Iniciar dictado, Emoji y símbolos, paneles del sistema) sale en el idioma del sistema.
- **No existe Ajustes** ni ningún fichero de preferencias: lo recordado hasta hoy («Ahora no» del banner, ancho del panel, vista del mapa) vive en `localStorage`.
- **Componentes disponibles**: `Dialog` (modal nativo, foco atrapado, Esc, devuelve el foco), `RadioGroup`, `IconButton`, `Notice`. Ninguno nuevo hace falta.
- **Precedente de ficheros en disco**: `barrendero-core/src/cache/store.rs` escribe atómicamente en la carpeta que le da la app; las pruebas usan `tempfile`.

## Goals / Non-Goals

**Goals:**

- Elegir el idioma (sistema, español, inglés) y aplicarlo en caliente en toda la UI y en el menú de macOS.
- Recordarlo de forma que el menú nativo nazca ya en el idioma elegido.
- Una Ajustes mínima, accesible y ampliable por secciones, que no destruya el estado del Explorador.
- Toda la lógica (forma del fichero, lectura tolerante, regla del idioma resultante) en el núcleo, probada.

**Non-Goals:**

- Otras secciones de Ajustes, otros idiomas, el tema.
- Que lo que dibuja AppKit por su cuenta (dictado, emoji, paneles de abrir y guardar, alertas del sistema) siga la elección en la misma sesión: sigue al idioma del sistema (ver Riesgos).
- Mover a `settings.json` lo que hoy está en `localStorage` (ancho del panel, vista del mapa, banner): son preferencias de la UI sin efecto en el backend y siguen donde están.

## Decisions

### D1. Ajustes es un diálogo, no una ruta

`SettingsDialog.svelte` (en `ui/src/lib/settings/`, una pieza de pantalla, no un componente base) usa `Dialog` (tamaño `md`) y se monta una sola vez en `routes/+layout.svelte`, encima de cualquier pantalla. Su estado abierto/cerrado vive en `lib/settings/state.svelte.ts` (`settings.open(returnFocus?)`, `settings.close()`), así que la cabecera de Unidades, la del Explorador y el evento del menú lo abren igual, y abrirlo dos veces no hace nada.

*Alternativa descartada*: una ruta `/settings`. El carrito, el foco y la selección del Explorador viven en la página (`Explorer`) y se perderían al navegar; además ⌘, desde Analizando obligaría a salir del análisis. Un diálogo encaja con «aplicar al elegir» y con el tamaño de Ajustes (una sección hoy, cinco a lo sumo).

Estructura: título «Ajustes», secciones con `<h3>` («General»), cada ajuste como fila con etiqueta y control; pie con «Cerrar». Sin botón de guardar (aplicar al elegir, como Ajustes del Sistema de macOS y Configuración de Windows 11).

### D2. Selector: `RadioGroup` vertical con tres opciones

«Igual que el sistema (Español)», «Español», «English». La etiqueta de la primera se construye con `t.settings.languageSystem(nombreDelIdiomaDelSistema)`; los nombres de idioma («Español», «English») son endónimos y están iguales en `es.ts` y `en.ts` (`t.settings.languageName.es` = «Español» en los dos). El `lang` de cada opción se declara (`lang="es"` / `lang="en"` en su etiqueta) para que el lector de pantalla pronuncie «English» en inglés aunque la interfaz esté en español. Si `RadioGroup` no acepta `lang` por opción, se le añade una propiedad opcional (cambio menor del componente base, con su prueba en `components.dev.test.ts` y su entrada en `/catalog`).

*Alternativa descartada*: un `ViewToggle` segmentado («Sistema | Español | English»). No cabe decir qué idioma da el sistema y es un control pensado para cambiar de vista.

### D3. Dónde se guarda: `settings.json` del backend

Fichero `settings.json` en `app_config_dir()` de Tauri (macOS: `~/Library/Application Support/<identificador>/`; Windows: `%APPDATA%\<identificador>\`). Forma:

```json
{ "version": 1, "language": "system" }
```

`language`: `"system" | "es" | "en"`. El núcleo tiene `barrendero_core::settings`:

- `Settings { language: LanguageChoice }` con `Default` (`System`) y `LanguageChoice { System, Es, En }` (specta).
- `parse(bytes) -> Settings`: tolerante. JSON inválido → `Default`. Campo ausente o valor desconocido → el valor por defecto **de ese campo**, conservando los demás (cada campo se deserializa por separado desde un `serde_json::Value`). Así 4.4 o 3.7 añaden campos sin migraciones y un fichero de una versión más nueva no tumba la app.
- `load(dir) -> Settings` (fichero ausente o ilegible → `Default`, sin error) y `save(dir, &Settings) -> io::Result<()>` atómico (fichero temporal en la misma carpeta + `rename`, como `cache::store`), creando la carpeta si falta.
- `effective_language(choice, system: Language) -> Language`: `System → system`, `Es → Es`, `En → En`.

*Por qué en el backend y no en `localStorage`*: el menú de macOS se construye en Rust al arrancar, antes de que cargue la UI; con la elección en `localStorage` nacería en el idioma del sistema y cambiaría al cargar la página. Además 4.4 (clave y activación de la IA) y RF-SCN-9 (umbral que usa el escáner) son ajustes que el backend necesita.

### D4. Estado en `src-tauri` y comandos IPC

`src-tauri/src/settings.rs`: `SettingsState(Mutex<Settings>)` gestionado por Tauri, cargado en `setup` desde `app_config_dir()`. El idioma del sistema se calcula una vez al arrancar (`system_language()`: `BARRENDERO_LANG` en depuración, si no `sys-locale` + `pick_language`) y se guarda en el estado, porque «Seguir en vivo un cambio del idioma del sistema» está fuera de alcance.

| Comando | Entrada | Salida |
|---|---|---|
| `get_language` (cambia) | — | `Language`: `effective_language(elección guardada, sistema)` |
| `get_language_setting` (nuevo) | — | `LanguageSetting { choice: LanguageChoice, active: Language, system: Language }` |
| `set_language_choice` (nuevo) | `choice: LanguageChoice` | `Language` (el activo). Siempre actualiza el estado en memoria y el menú; si no puede escribir el fichero, rechaza con `SaveSettingsError { code: "saveFailed", detail }` **después** de aplicarlo, y la UI aplica igualmente el idioma (D6) |

Evento nuevo `OpenSettings` (sin datos), emitido por «Ajustes…» del menú de macOS.

`BARRENDERO_LANG` y `?lang=` pasan a simular el idioma **del sistema** (`system`), no el activo: con «Igual que el sistema» se comportan como hoy, y una elección explícita manda. Así se puede probar todo el selector con la variable puesta.

*Alternativa descartada*: un `get_settings` / `set_settings` genérico con todo el objeto. Hoy hay un solo ajuste; comandos por ajuste dan errores y tipos concretos. Cuando lleguen más, se valorará un comando genérico.

### D5. Menú nativo de macOS: `src-tauri/src/menu.rs`

`build_menu(app, language) -> Menu` con los mismos submenús y elementos que `Menu::default` de Tauri 2 (se copian de su código en la versión del `Cargo.lock` al implementar), usando `PredefinedMenuItem::*(app, Some(texto))` para que macOS conserve el comportamiento y los atajos estándar (⌘Q, ⌘H, ⌘C…), más un `MenuItem` «Ajustes…» con acelerador `CmdOrCtrl+,` tras «Acerca de». `on_menu_event` emite `OpenSettings` para ese id. Se instala en `setup` con el idioma efectivo y se rehace en `set_language_choice` (`app.set_menu`). Solo en macOS (`#[cfg(target_os = "macos")]`); en Windows no se pone menú (como hoy).

Textos con los nombres que usa macOS en cada idioma:

| es | en |
|---|---|
| Acerca de Barrendero | About Barrendero |
| Ajustes… | Settings… |
| Servicios | Services |
| Ocultar Barrendero · Ocultar otros | Hide Barrendero · Hide Others |
| Salir de Barrendero | Quit Barrendero |
| Archivo · Cerrar ventana | File · Close Window |
| Edición · Deshacer · Rehacer · Cortar · Copiar · Pegar · Seleccionar todo | Edit · Undo · Redo · Cut · Copy · Paste · Select All |
| Visualización · Entrar en pantalla completa | View · Enter Full Screen |
| Ventana · Minimizar · Zoom · Cerrar ventana | Window · Minimize · Zoom · Close Window |
| Ayuda | Help |

**Textos en Rust**: el menú es la única interfaz que pinta el backend; sus textos viven en `menu.rs` en una función `labels(language) -> MenuLabels` con un `match` exhaustivo (si falta un idioma no compila) y una prueba que comprueba que ninguna etiqueta está vacía y que las dos tablas difieren. No viajan por IPC, así que la regla «el backend no envía textos» se mantiene; se anota en `02-arquitectura.md` §6 y en `AGENTS.md` como excepción explícita. El glosario de §2.9 de `04-diseno-ui.md` gana estas filas.

*Alternativa descartada*: que la UI mande las etiquetas al backend tras cargar. El menú nacería en inglés y cambiaría al cargar la página.

### D6. Cambio en caliente en la UI

`lib/i18n/index.svelte.ts` no cambia de forma: `setLanguage(language)` ya repinta. Lo nuevo:

- `routes/+layout.ts` sigue llamando a `getLanguage()` (que ahora tiene en cuenta la elección).
- `SettingsDialog` lee `getLanguageSetting()` al abrirse y, al elegir, llama a `setLanguageChoice(choice)`: con la respuesta, `setLanguage(active)`; si rechaza con `saveFailed`, aplica `effective_language` en la UI (`pick.ts` gana `effectiveLanguage`, gemela de la de Rust y probada con los mismos casos) y muestra un `Notice` de aviso dentro del diálogo («No se ha podido guardar: Barrendero volverá a abrirse en …» + detalle en mono). El aviso se va en la siguiente elección que se guarda.
- **Lo que no es reactivo hoy** y hay que revisar: los textos que el icicle y el treemap dibujan en el Canvas («Otros ficheros», tamaños) y el medidor de textos (`Measurer`) cachean por cadena; el mapa tiene que redibujarse al cambiar `i18n.language` (un `$effect` que dependa del idioma). Las regiones `aria-live` no deben anunciar el cambio como si fuese navegación. Se cubre con una prueba e2e por pantalla (Unidades, Analizando, Explorador con icicle y treemap, Sugerencias) que cambia el idioma con el diálogo y busca textos en inglés y ninguno de una lista de españoles.

### D7. Acceso a Ajustes en la UI

- `IconButton` con el icono `settings` de Lucide, `aria-label` «Ajustes» / «Settings» y `title` igual, a la derecha de la cabecera de **Unidades** y del **Explorador** (también cuando muestra Sugerencias, que comparte cabecera). En Analizando no hay botón (en macOS, ⌘, y el menú).
- `+layout.svelte` escucha `OpenSettings` (solo en Tauri; el mock no lo emite) y abre el diálogo con el foco devuelto a lo que lo tuviera.
- En el mock, ⌘, no llega del menú; las pruebas abren Ajustes con el engranaje. Para probar el evento, el mock expone `emitOpenSettings()` solo en desarrollo (como los demás `&…` de prueba).

### D8. Mock

- `getLanguageSetting()` / `setLanguageChoice()`: la elección se guarda en `localStorage` (`barrendero.settings.language`), el sistema es `languageFromEnvironment()` (`?lang=` o el navegador).
- `&langSaveFail` en la URL: `setLanguageChoice` aplica y rechaza con `saveFailed` y un detalle de ejemplo («No space left on device (os error 28)»).
- Playwright borra `localStorage` entre pruebas (ya lo hace por el contexto nuevo), así que la elección no se filtra entre pruebas.

### D9. Canvas y mesas

Página nueva «Ajustes · estados» con `Ajustes.dc.html` (ajustes «idioma» `es`/`en`, «so» `macos`/`windows`, «escenario» `normal`/`sin-guardar`) sobre Unidades atenuada, y envoltorios:

- 06: Ajustes en macOS, en español, «Igual que el sistema (Español)» marcada;
- 06.1: en inglés, «English» marcada;
- 06.2: Windows 11;
- 06.3: el aviso de que no se pudo guardar;
- 06.4: el foco del teclado en una opción.

`Main.dc.html` y `Explorer.dc.html` ganan el engranaje en la cabecera (alcance `3.5` de `Explorer` = `4.2` + engranaje; un ajuste «engranaje» en `Main`), con dos mesas de control: 01.12 Unidades con el engranaje y 3.81 Explorador con el engranaje. Las mesas anteriores no cambian. Si hace falta un valor nuevo (ancho del diálogo de Ajustes), va primero a `tokens.json` (`settings.width`) y al catálogo. Validación del usuario antes de la UI.

## Risks / Trade-offs

- **AppKit sigue al sistema** → con el sistema en español y «English» elegido, lo que añade macOS al menú «Edición» (Iniciar dictado, Emoji y símbolos) y los paneles del sistema siguen en español. Mitigación: se documenta como limitación; escribir `AppleLanguages` en las preferencias de la app lo arreglaría tras reiniciar, pero exige `unsafe` fuera de `sys/` o lanzar `defaults`, y queda fuera de alcance.
- **Textos cacheados del mapa** → si el Canvas no se redibuja, quedarían «Otros ficheros» en un mapa en inglés. Mitigación: D6 y pruebas e2e por pantalla.
- **Escritura en `app_config_dir`** → la carpeta puede no existir o no ser escribible (perfiles itinerantes en Windows). Mitigación: se crea al guardar; si falla, D6 aplica en la sesión y avisa. Leer nunca falla.
- **Copiar `Menu::default`** → si Tauri cambia su menú por defecto en otra versión, el nuestro no lo sigue. Mitigación: es explícito y tiene prueba de qué elementos lleva; es lo que permite traducirlo.
- **Prueba del menú** → no se puede leer el menú nativo desde Playwright. Mitigación: `build_menu` se prueba en Rust (ids, atajos y etiquetas por idioma con un `MockRuntime` si `tauri::test` lo permite; si no, la tabla `labels` y una comprobación manual en macOS).

## Cambios al implementar

- **D7 / D9 (canvas, tarea 1.1)**: el engranaje es de 44 × 44 px con borde (`target.min`, `border.strong`, radio 10), como «Reanalizar» y «Sugerencias» del Explorador, y no de 36 px. `IconButton` solo tiene el tamaño denso (`target.dense`), así que gana una propiedad `size` (`dense` por defecto, `default` de 44 px), con su entrada en `/catalog` y su prueba (tarea 4.6).
- **D9**: no hace falta `settings.width`: el diálogo usa `dialog.sm` (520 px). En inglés, `Main` solo traduce lo que muestran sus escenarios `normal` y `saved` de macOS.
- **D5 (al implementar)**: el menú por defecto de Tauri 2.12.7 no tiene «Mostrar todo»; el nuestro lleva exactamente sus elementos (más «Ajustes…»), y «Ventana» acaba en «Cerrar ventana». El evento se llama `settings://open` (`OpenSettings`), y `BARRENDERO_LANG` pasa a leerse en `system_language()` de `lib.rs`.
- **D1 (al implementar)**: `SettingsDialog.svelte` vive en `ui/src/routes/` (como `Suggestions.svelte`) y no en `lib/settings/`, porque `no-literal-text.test.ts` solo revisa `routes/` y `lib/components/`. El diálogo vuelve a poner el foco cuando llegan las opciones (`contentKey`), porque se leen del backend al abrir. El engranaje del Explorador aparece con el análisis listo, junto a «Reanalizar».
- **D2 (al implementar)**: «Idioma» se pinta como en el canvas (15 px seminegrita y la explicación debajo); el `legend` del `RadioGroup` queda oculto con el mismo texto, y el título visible es `aria-hidden` para no leerlo dos veces. En 06.4 la opción con el foco sale también marcada: con radios nativos, las flechas mueven la selección.
- **D6 (al implementar)**: el aviso de no guardado distingue dos casos: idioma distinto al volver a abrir («seguirá en español… volverá a abrirse en inglés») o el mismo («Se aplica ahora, pero no se recordará…»). El idioma con el que volverá a abrirse es el de la última elección guardada.
- **Canvas publicado**: el artefacto del canvas se había quedado en la versión de 4.1c (sin el treemap de 4.2). Por decisión del usuario, se publicó la versión 46 (Ajustes y, con ella, lo de 4.2); la fuente de verdad sigue siendo `docs/design-hifi/sources/`.

## Impacto en docs/

- `docs/01-funcional.md`:
  - RNF-9: la elección manual existe desde 3.5 («Igual que el sistema», «Español», «English»), recordada en el equipo, en caliente, y el menú de macOS en el idioma activo.
  - RF nuevo de Ajustes (p. ej. RF-SET-1): diálogo, cómo se abre en cada SO, aplicar al elegir, fichero en el equipo tolerante a daños. Decisión 23 de §7 (Ajustes como diálogo ampliable por secciones; la Ajustes mínima nace en 3.5).
  - Decisión 5 de §7: «El usuario puede cambiarlo en Ajustes» → hecho en 3.5.
- `docs/02-arquitectura.md`:
  - §3: `crates/barrendero-core/src/settings.rs`, `src-tauri/src/settings.rs` y `menu.rs`, `ui/src/lib/settings/`.
  - §4: módulo `settings` (forma del fichero, lectura tolerante, escritura atómica, `effective_language`).
  - §5.1: `get_language` (cambia), `get_language_setting`, `set_language_choice`, `SaveSettingsError` y el evento `OpenSettings`.
  - §5.3 Ventana: menú de macOS propio y traducido; Windows sin menú.
  - §6 «Idioma»: elección, cambio en caliente, `BARRENDERO_LANG` / `?lang=` como idioma del sistema, textos del menú en Rust como excepción; quitar «El menú de la app que crea Tauri sigue en inglés hasta 3.5».
- `docs/03-planificacion.md`: fila 3.5 (Ajustes mínima incluida, tamaño S → S-M), el orden del punto 26 (3.5 adelantado a 3.4 y 3.6 por decisión del usuario), quitar «queda por planificar una pantalla de Ajustes» y anotar que 4.4, 3.7, RF-EXP-1 y RF-SCN-9 añaden secciones; al archivar, la entrada de §5.
- `docs/04-diseno-ui.md`: fila «Ajustes» de la tabla de estados (general · idioma · no se pudo guardar · Windows), el engranaje en las cabeceras de Unidades y del Explorador, inventario (uso de `Dialog`, `RadioGroup` con `lang` si cambia, `IconButton`), glosario §2.9 con los textos de Ajustes y del menú de macOS, accesibilidad del diálogo; quitar «Ajustes» de lo pendiente del estado del canvas.
- `docs/design-hifi/`: mesas 06–06.4, 01.12 y 3.81, sección «Ajustes · estados» del README y versión del canvas.
- `AGENTS.md` y `README.md`: `BARRENDERO_LANG` y `?lang=` simulan el idioma del sistema; `&langSaveFail`; el fichero `settings.json` y cómo borrarlo para volver al estado inicial; textos del menú de macOS en Rust.
- `openspec/config.yaml`: añadir `app-settings` a la lista de capacidades.
