# Design: add-suggestion-rules

## Context

- El árbol (`crates/barrendero-core/src/tree.rs`) solo guarda, por nodo, el nombre, los bytes, el número de ficheros y carpetas y unas banderas.
  - No guarda fechas.
  - Los ficheros de menos del umbral (1 GB) no son nodos: van sumados en «Otros ficheros» de su carpeta (RF-SCN-9).
  - Ofrece `find_path`, `path`, `children`, `parent`, `flags` y `generation`.
- Las protegidas ya están resueltas por nodo en `ProtectedNodes` (`crates/barrendero-core/src/protected/nodes.rs`). `is_protected` y `inside` cuestan O(profundidad), y `ProtectedNodes` se guarda en `Open` junto al árbol (`src-tauri/src/scan.rs`).
- `ProtectedInputs::from_env()` y el `PathResolver` de Tauri dan la carpeta personal, que hace falta para las reglas con `~`.
- `delete_nodes` (2.3a) borra una lista de `NodeId`:
  - comprueba la petición entera, pasa la guarda antes de cada elemento y rechaza nodos que ya no existen (`noSuchNode`);
  - quita las peticiones que están dentro de otra.

  Una sugerencia solo tiene que dar esos ids.
- La clasificación por tipo (`kind/rules.rs`) son tablas en el código. Las sugerencias, en cambio, son datos (RF-SUG-4, ADR-5).
- `docs/02-arquitectura.md` §4.7 esbozaba un TOML con `title` y `why` en español y un `get_suggestions()` sin argumentos. Las dos cosas chocan con reglas posteriores: el backend no envía textos y toda consulta del árbol lleva `scan_id`. Ver D2 y D5.

## Goals / Non-Goals

**Goals:**
- Un motor de reglas puro y probado con árboles sintéticos de macOS y Windows, que no toque el disco salvo para las condiciones de D4.
- Que nunca salga una protegida, aunque una regla la nombre.
- Que la UI de 4.1b tenga todo lo que necesita sin consultar nada más que `get_suggestions` y `get_trash_info`.
- Evaluar en < 1 s con 5 M de nodos.

**Non-Goals:**
- Reglas del usuario y recarga en caliente del fichero.
- Herramientas externas (Docker, `simctl`).
- Ficheros sueltos pequeños.
- La Papelera como sugerencia del núcleo: 4.1b la compone con `get_trash_info` (D7).
- Guardar las sugerencias en el análisis guardado: se recalculan al pedirlas.

## Decisions

### D1 · Fichero `rules/suggestions.toml` incluido en el binario

- **Ubicación.** `rules/suggestions.toml` en la raíz del repositorio, como ya prevé la estructura de `docs/02-arquitectura.md` §3. Se incluye con `include_str!` en `barrendero-core` y se lee con `toml` + `serde` al primer uso (`OnceLock`).
- **Validación.** Una prueba del núcleo lee el fichero incluido y valida: identificadores únicos en kebab-case, SO, grupo y seguridad conocidos, exactamente un criterio de búsqueda, que `target = "contents"` no vaya con `name`, y rutas con `~`, absolutas o con la unidad del sistema. Así un error en el fichero rompe `cargo test` y nunca llega a la app.
- **Rutas.** Se escriben con `/`, también las de Windows y las de `os = "any"` (`~/.nuget/packages`): al cargarlas se convierten al separador del SO, y en Windows `~` es `%USERPROFILE%`.
- **En ejecución.** Si aun así el fichero no se pudiera leer, `get_suggestions` devuelve `failed` con el detalle, y la app no se cae.
- **Alternativa descartada: tablas en Rust,** como `kind/rules.rs`. Contradice RF-SUG-4 y ADR-5 y cierra la puerta a reglas del usuario.
- **Alternativa descartada: un fichero por regla en `rules/*.toml`.** Un solo fichero es más fácil de revisar y de validar entero (identificadores únicos).

Forma de una regla:

```toml
[[rule]]
id = "node-modules"
os = "any"                 # macos | windows | any
group = "dev"              # dev | caches | system | downloads
safety = "safe"            # safe | review
name = "node_modules"      # o path = "~/Library/Caches" (uno de los dos)
under = "~"                # opcional, solo con name: solo dentro de esta carpeta
target = "self"            # self | contents (por defecto self)
sibling = "package.json"   # opcional
older_than_days = 60       # opcional
min_bytes = 100_000_000    # opcional, por defecto 50 MB (50_000_000: GB decimales, como la UI)
```

### D2 · Sin textos en las reglas

