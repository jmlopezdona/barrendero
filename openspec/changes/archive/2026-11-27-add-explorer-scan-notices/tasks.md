# Tasks

## 1. Núcleo: carpetas sin permiso de un árbol (`tree`)

- [x] 1.1 `unreadable::unreadable_folders(tree, limit)` (módulo propio, como `children`): devuelve hasta `limit` carpetas sin permiso con su motivo, ordenadas por ruta, y el total (design D1). Pruebas en `cargo test -p barrendero-core` con árboles sintéticos:
  - los tres motivos;
  - menos y más carpetas que el límite (total correcto);
  - el orden estable;
  - tras `remove` de una carpeta que contenía 3, ya no salen y el total y `unreadable_counts()` bajan en 3;
  - ida y vuelta por la caché con las mismas rutas y motivos;
  - un árbol de 50 000 carpetas sin permiso responde en menos de 50 ms (en `--release`).

## 2. App (`src-tauri`)

- [x] 2.1 `TreeSummary.unreadableByReason` (D2). Prueba en `scan.rs`: el resumen trae el recuento por motivo de un análisis con carpetas `restricted` y `denied` (`tempfile` + `chmod` en macOS), y baja tras borrar la carpeta que las contiene (borrado solo dentro del directorio temporal).
- [x] 2.2 Comando `get_unreadable_folders(scan_id, limit) -> Result<UnreadableList, TreeError>`. Pruebas sin Tauri:
  - un límite de 0 o de 1 001 da `invalidLimit`;
  - un análisis cerrado o en curso da `scanNotOpen`;
  - en Windows (pc-juegos), las rutas con `\`;
  - un análisis reabierto desde el guardado da las mismas rutas.
- [x] 2.3 Registrarlo en `specta_builder()`, ejecutar `pnpm bindings` y versionar `ui/src/lib/ipc/bindings.ts`. Pasa `bindings_are_up_to_date`.

  - *Hecho (MacBook)*: las pruebas de 2.1 y 2.2 usan un árbol sintético cargado en `ScanState` y lo borran en memoria, sin tocar el disco. El motivo con `chmod 000` ya lo cubre `unreadable_folders_travel_with_their_reason`, y la ida y vuelta por la caché la cubre la prueba del núcleo de 1.1. La prueba de las rutas con `\` (`#[cfg(windows)]`) se ejecuta en pc-juegos en 7.3.

## 3. Canvas

- [x] 3.1 Mesas 3.64–3.68 del Explorador (alcance `3.3b`, D5) en `Explorer.dc.html`, con escenarios nuevos y envoltorios `Explorer*.dc.html`:
  - 3.64: la cabecera con «214 carpetas sin acceso», también al ancho mínimo;
  - 3.65: el diálogo en macOS sin permiso;
  - 3.66: el diálogo con el permiso;
  - 3.67: Windows 11 sin elevar;
  - 3.68: la confirmación de relanzar.

  Si hace falta un color o tamaño nuevo, añadir antes el token a `tokens.json`.
- [x] 3.2 Exportar las mesas a `docs/design-hifi/` (puerto libre y `curl` antes, ver la memoria de reexportar el canvas). Comprobar que `03-explorador.png` sale idéntica píxel a píxel y actualizar `docs/design-hifi/README.md` con la tabla y la versión del canvas. Validación del usuario antes de seguir con la UI.

  - *Hecho (2026-11-26, canvas versión 37)*: alcance `3.3b` y escenarios `avisos`, `avisos-lista`, `avisos-concedido` y `avisos-relanzar` en `Explorer.dc.html`, con cinco envoltorios `ExplorerAvisos*.dc.html` nuevos y sus entradas en `canvas.json`. No hacen falta tokens nuevos (`design-coverage.test.ts` pasa). Con 960 px, el acceso cabe en la línea de la cabecera.
  - *Exportación (parte de 3.2)*: `03.64`–`03.68` en `docs/design-hifi/` y su sección en el README. Las mesas de control (`03-explorador.png` y `03.63-vaciar-windows.png`) salen idénticas píxel a píxel. *Validado por el usuario (2026-11-26)*.

