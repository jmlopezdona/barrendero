# Barrendero — Planificación con OpenSpec

> Estado: borrador v0.1 · 2026-11-24
> Requisitos: [01-funcional.md](01-funcional.md) · Arquitectura: [02-arquitectura.md](02-arquitectura.md) · UI/UX: [04-diseno-ui.md](04-diseno-ui.md)

## 1. Cómo se trabaja

Cada funcionalidad se implementa como un **change de OpenSpec** pequeño, que se puede revisar en una sesión y que deja la app funcionando.

### 1.1 Preparación (hecha el 2026-11-24)

```bash
openspec init --tools claude --language es    # OpenSpec 1.16
```

- `openspec/config.yaml` contiene el contexto del proyecto (stack, capacidades, convenciones, enlaces a estos documentos) y reglas por artefacto que aplican lo de este documento: citar `RF-*`, enlazar `design-hifi/` en los changes de UI, pruebas y comprobación manual en ambos SO en `tasks.md`.
- `.claude/skills/` contiene los comandos de Claude Code:

| Comando | Para qué |
|---|---|
| `/openspec-explore` | Pensar o aclarar un change antes de proponerlo |
| `/openspec-propose <id>` | Crear el change completo (proposal, specs, design, tasks) |
| `/openspec-update-change` | Revisar un change ya propuesto manteniendo coherentes sus artefactos |
| `/openspec-apply-change <id>` | Implementar sus tareas |
| `/openspec-sync-specs` | Pasar las specs del change a `openspec/specs/` sin archivar |
| `/openspec-archive-change <id>` | Archivar al cumplir la definición de terminado |

Hay más flujos opcionales (`new`, `continue`, `ff`, `verify`, `onboard`…) activables con `openspec config profile`.

### 1.2 Ciclo de cada change (esquema `spec-driven`)

```
proposal ─▶ specs ─▶ design ─▶ tasks ─▶ implementar ─▶ validar ─▶ archivar
```

| Paso | Contenido | Fuente |
|---|---|---|
| `proposal.md` | Por qué, qué cambia, impacto. Cita los `RF-*` que cubre | 01-funcional |
| `specs/<capacidad>/spec.md` | Requisitos `ADDED` / `MODIFIED` con escenarios *WHEN / THEN* | 01-funcional |
| `design.md` | Decisiones técnicas del change; para UI, enlace a la mesa del canvas y estados | 02-arquitectura, 04-diseno-ui |
| `tasks.md` | Lista de tareas marcables, incluidas pruebas y la comprobación en ambos SO | — |

```bash
# En Claude Code
/openspec-propose add-drive-listing
/openspec-apply-change add-drive-listing
/openspec-archive-change add-drive-listing   # fusiona las specs en openspec/specs/

# Por CLI
openspec list                                # changes activos
openspec validate add-drive-listing --strict
openspec view                                # panel interactivo
```

### 1.3 Definición de terminado

Un change solo se archiva cuando:

1. `openspec validate <change> --strict` pasa.
2. `cargo test`, `cargo clippy -D warnings`, `vitest` y las capturas de Playwright pasan en local (`pnpm lint`, `pnpm test`, `pnpm test:e2e`) en macOS y Windows. La CI está desactivada por ahora.
3. Se ha probado **a mano en el MacBook y en el PC con Windows 11** (checklist en `tasks.md`).
4. Las pantallas afectadas coinciden con su mesa del canvas en todos los estados (vacío, cargando, error, datos extremos).
5. Si toca borrado: test que demuestra que una ruta protegida es rechazada por el backend.
6. **`docs/` refleja lo implementado.** Si el change ha alterado requisitos, arquitectura, planificación o diseño, los documentos afectados se han actualizado en el mismo change (listados en la sección «Impacto en docs/» de su `design.md`), y el change aparece como hecho en la tabla de hitos de este documento.

> Estas reglas están codificadas en `openspec/config.yaml`: cada `design.md` incluye «Impacto en docs/», cada `tasks.md` incluye una tarea por documento afectado y una revisión final de `docs/`, y al implementar cualquier desviación se documenta en el momento.

### 1.4 Ejemplo de spec dentro de un change

```markdown
## ADDED Requirements

### Requirement: Recalcular tamaños tras borrar
El sistema SHALL restar el tamaño de cada carpeta borrada a todos sus antepasados sin volver a analizar el disco.

#### Scenario: Borrar una subcarpeta
- **WHEN** el usuario mueve a la Papelera `~/Library/Developer/Xcode/DerivedData` (41,2 GB)
- **THEN** `Developer`, `Library`, `jomalopez`, `Users` y la raíz reducen su tamaño en 41,2 GB
- **AND** el espacio libre mostrado aumenta en 41,2 GB
- **AND** el icicle anima el cambio en menos de 500 ms
```

## 2. Hitos y changes

Los identificadores de change siguen la convención `verbo-objeto` en kebab-case. Tamaño: **S** ≈ 1 sesión, **M** ≈ 2–3, **L** ≈ 4+.

### Hito 0 · Fundaciones

| # | Change | Capacidad | Cubre | Tamaño |
|---|---|---|---|---|
| 0.1 ✅ | `setup-project-skeleton` | — (`--skip-specs`) | Workspace Cargo, `barrendero-core`, `src-tauri`, `ui/` Svelte, lint y tests en macOS + Windows (CI definida pero desactivada), backend simulado vacío | M |
| 0.2 ✅ | `add-design-tokens` | `design-system` | RF-EXP-3, RF-DEL-9, RNF-6..8 · tokens del tema oscuro (color, tipo, espacio, radio, elevación, movimiento) generados desde `tokens.json`, fuentes incluidas, catálogo `/catalog` de tokens. El tema claro pasa a 3.6 | M |
| 0.3 ✅ | `add-base-components` | `design-system` | RNF-7, RNF-8 · `Button`, `IconButton`, `Checkbox`, `RadioGroup`, `UsageBar`, `ProgressBar`, `Badge`, `Chip`, `Card`, `Banner`, `StatTile`, `Toast`, `Dialog`, `Breadcrumbs` e `Icon` (`@lucide/svelte`), con su sección «Componentes» en `/catalog` | M |

**Resultado**: app vacía que arranca en ambos SO, con catálogo de componentes revisable.

### Hito 1 · MVP de solo lectura

| # | Change | Capacidad | Cubre | Tamaño |
|---|---|---|---|---|
| 1.1 ✅ | `add-drive-listing` | `drive-listing` | RF-DRV-1..4 · mesas de estados de Unidades en el canvas, unidades por API nativa (`list_drives`, `drives://changed`, `barrendero-cli drives`), pantalla Unidades, componentes `DriveCard` y `Skeleton`, ruta provisional de análisis | M |
| 1.2 ✅ | `add-scan-engine` | `disk-scan` | RF-SCN-1, 5, 6, 7, 9 · árbol en arena con ficheros grandes, recorrido paralelo con lectura por SO, avance y cancelación en el núcleo, `barrendero-cli scan` y `bench` (RNF-1, RNF-3). Sin IPC ni UI | M-L |
| 1.3 ✅ | `add-scan-progress` | `disk-scan`, `design-system` | RF-SCN-2..4, 7 · carpetas más grandes en vivo en el núcleo; comandos `start_scan` / `cancel_scan` / `close_scan` con el canal `ScanEvent`, un análisis a la vez, unidad desmontada; pantalla Analizando (mesas 2–2.6), cancelar, parciales y resultados provisionales (`/explore/[scanId]`); `PathBox`, `SizeRow`, `Notice` | M |
| 1.3b ✅ | `add-i18n-foundation` | `localization`, `disk-scan`, `drive-listing` | RNF-9 · adelantado del hito 3 por decisión del usuario: diccionarios es/en tipados, idioma del sistema (`get_language`, inglés si no es ninguno de los dos), errores de `start_scan` como códigos, textos actuales extraídos, prueba de textos literales y recorridos e2e en inglés. Desde aquí, toda pantalla nueva nace en los dos idiomas | M |
| 1.4a ✅ | `add-folder-views` | `folder-explorer`, `disk-scan` | RF-EXP-1, 3, 10 (datos) · clasificación por tipo en el núcleo (`kind`), vistas recortadas (`get_view`), detalle de nodo (`get_node`), resumen (`get_tree_summary`), errores como códigos (`TreeError`), backend simulado con árboles (`ui/fixtures/trees/`), `barrendero-cli bench view`, y barras de «Lo más grande» de Analizando con `kind.*` (reexportar las mesas 2, 2.2, 2.4 y 2.6). Dividido de 1.4 por decisión del usuario | M |
| 1.4b ✅ | `add-icicle-explorer` | `folder-explorer`, `disk-scan`, `design-system` | RF-EXP-1..3, 5 (En uso / Libre), 7 (flechas del icicle, adelantado de 1.5), 10 · estados del Explorador en el canvas (mesas 3.9–3.18), icicle en Canvas 2D con animación y capa accesible, foco, breadcrumbs, leyenda (`Legend`), `Tooltip`, bloques de fichero, tarjeta de selección como única columna derecha, cabecera mínima con «Reanalizar», profundidad fija en 4 (hasta que haya Ajustes), árbol simulado de 2 M de carpetas para RNF-2, y sustituir la pantalla provisional `/explore/[scanId]` de 1.3 | M-L |
| 1.5 ✅ | `add-folder-panel` | `folder-explorer`, `design-system` | RF-EXP-4, 6, 7 (lista), 9 (en parte) · mesas del Explorador de 1.5 (3.19–3.27), hijos de una carpeta por tamaño en el núcleo (`children_by_size`, `child_count` en el nodo), comandos `get_children`, `reveal_in_file_manager` y `copy_path` con la ruta resuelta en el backend (`ActionError`, `pathGone`), panel «Dentro de …» con la lista de hijos (`FolderRow`, hasta 200 filas y pie con el resto) y selección compartida con el icicle, teclado de la lista, menú contextual (`ContextMenu`: Mostrar en Finder / el Explorador, Copiar ruta) en bloques y filas, avisos. «Marcar para borrar» y Espacio llegan con 2.2, el candado con 2.1 y «¿Qué es esto?» con 4.4 (las flechas, Intro y Retroceso del icicle se adelantaron a 1.4b) | M |

