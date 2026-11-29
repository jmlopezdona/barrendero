# Tasks

## 1. Diseño (canvas)

- [x] 1.1 `Explorer.dc.html`: valor `2.1` del ajuste «alcance» (como `1.5`, con candado en filas y línea «Protegida…» en la tarjeta, sin casillas) y `p` en `Users`, `Applications` y las carpetas estándar de la carpeta personal de las semillas de macOS y Windows (D1, D8). Verificar abriendo el canvas: los candados coinciden con las reglas de la spec `protected-paths`
- [x] 1.2 Envoltorios y mesas 3.28–3.32 (D8); exportarlas a `docs/design-hifi/` con el procedimiento del README de `design-hifi` y reexportar las del alcance `completo` cuyos píxeles cambien (`Users`, `Applications`). Verificar con una mesa de control idéntica píxel a píxel y con la validación del usuario antes de maquetar

## 2. Núcleo: reglas y guarda

- [x] 2.1 Módulo `crates/barrendero-core/src/protected/` con `normalize(os, path)` (D3) y la dependencia `unicode-normalization`. Verificar con `cargo test`: mayúsculas, `/` y `\`, separador final, `.` y `..` sin pasar de la raíz, `\\?\` y `\\?\UNC\`, firmlink `/System/Volumes/Data` antes de comparar, alias `/etc` `/var` `/tmp`, NFC frente a NFD
- [x] 2.2 Tabla de reglas por SO (`Exact`, `Subtree`, `Children`, reglas por volumen) y `ProtectedInputs` (carpeta personal, carpetas estándar, unidad del sistema, carpeta de la app) con el trie (D1, D2, D4). Verificar con `cargo test` todos los escenarios de «Rutas protegidas en macOS», «Rutas protegidas en Windows 11», «Raíz y carpetas de sistema de cada unidad», «La carpeta de la app» y «Antepasados de una ruta protegida», con las reglas de los dos SO en cualquier máquina
- [x] 2.3 `Protector::check` con el motivo (`Itself`, `Inside`, `Contains`) y `guard(path)` con la carpeta canonicalizada y, si la ruta no es un enlace, la ruta entera (D4; añadido tras la comprobación en el PC con Windows: `C:\PROGRA~1` pasaba la guarda) y `ProtectedError` tipado. Verificar con `cargo test` usando **solo directorios de `tempfile`** y reglas sintéticas que protegen una carpeta temporal: ruta protegida rechazada, ruta protegida a través de un enlace simbólico de la carpeta rechazada, el enlace en sí aceptado, ruta inexistente comprobada solo léxicamente y ruta libre aceptada
- [x] 2.4 `ProtectedNodes::resolve(&Protector, &Tree)` e `is_protected` (D5). Verificar con `cargo test`: raíz protegida, `Subtree` heredado, `Exact` no heredado, hijos de `Children`, antepasados, reglas por volumen en una unidad externa y la prueba de coherencia por nodo frente a `check(tree.path(id))` en todos los nodos de árboles sintéticos de macOS y de Windows
- [x] 2.5 Campo `protected` en `ViewNode` (heredado al bajar, `false` en «Otros ficheros») y en `ChildEntry`; `view()` y `children_by_size()` reciben `&ProtectedNodes`. Verificar con `cargo test` (vista de la raíz de macOS y de Windows, hijos de la carpeta personal) y con `cargo run --release -p barrendero-cli -- bench view` y `bench tree`: la vista sigue por debajo de 16 ms y `resolve` en milisegundos con 5 M de nodos, en las dos máquinas
  - *MacBook (2026-11-25)*: vista 0,003–0,006 ms, lista 0,001–0,008 ms, `resolve` 81 ms en el peor caso (carpeta personal con 1 M de hijos; 309 ms antes de comparar nombres ASCII sin copias). `bench tree` no cambia: la marca vive fuera del árbol. PC con Windows: se mide en 7.5.

## 3. CLI

- [x] 3.1 Subcomando `barrendero-cli protected <ruta>…` (D6) con las entradas de la carpeta personal del SO. Verificar con una prueba del parser y ejecutándolo con `/System/Library`, `/var/folders`, `/System/Volumes/Data/Users/<yo>`, `~/Library/Caches` y `~/Downloads`

## 4. Capa de app e IPC

- [x] 4.1 `src-tauri`: construir el `Protector` con el `PathResolver` de Tauri (carpetas estándar, carpeta de la app según D2), resolver `ProtectedNodes` al terminar el análisis (completo o parcial), guardarlo con el análisis abierto y añadir `protected` a `NodeDetail`. Verificar con `cargo test -p` de `src-tauri` (detalle de una protegida y de una libre) y `pnpm bindings`; `bindings_are_up_to_date` pasa
- [x] 4.2 Mock: campo `protected` (`self` | `tree`) en `ui/fixtures/trees/*.json` según las reglas (raíz, `Users`, `Applications`, `System`, `Library`, `private`, carpetas estándar; en Windows `Program Files*`, `Windows`, `ProgramData`, `pagefile.sys`, `hiberfil.sys`, `AppData` con `Local` y `Roaming`…), herencia en `mock-tree.ts` y `protected` en vista, hijos y detalle. Verificar con vitest (`mock-tree.test.ts`: herencia, «Otros ficheros» sin marca y todo antepasado de una protegida protegido)

## 5. Interfaz

- [x] 5.1 Textos en `es.ts` y `en.ts`: nombre accesible del candado, línea de la tarjeta, sufijos accesibles de bloque protegido (carpeta y fichero); «Protegida» y la línea de la tarjeta al glosario de `docs/04-diseno-ui.md` §2.9. Verificar con `pnpm lint` (claves iguales en los dos diccionarios) y `i18n.test.ts`
- [x] 5.2 `/catalog`: variantes de `FolderRow` protegida, fichero protegido y nombre largo protegido (candado `lock` de `icon.12` en `text.secondary` en `trailing`). Verificar con capturas y accesibilidad en `ui/e2e/components.dev.test.ts`; `no-hardcoded-values.test.ts` y `no-literal-text.test.ts` pasan
- [x] 5.3 Pantalla `routes/explore/[scanId]`: candado en las filas protegidas, línea «Protegida…» en la tarjeta (también para la raíz) y sufijo accesible en los bloques del icicle (`ui/src/lib/viz/icicle/`, `ui/src/lib/explore/`). Verificar con vitest de las etiquetas accesibles en es y en, y con `pnpm dev` comparando con las mesas 3.28–3.32
- [x] 5.4 Capturas Playwright en `ui/e2e/explore.test.ts` (raíz de macOS con candados, `System` seleccionada, carpeta personal, `?tree=windows` en `C:` y en la carpeta personal) y prueba de que el lector de pantalla recibe «System, 63,8 GB, protegida». Verificar con `pnpm test:e2e` comparando cada captura con su mesa
- [x] 5.5 Capturas en inglés de la tarjeta protegida y de la lista con candados en `ui/e2e/i18n.test.ts`; si la línea no cabe, acortarla en `en.ts`. Verificar con `pnpm test:e2e`

## 6. Documentación

- [x] 6.1 `docs/01-funcional.md`: RF-PRT-1 con la lista por SO y las tres formas (en sí, con su contenido, antepasadas), RF-PRT-2 con la carpeta canonicalizada y el enlace final sin seguir, RF-DEL-8 (candado en 2.1, bloqueo del marcado en 2.2) y la decisión de las carpetas estándar en §7. Verificar que coincide con la spec `protected-paths`
- [x] 6.2 `docs/02-arquitectura.md`: §4.4 `protected` según D1–D5 (tabla en código, sin `rules/protected.toml`), §5.1 `protected` en `ViewNode`, `ChildEntry` y `NodeDetail` (quitar «La marca de protegida llega con 2.1»), §6 pruebas de protegidas y dependencia `unicode-normalization`. Verificar que los nombres de módulos y tipos existen en el código
- [x] 6.3 `docs/03-planificacion.md`: fila 2.1 con lo que cubre de verdad (candado y guarda; el bloqueo del marcado en 2.2, la llamada en `delete_nodes` en 2.3). Verificar coherencia con las filas 2.2 y 2.3
- [x] 6.4 `docs/04-diseno-ui.md`: §2.6 `FolderRow` con candado ✅ 2.1, nota «Explorador en 2.1» y §4 nivel 2 con las mesas 3.28–3.32. Verificar que la tabla coincide con el catálogo
- [x] 6.5 `docs/design-hifi/README.md` y `sources/`: alcance `2.1`, tabla de mesas 3.28–3.32, reexportadas y versión nueva del canvas. Verificar que cada captura enlazada existe
- [x] 6.6 `ui/fixtures/README.md`: campo `protected` de los árboles. Verificar con un fixture que lo usa

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 7.2 Actualizar `README.md` (comando `barrendero-cli protected`, estado del proyecto y la nota de que en desarrollo la carpeta del repo sale protegida por ser la de la app). Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 7.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 7.4 Comprobación manual en macOS (MacBook): `barrendero-cli protected` con las rutas de 3.1 y con la carpeta personal escrita en mayúsculas y por `/System/Volumes/Data`; en `pnpm tauri dev`, analizar «Macintosh HD» y ver candados en `Users`, `Applications`, `System`, `Library`, `private`, la carpeta personal y sus carpetas estándar, y no en `~/Library/Caches` ni `~/Library/Developer`; tarjeta de una protegida y anuncio de VoiceOver. Sin ningún borrado. Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25)*: `pnpm lint`, `pnpm test` (Rust y 350 de vitest) y `pnpm test:e2e` (138) pasan; `barrendero-cli protected` da lo esperado: `/System/Library` y `/var/folders` protegidas (dentro de `/System` y `/private`), `/System/Volumes/Data/Users/<yo>`, `/USERS/<YO>`, `~/Library` y `~/Downloads` en sí, `~/Library/Caches` y `/Applications/Xcode.app` libres. Falta la comprobación a mano en `pnpm tauri dev` (análisis real, candados, tarjeta y VoiceOver).
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el MacBook con `pnpm tauri dev`.
- [x] 7.5 Comprobación manual en Windows 11: `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas, y `bench view`; `barrendero-cli protected` con `C:\Windows\System32`, `c:/program files/`, `C:\PROGRA~1`, `%USERPROFILE%\AppData\Local\Temp` y el Escritorio (también si está en OneDrive); en `pnpm tauri dev`, analizar `C:` y ver candados en `Windows`, `Program Files*`, `ProgramData`, `Users`, `pagefile.sys`, `hiberfil.sys`, `AppData` y las carpetas estándar, y no en `AppData\Local\Temp`; anuncio con Narrador. Sin ningún borrado. Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25, worktree temporal `C:\Users\ana\Development\barrendero-wip` con el cambio aplicado)*: `pnpm lint`, `pnpm test` y `pnpm test:e2e` (138) pasan; capturas `-win32` nuevas (`protected-*`) y las que cambian por la línea de protegida, regeneradas y revisadas. `bench view`: vista 0,006–0,019 ms, `resolve` 89–132 ms en el peor caso sintético (< 250 ms). La CLI encontró que `C:\PROGRA~1` pasaba la guarda: corregido (ruta real completa si no es un enlace) y comprobado (`C:\PROGRA~1`, `C:\PROGRA~2`, `C:\PROGRA~1\Common~1` rechazadas; `AppData\Local\Temp` libre; `AppData\Local`, `Desktop`, `pagefile.sys`, `C:\Users` y `D:\` protegidas). La prueba del enlace simbólico se ejecutó (no se saltó). Falta la comprobación a mano en `pnpm tauri dev` (análisis de `C:`, candados, Narrador) y el Escritorio en OneDrive si se puede.
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el PC con Windows con `pnpm tauri dev`, en el worktree temporal.
- [x] 7.6 Ejecutar `openspec validate add-protected-paths --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-protected-paths` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se crea la spec `protected-paths`, se amplían `folder-explorer` y `design-system`, se marca 2.1 como hecho en la tabla del hito 2 y §5 «Siguiente paso» pasa a `/openspec-propose add-deletion-cart` (2.2).