## 4. UI: lógica pura, textos y mock

- [x] 4.1 `unreadableNotices(…, context)` con `'scan' | 'explorer'` (D3). Pruebas en vitest (`unreadable.test.ts`):
  - `'scan'` igual que antes;
  - `'explorer'` con FDA `missing` (acción `openSettings`), `granted` (texto de reanalizar, sin acción) y `unknown`;
  - Windows sin elevar (`runAsAdmin`) y elevado (texto de reanalizar);
  - el «Y N más.» calculado con el total del resumen.
- [x] 4.2 Textos nuevos en `ui/src/lib/i18n/messages/es.ts` y `en.ts` (`explore.notices.*` y el `relaunchText` del Explorador), con el glosario de `04-diseno-ui.md` §2.9. Compila con los dos diccionarios y pasan `no-literal-text.test.ts` y `i18n`.
- [x] 4.3 Mock: `getUnreadableFolders` y `unreadableByReason` en el resumen; árboles del Explorador con carpetas `restricted` y `denied` (macOS), `denied` (Windows), uno con más de 200 y uno sin ninguna; documentarlo en `ui/fixtures/README.md`. Pruebas en `mock-tree.test.ts` / `mock-saved.test.ts`: el límite y que borrar en el mock baja el recuento.

  - *Hecho*: 4.1 en `unreadable.test.ts` (6 pruebas nuevas). 4.2 con `explore.notices` en `es.ts` y `en.ts`. Para 4.3, `mock-unreadable.test.ts` (8 pruebas): las carpetas que informa el análisis simulado viajan junto al árbol (también al reabrir el guardado) y salen al borrar la carpeta que las contiene. Hay un escenario nuevo, `?scan=many-unreadable` (447), y `reason` en los árboles (`edge-cases`: `denied`). Pasan las 483 pruebas de vitest y `svelte-check`.

## 5. UI: componentes y Explorador

- [x] 5.1 Componente base `UnreadableList` (grupos con título, rutas en mono con la ruta completa en `title`, «Y N más.» y desplazamiento propio con foco de teclado) en `ui/src/lib/components/`, exportado en `index.ts`, en `/catalog` y con pruebas en `ui/e2e/components.dev.test.ts`. Pasa `no-hardcoded-values.test.ts`.
- [x] 5.2 Analizando usa `UnreadableList` sin cambiar nada visible: `pnpm test:e2e` con las capturas actuales de `scan-unreadable-list` sin diferencias.
- [x] 5.3 Cabecera del Explorador: el acceso «N carpetas sin acceso» (`Button` fantasma denso con `circle-alert` y nombre accesible completo) solo si `summary.unreadable > 0`. Desaparece cuando un borrado se lleva la última. Pruebas e2e con el mock:
  - con carpetas, el acceso aparece y se activa con el teclado;
  - sin carpetas, no aparece;
  - tras borrar la carpeta que las contiene, desaparece.
- [x] 5.4 Diálogo «Avisos del análisis» (D4): los avisos por motivo con su acción, `UnreadableList` pedida al abrir (límite 200) y otra vez si cambia la versión del árbol con el diálogo abierto, el aviso de otros volúmenes y «Cerrar». Al cerrar con Esc, el foco vuelve al acceso. Pruebas e2e con `?perm=missing|granted` y en Windows; captura con Playwright de cada estado, comparada con las mesas 3.65–3.67.
- [x] 5.5 Permisos en el Explorador: `checkPermissions` al montar y al volver a la ventana; «Abrir Ajustes del Sistema», con el aviso de error si falla (`&permFail=settings`); «Ejecutar como administrador» con su confirmación (mesa 3.68), cancelar, `&permFail=cancelled|failed`. Pruebas e2e con el mock, sin abrir Ajustes ni relanzar de verdad.
- [x] 5.6 Textos en inglés: prueba en `ui/e2e/i18n.test.ts` del acceso y del diálogo con `?lang=en`.