**Resultado**: se puede analizar un disco y explorarlo. Primer hito útil de verdad.

### Hito 2 · Borrado seguro

| # | Change | Capacidad | Cubre | Tamaño |
|---|---|---|---|---|
| 2.1 ✅ | `add-protected-paths` | `protected-paths`, `folder-explorer`, `design-system` | RF-PRT-1, 2, RF-DEL-8 (candado) · mesas 3.28–3.32 del canvas (alcance `2.1`); reglas fijas por SO en el núcleo (en sí, con su contenido, antepasadas; carpetas estándar de la carpeta personal en sí), normalización de rutas, guarda `Protector::guard` (la llama `delete_nodes` en 2.3) y marca por nodo (`ProtectedNodes`); `protected` en la vista, los hijos y el detalle; `barrendero-cli protected`; candado en `FolderRow` y línea en la tarjeta de selección. Impedir marcar una protegida llega con 2.2 | S-M |
| 2.1b ✅ | `update-panel-navigation` | `folder-explorer`, `design-system` | RF-EXP-2, 4, 7, 10 · intercalado por decisión del usuario: el clic en una fila de la lista entra en la carpeta (como en el icicle) y la fila pierde el botón de entrar; icono de carpeta en toda carpeta; botón «↑ Users» encima del título del panel; `Button` con icono; canvas versión 21 | S |
| 2.2 ✅ | `add-deletion-cart` | `folder-deletion`, `folder-explorer`, `design-system` | RF-DEL-1, 2, 8, RF-EXP-5, 7, 9 · mesas 3.33–3.41 (alcance `2.2`, canvas versiones 22 a 24); carrito en la UI (`lib/explore/cart.ts`, sin IPC); marcar desde la casilla de la fila (sin entrar), el menú contextual y Espacio; una carpeta marcada absorbe a sus descendientes; protegidas y «Otros ficheros» no marcables, con el motivo en el menú; bloques rayados; barra «Para borrar» al pie (`CartBar`, decisión del usuario: sustituye al panel bajo la lista) con «+N»; «Marcado» y «libre tras borrar» en la barra de la unidad; «Revisar y borrar…» deshabilitado hasta 2.3 | M |
| 2.3a ✅ | `add-folder-deletion` | `folder-deletion`, `folder-explorer` | RF-DEL-3, 4, 7, 9 (backend), RF-PRT-2 · borrado en el núcleo (`delete`: comprobación previa de toda la petición, guarda por elemento, Papelera propia por SO que nunca borra definitivamente, definitivo sin seguir enlaces ni cruzar volúmenes, fallos parciales reanalizando solo lo que queda), restar a los antepasados sin reanalizar (`Tree::remove` / `replace_contents`), comando `delete_nodes` con avance, bytes en Papelera por unidad (`TreeSummary.trashedBytes`), backend simulado con fallos y `barrendero-cli delete-demo`. Sin cambios visibles: «Revisar y borrar…» sigue deshabilitado. Dividido de 2.3 por decisión del usuario, como 1.4a / 1.4b | M-L |
| 2.3b ✅ | `add-deletion-dialog` | `folder-deletion`, `folder-explorer`, `design-system` | RF-DEL-2, 3, 4, 5, 7, 9 (UI), RF-EXP-5, RF-PRT-2 · mesas 3.42–3.53 del canvas (alcance `2.3b`, versión 25); «Revisar y borrar…», ⌘⌫ y Supr abren la confirmación (rutas completas, Papelera preseleccionada, definitivo en rojo); «borrando» con avance y sin poder cerrar; aviso sin fallos (sin Deshacer ni Vaciar); resultado con fallos en el mismo diálogo y «Eliminar definitivamente…» para lo que no cabe en la Papelera; petición rechazada sin tocar nada; recálculo sin reanalizar con salto al antepasado; solo lo fallido sigue marcado; segmento «En Papelera». Lógica en `lib/explore/deletion.ts`; `DeletePathList`, `DeleteResult` y `Dialog` bloqueado. Depende de 2.3a | M |
| 2.4 ✅ | `add-undo-delete` | `folder-deletion` | RF-DEL-6, 4, 9, 10 (Deshacer) · mesas 3.54–3.58 (alcance `2.4`, canvas versión 26); la Papelera de cada SO da dónde dejó cada elemento (macOS `trashItemAtURL`, Windows `PostDeleteItem`) y lo devuelve sin sobrescribir nunca (`moveItemAtURL` / `MoveFileExW` sin reemplazar); `Tree::restore` (inverso de `remove`, sin reanalizar); registro del último borrado a la Papelera del análisis abierto, válido mientras no cambie el árbol; comando `undo_delete` (`UndoReport`, `UndoError`) y `undoId` en `DeleteReport`; «Deshacer» en el aviso (que ya no se cierra solo), ocupado mientras deshace, «Restaurado desde la Papelera» o aviso de error por elemento; mock con `&undoFail=`; `delete-demo --undo`. Depende de 2.3a y 2.3b | M |
| 2.5 ✅ | `add-empty-trash` | `folder-deletion`, `folder-explorer`, `design-system` | RF-DEL-10, 9, 4, RF-EXP-5 · mesas 3.59–3.63 (alcance `2.5`, canvas versiones 27 y 28) y 3.4, 3.5, 3.8; la Papelera de cada unidad en el núcleo (`delete/trash_bin.rs`: dónde está, si es de verdad la Papelera, medirla y vaciarla sin salirse de ella; Papelera de reciclaje con `SHQueryRecycleBinW` / `SHEmptyRecycleBinW`); comandos `get_trash_info`, `empty_trash` (cuenta como un borrado, anula deshacer, vuelve a leer solo la carpeta de la Papelera en el árbol) y `open_trash`; «En Papelera» con el total; «Vaciar Papelera…» en la barra y en el aviso, con confirmación (movido, ya estaba, se liberarán), «vaciando», vaciada o con fallos; sin «Acceso total al disco» en macOS, «Abrir la Papelera» en Finder (sin AppleScript); `Dialog` con `iconTone`; mock con `&trashBefore` y `&trash=`; `barrendero-cli trash`. Depende de 2.3a, 2.3b y 2.4 | M |

**Resultado**: el flujo completo del concepto funciona. Versión 0.1 para uso propio.

### Hito 3 · Robustez y distribución

