# Tasks

## 1. Diseño en el canvas

- [x] 1.1 Añadir a `Explorer.dc.html` el valor `alcance = "1.5"` (panel «Dentro de …» sin casillas ni candados, sin «Para borrar», menú sin «Marcar para borrar» ni «¿Qué es esto?», ayuda «Clic: entrar · clic derecho: acciones · Retroceso: subir») y crear las mesas 3.19–3.27 de D1 (normal con panel, menú en bloque, menú en fila con teclado, 2.000 hijos con fila de resto y fila sin bloque, nombres largos, ruta copiada, ya no está, carpeta vacía, Windows 11). Verificar que el usuario valida las mesas antes de seguir con el grupo 5
- [x] 1.2 Exportar las mesas 3.19–3.27 a `docs/design-hifi/` con el método de su `README.md` (una mesa sin cambios sale idéntica píxel a píxel), guardar las fuentes y la versión del canvas en `sources/` y añadir la sección «Explorador de 1.5» al `README.md`. Verificar que `design-coverage.test.ts` pasa con las fuentes nuevas

## 2. Núcleo: hijos por tamaño

- [x] 2.1 `crates/barrendero-core/src/children.rs`: `children_by_size` (D2) con orden por tamaño y nombre, selección parcial de los `limit` mayores, `total`, `rest_count`, `rest_bytes`, `loose_bytes`, `kind` con el mismo contexto que la vista y `ChildrenError` (`NoSuchNode`, `NotAFolder`, `Limit`). Verificar con `cargo test`: el ejemplo de `Library` de la spec, 2.000 hijos con límite 200 (resto 1.800 y su suma), empates por nombre, carpeta vacía, fichero grande rechazado, límites 0 y 1.001 rechazados, y que el `kind` de cada hijo coincide con el de su bloque en `view`
- [x] 2.2 `barrendero-cli bench view`: medir `children_by_size(limit = 200)` en la carpeta de 1 M de hijos. Verificar < 100 ms en el MacBook y en el PC con Windows y anotar el resultado en D2 y en `docs/02-arquitectura.md` §7
  - *Medido (2026-11-25)*: mediana de 0,008 ms con la carpeta de 1 M de hijos y 0,001 ms en la raíz y a media profundidad, igual en el MacBook y en el PC con Windows (antes de guardar `child_count` en el nodo eran 61 ms en el MacBook).

## 3. Comandos IPC

- [x] 3.1 `src-tauri/src/scan.rs`: funciones puras `children`, `node_path` sobre `&ScanState`; `TreeError::InvalidLimit`; tipo `ActionError` (`scanNotOpen`, `noSuchNode`, `pathGone`, `failed` con `detail`) y comprobación de existencia con `symlink_metadata`. Verificar con `cargo test` (sin Tauri): análisis cerrado, nodo inexistente, ruta de macOS y de Windows construida desde el árbol, y `pathGone` con una carpeta borrada **dentro de un `tempfile::TempDir`**
- [x] 3.2 Añadir `tauri-plugin-opener` y `tauri-plugin-clipboard-manager`, registrarlos sin añadir permisos a `capabilities/default.json`, y los comandos `get_children`, `reveal_in_file_manager` y `copy_path` en `specta_builder()` (D3). Si un plugin exige permiso aun usado desde Rust, añadir solo el permiso concreto y anotarlo en D3. Verificar con `pnpm bindings`, `bindings_are_up_to_date` y `cargo clippy -D warnings`
- [x] 3.3 `ui/src/lib/ipc/`: `getChildren`, `revealInFileManager` y `copyPath` en `Backend`, `tauri.ts` y el mock (D4: mismo algoritmo en `MockTree`, también con `huge`; acciones anotadas en `window.__barrenderoMockActions`; `&gone=<nombre>` rechaza con `pathGone`). Añadir una carpeta vacía a `ui/fixtures/trees/edge-cases.json` si no existe. Verificar con vitest: el mock cumple las mismas propiedades que el núcleo (orden, resto, ficheros sueltos, rechazos)

## 4. Componentes base

