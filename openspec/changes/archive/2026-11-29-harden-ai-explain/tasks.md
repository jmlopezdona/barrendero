# Tasks

## 1. «Seguro» con aval del núcleo

- [x] 1.1 `TreeContext` con el clasificador y el conjunto de nodos avalados por las sugerencias seguras de las reglas (más la carpeta cuyos nodos avalados suman más de la mitad de su tamaño), y `reconcile` que conserva `Safe` solo dentro de una caché estricta (`Classifier::is_strict_cache`, no todo `~/Library` ni `AppData`) o con un nodo avalado (él o un antepasado; la carpeta mayoritaria solo se avala a sí misma); si no, `Review` con la misma acción (D1). Pruebas puras: inyección que pide «Seguro» en una carpeta de documentos (pasa a «Revisar»), `DerivedData` con su regla de contenido (sigue «Seguro»), `Temp` en Windows (sigue «Seguro»), `~/Library/Mail` y `~\AppData\Roaming` (pasan a «Revisar»), protegida (sigue «Revisar», sin borrar). Verificar con `cargo test -p barrendero-core ai`
- [x] 1.2 `src-tauri/src/ai.rs` y `barrendero-cli ai`: calcular las sugerencias para la consulta de una carpeta (como `get_suggestions`, con su `deadline`; vacío si fallan) y pasar el clasificador y los nodos avalados a `reconcile` en los informes nuevos, el de la unidad y los guardados al abrirlos (D1). Prueba de la app con un informe guardado que trae «Seguro» en una carpeta no avalada. Verificar con `cargo test -p barrendero`
- [x] 1.3 Backend simulado (`ui/src/lib/ipc/mock-ai.ts`): la misma regla con la caché estricta y las sugerencias seguras de su fixture (D8), con pruebas en `mock-ai.test.ts`. Revisar `ui/fixtures/ai/*.json` y, si alguna badge cambia, regenerar y revisar las capturas de `ai.test.ts` y `ai-drive.test.ts`. Verificar con `pnpm --filter ui test` y `pnpm test:e2e`

## 2. Proceso de Claude Code

