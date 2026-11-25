# Tasks

## 1. Diseño (canvas)

- [x] 1.1 `docs/design-hifi/sources/Explorer.dc.html`: en todos los alcances con panel (`1.5`, `2.1`, `completo`), cambiar el chevron de las filas por un icono `folder` decorativo en toda carpeta (el mismo tamaño y color que el de fichero, sin icono en «Otros ficheros»), y el botón «Subir a …» por un botón fantasma denso «↑ <carpeta de arriba>» en una línea propia encima del título (D3, D4). Verificar abriendo el canvas en la raíz, en `jomalopez` y en el escenario de nombres largos: el título no se desplaza y el nombre largo se recorta
- [x] 1.2 Volver a exportar a `docs/design-hifi/` las mesas cuyos píxeles cambien (3.19–3.32, `03-explorador.png` y 3.1–3.8 del alcance `completo`) con el procedimiento del README de `design-hifi`. Verificar con una mesa de control idéntica píxel a píxel para descartar las que no cambian, y con la validación del usuario antes de maquetar

## 2. Componentes base

- [x] 2.1 `Button`: propiedad `icon` opcional (D3): un `Icon` decorativo de `icon.14` antes del texto, con `space.6` de separación y la etiqueta recortada con puntos suspensivos. Añadir la variante a `/catalog` («Botón con icono» fantasma denso, con un texto corto y otro largo). Verificar con `ui/e2e/components.dev.test.ts` (captura, el icono es `aria-hidden` y el nombre accesible es solo el texto) y con `no-hardcoded-values.test.ts`
- [x] 2.2 `FolderRow`: quitar `openLabel` y el `IconButton`, añadir `openable` (el clic llama a `onopen` si es `true` y a `onselect` si no) y cambiar `file` por `icon?: 'folder' | 'file'` (D1); actualizar el comentario del componente. En `/catalog`: carpeta, carpeta vacía (`icon="folder"` sin `openable`), fichero, atenuada sin icono, seleccionada, con foco, protegida, fichero protegido y nombre largo protegido, todas sin botón. Verificar con `components.dev.test.ts`: capturas, un clic en la fila que se puede abrir avisa de apertura y no de selección, un clic en las demás avisa de selección, y no hay ningún `button` dentro de la fila

## 3. Pantalla del Explorador

- [x] 3.1 `routes/explore/[scanId]/+page.svelte`: pasar `openable={row.enter !== undefined}`, `icon` según `PanelRow` (`file` → `'file'`, `dim` → ninguno, resto → `'folder'`) y `onopen={() => enter(row.enter)}` (D2). Si hace falta, sacar el cálculo del icono a `ui/src/lib/explore/panel.ts`. Verificar con vitest (`panel.test.ts`: icono de carpeta, de fichero y de «Otros ficheros»; carpeta vacía sin `enter`) y con `pnpm dev` haciendo clic en `Users` y en un fichero grande
- [x] 3.2 Cabecera del panel: sustituir el `IconButton` por el `Button` fantasma denso con `icon={ArrowUp}`, el texto `parentName`, `aria-label` igual a `t.explore.panel.up(parentName)` y `title={parentName}`, en una línea propia encima de la fila título + contador (D3). Verificar con `pnpm dev` comparando con las mesas 3.19 y 3.30, y con un nombre largo (`?tree=edge-cases`) que no rompa el ancho del panel
- [x] 3.3 Borrar `explore.panel.open` de `ui/src/lib/i18n/messages/es.ts` y `en.ts` y cualquier uso que quede (D5). Verificar con `pnpm lint` (claves iguales en los dos diccionarios, `svelte-check`) y con `no-literal-text.test.ts`

## 4. Pruebas de extremo a extremo

- [x] 4.1 `ui/e2e/panel.test.ts` y `ui/e2e/protected.test.ts`: cambiar «pulsar el botón de entrar» por un clic en la fila; añadir estos casos:
  - Clic en un fichero grande y en «Otros ficheros»: solo seleccionan.
  - Clic en una carpeta vacía: solo selecciona.
  - ↓ selecciona sin entrar.
  - Clic derecho en una carpeta con hijos: abre el menú sin entrar.
  - «↑ Users» sube y desaparece en la raíz.
  - El lector de pantalla recibe «Subir a Users».

  Regenerar las capturas `-darwin` que cambien y revisarlas contra las mesas. Verificar con `pnpm test:e2e`