- [x] 4.1 `FolderRow` (D6): color, nombre recortado, tamaño mono, barra de proporción, icono de fichero, atenuado, seleccionado, foco visible, botón de abrir opcional y huecos para casilla y candado; exportarlo en `index.ts` y añadirlo a `/catalog` con todas sus variantes. Verificar con capturas y una prueba de accesibilidad en `ui/e2e/components.dev.test.ts`; `no-hardcoded-values.test.ts` y `no-literal-text.test.ts` pasan
- [x] 4.2 `placeMenu` (función pura, reflejo en cada eje, compartiendo lógica con `placeTooltip`) y `ContextMenu` (D6): cabecera, iconos, atajo, separador, deshabilitado, badge, `role="menu"`, teclado (↑/↓, Inicio, Fin, Intro, Espacio, Esc, Tab), cierre por clic fuera; exportarlo y añadirlo a `/catalog`. Verificar con vitest (`placeMenu`) y con Playwright en `components.dev.test.ts` (capturas, teclado saltando deshabilitados, reflejo junto a la esquina inferior derecha)
- [x] 4.3 Tokens nuevos que pidan las mesas (p. ej. ancho del menú, alto máximo del panel): añadirlos a `tokens.json`, `pnpm tokens` y verlos en `/catalog`. Verificar con `tokens.test.ts` (si no hace falta ninguno, anotarlo aquí)
  - *Hecho*: `menu.width` (290 px), `row.bar` (4 px) y `row.swatch` (9 px), y la sombra `shadow.row-focus`. `panel.list-max` (560 px) se añadió y se retiró con el feedback de 5.8: la lista se ajusta a la ventana (foco de fila, `inset 0 0 0 2px` de `focus.ring`, que pedía `design-coverage.test.ts`). El catálogo lista ahora también `crumb.*` (faltaba desde 1.4b).

## 5. Explorador: panel, teclado y menú

- [x] 5.1 Añadir los textos de D8 a `es.ts` y `en.ts` (panel, plurales, menú, avisos, `actionErrors.*`, ayuda nueva, nombres accesibles) y los términos nuevos al glosario de `docs/04-diseno-ui.md` §2.9. Verificar con `pnpm lint` (las claves de `en.ts` coinciden) y `i18n.test.ts`
- [x] 5.2 `ui/src/lib/explore/`: selección por nodo (D5) con traducción nodo ↔ índice de bloque, petición de hijos junto con la vista y descarte de respuestas viejas, textos del panel (título, «N elementos», fila de resto, «Otros ficheros» intercalado por tamaño, proporción respecto al foco) y `list-keys.ts` (↑/↓, Inicio, Fin, Intro, Retroceso). Verificar con vitest en es y en, con rutas de macOS y de Windows y con una fila sin bloque en la vista
- [x] 5.3 `Icicle.svelte`: callback `oncontextmenu(index, x, y)` desde la capa accesible (clic derecho, `Shift+F10` y tecla de menú, con la posición del bloque para el teclado). Verificar con Playwright que las tres formas lo disparan y que `keys.ts` no cambia de comportamiento (pruebas de 1.4b en verde)
- [x] 5.4 Pantalla `routes/explore/[scanId]`: panel bajo la tarjeta (D7) con lista, scroll propio, botón de entrar, carpeta vacía y fila de resto; selección compartida; menú contextual en bloques y filas con «Mostrar en Finder» / «Mostrar en el Explorador» según el SO y «Copiar ruta», que devuelve el foco al origen; toasts «Ruta copiada» y de error (`pathGone`, `failed` con `detail`; `scanNotOpen` → estado de 1.4b). Verificar con `pnpm dev` comparando con las mesas 3.19–3.27
- [x] 5.5 Capturas Playwright por estado en `ui/e2e/explore.test.ts` (panel normal, menú en bloque, menú en fila, 2.000 hijos, fila sin bloque, avisos con `&gone=`, carpeta vacía, Windows con `?tree=windows`) y recorridos: clic en fila → tarjeta y anillo; selección en el icicle → fila resaltada; entrar desde la fila y con Intro; teclado de la lista; menú con ratón y con `Shift+F10`, Esc devuelve el foco; «Copiar ruta» anota la acción en `__barrenderoMockActions` y muestra el aviso. Verificar con `pnpm test:e2e` y comparando cada captura con su mesa
- [x] 5.6 Capturas en inglés del panel y del menú en `ui/e2e/i18n.test.ts`; si un texto no cabe, acortarlo en `en.ts`. Verificar con `pnpm test:e2e`

