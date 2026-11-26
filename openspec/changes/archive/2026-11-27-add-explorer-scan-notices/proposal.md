# Proposal

## Why

Los avisos del análisis («193 carpetas protegidas por macOS», «37 carpetas sin permiso de lectura», «Se omiten otros volúmenes») y la lista de carpetas sin permiso solo se ven en la pantalla Analizando. Al terminar, la app pasa sola al Explorador y esa información ya no se puede volver a ver, y al reabrir un análisis guardado (3.3) no se llega a ver nunca. Es justo cuando el usuario se pregunta por qué el total no cuadra con el espacio usado y qué permiso le falta. `add-permissions-onboarding` (3.2) dejó fuera de alcance los avisos en el Explorador; este change los añade, por decisión del usuario, tras explorar el problema.

## What Changes

- **Núcleo / app**: un comando nuevo, `get_unreadable_folders(scanId, limit)`, devuelve las carpetas sin permiso del análisis abierto con su ruta y su motivo, hasta `limit`, más el total. Funciona igual en un análisis recién hecho y en uno reabierto desde el guardado, y refleja los borrados, porque el árbol ya depura su lista al borrar. El resumen del árbol (`TreeSummary`) gana el recuento por motivo (`unreadableByReason`).
- **Explorador**: en la cabecera, tras la línea «N ficheros · Analizado hace…», un acceso «(!) N carpetas sin acceso» que **solo aparece si hay carpetas sin permiso** (decisión del usuario). Abre el diálogo «Avisos del análisis» con:
  - los avisos por motivo de Analizando, con la acción del permiso que falta («Abrir Ajustes del Sistema» en macOS, «Ejecutar como administrador» en Windows sin elevar, con su confirmación);
  - la lista de rutas agrupada por motivo;
  - el aviso de lo que no se recorre en cada SO.
- **Textos**: los avisos del Explorador hablan de un análisis ya hecho. Si el permiso ya está concedido (o la app está elevada), no se ofrece la acción y el aviso sugiere reanalizar. La confirmación de relanzar como administrador tiene un texto propio para el Explorador, porque ahí no hay ningún análisis en curso que se detenga.
- **Canvas**: mesas nuevas del Explorador (acceso en la cabecera, diálogo en macOS sin permiso y con él, y en Windows sin elevar), exportadas a `docs/design-hifi/`.
- **Mock**: carpetas sin permiso con motivo en los árboles simulados del Explorador y el comando nuevo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: «Resumen del árbol analizado» incluye el recuento por motivo; requisito nuevo «Carpetas sin permiso de un análisis abierto» (el comando con límite); «Cabecera del Explorador» muestra el acceso a los avisos cuando hay carpetas sin permiso; requisitos nuevos «Avisos del análisis en el Explorador» (el diálogo y su accesibilidad) y «Permisos desde los avisos del Explorador» (las acciones por SO); «Análisis cerrado o nodo inexistente» cubre también el comando nuevo.
- `design-system` (añadido al implementar): «Lista de carpetas sin permiso», el componente que comparten Analizando y el Explorador, y «Botones», cuyo icono puede ir en `accent` (el del acceso de la cabecera).
- `disk-scan`: «Carpetas sin permiso» (RF-SCN-7) establece que la lista y los avisos se pueden consultar después de terminar, desde el Explorador, también en un análisis reabierto.

## Impact

- **Requisitos**: RF-SCN-7 (se amplía su texto), RF-PER-1, RF-PER-2, RF-CCH-1 (el análisis reabierto trae sus avisos), RNF-7, RNF-9.
- **Hito y dependencias**: hito 3, change 3.3b, intercalado tras 3.3 por decisión del usuario. Depende de 1.5 `add-folder-panel` (Explorador), 3.2 `add-permissions-onboarding` (motivos y acciones de permiso) y 3.3 `add-scan-cache` (análisis reabierto), todos archivados.
- **Código**:
  - `crates/barrendero-core`: una consulta de las carpetas sin permiso con límite sobre `Tree`.
  - `src-tauri`: `get_unreadable_folders` y `unreadableByReason` en `TreeSummary`.
  - `ui/`: cabecera y diálogo del Explorador; `lib/scan/unreadable.ts`, generalizado para el Explorador; diccionarios `es.ts` / `en.ts`; mock y fixtures.
  - `ui/src/lib/ipc/bindings.ts`, regenerado.
- **Formato del análisis guardado**: no cambia (motivos y lista ya se guardan desde 3.2 y 3.3).
- **Dependencias nuevas**: ninguna.
- **Docs**: `01-funcional.md` (RF-SCN-7), `02-arquitectura.md` (comandos IPC y `TreeSummary`), `03-planificacion.md` (fila 3.3b y orden), `04-diseno-ui.md` (estados del Explorador y glosario) y `design-hifi/`.

## Fuera de alcance

- Volver a ver la pantalla Analizando completa (cifras, velocidad, tiempo, «Lo más grande encontrado») y guardar la duración del análisis (decisión del usuario: solo avisos y carpetas sin acceso).
- Cualquier aviso en el Explorador cuando no hay carpetas sin permiso (decisión del usuario: no se muestra nada).
- Reanalizar automáticamente al volver de Ajustes del Sistema o tras relanzar elevado: «Reanalizar» sigue siendo el botón de la cabecera.
- Recordar con qué permisos se hizo el análisis para distinguir, con el permiso ya concedido, las carpetas que protege SIP de las que abriría reanalizar (cambiaría el formato del análisis guardado).
- Acciones sobre las rutas de la lista (mostrar en Finder, copiar, navegar a ellas en el icicle).
