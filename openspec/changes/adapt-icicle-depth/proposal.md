# Proposal

## Why

El icicle dibuja siempre 4 niveles con un alto fijo de unos 257 px (`icicle.row-0..3`). Desde 4.2, el treemap llena la columna del mapa. Con la ventana a su tamaño (1440 × 900), bajo el icicle quedan unos 430 px vacíos (captura `03-explorador.png`), mientras que en un disco real los primeros niveles suelen ser carpetas de paso (`Users` → `jomalopez`): de las 4 filas, una repite casi la de arriba y apenas se ve qué hay dentro de `Library` o `Development`, que es lo que interesa limpiar.

Decisión del usuario del 2026-11-30, tras explorarlo: **el icicle y el treemap ocupan el mismo espacio**, y **el icicle muestra los niveles que tienen sentido, sin forzar**. La fila del foco conserva su alto fijo y las demás se estiran para llenar la columna, en proporción a las alturas de ahora.

## What Changes

- **Alto del icicle**: igual que el treemap, ocupa el alto que queda en la columna del mapa, nunca menos que `treemap.min-height`, y se redibuja al cambiar el tamaño de la ventana o el ancho del panel, sin pedir otra vista.
- **Niveles adaptados**: el icicle pide siempre al backend el máximo de niveles (8) y muestra hasta la fila más profunda que tenga algún bloque con sitio para su nombre (`icicle.label-min`), más la fila del bloque seleccionado si está más abajo. No dibuja filas que solo tengan franjas sin nombre.
- **Tope por alto**: ninguna fila baja de un alto mínimo (token nuevo `icicle.row-min`). Si la columna no da para todas las filas útiles, se muestran menos. Si la selección queda en una fila que no cabe, pasa a su carpeta más cercana con bloque.
- **Reparto del alto**: la fila del foco mide `icicle.row-0` y las demás se reparten el resto en proporción a las alturas de ahora (76 : 66 : 58 : 52, y 52 para las filas siguientes).
- **Animación**: al entrar, al subir o al redimensionar, las filas que aparecen, desaparecen o cambian de alto se animan con `motion.resize`. Con «reducir movimiento», el cambio es directo.
- **Núcleo**: `MAX_DEPTH` pasa de 5 a 8 y `MAX_BLOCKS` de 1.400 a 2.400 (cota 1 + 7 × 333 = 2.332). `get_view` acepta de 2 a 8 niveles. RNF-2 (< 16 ms) se mide con 8 niveles. El mock (`mock-tree.ts`) acepta lo mismo.
- **RF-EXP-1** deja de decir «por defecto 4, configurable de 2 a 5»: la profundidad del icicle es automática y se quita «profundidad del icicle» de las secciones futuras de Ajustes.
- El treemap no cambia: sigue pidiendo 5 niveles.

Cubre RF-EXP-1 (icicle de N niveles, que cambia), RF-EXP-8 (mismo espacio que el treemap) y RNF-2 (vista < 16 ms, ahora con 8 niveles).

**Planificación**: change intercalado por decisión del usuario, **4.2f `adapt-icicle-depth`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 1.4b `add-icicle-explorer`, 4.2 `add-treemap-view`, 4.2c `fix-short-window-layout` y 4.2d `fix-crisp-map-edges`, archivados. Se puede hacer antes o después de 4.2e `fix-treemap-header-text` (no tocan lo mismo). Tamaño M (unas 2–3 sesiones).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`:
  - «Vista recortada desde un foco» y «Recorte de bloques pequeños» pasan de 2–5 a 2–8 niveles y de 1.400 a 2.400 bloques.
  - «Vista rápida con árboles enormes» se mide con 8 niveles.
  - «Icicle de arriba abajo» deja los 4 niveles fijos por los niveles adaptados.
  - «Selector Icicle / Treemap» cambia: el icicle pide 8 niveles y la selección del quinto nivel ya no pasa siempre a su carpeta.
  - «Animación entre focos» añade las filas que cambian.
  - «Ventana baja o estrecha» usa el alto mínimo en el escenario del icicle.
  - «Explorador ajustado a la ventana» ya no excluye el icicle.
  - Nuevo requisito «Alto y filas del icicle».

## Fuera de alcance

- Más niveles en el treemap, que sigue con 5.
- Una opción de Ajustes para elegir la profundidad: queda sustituida por la profundidad automática.
- Comprimir cadenas de carpetas con un solo hijo en una fila.
- Cambiar `MIN_FRACTION` (0,003), `label-min` o el dibujo de cada bloque.
- Cambiar la vista que reciben la IA, las sugerencias o la lista del panel.

## Impact

- **Núcleo** (`crates/barrendero-core/src/view.rs`): `MAX_DEPTH`, `MAX_BLOCKS` y sus pruebas (rechazo de 9 en lugar de 6, proptest con 2–8, cota de bloques). `crates/barrendero-cli` `bench view` con profundidad 8.
- **App** (`src-tauri/src/lib.rs`, `scan.rs`): comentarios y código `invalid depth` de 2 a 8. Los `bindings.ts` no cambian de forma (`depth` sigue siendo un número).
- **UI**: `ui/src/lib/viz/icicle/` (`layout.ts`: filas visibles, reparto del alto y alturas interpoladas; `Icicle.svelte`: medir el alto del contenedor como el treemap), `ui/src/lib/explore/state.svelte.ts` (`DEPTH` = 8, selección en una fila que no se muestra), la pantalla `routes/explore/[scanId]/+page.svelte` (`.map.fill` y `--map-min` también para el icicle), `ui/src/lib/ipc/mock-tree.ts` (`MAX_DEPTH`).
- **Tokens**: `icicle.row-min` nuevo y descripciones de `icicle.row-*` (pasan a ser el foco y los pesos del reparto). `pnpm tokens` y `/catalog`.
- **Pruebas**: vitest de la disposición, e2e del icicle (`explore`, `layout`, `treemap`, `perf`, `panel-width`), con las capturas de referencia regeneradas en macOS y en Windows.
- **Docs**: `01-funcional.md` (RF-EXP-1 y decisión nueva en §7), `02-arquitectura.md` (vistas, cota, `DEPTH`), `03-planificacion.md` (fila 4.2f y punto 26), `04-diseno-ui.md` (tokens, `Icicle`, Ajustes futuros), canvas y capturas `03-*` de `docs/design-hifi/`, y la captura `icicle` de la web (`pnpm site:shots`).