| # | Change | Capacidad | Cubre | Tamaño |
|---|---|---|---|---|
| 3.1 ✅ | `add-release-pipeline` | — (`--skip-specs`) | RNF-8, RNF-10 · `pnpm release` en local en cada máquina (no en GitHub Actions, decisión del usuario): `.dmg` universal con firma *ad hoc*, `.exe` x64 para el usuario sin administrador (sin `.msi` ni ARM64, decisión del usuario), sin firmar; versión única 0.1.0 (`Cargo.toml` = `ui/package.json`, con prueba), metadatos del paquete, instaladores en inglés y español, salida con nombres normalizados y `SHA256SUMS-<so>.txt` en `dist/release/<versión>/`. Firma, notarización y actualizaciones pasan a 3.7 | M |
| 3.2 ✅ | `add-permissions-onboarding` | `permissions`, `disk-scan` | RF-PER-1, 2, RF-SCN-7 · mesas 1.10, 1.11 y 2.7–2.10 (alcance `3.2`, canvas versiones 34 y 35); motivo de cada carpeta sin permiso en el núcleo (`restricted`: `EPERM` de macOS, la privacidad o SIP; `denied`; `other`), en el avance, el final y el análisis guardado (dos bits de `Flags`, compatible con los ficheros de 3.3); módulo `permissions` (sondeo puro de «Acceso total al disco», elevación del token y `runas` en `permissions/sys/`); comandos `check_permissions`, `open_permission_settings`, `restart_app` y `relaunch_elevated`; banner en Unidades solo en macOS con «Ahora no» recordado y «Reabrir Barrendero»; avisos de Analizando por motivo con «Abrir Ajustes del Sistema» o «Ejecutar como administrador» y su confirmación; `Notice` con acción extra; mock con `?perm=` y `&permFail=`; `barrendero-cli permissions`. Sin «Primer arranque» ni banner en Windows (decisiones del usuario); el análisis rápido de RF-PER-2 llega con 4.3 | M |
| 3.3 ✅ | `add-scan-cache` | `scan-cache`, `drive-listing`, `folder-explorer` | RF-CCH-1, 2, RF-DRV-5 · mesas 1.6–1.9 (alcance `3.3`, canvas versión 31); análisis guardados en el núcleo (`cache`: cabecera legible y nodos en preorden con `postcard` + `zstd`, reconstruidos con `TreeBuilder`, escritura atómica, un fichero por volumen), clave del volumen (UUID del volumen `Data` en el arranque de macOS, GUID del volumen en Windows, punto de montaje en red); se guarda al terminar (también el parcial) y tras cada borrado, deshacer o vaciado, en un hilo propio; `list_saved_scans`, `open_saved_scan` y `scannedAt` en el resumen; «Analizado hace…», «(parcial)» y «Ver último análisis» en Unidades, abriendo y dañado; mock con `?saved=`; `barrendero-cli saved` y `bench cache` | M |
| 3.3b ✅ | `add-explorer-scan-notices` | `folder-explorer`, `disk-scan` | RF-SCN-7, RF-PER-1, 2, RF-CCH-1 · intercalado por decisión del usuario tras 3.3: los avisos del análisis y las carpetas sin permiso se vuelven a ver desde el Explorador, también en un análisis reabierto. Consulta `unreadable_folders` en el núcleo, `get_unreadable_folders` y `unreadableByReason` en `TreeSummary`, «N carpetas sin acceso» en la cabecera solo si las hay, diálogo «Avisos del análisis» con la acción del permiso o la sugerencia de reanalizar, `UnreadableList` compartida con Analizando, mesas 3.64–3.68 (canvas versiones 37 y 38). Depende de 1.5, 3.2 y 3.3 | S-M |
| 3.3c ✅ | `add-resizable-panel` | `folder-explorer`, `design-system` | RF-EXP-4, RNF-7 · intercalado por decisión del usuario tras 3.3b: en una pantalla grande el panel derecho del Explorador se quedaba en 360 px. Ancho automático (25 %, entre 360 y 720 px; igual que antes a 1440 px) y divisor arrastrable entre el icicle y el panel cuando caben lado a lado, con teclado, doble clic para volver al automático y la proporción recordada en `localStorage`; componente `Splitter`; tokens `explorer.*`, `splitter.*` y `ratio.panel`; mesas 3.69–3.73 (canvas versión 39). Sin Rust ni IPC. Depende de 1.5 y 2.2 | S-M |
| 3.4 ✅ | `add-folder-rescan` | `fs-sync` (nueva), `folder-explorer`, `scan-cache`, `design-system` | RF-SYN-1, 2, RF-CCH-1 · sustituye a `add-fs-sync` por decisión del usuario (01-funcional §7, decisión 18): sin vigilancia en vivo. «Volver a analizar esta carpeta» en el menú contextual (icicle, treemap y lista) y la tarjeta de selección: solo esa carpeta, en el núcleo `fs_sync::rescan_folder` + `Tree::replace_contents` (que ahora quita «sin permiso» si la carpeta ya se lee) y las protegidas resueltas otra vez; comandos `rescan_folder` (con avance) y `cancel_rescan`, excluyentes con borrar, deshacer y vaciar (`busy`); anula deshacer y se vuelve a guardar; diálogo con `ProgressBar` indeterminada y «Cancelar», avisos de carpeta actualizada o que ya no estaba, marcas de dentro quitadas. Desfase: el análisis guardado (formato versión 2, que lee la 1) lleva el espacio usado esperado, ajustado por lo que cambia la app; `get_scan_drift` con umbral `max(1 GB, 1 %)`; aviso bajo la cabecera con «Reanalizar» y «Cerrar», comprobado al abrir, al volver a la ventana y con `drives://changed`. Mock con `&rescan=`, `&rescanDelay=`, `&drift=`; `barrendero-cli saved` con el usado esperado. Mesas 3.82–3.88 (canvas versión 48). Se hace después de 4.1a y 4.1b | S-M |
| 3.5 ✅ | `add-language-setting` | `localization`, `app-settings` (nueva) | RNF-9, RF-SET-1..3 · adelantado a 3.4 y 3.6 por decisión del usuario, con una Ajustes mínima (decisión 23 de 01-funcional): diálogo sobre cualquier pantalla con «General › Idioma» («Igual que el sistema», «Español», «English»), abierto con el engranaje de Unidades y del Explorador y con «Ajustes…» (⌘,) del menú de macOS; cambio en caliente; elección guardada en `settings.json` del backend (módulo `settings` del núcleo, lectura tolerante y escritura atómica) y aviso si no se puede guardar; `get_language_setting`, `set_language_choice` y `settings://open`; menú de macOS propio y traducido; `BARRENDERO_LANG` y `?lang=` como idioma del sistema; mesas 01.12, 3.81 y 06–06.4 (canvas versiones 46 y 47). La base (diccionarios, idioma del sistema) se hizo en 1.3b. Las secciones de IA (4.4), actualizaciones (3.7), profundidad del icicle (RF-EXP-1) y umbral de ficheros grandes (RF-SCN-9) se añadirán a esta Ajustes | S-M |
| 3.6 ✅ | `add-light-theme` | `design-system`, `app-settings` | RF-SET-4, RNF-7 · tema claro con las mismas claves que el oscuro (`theme.light`; `usage.free`, `usage.warning` y las sombras pasan a depender del tema), diseñado en el canvas (versión 49: paleta por token en las fuentes, página «Tema claro» con las mesas 07–07.9 de las pantallas principales, validadas por el usuario con las opciones de Ajustes en horizontal); la app sigue la apariencia del sistema en caliente y sin destello al abrir (ventana oculta hasta aplicar el tema, `theme.rs`), y por decisión del usuario se elige en «Ajustes › General › Apariencia» («Igual que el sistema», «Claro», «Oscuro»), recordada en `settings.json`; `get_appearance_setting` y `set_appearance_choice`; mapa redibujado con la paleta del tema; catálogo con selector de tema; mock con `?theme=`, `setSystemTheme()` y `&settingsSaveFail`. Depende de 0.2, 0.3 y 3.5 | M |
| 3.7 | `add-signed-updates` | por decidir (las actualizaciones tienen comportamiento visible) | RNF-10, RNF-6 · añadido en 3.1: firma con Developer ID y notarización en macOS, firma en Windows y actualizaciones (`tauri-plugin-updater`). Pendiente de una cuenta de Apple Developer y un certificado, de decidir si comprobar actualizaciones está permitido por RNF-6 (y cómo lo activa el usuario en Ajustes) y de un sitio público donde publicar. Depende de 3.1 | M |

### Hito 4 · Valor añadido

