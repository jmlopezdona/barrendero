# Tasks

## 1. Diseño en el canvas

- [x] 1.1 Alinear los tipos de `seedMac` y `seedWin` de `Explorer.dc.html` con las reglas del núcleo (`~/Library/Developer` Desarrollo, `Application Support/Docker` Cachés, `.iso` Aplicaciones, y lo que difiera de `ui/fixtures/trees/macos.json` y `windows.json`) y reexportar las mesas 3 y 3.1–3.8 cuyos colores cambien. Verificar comparando los tipos de cada bloque del canvas con los fixtures
- [x] 1.2 Añadir a `Explorer.dc.html` el ajuste `alcance = "1.4b"` y crear las mesas 3.9–3.18 de D1 (normal, foco profundo y nombres largos, 1 hijo / 2.000 hijos, tooltip, cargando, parcial, sin análisis, Windows 11) con los tokens nuevos de D2. Verificar que el usuario valida las mesas antes de seguir con el grupo 4
- [x] 1.3 Exportar las mesas 3.9–3.18 a `docs/design-hifi/` con el método de su `README.md` (una mesa sin cambios sale idéntica píxel a píxel), guardar las fuentes y la versión del canvas en `sources/` y añadir las filas a «Explorador · estados» del `README.md`. Verificar que `design-coverage.test.ts` pasa con las fuentes nuevas

## 2. Tokens y componentes base

- [x] 2.1 Añadir a `tokens.json` `icicle.row-0..4`, `icicle.gap`, `icicle.label-min`, `icicle.pad-min`, `opacity.other` y `tooltip.max` (D2), ejecutar `pnpm tokens` y mostrarlos en `/catalog`. Verificar con `tokens.test.ts` y viéndolos en `pnpm dev`
- [x] 2.2 Mover `truncateMiddle` a `ui/src/lib/format/path.ts` y actualizar sus usos. Verificar con `pnpm test` (pruebas existentes de `paths`/`PathBox` sin cambios de resultado)
- [x] 2.3 Crear `Legend` (D3) con muestras `kind.*` decorativas y elemento de fichero opcional, exportarlo en `index.ts` y añadirlo a la sección «Componentes» de `/catalog`. Verificar con una captura y una prueba de accesibilidad (lista con nombre, muestras `aria-hidden`) en `ui/e2e/components.dev.test.ts`
- [x] 2.4 Crear `placeTooltip` (función pura, reflejo en cada eje) con pruebas vitest y el componente `Tooltip` (D3), exportarlo y añadirlo a `/catalog` con una variante junto al borde. Verificar con vitest y con capturas en `components.dev.test.ts`; `no-hardcoded-values.test.ts` y `no-literal-text.test.ts` pasan

## 3. Lógica del icicle (TypeScript puro)

- [x] 3.1 `ui/src/lib/viz/icicle/layout.ts`: de `View` + ancho + alturas a bloques en px con `showLabel`, `pad` y tramos por fila. Verificar con vitest: el foco ocupa todo el ancho, hijos contiguos dentro de su padre, etiqueta solo a partir de `icicle.label-min`, casos de 1 hijo y de foco sin hijos visibles
- [x] 3.2 `hit.ts`: bloque bajo un punto por fila y búsqueda binaria. Verificar con vitest (bordes de bloque, huecos, fuera del icicle) y que coincide con una búsqueda lineal en vistas aleatorias del mock
- [x] 3.3 `tween.ts`: emparejado por id (y «Otros ficheros» por carpeta), transformación al entrar y al subir, fundido de los que no casan, curva `cubic-bezier(.2,.8,.2,1)` y duración 0 con «reducir movimiento». Verificar con vitest: en t = 0 coincide con la vista anterior transformada, en t = 1 con la nueva
- [x] 3.4 `keys.ts`: ←/→ en la fila, ↓ primer hijo visible, ↑ padre, Intro entra solo en carpetas con hijos, Retroceso sube. Verificar con vitest sobre la vista de `macos.json` (p. ej. → desde `Users` da `Applications`; Intro sobre un fichero no hace nada)
- [x] 3.5 `draw.ts`: dibujo de bloques con color, opacidad, borde de fichero, anillo de selección, etiquetas recortadas con caché de `measureText`, icono de fichero y «↑ ». Verificar con vitest sobre un contexto simulado (orden y número de llamadas, recorte de etiquetas) y, visualmente, en el grupo 5

