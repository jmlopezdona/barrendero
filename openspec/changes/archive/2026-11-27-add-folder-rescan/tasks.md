# Tasks

## 1. Núcleo: injerto completo y reanálisis (`tree`, `protected`, `fs_sync`)

- [x] 1.1 `Tree::replace_contents` quita la marca de sin permiso y su motivo de la carpeta cuando la raíz del análisis nuevo se pudo leer, y la saca de `unreadable()` (design D1). Pruebas en `tree.rs` con árboles sintéticos:
  - carpeta `restricted` que pasa a legible: sin marca y `unreadable_counts()` baja en 1;
  - carpeta que sigue sin leerse: mantiene su motivo;
  - las sin permiso de dentro se sustituyen por las del análisis nuevo.

  Las pruebas existentes de `replace_contents`, `delete` y `view` siguen pasando.
- [x] 1.2 Módulo `crates/barrendero-core/src/fs_sync.rs` con `rescan_outcome` (`Replace` / `Gone` / `NotAFolder`, D1). Pruebas con `tempfile` (solo en directorios temporales):
  - carpeta que encoge, crece o desaparece;
  - ruta que ahora es un fichero;
  - ruta que ahora es un enlace;
  - una carpeta con un volumen montado dentro no lo cruza.
- [x] 1.3 `fs_sync::drift(expected, space)` con el umbral `max(1 GB, total / 100)` (D4). Pruebas de tabla: `Unknown` sin esperado o sin espacio; justo por debajo y justo en el umbral; disco de 32 GB y de 500 GB; delta positiva y negativa.
- [x] 1.4 Las protegidas sobreviven a un injerto: volver a resolver `ProtectedNodes` sobre el árbol injertado da el candado a `~/Documents` tras reanalizar `~`, y `Protector::guard` rechaza su ruta. Prueba en `protected/tests.rs`, con reglas de macOS y de Windows (`C:\Users\ana\AppData`).
- [x] 1.5 Memoria tras injertar: una prueba `#[ignore]` (en `--release`) reanaliza 3 veces una carpeta de 1 M de nodos sintéticos y anota los nodos y bytes de la arena en `02-arquitectura.md` §7 (riesgo de D1).

## 2. Núcleo: formato del análisis guardado v2 (`cache`)

- [x] 2.1 `FORMAT_VERSION = 2` con `expected_used: Option<u64>` en `SavedMeta`; lectura de la versión 1 (`SavedMetaV1`) con `None`; escritura siempre en la 2 (D3). Pruebas en `cache/format.rs`:
  - ida y vuelta de la 2 con y sin esperado;
  - un fichero de la 1 generado en la prueba con el codificador antiguo se abre con su árbol, su fecha y `None`;
  - `read_meta` lee las dos versiones;
  - la versión 3 da `OtherVersion`;
  - truncado sigue dando `Damaged`.
- [x] 2.2 `barrendero-cli saved` muestra la versión del formato y el usado esperado de cada análisis (o «—»). Comprobar a mano con un análisis guardado de 3.3 y uno nuevo.

  - *Hecho (MacBook)*: con el análisis real de 3.3 dice «format 1» y que no tiene usado esperado. Al probarlo el usuario, ese mismo análisis reescrito por un reanálisis de carpeta salía como «format 2» con «(format 1)», que confundía: el mensaje pasa a «no expected space in use: scan the drive again (saved before format 2, or the drive did not report its space)». Con uno de la versión 2 escrito con `ScanStore` en una carpeta temporal (`saved --dir`) dice «format 2» y «expects 386.2 GB in use · 391.2 GB now: stale (+5.0 GB)»: en «Macintosh HD» (494 GB) el umbral es de 4,94 GB.

## 3. App: comandos y usado esperado (`src-tauri`)

- [x] 3.1 `Open.expected_used` (D4):
  - al terminar un análisis, `space.used` de la unidad;
  - al abrir un guardado, el de su cabecera;
  - se ajusta en el borrado definitivo, al vaciar la Papelera y al reanalizar;
  - no cambia al mover a la Papelera ni al deshacer;
  - se guarda en la cabecera.

  Pruebas sin Tauri en `delete.rs` / `scan.rs` con árboles sintéticos y unidades falsas, sin borrar nada fuera de `tempfile`.
