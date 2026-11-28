# Design

## Context

- **Lo que deja 4.4a** (`add-ai-folder-explain`, del que depende):
  - `barrendero-core::ai` con `digest` y `Budget`, `command_args`, prompt, esquema, `parse`, `classify`, `reconcile` y `ReportStore`.
  - `src-tauri/src/ai.rs` con `AiState` (una consulta a la vez), el lanzamiento aislado de `claude -p`, la cancelación y `AiError`.
  - Ajustes › Inteligencia Artificial, `AiRecommendation`, los textos de errores con instrucciones, y el mock `?ai=` / `&aiFail=` / `&aiDelay=`.
- **Sugerencias** (4.1a–4.1c):
  - `get_suggestions(scan_id)` devuelve `SuggestionList` con `rule`, `group`, `safety`, `nodes`, `bytes`, `excluded` y `generation`.
  - `Suggestions.svelte` agrupa por `group`, tiene selección propia por regla (`ui/src/lib/suggest/`), `SelectionSummary`, la confirmación de RF-DEL-3 con `delete_nodes` y la tarjeta de la Papelera (`get_trash_info`).
  - `SuggestionCard` admite `blocked` y `excluded`.
- **Unidad**: `TreeSummary` (bytes de la raíz), `list_drives` (espacio libre y usado de ahora), `get_trash_info` y `get_scan_drift` (3.4: usado esperado frente al de ahora).

## Goals / Non-Goals

**Goals:**

- Reutilizar todo lo de 4.4a: solo cambian el presupuesto del resumen, el mensaje, el esquema y dónde se muestra.
- Las sugerencias de Claude conviven con las de las reglas en la misma selección, resumen y confirmación, sin que la IA seleccione nada.
- Ninguna recomendación repite lo que ya sugieren las reglas.

**Non-Goals:**

- Mezclar las sugerencias de Claude dentro de los grupos de las reglas: van en su sección.
- Cambiar `rules/suggestions.toml` a partir de lo que diga Claude.

## Decisions

### D1. Resumen de la unidad (`Budget::DRIVE`)

`ai::digest(tree, root, home, Budget::DRIVE)` con profundidad 6 desde la raíz, 12 hijos por carpeta, 800 entradas en total y reparto en anchura (como `Budget::FOLDER`).

Más profundidad y menos anchura que el de una carpeta: los consumidores escondidos de una unidad suelen estar hondos (`~/Library/Containers/<app>/Data/…`, `C:\Users\<u>\AppData\Local\<app>\…`), y los hermanos pequeños aportan poco.

`Digest` gana, solo en este modo:

- `driveFree` (de `list_drives` al preguntar);
- `trashBytes` (`null` si `noAccess` o `noTrash`);
- `ruleSuggestions: [{ rule, group, safety, paths (hasta 10, con ~), count, bytes }]`.

Las sugerencias de las reglas se toman de `get_suggestions` en el núcleo (la misma función pura), no de lo que tenga la UI. JSON de unos 60–90 KB en el peor caso. Prueba de rendimiento en `bench ai-digest --drive` (< 100 ms en 5 M de nodos).

### D2. Mensaje y esquema del informe de unidad

- **Mensaje**: `{ "task": "analyzeDrive", "language": "es", "digest": … }`.
- **Prompt**: el mismo prompt del sistema de 4.4a (`PROMPT_VERSION` sube), con un párrafo para `analyzeDrive`:
  - Explicar en qué se va el espacio.
  - Proponer hasta 15 recomendaciones de lo que **no** cubren `ruleSuggestions`.
  - Preferir carpetas concretas a sus padres.
  - No proponer la Papelera (tiene su tarjeta).
- **Esquema** `DriveReport { overview: string, recommendations: [mismos campos que FolderReport] (máx. 15) }`.
- **Plazo**: 300 s, frente a los 180 s de una carpeta.

### D3. Contraste con el árbol y con las reglas

`ai::reconcile` (4.4a) con el foco en la raíz, más un paso `ai::drop_rule_overlaps(recs, rule_suggestions, tree)`. Se descarta una recomendación si su nodo:

- es un nodo de una sugerencia de las reglas;
- está dentro de uno;
- **o contiene** uno y su tamaño viene sobre todo de él (> 50 %). Así no se recomienda «borrar `~/Library/Developer`» cuando las reglas ya sugieren DerivedData dentro.

Los descartes se cuentan aparte (`droppedNotInScan`, `droppedRuleOverlap`). En la UI son una sola línea («Se descartaron 3 recomendaciones: 2 ya las sugieren las reglas, 1 no estaba en el análisis»).

Pruebas: la recomendación dentro, igual o que contiene; una carpeta que contiene una sugerencia pequeña se conserva.

