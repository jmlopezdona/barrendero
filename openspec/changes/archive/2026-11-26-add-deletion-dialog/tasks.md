# Tasks

## 1. Diseño (canvas)

- [x] 1.1 `Explorer.dc.html`: valor `2.3b` del ajuste «alcance» (como `completo` sin desplegable de unidad, «Sugerencias», «Vaciar Papelera…», «Deshacer» / «Vaciar» del aviso ni «¿Qué es esto?»; «Revisar y borrar…» habilitado con marcadas; leyenda y segmento «En Papelera»; línea «… y vaciar la Papelera») y escenarios `confirmar-definitivo`, `borrando`, `parcial`, `sin-papelera`, `rechazada` y `foco-borrado` (D3, D6, D10). Verificar abriendo el canvas: los pasos del diálogo coinciden con la tabla de D3
- [x] 1.2 Envoltorios y mesas nuevas tras la 3.41 (confirmar con Papelera, confirmar definitivo, borrando, resultado parcial, sin Papelera con la oferta, rechazada por protegida, tras la Papelera con «En Papelera», tras definitivo, foco borrado y Windows 11 confirmar / tras la Papelera de reciclaje), exportadas a `docs/design-hifi/` con el procedimiento de su README, y reexportar las del alcance `completo` que cambien. Verificar con una mesa de control idéntica píxel a píxel y con la validación del usuario antes de maquetar

## 2. Lógica del borrado

- [x] 2.1 `ui/src/lib/explore/deletion.ts` con `DeletionState`, `afterReport`, `noTrashOffer`, `remainingCart`, `jumpTarget` y `resultRows` (D1, D4, D5). Verificar con vitest (`deletion.test.ts`): éxito → `done`; `partial` / `failed` → `result`; oferta solo con `noTrash` en modo Papelera; el carrito conserva solo las `failed`; salto al antepasado anterior al primer borrado del foco, foco intacto con `partial`; selección que desaparece pasa al foco; filas del resultado con «y N más» en los dos idiomas
- [x] 2.2 `Explorer` (`state.svelte.ts`): `deletion`, `openReview` (rutas con `getNode`; marca que ya no existe se quita y se avisa), `setMode`, `confirm` (avance, informe, recálculo de D5 con `getTreeSummary` y `listDrives`), `closeDeletion` y el paso `rejected` con el `DeleteError`. Verificar con vitest en `explore.test.ts` contra el mock y contra un backend falso que rechaza con `protected`, `alreadyDeleting` y `scanNotOpen`: ninguno cambia el carrito ni el árbol; `generation: null` lleva al error `scanNotOpen`
- [x] 2.3 Retroceso con `metaKey` ignorado en `keyAction` (`keys.ts`) y `listKey` (`list-keys.ts`) (D7). Verificar con vitest de las dos funciones

## 3. Componentes y textos

- [x] 3.1 Textos de `t.explore.deletion.*` en `es.ts` y `en.ts` (título con plural, «Cómo borrar», opciones y descripciones, botones, avance, resultado, motivos de `DeleteFailure` y `DeleteError`, toasts por modo y SO, «En Papelera», línea con «y vaciar la Papelera») y glosario de `docs/04-diseno-ui.md` §2.9 (D9). Verificar con `pnpm lint` (claves iguales) e `i18n.test.ts`
- [x] 3.2 `Dialog`: `locked` (Esc ignorado sin avisar) y `returnFocus` (foco alternativo si quien lo abrió ya no está), con su variante en `/catalog` (D3). Verificar con `components.dev.test.ts`: Esc no cierra el bloqueado; el foco vuelve al alternativo al quitar el que lo abrió
- [x] 3.3 Tokens nuevos (`dialog.list-max` y los que pidan las mesas) en `tokens.json`, `pnpm tokens` y su muestra en `/catalog`. Verificar con `tokens.test.ts` y `design-coverage.test.ts`
- [x] 3.4 `DeletePathList` (presentacional; ruta mono recortada por el centro con `truncateMiddle`, completa en el `title` y para el lector, tamaño a la derecha, alto máximo con desplazamiento) en `index.ts` y `/catalog` con dos rutas, rutas largas y 17 rutas (D8). Verificar con `components.dev.test.ts` (capturas, nombre accesible con la ruta completa) y `no-hardcoded-values.test.ts` / `no-literal-text.test.ts`
- [x] 3.5 `DeleteResult` (presentacional; resumen, filas por estado con icono y texto, errores con ruta mono y «y N más», acción opcional) en `index.ts` y `/catalog` con los tres estados, muchos errores y la oferta (D8). Verificar con `components.dev.test.ts` (capturas, la acción avisa por su callback)