- [x] 3.2 `rescan_folder(scanId, node, onProgress)` y `cancel_rescan(scanId)` en `spawn_blocking`, con el escáner fuera del candado y `DeleteState.running` como exclusión (D2). Pruebas sin Tauri con `tempfile`:
  - una carpeta que encoge ajusta los antepasados y la `generation`, y se vuelve a guardar;
  - una carpeta que no está se quita (`gone: true`);
  - un fichero o «no existe» dan `notAFolder` / `noSuchNode`;
  - con un borrado en curso, `busy`, y un borrado durante el reanálisis, `alreadyDeleting`;
  - cancelar deja árbol, `generation` y guardado intactos;
  - el análisis cerrado durante el reanálisis da `scanNotOpen`;
  - el «Deshacer» pendiente queda en `nothingToUndo`;
  - el avance llega con ficheros y bytes.
- [x] 3.3 Volver a resolver las protegidas también tras el injerto de `delete::apply` y de `refresh_trash_folder` (D1). Prueba de regresión: un borrado parcial de una carpeta con una protegida dentro deja la protegida con `protected: true` en `get_children`, y el backend rechaza borrarla.
- [x] 3.4 `get_scan_drift(scanId)` con `list_drives()` y `fs_sync::drift` (D4). Prueba con unidades falsas: `unknown` sin esperado o sin espacio, `stale` con su delta y `scanNotOpen`.
- [x] 3.5 Registrar los comandos y tipos en `specta_builder()`, ejecutar `pnpm bindings` y versionar `ui/src/lib/ipc/bindings.ts`. Pasa `bindings_are_up_to_date`.
- [x] 3.6 `docs/02-arquitectura.md`:
  - §4.6 con el diseño cerrado (`fs_sync`, D1–D4);
  - el formato del análisis guardado en su versión 2;
  - §5.1 con `rescan_folder`, `cancel_rescan`, `get_scan_drift` y sus tipos;
  - la tabla de riesgos;
  - §7 con las pruebas nuevas.

## 4. Canvas

- [x] 4.1 Mesas 3.82–3.88 (alcance `3.4`, D6) en `Explorer.dc.html`, con escenarios nuevos y envoltorios `Explorer*.dc.html`:
  - 3.82: menú con «Volver a analizar esta carpeta»;
  - 3.83: tarjeta con la acción;
  - 3.84: diálogo con avance;
  - 3.85: carpeta actualizada;
  - 3.86: ya no estaba;
  - 3.87: desfase en macOS;
  - 3.88: desfase en Windows 11.

  Se decide ahí si el aviso de desfase es un `Banner` con cierre o un `Notice` (pregunta abierta del design). Todo color o tamaño nuevo va antes a `tokens.json`, y `design-coverage.test.ts` pasa.
- [x] 4.2 Exportar las mesas a `docs/design-hifi/` (puerto libre y `curl` antes; ver la memoria de reexportar el canvas). Comprobar que `03-explorador.png` y `03.74-selector.png` salen idénticas y actualizar `docs/design-hifi/README.md` con la tabla y la versión 48. **Validación del usuario antes de seguir con la UI.**

  - *Hecho (2026-11-27, canvas versión 48)*: mesas 3.82–3.88 exportadas; las de control (`03-explorador.png`, `03.74-selector.png`, `03.81-engranaje.png`) salen idénticas byte a byte. *Validado por el usuario (2026-11-27)*.

## 5. UI: lógica pura, textos, componentes y mock

- [x] 5.1 `ui/src/lib/explore/rescan.ts` con `rescanResult`, `pruneCart` y `focusAfterRescan` (D5). Pruebas en `rescan.test.ts`:
  - el resultado al encoger, al crecer y al desaparecer, en es y en en;
  - las marcas de dentro se quitan y la de la propia carpeta se conserva;
  - el foco de dentro sube a la carpeta y el de fuera no se mueve.
- [x] 5.2 Textos en `es.ts` y `en.ts` (`explore.menu.rescanFolder`, `explore.rescan.*`, `explore.drift.*`) con el glosario de `04-diseno-ui.md` §2.9. Compila con los dos diccionarios y pasan `no-literal-text.test.ts` e `i18n`.
- [x] 5.3 `Banner` con cierre opcional (`onclose` y su etiqueta), o lo que decida el canvas en 4.1. Entrada en `/catalog`, prueba en `ui/e2e/components.dev.test.ts`; pasa `no-hardcoded-values.test.ts`.

  - *Resuelto en el canvas (4.1)*: el aviso de desfase usa la acción de `Banner` con dos botones («Reanalizar» y «Cerrar», como el «Ahora no» de Unidades), así que `Banner` no cambia y no hay entrada nueva en `/catalog`.
