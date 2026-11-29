# Tasks

## 1. Comprobaciones con Claude Code real

- [x] 1.1 Spike a mano (D1, riesgos) en el Mac con Claude Code ≥ 2.1.332, con un resumen sintético y Haiku. Confirmar:
  - que `--setting-sources ""` (u otra forma) evita que se cuele el idioma de Claude Code: Claude Code en español y petición `language: en` → respuesta en inglés;
  - que `--tools ""` deja sin herramientas y `--disable-slash-commands` no rompe nada;
  - que `--no-session-persistence` no deja la consulta en `claude --resume`;
  - que sin `ANTHROPIC_API_KEY` en el entorno se usa la suscripción;
  - qué devuelve un límite de uso (`api_error_status`, `terminal_reason`) y una salida que no cumple el esquema.

  Grabar cada salida (sin correo ni organización) en `crates/barrendero-core/tests/fixtures/ai/` y anotar en el design lo que cambie de D1/D3.
- [x] 1.2 El mismo spike en el PC con Windows (Windows 11) por SSH: dónde deja Claude Code su instalador nativo y npm (`claude.exe` / `claude.cmd`), `claude auth status --json`, y que cerrar el árbol del proceso para la consulta. Completar las rutas de D2 y anotar las diferencias en el design.

  - *Hecho en parte (2026-11-28)*: Claude Code 2.1.220 nativo en `%USERPROFILE%\.local\bin\claude.exe`, en el `PATH` de usuario; las opciones de D1 existen; `auth status` sin coste. La sesión del PC con Windows está caducada («OAuth session expired»), lo que reveló que `auth status` puede decir `loggedIn: true` igualmente (anotado en D3 y en el design). **Falta** comprobar el cierre del árbol del proceso con una consulta real: necesita iniciar sesión de nuevo en el PC con Windows (`claude`, luego `/login`).
  - *Hecho (2026-11-28)*: con la sesión iniciada de nuevo, Ctrl+C durante `ai-explain` (el mismo `run_claude` que la app) cerró `claude.exe` y su `conhost.exe` en 176 ms; a los 2 s no quedaba ninguno. Abrir `claude` en modo interactivo no avisa de una sesión caducada hasta enviar un mensaje.

## 2. Canvas

- [x] 2.1 Mesas de D11 en el canvas: sección «Inteligencia Artificial» de Ajustes en `Main` (06.5–06.7) y página «IA» con 08–08.6 en `Explorer` (envoltorios nuevos y entradas en `canvas.json`). `AiRecommendation`, la línea de la tarjeta y el diálogo en los dos temas, todo con tokens existentes. Si hace falta un color nuevo, anotarlo como token previsto en el design.
- [x] 2.2 Exportar 06.5–06.7 y 08–08.6, reexportar 06–06.4 (puerto libre y `curl` antes) y añadir la sección «Inteligencia Artificial» a `docs/design-hifi/README.md` con la versión del canvas. **Validación del usuario antes de seguir**; anotar en el design lo que cambie.

  - *Exportado (canvas versión 50)*: 06.5–06.7 y 08–08.6 nuevas; 06–06.4 y 07.9 reexportadas; controles 01, 01.8 y 3.87 idénticos byte a byte; sección «Inteligencia Artificial» en el README. Validado por el usuario (2026-11-28) con dos cambios: «Inteligencia Artificial» como título de la sección y Ajustes a 720 px de ancho (`size.dialog.lg`, también para el diálogo del informe); reexportadas 06–06.7, 07.9 y 08–08.6.

## 3. Núcleo: ajustes y resumen

- [x] 3.1 `settings.rs` (D9): `AiModel` (specta) y `ai { enabled, model }` con lectura tolerante. Verificar con `cargo test`:
  - ida y vuelta;
  - un fichero de 3.6 sin `ai` → desactivada y Opus, conservando idioma y apariencia;
  - `model: "gpt"` → Opus conservando lo demás;
  - guardar la IA no pierde el idioma ni la apariencia.
- [x] 3.2 `ai::digest` (D4) con `Budget::FOLDER`, con pruebas sobre árboles sintéticos:
  - topes de profundidad, hijos y entradas, con el resto sumado en `rest`;
  - reparto en anchura (un hijo enorme no se come el presupuesto);
  - `~` en macOS y en Windows (y otra carpeta de usuario sin tocar);
  - protegidas y sin permiso marcadas;
  - ficheros grandes y extensiones del foco;
  - nada de contenido: el `Digest` no tiene campos de contenido; la prueba recorre el JSON.
