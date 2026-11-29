# Tasks

## 1. Vista por defecto y orden del selector

- [x] 1.1 En `ui/src/lib/explore/map-view.ts`, `savedMapView` devuelve `'treemap'` sin preferencia, con una ilegible o si el almacenamiento falla (D1), y se actualizan los comentarios. En `map-view.test.ts`, los casos «sin preferencia», «ilegible», «sin almacenamiento» y `initialMapView('', false, memory())` esperan `'treemap'`, y hay uno con `icicle` guardado que sigue dando `'icicle'`. Se verifica con `pnpm --filter ui exec vitest run src/lib/explore/map-view.test.ts`.
- [x] 1.2 En `ui/src/routes/explore/[scanId]/+page.svelte`, las opciones del selector van en el orden treemap, icicle (D2), y el comentario de los estilos dice «Treemap / Icicle». Se verifica con `pnpm dev` en `/scan/%2F?scan=instant`: treemap a la izquierda y elegido sin preferencia (`localStorage` vacío); Inicio elige el treemap y Fin el icicle.
- [x] 1.3 En `ui/src/routes/catalog/Components.svelte`, el `ViewToggle` del catálogo con el treemap primero y elegido al cargar. Se actualiza `ui/e2e/components.dev.test.ts` si da por hecho el orden o el valor inicial, y se regenera su captura en macOS. Se verifica con `pnpm test:e2e -- components.dev`.

## 2. Pruebas e2e

- [x] 2.1 En `ui/playwright.config.ts`, `storageState` en los proyectos `preview` y `dev` con `barrendero.explorer.mapView = icicle` para su origen, con un comentario como los de `LOCALE` y `COLOR_SCHEME` (D3). Se ajusta el comentario de `ui/e2e/settings.test.ts` sobre el almacenamiento vacío. Se verifica con `pnpm test:e2e -- explore cart delete panel`, que pasan sin cambiar las pruebas.
- [x] 2.2 En `ui/e2e/treemap.test.ts`, describe «selector»: `test.use({ storageState: { cookies: [], origins: [] } })`. La primera prueba comprueba que se abre el treemap con el selector «Treemap / Icicle» (orden de las opciones), la de «recordada» parte del treemap y elige el icicle, y la de teclado prueba ←/→, Inicio (treemap) y Fin (icicle). Se actualiza el comentario de cabecera (`&viz=`). Se verifica con `pnpm test:e2e -- treemap` en macOS.
- [x] 2.3 Regenerar en macOS las capturas `-darwin` que muestran el selector (`--update-snapshots` solo en los ficheros afectados) y revisar cada diferencia: solo el orden del selector y, en `treemap-selector.png`, el treemap elegido. Se verifica con `pnpm test:e2e` completo en verde.

## 3. Canvas y design-hifi

- [x] 3.1 En `docs/design-hifi/sources/Explorer.dc.html`, `viewToggleVals` y la plantilla del selector pintan primero el treemap, y el comentario del alcance `4.2` dice «Treemap / Icicle» (D5). Se verifica abriendo `ExplorerSelector.dc.html` y `ExplorerTreemapSelectorFoco.dc.html` en el servidor local: treemap a la izquierda.
- [x] 3.2 Reexportar las mesas con el selector (alcances `4.2`, `3.5`, `3.4` y `4.4a`: 3.74–3.88, las del Explorador de «Tema claro» y 8–8.6) con un puerto libre, comprobando antes con `curl` que el servidor sirve el fichero editado. Se verifica que cada captura nueva solo cambia en el selector y que `03-explorador.png` y `05-sistema-de-diseno.png` (control) salen idénticas.
- [x] 3.3 En `docs/design-hifi/README.md`, nota de la versión 52 (`make-treemap-default-view`: orden del selector, mesas reexportadas, control idéntica) y la fila 3.74 pasa a «Selector Treemap / Icicle, con el icicle». Se verifica que todos los enlaces `.png` del README existen.

## 4. Documentación

- [x] 4.1 `docs/01-funcional.md`: en RF-EXP-8, «selector Treemap / Icicle» con el treemap primero y «sin preferencia, el treemap»; en la decisión 22 de §7, la vista por defecto pasa a ser el treemap, con «(reabierta el 2026-11-29 por decisión del usuario)». Se verifica con `grep -n "sin preferencia" docs/01-funcional.md`, que no da ninguna línea con el icicle.
- [x] 4.2 `docs/04-diseno-ui.md`: el párrafo «Explorador en 4.2» (vista por defecto y orden), la fila del glosario («Vista del mapa · Treemap · Icicle») y las menciones al selector que describen el estado actual. Se verifica con `grep -n "Icicle / Treemap" docs/04-diseno-ui.md`, que solo da menciones históricas.
- [x] 4.3 `docs/03-planificacion.md`: fila `4.2b` `make-treemap-default-view` (sin ✅ hasta archivar; `folder-explorer`, `design-system`, RF-EXP-8, depende de 4.2, tamaño S) tras la 4.2, y la entrada en la lista ordenada (intercalado por decisión del usuario el 2026-11-29; lo siguiente sigue siendo 4.3). Se verifica leyendo la tabla y la lista.
- [x] 4.4 `AGENTS.md` (la línea «Treemap (4.2)»: selector «Treemap / Icicle», sin preferencia el treemap, y que Playwright parte del icicle con `storageState`) y `README.md` si menciona el selector o el estado del hito 4. Se verifica con `grep -n "Icicle / Treemap" AGENTS.md README.md`.

## 5. Integración y comprobación

- [x] 5.1 `pnpm lint` y `pnpm test` en verde en macOS.
- [x] 5.2 Revisión de `docs/` frente a lo implementado: 01-funcional, 03-planificacion, 04-diseno-ui y design-hifi como dicen las tareas 3 y 4, y confirmar que `docs/02-arquitectura.md` no necesita cambios (la preferencia sigue en `localStorage`). Lo que cambie se anota en «Impacto en docs/» del `design.md`.
- [x] 5.3 Comprobación manual en macOS con `pnpm tauri dev`: borrar `barrendero.explorer.mapView` (o usar un perfil nuevo del webview) y abrir un análisis, que debe abrirse con el treemap y el selector «Treemap / Icicle»; elegir el icicle, cerrar y reabrir, que debe abrirse con el icicle; recorrer el selector con el teclado (←/→, Inicio, Fin) y con VoiceOver (orden «Treemap», «Icicle»). **Validado por el usuario el 2026-11-29.**
- [ ] 5.4 Comprobación en Windows 11 (pc-juegos): `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` del selector regeneradas y revisadas; y en la app (`pnpm tauri dev` o el `.exe` de `pnpm release`), primer arranque con el treemap, la vista recordada al reabrir y el orden del selector con UI Automation. **Validado por el usuario el 2026-11-29 en la app; pendiente: regenerar en pc-juegos las capturas `-win32` del selector (con tolerancia 0, como las `-darwin`), que este change no tocó.**
- [x] 5.5 `openspec validate make-treemap-default-view --strict` sin errores.

## Workflow follow-up

- Archivar con `/openspec-archive-change make-treemap-default-view` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3), marcando 4.2b como hecho en la tabla de hitos.