- [x] 5.4 Mock:
  - `rescanFolder` y `cancelRescan` sobre `MockTree`, con `&rescan=grow|gone|notAFolder|busy|fail` y `&rescanDelay=<ms>`;
  - `getScanDrift`, con `&drift=more|less|unknown`.

  Documentarlo en `ui/fixtures/README.md` y `AGENTS.md`. Pruebas en `mock-tree.test.ts`: los antepasados y el resumen se ajustan, cancelar no cambia nada y `gone` quita el nodo.

## 6. UI: Explorador

- [x] 6.1 «Volver a analizar esta carpeta» en el menú contextual (icicle, treemap y lista) y en la tarjeta de selección, solo para carpetas que no son la raíz. Pruebas e2e con el mock:
  - aparece en una carpeta y en una protegida;
  - no aparece en un fichero, en «Otros ficheros» ni en la raíz;
  - se activa con el teclado desde el menú y la tarjeta.
- [x] 6.2 Diálogo de avance (D5): modal, foco en «Cancelar», Esc cancela, avance anunciado, sin pintarse si dura menos del umbral. Pruebas e2e con `&rescanDelay=2000`: el diálogo y su captura (comparada con la mesa 3.84), y que cancelar devuelve el foco y no cambia la vista.
- [x] 6.3 Resultado y refresco: el aviso de 3.85 / 3.86, o el de error (`busy`, `notAFolder`, `fail`); recarga de resumen, vista, hijos, sugerencias, Papelera y avisos con la `generation` nueva; marcas podadas con anuncio; foco que salta a la carpeta. Pruebas e2e con cada `&rescan=` y capturas de 3.85 y 3.86.
- [x] 6.4 Aviso de desfase: `getScanDrift` al montar, al volver a la ventana y con cada `drives://changed` (el sondeo de unidades, sin lecturas nuevas del disco; en el mock, `window.__barrenderoMock` o el evento simulado); aviso bajo la cabecera con «Reanalizar» (lleva a Analizando de la misma unidad) y «Cerrar» (no vuelve en esa apertura); anunciado por el lector de pantalla. Pruebas e2e con `&drift=more|less|unknown` y capturas comparadas con 3.87 y 3.88 (`&drives=windows`).
- [x] 6.5 Textos en inglés: pruebas en `ui/e2e/i18n.test.ts` del menú, el diálogo, el resultado y el aviso de desfase con `?lang=en`.
- [x] 6.6 `docs/04-diseno-ui.md`:
  - §2.6: `Banner` con cierre (o el componente elegido);
  - §2.9: glosario («Volver a analizar esta carpeta» / «Rescan this folder», «El disco ha cambiado desde el análisis»);
  - §3: estados del Explorador de reanálisis y desfase;
  - §4: estado del canvas.

## 7. Documentación

- [x] 7.1 `docs/01-funcional.md`:
  - RF-SYN-1: a qué carpetas se ofrece, carpeta desaparecida, exclusión con el borrado, deshacer anulado;
  - RF-SYN-2: usado esperado con sus ajustes y umbral `max(1 GB, 1 %)`;
  - RF-CCH-1: los guardados de la versión anterior se siguen abriendo.
- [x] 7.2 `docs/03-planificacion.md`: la fila 3.4 `add-folder-rescan` con lo hecho y el paso del punto 26 de §5 («Siguiente: 3.6 `add-light-theme`»). El ✅ se pone al archivar.
- [x] 7.3 `docs/design-hifi/`: comprobar que las mesas 3.82–3.88 y el README coinciden con lo implementado; reexportar si la UI obligó a cambiar el canvas.
- [x] 7.4 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones en una sección «Cambios al implementar». Revisar también `README.md` y `AGENTS.md`.

## 8. Verificación

- [x] 8.1 En el MacBook pasan `pnpm lint`, `pnpm test` y `pnpm test:e2e`.
  - *Hecho (2026-11-27, MacBook)*: `pnpm lint`, `pnpm test` (Rust: 293 del núcleo y 97 de la app; 650 de vitest) y `pnpm test:e2e` (349) pasan. Cambió la captura `treemap-menu` (el menú tiene una entrada más) y hay 7 nuevas en `rescan.test.ts-snapshots`. Las demás capturas con la tarjeta de una carpeta o con el menú abierto siguen dentro de la tolerancia (1 %).
