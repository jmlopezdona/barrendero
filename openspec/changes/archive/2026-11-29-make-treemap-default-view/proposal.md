# Proposal

## Why

Al usar la app, el usuario prefiere el treemap como primera vista del Explorador: se lee mejor cuánto ocupa cada carpeta frente a sus hermanas. Hoy, sin preferencia guardada, se abre el icicle y el selector lo pone primero (decisión 22 de `docs/01-funcional.md` §7, 4.2 `add-treemap-view`). El usuario pide, el 2026-11-29, que el treemap sea la vista por defecto y vaya primero en el selector.

## What Changes

- Sin vista guardada, o con una ilegible, el Explorador abre con el **treemap** en lugar del icicle (RF-EXP-8). Quien ya eligió una vista con el selector la sigue viendo: lo guardado manda sobre el valor por defecto.
- El selector del Explorador pasa a ser **«Treemap / Icicle»**: el treemap es la primera opción (a la izquierda, la primera para las flechas, Inicio y Fin del teclado) y el icicle la segunda. Los textos, los iconos, el nombre accesible («Vista del mapa» / «Map view») y la posición junto a la ruta no cambian.
- Las pruebas e2e parten de una vista fijada en el icicle (lo que ya prueban), salvo las que comprueban la vista por defecto y el selector; las capturas de las pantallas con el selector se regeneran en macOS y en Windows.
- El canvas cambia el orden del selector y se reexportan las mesas que lo muestran.
- Se reabre la decisión 22 (solo en lo de la vista por defecto) con fecha y motivo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: el requisito «Vista del mapa recordada» abre con el treemap sin preferencia, y el requisito «Selector Icicle / Treemap» fija el orden de las opciones con el treemap primero.

## Impact

- **Requisitos**: RF-EXP-8 de `docs/01-funcional.md` y la decisión 22 de §7.
- **Hito y número**: 4.2b, intercalado tras 4.2 `add-treemap-view` (archivado) por decisión del usuario, como 2.1b `update-panel-navigation`. Depende solo de 4.2. No cambia el orden del resto (lo siguiente sigue siendo 4.3 `add-ntfs-fast-scan`).
- **Código**: solo la UI. `ui/src/lib/explore/map-view.ts` (valor por defecto), el orden de las opciones del selector en `ui/src/routes/explore/[scanId]/+page.svelte` y en el catálogo (`ui/src/routes/catalog/Components.svelte`). Sin cambios en Rust, IPC, tokens ni textos de i18n.
- **Pruebas**: `map-view.test.ts`, `ui/playwright.config.ts` (vista inicial de las pruebas), `ui/e2e/treemap.test.ts` y las capturas `-darwin` y `-win32` con el selector.
- **Diseño**: `docs/design-hifi/sources/Explorer.dc.html` y las mesas con el selector; `docs/04-diseno-ui.md`.
- **Usuarios actuales**: quien nunca tocó el selector pasará a ver el treemap al actualizar; quien lo tocó, no nota nada.

## Fuera de alcance

- Llevar la vista del mapa a Ajustes o a `settings.json`: sigue siendo una preferencia de la UI en `localStorage`.
- Cambiar el treemap o el icicle (niveles, dibujo, teclado, animación) o la profundidad de cada uno.
- Migrar la preferencia de quien ya eligió el icicle.
- Cambiar los textos de las pantallas que no son el Explorador (Analizando, Sugerencias) o la ayuda de uso.