- [x] 3.3 `bench`: `barrendero-cli bench ai-digest` sobre 5 M de nodos y una carpeta de 1 M de hijos, < 50 ms. Anotar la medida en `docs/02-arquitectura.md`.
  - *Hecho*: `bench ai-digest` en el MacBook: 0,34 ms (raíz) · 0,07 ms (media profundidad) · 1,29 ms (carpeta de 1 M de hijos). La primera versión daba 68 y 194 ms por `Tree::node` (recorre los hijos) y por apilar todos los hijos en el recorrido de ficheros: `Tree::counts` nuevo (O(1)), recorrido que solo apila lo que cabe en `walk_nodes` (100 000) y montículo de los 20 ficheros mayores. «Otros ficheros» va en el resumen como `otherFilesBytes` (sin el número de ficheros, que obligaría a recorrer los hijos). Anotado en `docs/02-arquitectura.md` §7.

## 4. Núcleo: consulta, respuesta y almacén

- [x] 4.1 `ai::command_args`, `ai/prompt.rs` y `ai/schema.rs` (D1, D5): argumentos como lista, prompt con `PROMPT_VERSION` y esquema JSON con `additionalProperties: false`. Verificar con pruebas que:
  - el esquema es JSON válido y coincide con el tipo de Rust (una prueba genera un informe de ejemplo y lo valida);
  - no hay `ANTHROPIC_API_KEY` en el entorno propuesto.
- [x] 4.2 `ai::parse` y `ai::classify` (D3) con las salidas grabadas en 1.1–1.2: éxito, sin sesión (con `auth status` falso), límite de uso, otro error del servicio, sin `structured_output`, esquema roto, JSON truncado. Leer `auth status` sin quedarse con correo ni organización (la prueba lo comprueba). Pasa `cargo test`.
- [x] 4.3 `ai::reconcile` (D6), con pruebas:
  - ruta inexistente o fuera del foco → descartada y contada;
  - **ruta protegida con `delete` → `review` con `protected`** (prueba de seguridad);
  - `bytes` del árbol, no del modelo;
  - `~` en los dos SO.
- [x] 4.4 `ai::locate` (D2), puro, con un sistema de ficheros y un entorno falsos: orden de búsqueda en macOS y en Windows, shell de inicio de sesión con salida basura y con plazo agotado, binario no ejecutable. Pasa `cargo test`.
- [x] 4.5 `ai::ReportStore` (D7) con `tempfile`:
  - guardar y leer;
  - un informe nuevo sustituye al anterior;
  - otra clave de volumen no ve los informes;
  - fichero dañado y otra `version` → ignorados;
  - escritura atómica;
  - `list` solo devuelve carpetas que existen en el árbol.
- [x] 4.6 `cargo clippy -D warnings` y `cargo test -p barrendero-core` pasan.

## 5. Capa de app y CLI

- [x] 5.1 `src-tauri/src/ai.rs` (D1, D3):
  - `AiState` con una consulta a la vez;
  - lanzar `claude -p` en un hilo con la carpeta temporal, sin `ANTHROPIC_API_KEY`, el resumen por la entrada estándar y `AiProgress` por el canal;
  - plazo de 180 s, y cancelar matando el árbol del proceso;
  - `get_ai_status` con caché y `refresh`.

  Verificar con pruebas en Rust con un `claude` falso (un script de prueba en `tempfile` que imprime una salida grabada, duerme o falla): éxito, cancelar a mitad (el proceso termina y no se guarda nada), plazo agotado, `busy`, `disabled`.
- [x] 5.2 Comandos de D8 (`get_ai_settings`, `set_ai_enabled`, `set_ai_model`, `get_ai_status`, `explain_folder`, `cancel_ai`, `list_ai_reports`, `get_ai_report`, `get_ai_report_digest`), registrados en `specta_builder`. `pnpm bindings` y versionar `bindings.ts`. Pasa `bindings_are_up_to_date`.
- [x] 5.3 CLI (D12): `ai-digest <ruta> [--json]`, `ai-status` y `ai-explain <ruta> [--model]`. Verificar con una prueba de `ai-digest` sobre una carpeta temporal (sin red); `ai-explain` y `ai-status` a mano.
  - *Hecho*: `ai-status` en el Mac: `Ready { version: "2.1.332", subscription: Some("max") }`. `ai-explain ui/node_modules --model haiku` (con `--lang es` y `en`): 15 s, 6 recomendaciones en el idioma pedido, rutas con `~`. La CLI canonicaliza la ruta antes de analizar: con una relativa, las reglas de protegidas veían todo protegido. Prueba de integración `crates/barrendero-cli/tests/ai.rs` (`ai-digest --json` sin contenido de ficheros).