- [x] 2.1 `ai/locate.rs`: descartar las entradas no absolutas del `PATH` y, en Windows, dos pasadas (`claude.exe` en el `PATH` y en los instaladores, después `claude.cmd`) (D2). Pruebas puras: `PATH` con `.` y un `claude` relativo; `claude.cmd` en el `PATH` y `claude.exe` en `~\.local\bin` (gana el `.exe`); los casos de hoy siguen igual. Verificar con `cargo test -p barrendero-core locate`
- [x] 2.2 `ai/process.rs`: carpeta temporal con `tempfile::Builder` (nombre aleatorio, nunca reutilizada, borrada al terminar también tras error o cancelación); `tempfile` a `[dependencies]` de `barrendero-core` (D3). Prueba con el `claude` falso: dos consultas usan carpetas distintas que ya no existen al terminar. Verificar con `cargo test -p barrendero-core process`
- [x] 2.3 Topes (D4): lectura de stdout con `take` (4 MiB en las consultas, 64 KiB en `quick`); al pasarse, detener el proceso y dar `badResponse`; recortar las recomendaciones al máximo del esquema y los textos (`summary`/`overview` a 2.000 caracteres, `reason` a 600, sin partir caracteres y con «…»). Fixtures sintéticos nuevos en `crates/barrendero-core/tests/fixtures/ai/` (40 recomendaciones, un motivo de 20.000 caracteres) y un `claude` falso que escribe más de 4 MiB. Verificar con `cargo test -p barrendero-core ai`
- [x] 2.4 Windows: `taskkill.exe` desde `%SystemRoot%\System32` en `ai/process.rs` y `explorer.exe` desde `%SystemRoot%` en `src-tauri/src/lib.rs` (D5), con prueba pura de la construcción de la ruta (con y sin `SystemRoot`). Verificar con `cargo test -p barrendero-core process` y `cargo clippy --workspace --all-targets -- -D warnings`
- [x] 2.5 Prueba que fija las variables de entorno que se quitan (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`) y las que se respetan (`ANTHROPIC_BASE_URL`, proxies) (D7). Verificar con `cargo test -p barrendero-core command`

## 3. Análisis guardado

- [x] 3.1 `cache/format.rs`: rechazar como `Damaged("body length")` un `body_len` mayor que `max(nodes × 1.100, 64 KiB)` antes de descomprimir (D6). Pruebas: 10 nodos que declaran 8 GB (dañado, sin descomprimir); un árbol con nombres de longitud máxima de los dos SO por debajo del tope; los análisis guardados de las pruebas existentes siguen abriéndose. Verificar con `cargo test -p barrendero-core cache` y `cargo run --release -p barrendero-cli -- bench cache`

## 4. Documentación

- [x] 4.1 `docs/02-arquitectura.md`:
  - §4 (IA): la regla de «Seguro» con aval y los topes de la salida y del informe;
  - §4 (IA): la búsqueda de Claude Code sin entradas relativas, con `.exe` primero;
  - §4 (IA): la carpeta temporal con `tempfile`, `taskkill` y `explorer.exe` por ruta, y las variables que se respetan;
  - §4 (caché): el tope del cuerpo;
  - dependencias: `tempfile`
- [x] 4.2 `docs/01-funcional.md`: RF-AI-3 y RF-AI-5, «Seguro» solo con el aval del núcleo (tipo caché o regla segura)
- [x] 4.3 `docs/03-planificacion.md`: la fila 3.9 `harden-ai-explain` con lo que cubre y sus dependencias (4.4a, 4.4b, 3.3, 3.8)
- [x] 4.4 `AGENTS.md` y `README.md`: actualizar lo que describen del backend simulado de la IA si cambia (fixtures, badges). Si no cambia nada, dejar constancia en el design
- [x] 4.5 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 4.6 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizarlo

## 5. Comprobación manual y validación

- [x] 5.1 Comprobación manual en macOS (2026-11-29):
  - `cargo run -p barrendero-cli -- ai-status` encuentra Claude Code igual que antes (`~/.local/bin/claude`), también con `PATH=.:$PATH` y un `claude` falso en la carpeta de trabajo;
  - `ai-explain` con haiku (gasta uso): en este Mac no existe `~/Library/Developer`, así que se usó `~/Development/personal`, donde ninguna regla sugiere nada. Claude marcó «Seguro» en cuatro `node_modules` y en `node_modules/.cache`; los cuatro primeros salen «Revisar» y `.cache` se queda en «Seguro»;
  - en `pnpm tauri dev`, con el análisis de la unidad guardado antes del cambio («Ver último análisis» › Sugerencias, leído con la API de accesibilidad): `~/go/pkg`, sin regla, pasa de «Seguro» a «Revisar»; `~/.cache/uv` y `~/.cache/puppeteer` siguen «Seguro». El informe de carpeta guardado lo cubre la prueba de la app `a_saved_safe_without_backing_comes_out_as_review`;
  - la carpeta temporal de la consulta no queda en `$TMPDIR`
- [x] 5.2 Comprobación manual en Windows 11 (pc-juegos, 2026-11-29, con los cambios copiados sin commit):
  - `pnpm lint` y `pnpm test` pasan. La primera vez fallaron dos pruebas de `reconcile` con árboles de macOS: la ruta se construía con el separador del SO que ejecuta (`/Users\ana\...`); ahora se construye con el del análisis (`full_path`);
  - `ai-status` con el instalador nativo, con un `claude.cmd` falso al principio del `PATH` y con `.` y un `claude.exe` falso en la carpeta de trabajo: en los tres casos, `C:\Users\Jose\.local\bin\claude.exe`. No hay `claude.cmd` de npm instalado en pc-juegos;
  - cancelar: prueba automática nueva solo de Windows, `cancelling_stops_the_whole_tree_on_windows`. Un `claude.cmd` falso lanza un hijo que escribiría una marca; al cancelar, la marca no aparece. Con un control: matando solo el script, el hijo sobrevive y sí la escribe;
  - «Abrir la Papelera»: en Windows el botón solo sale si no se puede leer la Papelera de reciclaje, algo que no se puede provocar desde la UI. Se lanzó lo mismo que hace el código (`%SystemRoot%\explorer.exe shell:RecycleBinFolder`) en el escritorio, y UI Automation encontró «Papelera de reciclaje - Explorador de archivos»
- [x] 5.3 Ejecutar `openspec validate harden-ai-explain --strict` y verificar que pasa
