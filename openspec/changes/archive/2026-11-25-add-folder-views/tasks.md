# Tasks

## 1. Planificación: dividir 1.4

- [x] 1.1 Actualizar `docs/03-planificacion.md`: dividir la fila 1.4 del hito 1 en **1.4a `add-folder-views`** (clasificación, vistas, detalle, comandos, mock con árboles, colores por tipo en Analizando; M) y **1.4b `add-icicle-explorer`** (estados del Explorador en el canvas, icicle Canvas, foco, migas, `Legend`, `Tooltip`, tarjeta de selección como única columna derecha, profundidad fija en 4, sustituir `/explore/[scanId]`; M-L), con el diagrama de dependencias (`V --> G1[1.4a vistas] --> G2[1.4b icicle]`, donde `V` es 1.3b `add-i18n-foundation`, y `G2 --> H`, `G2 --> Q`) y §5 «Siguiente paso». Verificar que ningún otro punto del documento cita todavía «1.4» con el alcance antiguo (`grep -n "1\.4" docs/03-planificacion.md`)

## 2. Núcleo: clasificación por tipo

- [x] 2.1 Crear `crates/barrendero-core/src/kind/` con `Kind`, `Os`, `Classifier`, `KindCtx` y las tablas de reglas de D1 (macOS, Windows y comunes), con `child`, `of_path` y `for_scan`; `Kind` deriva `serde` (`"sys"`…`"apps"`) y `specta::Type` con la *feature* `specta`. Verificar con `cargo test -p barrendero-core` los escenarios de la spec para los dos SO en cualquier máquina (`Classifier::new(Os::Windows, …)` en el Mac y al revés): carpetas conocidas, reglas por nombre en cualquier sitio (`node_modules` bajo Documentos, `Xcode.app`), mayúsculas distintas, herencia, raíz de arranque (Sistema) frente a unidad externa (Documentos), ficheros por extensión (`.mov`, `.iso`, `.bak`) y `target` solo bajo Desarrollo
- [x] 2.2 Mostrar el tipo de cada carpeta en la salida de `barrendero-cli scan` (con `Classifier::for_scan`). Verificar con la prueba de integración de la CLI que la salida de una carpeta temporal con `node_modules` la marca como Desarrollo
- [x] 2.3 Actualizar `docs/02-arquitectura.md` §4.2 «Clasificación `kind`» (de futuro a hecho: precedencia, herencia, tabla de reglas, sin campo en `Node`) y `docs/01-funcional.md` RF-EXP-3 (reglas fijas de ruta, nombre y extensión, heredadas). Verificar que la tabla del documento coincide con las constantes del código

## 3. Núcleo: vista recortada

- [x] 3.1 Crear `crates/barrendero-core/src/view.rs` con `ViewRequest`, `View`, `Crumb`, `ViewNode`, `ViewError` y `view()` según D2 (tipo del foco subiendo a la raíz, colocación por niveles, corte al primer hijo por debajo de la fracción, «Otros ficheros» por tamaño, orden por nivel y `offset`, `ancestors`). Verificar con `cargo test -p barrendero-core` los escenarios de la spec: raíz con 4 niveles (`Users` ≈ 0,683), hermanos contiguos y descendentes, profundidad 1 y 6 y fracción 0,001 rechazadas, foco en fichero (`NotAFolder`), 2.000 hijos iguales omitidos, «Otros ficheros» de 307 MB en Downloads y ausente sin ficheros sueltos, fichero grande sin hijos y con su tipo, carpeta sin permiso, cadena de la raíz al foco, `generation` igual a la del árbol y nodo inexistente
- [x] 3.2 Añadir a las pruebas de propiedades (`proptest`) vistas de árboles aleatorios con foco, profundidad (2–5) y fracción (≥ 0,003) aleatorios. Verificar que en todas: el foco está en el nivel 0 con ancho 1, cada bloque queda dentro de su padre, los hermanos son contiguos y no se solapan, ningún ancho es menor que la fracción, hay ≤ 1.400 bloques, y la suma de anchos de los hijos más lo omitido es el ancho del padre
- [x] 3.3 Añadir `barrendero-cli bench view` (D5: árbol de `bench tree` con 5 M de nodos más una carpeta de 1 M de hijos; mediana de 50 vistas con profundidad 5 en la raíz, a media profundidad y en la carpeta grande) y ejecutarlo en `--release` en el MacBook y en el PC con Windows. Verificar que las tres medianas quedan por debajo de 16 ms en ambas máquinas y anotarlas en D5 del design; si no, aplicar el plan B de D5 y anotarlo
- [x] 3.4 Actualizar `docs/02-arquitectura.md` §4.2 «Vistas recortadas» (firma real, orden, cota de 1.333 bloques, coste) y §7 (pruebas de vista y `proptest`; resultados de `bench view` en la tabla de `bench`), y `docs/01-funcional.md` RF-EXP-1 (profundidad de 2 a 5 en el núcleo; la UI usa 4 hasta que haya Ajustes). Verificar que las cifras citadas coinciden con las de 3.3