- **El backend envía el `id`.** Los títulos y explicaciones irán en `ui/src/lib/i18n/messages/{es,en}.ts` en 4.1b, con la clave `suggest.rule.<id>`.
- **Prueba en 4.1b.** Exigirá que cada `id` del fichero tenga sus textos en los dos diccionarios. Para facilitarla, en 4.1a la CLI ofrece `barrendero-cli suggest --list-rules`, que imprime los ids.
- **Alternativa descartada:** `title_es`, `title_en`… en el TOML. Rompe la regla de que el backend no envía textos y separa los textos del glosario de `docs/04-diseno-ui.md` §2.9.

### D3 · Evaluación sobre el árbol

Todo en `suggest::evaluate(tree, protected, ctx, rules) -> Vec<Candidate>`, en código puro, con `SuggestCtx { os, home }`.

- **Reglas `path`.** `~` se sustituye por la carpeta personal, y se busca el nodo con `Tree::find_path`. Antes se normaliza la ruta con la misma normalización de las protegidas, para no fallar por mayúsculas en Windows. Si el análisis no contiene esa ruta (un disco externo, o la personal fuera de la raíz), la regla no produce nada.
- **Reglas `name`.** Un solo recorrido en preorden desde la raíz, o desde `under` si existe. Compara el nombre sin distinguir mayúsculas y minúsculas (ASCII). Al coincidir **no baja** dentro (requisito «node_modules anidado»), y tampoco baja dentro de un subárbol protegido con todo su contenido, porque nada de ahí es sugerible. Todas las reglas `name` comparten el mismo recorrido, de modo que su coste es O(nodos) una vez y no una vez por regla.
- **Exclusiones.** Un nodo no entra si `ProtectedNodes` lo marca protegido o dentro de una protegida, si es una carpeta sin permiso, o si es un fichero en una regla `name`.
- **`target = "contents"`.** Los nodos son los hijos que pasan las exclusiones. Así, «Otros ficheros» (los ficheros sueltos, que no son nodos) no se puede borrar desde una sugerencia, igual que no se puede marcar (decisión 7). La sugerencia lo dice: sus bytes son solo los de los hijos que son nodos.
- **Varias reglas sobre un mismo nodo.** Gana la primera regla del fichero, y un nodo nunca está en dos sugerencias. Por eso el fichero ordena de más concreta a más general: por ejemplo, la caché de Homebrew iría antes que las cachés de usuario.

### D4 · Condiciones en el disco, fuera del cerrojo y con límite

- **Comprobaciones.**
  - `sibling`: `symlink_metadata(padre/sibling)` existe.
  - `older_than_days`: la fecha de modificación más reciente entre la carpeta y sus entradas directas (`read_dir` + `symlink_metadata`, sin seguir enlaces) es anterior a ahora − N días.

  Las entradas directas bastan, porque `npm install` y `cargo build` reescriben ficheros de primer nivel (`.package-lock.json`, `.rustc_info.json`). Bajar entero sería otro análisis.
- **Dónde se ejecutan.** Detrás de un trait `DiskProbe` (`exists`, `newest_mtime`), con `OsProbe` en el núcleo (`std::fs`, sin `unsafe`) y uno falso en las pruebas. Las pruebas de reglas no tocan el disco, y las de `OsProbe` usan `tempfile` con `File::set_modified`.
- **Cerrojo.** La app toma el cerrojo de `ScanState`, evalúa (D3), copia las rutas de los candidatos que tienen condiciones y lo suelta. Comprueba el disco sin el cerrojo y vuelve a tomarlo para montar la respuesta. Si mientras tanto cambió la `generation`, por ejemplo por un borrado, vuelve a empezar, como mucho una vez; si vuelve a cambiar, devuelve lo que tenga con la `generation` nueva y sin los candidatos que ya no existan.
- **Tiempo límite.** 2 s en total para las comprobaciones, en un hilo propio. Lo no comprobado se descarta, porque es mejor no sugerir que sugerir sin saber.
- **Unidades de red.** No se comprueban: las reglas con condiciones no producen nada en ellas, porque un `stat` en una unidad caída puede bloquearse. La unidad la da `Drive.kind` del análisis abierto.

### D5 · Contrato IPC

```
get_suggestions(scan_id) -> Result<SuggestionList, SuggestError>

SuggestionList { generation, items: Suggestion[] }   // de mayor a menor bytes
Suggestion {
  rule: string            // id de la regla
  group: "dev" | "caches" | "system" | "downloads"
  safety: "safe" | "review"
  nodes: NodeId[]         // lo que se pasaría a delete_nodes
  bytes: number           // suma de los nodos (sin doble cuenta: no hay anidados)
  folders: number         // carpetas encontradas (coincidencias de la regla, no hijos de "contents")
  commonPath: string      // carpeta común más profunda, con el separador del SO
  olderThanDays: number | null
}
```

