# Tasks

## 1. Núcleo y app: vistas de hasta 8 niveles

- [x] 1.1 `crates/barrendero-core/src/view.rs`: `MAX_DEPTH = 8`, `MAX_BLOCKS = 2_400` y comentarios con la cota 1 + 7 × 333. Pruebas: rechazo de 1 y 9 (en lugar de 6), vista de la raíz con 8 niveles hasta el nivel 7, proptest con profundidad 2–8 y ≤ 2.400 bloques. Verificación: `cargo test -p barrendero-core view` pasa.
- [x] 1.2 `src-tauri` (`lib.rs`, `scan.rs`): comentarios y validación de «2 a 8». Verificación: `pnpm bindings` sin diferencias de forma y `bindings_are_up_to_date` pasa.
- [x] 1.3 `barrendero-cli bench view` con profundidad 8 en la raíz, a media profundidad y en la carpeta de 1 M de hijos. Verificación: mediana < 16 ms en `--release` en el MacBook (RNF-2), con las medidas anotadas para `02-arquitectura.md`.
- [x] 1.4 Mock: `MAX_DEPTH = 8` en `ui/src/lib/ipc/mock-tree.ts` y sus pruebas (`mock-tree.test.ts`, `mock-huge.test.ts` con 8). Verificación: `pnpm --filter ui exec vitest run src/lib/ipc` pasa.

## 2. Tokens

- [x] 2.1 `icicle.row-min = 44px` en `tokens.json` y descripciones de `icicle.row-0` (alto del foco) y `row-1..4` (pesos del reparto; `row-4` para la quinta fila y las siguientes). `pnpm tokens`. Verificación: `tokens.test.ts` pasa y `row-min` aparece en `/catalog` (`pnpm dev`).

## 3. Disposición del icicle (lógica pura)

- [x] 3.1 En `ui/src/lib/viz/icicle/layout.ts`, la regla de filas de design D2 (útiles por `label-min`, fila de la selección, tope por `row-min`, reparto por pesos con `row-0` fijo) y `rowTop` / `rowHeight` / `toPx` con la tabla calculada. Verificación: pruebas vitest en `icicle.test.ts`: raíz con 5+ filas útiles, filas sin nombres recortadas, 2.000 hijos (1 fila), un solo hijo, alto que solo da para 3 filas, selección más profunda que lo útil, ninguna fila < `row-min`, suma de altos + huecos = alto disponible.
- [x] 3.2 Interpolación entre dos tablas de filas (filas que aparecen o desaparecen con alto y opacidad 0, design D6). Verificación: prueba vitest de los extremos (t = 0 y t = 1) y de que un fotograma intermedio no tiene altos negativos ni filas solapadas.

## 4. Componente y pantalla

- [x] 4.1 `Icicle.svelte`: medir el alto del contenedor con `watchBox` (sin `icicleHeight`), calcular las filas en cada vista, redimensión y selección, dibujar y crear botones accesibles solo en las filas mostradas, animar el cambio de filas (sin animar con «reducir movimiento») y exponer el número de filas en `data-rows`. Quitar la propiedad `depth`. Verificación: el icicle no es un componente base y no está en `/catalog`; lo cubren `ui/e2e/icicle-rows.test.ts` (contenedor alto, ventana baja, cadena de 8 filas, animación) y las capturas del Explorador.
- [x] 4.2 `state.svelte.ts`: `DEPTH = 8` para el icicle; la función pura `shownAncestor` (`layout.ts`) da el antepasado visible y el icicle lo selecciona con `onselect` cuando la selección queda en una fila oculta (design D5). Verificación: vitest de `shownAncestor` en `icicle.test.ts` y e2e en `icicle-rows.test.ts` (selección en el nivel 7 con 6 filas → `nivel-5`; quinto nivel conservado al volver del treemap; séptimo llevado a su carpeta en el treemap).
- [x] 4.3 `+page.svelte`: el mapa se estira siempre y `--map-min` usa la misma fórmula para los dos mapas. Verificación: `ui/e2e/layout.test.ts` ajustado (1440 × 900 sin scroll de página con el icicle llegando a la leyenda; 1280 × 600 con el icicle a su mínimo y la barra debajo) pasa.

## 5. Pruebas e2e y capturas

- [x] 5.1 e2e del icicle en `ui/e2e/icicle-rows.test.ts`: más de 4 filas en la raíz del mock a 1440 × 900 y el mismo alto que el treemap; cadena de 8 filas con el foco a 48 px; 1280 × 600 a 320 px y 6 filas; selección que deja de caber; filas recortadas al estrechar con el divisor sin una nueva petición `getView` (`Users`, de 5 a 4 filas: la raíz no pierde filas porque el mapa no baja de `explorer.map-min`); cambio de mapa con selecciones profundas; animación con y sin «reducir movimiento». La carpeta con 2.000 hijos sigue en `explore.test.ts`. Verificación: las 7 pruebas pasan.
- [x] 5.2 `perf.test.ts` con `?tree=huge&viz=icicle`: tiempo por fotograma dentro del objetivo con 8 niveles. Verificación: la prueba pasa en el Mac.
- [x] 5.3 Regenerar las capturas de referencia `-darwin` que cambian con el icicle y revisarlas una a una (que el icicle llene la columna, que no haya filas sin nombres, que la barra «Para borrar» no tape nada). Verificación: `pnpm test:e2e` pasa sin `--update-snapshots`.