### D4. Informe guardado por unidad

- `ReportStore` gana `kind: "drive"`, en `<app_data_dir>/ai/<clave del volumen>/drive.json`, con el mismo formato que los de carpeta más `ruleSuggestions` enviadas, `usedAtAsk` (espacio usado de la unidad al preguntar) y `generationAtAsk`.
- **Desfase**: `|usado ahora − usedAtAsk|` > 5 % del usado o > 10 GB → aviso «La unidad ha cambiado desde el análisis de Claude (−80 GB)». El usado de ahora sale de `list_drives`, como `get_scan_drift`.
- Al abrirlo se vuelven a aplicar `reconcile` y `drop_rule_overlaps` con el árbol y las reglas de ahora: lo borrado desaparece, y si una regla nueva cubre algo, también.

### D5. IPC

| Comando | Argumentos | Devuelve |
|---|---|---|
| `analyze_drive` | `scan_id`, `on_progress: Channel<AiProgress>` | `DriveReportView { overview, recommendations: Recommendation[], model, createdAt, language, usedAtAsk, usedNow, droppedNotInScan, droppedRuleOverlap }`. Rechaza con `AiError` (4.4a) |
| `get_drive_report` | `scan_id` | `DriveReportView` o `null`, sin lanzar Claude Code |
| `get_drive_report_digest` | `scan_id` | el `Digest` guardado |

`cancel_ai` y `AiState` son los de 4.4a. Mientras corre `analyze_drive`, «¿Qué es esto?» del Explorador aparece deshabilitado con «Ya hay una consulta en curso», y al revés.

`Recommendation` gana `node` estable para la selección (ya lo tenía en 4.4a).

### D6. Sección «Sugerencias de Claude» en `Suggestions.svelte`

Posición: tras el último grupo de las reglas y antes de la tarjeta de la Papelera. Encabezado de sección (`h2`) «Sugerencias de Claude» con el icono `sparkles`. Estados:

| Estado | Contenido |
|---|---|
| IA desactivada, sin informe | la sección no aparece |
| sin informe | texto breve («Claude busca lo que las reglas no cubren, con tu Claude Code; se envían nombres y tamaños, nunca contenido») y botón «Analizar la unidad con Claude» |
| analizando | «Analizando la unidad con Claude (Opus)…», tiempo transcurrido, barra indeterminada, «Cancelar». El resto de la pantalla sigue usable |
| informe | visión general; línea «Claude Opus 5.5 · hace 3 horas · Ver lo que se envió · Volver a analizar con Claude»; aviso de desfase si toca; tarjetas; línea de descartados |
| informe sin recomendaciones | visión general y «Claude no ha encontrado nada más que liberar» |
| error | `Notice` con el título, las instrucciones y el detalle de 4.4a, y «Reintentar»; debajo, el informe anterior si lo había |

- **El análisis sigue al salir de la pantalla**: el canal y el estado viven en un store de la ruta del Explorador (`ui/src/lib/ai/drive.svelte.ts`), no en el componente.
- **«Ver lo que se envió»**: el mismo panel que en 4.4a, en un `Dialog`.

### D7. Tarjetas y selección

- **Tarjetas**: `SuggestionCard` con dos propiedades nuevas.
  - `source: "claude"`: el título es la carpeta (nombre corto) y debajo la ruta, la acción traducida y el motivo, en el sitio de la explicación de la regla.
  - Badge `safe` / `review`.
  - Con `action` `keep` / `move`, o protegida, se usa `blocked` (sin casilla), como las reglas sin nada que borrar de 4.1c.
  - Si el canvas pide una tarjeta propia, se hace un componente nuevo en `/catalog` y se anota aquí.
- **Selección** (`ui/src/lib/suggest/selection.ts`): la clave de las de Claude es `claude:<node>` (las de las reglas siguen siendo `rule:<id>`).
  - Al abrir la pantalla, y con «Solo las seguras», se seleccionan solo las `rule:*` seguras. **Nunca** las `claude:*`.
  - «Ninguna» las deselecciona todas.
  - La selección se conserva como hoy mientras el análisis esté abierto. Si un nodo deja de estar en el informe (borrado), sale de la selección.
- **Resumen**: `SelectionSummary` cuenta las dos: «5 de 11 sugerencias». Si hay alguna de Claude, el detalle dice cuántas son de Claude («incluye 1 de Claude»).
- **Confirmación** (RF-DEL-3):
  - Una fila por sugerencia de Claude con su carpeta y tamaño, con el icono `sparkles` delante del título para distinguirla.
  - `delete_nodes` recibe los nodos de las dos clases. La guarda de protegidas del backend rechaza la petición entera, como hoy.
  - Para `deleteContents`, los nodos son los hijos de la carpeta (igual que una regla con `contents`).
  - Tras borrar se vuelven a pedir las sugerencias y se recontrasta el informe (`get_drive_report`).