- **Errores.** `SuggestError`: `scanNotOpen` o `failed { detail }` para un fichero de reglas ilegible. *Cambio al implementar*: el design proponía añadir `failed` a `TreeError`, pero la pantalla del Explorador traduce todos sus códigos y habría necesitado un texto nuevo, que es un cambio visible fuera de alcance; un tipo propio deja `TreeError` como estaba.
- **Sin paginación.** Son decenas de sugerencias, pero una regla `name` puede reunir cientos de nodos. `nodes` se limita a 10 000 por sugerencia (constante `MAX_NODES`, con prueba); por encima, la sugerencia se queda con las 10 000 mayores, y `bytes` y `folders` cuentan solo esas, para que lo mostrado coincida con lo que se borraría.
- **`commonPath`.** La calcula el backend (`Tree::path` del antepasado común), porque la UI no tiene el árbol entero.

### D6 · Mock con fixtures de rutas

- `ui/fixtures/suggestions/{macos,windows}.json` listan las sugerencias con rutas de nodos (`{ rule, group, safety, paths, olderThanDays }`).
- El mock resuelve las rutas a ids en el árbol simulado y calcula `bytes`, `folders` y `commonPath` desde el árbol, así que los borrados del mock se reflejan solos.
- *Cambio al implementar*: los árboles `macos.json` y `windows.json` **no cambian**. El design proponía añadirles varios `node_modules`, `~/Library/Logs` y cachés, pero esos árboles salen en casi todas las pruebas e2e y capturas del Explorador, y este change no debe cambiar ninguna (tarea 4.4). Los fixtures nombran carpetas que ya existen: `DerivedData` y `Caches` en macOS, `Temp` y `.nuget` en Windows. Para las reglas de contenido nombran la carpeta, porque su contenido no está detallado en el árbol. La suma de varias carpetas y la carpeta común se prueban con un fixture propio en `mock-suggest.test.ts`. 4.1b, que diseñará la pantalla y regenerará capturas, puede ampliar los árboles.
- `?suggest=none` da la lista vacía y `&suggestFail` el error (`failed`), para 4.1b. `MockTree.find(path)` busca un nodo por su ruta, como `Tree::find_path`.
- **Alternativa descartada: reimplementar las reglas en TypeScript.** Duplica lógica y se desincroniza; ya se descartó para las protegidas.

### D7 · La Papelera no es una regla

- En las capturas conceptuales, la Papelera aparece como una tarjeta más. Pero `~/.Trash` y `$Recycle.Bin` están protegidos (RF-PRT-1), en macOS sin «Acceso total al disco» no se pueden leer, y vaciarla ya tiene su comando con sus garantías (`empty_trash`, RF-DEL-10).
- 4.1b la añadirá a partir de `get_trash_info(drive_id)` con «Vaciar Papelera…», y este change no hace nada con ella. Queda anotado en la planificación de 4.1b.

### D8 · Conjunto inicial de reglas

Solo carpetas que no están protegidas y que se regeneran o se pueden revisar. Cada una tiene una prueba con un árbol sintético.

| id | SO | Busca | Propone | Seguridad | Condición |
|---|---|---|---|---|---|
| `xcode-derived-data` | macOS | `~/Library/Developer/Xcode/DerivedData` | contenido | safe | — |
| `xcode-device-support` | macOS | `~/Library/Developer/Xcode/iOS DeviceSupport` | contenido | review | — |
| `xcode-archives` | macOS | `~/Library/Developer/Xcode/Archives` | contenido | review | — |
| `simulator-caches` | macOS | `~/Library/Developer/CoreSimulator/Caches` | contenido | safe | — |
| `homebrew-cache` | macOS | `~/Library/Caches/Homebrew` | contenido | safe | — |
| `user-caches` | macOS | `~/Library/Caches` | contenido | safe | — |
| `user-logs` | macOS | `~/Library/Logs` | contenido | safe | — |
| `user-temp` | Windows | `~/AppData/Local/Temp` | contenido | safe | — |
| `npm-cache` | macOS / Windows | `~/.npm/_cacache` · `~/AppData/Local/npm-cache` | carpeta | safe | — |
| `nuget-cache` | any | `~/.nuget/packages` | carpeta | safe | — |
| `gradle-cache` | any | `~/.gradle/caches` | carpeta | safe | — |
| `cargo-registry` | any | `~/.cargo/registry` | carpeta | safe | — |
| `node-modules` | any | nombre `node_modules` bajo `~` | carpeta | safe | `package.json`, 60 días |
| `rust-target` | any | nombre `target` bajo `~` | carpeta | safe | `Cargo.toml`, 30 días |

- `npm-cache` son dos reglas, una por SO, con ids `npm-cache` y `npm-cache-windows`, porque las rutas difieren; los textos de la UI serán los mismos.
- La lista exacta se puede ajustar al implementar, siempre con su prueba y anotándolo aquí.