## 4. App: comandos y tipo en el avance

- [x] 4.1 En `src-tauri/src/scan.rs`, guardar el `Classifier` junto al árbol (`for_scan(root, drive.is_boot)`), añadir `TreeError` (D3) y las funciones puras `tree_summary`, `view` y `node_detail` sobre `&ScanState` con esos rechazos, y `kind` en `ScanFolder` con `Classifier::of_path`. Verificar con `cargo test -p barrendero` sobre una carpeta `tempfile` analizada: resumen con totales iguales a los de `finished`, vista de la raíz, detalle con ruta completa, y `ScanNotOpen` tras `close_scan`, con un análisis sustituido y con uno en curso; `NoSuchNode` con un id fuera de rango; `InvalidDepth`, `InvalidFraction` y `NotAFolder` desde la vista; que `TreeError` se serializa como `{ "code": "scanNotOpen" }`…; y que el último avance trae `kind` en cada carpeta
- [x] 4.2 Registrar `get_tree_summary`, `get_view` y `get_node` en `specta_builder()` (`f64` y `u64` como `Number`) y regenerar `ui/src/lib/ipc/bindings.ts` con `pnpm bindings`. Verificar que `bindings_are_up_to_date` pasa y que `offset`, `width` y `bytes` son `number` (no `number | null` ni `bigint`) en `bindings.ts`
- [x] 4.3 Actualizar `docs/02-arquitectura.md` §5.1 (filas reales de `get_tree_summary`, `get_view` y `get_node` con `scan_id`, `ScanFolder.kind`, `TreeError` con sus códigos, clasificador por análisis) y §7 (pruebas de `src-tauri`). Verificar que coinciden con `bindings.ts`

## 5. UI: backend simulado con árboles

- [x] 5.1 Ampliar `Backend` (`types.ts`) con `getTreeSummary`, `getView` y `getNode`, reexportar los tipos generados e implementarlos en `tauri.ts`. Verificar con `pnpm --filter ui check` que no hay tipos escritos a mano que dupliquen `bindings.ts`
- [x] 5.2 Crear `ui/fixtures/trees/{macos,windows,edge-cases}.json` (D4; `macos` y `windows` a partir de `seedMac` y `seedWin` de `Explorer.dc.html`, en bytes) y `ui/src/lib/ipc/mock-tree.ts` (arena en preorden y vista con el algoritmo y la cota de D2); asociar el árbol al terminar o parar un análisis simulado y `?tree=`; añadir `kind` a `largest` en `ui/fixtures/scan/*.json`. Verificar con vitest (`mock.test.ts`, `mock-tree.test.ts`) que los fixtures encajan con los tipos generados, que los totales del `finished` de cada escenario coinciden con la raíz de su árbol, las mismas propiedades de vista que en 3.2 sobre los tres árboles y los mismos rechazos con los mismos códigos que en 4.1 (`{ code: … }`); «Otros ficheros» sin nombre
- [x] 5.3 Actualizar `ui/fixtures/README.md` (sección «Árboles (`trees/`)», `?tree=`) y `docs/02-arquitectura.md` §6 (mock con árboles). Verificar que los escenarios citados existen

## 6. Analizando: colores por tipo