- [x] 5.7 Feedback del usuario: botón «Subir a …» en la cabecera del panel cuando el foco no es la raíz (textos `panel.up` en es y en, mesas del canvas reexportadas en la versión 19). Verificar con Playwright (`e2e/panel.test.ts`: sube dos niveles y desaparece en la raíz)
- [x] 5.8 Feedback del usuario: el Explorador ocupa el alto de la ventana y la lista se desplaza dentro del panel (sin `panel.list-max`, como mínimo tres filas). Verificar con Playwright a 1440 × 900 con 2.000 hijos: sin scroll de página, pie visible y última fila alcanzable

## 6. Documentación

- [x] 6.1 `docs/01-funcional.md`: RF-EXP-4 (lista de hasta 200 filas más una fila de resto), RF-EXP-7 (la lista desde 1.5; Espacio con 2.2) y RF-EXP-9 (en 1.5, «Mostrar en…» y «Copiar ruta»; «Marcar para borrar» con 2.2, «¿Qué es esto?» con 4.4). Verificar que coincide con las specs del change
- [x] 6.2 `docs/02-arquitectura.md`: §4.2 `children_by_size`; §5.1 `get_children`, `reveal_in_file_manager`, `copy_path` con `scan_id`, `Children`, `ActionError`, `TreeError::invalidLimit` y plugins usados desde Rust; §6 panel, selección por nodo, teclado de la lista, menú, avisos y mock; §7 pruebas y medición. Verificar que los nombres de módulos, comandos y ficheros existen
- [x] 6.3 `docs/03-planificacion.md`: fila 1.5 con el alcance real (sin «Marcar» ni IA en el menú). Verificar coherencia con las filas 2.1, 2.2 y 4.4
- [x] 6.4 `docs/04-diseno-ui.md`: §2.6 `FolderRow` y `ContextMenu` hechos en 1.5 y nota del Explorador de 1.5; §2.7 teclado de la lista y del menú; §4 nivel 2 con las mesas 3.19–3.27. Verificar que la tabla de componentes coincide con `index.ts`
- [x] 6.5 `ui/fixtures/README.md`: `&gone=` y la carpeta vacía de `edge-cases`. Verificar que funcionan tal como están escritos

## 7. Verificación final

- [x] 7.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 7.2 Actualizar `README.md` (estado del proyecto: hito 1 completo, panel y menú). Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 7.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 7.4 Comprobación manual en macOS (MacBook), en `pnpm tauri dev`: analizar «Macintosh HD»; panel de la raíz y de una carpeta con miles de hijos (fila de resto); clic en fila y selección compartida; teclado de la lista con VoiceOver (anuncio de filas); menú con clic derecho y `Shift+F10`; «Mostrar en Finder» en una carpeta, un fichero grande, «Otros ficheros» y la raíz; «Copiar ruta» y pegarla en Terminal; una carpeta **creada para la prueba dentro de un directorio temporal**, analizada y borrada a mano desde Finder → aviso «Ya no está en el disco». Verificar anotando lo comprobado en esta tarea
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el MacBook con `pnpm tauri dev`.
- [x] 7.5 Comprobación manual en Windows 11: `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan con las capturas `-win32` regeneradas y `bench view` medido; en `pnpm tauri dev`, analizar `C:`, «Mostrar en el Explorador» (carpeta, fichero grande, «Otros ficheros», `C:\`), «Copiar ruta» con rutas `C:\…` pegadas en PowerShell, teclado de la lista y menú con Narrador, y el aviso de ruta que ya no existe con una carpeta temporal. Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25, worktree temporal `C:\Users\ana\Development\barrendero-wip` con el cambio aplicado)*: `pnpm lint`, `pnpm test` (344 vitest y Rust) y `pnpm test:e2e` (130) pasan; capturas `-win32` del Explorador, del panel, del catálogo y en inglés regeneradas y revisadas; `bench view` medido. Falta la comprobación a mano en `pnpm tauri dev`.
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el PC con Windows con `pnpm tauri dev`, en el worktree temporal.
- [x] 7.6 Ejecutar `openspec validate add-folder-panel --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-folder-panel` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se amplían `folder-explorer` y `design-system`, se marca 1.5 como hecho en la tabla del hito 1 y §5 «Siguiente paso» pasa a `/openspec-propose add-protected-paths` (2.1).