## Risks / Trade-offs

- **[Riesgo] Una regla `safe` que borre algo que el usuario quería conservar** (`xcode-archives` sirve para símbolos de versiones publicadas). → Las que pueden contener algo valioso van como `review`; el borrado siempre pasa por la confirmación de 2.3b y por la Papelera por defecto.
- **[Riesgo] `target` es un nombre muy común.** → Se exige `Cargo.toml` al lado y 30 días sin cambios, y solo se busca bajo la carpeta personal.
- **[Riesgo] La fecha de primer nivel no refleja un proyecto vivo** (alguien edita su código pero no reinstala dependencias). → `node_modules` y `target` se regeneran, así que borrarlos solo cuesta reinstalar. La antigüedad es una cortesía, no una garantía, y la UI explica la condición.
- **[Riesgo] El recorrido de las reglas `name` con 5 M de nodos.** → Es un único preorden con comparación ASCII; `bench suggest` mide el peor caso (todo el árbol bajo `~`) contra < 1 s en las dos máquinas.
- **[Compromiso] Sin «Otros ficheros» en las sugerencias de contenido.** → Los bytes de la sugerencia pueden ser algo menores que la carpeta. Es coherente con no poder marcarlos y se explicará en la UI.
- **[Compromiso] El análisis guardado puede estar desfasado.** Una sugerencia de un análisis de hace días puede nombrar carpetas que ya no existen. → `delete_nodes` ya informa de lo que no está (`gone`). 3.4 `add-folder-rescan` avisará del desfase.

- **[Compromiso] El reparto entre reglas se decide antes de mirar el disco.** Una carpeta que una regla reserva (primera regla gana, D3) queda fuera de las demás aunque después su comprobación en disco falle. Hoy no hay reglas con condiciones que solapen con otras (`node-modules` y `rust-target` buscan nombres distintos), así que no tiene efecto; si llegara a tenerlo, habría que planificar otra vez sin lo descartado.

## Migration Plan

No hay datos que migrar: no cambia el formato del análisis guardado ni ningún comando existente. Para deshacerlo basta con quitar el comando; la UI no lo usa hasta 4.1b.

## Impacto en docs/

- `01-funcional.md`:
  - RF-SUG-1 se acota a carpetas del árbol que se pueden borrar con el flujo normal: sin herramientas externas, sin ficheros sueltos pequeños y nunca rutas protegidas.
  - RF-SUG-2: los textos están en la UI, por regla.
  - §7 añade la decisión del usuario del 2026-11-27: solo lo borrable, consultar el disco solo de los candidatos, y la Papelera con su flujo propio.
- `02-arquitectura.md`:
  - §4.7 se reescribe con el formato real (D1, D3, D4), sin textos;
  - §5.1: `get_suggestions(scan_id)` con `SuggestionList`;
  - §7: pruebas y `bench suggest`;
  - el diagrama no cambia.
- `03-planificacion.md`: 4.1 se divide en 4.1a `add-suggestion-rules` y 4.1b `add-suggestions-screen`, con las dependencias y lo que pasa a 4.1b (Papelera, textos por regla); paso nuevo en §5.
- Revisado al terminar (7.2): `01-funcional.md` (RF-SUG-1, RF-SUG-2 y la decisión 19), `02-arquitectura.md` (§4.7, §5.1 con `SuggestError` en lugar de `TreeError` y §7) y `03-planificacion.md` (4.1a / 4.1b, el grafo y §5) cambian como se preveía, con las desviaciones de D5 y D6 anotadas en su sitio.
- `04-diseno-ui.md`: ninguno, porque no hay cambios visibles. Los estados de Sugerencias se revisan en 4.1b.
- `design-hifi/`: ninguno.
- Fuera de `docs/`:
  - `ui/fixtures/README.md`: sugerencias del mock, `?suggest=` y `&suggestFail`;
  - `AGENTS.md`: `barrendero-cli suggest` y `bench suggest` en los comandos, y la línea «Sugerencias» con los parámetros del mock;
  - `README.md`: los mismos comandos y una fila «Hito 4» en el estado del proyecto;
  - **Fuera del alcance previsto, por decisión del usuario al comprobarlo en Windows**: 4 pruebas de 3.3b (`unreadable.rs`, `scan.rs`) que esperaban rutas con `/` también en Windows, y 21 capturas `-win32` de 3.3b, 3.3c y el catálogo que faltaban o estaban desfasadas en el PC con Windows. Solo pruebas y capturas; ningún cambio de comportamiento. En `03-planificacion.md` §5 se quitan de los pendientes de 3.3b y 3.3c;
  - `openspec/config.yaml` no cambia: la capacidad `cleanup-suggestions` ya está en su lista.
