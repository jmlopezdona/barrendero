# Design: add-explorer-scan-notices

## Context

- La pantalla Analizando (`ui/src/routes/scan/[id]/+page.svelte`) construye sus avisos con lógica pura de `ui/src/lib/scan/unreadable.ts`:
  - `unreadableNotices` hace un aviso por grupo (`restricted` / `rest`) con la acción del permiso que falta;
  - `unreadableListGroups` hace la lista agrupada, con el grupo de origen primero y «Y N más.»;
  - `actionFor` decide la acción;
  - `skippedNotice` (de `lib/scan/texts.ts`) da el aviso de otros volúmenes.

  Las rutas llegan por los eventos `ScanProgress.newUnreadable` y se guardan como mucho 200 (`MAX_UNREADABLE_PATHS`). Al terminar, `onFinished` navega al Explorador y todo eso se pierde.
- El árbol (`crates/barrendero-core/src/tree.rs`) ya guarda `unreadable: Vec<NodeId>`, el motivo de cada nodo (`unreadable_reason`) y el recuento (`unreadable_counts`). Al borrar, depura la lista (`tree.rs:666`), y la caché de 3.3 conserva nodos y motivos. Para servir los datos después solo falta exponerlos.
- `TreeSummary` (`src-tauri/src/scan.rs`) ya trae `unreadable` (el total), pero no el desglose por motivo.
- El Explorador (`ui/src/routes/explore/[scanId]/+page.svelte`) tiene una cabecera con logo, nombre, `meta` («N ficheros · Analizado hace…»), la badge «Análisis parcial» y «Reanalizar». No consulta los permisos.
- El diálogo de la lista y la confirmación de relanzar están escritos dentro de la pantalla Analizando, no como componentes.

## Goals / Non-Goals

**Goals:**
- Volver a ver los avisos y las carpetas sin permiso desde el Explorador, en un análisis recién hecho y en uno reabierto, sin reanalizar ni cambiar el formato del análisis guardado.
- Que el texto y las acciones de los avisos sean los de Analizando, adaptados a un análisis ya terminado.
- Que el núcleo siga siendo la fuente de la lista, para que también refleje los borrados.

**Non-Goals:**
- Volver a ver las cifras, la velocidad, el tiempo o «Lo más grande encontrado».
- Mostrar algo en la cabecera sin carpetas sin permiso.
- Recordar con qué permisos se hizo el análisis.
- Acciones sobre las rutas de la lista.

## Decisions

### D1 · Consulta en el núcleo, comando con límite

- **Núcleo.** `Tree::unreadable_folders(limit) -> (Vec<(NodeId, UnreadableReason)>, total)`, en código puro, ordenada por ruta para que la lista sea estable entre aperturas. La ruta se resuelve con la misma función que ya usa «Copiar ruta», que pone el separador del SO.
- **App.** `get_unreadable_folders(scan_id, limit) -> Result<UnreadableList, TreeError>`, con `UnreadableList { folders: Vec<UnreadableFolder>, total }`. Reutiliza el tipo `UnreadableFolder` que ya existe (`path`, `reason`).
- **Límite.** De 1 a 1 000, el mismo rango que `get_children`, y fuera de rango se rechaza con `invalidLimit`. Un análisis no abierto se rechaza con `scanNotOpen`.
- **Alternativa descartada.** Meter la lista en `TreeSummary`: el resumen se pide en cada cambio de versión del árbol y la lista solo hace falta al abrir el diálogo.

Ordenar 200 elementos de entre miles requiere las rutas de todos. Con decenas de miles de carpetas sin permiso, construir cada ruta cuesta O(profundidad), así que la consulta queda en milisegundos. Se comprueba con una prueba de árbol sintético con 50 000 carpetas sin permiso, sin `bench` nuevo.

### D2 · `unreadableByReason` en `TreeSummary`

Se añade a `TreeSummary` el recuento por motivo, ya calculado por `unreadable_counts()`. Así la cabecera y los títulos de los avisos («193 carpetas protegidas por macOS») salen del resumen, que ya se vuelve a pedir tras cada borrado, deshacer o vaciado. El acceso desaparece solo cuando un borrado se lleva la última.

### D3 · Lógica pura compartida con un contexto

`unreadableNotices` gana un parámetro `context: 'scan' | 'explorer'`:

- **En `'scan'`** no cambia nada (las pruebas actuales siguen igual).
- **En `'explorer'`:**
  - la acción es la misma (`actionFor`);
  - cuando no hay acción porque el permiso ya está (FDA concedido o la app elevada), el texto sugiere reanalizar en vez de explicar SIP sin más. En macOS dice que las de SIP no se abren con ningún permiso. Es la decisión tomada al no recordar los permisos del análisis: con FDA no se puede saber si una carpeta `restricted` es de SIP o de un análisis hecho sin el permiso;
  - con el permiso en estado `unknown` o sin respuesta, se usa el mismo texto que en Analizando.