| # | Change | Capacidad | Cubre | Tamaño |
|---|---|---|---|---|
| 4.1a ✅ | `add-suggestion-rules` | `cleanup-suggestions` | RF-SUG-1, 2, 4 (backend), RF-PRT-1 · dividido de 4.1 `add-cleanup-suggestions` por decisión del usuario, como 1.4a / 1.4b y 2.3a / 2.3b: reglas como datos en `rules/suggestions.toml` (sin textos: la UI los pone por `id`), evaluación sobre el árbol (ruta concreta o nombre de carpeta, la carpeta o su contenido, sin bajar dentro de una coincidencia, nunca protegidas ni sin permiso), condiciones en el disco solo de los candidatos (fichero vecino, antigüedad) con tiempo límite, comando `get_suggestions(scan_id)`, mock con `ui/fixtures/suggestions/`, `barrendero-cli suggest` y `bench suggest`. Solo carpetas que se borran con el flujo normal: sin Docker, simuladores, Windows Update (protegida) ni ficheros sueltos de menos de 1 GB. Sin cambios visibles. Depende de 1.4a, 2.1 y 2.3a | M |
| 4.1b ✅ | `add-suggestions-screen` | `cleanup-suggestions`, `folder-explorer`, `design-system` | RF-SUG-1..3 (UI), RF-DEL-3, 10 · mesas de Sugerencias en el canvas (normal, sin sugerencias, todas desmarcadas, Windows); pantalla con grupos, «Solo las seguras», «Ninguna» y el resumen de lo seleccionado; título y explicación de cada regla en los dos idiomas (prueba: cada `id` del fichero tiene sus textos); acceso desde el Explorador; borrar con la confirmación de 2.3b; la Papelera como tarjeta propia a partir de `get_trash_info` con «Vaciar Papelera…» (no es una regla). Depende de 4.1a y 2.5 | M |
| 4.1c ✅ | `add-suggestion-exclusions` | `cleanup-suggestions`, `design-system` | RF-SUG-1, 2, RF-PRT-1 · intercalado por decisión del usuario al validar 4.1b: cada sugerencia dice lo que su regla deja fuera por estar protegido o sin permiso (`excluded` en `Suggestion`, recuento en `suggest::plan` sin recorridos nuevos; las reglas con condiciones en el disco no cuentan), una regla que solo encuentra exclusiones da una sugerencia sin nodos que se pinta como tarjeta sin casilla, y «Ver los avisos del análisis» abre el diálogo de 3.3b con la acción del permiso. `SuggestionCard` con lo excluido y sin casilla, mock con `?suggest=excluded`, `barrendero-cli suggest` con lo excluido y mesas 4.7 y 4.8 en el canvas (versiones 41 a 44). Durante la validación, el usuario añadió la caché de Windows Update como regla solo informativa (`windows-update`, protegida: siempre sin casilla; decisión 21 de 01-funcional). Depende de 4.1b y 3.3b | S-M |
| 4.2 ✅ | `add-treemap-view` | `folder-explorer`, `design-system` | RF-EXP-8 · adelantado a 3.4 por decisión del usuario: mesas 3.74–3.80 (alcance `4.2`, canvas versión 45); treemap anidado con cabeceras (decisión 22 de 01-funcional) sobre una vista como la del icicle con 5 niveles, sin Rust ni IPC (`lib/viz/treemap`: *squarified* con el hueco de lo recortado, carpeta lisa sin sitio, animación afín entre vistas, teclado sin bloques no dibujados, la cabecera del foco sube); selector «Icicle / Treemap» (`ViewToggle`) a la derecha de la ruta, con la vista recordada en `localStorage` y `?viz=` en el mock; el treemap ocupa el alto que queda; tokens `treemap.*`. Depende de 1.4b | M |
| 4.2b ✅ | `make-treemap-default-view` | `folder-explorer`, `design-system` | RF-EXP-8 · intercalado por decisión del usuario el 2026-11-29 (decisión 22 de 01-funcional, reabierta): sin preferencia guardada el Explorador abre con el treemap y el selector pasa a «Treemap / Icicle», con el treemap primero (también para el teclado: Inicio elige el treemap). Solo UI: `savedMapView` y el orden de las opciones; sin Rust, IPC, tokens ni textos nuevos. Las pruebas e2e parten del icicle con `storageState` en `playwright.config.ts`, salvo las de la vista por defecto. Canvas versión 52 con el orden nuevo en las mesas del selector. Depende de 4.2 | S |
| 4.3 | `add-ntfs-fast-scan` | `disk-scan` | RF-SCN-8 · lectura de la MFT | L |
| 4.4a ✅ | `add-ai-folder-explain` | `ai-explain` (nueva), `app-settings`, `folder-explorer` | RF-AI-1..4, RF-SET-5 · redefinido por el usuario el 2026-11-28 (decisión 25 de 01-funcional): Claude a través del **Claude Code del usuario** con su suscripción, sin token en la app (las condiciones de Anthropic no permiten recoger ni usar el token de una suscripción); se descartan la API con clave y Ollama. «¿Qué es esto?» de una carpeta (resumen acotado, informe contrastado con el árbol, nunca marca ni borra), Ajustes › «Inteligencia Artificial» (estado sin coste y modelo, Opus por defecto; Ajustes a 720 px), informes guardados por volumen y la línea de la tarjeta; mesas 06.5–06.7 y 08–08.6 (canvas versión 50). Adelantado a 4.3 por decisión del usuario. Depende de 1.5, 2.1, 3.3 y 3.5 | M-L |
| 4.4b ✅ | `add-ai-drive-analysis` | `ai-explain`, `cleanup-suggestions` | RF-AI-4, RF-AI-5, RF-SUG-1..3 · el análisis de toda la unidad con Claude en Sugerencias, que complementa las reglas sin repetirlas: resumen de la unidad (`Budget::DRIVE`) con las sugerencias de las reglas, el espacio libre y la Papelera; el backend descarta lo que repiten las reglas (`drop_rule_overlaps`); el último análisis se guarda por unidad, con aviso de desfase; sección «Sugerencias de Claude» con la misma selección, resumen y confirmación, pero nunca seleccionadas por la app; sigue al salir de la pantalla y se cancela al cerrar el análisis del disco; CLI `ai-digest` / `ai-explain --drive`; mesas 04.9–04.14 (canvas versión 51). Depende de 4.4a, 4.1b y 4.1c | M (unas tres sesiones) |

### Dependencias

```mermaid
flowchart LR
  A[0.1 skeleton] --> B[0.2 tokens] --> C[0.3 componentes]
  A --> D[1.1 unidades]
  A --> E[1.2 motor de análisis]
  C --> D
  E --> F[1.3 progreso]
  D --> F
  F --> V[1.3b idioma]
  V --> G1[1.4a vistas] --> G2[1.4b icicle]
  V --> W[3.5 elegir idioma]
  G2 --> H[1.5 panel]
  H --> I[2.1 protegidas] --> J[2.2 marcar] --> K[2.3a borrar] --> K2[2.3b diálogo] --> L[2.4 deshacer]
  K2 --> T[2.5 vaciar Papelera]
  K2 --> M[3.1 release] --> X[3.7 firma y actualizaciones]
  E --> N[3.3 caché]
  N --> N2[3.3b avisos en el Explorador]
  H --> N3[3.3c ancho del panel]
  J --> N3
  H --> N2
  K --> O[3.4 analizar una carpeta]
  N --> O
  K2 --> P[4.1a reglas de sugerencias] --> P2[4.1b pantalla Sugerencias]
  P2 --> P3[4.1c exclusiones en las sugerencias]
  N2 --> P3
  I --> P
  T --> P2
  G2 --> Q[4.2 treemap]
  Q --> Q2[4.2b treemap por defecto]
  E --> R[4.3 MFT]
  H --> S[4.4 IA]
  C --> U[3.6 tema claro]
```

**Trabajo en paralelo posible**: 0.2–0.3 (diseño) con 1.2 (motor en Rust); 3.3 con el hito 2; 4.3 en cualquier momento tras 1.2.

## 3. Capacidades (specs) resultantes

Al archivar los changes, `openspec/specs/` contendrá:

```
openspec/specs/
├── design-system/
├── drive-listing/
├── disk-scan/
├── folder-explorer/
├── protected-paths/
├── folder-deletion/
├── permissions/
├── scan-cache/
├── fs-sync/
├── cleanup-suggestions/
├── ai-explain/
└── localization/
```

## 4. Riesgos de planificación

| Riesgo | Mitigación |
|---|---|
| 1.2 y 1.4 (dividido en 1.4a y 1.4b) son grandes y bloquean todo | Hacer primero un *spike* de rendimiento en `barrendero-cli` sobre el disco real de ambas máquinas antes de cerrar el `design.md` de 1.2 |
| Deshacer en macOS (2.4) puede no ser viable con la API pública | Si no lo es, se archiva 2.4 reduciendo el alcance a «abrir la Papelera» y se actualiza RF-DEL-6 |
| Diferencias de comportamiento entre SO detectadas tarde | Checklist de prueba manual y ejecución de las pruebas en ambos SO en cada change; CI con matriz definida desde 0.1 y activable cuando haga falta |
| El diseño cambia a mitad de implementación | Cerrar la mesa hi-fi de cada pantalla antes de proponer el change que la implementa (ver 04-diseno-ui §5) |

## 5. Siguiente paso

1. ~~Cerrar las preguntas abiertas~~ → hecho, ver [01-funcional.md §7](01-funcional.md).
2. ~~Instalar Rust (`rustup`) en el Mac y el PC~~ → hecho (en Windows con winget, ver `README.md`).
3. ~~`openspec init`~~ → hecho.
4. ~~0.1 `setup-project-skeleton`~~ → hecho y archivado el 2026-11-25.
5. ~~0.2 `add-design-tokens`~~ → hecho y archivado el 2026-11-25 (spec `design-system` en `openspec/specs/`).
6. ~~0.3 `add-base-components`~~ → hecho y archivado el 2026-11-25 (componentes base en `/catalog`; spec `design-system` ampliada). Hito 0 completo.
7. ~~1.1 `add-drive-listing`~~ → hecho y archivado el 2026-11-25 (pantalla Unidades; spec `drive-listing` nueva y `design-system` ampliada). Siguiente: `/openspec-propose add-scan-engine` (1.2).
   - **Pendiente con hardware real** (no se pudo probar sin conectar nada; se archivó con la decisión del usuario):
     - macOS: un disco USB real (¿«SSD externo» o «Extraíble»?) y una unidad SMB, también con el servidor apagado («No responde»). Tab y «Analizar» → «Volver a Unidades» en la app (WKWebView).
     - Windows 11: un USB real, una unidad de red mapeada, un lector de tarjetas sin tarjeta (no debe aparecer) y ver en pantalla el aviso de desconexión.
     - Lo simulado y lo comprobado está en `openspec/changes/archive/2026-11-25-add-drive-listing/tasks.md` (7.4 y 7.5).
