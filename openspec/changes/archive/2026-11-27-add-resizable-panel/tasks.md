# Tasks

## 1. Canvas

- [x] 1.1 Mesas 3.69–3.73 del Explorador (alcance `3.3c`, design D7) en `Explorer.dc.html`, con un ajuste del ancho de la mesa, otro del estado del divisor y envoltorios `Explorer*.dc.html`. Antes, añadir a `tokens.json` los tokens de D6 y ejecutar `pnpm tokens`. Las mesas:
  - 3.69: 2560 × 1440 con el panel automático;
  - 3.70: puntero sobre el divisor;
  - 3.71: arrastrando a 560 px;
  - 3.72: foco de teclado;
  - 3.73: Windows 11 a 2560 px.

  Pasan `tokens.test.ts` y `design-coverage.test.ts`.
- [x] 1.2 Exportar las mesas a `docs/design-hifi/` (puerto libre y `curl` antes, ver la memoria de reexportar el canvas).
  - Comprobar que las mesas de control `03-explorador.png` y `03.27` salen idénticas píxel a píxel.
  - Actualizar `docs/design-hifi/README.md` con la sección «Explorador de 3.3c», la tabla y la versión del canvas.
  - Validación del usuario antes de seguir con la UI, incluida la duda de D4: ¿divisor invisible en reposo o con línea visible?

  - *Hecho (canvas versión 39)*: mesas 3.69–3.73 exportadas, sección «Explorador de 3.3c» en el README. Las de control (`03-explorador.png`, `03.27-windows.png` y `03.64-avisos.png`) salen idénticas píxel a píxel. El usuario decidió el divisor invisible en reposo y validó el resultado en macOS (2026-11-27).

## 2. Lógica pura del ancho del panel

- [x] 2.1 `ui/src/lib/explore/panel-width.ts` (D1): `layout(bodyWidth, saved, limits)`, el paso, el máximo y la vuelta al automático, con los límites de `tokens.ts`. Pruebas en vitest (`panel-width.test.ts`):
  - 960, 1020, 1376, 2496 y 3000 px sin preferencia guardada (`column`, `row` justo en el límite, 360, 624 y 720);
  - una proporción guardada dentro y fuera de los mínimos;
  - el máximo nunca menor que el mínimo;
  - el paso limitado en los dos extremos.
- [x] 2.2 Persistencia de la proporción (D3): leer, guardar y borrar `barrendero.explorer.panelShare` con un `Storage` inyectado, como `lib/permissions/banner.ts`. Pruebas en vitest:
  - ida y vuelta;
  - un valor ilegible, 0, 1 o negativo se trata como ausente;
  - borrar al volver al automático;
  - sin `localStorage` disponible no falla.

## 3. Componente `Splitter`

- [x] 3.1 `ui/src/lib/components/Splitter.svelte` (D4), exportado en `index.ts`. Pasa `no-hardcoded-values.test.ts` y `no-literal-text.test.ts`. El componente tiene:
  - `value`, `min`, `max` y `edge`;
  - `label`, `step` y `largeStep`;
  - `onchange`, `oncommit` y `onreset`;
  - arrastre con Pointer Events y `setPointerCapture`;
  - doble clic;
  - teclado ←/→ (con Mayús), Fin e Inicio;
  - `role="separator"`, `aria-orientation` y los valores ARIA;
  - los estados de reposo, puntero encima, arrastrando y foco.
- [x] 3.2 Entrada en `/catalog`: dos zonas con el divisor entre ellas y su valor a la vista. Pruebas en `ui/e2e/components.dev.test.ts`:
  - arrastrar 50 px cambia el valor y se limita a `min` y `max`;
  - con el teclado, ←, Mayús+←, Fin e Inicio (avisa del reset);
  - doble clic avisa del reset;
  - los atributos ARIA;
  - una captura de cada estado.
- [x] 3.3 `docs/04-diseno-ui.md`: §2.4 con los tokens de D6 y §2.6 con la fila de `Splitter` en el inventario de componentes. Verificar que coinciden con `tokens.json` y con el componente.

## 4. Explorador

- [x] 4.1 Textos «Ancho del panel» / «Panel width» en `ui/src/lib/i18n/messages/es.ts` y `en.ts` (`explore.panelWidth`), y la entrada en el glosario de `04-diseno-ui.md` §2.9. Compila con los dos diccionarios y pasa la prueba de i18n.
- [x] 4.2 Cuerpo del Explorador en `+page.svelte`:
  - medir `.body`, usar `layout` y quitar `flex-wrap` y los `flex` fijos de `.map` y `.side`;
  - pintar el `Splitter` solo en modo `row`, con `edge="end"`;
  - `onchange` actualiza el ancho, `oncommit` guarda la proporción y `onreset` la borra.

  Pasa `pnpm test:e2e` sin diferencias en ninguna captura existente a 1440 px.
