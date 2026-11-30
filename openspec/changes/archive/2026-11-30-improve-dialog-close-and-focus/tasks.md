# Tasks

## 1. Tokens del botón secundario (D4)

- [x] 1.1 Añadir el grupo `button` (`secondary-surface`, `secondary-border`, `secondary-border-hover`) a `theme.dark` y `theme.light` de `ui/src/lib/design/tokens.json`, con los valores de partida de D4 y su `$description`, y ejecutar `pnpm tokens`. Se comprueba con `tokens.test.ts` (mismas claves en los dos temas y generados al día) y viendo los tokens en `/catalog` con `pnpm dev`.
- [x] 1.2 `docs/04-diseno-ui.md`: añadir los tres tokens a las tablas de color del tema oscuro y del claro, con su uso («Botón secundario: relleno», «borde», «borde con el puntero encima»). Se comprueba leyendo las dos tablas frente a `tokens.json`.

## 2. Botón secundario con relleno (D4)

- [x] 2.1 En `ui/src/lib/components/Button.svelte`, dar a `secondary` sin tono el relleno `--bz-button-secondary-surface`, el borde `--bz-button-secondary-border` y, con el puntero encima, `--bz-button-secondary-border-hover`. Las secundarias con tono `accent`, `danger` e `inverse` no cambian, y el estado deshabilitado se queda sin relleno. Se comprueba con `no-hardcoded-values.test.ts` y en `/catalog`, en oscuro y en claro.
- [x] 2.2 En `ui/src/lib/components/IconButton.svelte`, usar los mismos tres tokens en la variante `outline`. Se comprueba en `/catalog` poniéndolo junto a un `Button` secundario.
- [x] 2.3 En `ui/e2e/components.dev.test.ts`, comprobar que el `Button` secundario tiene un relleno distinto de `bg.surface` y el borde de `button.secondary-border` en los dos temas, que uno con tono no tiene ese relleno y que `IconButton` `outline` coincide con el secundario. Regenerar y revisar una a una las capturas del catálogo que cambien. Se comprueba con `pnpm test:e2e` en verde.
- [x] 2.4 `docs/04-diseno-ui.md`: actualizar las filas de `Button` (secundario con relleno y borde de `button.secondary-*`; con tono, sin cambios) e `IconButton` (con borde como el secundario) de la tabla de componentes. Se comprueba leyendo las dos filas.

## 3. `Dialog`: la X y el foco en el diálogo (D1, D2, D3)

- [x] 3.1 En `ui/src/lib/components/Dialog.svelte`, añadir la propiedad obligatoria `closeLabel` y un `IconButton` `ghost` `dense` con el icono `X` al final de `.header`, alineado arriba a la derecha. No se pinta con `locked`, y su clic sigue el mismo camino que Esc (`open = false` y `onclose?.()`). Actualizar el comentario de cabecera del componente. Se comprueba con `svelte-check` (falla si una pantalla no pasa `closeLabel`) y con la 3.4.
- [x] 3.2 En `Dialog.svelte`, hacer que `focusInside()` enfoque siempre el `<dialog>`, al abrir y al cambiar `contentKey`, y quitar `initialFocus`. Se comprueba con la 3.4.
- [x] 3.3 En `Dialog.svelte`, hacer que `handleKeydown` gestione todo Tab y Mayús+Tab con la lista de enfocables actual (un punto por grupo de radios). Desde el `<dialog>`, Tab va a la X y Mayús+Tab al último, y en los extremos da la vuelta. Se comprueba con la 3.4.
- [x] 3.4 En `ui/e2e/components.dev.test.ts`, con los diálogos del catálogo, comprobar:
  - al abrir con un clic y con Intro, el foco está en el `role="dialog"` y ningún botón está enfocado;
  - Intro al abrir no ejecuta nada;
  - Tab lleva a la X, Mayús+Tab desde el diálogo al último elemento, y Tab da la vuelta;
  - la X tiene el nombre «Cerrar», cierra como Esc y devuelve el foco a quien abrió el diálogo;
  - con `locked` no hay X;
  - al cambiar `contentKey` el foco vuelve al diálogo.

  Se comprueba con `pnpm test:e2e` en verde.
