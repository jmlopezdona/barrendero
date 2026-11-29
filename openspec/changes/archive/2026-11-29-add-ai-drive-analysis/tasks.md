# Tasks

## 1. Canvas

- [x] 1.1 Mesas 04.9–04.14 de D8 en la fuente `Sugerencias` (página «IA», envoltorios nuevos y entradas en `canvas.json`), en los dos temas y con tokens existentes. Decidir si las tarjetas de Claude son `SuggestionCard` con `source: "claude"` o un componente propio (D7) y anotarlo en el design.
- [x] 1.2 Exportar 04.9–04.14 a `docs/design-hifi/` (puerto libre y `curl` antes) y comprobar que 04–04.8 no cambian. Añadir su sección en `docs/design-hifi/README.md` con la versión del canvas. **Validación del usuario antes de seguir**; anotar en el design lo que cambie.

## 2. Núcleo

- [x] 2.1 `Budget::DRIVE` y los campos de la unidad del `Digest` (D1: `driveFree`, `trashBytes`, `ruleSuggestions`), con pruebas sobre árboles sintéticos:
  - topes y reparto en anchura desde la raíz;
  - `~` en macOS y Windows;
  - `trashBytes: null` sin acceso;
  - las sugerencias de las reglas tomadas de la misma función que `get_suggestions`.
- [x] 2.2 `bench ai-digest --drive` sobre 5 M de nodos, < 100 ms. Anotar la medida en `docs/02-arquitectura.md`.
- [x] 2.3 Mensaje `analyzeDrive`, párrafo del prompt (`PROMPT_VERSION` + 1) y esquema `DriveReport` (D2). Verificar con pruebas que el esquema es JSON válido y coincide con el tipo de Rust, y que `parse` / `classify` funcionan con una salida grabada de unidad (grabarla a mano con Haiku en `tests/fixtures/ai/`, sin correo ni organización).
- [x] 2.4 `ai::drop_rule_overlaps` (D3), con pruebas:
  - igual, dentro y que contiene sobre todo una sugerencia → descartadas y contadas;
  - que contiene una sugerencia pequeña → conservada;
  - recontraste tras borrar un nodo.
- [x] 2.5 `ReportStore` con `drive.json` (D4) y `tempfile`:
  - guardar, leer y sustituir;
  - otra clave de volumen;
  - fichero dañado;
  - desfase con `usedAtAsk` frente al usado de ahora (umbrales del 5 % y 10 GB).
- [x] 2.6 `cargo clippy -D warnings` y `cargo test -p barrendero-core` pasan.

## 3. Capa de app y CLI

- [x] 3.1 `analyze_drive`, `get_drive_report` y `get_drive_report_digest` (D5) en `src-tauri/src/ai.rs`:
  - plazo de 300 s;
  - exclusión mutua con `explain_folder`;
  - cancelación al cerrar el análisis del disco.

  Verificar con pruebas en Rust con el `claude` falso de 4.4a: éxito, `busy` cruzado con `explain_folder`, cancelar, cerrar el análisis a mitad sin guardar nada. Registrar en `specta_builder`, `pnpm bindings` y versionar `bindings.ts`; pasa `bindings_are_up_to_date`.
- [x] 3.2 CLI: `ai-digest <ruta> --drive [--json]` con una prueba sobre una carpeta temporal (sin red), y `ai-explain <ruta> --drive` a mano.

## 4. UI

