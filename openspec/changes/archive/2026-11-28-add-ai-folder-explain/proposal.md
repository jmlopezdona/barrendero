# Proposal

## Why

El icicle dice cuánto ocupa una carpeta, pero no qué es ni si se puede tocar: `com.apple.dt.Xcode`, `Packages`, `.gradle` o `WinSxS` no dicen nada a quien no los conoce, y las reglas fijas de Sugerencias solo cubren unos casos. RF-AI-1..3 preveían una explicación opcional con la API de Claude (clave del usuario) u Ollama. El usuario la ha redefinido (2026-11-28): la IA solo funciona con la **suscripción de Claude Code** del usuario y se le pide también **cómo ahorrar espacio**, con la respuesta **guardada** para volver a verla.

Las condiciones de Anthropic no permiten que una app recoja, guarde ni use el token de una suscripción de Claude (https://code.claude.com/docs/en/legal-and-compliance.md). Sí permiten que el usuario inicie sesión en el **Claude Code sin modificar** con su propia suscripción. Por eso Barrendero no pide ningún token: lanza el Claude Code que el usuario ya tiene instalado, en modo no interactivo (`claude -p`), sin herramientas y con un esquema de salida. Es la vía que documenta Anthropic para lenguajes sin Agent SDK, como Rust. Es el change 4.4 del punto 26 de `docs/03-planificacion.md` §5, dividido en dos: este (4.4a) y 4.4b `add-ai-drive-analysis`.

## What Changes

- **Ajustes › Inteligencia Artificial** (sección nueva):
  - Interruptor «Usar Claude» (desactivado por defecto).
  - Estado de Claude Code: encontrado, con su versión y si hay sesión iniciada; o no encontrado, con cómo instalarlo. Se consulta sin gastar uso con `claude auth status`.
  - Modelo: «Fable», «Opus», «Sonnet» o «Haiku», con **Opus** por defecto.
  - Un texto que dice qué se envía y que nunca se envía el contenido de los ficheros.
  - No hay campo de token.
- **«¿Qué es esto?»** en el menú contextual de una carpeta (bloque del icicle, del treemap o fila), solo con la IA activada:
  - Envía a Claude un **resumen acotado** de la carpeta: nombres, tamaños, número de ficheros y carpetas, tipo, protegida o sin permiso, los ficheros más grandes y los bytes por extensión. Tiene un tope de profundidad, de hijos por carpeta y de entradas totales, y la carpeta personal va abreviada a `~`. Nunca contenido de ficheros.
  - Muestra un **informe**: qué es la carpeta y recomendaciones para ahorrar espacio. Cada recomendación lleva su carpeta, su tamaño, una acción y un grado de seguridad, que la UI traduce, y el motivo, en el idioma activo.
- **Diálogo del informe**:
  - «Preguntando a Claude…» con el tiempo transcurrido y «Cancelar» (cierra el proceso de Claude Code).
  - El informe, o el error traducido con instrucciones para resolverlo: Claude Code no instalado, sin sesión, límite de uso de la suscripción, respuesta no válida, tiempo agotado.
- **Informes guardados**:
  - El último informe de cada carpeta se guarda en el equipo, por volumen.
  - Se vuelve a ver desde la tarjeta de selección («Informe de Claude · hace 2 días») y desde «¿Qué es esto?», que abre el guardado con «Volver a preguntar».
  - El informe dice con qué modelo y sobre qué análisis se hizo, y si la carpeta ha cambiado de tamaño desde entonces.
- **Recomendaciones contrastadas con el árbol**: el backend descarta las rutas que no están en el análisis y marca las protegidas. **La IA nunca marca ni borra nada** (RF-AI-3). Marcar sigue siendo cosa del usuario, con el menú.
- **Privacidad**: sin la IA activada no se lanza Claude Code ni sale nada del equipo (RNF-6). El informe guarda el resumen que se envió, que se puede ver con «Ver lo que se envió». Claude Code se lanza sin guardar la conversación en el historial del usuario.
- **Desarrollo**: mock con `?ai=` (estados de Ajustes, informe, errores, lento) y la CLI `barrendero-cli ai-digest <ruta>` (el resumen que se enviaría, sin red) y `ai-explain <ruta>` (la llamada real, a mano).
- **BREAKING (de requisitos)**: RF-AI-1 deja de ofrecer la API de Claude con clave y Ollama. Solo queda Claude Code con la suscripción del usuario.

## Capabilities

### New Capabilities

- `ai-explain`: el análisis con Claude a través del Claude Code del usuario: activación, modelo, resumen acotado que se envía, informe estructurado, errores, cancelación e informes guardados. 4.4b le añadirá el análisis de toda la unidad.

### Modified Capabilities

- `app-settings`: se modifica «Estructura de Ajustes» (sección «Inteligencia Artificial» tras «General») y se añade el requisito «Ajustes de la IA».
- `folder-explorer`: se modifica «Menú contextual» («¿Qué es esto?» en las carpetas con la IA activada) y se añade «Informe guardado en la tarjeta de selección».

## Impact

- **Requisitos**:
  - Se reescriben RF-AI-1 (Claude Code con la suscripción del usuario, modelo, por defecto Opus), RF-AI-2 (resumen acotado, nunca contenido) y RF-AI-3 (informe con recomendaciones, nunca marca ni borra).
  - Nuevos: RF-AI-4 (informes guardados) y RF-SET-5 (Ajustes › Inteligencia Artificial).
  - Se mantienen RF-EXP-9 («¿Qué es esto?» en el menú), RNF-6 (solo sale algo con la IA activada) y RNF-9 (los dos idiomas).
  - RF-AI-5 (toda la unidad) queda para 4.4b.
- **Hito y dependencias**: hito 4, change 4.4a.
  - Depende de 1.5 `add-folder-panel` (menú contextual y tarjeta), 2.1 `add-protected-paths`, 3.3 `add-scan-cache` (clave del volumen) y 3.5 `add-language-setting` (Ajustes y `settings.json`), todos archivados.
  - No depende de 4.3 `add-ntfs-fast-scan`, que el orden del punto 26 ponía antes: se adelanta por decisión del usuario.
  - Tamaño **M-L** (unas tres sesiones: canvas y validación, núcleo y capa de app, UI y capturas).
- **Código**:
  - `crates/barrendero-core/src/ai/`: resumen acotado, prompt, esquema del informe, contraste con el árbol, almacén de informes y clasificación de errores, todo puro y con pruebas.
  - `crates/barrendero-core/src/settings.rs`: `ai.enabled` y `ai.model`.
  - `src-tauri/src/ai.rs`: buscar el binario, lanzar `claude -p` aislado, cancelar, `claude auth status` y comandos.
  - `ui/src/routes/SettingsDialog.svelte` y `ui/src/routes/explore/…`: menú, tarjeta y diálogo del informe.
  - Componentes nuevos en `ui/src/lib/components/` (informe y recomendación) con su entrada en `/catalog`.
  - `es.ts` / `en.ts`, `ui/src/lib/ipc/mock` y fixtures, y `bindings.ts` (generado).
  - `crates/barrendero-cli` (`ai-digest`, `ai-explain`).
- **Dependencias nuevas**: ninguna en Rust ni en la UI.
  - En tiempo de ejecución, opcional: Claude Code instalado y con sesión iniciada en el equipo del usuario.
  - No se empaqueta ni se instala desde Barrendero.
- **Capturas**:
  - Ajustes con la sección IA (06.5–06.7).
  - Página «IA» del canvas (08–08.6).
  - Las de Ajustes 06–06.4 cambian por la sección nueva.
- **Docs**:
  - `01-funcional.md`: RF-AI-*, RF-SET-5, decisión 25 de §7, decisión 23.
  - `02-arquitectura.md`: ADR-6, módulo `ai`, comandos, §4.10 y almacén de informes.
  - `03-planificacion.md`: 4.4 dividido en 4.4a y 4.4b.
  - `04-diseno-ui.md`: componentes, estados, glosario.
  - `design-hifi/`, `AGENTS.md` y `README.md`: `?ai=` y la CLI.

## Fuera de alcance

- El análisis de toda la unidad que complementa las reglas de Sugerencias: 4.4b `add-ai-drive-analysis`.
- La API de Claude con clave de Console, Ollama u otros proveedores.
- Pedir, guardar o reenviar el token de la suscripción (`claude setup-token`).
- Instalar o actualizar Claude Code desde Barrendero, o iniciar sesión por el usuario: solo se le dan instrucciones.
- Conversar con Claude o hacerle preguntas de seguimiento sobre un informe.
- Que la IA marque, borre o seleccione nada, o que una recomendación se convierta en sugerencia de las reglas.
- Historial de informes: se guarda solo el último de cada carpeta.
- Enviar el contenido de ficheros, metadatos de fechas o nombres de más allá del tope del resumen.
- Mostrar el coste o el uso consumido de la suscripción.
- Indicar a mano la ruta de Claude Code: se busca en los lugares de sus instaladores y en el `PATH` del usuario (en macOS, el de su shell de inicio de sesión).
