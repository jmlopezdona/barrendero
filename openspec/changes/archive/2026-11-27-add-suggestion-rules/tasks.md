# Tasks

## 1. Planificación y fichero de reglas

- [x] 1.1 `docs/03-planificacion.md`:
  - dividir 4.1 en 4.1a `add-suggestion-rules` (este change) y 4.1b `add-suggestions-screen` (mesas del canvas, pantalla, textos por regla, la Papelera con `get_trash_info`, D7), con sus dependencias en el grafo;
  - en el orden de §5, punto 26, poner 4.1a y 4.1b en lugar de 4.1.

  Verificar que la tabla, el grafo y §5 dicen lo mismo.
- [x] 1.2 Añadir el crate `toml` a `barrendero-core` y crear `rules/suggestions.toml` con las reglas de D8, ordenadas de más concreta a más general (D3). Verificar con `cargo build -p barrendero-core`.
- [x] 1.3 `suggest::rules`: tipos con `serde` (D1), carga perezosa del fichero incluido, rutas con `/` convertidas al separador del SO y `~` sustituido por la carpeta personal. Verificar con `cargo test`:
  - el fichero incluido es válido: ids únicos en kebab-case, SO, grupo y seguridad conocidos, un solo criterio, `contents` solo con `path`, rutas válidas;
  - una regla mal formada se rechaza con el motivo;
  - `os = "macos"` no se aplica en Windows, y al revés.

## 2. Evaluación sobre el árbol

- [x] 2.1 `suggest::evaluate` (D3), con árboles sintéticos de macOS y de Windows y `ProtectedNodes` resueltas con `Protector::new`:
  - reglas `path`, con la normalización de las protegidas;
  - reglas `name`, todas en un solo preorden y sin bajar dentro de una coincidencia ni de un subárbol protegido;
  - `under`, `target = "contents"` y exclusiones de protegidas, de lo que está dentro de una protegida, de las carpetas sin permiso y de los ficheros;
  - primera regla gana;
  - mínimo de bytes, agrupación, `folders`, carpeta común, orden por bytes y `MAX_NODES`.

  Verificar con `cargo test` cada escenario de la spec que no toca el disco:
  - `DerivedData`, cachés de usuario, temporales de Windows;
  - varios `node_modules` y uno anidado;
  - **la regla sobre `C:\Windows\SoftwareDistribution\Download` no produce nada**;
  - un contenido con una protegida;
  - un disco externo sin la carpeta personal, sin sugerencias de `path`;
  - una caché bajo el mínimo;
  - el orden, y el tope de nodos.
- [x] 2.2 `DiskProbe` (`exists`, `newest_mtime`), `OsProbe` con `std::fs` sin seguir enlaces y el filtro de candidatos con `sibling` y `older_than_days`, con tiempo límite, descartando lo que no se pueda comprobar (D4). Verificar con `cargo test`:
  - con un `DiskProbe` falso: proyecto activo fuera, sin `package.json` fuera, candidato que ya no existe fuera, tiempo límite agotado, que solo descarta lo pendiente, y `olderThanDays` en la sugerencia;
  - con `OsProbe` en `tempfile`, usando `File::set_modified` para fechas antiguas: la fecha más reciente de primer nivel y que un enlace no se sigue;
  - que calcular las sugerencias no modifica el árbol (misma `generation`).
- [x] 2.3 `barrendero-cli bench suggest`: el árbol de `bench tree` (5 M de nodos) colgado de una carpeta personal sintética, con todas las reglas `name` recorriéndolo entero; mediana de 5 evaluaciones sin `DiskProbe` real, con objetivo < 1 s. Verificar ejecutándolo en `--release` en el MacBook y anotando la cifra en `docs/02-arquitectura.md` §7.
- [x] 2.4 `docs/02-arquitectura.md`: §4.7 reescrito con el formato real del fichero, la evaluación, las condiciones en el disco y por qué la Papelera no es una regla (D1–D4, D7); §7 con las pruebas y `bench suggest`. Verificar que coincide con el código y con `rules/suggestions.toml`.

## 3. Comando IPC `get_suggestions`