## 6. UI

- [x] 6.1 Componente `AiRecommendation` (D10) en `ui/src/lib/components/`, presentacional y sin casilla, en `/catalog` (con protegida, cada acción, ruta larga y los dos temas). Verificar con pruebas en `ui/e2e/components.dev.test.ts` (nombre accesible, foco, recorte por el centro), `no-hardcoded-values.test.ts` y `no-literal-text.test.ts`.
- [x] 6.2 IPC en `ui/src/lib/ipc` (`Backend`, `tauri.ts`, `mock.ts`) con el mock de D12 (`?ai=`, `&aiFail=`, `&aiDelay=`, `&aiReports`, `barrendero.settings.ai`) y fixtures en `ui/fixtures/ai/` para macOS y Windows. Pruebas en `mock.test.ts`.
- [x] 6.3 Textos en `es.ts` y `en.ts`: sección IA, estados de Claude Code, menú, diálogo, acciones, errores con instrucciones por SO, desfase e idioma del informe. Glosario de `04-diseno-ui.md` §2.9 al día. Compila con los dos diccionarios y pasa `no-literal-text.test.ts`.
- [x] 6.4 Token `size.dialog.lg` (720 px) en `tokens.json` → `pnpm tokens` → `/catalog` y `Dialog` con `size="lg"`. `SettingsDialog.svelte` (D9) con `size="lg"` y la sección «Inteligencia Artificial» con «Usar Claude», estado, «Comprobar de nuevo» y modelo; aviso único de no guardado. Lógica pura del estado en `ui/src/lib/ai/` con pruebas en vitest.
- [x] 6.5 Explorador (D10): «¿Qué es esto?» en `menu.ts` (carpetas con la IA activada; deshabilitada con otra consulta); `AiReportDialog.svelte` con preguntando, informe, desfase, idioma, «Ver lo que se envió», errores y foco/Esc; línea de la tarjeta con `list_ai_reports`; pulsar una recomendación lleva el foco a la carpeta. Lógica pura (desfase, elección de la vista del diálogo, orden) en `ui/src/lib/ai/` con pruebas en vitest, también la de que el informe no toca «Para borrar».
- [x] 6.6 `ui/e2e/ai.test.ts`, cubriendo los escenarios de `ai-explain`, `app-settings` y `folder-explorer`:
  - sin la IA, el menú no ofrece «¿Qué es esto?»;
  - activarla con `?ai=ready|notLoggedIn|notInstalled` (capturas 06.5–06.7);
  - menú con la entrada (08);
  - preguntando y cancelar, con el informe anterior intacto (08.1);
  - informe con protegida y sin borrar nada (08.2);
  - guardado y desfasado desde la tarjeta tras recargar (08.3);
  - «Ver lo que se envió» (08.4);
  - errores `notLoggedIn` (macOS, 08.5) y `notInstalled` (Windows, 08.6);
  - `&aiFail=once` y «Reintentar»;
  - una segunda consulta deshabilitada;
  - teclado: menú, diálogo y línea de la tarjeta.

  Más el inglés en `ui/e2e/i18n.test.ts` y el tema claro en `ui/e2e/theme.test.ts`. Capturas de Ajustes 06–06.4 regeneradas y comparadas con las mesas. Pasa `pnpm test:e2e`.

## 7. Documentación