- [x] 4.1 `SuggestionCard` con `source: "claude"` (o el componente que decida 1.1) en `/catalog`: con casilla, `blocked` por protegida y por `keep` / `move`, ruta larga y los dos temas. Verificar con pruebas en `ui/e2e/components.dev.test.ts` y que pasan `no-hardcoded-values.test.ts` y `no-literal-text.test.ts`.
- [x] 4.2 IPC y mock (D9): `analyzeDrive`, `getDriveReport` y `getDriveReportDigest` en `Backend`, `tauri.ts` y `mock.ts`; `&aiDrive=saved|stale`; fixtures `ui/fixtures/ai/drive-macos.json` y `drive-windows.json` con una recomendación repetida y una inventada. Verificar con pruebas en `mock.test.ts`.
- [x] 4.3 Textos en `es.ts` y `en.ts`: sección, estados, descartados, desfase de unidad, «incluye N de Claude» y la fila de la confirmación. Glosario §2.9 al día. Compila con los dos diccionarios y pasa `no-literal-text.test.ts`.
- [x] 4.4 Selección y resumen (D7) en `ui/src/lib/suggest/`: claves `claude:<node>`, nunca preseleccionadas ni con «Solo las seguras», salida al desaparecer del informe, resumen con las dos clases. Verificar con pruebas en vitest, también la de que «Solo las seguras» no selecciona ninguna de Claude.
- [x] 4.5 Store `ui/src/lib/ai/drive.svelte.ts` (D6): el análisis sigue al salir de la pantalla y se cancela al cerrar el análisis del disco. Verificar con pruebas de la lógica pura en vitest.
- [x] 4.6 `Suggestions.svelte` (D6, D7): sección con sus estados, «Ver lo que se envió», confirmación con las filas de Claude y recontraste tras borrar.
- [x] 4.7 `ui/e2e/ai-drive.test.ts`, cubriendo los escenarios de `ai-explain` y `cleanup-suggestions` de este change:
  - sin la IA, la pantalla es como antes (04 sin cambios);
  - sin informe (04.9);
  - analizando y seleccionar una regla a la vez (04.10);
  - informe con una seleccionada a mano y el resumen (04.11);
  - «Solo las seguras» no la selecciona;
  - desfasado con descartados (04.12);
  - confirmación con una de Claude (04.13) y borrado con «Deshacer»;
  - error sin sesión en Windows (04.14);
  - cancelar conservando el informe anterior;
  - volver al Explorador y regresar con el análisis en curso;
  - «¿Qué es esto?» deshabilitado mientras corre;
  - teclado en la sección.

  Más el inglés en `i18n.test.ts` y el tema claro en `theme.test.ts`. Pasa `pnpm test:e2e`, y las capturas 04–04.8 no cambian.

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RF-AI-5, RF-SUG-1..3 con la sección de Claude, RF-AI-4 con el informe por unidad y la decisión 26 de §7.
- [x] 5.2 `docs/02-arquitectura.md`: §4 `ai` (`Budget::DRIVE`, `drop_rule_overlaps`, `drive.json`) y §5.1 con los tres comandos.
- [x] 5.3 `docs/03-planificacion.md`: fila 4.4b con el alcance real y el tamaño.
- [x] 5.4 `docs/04-diseno-ui.md`: estados de Sugerencias en §3, `SuggestionCard` (o el componente nuevo) en §2 y glosario §2.9.
- [x] 5.5 `docs/design-hifi/`: comprobar que 04.9–04.14 coinciden con lo implementado; reexportar las que cambien.
- [x] 5.6 `AGENTS.md` y `README.md`: `&aiDrive=` y las órdenes `--drive`.
- [x] 5.7 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones.

## 6. Comprobación final

- [x] 6.1 `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan en el Mac.
- [ ] 6.2 Comprobación manual en macOS (`pnpm tauri dev` y `.dmg`) con «Macintosh HD» y Claude Code real:
  - analizar la unidad con Opus y con Haiku;
  - comprobar que ninguna recomendación repite una regla;
  - seleccionar una a mano y borrarla a la Papelera (dentro de una carpeta de prueba creada para ello) y deshacer;
  - informe guardado tras reiniciar;
  - desfase tras liberar espacio;
  - cancelar;
  - VoiceOver en la sección.

  Anotar en el design si los topes de `Budget::DRIVE` necesitan ajuste.

  - *Pendiente al archivar (2026-11-29, decisión del usuario)*: sin hacer. Instalador para hacerla: `dist/release/0.1.0/Barrendero_0.1.0_macos_universal.dmg` (generado con este código antes del commit f6f3fa6). Tras instalarlo hay que quitar y volver a añadir Barrendero en «Acceso total al disco».
- [ ] 6.3 Comprobación manual en Windows 11: `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas. Con la app de depuración sobre `C:\`:
  - análisis real;
  - recomendaciones con rutas `\` y `~`;
  - sin sesión → instrucciones de Windows;
  - cancelar sin dejar `node` vivo;
  - informe guardado;
  - escalado al 150 % y Narrador.

  - *En parte (2026-11-29)*: `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan en el PC con Windows (f6f3fa6) con las 11 capturas `-win32` nuevas o cambiadas: 04-9 a 04-14, `claude-suggestions-en`, `theme-claude-suggestions`, `suggestion-claude-parts`, `catalog-dev` y `components-dev`. Arreglado por el camino: la prueba del mock que daba por hecho que Node corre en inglés (el PC con Windows lo corre en español). Desde el escritorio, con la CLI y Claude Code 2.1.332 nativo (Max):
    - `ai-digest C:\ --drive`: 800 entradas, 251 KB, con las 5 reglas que aplican;
    - `ai-explain C:\ --drive --model haiku`: 15 recomendaciones en 80 s, con rutas `~\…` y `C:\ps5\pkg`; ninguna repite una regla y `pagefile.sys` queda fuera;
    - con `CLAUDE_CONFIG_DIR` vacío: `NotLoggedIn`;
    - Ctrl+C mientras Claude responde: la CLI sale en 126 ms y no queda vivo ni `claude.exe` ni su `conhost.exe`.

    Instalador para la comprobación con la interfaz: `dist\release\0.1.0\Barrendero_0.1.0_windows_x64-setup.exe` (f6f3fa6+dirty, solo capturas y una prueba). Con ese instalador, el usuario generó el análisis desde Sugerencias y el informe seguía al cerrar y abrir la app (2026-11-29). *Pendiente al archivar (2026-11-29, decisión del usuario)*: el escalado al 150 % y el Narrador.
- [x] 6.4 `openspec validate add-ai-drive-analysis --strict`.