- [x] 6.1 En el canvas «Barrendero — UI/UX», pintar las barras de «Lo más grande» de `Scan.dc.html` con `kind.*` según D6 (mesas 2, 2.2, 2.4 y 2.6). Verificar con el usuario que las mesas quedan validadas antes de seguir
- [x] 6.2 Reexportar `02-analizando.png`, `02.2-avisos.png`, `02.4-cancelando.png` y `02.6-windows.png` con el método de `docs/design-hifi/README.md`, copiar las fuentes y `canvas.json` a `sources/`, y actualizar en ese `README.md` la nota del color de la lista y la versión del canvas. Verificar que las capturas abren y que `design-coverage.test.ts` pasa
- [x] 6.3 Pasar `kind.${folder.kind}` como color de `SizeRow` en `ui/src/routes/scan/[id]/+page.svelte` y actualizar las capturas `-darwin` de `ui/e2e/scan.test.ts` y la captura en inglés `en-scan-running` de `ui/e2e/i18n.test.ts`. Verificar con `pnpm test:e2e` y comparando a ojo con las mesas reexportadas en 6.2
- [x] 6.4 Actualizar `docs/04-diseno-ui.md` §2.6 (`SizeRow` con `kind.*` en Analizando desde 1.4a; `Tooltip`, `Legend` e `Icicle` en 1.4b `add-icicle-explorer`; columna derecha del Explorador en 1.4b solo con la tarjeta de selección) y `docs/01-funcional.md` RF-SCN-3 (barras con el color del tipo). Verificar que la tabla coincide con los componentes

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 7.2 Actualizar `README.md` y `AGENTS.md` (estado del proyecto; `barrendero-cli bench view` en la lista de comandos). Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 7.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 7.4 Comprobación manual en macOS (MacBook):
  - `cargo run --release -p barrendero-cli -- scan /`: los tipos de `/System`, `/Applications`, `/Users`, `~/Library`, `~/Library/Developer`, `~/Library/Caches`, `~/Movies` y de las carpetas grandes que aparezcan son razonables; anotar y corregir las que no;
  - lo mismo con un disco externo o una imagen de disco (`scan /Volumes/<disco>`): la raíz es Documentos;
  - en `pnpm tauri dev`, analizar «Macintosh HD»: la lista «Lo más grande» usa los colores por tipo y coinciden con los de la CLI;
  - con la consola del webview, `getTreeSummary`, `getView` (raíz, profundidad 4) y `getNode` sobre el análisis terminado devuelven datos coherentes con `barrendero-cli scan /`, y tras «Volver a Unidades» se rechazan con `{ code: "scanNotOpen" }`.
  - *Comprobado (2026-11-25)*: `scan /` y `scan ~` con tipos razonables para las carpetas citadas; se corrigieron `.colima`, `.nvm`, `.android`, `.vscode`, `~/go`, `~/AndroidStudioProjects`, `~/Library/Android`, `~/Library/pnpm`, `/Library/Developer` (Desarrollo), `~/Library/CloudStorage` (Documentos) y `/private/var/folders` (Cachés), anotado en D1. Imagen de disco APFS temporal (`/Volumes/Pruebas BZ`): raíz Documentos y `node_modules` Desarrollo. Los dos puntos de `pnpm tauri dev` (colores en la ventana real y los tres comandos desde la consola del webview) los validó el usuario a mano.
- [x] 7.5 Comprobación manual en Windows 11:
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan y se actualizan las capturas de referencia `-win32` de Analizando y `en-scan-running` de `i18n.test.ts`;
  - `bench view` medido en 3.3;
  - `barrendero-cli scan C:\`: tipos razonables para `C:\Windows`, `C:\Program Files`, `C:\Users`, `AppData`, `source`, `Videos` y las carpetas grandes; un USB o una unidad `D:` con raíz Documentos;
  - en `pnpm tauri dev`, la lista «Lo más grande» con colores por tipo y rutas `C:\…`, y los tres comandos como en macOS.
  - *Comprobado (2026-11-25, worktree temporal en el PC con Windows con el cambio aplicado)*: `pnpm lint`, `pnpm test` y `pnpm test:e2e` (90) pasan, tras corregir dos pruebas de `src-tauri` que asumían rutas y reglas de macOS; capturas `-win32` de Analizando y `en-scan-running` regeneradas. `bench view` medido (3.3). `scan C:\` con tipos razonables; se corrigieron `~\Development`, `~\scoop` (Desarrollo), `XboxGames` (Multimedia) y `AppData` de otros usuarios (Cachés), anotado en D1. `D:` con raíz Documentos. El punto de `pnpm tauri dev` lo validó el usuario a mano.
- [x] 7.6 Ejecutar `openspec validate add-folder-views --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-folder-views` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se crea la spec `folder-explorer`, se amplía `disk-scan` y se marca 1.4a como hecho en la tabla del hito 1 y en §5 «Siguiente paso» (→ `/openspec-propose add-icicle-explorer`, 1.4b).