`unreadableListGroups` y `skippedNotice` se reutilizan tal cual. El «Y N más.» sale de `total - folders.length` por grupo, con el recuento del resumen.

Los textos nuevos van a `t.explore.notices` en `es.ts` y `en.ts`:

| Clave | Contenido |
|---|---|
| `access`, `accessLabel` | «N carpetas sin acceso» y su nombre accesible («… Ver avisos del análisis») |
| `title`, `intro` | «Avisos del análisis» y la frase de debajo |
| `restrictedText.missing` / `.granted` | macOS: conceder el permiso y volver a analizar / reanalizar si el análisis se hizo sin él (las de SIP no se abren) |
| `windowsText.notElevated` / `.elevated` | Windows: como administrador se leen si vuelves a analizar / reanalizar si el análisis se hizo sin elevar |
| `relaunchText` | variante de Explorador: «Barrendero se cerrará y se volverá a abrir como administrador. Podrás volver a abrir este análisis desde Unidades y reanalizar la unidad…» |

### D4 · UI del Explorador

**Acceso en la cabecera.** Va tras `meta` y la badge «Análisis parcial», antes de «Reanalizar». Es un `Button` fantasma denso con el icono `circle-alert` (el de `Notice`), con el texto «214 carpetas sin acceso» y el nombre accesible completo («214 carpetas sin acceso. Ver avisos del análisis»). Solo se pinta si `summary.unreadable > 0`. Si el canvas pide otro color para el icono, se añade antes el token y la variante en `/catalog`.

**Diálogo «Avisos del análisis».** Es un `Dialog` de tamaño `md`. Contiene:
- los `Notice` de carpetas sin permiso, con la acción extra si la hay, como en Analizando;
- la lista agrupada;
- el `Notice` informativo de otros volúmenes.

En Analizando, «Ver lista» abre un diálogo aparte. Aquí no, porque el diálogo ya es la lista: los avisos van arriba y la lista debajo, con desplazamiento propio. La lista se pide con límite 200 al abrir el diálogo. Si la versión del árbol cambia con el diálogo abierto, se vuelve a pedir.

**Componente compartido.** El marcado de la lista agrupada pasa a un componente base presentacional, `UnreadableList` (grupos con título, rutas en mono y «Y N más.»). Entra en `/catalog` con sus pruebas en `ui/e2e/components.dev.test.ts`, y lo usan Analizando y el Explorador. Así las dos pantallas no repiten markup ni estilos.

**Permisos en el Explorador.** El Explorador consulta `checkPermissions` al montarse y al volver a la ventana (`focus` / `visibilitychange`), como Analizando:
- «Abrir Ajustes del Sistema» llama a `openPermissionSettings` y muestra el aviso de error si falla;
- «Ejecutar como administrador» abre la confirmación con el texto del Explorador y llama a `relaunchElevated`, con los mismos avisos de cancelado o fallido;
- la confirmación es el mismo `Dialog` de Analizando. Se puede mover a un componente de pantalla si la duplicación molesta, pero no es un componente base.

**Mock.** Los árboles simulados del Explorador (`mock-tree.ts`, `fixtures/`) ganan carpetas sin permiso con motivo (`restricted` y `denied` en macOS, `denied` en Windows), incluido un caso con más de 200. `?perm=` ya existe. Se añade un árbol sin ninguna, para el caso sin acceso.

### D5 · Canvas

Las mesas nuevas del Explorador (alcance `3.3b`) se hacen sobre `Explorer.dc.html` con escenarios nuevos y sus envoltorios `Explorer*.dc.html`:

| Mesa | Contenido |
|---|---|
| 3.64 | Cabecera con «214 carpetas sin acceso» (macOS) |
| 3.65 | Diálogo «Avisos del análisis» en macOS sin «Acceso total al disco» (193 + 4, con «Abrir Ajustes del Sistema») |
| 3.66 | El mismo diálogo con el permiso concedido (texto de reanalizar) |
| 3.67 | Windows 11 sin elevar, con «Ejecutar como administrador» |
| 3.68 | Confirmación de relanzar desde el Explorador (Windows 11) |

`03-explorador.png` sirve de control: no tiene carpetas sin permiso, así que no debe cambiar. Se cierran antes de implementar la UI (`04-diseno-ui.md` §5).

Estados cubiertos (`04-diseno-ui.md` §3):
- Explorador con y sin carpetas sin permiso;
- diálogo con permiso que falta, con permiso concedido y en Windows sin elevar;
- confirmación de relanzar;
- fallo al abrir Ajustes;
- relanzar cancelado o fallido (los avisos de 3.2).

## Risks / Trade-offs