- [x] 3.1 `src-tauri/src/suggest.rs` (D4, D5):
  - evaluar con el cerrojo de `ScanState`, comprobar el disco sin él en un hilo con 2 s de límite y montar la respuesta;
  - si la `generation` cambió, un reintento;
  - sin comprobaciones en unidades de red;
  - la carpeta personal del `PathResolver`.

  Verificar con `cargo test -p barrendero` en `tempfile`:
  - sugerencias de un análisis real de una carpeta temporal con `node_modules` antiguo y otro reciente (solo el antiguo);
  - `scanNotOpen` con el análisis cerrado o en curso;
  - un borrado de una carpeta sugerida mientras se comprueba el disco, que da la `generation` nueva y sin ese nodo.
- [x] 3.2 Tipos `SuggestionList`, `Suggestion`, `Group` y `Safety` con `specta`, más `SuggestError` (`scanNotOpen`, `failed`; ver D5); comando registrado; `pnpm bindings`. Verificar con `bindings_are_up_to_date` y con una prueba de que la respuesta se serializa con los nombres de D5 (`commonPath`, `olderThanDays`).
- [x] 3.3 `docs/02-arquitectura.md` §5.1: `get_suggestions(scan_id)` con `SuggestionList` y sus errores, en lugar de `get_suggestions()`. Verificar que coincide con `bindings.ts`.

## 4. Backend simulado

- [x] 4.1 `Backend.getSuggestions` en `types.ts`, `tauri.ts` e `index.ts`, con los tipos reexportados de `bindings.ts`. Verificar con `pnpm lint` (svelte-check).
- [x] 4.2 Mock (D6):
  - `ui/fixtures/suggestions/{macos,windows}.json` con rutas;
  - árboles `macos.json` y `windows.json` sin cambios: los fixtures nombran carpetas que ya existen (ver D6, cambio al implementar);
  - bytes, carpetas y carpeta común calculados del árbol simulado;
  - `?suggest=none` y `&suggestFail`.

  Verificar con vitest:
  - cada ruta de los fixtures existe en su árbol y no está protegida;
  - varias carpetas suman, con su carpeta común (fixture propio de la prueba);
  - tras `deleteNodes` de una sugerencia, esta desaparece o encoge;
  - la lista vacía y el error.
- [x] 4.3 `ui/fixtures/README.md` (sugerencias, `?suggest=`, `&suggestFail`) y `AGENTS.md` (los parámetros del mock). Verificar que los ejemplos de URL funcionan con `pnpm dev`.
- [x] 4.4 Comprobar que la UI no cambia. Verificar con `pnpm test:e2e` sin capturas nuevas ni cambiadas.

## 5. CLI

- [x] 5.1 `barrendero-cli suggest <ruta>`, que analiza en solo lectura y muestra regla, seguridad, carpetas, carpeta común y bytes, más `--list-rules` (D2). Verificar:
  - con una prueba de la CLI sobre una carpeta temporal con un `node_modules` antiguo;
  - ejecutándolo sobre `~` en el MacBook y anotando qué sugiere y cuánto tarda.
  - *MacBook (2026-11-27)*: `suggest ~` analiza en 15,2 s y da 8 sugerencias, 28,7 GB, en 507 ms con las comprobaciones en disco: cachés de usuario 8,8 GB (129 entradas), npm 8,3 GB, 66 `node_modules` sin tocar en 60 días 6,1 GB, Gradle 2,6 GB, Homebrew 1,7 GB, Cargo 0,8 GB, logs 0,4 GB y NuGet 0,1 GB. Los `node_modules` de este repo, modificados hoy, no salen. La prueba de la CLI usa `~/Library/Caches` como `delete-demo`: el temporal del sistema está dentro de `/private`, protegido con todo su contenido, y la guarda real no deja sugerir nada de ahí.
- [x] 5.2 `AGENTS.md` y `README.md`: `suggest`, `--list-rules` y `bench suggest` en la lista de comandos. Verificar que se ejecutan tal como están escritos.

## 6. Documentación funcional

