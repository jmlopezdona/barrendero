# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Comprobación del informe** (`crates/barrendero-core/src/ai/reconcile.rs`): `reconcile(ctx: &TreeContext, focus, raw)` resuelve cada ruta en el árbol, descarta las que no están, las de fuera y las repetidas, y fuerza «Revisar» en las protegidas. En las demás conserva tal cual la `safety` de Claude. `drop_rule_overlaps` quita del informe de la unidad lo que ya sugieren las reglas. `TreeContext { tree, protected, os, home }` lo construyen `src-tauri/src/ai.rs` (`view_of` para una carpeta, línea 252; el informe de la unidad, línea 455) y `barrendero-cli ai`. Los informes guardados se vuelven a comprobar al abrirlos con la misma función.
- **Tipo de un nodo**: `view::node_kind(tree, &Classifier, id)` con `Kind::{Sys, Docs, Cache, Dev, Media, Apps}`. `DerivedData` y `node_modules` son `Dev`; `Caches` y `Temp` son `Cache`, pero también, por herencia, todo `~/Library` y todo `~\AppData` (ver D1).
- **Sugerencias de las reglas**: `suggest::suggest(...)` da `Suggestion { safety, nodes, … }`; `src-tauri/src/ai.rs` ya las calcula para el análisis de la unidad (`core_suggestions`, línea 664). En una regla de tipo «contenido», los nodos son los hijos de la carpeta (p. ej. los de `DerivedData`), no la carpeta.
- **Buscar Claude Code** (`ai/locate.rs`): `in_path` descarta las entradas vacías del `PATH`, pero acepta las relativas. `locate` prueba primero el `PATH` (con `claude.exe` y `claude.cmd` por carpeta), luego el shell de inicio de sesión (macOS) y por último los lugares de los instaladores.
- **Proceso** (`ai/process.rs`): `work_dir()` = `temp_dir()/barrendero-ai-<pid>-<n>` con `create_dir_all`; `run_in` escribe ahí el prompt de sistema; stdout con `read_to_string` sin límite (también en `quick`, que sirve para `--version` y `auth status`); `kill_tree` lanza `taskkill` por nombre. `REMOVED_ENV` quita `ANTHROPIC_API_KEY` y `ANTHROPIC_AUTH_TOKEN`.
- **Límites del informe**: `MAX_FOLDER_RECOMMENDATIONS = 12` y `MAX_DRIVE_RECOMMENDATIONS = 15` están solo en el esquema JSON que se pasa a Claude; el detalle de error ya se recorta a 500 caracteres (`outcome.rs`).
- **Análisis guardado** (`cache/format.rs`): `decompress(compressed, meta.body_len)` se para en `body_len + 1` bytes, pero `body_len` sale del propio fichero (`u64`); `meta.nodes: u32`.
- **`explorer.exe`** se lanza por nombre en `src-tauri/src/lib.rs:562` (abrir la Papelera de reciclaje).
- **Backend simulado** (`ui/src/lib/ipc/mock-ai.ts`): reproduce la comprobación (protegidas a «Revisar»; para la unidad, descartar lo que repiten las reglas) con los fixtures de `ui/fixtures/ai/` y `ui/fixtures/suggestions/`.

## Goals / Non-Goals

**Goals:**
- Que la etiqueta «Seguro» la respalde siempre algo del núcleo, no solo el texto del modelo.
- Que ninguna entrada de fuera (salida de Claude Code, `PATH`, análisis guardado) pueda hacer que la app use memoria sin límite o lance un programa inesperado.
- Lógica pura y probada con datos sintéticos; sin cambiar comandos IPC ni textos.

**Non-Goals:**
- Defenderse de quien ya actúa como el usuario (escribe en la carpeta de datos de la app, define variables de entorno, pone un `claude` falso en una carpeta absoluta del `PATH`).
- Cambiar el clasificador o las reglas para aceptar más carpetas como seguras.

## Decisions

### D1 · «Seguro» con aval: caché estricta o regla segura

`reconcile` recibe, en `TreeContext`, dos datos nuevos: el clasificador y el conjunto de **nodos avalados** (`Vouched`), que se calcula una vez a partir de las sugerencias de las reglas con `safety = safe`:
- cada nodo de esas sugerencias, que avala también lo que contiene;
- y la carpeta que contiene nodos avalados que suman más de la mitad de su tamaño. Es la misma regla de «más de la mitad» que `drop_rule_overlaps`, así que `DerivedData` queda avalada cuando la regla sugiere su contenido. Esta carpeta se avala **solo a sí misma**, no lo que contiene: si `~/Library/Developer` es casi todo `DerivedData`, `~/Library/Developer/Toolchains` no queda avalada.