8. ~~1.2 `add-scan-engine`~~ → hecho y archivado el 2026-11-25 (motor de análisis en el núcleo y `barrendero-cli scan` / `bench`; spec `disk-scan` nueva). RNF-1 y RNF-3 medidos en las dos máquinas.
   - **Pendiente de comprobar a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-25-add-scan-engine/tasks.md`, 5.4 y 5.5):
     - ~~macOS: que las carpetas sin permiso por privacidad (`EPERM`, 193 en el MacBook) desaparecen al conceder «Acceso total al disco»~~ → hecho en 3.2: con el permiso quedan 24 (las de SIP). Un disco externo: `scan /Volumes/<disco>` y que `scan /` no lo cuenta.
     - Windows 11: comparar `C:\Windows` con «Propiedades» del Explorador; ficheros de OneDrive solo en la nube (cuentan 0); una unidad montada en una carpeta vacía (no se cuenta); Ctrl+C a mitad en una consola (termina en < 1 s con el parcial); un enlace simbólico de carpeta sin elevar.
9. ~~1.3 `add-scan-progress`~~ → hecho y archivado el 2026-11-25 (pantalla Analizando, comandos `start_scan` / `cancel_scan` / `close_scan`, carpetas más grandes en vivo, resultados provisionales; specs `disk-scan` y `design-system` ampliadas). Siguiente: 1.4 se dividió en 1.4a `add-folder-views` y 1.4b `add-icicle-explorer`.
   - **Pendiente con hardware real o a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-25-add-scan-progress/tasks.md`, 7.4 y 7.5):
     - macOS y Windows 11: desconectar un disco externo lento (USB HDD) a mitad de análisis y ver «Se ha desconectado…» en < 7 s. Con una imagen de disco el análisis termina antes de poder desmontarla; el caso solo lo cubren las pruebas automáticas.
     - macOS y Windows 11: Tab con anillo de foco y anuncios de VoiceOver / Narrador en la app real (probados en Playwright, no en WKWebView ni WebView2).
10. ~~1.3b `add-i18n-foundation`~~ → hecho y archivado el 2026-11-25 (la app en español y en inglés según el idioma del sistema, inglés si no es ninguno de los dos; spec `localization` nueva y `disk-scan` y `drive-listing` modificadas). Siguiente: actualizar 1.4a `add-folder-views` (propuesto antes de este change) con `/openspec-update-change add-folder-views` para que sus textos (nombres de tipo, estados) vayan al diccionario en los dos idiomas (hecho: el núcleo solo envía códigos y los textos llegan con 1.4b), y después implementarlo.
   - **Pendiente a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-25-add-i18n-foundation/tasks.md`, 6.2 y 6.3):
     - Windows 11: comprobar que la app sigue al idioma de la interfaz y no al formato regional, con los dos en idiomas distintos (en pc-juegos ambos son `es-ES`). Por código, `sys-locale` usa `GetUserPreferredUILanguages`.
11. ~~1.4a `add-folder-views`~~ → hecho y archivado el 2026-11-25 (clasificación por tipo con reglas fijas, vistas recortadas, comandos `get_tree_summary` / `get_view` / `get_node`, mock con árboles y colores por tipo en Analizando; spec `folder-explorer` nueva y `disk-scan` modificada). `bench view`: microsegundos con 5 M de nodos tras guardar «Otros ficheros» aparte (plan B). Comprobado a mano en las dos máquinas. Siguiente: `/openspec-propose add-icicle-explorer` (1.4b), que también alinea los tipos del canvas del Explorador con las reglas.
12. ~~1.4b `add-icicle-explorer`~~ → hecho y archivado el 2026-11-25 (Explorador con el icicle en Canvas 2D, animación, teclado y capa accesible, migas, leyenda, tooltip, tarjeta de selección y barra de la unidad; mesas 3.9–3.18 del canvas; árbol simulado de 2 M de carpetas para RNF-2, con medianas de 0,6 ms por fotograma y 0,2 ms por vista en las dos máquinas; specs `folder-explorer` y `design-system` ampliadas y «Resultados provisionales» retirado de `disk-scan`). Comprobado a mano en el MacBook y en pc-juegos. Siguiente: `/openspec-propose add-folder-panel` (1.5).
13. ~~1.5 `add-folder-panel`~~ → hecho y archivado el 2026-11-25 (panel «Dentro de …» con la lista de hijos del foco, selección compartida con el icicle, teclado de la lista, botón «Subir a …», menú contextual con «Mostrar en Finder / el Explorador» y «Copiar ruta», avisos; Explorador ajustado al alto de la ventana; hijos por tamaño en el núcleo con `child_count` en el nodo, 0,008 ms con 1 M de hijos en las dos máquinas; comandos `get_children`, `reveal_in_file_manager` y `copy_path`; mesas 3.19–3.27 del canvas, versiones 18 y 19; specs `folder-explorer` y `design-system` ampliadas). Comprobado a mano en el MacBook y en pc-juegos. **Hito 1 completo.** Siguiente: `/openspec-propose add-protected-paths` (2.1).
14. ~~2.1 `add-protected-paths`~~ → hecho y archivado el 2026-11-25 (rutas protegidas con reglas fijas por SO en el núcleo: en sí, con su contenido y antepasadas, carpetas estándar de la carpeta personal en sí; normalización de rutas; guarda `Protector::guard`, que resuelve la ruta real sin seguir el enlace que se borra, incluido el nombre corto `C:\PROGRA~1` que encontró la comprobación en pc-juegos; marca por nodo `ProtectedNodes`, 81 / 132 ms en el peor caso sintético; `protected` en la vista, los hijos y el detalle; `barrendero-cli protected`; candado en `FolderRow` y línea en la tarjeta; mesas 3.28–3.32 del canvas, versión 20; spec `protected-paths` nueva y `folder-explorer` y `design-system` ampliadas). Comprobado a mano en el MacBook y en pc-juegos. Siguiente: `/openspec-propose add-deletion-cart` (2.2), que impide marcar las protegidas (RF-DEL-8) y debe llamar a la guarda en 2.3.
15. ~~2.1b `update-panel-navigation`~~ → hecho y archivado el 2026-11-25 (intercalado por decisión del usuario antes de 2.2, que pone la casilla en la misma fila: el clic en una fila de la lista entra en la carpeta, como en el icicle, y en lo demás selecciona; la fila pierde el botón de entrar y gana el icono de carpeta; botón «↑ Users» encima del título del panel; `Button` con icono; canvas versión 21; specs `folder-explorer` y `design-system` modificadas). Comprobado a mano en el MacBook y en pc-juegos. Siguiente: `/openspec-propose add-deletion-cart` (2.2), que debe comprobar que un clic en la casilla no entra en la carpeta.
16. ~~2.2 `add-deletion-cart`~~ → hecho y archivado el 2026-11-25 (marcar para borrar sin borrar nada: carrito en la UI (`lib/explore/cart.ts`, sin IPC) con la cadena de antepasados de cada marca; casilla en cada fila que marca sin entrar, «Marcar para borrar» / «Quitar de «Para borrar»» en el menú con el motivo cuando no se puede, y Espacio en el icicle y la lista; una carpeta marcada absorbe a sus descendientes; protegidas y «Otros ficheros» no marcables; bloques rayados y filas tachadas; «Marcado» y «libre tras borrar» en la barra de la unidad; barra «Para borrar» (`CartBar`) siempre al pie con «+N», por decisión del usuario en lugar del panel bajo la lista; canvas versiones 22 a 24, mesas 3.33–3.41; spec `folder-deletion` nueva y `folder-explorer` y `design-system` ampliadas). Comprobado a mano en el MacBook y en pc-juegos. Siguiente: 2.3 se dividió por decisión del usuario en 2.3a `add-folder-deletion` (borrado en el backend), que llama a la guarda del backend (`Protector::guard`) en `delete_nodes`, y 2.3b `add-deletion-dialog` (UI), que abrirá el diálogo desde «Revisar y borrar…» con `ids(cart)`.
17. ~~2.3a `add-folder-deletion`~~ → hecho y archivado el 2026-11-26 (borrado en el backend, sin cambios visibles: 2.3 se dividió por decisión del usuario en 2.3a y 2.3b. Módulo `delete` del núcleo: comprobación de toda la petición antes de tocar nada y guarda repetida antes de cada elemento; Papelera propia en `delete/sys/` (macOS `trashItemAtURL`, Windows `IFileOperation` que cancela si no se va a reciclar: **nunca borra definitivamente**, sin Papelera da `noTrash`); definitivo con recorrido propio sin seguir enlaces ni cruzar volúmenes; fallos parciales que reanalizan solo lo que queda; `Tree::remove` / `replace_contents` sin reanalizar, con `prev_sibling` aparte para quitar en O(1) (63 ms → < 0,001 ms con 1 M de hermanos; 340 MB con 5 M de nodos); comando `delete_nodes` con avance, un borrado a la vez y `trashedBytes` por unidad; mock con fallos simulados; `barrendero-cli delete-demo`; specs `folder-deletion` y `folder-explorer` ampliadas). Comprobado en el MacBook y en pc-juegos (`lint`, `test`, `test:e2e`, `bench`, `delete-demo`, Papelera real y unidad `subst` sin Papelera). Siguiente: `/openspec-propose add-deletion-dialog` (2.3b).
   - **Pendiente a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-26-add-folder-deletion/tasks.md`, 8.4 y 8.5):
     - macOS: restaurar con «Volver a poner» en Finder lo movido por `delete-demo`; un volumen sin Papelera (unidad de red SMB) con `BARRENDERO_NO_TRASH_DIR=<carpeta> cargo test -p barrendero-core --lib -- --ignored trash`, que debe dar `noTrash` sin borrar.
     - Windows 11: «Restaurar» desde la Papelera de reciclaje; un USB real y una unidad con la Papelera desactivada, que deben dar `noTrash` sin borrar nada (riesgo de D3).
