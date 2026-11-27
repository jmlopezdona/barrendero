# Tasks

## 1. Canvas

- [x] 1.1 Tokens de D10 en `tokens.json` (`treemap.*` y, si hacen falta, `toggle.*`) y `pnpm tokens`. Alcance `4.2` y ajuste «vista» en `Explorer.dc.html`, con el selector junto a la ruta y un treemap dibujado desde las semillas del canvas, más los envoltorios `Explorer*.dc.html` de las mesas 3.74–3.80 (design D11):
  - 3.74: icicle con el selector, foco en la raíz;
  - 3.75: treemap en la raíz con `Users` seleccionado;
  - 3.76: treemap en `Downloads` con fichero grande, «Otros ficheros» y tooltip;
  - 3.77: treemap con marcadas y el menú contextual;
  - 3.78: treemap con 2.000 hijos pequeños;
  - 3.79: selector con el foco del teclado;
  - 3.80: Windows 11, treemap en `C:`.

  Pasan `tokens.test.ts` y `design-coverage.test.ts`.

  - *Hecho (canvas versión 45)*: alcance `4.2`, ajustes «vista» y «selector», escenarios `usuarios` y `ficheros-tip`, 7 envoltorios y sus entradas en `canvas.json`; tokens `treemap.*` (ver «Cambios al implementar» del design). Pasan `tokens.test.ts` y `design-coverage.test.ts`.
- [x] 1.2 Exportar las mesas a `docs/design-hifi/` (puerto libre y `curl` antes, ver la memoria de reexportar el canvas).
  - Comprobar que las mesas de control `03-explorador.png`, `03.69` y `04.6` salen idénticas píxel a píxel.
  - Sección «Explorador de 4.2» en `docs/design-hifi/README.md`, con la tabla, la versión del canvas y la lista de regeneradas.
  - Validación del usuario antes de seguir con la UI, en particular: radio de los rects (D7), oscurecido de la cabecera, iconos del selector, hueco de lo recortado y valores de D10. Anotar lo que cambie en «Cambios al implementar» del design.

  - *Hecho (canvas versión 45)*: mesas 3.74–3.80 exportadas, sección «Explorador de 4.2» en el README; las de control (`03-explorador.png`, `03.69` y `04.6`) salen idénticas byte a byte. Validado por el usuario (2026-11-27) sin cambios.

## 2. Lógica pura del treemap

- [x] 2.1 `ui/src/lib/viz/treemap/layout.ts` (D1, D2): `layoutTreemap(view, size, metrics)` con *squarified*, hueco de lo recortado, cabeceras, carpeta lisa sin sitio, `drawn` y qué etiqueta lleva cada rect. Pruebas en vitest (`layout.test.ts`; las etiquetas, en `labelOf`, que se vuelve a calcular en cada fotograma):
  - raíz con `Users` 530 de 776 GB → ≈ 68 % del interior y arriba a la izquierda;
  - suma de áreas de los hijos = área del interior × (Σ hijos / padre), con hueco del 10 %;
  - un solo hijo ocupa todo el interior;
  - 2.000 hijos recortados → solo el foco;
  - relación de aspecto: ningún rect de una vista de ejemplo pasa de la que da *slice-and-dice* y la media queda por debajo de 3;
  - carpeta por debajo de `treemap.nest-min` → lisa y descendientes `drawn = false`;
  - rects por debajo de `treemap.draw-min` → `drawn = false`;
  - etiquetas: cabecera con y sin texto, hoja con dos líneas, una o ninguna;
  - ningún rect se sale de su padre ni se solapa con un hermano (propiedad sobre árboles aleatorios con semilla fija).
- [x] 2.2 `ui/src/lib/viz/treemap/hit.ts` y `keys.ts` (D3, D4, D5). Pruebas en vitest:
  - el punto da el bloque más profundo; en la cabecera del foco, «subir»; en el hueco del foco, el foco sin subir; en el hueco de una carpeta, la carpeta;
  - ←/→ saltan hermanos no dibujados y se paran en el borde del nivel; ↓ al primer hijo dibujado; ↑, Intro, Retroceso y Espacio como `icicle/keys.ts`;
  - un índice no dibujado nunca sale de una acción.