Una recomendación no protegida conserva `Safety::Safe` si los nodos avalados la cubren, o si es o está dentro de una **caché estricta** (`Classifier::is_strict_cache`): una carpeta llamada `Caches`, `Cache`, `.cache`, `Temp` o `tmp`, o una de las rutas exactas `~/Library/Caches`, `/Library/Caches`, `/private/var/folders` (macOS) y `C:\Windows\Temp` (Windows). Si no, pasa a `Safety::Review`. La acción no cambia: «Borrar · Revisar» sigue siendo una recomendación útil, y la IA nunca marca nada (RF-AI-3). El núcleo solo quita «Seguro»: nunca sube un «Revisar» de Claude.

*Por qué no el tipo `Cache` del clasificador* (decisión del usuario del 2026-11-29, al implementar): para la leyenda, todo `~/Library` y todo `~\AppData` son `Cache` por herencia, y ahí están `~/Library/Mail`, `~/Library/Application Support` o `~\AppData\Roaming`, con datos de las apps. Avalar por tipo dejaría el hueco que este change quiere cerrar. La caché estricta no añade tipos al clasificador: son dos tablas nuevas en `kind/rules.rs` (`STRICT_CACHE_NAMES` y las rutas exactas por SO) y un predicado.

- Para **una carpeta**, `src-tauri` calcula las sugerencias con la misma función que `get_suggestions` (con su `deadline`; menos de 1 s en 5 M de nodos, frente a los segundos de la consulta). Si fallan o no llegan a tiempo, el conjunto queda vacío: solo avala la caché estricta, que es la opción segura.
- Para **la unidad** ya se calculan.
- Los **informes guardados** pasan por la misma función al abrirlos, así que los de antes también bajan.

*Alternativas:* el tipo `Cache` del clasificador (el hueco de `~/Library` y `AppData`, arriba); solo las reglas (dejaría `Temp` en «Revisar» sin una regla); quitar la seguridad de Claude por completo (se pierde información útil cuando sí hay aval); pedírselo mejor en el prompt (no resiste una inyección de instrucciones).

### D2 · Buscar Claude Code: solo rutas absolutas y `.exe` primero

