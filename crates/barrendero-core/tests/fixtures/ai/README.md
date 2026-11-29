# Salidas de Claude Code para las pruebas de `ai`

Grabadas con Claude Code 2.1.332 en macOS (2026-11-28), con
`claude -p --model haiku --tools "" --safe-mode --setting-sources "" --no-session-persistence --output-format json`.
Se les quitaron `session_id`, `uuid`, el correo, la organización y las carpetas de configuración. Para publicar el repo (prepare-public-release) se anonimizaron además el plan y la caducidad de la sesión de `auth-status-logged-in.json` (`pro`, 2099) y, en `drive-success.json`, las rutas y los motivos que nombraban apps instaladas (`com.example.chat`, `ExampleDesign`, `ExampleEditor`, `com.example.Slides`), en `structured_output` y en `result` por igual: la forma de la salida es la real.

| Fichero | Origen |
|---|---|
| `success.json` | real: informe de una carpeta con el esquema del informe |
| `drive-success.json` | real: informe de la unidad (`analyzeDrive`, esquema `DriveReport`) con `~/Library` como raíz, grabado con `barrendero-cli ai-explain ~/Library --drive --model haiku --save-output …` (add-ai-drive-analysis, 2026-11-28) |
| `not-logged-in.json` | real: sin sesión (`CLAUDE_CONFIG_DIR` vacío) |
| `invalid-api-key.json` | real: `ANTHROPIC_API_KEY` falsa en el entorno (401) |
| `auth-status-logged-in.json` / `auth-status-logged-out.json` | real: `claude auth status --json` |
| `synthetic-usage-limit.json` | sintético: como `not-logged-in.json` con `api_error_status: 429` (no se puede provocar a voluntad) |
| `synthetic-no-structured-output.json` | sintético: éxito sin `structured_output` |
| `synthetic-bad-schema.json` | sintético: `structured_output` con una acción desconocida |
| `synthetic-truncated.json` | sintético: la salida real cortada por la mitad |
| `synthetic-too-many.json` | sintético (harden-ai-explain): informe de una carpeta con 40 recomendaciones, un motivo de 20 000 caracteres y un resumen de 10 000, para los topes |
| `synthetic-drive-too-many.json` | sintético (harden-ai-explain): lo mismo para el informe de la unidad |