18. ~~2.3b `add-deletion-dialog`~~ → hecho y archivado el 2026-11-26 (la UI del borrado: «Revisar y borrar…», ⌘⌫ y Supr abren la confirmación con las rutas completas y la Papelera preseleccionada; «borrando» con avance y sin poder cerrar; aviso sin fallos, sin Deshacer ni Vaciar; resultado con fallos en el mismo diálogo y «Eliminar definitivamente…» para lo que no cabe en la Papelera, con una segunda confirmación; petición rechazada sin tocar nada; recálculo sin reanalizar, con salto al antepasado; solo lo que falló entero sigue marcado; segmento «En Papelera». Lógica pura en `lib/explore/deletion.ts`, `DeletePathList`, `DeleteResult` y `Dialog` bloqueado; mock con `&protect=` y espacio libre tras el definitivo; canvas versión 25, mesas 3.42–3.53; specs `folder-deletion`, `folder-explorer` y `design-system` ampliadas). Comprobado a mano en el MacBook; `lint`, `test` y `test:e2e` pasan también en pc-juegos, con las capturas `-win32` regeneradas. Siguiente: `/openspec-propose add-undo-delete` (2.4).
   - **Pendiente a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-26-add-deletion-dialog/tasks.md`, 6.4 y 6.5):
     - Windows 11: en `pnpm tauri dev`, borrados reales en `%TEMP%` con Supr y la Papelera de reciclaje, un fichero en uso (resultado parcial), una unidad `subst` sin Papelera para «Eliminar definitivamente…» y Narrador.
19. ~~2.4 `add-undo-delete`~~ → hecho y archivado el 2026-11-26 (deshacer el último borrado a la Papelera desde su aviso: la Papelera de cada SO da dónde dejó cada elemento y lo devuelve sin sobrescribir nunca (`moveItemAtURL` en macOS, `MoveFileExW` sin reemplazar y sin dejar `$I…` en Windows); `Tree::restore` vuelve a sumar sin reanalizar; registro válido mientras no cambie el árbol; comando `undo_delete` y `undoId` en el informe; «Deshacer» en el aviso, que ya no se cierra solo, con «Restaurado desde la Papelera» o un aviso de error por elemento; mock con `&undoFail=`; `delete-demo --undo`; canvas versión 26, mesas 3.54–3.58; spec `folder-deletion` ampliada). Comprobado a mano en el MacBook; `lint`, `test` y `test:e2e` pasan también en pc-juegos, con las capturas `-win32` regeneradas, y la Papelera de reciclaje real restaura sin restos. Siguiente: `/openspec-propose add-empty-trash` (2.5).
   - **Pendiente a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-26-add-undo-delete/tasks.md`, 6.6 y 6.7):
     - Windows 11: en `pnpm tauri dev`, deshacer en `%TEMP%` con la Papelera de reciclaje, con el sitio ocupado y con la Papelera vaciada, y Narrador en el aviso.
20. ~~2.5 `add-empty-trash`~~ → hecho y archivado el 2026-11-26 (la Papelera de cada unidad: dónde está, si es de verdad la Papelera, medirla y vaciarla sin salirse de ella, también la Papelera de reciclaje; `get_trash_info`, `empty_trash`, que anula deshacer y vuelve a leer solo la carpeta de la Papelera en el árbol, y `open_trash`; «En Papelera» con el total; «Vaciar Papelera…» en la barra y en el aviso con confirmación, vaciando, vaciada y con fallos; sin «Acceso total al disco» en macOS, «Abrir la Papelera» en Finder; `barrendero-cli trash`; canvas versiones 27 y 28, mesas 3.59–3.63; specs `folder-deletion`, `folder-explorer` y `design-system` ampliadas). Al probarlo a mano salió un fallo anterior (desde 2.3b): en macOS hacían falta dos clics en «Mover a la Papelera» porque el WebKit del sistema calculaba mal el alto de la leyenda de `RadioGroup` en el diálogo; corregido y comprobado en la app real. `lint`, `test` y `test:e2e` pasan en las dos máquinas, con las capturas `-win32` regeneradas. **Hito 2 completo (versión 0.1).** Siguiente: `/openspec-propose add-release-pipeline` (3.1).
   - **Pendiente a mano** (se archivó con la decisión del usuario; lo comprobado está en `openspec/changes/archive/2026-11-26-add-empty-trash/tasks.md`, 6.6 y 6.7):
     - macOS: en `pnpm tauri dev`, vaciar la Papelera de una imagen de disco de prueba desde el aviso y desde la barra, Cancelar, «Abrir la Papelera» en Macintosh HD sin «Acceso total al disco», y VoiceOver en el diálogo.
     - Windows 11: en `pnpm tauri dev`, lo mismo con la Papelera de reciclaje de un VHD de prueba, una unidad `subst` sin «Vaciar Papelera…» y Narrador.