## 4. Componente `Icicle` y estado del Explorador

- [x] 4.1 `Icicle.svelte`: Canvas con `devicePixelRatio`, `ResizeObserver`, animación con `requestAnimationFrame`, espera a `document.fonts.ready`, tooltip al pasar el puntero (oculto al salir, al hacer clic y con Esc). Verificar en una página de desarrollo de `/catalog` con la vista de `macos.json`
- [x] 4.2 Capa accesible (D4): un botón por bloque con `aria-label`, tabindex itinerante, `aria-current` en el seleccionado, teclas de `keys.ts` y región `aria-live` que anuncia el foco. Verificar con Playwright: Tab entra una sola vez en el icicle, las flechas mueven la selección y el anuncio cambia al entrar
- [x] 4.3 `ui/src/lib/explore/`: estado (`focus`, selección, vista actual y anterior, descarte de respuestas viejas), `cardTexts`, `crumbs`, `tooltipPath` y `headerMeta`, recibiendo `t` y el idioma. Verificar con vitest en es y en, con rutas de macOS y de Windows (`C:\Users\ana\AppData`), porcentaje del disco y «Otros ficheros» seleccionado

## 5. Pantalla Explorador

- [x] 5.1 Añadir los textos de D7 a `es.ts` y `en.ts` (tipos, «Otros ficheros», cabecera, barra, tarjeta, ayuda, anuncios, nombres accesibles, `treeErrors.*`) y los términos nuevos al glosario de `docs/04-diseno-ui.md` §2.9. Verificar con `pnpm lint` (las claves de `en.ts` coinciden) y `i18n.test.ts`
- [x] 5.2 Reescribir `ui/src/routes/explore/[scanId]/+page.svelte` (D5): carga con esqueleto, cabecera (volver y cerrar, nombre, meta, «Análisis parcial», «Reanalizar»), barra En uso / Libre, migas, icicle, leyenda, ayuda y tarjeta de selección. Verificar con `pnpm dev` comparando con las mesas 3.9, 3.15 y 3.16
- [x] 5.3 Estados de error: `scanNotOpen` → «No hay ningún análisis abierto» + «Volver a Unidades»; otros `TreeError` con su texto. Unidad que ya no está: nombre por la ruta y sin barra. Verificar con Playwright (recarga en el mock y `?drives=` sin la unidad)
- [x] 5.4 Pantalla Analizando: navegar a `/explore/<scanId>` guardando la hora del análisis en `sessionStorage`, sin `rememberResult`; borrar `ui/src/lib/scan/session.ts` y los textos `results.*` sin uso. Verificar con `scan.test.ts` (completo y «Explorar resultados parciales» llegan al Explorador)
- [x] 5.5 Capturas Playwright por estado en `ui/e2e/explore.test.ts` (normal, foco profundo con `?tree=edge-cases`, nombres largos, 1 hijo, 2.000 hijos, ficheros grandes en `Downloads`, tooltip, cargando, parcial, sin análisis, Windows con `?tree=windows`) y recorridos de clic (entrar, subir por la fila 0, migas, seleccionar fichero) y de teclado. Verificar con `pnpm test:e2e` y comparando cada captura con su mesa de `docs/design-hifi/`
- [x] 5.6 Capturas en inglés del Explorador (normal y sin análisis) en `ui/e2e/i18n.test.ts`; si un texto no cabe, acortarlo en `en.ts`. Verificar con `pnpm test:e2e`

## 6. Rendimiento (RNF-2)

- [x] 6.1 `?tree=huge` en `mock-tree.ts` (D6): 2 M de carpetas generadas en código con semilla fija; pasar a arrays tipados si la arena de objetos no aguanta, y anotarlo en D6. Verificar con vitest que tiene 2 M de nodos, que cumple el contrato de vista (≤ 1.400 bloques) y que se construye en < 3 s
- [x] 6.2 `ui/e2e/perf.test.ts`: con `huge`, entrar y subir 20 veces midiendo el tiempo de dibujo de cada fotograma y del clic a la vista nueva (`window.__barrenderoIcicleStats`, solo en el mock). Verificar mediana < 16 ms y < 100 ms en el MacBook y en el PC con Windows, y anotar los resultados en D6 y en `docs/02-arquitectura.md` §7