## 6. Diseño validado y web

- [x] 6.1 Canvas: la mesa base `Explorer.dc.html` y las mesas `Explorer*.dc.html` con el icicle, con el icicle llenando la columna y las filas útiles (mismos datos del árbol simulado). Subir la versión del canvas. Verificación: el usuario valida las mesas nuevas. Validadas por el usuario el 2026-11-30.
- [x] 6.2 Volver a exportar a `docs/design-hifi/` las capturas afectadas (al menos `03-explorador.png`, `03.11-foco-profundo.png`, `03.12-un-hijo.png`, `03.13-miles-de-hijos.png` y `03.18-windows.png`), usando un puerto libre (`curl` antes de exportar). Verificación: `design-coverage.test.ts` pasa y las capturas coinciden con la app en el mock.
- [x] 6.3 Web: `pnpm site:shots --only icicle` y revisar la captura nueva en los dos temas y los dos idiomas (solo árbol `demo`). Los textos de `site/src/lib/i18n/{es,en}.ts` no cambian. Verificación: `site/e2e` pasa.

## 7. Documentación viva

- [x] 7.1 `docs/01-funcional.md`: RF-EXP-1 (niveles automáticos según el contenido y el alto, núcleo de 2 a 8; sin opción en Ajustes) y decisión nueva en §7 con fecha 2026-11-30. Verificación: no queda «por defecto 4, configurable de 2 a 5».
- [x] 7.2 `docs/02-arquitectura.md`: `get_view` (2..=8, cota 2.332 < 2.400), pantalla Explorador y Treemap (el icicle pide 8 y recorta en la UI), tabla de pruebas (proptest 2–8) y `bench view` con las medidas nuevas de las dos máquinas. Verificación: `grep -n "2 a 5\|2..=5\|1.333\|1.400" docs/02-arquitectura.md` no da resultados desfasados.
- [x] 7.3 `docs/03-planificacion.md`: fila 4.2f `adapt-icicle-depth` en la tabla del Hito 4 (capacidad `folder-explorer`, RF-EXP-1, RF-EXP-8, RNF-2, dependencias) y el punto 26 sin «la profundidad del icicle» entre las secciones futuras de Ajustes. Verificación: lectura de la fila y del punto.
- [x] 7.4 `docs/04-diseno-ui.md`: tokens `icicle.row-*` y `row-min`, fila del componente `Icicle`, nota «Explorador en 4.2f», la fila de Ajustes sin «profundidad del icicle» y la nota de 1.4b marcada como sustituida. Verificación: lectura de las secciones.
- [x] 7.5 `AGENTS.md`, `docs/05-desarrollo.md` y `README.md`: comprobar si mencionan la profundidad del icicle y actualizarlos si lo hacen. Verificación: `grep -rn "4 niveles\|profundidad" AGENTS.md README.md docs/05-desarrollo.md` revisado.
- [x] 7.6 Revisión final de `docs/` frente a lo implementado (incluida la sección «Impacto en docs/» de design.md, con cualquier desviación anotada). Verificación: lista de documentos revisados en el informe final.

## 8. Comprobación

- [x] 8.1 `pnpm lint` y `pnpm test` pasan en el Mac. Verificación: salida sin errores.
- [x] 8.2 Comprobación manual en macOS (`pnpm tauri dev` con un análisis real): el icicle llena la columna, más de 4 filas en la carpeta personal, filas que se recortan al estrechar el mapa, ventana baja con la página desplazándose, cambio con el treemap conservando la selección, «reducir movimiento». Verificación: el usuario lo valida.
- [x] 8.3 Comprobación en Windows 11 (pc-juegos): `pnpm lint`, `pnpm test`, `pnpm test:e2e` con las capturas `-win32` regeneradas y revisadas, `bench view` a profundidad 8 (< 16 ms) y la app con un análisis de `C:` al 100 % y al 150 %. Verificación: resultados anotados en `03-planificacion.md`. Hecho el 2026-11-30 en pc-juegos: pasan `pnpm lint`, `pnpm test` y las 447 e2e de la app, con 93 capturas `-win32` regeneradas y revisadas en hojas de contactos (las del icicle como en macOS; algunas de Ajustes y de relanzar como administrador, sin icicle, estaban pendientes de 4.2e). `bench view` a 8 niveles: 0,003 · 0,013 · < 0,001 ms. La app (`tauri dev` con el backend simulado en `C:`, WebView2 a 2,1×, ventana maximizada), medida con UI Automation: 6 filas, la del foco a 101 px físicos y las demás en la proporción 76 : 66 : 58 : 52 : 52 hasta la leyenda, sin desplazar la página. El 150 % no se midió (habría que cambiar el escalado de la pantalla), igual que en 4.2d.
- [x] 8.4 `openspec validate adapt-icicle-depth --strict` pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change adapt-icicle-depth` cuando se cumpla la definición de terminado (03-planificacion §1.3) y marcar 4.2f como hecho.