- [x] 2.3 `ui/src/lib/viz/treemap/tween.ts` (D6). Pruebas en vitest:
  - entrar: en t = 0 cada bloque nuevo está dentro del rect viejo del foco nuevo; en t = 1, la disposición nueva;
  - subir: lo contrario;
  - sin bloque común, fundido;
  - misma clave de foco con otra `generation` (tras borrar): comunes de rect viejo a nuevo y lo borrado con alfa 0;
  - con duración 0 («reducir movimiento»), la vista nueva directamente.
- [x] 2.4 `ui/src/lib/viz/treemap/draw.ts` (D7): extraer el rayado de `icicle/draw.ts` a una función compartida sin cambiar su salida (pasa `draw.test.ts` del icicle sin tocarlo). Pruebas en vitest con el contexto que graba las llamadas: color por tipo, cabecera oscurecida con «↑ » fuera de la raíz, «Otros ficheros» con `opacity.other`, borde e icono de fichero, rayado de marcadas, anillo del seleccionado, nada para `drawn = false`.

## 3. Componentes

- [x] 3.1 `ui/src/lib/viz/treemap/Treemap.svelte` (D4, D8): Canvas con `devicePixelRatio`, ancho y alto medidos, capa de `<button>` con tabindex itinerante y `aria-current`, elemento del hueco del foco, tooltip, menú (clic derecho, Mayús+F10, tecla de menú), animación, `onframe` y región viva del anuncio. Mismas propiedades que `Icicle.svelte` salvo `depth`. Pasa `no-literal-text.test.ts` y `pnpm lint`.
- [x] 3.2 `ui/src/lib/components/ViewToggle.svelte` (D9), exportado en `index.ts`: `radiogroup` con tabindex itinerante, ←/→/↑/↓, Inicio, Fin, estados de reposo, elegida, puntero encima y foco. Pasa `no-hardcoded-values.test.ts` y `no-literal-text.test.ts`.
- [x] 3.3 Entrada de `ViewToggle` en `/catalog` con «Icicle» / «Treemap» y la elección a la vista. Pruebas en `ui/e2e/components.dev.test.ts`: clic, teclado (→, ←, Inicio, Fin, un solo punto de Tab), atributos ARIA y una captura de cada estado.
- [x] 3.4 `docs/04-diseno-ui.md`: §2.4 con los tokens de D10 y §2.6 con las filas `Treemap` y `ViewToggle` (sustituyen a las de «hito 4»). Verificar que coinciden con `tokens.json` y con los componentes.

## 4. Explorador

- [x] 4.1 `ui/src/lib/explore/map-view.ts` (D9): leer y guardar `barrendero.explorer.mapView` con un `Storage` inyectado. Pruebas en vitest: ida y vuelta, valor ilegible → `icicle`, sin `localStorage` no falla. `?viz=treemap|icicle` en el mock con prioridad y sin escribir (prueba en vitest de la función que decide la vista inicial).
- [x] 4.2 Textos en `es.ts` y `en.ts`: nombre del grupo («Vista del mapa» / «Map view») y las opciones («Icicle» / «Treemap»; nombre accesible del treemap si difiere de «Mapa de carpetas»). Glosario de `04-diseno-ui.md` §2.9. Compila con los dos diccionarios.
- [x] 4.3 `+page.svelte`: selector a la derecha de la ruta, props comunes del mapa construidas una vez, `{#if}` entre `Icicle` y `Treemap`, `.map` estirado con el treemap (D8) y la preferencia leída al montar y escrita al elegir. Ninguna prueba e2e existente cambia de comportamiento.
- [x] 4.4 Regenerar las capturas `-darwin` de Playwright del Explorador que cambian por el selector y revisar una a una que solo cambia la línea de la ruta. Pasa `pnpm test:e2e`.

  - *Hecho*: ninguna captura del Explorador cambió (no incluyen la línea de la ruta). Cambiaron por la tarjeta de `ViewToggle`, medio píxel más abajo en `/catalog`: `catalog`, `components`, `drive-cards`, `cart-bars` y `cart-bars-open` (solo las `-darwin`). El selector lee `?viz=` de la URL con la que se cargó la app (`launchSearch` del mock), como el resto de parámetros del backend simulado.
