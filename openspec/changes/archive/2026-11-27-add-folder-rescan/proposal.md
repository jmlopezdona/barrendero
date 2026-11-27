# Proposal

## Why

Barrendero se usa por sesiones y su análisis se guarda (3.3), así que es habitual explorar un árbol que ya no coincide con el disco: el usuario ha hecho `rm -rf node_modules` en la terminal, ha vaciado `Descargas` en Finder o ha pasado una semana desde el análisis. Hoy la única salida es «Reanalizar» la unidad entera (minutos en un disco grande), y nada le dice que el análisis está desfasado. La vigilancia en vivo se descartó (decisión 18 de `docs/01-funcional.md` §7); a cambio, RF-SYN-1 y RF-SYN-2 piden volver a analizar una carpeta a petición y avisar del desfase comparando el espacio usado. Es el siguiente change del orden del punto 26 de `docs/03-planificacion.md` §5.

## What Changes

- **Volver a analizar una carpeta** (RF-SYN-1):
  - «Volver a analizar esta carpeta» en el menú contextual (bloques del icicle, del treemap y filas de la lista) y en la tarjeta de selección, solo para carpetas: no para ficheros grandes, «Otros ficheros» ni la raíz (para la raíz está «Reanalizar»).
  - En el núcleo y la app: comando `rescan_folder` con avance y `cancel_rescan`. Analiza solo esa carpeta con las opciones del análisis (`scanner::scan`), injerta el resultado con `Tree::replace_contents` (los antepasados se ajustan sin reanalizar nada más), vuelve a resolver las protegidas y vuelve a guardar el análisis. Cambia la versión del árbol, así que anula «Deshacer».
  - Una carpeta que ya no existe se quita del árbol, como un `gone` del borrado. Una que antes no se pudo leer y ahora sí (p. ej. tras conceder «Acceso total al disco») deja de contar como sin permiso.
  - No coincide con un borrado, un deshacer, un vaciado ni otro reanálisis de carpeta (código `busy`). Cancelar no toca el árbol.
  - En la UI: diálogo «Volviendo a analizar…» con el avance y «Cancelar», y al terminar un aviso con el tamaño antes y después. Las marcas de «Para borrar» de dentro de la carpeta se quitan; si el foco estaba dentro, salta a la carpeta. Las sugerencias y los avisos del análisis se vuelven a pedir.
- **Aviso de desfase** (RF-SYN-2):
  - El análisis guardado apunta el **espacio usado esperado** de la unidad: el que dio el SO al terminar el análisis, ajustado por lo que la propia app cambia (borrado definitivo, vaciar la Papelera, volver a analizar una carpeta).
  - Comando `get_scan_drift`: compara el usado actual del SO con el esperado.
  - Si la diferencia supera un umbral (el mayor de 1 GB y el 1 % de la capacidad), el Explorador muestra un aviso bajo la cabecera («El disco ha cambiado desde el análisis: 12,4 GB más en uso») con «Reanalizar» y «Cerrar». Se comprueba al abrir el Explorador y al volver a la ventana.
- **Formato del análisis guardado**: versión 2 del formato, con el usado esperado en la cabecera. Los ficheros de la versión 1 (3.3) se siguen abriendo, sin aviso de desfase posible. **Cambia** la regla de 3.3 de tratar otra versión como «Sin analizar» solo para la 1.
- **Canvas**: mesas nuevas del Explorador (alcance `3.4`) para el menú, la tarjeta, el diálogo, el resultado, la carpeta desaparecida y el aviso de desfase en macOS y Windows 11.
- **Mock y CLI**: `rescanFolder`, `cancelRescan` y `getScanDrift` en el backend simulado con parámetros de URL; `barrendero-cli saved` muestra el usado esperado y el desfase.

## Capabilities

### New Capabilities

- `fs-sync`: mantener el análisis al día con los cambios hechos fuera de la app, sin vigilancia en vivo: volver a analizar una carpeta a petición (RF-SYN-1) y detectar el desfase del análisis por el espacio usado (RF-SYN-2). Es el nombre de capacidad ya reservado en `openspec/config.yaml`.

### Modified Capabilities

- `folder-explorer`: «Menú contextual» gana «Volver a analizar esta carpeta» (también en el treemap); requisitos nuevos para la acción en la tarjeta de selección, el diálogo de avance, el aviso del resultado y cómo quedan selección, foco y marcas tras reanalizar. El aviso de desfase es de `fs-sync`.
- `design-system` (añadido al implementar): «Barra de progreso indeterminada», para el diálogo de volver a analizar una carpeta, que no tiene un total con el que medir el avance.
- `scan-cache`: «Mantener el análisis guardado al día tras borrar» incluye el reanálisis de una carpeta y el usado esperado; «Fichero dañado o de otra versión» acepta la versión anterior del formato; requisito nuevo «Espacio usado esperado en el análisis guardado».

## Impact

- **Requisitos**: RF-SYN-1, RF-SYN-2 (se concretan umbral y usado esperado), RF-CCH-1, RF-EXP-9 (acción nueva en el menú), RF-PRT-1 (las protegidas siguen marcadas y rechazadas tras un reanálisis), RNF-7, RNF-9.
- **Hito y dependencias**: hito 3, change 3.4. Depende de 2.3a `add-folder-deletion` (`Tree::replace_contents`, estado de borrado), 3.3 `add-scan-cache` (formato y guardado) y, para la UI, de 1.5, 2.2, 3.3b y 4.2 (menú, carrito, avisos, treemap). Todos archivados.
- **Código**:
  - `crates/barrendero-core`: `Tree::replace_contents` limpia «sin permiso» en la carpeta si ahora se lee; `ProtectedNodes` se vuelve a resolver tras injertar; formato del guardado v2 con lectura de v1; cálculo puro del desfase con su umbral.
  - `src-tauri`: `rescan_folder`, `cancel_rescan`, `get_scan_drift`; usado esperado en el análisis abierto y ajustado por borrado definitivo, vaciado y reanálisis.
  - `crates/barrendero-cli`: `saved` con el usado esperado.
  - `ui/`: menú, tarjeta, diálogo de avance, aviso de desfase, textos `es.ts` / `en.ts`, mock y fixtures. `ui/src/lib/ipc/bindings.ts`, regenerado.
- **Dependencias nuevas**: ninguna.
- **Docs**: `01-funcional.md` (RF-SYN-1, 2), `02-arquitectura.md` (§4.6, formato del guardado, comandos IPC, pruebas), `03-planificacion.md` (fila 3.4 y §5), `04-diseno-ui.md` (estados del Explorador, glosario) y `design-hifi/`.

## Fuera de alcance

- Vigilancia en vivo del sistema de ficheros (descartada, decisión 18).
- Volver a analizar varias carpetas a la vez, o en segundo plano mientras se sigue explorando: el diálogo de avance es modal.
- Saber **dónde** ha cambiado el disco: el aviso de desfase solo dice cuánto, y ofrece reanalizar la unidad.
- Avisar del desfase de un análisis guardado con la versión 1 del formato (no tiene el usado esperado) o de una unidad que no da su espacio.
- Un umbral configurable en Ajustes.
- Compactar el árbol en memoria tras injertar (los nodos sustituidos quedan como borrados hasta reabrir el análisis, como tras un borrado parcial).
- Reanalizar solo una carpeta desde la pantalla Sugerencias.
