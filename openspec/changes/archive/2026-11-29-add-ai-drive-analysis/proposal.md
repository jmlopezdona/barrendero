# Proposal

## Why

Las reglas de `rules/suggestions.toml` solo encuentran lo que alguien previó: `node_modules`, DerivedData, cachés conocidas. En un disco real quedan otros grandes consumidores que ninguna regla nombra: la biblioteca de un programa poco común, copias de seguridad olvidadas, máquinas virtuales, descargas de instaladores. El usuario pidió (2026-11-28) un análisis de **toda la unidad** con Claude que **complemente** las sugerencias de las reglas, con la respuesta guardada para volver a verla.

4.4a `add-ai-folder-explain` deja hecha la integración con el Claude Code del usuario (sin tokens), el resumen acotado del árbol, el informe contrastado con el análisis y los informes guardados. Este change los aplica a la unidad entera, dentro de la pantalla Sugerencias. Es el change 4.4b, la segunda mitad de 4.4 del punto 26 de `docs/03-planificacion.md` §5.

## What Changes

- **«Analizar la unidad con Claude»** en la pantalla Sugerencias, con la IA activada:
  - Envía un resumen acotado de **toda la unidad**: el árbol desde la raíz con topes propios (más profundidad y menos hijos por carpeta que el de una carpeta), los ficheros más grandes, los bytes por extensión, el tamaño de la Papelera y el espacio libre.
  - Envía también **las sugerencias que ya dieron las reglas** (regla, carpetas y tamaño), para que Claude no las repita y busque lo que falta.
- **Sección «Sugerencias de Claude»** en Sugerencias, tras los grupos de las reglas y antes de la tarjeta de la Papelera:
  - Una visión general de la unidad (2–4 frases).
  - Una tarjeta por recomendación, con carpeta, tamaño, acción, «Seguro» o «Revisar» y el motivo en el idioma activo.
  - El backend **descarta** las rutas que no están en el análisis y las que ya cubre una sugerencia de las reglas, y muestra las protegidas sin casilla.
- **Seleccionar y borrar con la confirmación de siempre**:
  - Las sugerencias de Claude que se pueden borrar tienen casilla, pero **nunca vienen seleccionadas**, y «Solo las seguras» no las selecciona: la IA no marca nada por sí misma (RF-AI-3).
  - Las selecciona el usuario, cuentan en el resumen y se borran con la confirmación de RF-DEL-3. La guarda de rutas protegidas del backend se aplica igual.
- **Consulta en curso, cancelación y errores** como en 4.4a, con un plazo mayor: «Analizando la unidad con Claude…» en la propia sección, con el tiempo transcurrido y «Cancelar».
- **Informe guardado por unidad**:
  - El último análisis de cada unidad (por volumen) se guarda y aparece al abrir Sugerencias, sin lanzar Claude Code, con su fecha, modelo y «Volver a analizar con Claude».
  - Si desde entonces el espacio usado de la unidad ha cambiado mucho, lo dice.
  - Al abrirlo se contrasta de nuevo con el análisis, así que lo ya borrado desaparece.
- **«Ver lo que se envió»** también para el análisis de la unidad.
- **Desarrollo**:
  - Mock con `&aiDrive=` (informe guardado, desfasado) y los fallos de 4.4a.
  - Fixtures de informes de unidad para macOS y Windows.
  - La CLI `ai-digest --drive` y `ai-explain --drive`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `ai-explain` (creada por 4.4a): requisitos nuevos del análisis de toda la unidad: resumen de la unidad, lo que ya sugieren las reglas, informe de la unidad, sin repetir las reglas, informe guardado por unidad.
- `cleanup-suggestions`: requisitos nuevos «Sugerencias de Claude en la pantalla», «Seleccionar sugerencias de Claude» y «Análisis de la unidad en curso y errores».

## Impact

- **Requisitos**:
  - RF-AI-5 nuevo (análisis de la unidad que complementa las reglas).
  - Se amplían RF-SUG-1..3 (la pantalla gana la sección de Claude) y RF-AI-4 (informe guardado por unidad).
  - Se mantienen RF-AI-3 (nunca marca ni borra; aquí nunca preselecciona), RF-DEL-3 (confirmación), RF-PRT-1 (protegidas) y RNF-6 / RNF-9.
- **Hito y dependencias**: hito 4, change 4.4b. Depende de 4.4a `add-ai-folder-explain` (integración, resumen, contraste y almacén), de 4.1b `add-suggestions-screen` y de 4.1c `add-suggestion-exclusions`, archivados. Tamaño **M** (unas dos o tres sesiones: canvas y validación, núcleo, UI y capturas).
- **Código**:
  - `crates/barrendero-core/src/ai/`: `Budget::DRIVE`, las sugerencias de las reglas en el mensaje, el esquema del informe de unidad, quitar lo que repite las reglas y el informe de unidad en el almacén.
  - `src-tauri/src/ai.rs`: comandos de la unidad, con el plazo mayor.
  - `ui/src/routes/explore/[scanId]/Suggestions.svelte` y `ui/src/lib/suggest/`: sección, selección, resumen y confirmación.
  - `SuggestionCard` (variante con el motivo y la acción, si el canvas lo pide), `es.ts` / `en.ts`, mock y fixtures, `bindings.ts` (generado).
  - `crates/barrendero-cli`.
- **Dependencias nuevas**: ninguna.
- **Capturas**: mesas nuevas de Sugerencias con Claude (04.9–04.14). Las de Sugerencias sin la IA (04–04.8) no deben cambiar.
- **Docs**:
  - `01-funcional.md`: RF-AI-5, RF-SUG-*, decisión 26 de §7.
  - `02-arquitectura.md`: comandos y `ai`.
  - `03-planificacion.md`: fila 4.4b.
  - `04-diseno-ui.md`: estados de Sugerencias, componentes, glosario.
  - `design-hifi/`, `AGENTS.md` y `README.md`.

## Fuera de alcance

- Todo lo de 4.4a: integración con Claude Code, Ajustes › Inteligencia Artificial y «¿Qué es esto?» de una carpeta.
- Que Claude cree reglas nuevas en `rules/suggestions.toml` o cambie las existentes.
- Preseleccionar o seleccionar con «Solo las seguras» una sugerencia de Claude.
- Analizar varias unidades a la vez, o comparar informes de fechas distintas (sin historial: solo el último por unidad).
- Lanzar el análisis de Claude automáticamente al terminar un análisis del disco.
- Enviar el contenido de ficheros o más nombres de los que caben en los topes.
- Acciones de «mover a otro disco»: la acción `move` se muestra como consejo, sin botón.