- [x] 4.2 `ui/e2e/i18n.test.ts`: el botón muestra «Users» y se anuncia «Up to Users» en inglés. Verificar con `pnpm test:e2e`

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: en RF-EXP-2, el clic en una fila de la lista entra como en un bloque; en RF-EXP-4, el botón «Subir a …» muestra el destino en su propia línea; en RF-EXP-7, ↑/↓ seleccionan sin entrar; en RF-EXP-10, icono de carpeta y de fichero en la lista. Verificar que coincide con la delta de `folder-explorer`
- [x] 5.2 `docs/03-planificacion.md`: fila 2.1b `update-panel-navigation` en la tabla del hito 2 (`folder-explorer`, `design-system` · RF-EXP-2, 4, 7, 10 · S), entrada en la lista ordenada y §5 «Siguiente paso» con este change antes de 2.2. Verificar la coherencia con las filas 2.1 y 2.2
- [x] 5.3 `docs/04-diseno-ui.md`:
  - §2.6: `Button` con icono opcional y `FolderRow` con icono de carpeta o de fichero, `openable` y sin botón de entrar.
  - Nota «Explorador en 2.1b».
  - Accesibilidad de la lista: el clic entra y las flechas seleccionan.
  - §2.9: quitar «Entrar en Users / Open Users».
  - §4: versión del canvas.

  Verificar que la tabla de componentes coincide con `/catalog`
- [x] 5.4 `docs/design-hifi/README.md`: versión nueva del canvas, qué cambia en la fila y en el botón de subir y qué mesas se reexportaron. Verificar que cada captura enlazada existe

## 6. Verificación final

- [x] 6.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 6.2 Actualizar `README.md` (estado del proyecto). Verificar que los comandos citados siguen siendo correctos
- [x] 6.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 6.4 Comprobación manual en macOS (MacBook), en `pnpm tauri dev` con un análisis real y sin ningún borrado:
  - Clic en una fila de carpeta: entra.
  - Clic en un fichero grande y en «Otros ficheros»: solo selecciona.
  - «↑ <carpeta>»: sube y el título no salta.
  - ↑/↓ seleccionan sin entrar.
  - VoiceOver anuncia «Subir a …».

  Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25)*: `pnpm lint`, `pnpm test` (Rust y 351 de vitest) y `pnpm test:e2e` (142) pasan; las e2e cubren el clic que entra, el clic que solo selecciona (fichero, «Otros ficheros», carpeta vacía), las flechas sin entrar, el clic derecho sin entrar y «↑ Users» con su nombre accesible. Capturas `-darwin` regeneradas y revisadas contra las mesas. Falta la comprobación a mano en `pnpm tauri dev` (análisis real y VoiceOver).
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el MacBook con `pnpm tauri dev`.
- [x] 6.5 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan, con las capturas `-win32` regeneradas y revisadas.
  - En `pnpm tauri dev`, con un análisis de `C:`, los mismos recorridos que en 6.4, con Narrador.
  - Sin ningún borrado.

  Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-25, worktree temporal `C:\Users\Jose\Development\barrendero-wip` con el cambio aplicado)*: `pnpm lint`, `pnpm test` y `pnpm test:e2e` (142) pasan; capturas `-win32` regeneradas (las del panel, el catálogo y los diálogos, que cambian porque el catálogo de fondo crece) y revisadas; las que solo variaban unos píxeles de antialiasing se dejaron como estaban. Falta la comprobación a mano en `pnpm tauri dev` (análisis de `C:` y Narrador).
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en pc-juegos con `pnpm tauri dev`, en el worktree temporal.
- [x] 6.6 Ejecutar `openspec validate update-panel-navigation --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change update-panel-navigation` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se actualizan `folder-explorer` y `design-system`, se marca 2.1b como hecho en la tabla del hito 2 y §5 «Siguiente paso» vuelve a `/openspec-propose add-deletion-cart` (2.2).