### D8. Canvas y mesas

Página «IA» (de 4.4a), fuente `Sugerencias`:

| # | Mesa |
|---|---|
| 04.9 | Sugerencias con la sección «Sugerencias de Claude» sin informe |
| 04.10 | Analizando la unidad con Claude (con una regla seleccionada) |
| 04.11 | Con informe: visión general, tres tarjetas (una protegida sin casilla), una seleccionada en el resumen |
| 04.12 | Informe desfasado con descartados |
| 04.13 | Confirmación con una sugerencia de Claude |
| 04.14 | Error sin sesión (Windows 11) |

**Validación del usuario antes de tocar la UI.** Las mesas 04–04.8 (sin IA) no cambian.

### D9. Mock y CLI

- **Mock**:
  - Con `?ai=ready`, «Analizar la unidad con Claude» devuelve el informe de `ui/fixtures/ai/drive-<so>.json` tras `&aiDelay`.
  - `&aiDrive=saved` arranca con ese informe guardado; `&aiDrive=stale`, desfasado.
  - `&aiFail=` vale también aquí.
  - Los fixtures incluyen una recomendación que repite una regla y una inventada, para que el mock pase por la misma lógica de descartes (portada a `ui/src/lib/ai/` solo para el mock y probada con los mismos casos).
- **CLI**: `barrendero-cli ai-digest <ruta> --drive [--json]` (sin red) y `ai-explain <ruta> --drive [--model]` (consulta real, a mano).

### Estados cubiertos (`docs/04-diseno-ui.md` §3)

Sugerencias: sección ausente (IA desactivada) / sin informe / analizando / informe / informe sin recomendaciones / informe desfasado / con descartados / error / informe con la IA desactivada; selección con una sugerencia de Claude; confirmación con una de Claude.

Capturas que implementa: `docs/design-hifi/04.9`–`04.14` (nuevas).

## Risks / Trade-offs

- **[Resumen poco representativo]**: con 800 entradas y 12 hijos por carpeta, un consumidor repartido en muchas carpetas pequeñas no aparece. Mitigación: extensiones y ficheros grandes globales, `rest` con lo que queda fuera y la visión general. Los topes son constantes en `Budget::DRIVE`, ajustables tras probar con discos reales (tarea manual).
- **[Recomendaciones de carpetas grandes y genéricas]**: Claude puede proponer `~/Library` entero. Mitigación:
  - El prompt pide carpetas concretas.
  - `drop_rule_overlaps` quita las que contienen sobre todo una sugerencia.
  - Las genéricas no se preseleccionan nunca.
  - Borrar exige la confirmación con la lista.
- **[Selección mezclada]**: borrar a la vez sugerencias de las reglas y de Claude que se solapan (Claude dentro de una regla) se evita con `drop_rule_overlaps`. Si aun así hay solapes entre recomendaciones de Claude, la confirmación usa la misma deduplicación de antepasados que «Para borrar».
- **[Tiempo y cuota]**: analizar la unidad con Opus puede tardar minutos y gastar más cuota. Mitigación: plazo de 300 s, «Cancelar», informe guardado, y Haiku o Sonnet en Ajustes.
- **[Análisis en curso al cerrar el análisis del disco]**: si se cierra el análisis (volver a Unidades) con Claude en marcha, se cancela la consulta y no se guarda nada.

## Impacto en docs/

- `docs/01-funcional.md`:
  - RF-AI-5 nuevo (análisis de la unidad que complementa las reglas, nunca preselecciona).
  - RF-SUG-1..3 con la sección de Claude.
  - RF-AI-4 con el informe por unidad.
  - Decisión 26 de §7: las sugerencias de Claude se seleccionan a mano, nunca con «Solo las seguras», y se borran con la misma confirmación.
- `docs/02-arquitectura.md`: §4 `ai` (`Budget::DRIVE`, `drop_rule_overlaps`, `drive.json`) y §5.1 (`analyze_drive`, `get_drive_report`, `get_drive_report_digest`).
- `docs/03-planificacion.md`: fila 4.4b con el alcance real y el punto de seguimiento al archivar.
- `docs/04-diseno-ui.md`: estados de Sugerencias en §3, `SuggestionCard` con `source: "claude"`, glosario §2.9 («Sugerencias de Claude», «Analizar la unidad con Claude», «Analizando la unidad con Claude…»).
- `docs/design-hifi/`: mesas 04.9–04.14 y su sección en `README.md`.
- `AGENTS.md` y `README.md`: `&aiDrive=`, `ai-digest --drive` y `ai-explain --drive`.