- [x] 7.1 `docs/01-funcional.md`: §4.9 con RF-AI-1..4 reescritos, RF-AI-5 anunciado para 4.4b, RF-SET-5, RNF-6, decisión 25 de §7 (Claude Code y no la API ni Ollama, por las condiciones de Anthropic) y la sección «Inteligencia Artificial» en la decisión 23.
- [x] 7.2 `docs/02-arquitectura.md`: ADR-6, §3, §4 nuevo `ai`, §4.10 con `ai`, §5.1 con los comandos de D8 (fuera `explain_node`), riesgos y pruebas.
- [x] 7.3 `docs/03-planificacion.md`: 4.4 dividido en 4.4a y 4.4b, con tamaños y dependencias; punto 26 con 4.4a adelantado a 4.3; árbol de specs con `ai-explain`.
- [x] 7.4 `docs/04-diseno-ui.md`: `AiRecommendation`, el icono de ayuda con la badge «IA» (no `sparkles`, D11), estados de Ajustes › Inteligencia Artificial y del diálogo en §3, glosario §2.9 y §4 con la página «IA».
- [x] 7.5 `docs/design-hifi/`: comprobar que 06–06.7 y 08–08.6 coinciden con lo implementado; reexportar las que cambien.
- [x] 7.6 `AGENTS.md` y `README.md`: parámetros del mock, `barrendero.settings.ai`, órdenes `ai-digest`, `ai-status` y `ai-explain`, versión mínima de Claude Code y cómo probarlo con Claude Code real.
- [x] 7.7 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones.
  - *Hecho*: revisados 01 (§4.9, RF-SET-5, RNF-6, decisiones 23 y 25), 02 (ADR-6, §3 con `lib/ai` y `ai.rs`, §4.9 reescrito, §4.10, §5.1, §7 con bench y pruebas, §9), 03 (4.4a y 4.4b, punto 30), 04 (componentes, estados de Ajustes y del Explorador, glosario, estado del canvas), `design-hifi/` (versión 50, cabecera del informe alineada con la app) y `AGENTS.md` / `README.md`. Las desviaciones están en «Cambios al implementar» del design.

## 8. Comprobación final

- [x] 8.1 `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan en el Mac.
  - *Hecho (2026-11-28)*: `pnpm lint` limpio; `pnpm test` con 109 pruebas de la app, 365 del núcleo, las de la CLI y 753 de vitest; `pnpm test:e2e` con 385. Capturas regeneradas: las de Ajustes (más ancho y con la sección nueva) y las del catálogo (la tarjeta de `AiRecommendation` y el botón «Ghost accent» recolocan la rejilla: diferencias de 1 px y de suavizado, revisadas).
- [x] 8.2 Comprobación manual en macOS (`pnpm tauri dev` y `.dmg` abierto desde Finder):
  - Claude Code encontrado sin el `PATH` de la terminal;
  - estado con y sin sesión (`claude auth logout` en una cuenta de prueba, o `CLAUDE_CONFIG_DIR` vacío);
  - «¿Qué es esto?» con Opus y con Haiku sobre `~/Library/Developer`;
  - cancelar;
  - informe guardado tras reiniciar y abrir el análisis guardado;
  - desfase tras borrar algo de la carpeta;
  - Claude Code en otro idioma que la app;
  - `claude --resume` sin rastro;
  - VoiceOver en Ajustes › Inteligencia Artificial y en el diálogo.

  - *Hecho (2026-11-28)*: validado por el usuario con el `.dmg` de `pnpm release` (`dist/release/0.1.0`, 7759035+dirty) abierto desde Finder.
- [x] 8.3 Comprobación manual en Windows 11: `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas. Con la app de depuración:
  - Claude Code encontrado (instalador nativo y npm);
  - sin instalar (renombrado temporalmente) → instrucciones de Windows;
  - una consulta real;
  - cancelar sin dejar `node` vivo (Administrador de tareas / `Get-Process`);
  - informe guardado tras reiniciar;
  - escalado al 150 % y Narrador.

  - *En parte (2026-11-28)*: `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan en el PC con Windows con las 35 capturas `-win32` regeneradas (12 nuevas de la IA; las demás, las mismas que cambiaron en el Mac por el diálogo de Ajustes más ancho). Arreglados por el camino: `set_program` solo para las pruebas de Unix (clippy en Windows) y la CLI usa `std::path::absolute` en vez de `canonicalize`, que en Windows añadía `\\?\`. Desde el escritorio: Claude Code 2.1.332 nativo encontrado, estado `Ready` (Max), consulta real con Haiku en 10 s en español, sesión caducada → `notLoggedIn` con el mensaje de Claude Code, y cancelar sin procesos vivos (ver 1.2). **Falta**, con la app de depuración: instrucciones sin Claude Code, informe guardado tras reiniciar, escalado al 150 % y Narrador; y la instalación por npm (`claude.cmd`), que PC con Windows no tiene.
  - *Hecho (2026-11-28)*: validado por el usuario con el instalador de `pnpm release` (`dist\release\0.1.0`, e758e49) en el PC con Windows. La instalación por npm (`claude.cmd`) queda sin probar en Windows: el PC con Windows solo tiene el instalador nativo.
- [x] 8.4 `openspec validate add-ai-folder-explain --strict`.