21. ~~3.3 `add-scan-cache`~~ → hecho y archivado el 2026-11-26 (adelantado a 3.1 por decisión del usuario; análisis guardados: el último de cada unidad, también el parcial, en `<app_data_dir>/scans` con cabecera legible y nodos en preorden (`postcard` + `zstd`) que se reconstruyen con `TreeBuilder`, escritura atómica y un hilo propio que guarda al terminar y tras cada borrado, deshacer o vaciado; la unidad se reconoce por el volumen (UUID del volumen `Data` en el arranque de macOS, GUID del volumen en Windows, punto de montaje en red); `list_saved_scans`, `open_saved_scan` y `scannedAt` en el resumen; «Analizado hace…», «(parcial)» y «Ver último análisis» en Unidades, con abriendo y dañado; mock con `?saved=`; `barrendero-cli saved` y `bench cache` (5 M de nodos: abrir en 0,48 s en el MacBook y 0,58 s en pc-juegos); canvas versión 31, mesas 1.6–1.9; spec `scan-cache` nueva y `drive-listing` y `folder-explorer` modificadas). En la primera prueba a mano salió un fallo: un nombre con `\` (válido en macOS) hacía que el análisis de «Macintosh HD» se diera por dañado; corregido con una prueba de propiedades con nombres arbitrarios. `lint`, `test` y `test:e2e` pasan en las dos máquinas, con las capturas `-win32` regeneradas, y el usuario lo validó en la app real en macOS y en Windows 11. Siguiente: `/openspec-propose add-release-pipeline` (3.1).
22. ~~3.1 `add-release-pipeline`~~ → hecho y archivado el 2026-11-26 (instaladores construidos en local con `pnpm release`, por decisión del usuario sin GitHub Actions, sin firma y sin actualizaciones automáticas: `.dmg` universal con firma *ad hoc* en macOS y solo el `.exe` NSIS x64 en Windows, sin `.msi` ni ARM64; versión única 0.1.0 comprobada por `pnpm test:scripts`; salida en `dist/release/<versión>/` con `SHA256SUMS-<so>.txt`). Validado por el usuario instalando en el MacBook y en pc-juegos. Pendiente:
     - Probar el `.dmg` universal en un Mac Intel (no hay máquina; solo se comprobó `lipo -archs`).
     - Firma, notarización y actualizaciones: 3.7 `add-signed-updates`.
23. ~~3.2 `add-permissions-onboarding`~~ → hecho y archivado el 2026-11-26 (permisos: motivo de cada carpeta sin permiso en el núcleo, en el avance y en el análisis guardado; módulo `permissions` con el sondeo de «Acceso total al disco» y la elevación de Windows; `check_permissions`, `open_permission_settings`, `restart_app` y `relaunch_elevated`; banner en Unidades solo en macOS con «Ahora no» y «Reabrir Barrendero»; avisos de Analizando por motivo con «Abrir Ajustes del Sistema» o «Ejecutar como administrador»; `Notice` con acción extra; `barrendero-cli permissions`; spec `permissions` nueva y `disk-scan` y `design-system` modificadas; comprobado a mano en el MacBook y en pc-juegos). Sin «Acceso total al disco», `scan /` en el MacBook da 193 carpetas protegidas por macOS, 252 denegadas y 1 de otro error (2026-11-26); con el permiso concedido a Barrendero quedan 24 protegidas por macOS (las de SIP) y `~/Library/Mail` se lee.
24. ~~3.3b `add-explorer-scan-notices`~~ → hecho y archivado el 2026-11-27 (intercalado por decisión del usuario: los avisos del análisis y las carpetas sin permiso se vuelven a ver desde el Explorador, también en un análisis reabierto. Consulta `unreadable_folders` en el núcleo, `get_unreadable_folders` y `unreadableByReason` en `TreeSummary`, «N carpetas sin acceso» en la cabecera solo si las hay, diálogo «Avisos del análisis» con la acción del permiso o la sugerencia de reanalizar, `UnreadableList` compartida con Analizando e `iconTone` en `Button`. Mesas 3.64–3.68 (canvas versiones 37 y 38). Specs `folder-explorer`, `disk-scan` y `design-system` modificadas). `lint`, `test` y `test:e2e` pasan en el MacBook.
   - **Pendiente a mano** (se archivó con la decisión del usuario; detalle en `openspec/changes/archive/2026-11-27-add-explorer-scan-notices/tasks.md`, 7.2 y 7.3):
     - macOS: con el `.dmg`, el acceso y el diálogo tras analizar «Macintosh HD» sin «Acceso total al disco», «Abrir Ajustes del Sistema», el texto con el permiso concedido, reabrir el análisis y VoiceOver.
     - ~~Windows 11 (pc-juegos): `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` regeneradas~~ → hecho en 4.1a (2026-11-27): tres pruebas de `unreadable.rs` y una de `scan.rs` esperaban rutas con `/` también en Windows (corregidas) y faltaban sus capturas `-win32` (generadas). Queda, con el `.exe`: «Ejecutar como administrador», la confirmación, la UAC y Narrador.
25. ~~3.3c `add-resizable-panel`~~ → hecho y archivado el 2026-11-27 (intercalado por decisión del usuario: el panel derecho del Explorador ocupa el 25 % del ancho, entre 360 y 720 px, igual que antes a 1440 px, y el divisor entre el icicle y el panel lo ensancha o estrecha cuando caben lado a lado. Se maneja con el teclado y se vuelve al ancho automático con doble clic o Inicio. La proporción elegida se recuerda en `localStorage`. Componente `Splitter`, `panel-width.ts` puro, tokens `explorer.*`, `splitter.*` y `ratio.panel`, mesas 3.69–3.73 (canvas versión 39). Specs `folder-explorer` y `design-system` modificadas). `lint`, `test` y `test:e2e` pasan en el MacBook; arrastrar con 2 M de carpetas da una mediana de 0,8 ms por fotograma. Validado por el usuario en macOS.
   - **Pendiente a mano** (se archivó con la decisión del usuario; detalle en `openspec/changes/archive/2026-11-27-add-resizable-panel/tasks.md`, 6.3):
     - ~~Windows 11 (pc-juegos): `pnpm lint`, `pnpm test` y `pnpm test:e2e`, con las capturas `-win32` regeneradas (las del catálogo y las nuevas de `panel-width`)~~ → hecho en 4.1a (2026-11-27). Queda, con el `.exe`: el arrastre, el doble clic, el teclado y el ancho recordado, el escalado al 125 % o al 150 %, la ventana a 960 px y Narrador.
26. **Orden de lo que queda (2026-11-27, decisión del usuario)**, por lo que aporta al usuario: 4.1a `add-suggestion-rules` → 4.1b `add-suggestions-screen` (4.1 `add-cleanup-suggestions` dividido en el motor de reglas y la pantalla) → 4.1c `add-suggestion-exclusions` (intercalado al validar 4.1b) → 3.4 `add-folder-rescan` (antes `add-fs-sync`; la vigilancia en vivo se descartó, 01-funcional §7, decisión 18) → 4.2 `add-treemap-view` → 3.6 `add-light-theme` → 3.5 `add-language-setting` (adelantado a 3.4 y 3.6 por decisión del usuario el 2026-11-27, con la Ajustes mínima) → 4.3 `add-ntfs-fast-scan` (RNF-1 ya se cumple sin la MFT) → 4.4 `add-ai-folder-explain` → 3.7 `add-signed-updates` (bloqueado por la cuenta de Apple Developer y el certificado). La pantalla Ajustes nace en 3.5 (decisión 23 de 01-funcional); 4.4, 3.7, la profundidad del icicle (RF-EXP-1) y el umbral de ficheros grandes (RF-SCN-9) le añadirán sus secciones.
27. ~~4.1a `add-suggestion-rules`~~ → hecho y archivado el 2026-11-27 (sugerencias de limpieza en el backend, sin cambios visibles: 15 reglas como datos en `rules/suggestions.toml`, evaluadas sobre el árbol sin sugerir nunca nada protegido ni sin permiso, con las condiciones en el disco solo de los candidatos; `get_suggestions` con `SuggestError`, mock con `ui/fixtures/suggestions/`, `barrendero-cli suggest` y `bench suggest`, 111 ms en el MacBook y 166 ms en pc-juegos con 5 M de nodos; spec `cleanup-suggestions` nueva). En el MacBook, `suggest ~` da 8 sugerencias y 28,7 GB; en pc-juegos, 5 y 31,4 GB. Al comprobarlo en Windows se corrigieron, por decisión del usuario, cuatro pruebas de 3.3b que esperaban rutas con `/` y se regeneraron 21 capturas `-win32` de 3.3b, 3.3c y el catálogo. `lint`, `test` y `test:e2e` pasan en las dos máquinas.
28. ~~4.1b `add-suggestions-screen`~~ → hecho y archivado el 2026-11-27 (pantalla Sugerencias como vista de la ruta del Explorador, `?view=suggestions`, con acceso «Sugerencias · total» en su cabecera: grupos, selección propia con las «Seguro» preseleccionadas, «Solo las seguras», «Ninguna», resumen con el espacio libre como la barra de la unidad, la Papelera como tarjeta propia y la misma confirmación de borrado con una fila por sugerencia; textos de las 15 reglas en los dos idiomas; `SuggestionCard`, `SelectionSummary`, `DeletePathList` con título y detalle y el `Skeleton` de una sugerencia; canvas versión 40 con las mesas 04–04.6, validadas; specs `cleanup-suggestions`, `folder-explorer` y `design-system` ampliadas). Sin cambios en Rust ni en IPC, salvo un `use` de 4.1a que solo usaba una prueba de Unix y rompía `clippy` en Windows. Al regenerar las capturas con `--update-snapshots=all` salieron cambios que la tolerancia del 1 % había dejado pasar (el botón de la cabecera, el contenido de `CoreSimulator` bajo los diálogos y un logo antiguo en las de Unidades). `lint`, `test` y `test:e2e` pasan en las dos máquinas; el usuario validó la app en macOS y, con el instalador de `c3bae0f`, en Windows.
   Al validarla, el usuario vio que lo que las reglas dejan fuera por estar protegido o sin permiso no se dice en ningún sitio, y eligió contarlo por sugerencia: 4.1c `add-suggestion-exclusions`.
29. ~~4.1c `add-suggestion-exclusions`~~ → hecho y archivado el 2026-11-27 (cada sugerencia dice lo que su regla dejó fuera por estar protegido o sin permiso, `excluded` en `Suggestion`, contado en `suggest::plan` sin recorridos nuevos, una sola vez entre reglas y nada en las reglas con condiciones en el disco; una protegida y sin permiso cuenta como protegida; una regla con solo exclusiones da una sugerencia sin nodos, que se pinta como tarjeta sin casilla y no cuenta en la selección ni en el resumen; «Ver los avisos del análisis» abre el diálogo de 3.3b; regla informativa `windows-update` sobre la caché de Windows Update, protegida, por decisión del usuario durante la validación (decisión 21 de 01-funcional); `SuggestionCard` con `excluded`, `actionLabel` y `blocked`; mock con `?suggest=excluded`; `barrendero-cli suggest` con «left out» y «nothing to delete»; canvas versiones 41 a 44 con las mesas 4.7 y 4.8, validadas). `lint`, `test` y `test:e2e` pasan en las dos máquinas; el usuario validó la app en macOS sin y con «Acceso total al disco» (con el `.dmg` hay que volver a añadir Barrendero en Ajustes tras reinstalar, porque la firma *ad hoc* cambia), y en Windows 11 se comprobó la app sin elevar con UI Automation (1.146 carpetas sin permiso en `Temp`, Windows Update protegida con 153 MB); Narrador no se escuchó.
30. ~~4.2 `add-treemap-view`~~ → hecho y archivado el 2026-11-27, adelantado a 3.4 por decisión del usuario (treemap anidado con cabeceras, *squarified*, con el hueco de lo recortado y la misma selección, marcado, menú, tooltip, teclado, capa accesible y animación que el icicle; 5 niveles para el treemap y 4 para el icicle, con la selección llevada a su carpeta más cercana al cambiar; una carpeta sin sitio para sus hijos o para su nombre se pinta lisa; un aclarado por nivel con `overlay.depth` y borde interior en todos los bloques; selector «Icicle / Treemap» (`ViewToggle`) con la vista recordada en `localStorage` y `?viz=` en el mock; tokens `treemap.*` y `overlay.depth`; canvas versión 45 con las mesas 3.74–3.80, validadas). Sin cambios en Rust ni en IPC. Los 5 niveles, la regla del nombre, el aclarado y el borde salieron de dos revisiones del usuario con su disco. Fluidez con `?tree=huge`: mediana de 1,4 ms por fotograma. `lint`, `test` y `test:e2e` pasan en las dos máquinas; en Windows 11 se comprobó el `.exe` instalado con UI Automation (cambiar de vista con selección, entrar y subir, vista recordada al reabrir, escalado al 150 %), y el usuario validó la app en macOS y en Windows. Con poca altura, la leyenda del treemap queda bajo la barra «Para borrar» y hay que desplazar la página, como pasa con el icicle (el alto mínimo del treemap es mayor).

31. ~~3.5 `add-language-setting`~~ → hecho y archivado el 2026-11-27, adelantado a 3.4 y 3.6 por decisión del usuario, con una Ajustes mínima (decisión 23 de 01-funcional): diálogo sobre cualquier pantalla con «General › Idioma» («Igual que el sistema», «Español», «English»), abierto con el engranaje de Unidades y del Explorador y con «Ajustes…» (⌘,) del menú de macOS; cambio en caliente sin perder el estado, también en el lienzo del mapa; elección en `settings.json` (módulo `settings` del núcleo: lectura tolerante, escritura atómica) con aviso si no se puede guardar; `get_language_setting`, `set_language_choice` y `settings://open`; menú de macOS propio y traducido; `BARRENDERO_LANG` y `?lang=` como idioma del sistema; `IconButton` de 44 px y `lang` por opción en `RadioGroup`; spec `app-settings` nueva y `localization` ampliada; canvas versiones 46 y 47 (mesas 01.12, 3.81 y 06–06.4), validadas y publicadas en claude.ai junto con lo de 4.2, que faltaba allí. `lint`, `test` y `test:e2e` pasan en las dos máquinas; el usuario vio la app funcionando en Windows 11.
   - **Pendiente a mano** (se archivó con la decisión del usuario; detalle en `openspec/changes/archive/2026-11-27-add-language-setting/tasks.md`, 7.1 y 7.2):
     - macOS: con `pnpm tauri dev` y con el `.dmg`, el cambio en caliente de la interfaz y del menú, la elección recordada, `settings.json` dañado y sin permiso de escritura, VoiceOver, y que lo que añade AppKit al menú siga al idioma del sistema. Hecho: el menú arranca en español con «Ajustes…» (⌘,), leído en un binario de depuración.
     - Windows 11: escalado al 150 %, ventana a 960 px y Narrador.

   Siguiente, según el orden del punto 26: 3.4 `add-folder-rescan`, que 4.2 y 3.5 adelantaron.

