# Tasks

## 1. Planificación y canvas

- [x] 1.1 Comprobar que 4.1b `add-suggestions-screen` está archivado (sus requisitos en `openspec/specs/`); si no, pararse y pedir que se archive antes. `docs/03-planificacion.md`: change 4.1c `add-suggestion-exclusions` en la tabla del hito 4 (capacidades `cleanup-suggestions`, `design-system`; RF-SUG-1, 2, RF-PRT-1; depende de 4.1b y 3.3b), en el grafo y en el orden de §5, punto 26, detrás de 4.1b. Verificar que la tabla, el grafo y §5 dicen lo mismo.
- [x] 1.2 Canvas (`docs/design-hifi/sources/`): `Sugerencias.dc.html` gana los escenarios `excluidas` (macOS sin «Acceso total al disco»: `user-caches` con «Sin contar 12 carpetas sin permiso» y «Ver los avisos del análisis», y `user-logs` sin casilla en «Sistema y apps») y `excluidas-windows` (`user-temp` con 3 sin permiso y `windows-update` sin casilla, protegida, 7,2 GB; D7), con sus envoltorios; publicar la versión nueva (leer antes la publicada y comprobar que coincide con `sources/`). Verificar con `design-coverage.test.ts` (y tokens nuevos antes en `tokens.json`, si hacen falta).
- [x] 1.3 Exportar `04.7-excluidas.png` y `04.8-excluidas-windows.png` (puerto libre y `curl` antes; una mesa de control idéntica píxel a píxel) y actualizar `docs/design-hifi/README.md`. **Pedir al usuario que valide las mesas antes de seguir con la UI.**
  - *Hecho (canvas versiones 41 a 44), validado por el usuario el 2026-11-27*: controles `04.4` y `04-sugerencias-windows` idénticos byte a byte. Durante la validación, el usuario añadió la regla informativa `windows-update` (D7, tarea 2.4), con la explicación de que Windows la vacía solo.
- [x] 1.4 `docs/04-diseno-ui.md` §3: estados de Sugerencias con exclusiones (tarjeta con lo no contado, tarjeta sin casilla, Windows) y el estado del canvas. Verificar contra las mesas.

## 2. Núcleo

- [x] 2.1 `suggest`: tipo `Excluded` (D1) en `Suggestion`; recuento en `plan` para reglas sin condiciones en el disco, con `excluded_seen` para no contar dos veces (D2); `finish` con las sugerencias sin nodos y su orden (D3). Verificar con `cargo test -p barrendero-core suggest` sobre árboles sintéticos de macOS y Windows:
  - `user-caches` con 12 entradas ilegibles: las legibles en `nodes` y `unreadable = 12`;
  - `~/Library/Caches` entera ilegible: sugerencia sin nodos, 0 bytes, `folders = 1`, su carpeta;
  - `user-temp` con 3 ilegibles en Windows;
  - la regla de `C:\Windows\SoftwareDistribution\Download` de las pruebas de 4.1a: sin nodos y 1 protegida con sus bytes;
  - contenido con una protegida: excluida con sus bytes y fuera de `nodes`;
  - `homebrew-cache` ilegible contada una sola vez;
  - `node-modules` ilegible o protegido: sin exclusiones;
  - una protegida bajo el mínimo: sin sugerencia;
  - ningún nodo excluido en `nodes` de ninguna sugerencia (propiedad sobre un árbol aleatorio con `proptest` o, si no compensa, un recorrido de todas las sugerencias de los casos anteriores).
- [x] 2.4 Regla `windows-update` (D7) en `rules/suggestions.toml` con sus textos en `es.ts` y `en.ts`, y protegida antes que sin permiso en el recuento. Verificar con `cargo test -p barrendero-core suggest` (la regla real en el árbol de Windows: sin nodos, 1 protegida de 7 GB, al final; protegida y sin permiso: sin tamaño conocido, no sale) y `rules.test.ts`.
- [x] 2.2 `barrendero-cli bench suggest` en `--release`: sigue < 1 s con 5 M de nodos; anotar la cifra en `docs/02-arquitectura.md` §7.
- [x] 2.3 `docs/02-arquitectura.md` §4.7: recuento de lo excluido (D2), reglas con condiciones sin exclusiones y sugerencias sin nodos (D3). Verificar contra el código.