## 4. Pantalla Explorador

- [x] 4.1 «Revisar y borrar…» habilitado con marcadas y diálogo en el paso `confirm`: título, `DeletePathList`, `RadioGroup` card con la Papelera preseleccionada, botón principal según el modo (`danger` en definitivo), foco inicial en «Cancelar» (D3). Verificar con e2e (`ui/e2e/delete.test.ts` nuevo): abrir con `Developer` y `Caches` marcadas muestra sus rutas y 108 GB; Cancelar y Esc no piden ningún borrado (`__barrenderoMockActions` vacío) y el carrito sigue igual
- [x] 4.2 Atajos ⌘⌫ (macOS) y Supr (Windows) en `svelte:window`, solo con marcadas y sin diálogo ni menú abierto (D7). Verificar con e2e: con marcadas abren la confirmación sin borrar; sin marcadas no hacen nada; ⌘⌫ no sube el foco del icicle ni de la lista
- [x] 4.3 Paso `deleting` con `ProgressBar`, texto de avance anunciado y el diálogo bloqueado (D3). Verificar con e2e con `?deleteDelay=`: se ve «Borrando 1 de 2…», Esc no cierra, la página de detrás no responde
- [x] 4.4 Fin sin fallos: diálogo cerrado, toast de éxito por modo y SO sin Deshacer ni Vaciar, carrito vacío, recálculo animado y foco devuelto (D5, D6). Verificar con e2e: borrar `Developer` y `Caches` deja `Library` en 92,4 GB en el icicle, la lista y la tarjeta; toast «Movido a la Papelera: 108 GB»; en definitivo, «Ahora tienes … libres» con el espacio releído
- [x] 4.5 Fin con fallos: paso `result` con `DeleteResult`, carrito con solo las fallidas y «Eliminar definitivamente…» para las `noTrash`, que vuelve a `confirm` con ellas y el modo definitivo (D3, D4). Verificar con e2e sobre `?tree=edge-cases`: parcial con lo liberado, lo que queda y los errores; `inUse` y `permissionDenied` con su motivo; la oferta no borra nada hasta confirmar
- [x] 4.6 Paso `rejected`: motivo traducido, carrito y árbol sin cambios, «Volver a Unidades» con `scanNotOpen`. Verificar con e2e forzando en el mock una petición con la raíz (ruta protegida rechazada por el backend) y con vitest de 2.2
- [x] 4.7 Salto al antepasado: foco dentro de lo borrado pasa al antepasado más cercano que sigue y se anuncia; selección borrada pasa al foco (D5). Verificar con e2e: foco en `DerivedData`, borrar `Developer` → foco `Library` y «Mostrando Library»
- [x] 4.8 Barra de la unidad con «En Papelera» (`summary.trashedBytes`), «En uso» sin la Papelera ni lo marcado y la línea con «y vaciar la Papelera» (D6). Verificar con e2e: tras mover 108 GB, «En Papelera 108 GB» y «Libre» igual; con algo marcado, la línea suma la Papelera; en `?tree=windows`, «En Papelera de reciclaje»
- [x] 4.9 Capturas Playwright de cada paso (confirmar Papelera y definitivo, borrando, parcial, sin Papelera, rechazada, tras la Papelera, tras definitivo, Windows) comparadas con sus mesas, y la medida RNF-2 del árbol `huge` (`perf.test.ts`) sin empeorar. Verificar con `pnpm test:e2e`
- [x] 4.10 Capturas en inglés de la confirmación y del resultado parcial en `ui/e2e/i18n.test.ts`; si algún texto no cabe, acortarlo en `en.ts`. Verificar con `pnpm test:e2e`

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RF-DEL-2, 3, 4, 5, 7, 9 y RF-EXP-5 con lo hecho en 2.3b, y §7 con las decisiones del resultado en el diálogo y de las marcas fallidas que se quedan. Verificar que coincide con la spec `folder-deletion`
- [x] 5.2 `docs/02-arquitectura.md`: §6 (flujo en `lib/explore/deletion.ts`, rutas con `getNode`, recálculo con la `generation` del informe, salto al antepasado, atajos) y §7 (pruebas del flujo y e2e con `?deleteDelay=`). Verificar que los nombres citados existen en el código
- [x] 5.3 `docs/03-planificacion.md`: fila 2.3b con lo que cubre de verdad y su ✅ al archivar, y «Siguiente paso» a `/openspec-propose add-undo-delete`. Verificar coherencia con las filas 2.4 y 2.5
- [x] 5.4 `docs/04-diseno-ui.md`: §2.6 (`Dialog`, `DeletePathList`, `DeleteResult`, `Toast`, `UsageBar`), §2.7 (diálogo bloqueado, foco tras borrar), §2.8 (⌘⌫ / Supr abren la confirmación), §2.9 (glosario), §3, §4 nivel 2 y nota «Explorador en 2.3b». Verificar que la tabla coincide con el catálogo
- [x] 5.5 `docs/design-hifi/README.md` y `sources/`: alcance `2.3b`, tabla de mesas nuevas, reexportadas y versión nueva del canvas. Verificar que cada captura enlazada existe