- [x] 3.5 En `ui/src/routes/catalog/Components.svelte`, pasar `closeLabel` a todos los diálogos del catálogo y quitar `initialFocus` y `data-cancel`, así como los otros ganchos que ya no se usen. Regenerar y revisar las capturas del catálogo con diálogo. Se comprueba con `pnpm lint` y `pnpm test:e2e`.
- [x] 3.6 `docs/04-diseno-ui.md`: actualizar la fila de `Dialog`: X con `closeLabel`, foco en el diálogo al abrir y al cambiar de paso, Tab gestionado por el diálogo, sin `initialFocus`, y sin X con `locked`. Actualizar también el punto «Los diálogos (`Dialog`…)» del apartado de accesibilidad. Se comprueba leyendo los dos párrafos frente al spec `design-system`.

## 4. Diálogos de las pantallas: la X, el foco y «Cerrar» principal (D3, D5)

- [x] 4.1 Hacer este cambio en `explore/[scanId]/+page.svelte`, `scan/[id]/+page.svelte`, `SettingsDialog.svelte`, `Suggestions.svelte` y `AiReportDialog.svelte`:
  - pasar `closeLabel={t.common.close}` a cada `Dialog`;
  - quitar `initialFocus` y los `data-cancel`, `data-close` y `data-initial` que ya no se usen.

  Se comprueba con `pnpm lint` (incluye `svelte-check` y `no-literal-text.test.ts`).
- [x] 4.2 Aplicar la tabla de D5:
  - «Cerrar» pasa a `variant="primary"` en Ajustes, en Avisos del análisis (Explorador y Analizando), en «Ver lo que se envió» de Sugerencias y en el resultado y el rechazo del borrado;
  - «Volver al informe» pasa a principal en la vista «lo enviado» de «¿Qué es esto?»;
  - «Eliminar definitivamente…» y «Volver a Unidades» siguen como secundarios.

  Se comprueba con la 4.3.
- [x] 4.3 Actualizar las comprobaciones de foco al abrir de `ui/e2e` (unas 11: borrado, vaciar la Papelera, volver a analizar, Ajustes, avisos, relanzar, IA y Sugerencias): el foco está en el diálogo y no en un botón. Añadir:
  - «Intro al abrir no borra», en la confirmación del borrado (también con ⌘⌫ / Supr) y en la de vaciar la Papelera, comprobando que el backend simulado no recibe nada;
  - «la X cancela», al volver a analizar y al preguntar a Claude;
  - «la X cierra sin borrar», en la confirmación desde «Para borrar» y desde Sugerencias;
  - que «Cerrar» es el botón principal, en Ajustes, en Avisos del análisis y en el resultado del borrado.

  Se comprueba con `pnpm test:e2e` en verde.
- [x] 4.4 Ampliar las pruebas de ruta protegida rechazada por el backend (`folder-deletion` y `cleanup-suggestions`): el diálogo dice que no se ha borrado nada, «Cerrar» es el botón principal y, al cerrarlo con la X, el carrito no ha cambiado. Se comprueba con `pnpm test:e2e`.
- [x] 4.5 Regenerar en macOS las capturas `-darwin` de Playwright que cambien (diálogos y botones secundarios) y revisarlas una a una. Las que no tienen diálogo ni secundario neutro deben salir idénticas. Se comprueba con `pnpm test:e2e` en verde sin `--update-snapshots`.
- [x] 4.6 `docs/04-diseno-ui.md`, apartado de accesibilidad y notas de pantallas: cambiar «el foco en «Cancelar»» por «el foco va al diálogo, sin nada resaltado; el primer Tab lleva a la X». Afecta al borrado (2.3b), a vaciar la Papelera (2.5), a volver a analizar (3.4), a Ajustes (3.5) y a la IA (4.4a). Añadir también la regla de «Cerrar» principal (spec «Botones de un diálogo»). Se comprueba buscando «foco en «Cancelar»» y «Cancelar» con el foco» en `docs/04-diseno-ui.md` sin que quede ningún resultado.

## 5. Canvas y capturas del diseño

- [x] 5.1 Actualizar el canvas (nueva versión):
  - la X arriba a la derecha en el diálogo de `Main`, `Scan`, `Explorer`, `Sugerencias` y `DesignSystem`;
  - el secundario con `button.secondary-*` en `PALETTES.oscuro` y `PALETTES.claro`;
  - «Cerrar» principal según D5;
  - en los diálogos, ningún botón con anillo de foco, salvo la mesa 6.4, que enseña el foco del teclado.

  Validar los valores de los tokens con el usuario antes de reexportar. Se comprueba con `design-coverage.test.ts` (todo color del canvas tiene token).