## 3. App, IPC y CLI

- [x] 3.1 `src-tauri/src/suggest.rs`: `Excluded` con `specta` y `serde` (camelCase) dentro de `Suggestion`; `pnpm bindings`. Verificar con `bindings_are_up_to_date`, con la prueba de serialización ampliada (`excluded.protectedBytes`, `nodes` vacío) y con `cargo test -p barrendero` (análisis real de una carpeta temporal con una carpeta sin permiso en macOS: `chmod 000` dentro de `tempfile`, restaurado al terminar; solo lectura, nada se borra).
- [x] 3.2 `barrendero-cli suggest`: lo excluido de cada regla y las reglas sin nodos con su motivo (D6). Verificar con una carpeta temporal con una subcarpeta `chmod 000` bajo una `--home` temporal (`Library/Caches`), sin tocar carpetas reales.
- [x] 3.3 `docs/02-arquitectura.md` §5.1: `Suggestion.excluded` y sugerencias sin nodos. Verificar contra `bindings.ts`.

## 4. Mock y lógica de la UI

- [x] 4.1 Mock (D5): `excluded` en `Suggestion` del mock (todo a 0 por defecto), `?suggest=excluded` con `ui/fixtures/suggestions/{macos,windows}-excluded.json` (con `folder` para la sin nodos). Verificar con `mock-suggest.test.ts` y con las pruebas existentes sin cambios.
- [x] 4.2 `ui/src/lib/suggest/suggest.ts` (D4): `selectable`, selección y recuento sin las que no tienen nodos, `CardView` con `blocked`, `excludedText` y `action`; textos en `es.ts` y `en.ts` (plurales, bytes de las protegidas, «y» entre motivos). Verificar con `suggest.test.ts` en los dos idiomas: tarjeta con 12 sin permiso, con protegidas y bytes, con los dos motivos, sin nodos por permiso y por protección, «Solo las seguras» y el resumen sin contar las sin nodos, y `state.test.ts`: confirmar una sugerencia con exclusiones solo pide borrar sus nodos.

## 5. Componente y pantalla

- [x] 5.1 `SuggestionCard` con `excluded`, `actionLabel` / `onaction` y `blocked` (spec de `design-system`), en `/catalog` al final de su tarjeta (para no desplazar otras capturas). Verificar con `components.dev.test.ts` (descripción accesible con la línea, el enlace no cambia la casilla, la variante sin casilla no tiene control y solo el enlace toma el foco) y su captura; `no-hardcoded-values` y `no-literal-text` pasan.
- [x] 5.2 Pantalla: `Suggestions.svelte` pinta lo excluido y las tarjetas sin casilla; «Ver los avisos del análisis» abre el diálogo de avisos de la página (comprobar que el diálogo existe en la vista de Sugerencias; si no, sacarlo de la rama del Explorador). Verificar con `ui/e2e/suggestions.test.ts`: `?suggest=excluded` con `?scan=no-access&instant&perm=missing` (captura 04.7, el diálogo con «Abrir Ajustes del Sistema», foco devuelto al enlace al cerrarlo) y en Windows sin elevar (captura 04.8, «Ejecutar como administrador»); la tarjeta sin casilla no se selecciona con «Solo las seguras» ni con el teclado; el resumen y la confirmación no la cuentan; lo que se pide borrar (`__barrenderoMockActions`) no incluye nada excluido.
- [x] 5.3 Inglés en `i18n.test.ts` (textos de lo excluido y del enlace, que no desborden). Verificar con `pnpm test:e2e`.
- [x] 5.4 `docs/04-diseno-ui.md` §2.6 (`SuggestionCard`) y §2.9 (glosario). Verificar contra los props y los diccionarios.

## 6. Documentación