32. ~~3.4 `add-folder-rescan`~~ → hecho y archivado el 2026-11-27 (volver a analizar una carpeta a petición y aviso de desfase por el espacio usado; detalle en la fila 3.4). Validado por el usuario en macOS con `pnpm tauri dev`: reanalizar y cancelar una carpeta, y el aviso de desfase en las dos direcciones, en directo, al reabrir, con «Cerrar» y con «Reanalizar».
   - **Pendiente a mano** (se archivó con la decisión del usuario; detalle en `openspec/changes/archive/2026-11-27-add-folder-rescan/tasks.md`, 8.2 y 8.3):
     - macOS: «Macintosh HD» sin «Acceso total al disco» y `~/Library/Mail` tras concederlo, VoiceOver y el `.dmg`.
     - Windows 11 (pc-juegos): toda la comprobación, con `pnpm lint`, `pnpm test` y `pnpm test:e2e` y las capturas `-win32` regeneradas (las 7 nuevas de `rescan.test.ts` y `treemap-menu`). Hecho en parte con 3.6 (2026-11-27): `lint`, `test` y `test:e2e` pasan en pc-juegos, con las capturas `-win32` de `rescan.test.ts` y las atrasadas regeneradas, y la prueba `protected_folders_keep_their_lock_after_a_rescan`, que fallaba en Windows (reglas de macOS comprobadas con el separador de Windows), arreglada.

   Siguiente, según el orden del punto 26: 3.6 `add-light-theme`.

33. ~~3.6 `add-light-theme`~~ → hecho y archivado el 2026-11-28 (tema claro con las mismas claves que el oscuro, que sigue la apariencia del sistema y se fija en «Ajustes › Apariencia»; detalle en la fila 3.6). Canvas versión 49, validado por el usuario con las opciones de Ajustes en horizontal. Validado por el usuario en macOS. En pc-juegos (2026-11-27): `lint`, `test` y `test:e2e` pasan (capturas `-win32` regeneradas); con la app real, sin destello al abrir en claro ni con «Oscuro» guardado, la barra de título y la página siguen al modo de aplicaciones en vivo, y volver a «Igual que el sistema» tras una elección fija lo sigue de nuevo (WebView2 vuelve a «Auto»).
   - **Pendiente a mano** (se archivó con la decisión del usuario; detalle en `openspec/changes/archive/2026-11-28-add-light-theme/tasks.md`, 7.3): Windows 11 con escalado al 150 % y Narrador.

30. **4.4 redefinido y dividido (2026-11-28, decisión del usuario)**: la IA solo con la suscripción de Claude Code del usuario (decisión 25 de 01-funcional), en 4.4a `add-ai-folder-explain` (una carpeta, Ajustes e informes guardados) y 4.4b `add-ai-drive-analysis` (toda la unidad, en Sugerencias). 4.4a se adelanta a 4.3 `add-ntfs-fast-scan`.

34. ~~4.4a `add-ai-folder-explain`~~ → hecho y archivado el 2026-11-28 («¿Qué es esto?» de una carpeta con el Claude Code del usuario, Ajustes › Inteligencia Artificial e informes guardados; detalle en la fila 4.4a). Validado por el usuario en macOS con el `.dmg` abierto desde Finder y en Windows 11 con el `.exe` de `pnpm release`. En pc-juegos: `lint`, `test` y `test:e2e` pasan (capturas `-win32` regeneradas); consulta real con Haiku, sesión caducada → «sin sesión» con el mensaje de Claude Code, y cancelar cierra `claude.exe` y su `conhost.exe` sin dejar procesos.
   - **Sin probar**: Claude Code instalado con npm (`claude.cmd`) en Windows; pc-juegos solo tiene el instalador nativo.

35. ~~4.4b `add-ai-drive-analysis`~~ → hecho y archivado el 2026-11-29 («Analizar la unidad con Claude» en Sugerencias, sin repetir las reglas; detalle en la fila 4.4b). Se archiva con comprobaciones a mano pendientes, por decisión del usuario. En el Mac pasan `lint`, `test` y `test:e2e`. En pc-juegos pasan `lint`, `test` y `test:e2e`, con 11 capturas `-win32` nuevas o cambiadas. Con la CLI y Haiku sobre `C:\`, 15 recomendaciones en 80 s, con rutas `~\…` y ninguna que repita una regla; sin sesión → `NotLoggedIn`; y cancelar no deja `claude.exe` vivo. Validado por el usuario con el `.exe` de `pnpm release`: el análisis desde Sugerencias y el informe guardado tras cerrar y abrir la app.
   - **Pendiente en macOS** (tarea 6.2, nada hecho a mano): con Opus y con Haiku sobre «Macintosh HD», que ninguna recomendación repita una regla, seleccionar una y borrarla a la Papelera (en una carpeta de prueba) y deshacer, informe guardado tras reiniciar, desfase tras liberar espacio, cancelar y VoiceOver. Revisar también si los topes de `Budget::DRIVE` necesitan ajuste.
   - **Pendiente en Windows** (tarea 6.3): escalado al 150 % y Narrador.

   Siguiente, según el orden del punto 26 con el cambio del 30: 4.3 `add-ntfs-fast-scan`.

36. ~~4.2b `make-treemap-default-view`~~ → hecho y archivado el 2026-11-29, intercalado por decisión del usuario: el treemap es la vista por defecto del Explorador y va primero en el selector «Treemap / Icicle» (detalle en la fila 4.2b). En el Mac pasan `lint`, `test` y `test:e2e`, con las capturas `-darwin` del selector regeneradas con tolerancia 0 y revisadas una a una. Canvas versión 52, con 19 mesas reexportadas. Validado por el usuario. No cambia el orden del resto.
   - **Pendiente en Windows** (tarea 5.4): regenerar en pc-juegos las capturas `-win32` del selector, con tolerancia 0 como las `-darwin`, porque con el 1 % las viejas siguen pasando.

   Siguiente, según el orden del punto 26 con el cambio del 30: 4.3 `add-ntfs-fast-scan`.