- [x] 5.2 Reexportar a `docs/design-hifi/` las mesas de «Estados y capturas» del `design.md` y las demás con un secundario neutro que cambien. Revisarlas una a una y comprobar que las mesas de control salen idénticas. Actualizar `docs/design-hifi/README.md` con la nota de la versión y `sources/` con los `.dc.html` y el `canvas.json`. Se comprueba viendo las capturas nuevas frente a la app en el mock.

## 6. Planificación y web pública

- [x] 6.1 `docs/03-planificacion.md`: añadir la fila **4.2e** `improve-dialog-close-and-focus` en el Hito 4, con estos datos:
  - capacidades `design-system`, `folder-deletion`, `cleanup-suggestions`, `app-settings`, `folder-explorer`, `disk-scan` y `ai-explain`;
  - RNF-5, RNF-7, RNF-9, RF-DEL-3, RF-DEL-7, RF-SCN-7 y RF-SET-1;
  - intercalado por decisión del usuario el 2026-11-30;
  - depende de 0.3, 2.3b, 2.5, 3.5, 3.6 y 4.4a;
  - tamaño M.

  Se comprueba viendo la fila en la tabla.
- [x] 6.2 Ejecutar `pnpm site:shots` y revisar las capturas de `site/`, y regenerar `docs/images/explorer-{dark,light}.png` si muestran un botón secundario neutro (árbol `demo`). Confirmar solo las que cambian a propósito. Se comprueba con `pnpm test:e2e` de `site/` en verde.
- [x] 6.3 Revisar `docs/`, `README.md` y `site/` frente a lo implementado. Se espera que `01-funcional`, `02-arquitectura`, `05-desarrollo` y los textos de `site/` no cambien. Si algo se desvió, actualizarlo y anotarlo en «Impacto en docs/» del `design.md`.

## 7. Sin anillo tras usar el ratón (D7, añadido a petición del usuario)

- [x] 7.1 Crear `ui/src/lib/focus/modality.ts` (`trackInputModality(target, root)`: `pointerdown` deja `data-input="pointer"` y `keydown`, salvo los modificadores solos, `"keyboard"`; devuelve cómo dejar de escuchar) con `modality.test.ts`, y arrancarlo en `ui/src/routes/+layout.svelte`. Se comprueba con `vitest`.
- [x] 7.2 En `ui/src/lib/design/global.css`, con `html[data-input='pointer']`, `:focus-visible` sin `outline`; en `FolderRow.svelte` sin la sombra de foco y en `ContextMenu.svelte` sin el fondo del elemento enfocado. Se comprueba con `no-hardcoded-values.test.ts` y con la 7.3.
- [x] 7.3 Pruebas e2e: volver de Sugerencias con clics deja el foco en «Sugerencias» sin anillo y, con Tab después, el anillo vuelve; cerrar la confirmación del borrado con un clic no resalta la fila; abrir el menú contextual con clic derecho no resalta el primer elemento y con Mayús+F10 sí. Se comprueba con `pnpm test:e2e`.
- [x] 7.4 `docs/04-diseno-ui.md`, apartado de accesibilidad: el foco visible solo con el teclado; tras usar el ratón, el foco que mueve la app no se pinta. Se comprueba leyendo el párrafo frente al spec.

## 8. Verificación

- [x] 8.1 `pnpm lint`, `pnpm test` y `pnpm test:e2e` en verde en el Mac.
- [x] 8.2 Comprobación manual en macOS con `pnpm tauri dev`, en los temas oscuro y claro:
  - abrir con un clic, con ⌘, y desde el menú contextual el borrado, vaciar la Papelera, Ajustes, los avisos, volver a analizar y «¿Qué es esto?»: ningún botón sale resaltado;
  - el primer Tab va a la X; la X cierra o cancela como Esc, y no aparece mientras se borra;
  - «Cerrar» se ve como principal;
  - los botones secundarios se distinguen del fondo en Unidades, en el Explorador y en los diálogos;
  - VoiceOver anuncia el título del diálogo al abrirlo.
- [ ] 8.3 Comprobación manual en Windows 11 (pc-juegos) con `pnpm tauri dev`: lo mismo que en la 8.2, con Narrador y con Supr para abrir el borrado. Ejecutar allí también `pnpm test:e2e` y regenerar y revisar las capturas `-win32` que cambien.
- [x] 8.4 `openspec validate improve-dialog-close-and-focus --strict` sin errores.

## Workflow follow-up

- Archivar con `/openspec-archive-change improve-dialog-close-and-focus` cuando se cumpla la definición de terminado de `docs/03-planificacion.md` §1.3, marcando la fila 4.2e como hecha y añadiendo su nota numerada.