- **[Texto ambiguo con el permiso ya concedido]** Sin saber cómo se hizo el análisis, el aviso no puede afirmar que reanalizar abrirá las carpetas. → El texto lo plantea como condicional («si el análisis se hizo sin el permiso…»). Recordar el estado de permisos en el análisis guardado queda fuera de alcance.
- **[Relanzar con un guardado en curso]** Si se relanza elevado justo después de un borrado, el guardado en segundo plano puede no haber terminado. → La escritura de 3.3 es atómica: en el peor caso, el análisis reabierto es el de antes del borrado y muestra carpetas ya borradas. Se acepta y se anota. Esperar al guardado complica el flujo de relanzar.
- **[Cabecera estrecha]** El acceso puede no caber junto al nombre, la línea de `meta` y la badge. → El canvas decide si pasa a su propia línea o se recorta el nombre. El ancho mínimo de la ventana entra en las mesas 3.64 y 3.67.
- **[Duplicar la confirmación de relanzar]** Dos pantallas con el mismo diálogo. → Se acepta en este change. Si 3.5 (Ajustes) añade otro uso, se extrae.

## Migration Plan

Sin migración: el formato del análisis guardado no cambia y los guardados de 3.2 y 3.3 ya llevan los motivos.

## Cambios al implementar

- **Consulta del núcleo** (D1): no es un método de `Tree`, sino un módulo propio, `crates/barrendero-core/src/unreadable.rs` (`unreadable_folders(tree, limit)`), como `children.rs`. La respuesta de la app trae también `generation`.
- **`Button` gana `iconTone`** (D4): para el icono en `accent` del acceso de la cabecera. Delta de la spec `design-system` («Botones») con su entrada en `/catalog` y su prueba en `e2e/components.dev.test.ts`.
- **`UnreadableList`** también tiene delta de `design-system` («Lista de carpetas sin permiso»), porque es un componente base nuevo.
- **Canvas versión 38**: el canvas se ajusta a los tokens del código. El acceso pasa a 14 px semibold con icono de 14 (el `Button` fantasma denso), el diálogo a 560 px (`dialog.md`, en lugar de 600) y la lista a 300 px de alto (`dialog.list-max`). Se reexportaron las mesas 3.64–3.68.
- **Mock**: los fixtures de `scan/` dan rutas sin permiso que los árboles no tienen, así que el mock guarda las rutas que informó el análisis junto al árbol (también en el análisis guardado) y quita las que estaban dentro de algo borrado (`MockTree.isGone`). Se añaden `&instant`, que termina al momento el análisis de `?scan=`, y el escenario `many-unreadable` (447 carpetas). Los árboles de `trees/` aceptan `reason`.
- **Capturas que cambian**: el análisis simulado de Windows tiene 12 carpetas sin permiso, así que las capturas de Windows del Explorador muestran ahora «12 carpetas sin acceso». Se regeneraron con `--update-snapshots=all`: `explore-windows`, `panel-windows`, `panel-menu-row-windows`, `protected-windows*`, `cart-windows`, `cart-row-menu-windows`, `delete-*-windows`, `undo-offer-windows` y `empty-windows`. También cambian `catalog`, `components`, `cart-bars` y `cart-bars-open` del catálogo, estas dos últimas solo por el suavizado al crecer la página. Las de Analizando no cambian.
- **Orden de la lista**: va por ruta completa, así que en macOS `/Library/…` sale antes que `~/…`. Es lo que dice la spec.

## Impacto en docs/

- `01-funcional.md`: RF-SCN-7 añade que la lista y los avisos se consultan después desde el Explorador, también en un análisis reabierto. §7 suma la decisión del usuario: acceso en la cabecera solo con carpetas sin permiso, y sin pantalla de resumen completa.
- `02-arquitectura.md`:
  - §4.2: la consulta de carpetas sin permiso del árbol;
  - §5.1: `get_unreadable_folders` y `unreadableByReason` en `TreeSummary`;
  - §5.2: los permisos también se consultan desde el Explorador;
  - §7: las pruebas nuevas.
- `03-planificacion.md`: fila 3.3b `add-explorer-scan-notices` en el hito 3, la dependencia en el grafo y el paso en §5.
- `04-diseno-ui.md`:
  - §2.6: `UnreadableList` y, si cambia, `Button`;
  - §2.9: glosario («carpetas sin acceso», «Avisos del análisis»);
  - §3: estados del Explorador con avisos;
  - §4: estado del canvas.
- `design-hifi/`: mesas 3.64–3.68 (canvas versiones 37 y 38) y el README.
- Fuera de `docs/`: `ui/fixtures/README.md` (las carpetas sin permiso del Explorador, `many-unreadable` y `reason` en los árboles) y `AGENTS.md` (el parámetro `&instant` del mock). `README.md` no cambia: no hay comandos nuevos.