- [x] 6.1 `docs/01-funcional.md`: RF-SUG-1 y RF-SUG-2 con lo excluido y las reglas sin nada que borrar; decisión nueva en §7 (21: detalle por sugerencia, tarjeta sin casilla, avisos del análisis, solo protegidas y sin permiso, Windows Update informativa) y nota en la 19. Verificar contra las specs del change.
- [x] 6.2 `docs/02-arquitectura.md` §6 (pantalla, `selectable`, el enlace a los avisos) y §7 (pruebas nuevas). Verificar contra el código.
- [x] 6.3 `README.md`, `AGENTS.md` y `ui/fixtures/README.md`: `?suggest=excluded` y lo que muestra `barrendero-cli suggest`. Verificar que los ejemplos funcionan.
- [x] 6.4 Revisión final de `docs/` frente a lo implementado (01, 02, 03, 04 y `design-hifi/`).

## 7. Comprobación

- [x] 7.1 `pnpm lint`, `pnpm test` y `pnpm test:e2e` en el MacBook; regenerar con `--update-snapshots=all` y revisar qué capturas cambian (la tolerancia del 1 % esconde cambios pequeños).
  - *Hecho*: `lint`, `test` y `test:e2e` (289) pasan en el MacBook. Con `--update-snapshots=all` cambiaron 32 capturas: las de `preview` solo por suavizado (≤ 82 píxeles, ninguno con más de 40 de diferencia), devueltas a `HEAD`; en el catálogo, `suggestion-parts`, `components` y `catalog` por las tarjetas nuevas, `cart-bars*`, `drive-cards` y `panel-parts` por un subpíxel de desplazamiento, y `dialog-confirm` y `dialog-empty-trash*`, que estaban desfasadas desde changes anteriores (les faltaban botones del catálogo; el umbral de color no ve oscuro sobre oscuro). Nuevas: `04-7-excluidas` y `04-8-excluidas-windows`.
- [x] 7.2 Comprobación manual en macOS **sin** «Acceso total al disco»: `barrendero-cli suggest ~` y la app muestran las carpetas sin permiso excluidas de las reglas de `~/Library`; «Ver los avisos del análisis» abre el diálogo; con el permiso concedido y tras reanalizar, desaparecen. Solo mirar: no hace falta borrar nada.
  - *Hecho (2026-11-27)*: `barrendero-cli suggest ~` sin el permiso da `user-caches … left out: 8 unreadable` (CloudKit, FamilyCircle, com.apple.HomeKit, com.apple.Safari y otras cuatro, todas `restricted`). En la app (`tauri dev` y el `.dmg` de `pnpm release --allow-dirty`) sin el permiso, «Cachés de usuario» dice «Sin contar 8 carpetas sin permiso» con «Ver los avisos del análisis»; tras concederlo al `.dmg` nuevo (la firma *ad hoc* cambia al recompilar y hay que volver a añadirlo en Ajustes) y reanalizar, la línea desaparece. Validado por el usuario. El diálogo que abre el enlace se comprueba en `suggestions.test.ts`.
- [x] 7.3 Comprobación en Windows 11 (pc-juegos): `pnpm lint`, `pnpm test` y `pnpm test:e2e` con las capturas `-win32` (revisadas como en 4.1b); con la app sin elevar, lo excluido de `user-temp` si lo hay y «Ejecutar como administrador» desde los avisos; Narrador en la tarjeta sin casilla.
  - *Hecho (2026-11-27)*: en pc-juegos con `6356388`, `lint`, `test` (Rust y 567 de vitest) y `test:e2e` (289) pasan. Con `--update-snapshots=all` cambiaron 24 capturas `-win32`: las mismas del catálogo que en macOS (tarjetas nuevas, un subpíxel y los diálogos desfasados) y las nuevas `04-7` y `04-8`, en `893993b`; el resto, suavizado (≤ 88 píxeles), descartado. La app de depuración sin elevar (tarea `/IT /RL LIMITED`, leída con UI Automation) sobre un análisis nuevo de C:: «Ficheros temporales» con «Sin contar 1.146 carpetas sin permiso» y «Ver los avisos del análisis», que abre los avisos con «Ejecutar como administrador»; «Caché de Windows Update» sin casilla con «Protegida: no se puede borrar · 153 MB»; «5 de 5 sugerencias». En el árbol de accesibilidad (lo que lee Narrador) la tarjeta sin casilla no tiene control y su texto va en orden, con el enlace como único botón; Narrador no se ha escuchado.
- [x] 7.4 `openspec validate add-suggestion-exclusions --strict`.