- [x] 6.1 `docs/01-funcional.md`:
  - RF-SUG-1 acotado a carpetas del árbol borrables con el flujo normal (sin herramientas externas, sin ficheros sueltos pequeños, nunca protegidas);
  - RF-SUG-2 con los textos en la UI por regla;
  - §7, decisión 19 del 2026-11-27: solo lo borrable, consultar el disco solo de los candidatos, la Papelera con su flujo.

  Verificar que coincide con la spec `cleanup-suggestions` del change.

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan.
- [x] 7.2 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`; `04-diseno-ui` y `design-hifi/` no deben cambiar) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí.
- [x] 7.3 Comprobación manual en macOS (MacBook), en solo lectura, sin borrar nada:
  - `barrendero-cli suggest ~` y `suggest /`: las sugerencias tienen sentido, ninguna ruta protegida y ningún `node_modules` de un proyecto en uso;
  - `bench suggest`.

  Verificar anotando lo comprobado en esta tarea.
  - *MacBook (2026-11-27)*: `suggest ~` (15,2 s de análisis) y `suggest /` (25,6 s) dan las mismas 8 sugerencias, 28,7 GB, en unos 500 ms con las comprobaciones en disco (detalle en 5.1). Todas bajo la carpeta personal, ninguna protegida; los `node_modules` de este repo, modificados hoy, no salen. `bench suggest`: 111 ms de mediana con 5 M de nodos (objetivo < 1 s).
- [x] 7.4 Comprobación manual en Windows 11:
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e`;
  - `barrendero-cli suggest %USERPROFILE%` y `suggest C:\`: temporales, NuGet, `node_modules`, y nada de `C:\Windows` ni de `$Recycle.Bin`;
  - `bench suggest`.

  En solo lectura. Verificar anotando lo comprobado en esta tarea.
  - *PC con Windows (2026-11-27, worktree temporal `C:\Users\ana\Development\barrendero-wip-suggest` con el parche de este change sobre `a35a2ca`)*:
    - `pnpm lint` pasa (`rustfmt`, `clippy -D warnings`, prettier, eslint, svelte-check).
    - Encontró un fallo de las pruebas nuevas, ya corregido: en Windows, `File::open` de una carpeta da «Acceso denegado», así que no se podía poner una fecha antigua a una carpeta. Ahora las pruebas usan `suggest::set_modified`, que en Windows abre con `FILE_FLAG_BACKUP_SEMANTICS` y `FILE_WRITE_ATTRIBUTES`. Con eso pasan las 39 pruebas de sugerencias del núcleo, la app y la CLI.
    - vitest (517) y las pruebas de `scripts/` (32) pasan.
    - **Fallos anteriores a este change, corregidos aquí por decisión del usuario** (no los causaba este change; en el Mac ya pasaba todo):
      - 4 pruebas de Rust de 3.3b (`08a66ef`): `scan::tests::the_summary_and_the_list_of_unreadable_folders_by_reason` y tres de `unreadable::tests`, que esperan rutas de macOS con `/` y en Windows las obtienen con `\`;
      - 17 capturas `-win32` de e2e de 3.3b, 3.3c y el catálogo, que la planificación ya daba por pendientes de regenerar en el PC con Windows. Las otras 243 pasaban.
      - Corrección: las 4 pruebas comparan ahora con rutas construidas nombre a nombre, como `Tree::path` (`native` en las pruebas de `unreadable.rs` y `scan.rs`), y las capturas se regeneraron en el PC con Windows con `--update-snapshots=changed`: 7 cambiadas y 14 que no existían (`splitter-*`, `unreadable-lists`, `explore-notices-*`, `panel-width-*`), revisadas a ojo frente a las de macOS.
      - Después, en el PC con Windows: `cargo test --workspace` y `pnpm test:e2e` (260) pasan.
    - `bench suggest`: 166 ms de mediana con 5 M de nodos.
    - `suggest %USERPROFILE%` y `suggest C:\` (25 s de análisis) dan las mismas 5 sugerencias, 31,4 GB, en 17 ms: temporales 29,5 GB (1.580 entradas), caché de npm 0,6 GB, NuGet 0,6 GB, Cargo 0,4 GB y 6 `node_modules` sin tocar en 60 días, 0,2 GB. Nada de `C:\Windows` ni de `$Recycle.Bin`; los `node_modules` del worktree, recién instalados, no salen.
- [x] 7.5 Ejecutar `openspec validate add-suggestion-rules --strict` y verificar que pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-suggestion-rules` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se crea la spec `cleanup-suggestions`, se marca 4.1a como hecho en la tabla del hito 4 y §5 «Siguiente paso» pasa a `/openspec-propose add-suggestions-screen` (4.1b).