- [x] 4.3 Pruebas e2e en `ui/e2e/panel.test.ts` (o en un `panel-width.test.ts` nuevo) con el mock:
  - a 1440 px, el panel mide 360 px;
  - a 2560 px, 624 px;
  - a 960 px, el panel va debajo y no hay divisor;
  - arrastrar 200 px a la izquierda deja el panel en 560 px y los límites se respetan;
  - doble clic e Inicio vuelven al automático;
  - ← tres veces da 408 px;
  - la proporción se mantiene tras recargar la página y al pasar de 2560 a 1440 px;
  - estrechar a 960 px y volver a ensanchar recupera la proporción.

  Capturas comparadas con las mesas 3.69–3.72.
- [x] 4.4 Orden de Tab y accesibilidad: el divisor queda entre el icicle y el panel. Actualizar las pruebas e2e de teclado del Explorador que recorren con Tab. Probar el nombre accesible en `ui/e2e/i18n.test.ts` con `?lang=en` («Panel width»).
- [x] 4.5 Fluidez del arrastre (D5): con el árbol simulado de 2 M de carpetas, arrastrar el divisor mantiene los fotogramas del icicle por debajo de 16 ms. Prueba e2e con `recordFrame`, como la de RNF-2. Si falla, agrupar `onchange` con `requestAnimationFrame` y volver a medir.
- [x] 4.6 `docs/04-diseno-ui.md`: §2.7 con el divisor y el teclado, y §3 con los estados del Explorador «panel ensanchado» y «divisor con el puntero encima, arrastrando o con el foco». Verificar que coinciden con lo implementado.

## 5. Documentación

- [x] 5.1 `docs/01-funcional.md`: RF-EXP-4 añade el ancho del panel (automático entre 360 y 720 px, arrastrable, recordado y con vuelta al automático) y §7 añade la decisión 17 (2026-11-27).
- [x] 5.2 `docs/02-arquitectura.md`: `panel-width.ts` en el árbol de `src/lib/explore/` y la entrada «Ancho del panel» (3.3c) en la lista de módulos de la UI.
- [x] 5.3 `docs/03-planificacion.md`: fila 3.3c `add-resizable-panel` en el hito 3 (depende de 1.5 y 2.2), su arista en el grafo de dependencias y el paso en §5.
- [x] 5.4 `docs/04-diseno-ui.md` §4: el estado del canvas con las mesas 3.69–3.73 y su versión.
- [x] 5.5 `docs/design-hifi/`: comprobar que las mesas 3.69–3.73 y su sección del README (hechas en 1.2) coinciden con lo implementado.
- [x] 5.6 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones. Revisar también `README.md` y `AGENTS.md`.

## 6. Verificación

- [x] 6.1 En el MacBook pasan `pnpm lint`, `pnpm test` y `pnpm test:e2e`.
  - *Hecho (2026-11-27, MacBook)*: `pnpm lint`, `pnpm test` (Rust: 228 del núcleo y 67 de la app; 505 de vitest; scripts) y `pnpm test:e2e` (260) pasan.
- [x] 6.2 Comprobación manual en macOS (MacBook), con `pnpm tauri dev` y con el `.dmg` de `pnpm release` (`--allow-dirty`):
  - en el monitor externo maximizado, el panel crece solo;
  - arrastrar el divisor con el ratón y con el trackpad, y el doble clic;
  - el teclado (Tab, ←/→, Mayús, Fin, Inicio);
  - cerrar y reabrir la app, y el ancho se mantiene;
  - pasar la ventana del monitor externo a la pantalla del portátil;
  - estrechar hasta 960 px;
  - VoiceOver en el divisor.
  - *Validado por el usuario en macOS (2026-11-27)*.
- [ ] 6.3 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e`, con las capturas `-win32` regeneradas y revisadas;
  - con el `.exe` instalado: el arrastre, el doble clic, el teclado y el ancho recordado tras reabrir;
  - el escalado de pantalla al 125 % o al 150 %;
  - estrechar hasta 960 px;
  - Narrador en el divisor.
- [x] 6.4 `openspec validate add-resizable-panel --strict` pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-resizable-panel` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Modifica las specs `folder-explorer` y `design-system`. Marcar 3.3c como hecho en la tabla de hitos.