## 6. Verificación final

- [x] 6.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 6.2 Actualizar el estado del proyecto en `README.md` (ya se puede borrar). Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 6.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 6.4 Comprobación manual en macOS (MacBook) con `pnpm tauri dev`, **borrando solo dentro de una carpeta temporal creada para la prueba** (p. ej. en `~/Library/Caches/barrendero-demo-*`, como `delete-demo`): analizar la carpeta, marcar dos subcarpetas, abrir con «Revisar y borrar…» y con ⌘⌫, cancelar, mover a la Papelera (toast, «En Papelera», recálculo animado, foco), eliminar definitivamente otra, un fallo parcial (subcarpeta sin escritura) y VoiceOver en el diálogo y el avance. Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-26)*: `pnpm lint`, `pnpm test` (Rust y 411 de vitest) y `pnpm test:e2e` (181, con `e2e/delete.test.ts` nuevo y la medida RNF-2 de `perf.test.ts`) pasan en el MacBook. Falta la comprobación a mano en `pnpm tauri dev` con borrados reales en una carpeta temporal.
  - *Comprobado (2026-11-26)*: lo validó el usuario a mano en el MacBook con `pnpm tauri dev`.
- [x] 6.5 Comprobación manual en Windows 11 (pc-juegos): `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas y revisadas; en `pnpm tauri dev`, repetir 6.4 en una carpeta de `%TEMP%` con Supr, «Papelera de reciclaje», un fichero abierto sin compartir borrado y, si es posible, una unidad sin Papelera (`subst`) para la oferta de eliminar definitivamente; Narrador. Verificar anotando lo comprobado en esta tarea
  - *Parte automática hecha (2026-11-26, worktree temporal `C:\Users\Jose\Development\barrendero-wip` con el cambio aplicado, ya borrado)*: `pnpm lint`, `pnpm test` (411 de vitest y Rust) y `pnpm test:e2e` (181) pasan. Capturas `-win32` nuevas (`delete-*`, `delete-lists`, `en-delete-*`) y las que cambian por la leyenda «En Papelera» (Explorador, panel, protegidas, carrito, inglés) o por la tarjeta nueva del catálogo, regeneradas con `--update-snapshots=all` y revisadas; las de Analizando y las piezas del catálogo que no cambian, que salían distintas solo por ruido, se dejaron como estaban. Con Supr, el foco visible queda en «Cancelar». Falta la comprobación a mano en `pnpm tauri dev` (borrados reales en `%TEMP%`, fichero en uso, unidad `subst` sin Papelera y Narrador).
  - *Pendiente a mano (se archiva con la decisión del usuario, 2026-11-26; anotado en `docs/03-planificacion.md` §5)*: la comprobación en `pnpm tauri dev` en pc-juegos (borrados reales en `%TEMP%` con Supr y la Papelera de reciclaje, fichero en uso, unidad `subst` sin Papelera para «Eliminar definitivamente…» y Narrador).
- [x] 6.6 Ejecutar `openspec validate add-deletion-dialog --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-deletion-dialog` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se modifican las specs `folder-deletion`, `folder-explorer` y `design-system`, se marca 2.3b como hecho en la tabla del hito 2 y «Siguiente paso» pasa a `/openspec-propose add-undo-delete` (2.4).