- [x] 4.5 Pruebas e2e nuevas (`ui/e2e/treemap.test.ts`) con el mock, cubriendo los escenarios del delta de `folder-explorer`:
  - cambiar de vista conserva foco, selección, marcadas, tarjeta, lista y «Para borrar», pidiendo solo la vista del mismo foco con la profundidad del mapa (5 el treemap, 4 el icicle);
  - la vista se recuerda al abrir otro análisis en la misma página (como en `panel-width.test.ts`) y sin preferencia abre el icicle;
  - clic para entrar, en la cabecera del foco para subir, en el hueco del foco para seleccionar, en un fichero;
  - teclado: Tab una vez, ←/→, ↓, ↑, Intro, Retroceso, Espacio; anuncios accesibles;
  - menú contextual (clic derecho y Mayús+F10) y marcar desde el treemap;
  - selección compartida con la lista;
  - borrar con el treemap a la vista: anima y quita el bloque sin reanalizar;
  - 2.000 hijos; foco profundo con la ruta en varias líneas y el selector visible;
  - alto: a 1440 × 900 sin scroll de página; arrastrar el divisor redibuja sin pedir vista;
  - capturas comparadas con las mesas 3.75–3.79.
- [x] 4.6 En `ui/e2e/i18n.test.ts`, el selector y el treemap con `?lang=en` («Map view», anuncio de un bloque en inglés).
- [x] 4.7 Fluidez (RNF-2): en `ui/e2e/perf.test.ts`, navegar con `?tree=huge&viz=treemap` y comprobar que la mediana de `recordFrame` queda por debajo de 16 ms y la vista aparece en menos de 100 ms. Si falla, caché de etiquetas (design, «Risks») y volver a medir.

  - *Hecho (2026-11-27, MacBook)*: mediana de 1,5 ms por fotograma (máximo 3,7 ms) y 0,4 ms por vista con el treemap; no hace falta la caché de etiquetas.
- [x] 4.8 `docs/04-diseno-ui.md`: §2.6 nota «Explorador en 4.2», §2.7 teclado del treemap y del selector, §3 estados del Explorador con el treemap. Verificar que coinciden con lo implementado.

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RF-EXP-8 detallado (anidado con cabeceras, *squarified*, mismos niveles, hueco, carpeta lisa, cabecera del foco sube, selector junto a la ruta, vista recordada) y decisión 22 de §7 (2026-11-27).
- [x] 5.2 `docs/02-arquitectura.md`: §3 con `lib/viz/treemap/` (y sin la nota «treemap en el hito 4» del icicle), §6 con la entrada «Treemap» descrita y `?viz=` en el backend simulado, §7 con la prueba de fluidez del treemap.
- [x] 5.3 `docs/03-planificacion.md`: fila 4.2 con el detalle del change y el paso en §5 (adelantado a 3.4 por decisión del usuario).
- [x] 5.4 `docs/04-diseno-ui.md` §4: estado del canvas con las mesas 3.74–3.80 y su versión.
- [x] 5.5 `docs/design-hifi/`: comprobar que las mesas 3.74–3.80 y su sección del README (hechas en 1.2) coinciden con lo implementado; reexportar las que hayan cambiado.
- [x] 5.6 `AGENTS.md` y `README.md`: `?viz=treemap|icicle` en las notas del backend simulado.
- [x] 5.7 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones. Revisar también `README.md` y `AGENTS.md`.

## 6. Verificación

- [x] 6.1 En el MacBook pasan `pnpm lint`, `pnpm test` y `pnpm test:e2e`.
  - *Hecho (2026-11-27, MacBook)*: `pnpm lint`, `pnpm test` (Rust: 266 del núcleo y 74 de la app; 614 de vitest; 32 de scripts) y `pnpm test:e2e` (310) pasan.
- [x] 6.2 Comprobación manual en macOS (MacBook), con `pnpm tauri dev` y con el `.dmg` de `pnpm release` (`--allow-dirty`), sobre el análisis de la unidad de arranque:
  - cambiar de vista con foco, selección y marcadas, y que se conservan;
  - entrar, subir por la cabecera y por la ruta, el hueco del foco;
  - teclado completo y VoiceOver en el selector y en el treemap;
  - menú contextual, marcar, borrar a la Papelera, deshacer y vaciar con el treemap a la vista;
  - fluidez de la animación;
  - cerrar y reabrir la app: abre en la última vista;
  - monitor externo maximizado, ventana estrecha (960 px) y divisor del panel.
- [x] 6.3 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e`, con las capturas `-win32` regeneradas y revisadas;
  - con el `.exe` instalado, lo mismo que en macOS, con Narrador;
  - el escalado de pantalla al 125 % o al 150 %.
- [x] 6.4 `openspec validate add-treemap-view --strict` pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-treemap-view` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Modifica las specs `folder-explorer` y `design-system`. Marcar 4.2 como hecho en la tabla de hitos.
