# Tasks

## 1. Texto de la cabecera centrado (D1, D2)

- [ ] 1.1 En `ui/src/lib/viz/icicle/draw.ts`, añadir a `Measurer` el método `capHeight(font)` (`actualBoundingBoxAscent` de `measureText('H')`, en caché por fuente; `0,72 × tamaño` si no existe). Se comprueba en `icicle/draw.test.ts` con el contexto de grabación: con y sin `actualBoundingBoxAscent`.
- [ ] 1.2 En `ui/src/lib/viz/treemap/draw.ts` (`drawHeader`), escribir el nombre y el tamaño con `textBaseline = 'alphabetic'` en una línea base `snap(top + (alto + mayúsculas) / 2)`, con `top` y `alto` de la parte visible de la franja (menos el anillo si el bloque está seleccionado). Se comprueba en `treemap/draw.test.ts`: la línea base de la cabecera de una carpeta y la del foco seleccionado dejan el mismo espacio arriba y abajo de las mayúsculas, con un margen de un píxel físico, a `dpr` 2 y 2,1, y el nombre y el tamaño comparten la línea base.
- [ ] 1.3 Comprobarlo a la vista con el backend simulado (`pnpm dev`, `/scan/%2F?scan=instant&viz=treemap`, entrar en `Users`): una captura ampliada de las cabeceras con el mismo espacio arriba y abajo de las mayúsculas, también en la del foco seleccionado.

## 2. Canvas del diseño (D3)

- [ ] 2.1 En `docs/design-hifi/sources/Explorer.dc.html`, el margen de arriba de la cabecera del treemap a 4,5 px cuando el bloque está seleccionado (versión 54). Reexportar las mesas del treemap con el procedimiento de `docs/design-hifi/README.md` (puerto libre comprobado con `curl`, 3.74 como control idéntica) y revisarlas. Anotar la versión 54 en `docs/design-hifi/README.md` y en `docs/04-diseno-ui.md`. Se comprueba viendo las mesas.
- [ ] 2.2 Publicar la versión 54 en el canvas de claude.ai. Se comprueba con la respuesta de la publicación.

## 3. Capturas y documentación

- [ ] 3.1 Ejecutar `pnpm test:e2e` en macOS, regenerar solo las capturas `-darwin` que fallen por la cabecera del treemap y revisarlas una a una. Volver a sacar `pnpm site:shots` y copiar `explorer-{dark,light}-es.png` a `docs/images/explorer-{dark,light}.png`. Se comprueba con `pnpm test:e2e` en verde.
- [ ] 3.2 `docs/02-arquitectura.md`: en el punto de `draw.ts` del treemap, que el texto de la cabecera se centra por la altura de las mayúsculas medida en la parte visible de la franja. Se comprueba leyendo el párrafo.
- [ ] 3.3 `docs/03-planificacion.md`: añadir la fila 4.2e `fix-treemap-header-text` (`folder-explorer`, `design-system`, RF-EXP-8, intercalado por decisión del usuario el 2026-11-30, depende de 4.2 y 4.2d, tamaño S). Se comprueba viendo la fila.
- [ ] 3.4 Revisar `docs/`, `README.md` y `site/` frente a lo implementado. Se espera que `01-funcional`, `05-desarrollo` y los textos de `site/` no cambien. Si algo se desvió, actualizarlo y anotarlo en «Impacto en docs/» del `design.md`.

## 4. Verificación

- [ ] 4.1 `pnpm lint`, `pnpm test` y `pnpm test:e2e` en verde en macOS.
- [ ] 4.2 Comprobación manual en macOS con `pnpm tauri dev` y el análisis real del usuario: las cabeceras del treemap centradas, también la del foco seleccionado al entrar en una carpeta, en los dos temas.
- [ ] 4.3 Comprobación manual en Windows 11 (pc-juegos) con `pnpm tauri dev` en una rama: lo mismo que en la 4.2, y `pnpm test:e2e` allí, regenerando solo las capturas `-win32` que fallen y revisándolas.
- [ ] 4.4 `openspec validate fix-treemap-header-text --strict` sin errores.