- [x] 8.2 Comprobación manual en macOS (MacBook), con la app de depuración y con el `.dmg` de `pnpm release` (`--allow-dirty`):
  - analizar «Macintosh HD»;
  - en una carpeta de prueba bajo `~/tmp-barrendero`, crear 2 GB y borrarlos desde la terminal; volver a analizarla, ver el aviso y los antepasados ajustados; cancelar un reanálisis de `~/Library`;
  - sin «Acceso total al disco», conceder el permiso, reabrir y reanalizar `~/Library/Mail`: deja de estar sin acceso;
  - cerrar la app, crear 5 GB fuera, reabrir con «Ver último análisis»: aviso de desfase; «Cerrar» y «Reanalizar»;
  - abrir un análisis guardado con la versión anterior (de 3.3): se abre sin aviso;
  - VoiceOver en el menú, el diálogo y el aviso.
  - *Hecho por el usuario (2026-11-27, MacBook)*: volver a analizar una carpeta y cancelar un reanálisis funcionan bien.
  - *Hecho con el usuario (2026-11-27, MacBook, `pnpm tauri dev`)*: desfase de verdad. Tras «Reanalizar» «Macintosh HD» (494 GB, umbral 4,94 GB), `barrendero-cli saved` da «expects 397.4 GB in use · 397.4 GB now: current». Al borrar un fichero de 6,29 GB escrito con `dd` da «391.1 GB now: stale (-6.3 GB)» y la app muestra «El disco ha cambiado desde el análisis · Hay 6,3 GB menos en uso…» con «Reanalizar» y «Cerrar». También se vio que un análisis anterior a 3.4 no tiene usado esperado (no avisa, como está previsto) y que «Duplicar» en Finder crea un clon de APFS que no cambia el espacio usado, así que tampoco avisa.
  - *Hecho con el usuario*: tras cerrar la app y reabrir el análisis con «Ver último análisis», el aviso vuelve a salir (el usado esperado viaja con el análisis guardado).
  - *Hecho con el usuario*: «Cerrar» y «Reanalizar» del aviso de desfase funcionan.
  - *Hecho con el usuario*: con el aviso de «6,3 GB menos» a la vista, volver a crear el fichero con `dd` hace que el aviso desaparezca solo, sin tocar la app (el sondeo de unidades ve el cambio y el desfase vuelve a «al día»). El análisis guardado seguía siendo el anterior al `rm` (mismos nodos y ficheros, referencia 397,4 GB) aunque se había probado «Reanalizar»: lo más probable es que ese análisis no llegara a terminar. Repetida la prueba (borrar, «Reanalizar» desde el aviso hasta el Explorador nuevo), `saved` da un análisis de hace 0 min con 347,8 GB y «expects 391.1 GB in use · 391.1 GB now: current»: la referencia nueva se guarda. Al volver a crear el fichero, `saved` da «397.4 GB now: stale (+6.3 GB)» y la app muestra «Hay 6,3 GB más en uso…»: las dos direcciones funcionan.
  - *Validado por el usuario (2026-11-27)*: se da por buena la comprobación en macOS. Quedan sin probar a mano «Macintosh HD» sin «Acceso total al disco» y `~/Library/Mail` tras concederlo, VoiceOver y el `.dmg`.
- [ ] 8.3 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e`, con las capturas `-win32` regeneradas y revisadas;
  - con el `.exe` instalado: reanalizar una carpeta de `C:\Users\<usuario>\tmp-barrendero` tras cambiarla en el Explorador de Windows;
  - desfase al volver a la ventana tras copiar 8 GB fuera;
  - reanalizar `C:\Users\<usuario>` mantiene el candado en `AppData`;
  - Narrador en el menú, el diálogo y el aviso.
  - *Pendiente* (se archiva por decisión del usuario, 2026-11-27): toda la comprobación en Windows 11, incluidas las capturas `-win32` (las 7 nuevas de `rescan.test.ts` y `treemap-menu`).
- [x] 8.4 `openspec validate add-folder-rescan --strict` pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-folder-rescan` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Crea la spec `fs-sync` y modifica `folder-explorer` y `scan-cache`. Marcar 3.4 como hecho en la tabla de hitos.