## 7. Documentación

- [x] 7.1 `docs/01-funcional.md`: RF-EXP-5 (segmentos de borrado con el hito 2), RF-EXP-7 (flechas, Intro y Retroceso del icicle desde 1.4b) y RF-SCN-4 (sin pantalla provisional). Verificar que coincide con las specs del change
- [x] 7.2 `docs/02-arquitectura.md` §6 y §7: módulo `lib/viz/icicle`, capa accesible, `lib/explore/`, Analizando sin `session.ts`, `?tree=huge`, pruebas y medición. Verificar que los nombres de módulos y ficheros existen
- [x] 7.3 `docs/03-planificacion.md`: fila 1.5 sin las flechas del icicle (quedan la lista y Espacio) y nota de la decisión del usuario. Verificar coherencia con la fila 1.4b
- [x] 7.4 `docs/04-diseno-ui.md`: §2.4 tokens nuevos, §2.6 `Legend`, `Tooltip` e `Icicle` hechos en 1.4b, §2.7 teclado del icicle, §4 nivel 2 con las mesas 3.9–3.18. Verificar que la tabla de componentes coincide con `index.ts`
- [x] 7.5 `ui/fixtures/README.md`: árbol `huge` y quitar la nota de alinear el canvas. Verificar que `?tree=huge` funciona tal como está escrito

## 8. Verificación final

- [x] 8.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [x] 8.2 Actualizar `README.md` (estado del proyecto: el Explorador funciona). Verificar que los comandos citados se ejecutan tal como están escritos
- [x] 8.3 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado y anotarlo allí
- [x] 8.4 Comprobación manual en macOS (MacBook), en `pnpm tauri dev`: analizar «Macintosh HD», llegar al Explorador, entrar y subir con clic, migas y teclado (con VoiceOver: anuncios de bloques y del foco), tooltip, tarjeta de selección con rutas reales, «Reanalizar», volver a Unidades, recargar la ventana (el Explorador sigue funcionando porque el árbol está en Rust), «reducir movimiento» activado, y que la animación no se entrecorta con el disco real (RNF-2). Verificar anotando lo comprobado en esta tarea
  - *Comprobado (2026-11-25)*: lo validó el usuario a mano en el MacBook con `pnpm tauri dev` (p. ej. `~/Development/personal/utils/barrendero`: 16,5 GB, «3,3 % del disco · Desarrollo», que coincide con `du` y con los 494 GB del disco).
- [x] 8.5 Comprobación manual en Windows 11: `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan con las capturas `-win32` regeneradas y `perf.test.ts` medido; en `pnpm tauri dev`, analizar `C:`, rutas `C:\…` en la tarjeta y el tooltip, clic, migas, teclado con Narrador, «Reanalizar», volver a Unidades, «Mostrar animaciones» desactivado en Configuración, y fluidez con el disco real. Verificar anotando lo comprobado en esta tarea
  - *Comprobado (2026-11-25, worktree temporal `C:\Users\ana\Development\barrendero-wip` con el cambio aplicado)*: `pnpm lint`, `pnpm test` (319 vitest y Rust) y `pnpm test:e2e` (111) pasan; capturas `-win32` del Explorador, `explorer-parts`, `en-explore-*`, catálogo y componentes generadas y revisadas; `perf.test.ts` con 2 M de carpetas: mediana de 0,6 ms por fotograma y 0,2 ms por vista. El resto (`pnpm tauri dev` con `C:`, Narrador, «Mostrar animaciones» y fluidez con el disco real) lo validó el usuario a mano en el PC con Windows. Worktree, tarea programada y temporales borrados después.
- [x] 8.6 Ejecutar `openspec validate add-icicle-explorer --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-icicle-explorer` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo se amplían `folder-explorer` y `design-system`, se retira «Resultados provisionales» de `disk-scan` y se marca 1.4b como hecho en la tabla del hito 1 y en §5 «Siguiente paso» (→ `/openspec-propose add-folder-panel`, 1.5).