## 6. Documentación

- [x] 6.1 `docs/01-funcional.md`: RF-SCN-7 añade que la lista y los avisos se consultan desde el Explorador, también en un análisis reabierto; §7 añade la decisión del usuario (acceso solo con carpetas sin permiso, sin pantalla de resumen completa).
- [x] 6.2 `docs/02-arquitectura.md`:
  - §4.2: la consulta `unreadable_folders`;
  - §5.1: `get_unreadable_folders` y `unreadableByReason` en `TreeSummary`;
  - §5.2: los permisos se consultan también desde el Explorador;
  - §7: las pruebas nuevas.
- [x] 6.3 `docs/03-planificacion.md`: fila 3.3b `add-explorer-scan-notices` en el hito 3 (depende de 1.5, 3.2 y 3.3), su arista en el grafo de dependencias y el paso en §5.
- [x] 6.4 `docs/04-diseno-ui.md`:
  - §2.6: `UnreadableList`, y `Button` si cambia;
  - §2.9: glosario y textos nuevos («carpetas sin acceso», «Avisos del análisis»);
  - §3: estados del Explorador con avisos;
  - §4: estado del canvas.
- [x] 6.5 `docs/design-hifi/`: las mesas 3.64–3.68 y su sección en el README (hecho en 3.2; comprobar que coincide con lo implementado).
- [x] 6.6 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o anotar allí las desviaciones. Revisar también `README.md` y `AGENTS.md` si cambió algún comando.

  - *Hecho*: las desviaciones están en «Cambios al implementar» del design: módulo `unreadable`, `iconTone` en `Button`, delta de `design-system`, canvas versión 38 ajustado a los tokens, mock y capturas regeneradas. La tabla de textos de D3 se ha actualizado a las claves reales. `AGENTS.md` documenta `&instant`; `README.md` no cambia.

## 7. Verificación

- [x] 7.1 En el MacBook pasan `pnpm lint`, `pnpm test` y `pnpm test:e2e`.
  - *Hecho (2026-11-26, MacBook)*: `pnpm lint`, `pnpm test` (Rust: 228 del núcleo y 67 de la app; 485 de vitest; 32 de `scripts/`) y `pnpm test:e2e` (242) pasan.
- [ ] 7.2 Comprobación manual en macOS (MacBook), con la app de depuración y con el `.dmg` de `pnpm release` (`--allow-dirty`):
  - analizar «Macintosh HD» sin «Acceso total al disco»: al pasar al Explorador aparece el acceso con el total de Analizando, y el diálogo coincide con sus avisos;
  - «Abrir Ajustes del Sistema» abre el panel;
  - con el permiso concedido y la app reabierta, el aviso sugiere reanalizar;
  - cerrar la app y reabrir el análisis con «Ver último análisis»: mismo acceso y misma lista;
  - una unidad sin carpetas sin permiso no muestra el acceso;
  - VoiceOver en el acceso y el diálogo.
- [ ] 7.3 Comprobación manual en Windows 11 (pc-juegos):
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e`, con las capturas `-win32` regeneradas y revisadas;
  - con el `.exe` instalado: analizar `C:` sin elevar y ver el acceso; en el diálogo, «Ejecutar como administrador», cancelar la confirmación, rechazar la UAC (el Explorador sigue) y aceptarla (la app elevada abre en Unidades);
  - reabrir el análisis elevado: el aviso sugiere reanalizar;
  - Narrador en el acceso y el diálogo.
- [x] 7.4 `openspec validate add-explorer-scan-notices --strict` pasa.

## Workflow follow-up

- Archivar con `/openspec-archive-change add-explorer-scan-notices` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Modifica las specs `folder-explorer` y `disk-scan`. Marcar 3.3b como hecho en la tabla de hitos.