`in_path` filtra las entradas que no son absolutas: en macOS, que empiecen por `/`; en Windows, `X:\` o `\\` (sin depender del SO en el que corren las pruebas, como el resto de `locate`). En Windows, `locate` hace dos pasadas con el mismo orden de sitios: primero solo `claude.exe` (`PATH` y los lugares de los instaladores) y después solo `claude.cmd`. En macOS no cambia el orden.

### D3 · Carpeta temporal con `tempfile`

`work_dir()` pasa a `tempfile::Builder::new().prefix("barrendero-ai-").tempdir()`: nombre aleatorio, creada con `O_EXCL` / `CREATE_NEW` y permisos solo del usuario en macOS. Se borra al soltar el `TempDir`, también si la consulta termina por error o se cancela. `tempfile` pasa de `[dev-dependencies]` a `[dependencies]` de `barrendero-core`.

### D4 · Topes a la salida y al informe

- La lectura de stdout pasa por `take(MAX_OUTPUT_BYTES + 1)`, con `MAX_OUTPUT_BYTES` = 4 MiB (una respuesta real ocupa menos de 20 KB). Si se llega al tope, el proceso se detiene y el resultado es `AiError::BadResponse` con un detalle «output too large». `quick` usa el mismo mecanismo con 64 KiB.
- Tras leer el informe, `outcome` recorta las recomendaciones a `MAX_FOLDER_RECOMMENDATIONS` o `MAX_DRIVE_RECOMMENDATIONS`, en el orden de Claude, antes de comprobarlas.
- Los textos se acortan por caracteres, nunca a mitad de un carácter, añadiendo «…»: `summary` y `overview` a 2.000 caracteres y cada `reason` a 600.
- Los topes son constantes del núcleo, probados con salidas sintéticas en `crates/barrendero-core/tests/fixtures/ai/`.

### D5 · Programas del sistema por ruta absoluta (Windows)

Una función `system32(program)` construye `%SystemRoot%\System32\<program>` (con `C:\Windows` si falta la variable) para `taskkill.exe` en `ai/process.rs`. Lo mismo `%SystemRoot%\explorer.exe` en `src-tauri/src/lib.rs`. Si la ruta no existe, el error es el mismo que hoy cuando el programa no arranca.

### D6 · Tope del cuerpo de un análisis guardado

En `decode`, antes de descomprimir, `meta.body_len` no puede superar `meta.nodes × MAX_BODY_BYTES_PER_NODE`, con un mínimo de 64 KiB. Si lo supera, `CacheError::Damaged("body length")`, que ya lleva al flujo de «dañado» (RF-CCH-1).

`MAX_BODY_BYTES_PER_NODE` = 1.100 bytes: los campos fijos de un nodo codificado en `postcard`, más un nombre de hasta 1.020 bytes en UTF-8 (255 unidades UTF-16 en NTFS, 255 bytes en APFS), con margen. Una prueba comprueba que un árbol real de nombres máximos queda por debajo del tope. La reserva inicial de `Vec::with_capacity` ya está acotada a 64 MiB y no cambia.

### D7 · `ANTHROPIC_BASE_URL` y proxies se respetan

Se mantiene `REMOVED_ENV` como está. Quitar `ANTHROPIC_BASE_URL`, `HTTPS_PROXY` o similares rompería a quien usa Claude Code tras una pasarela corporativa, y quien puede definirlas ya controla el entorno del usuario. Se documenta en `docs/02-arquitectura.md`, con una prueba que fija qué variables se quitan.

### D8 · El backend simulado aplica la misma regla

`mock-ai.ts` aplica la regla de «Seguro» con la misma caché estricta que el núcleo (`isStrictCache`, por ruta, no con el tipo del árbol simulado, por lo explicado en D1) y las sugerencias seguras del fixture de sugerencias de su sistema (`vouchedBy`; con `?suggest=none`, ninguna). Lo comprueban las pruebas de vitest de `mock-ai.test.ts`. Revisados los fixtures de `ui/fixtures/ai/`: todas sus recomendaciones «Seguro» tienen aval (`DerivedData` y `Caches` por sus reglas, `Caches` y `Temp` por ser caché), así que ninguna badge cambia y las capturas de `ai.test.ts` y `ai-drive.test.ts` siguen igual.

## Risks / Trade-offs

- **[Menos «Seguro» que antes]**: carpetas que sí son seguras pero ni son caché ni las sugiere una regla saldrán como «Revisar». Es el sesgo correcto en una app que borra; si algún caso se repite, se añade una regla.
- **[Coste de calcular las sugerencias por consulta de carpeta]**: menos de 1 s en 5 M de nodos (`bench suggest`), dentro de una consulta que tarda segundos. Si no acaba antes del `deadline`, solo avala el tipo caché.
- **[Recortar textos]**: puede cortar un motivo útil a la mitad. Los topes son holgados, de 3 a 4 veces lo que da una respuesta real.
- **[Tope del cuerpo demasiado justo]**: un análisis real podría rechazarse como dañado. Para evitarlo, el margen es holgado y hay una prueba con nombres de longitud máxima. Además, rechazarlo solo obliga a volver a analizar.

## Impacto en docs/

- `docs/02-arquitectura.md`:
  - §4 (IA): la regla de «Seguro» con aval y los topes de la salida y del informe;
  - §4 (IA): la búsqueda de Claude Code sin entradas relativas, con `.exe` primero;
  - §4 (IA): la carpeta temporal con `tempfile`, `taskkill` por ruta y las variables de entorno que se respetan (D7);
  - §4 (caché): el tope del cuerpo de un análisis guardado;
  - dependencias: `tempfile` como dependencia normal del núcleo.
- `docs/01-funcional.md`: RF-AI-3 y RF-AI-5, «Seguro» solo con el aval del núcleo.
- `docs/03-planificacion.md`: la fila 3.9 `harden-ai-explain` con lo que cubre y sus dependencias; marcarla al archivar.
- `docs/04-diseno-ui.md` y `docs/design-hifi/`: ninguno, porque no cambian componentes, estados ni textos. La badge de una recomendación concreta puede pasar de «Seguro» a «Revisar» en los fixtures, y eso se revisa en las capturas de Playwright, no en el canvas.
- `AGENTS.md` / `README.md`: no cambian los fixtures ni sus badges, pero sí una conducta del backend simulado que se puede ver (con `&suggest=none`, el «Seguro» de DerivedData pasa a «Revisar»): una frase en la IA de `AGENTS.md` y otra en la de `README.md`. La fila 3.9 del estado del `README.md` se añade al archivar.
- `docs/02-arquitectura.md` §4.2 (`kind`): la caché estricta (`is_strict_cache`, decisión de D1 al implementar), y §5.1: `get_ai_report` contrasta también con las reglas de ahora (pasa a asíncrono por dentro; su firma en `bindings.ts` no cambia, solo su comentario).
- `crates/barrendero-core/tests/fixtures/ai/README.md`: los dos fixtures sintéticos nuevos de los topes.
