# AGENTS.md

Instrucciones para agentes de IA que desarrollan Barrendero. Léelo entero antes de tocar nada.

## El proyecto en una línea

App de escritorio (Tauri 2: núcleo en Rust + UI en Svelte 5) para macOS 13+ y Windows 11 que muestra en un icicle qué carpetas ocupan cada unidad y permite borrarlas, recalculando los tamaños sin reanalizar.

## Fuentes de verdad

Lee lo que corresponda **antes** de proponer o implementar. No contradigas estos documentos sin actualizarlos (ver «Documentación viva»).

| Documento | Úsalo para |
|---|---|
| `docs/01-funcional.md` | Requisitos `RF-*` / `RNF-*` y decisiones de producto cerradas (§7). No reabras esas decisiones |
| `docs/02-arquitectura.md` | Módulos, modelo de datos, comandos IPC, pruebas, distribución |
| `docs/03-planificacion.md` | Orden de los changes, dependencias, definición de terminado (§1.3) |
| `docs/04-diseno-ui.md` | Tokens, componentes, estados obligatorios por pantalla, accesibilidad |
| `docs/05-desarrollo.md` | Requisitos de desarrollo, comandos, backend simulado y publicar una versión |
| `docs/design-hifi/` | Diseño validado: la UI tiene que coincidir con estas capturas |
| `openspec/config.yaml` | Contexto y reglas que se aplican a cada change |

## Flujo de trabajo: OpenSpec

Todo trabajo funcional va en un **change de OpenSpec**. No implementes funcionalidades fuera de un change.

1. Elige el siguiente change de `docs/03-planificacion.md` cuyas dependencias estén archivadas. Usa exactamente su id (p. ej. `add-drive-listing`).
2. Proponlo con `/openspec-propose <id>` (o la skill `openspec-propose`). Si hay dudas de alcance, primero `/openspec-explore`.
3. Implementa con `/openspec-apply-change <id>`, tarea a tarea, marcándolas solo cuando sus pruebas pasan.
4. Valida con `openspec validate <id> --strict`.
5. Archiva con `/openspec-archive-change <id>` solo cuando se cumpla la definición de terminado. Los changes de infraestructura sin specs se archivan con `--skip-specs`.

Las reglas por artefacto de `openspec/config.yaml` son obligatorias: citar `RF-*`, sección «Impacto en docs/» en `design.md`, pruebas y comprobación manual en ambos SO en `tasks.md`.

## Documentación viva

`docs/` debe reflejar siempre lo implementado.

- Si implementar un change cambia un requisito, un comando IPC, el modelo de datos, la planificación o un estado de UI, **actualiza el documento en ese mismo momento** y anótalo en «Impacto en docs/» del `design.md`.
- Si cambia el diseño visual, actualiza también el canvas y vuelve a exportar las capturas afectadas a `docs/design-hifi/`.
- Al archivar, marca el change como hecho en la tabla de hitos de `docs/03-planificacion.md`.
- La web pública (`site/`, 3.13) cuenta lo que hace la app: si un change cambia una función, la instalación, la privacidad o lo que se ve en sus capturas, actualiza en el mismo change los textos de `site/src/lib/i18n/es.ts` y `en.ts` y vuelve a ejecutar `pnpm site:shots` (revisa las capturas antes de confirmarlas). Las capturas usan solo el árbol de datos inventados `demo`.
- Mantén al día `README.md` (para quien usa la app: qué hace, instalar, estado) y `docs/05-desarrollo.md` (requisitos, comandos y publicar una versión) cuando cambien. El README es corto a propósito: el detalle va a `docs/05-desarrollo.md` o a este fichero.

## Idioma y nombres

- **Español** para documentación, artefactos de OpenSpec y mensajes al usuario. Cuida tildes y signos (¿ ¡ « »).
- **Textos de la UI en español y en inglés** (RNF-9): cada texto nuevo va a `ui/src/lib/i18n/messages/es.ts` y a `en.ts` (si falta en uno, no compila), siguiendo el tono y el glosario de `docs/04-diseno-ui.md` §2.9. La app arranca en el idioma del sistema, o en inglés si no es ninguno de los dos.
- **Inglés** para nombres de carpetas y ficheros de código, identificadores, comentarios de código y mensajes de commit. Los encabezados estructurales de OpenSpec y las palabras SHALL/MUST también van en inglés.
- Formato numérico de la UI: `41,2 GB` en español, `41.2 GB` en inglés; GB decimales. Las funciones de `ui/src/lib/format/` exigen el idioma.

## Arquitectura: reglas que no se rompen

- `crates/barrendero-core` es Rust puro: **no depende de Tauri ni de la UI**. Toda la lógica va ahí y se prueba con `cargo test`.
- `unsafe` está prohibido (`unsafe_code = "deny"`) salvo en los enlaces con el SO de `crates/barrendero-core/src/drives/sys/`, `crates/barrendero-core/src/scanner/sys/`, `crates/barrendero-core/src/delete/sys/` y `crates/barrendero-core/src/permissions/sys/`, que lo permiten con `#![allow(unsafe_code)]` en el fichero que lo necesita. Cada bloque `unsafe` lleva un comentario `// SAFETY:` (lo exige clippy). La lógica no va ahí: `sys/` solo traduce lo que dice el SO, y las reglas viven en código puro probado con datos sintéticos.
- `src-tauri` solo expone comandos y eventos, gestiona permisos y empaqueta.
- El árbol de carpetas vive en Rust (arena con índices `u32`). La UI nunca recibe el árbol entero, sino vistas recortadas (`get_view`).
- Tras borrar se restan tamaños a los antepasados (O(profundidad)); **nunca se reanaliza el disco** para actualizar la vista.
- Los tipos de IPC se generan con `specta` / `tauri-specta`; no escribas a mano tipos TypeScript que dupliquen los de Rust.
- En la UI, ningún texto escrito a mano en pantallas ni componentes: las pantallas leen `i18n.t` (`#lib/i18n/index.svelte.ts`), la lógica pura recibe el diccionario como argumento y los componentes base reciben sus textos como propiedades. Lo comprueba `no-literal-text.test.ts`. El backend no envía textos para el usuario, sino códigos tipados (como `StartScanError`) que la UI traduce. La única excepción es el menú de la app de macOS, que pinta el propio backend: sus textos están en `src-tauri/src/menu.rs`, en los dos idiomas, y nunca viajan por IPC.
- En la UI, ningún color, tamaño ni duración escritos a mano: todo sale de `ui/src/lib/design/tokens.json`. Un valor nuevo se añade primero a los tokens y al catálogo `/catalog`. En `ui/src/lib/components/` lo comprueba `no-hardcoded-values.test.ts`.
- Los componentes base viven en `ui/src/lib/components/` (se importan desde `#lib/components/index.ts`), son presentacionales (sin IPC; textos ya formateados, acciones con callbacks) y **entran en `/catalog` antes de usarse en una pantalla**, con sus pruebas en `ui/e2e/components.dev.test.ts`. Los iconos son de `@lucide/svelte` a través de `Icon` (la única excepción es el logo, `#lib/icons/MagicBroom.svelte`, que también se pinta con `Icon`); nunca emojis.
- La UI se desarrolla primero contra el backend simulado (`ui/src/lib/ipc/mock` + `ui/fixtures/`) y después se conecta a Tauri.

## Seguridad del borrado (crítico)

Esta app borra ficheros de usuarios. Trátalo con el máximo cuidado.

- Ningún borrado sin confirmación explícita del usuario en la UI. El menú contextual **solo marca**, nunca borra.
- Las rutas protegidas (`docs/01-funcional.md` RF-PRT-1) se comprueban **siempre en el backend** antes de borrar, aunque la UI ya lo impida. Normaliza la ruta antes de comparar.
- La Papelera es el modo por defecto. El borrado definitivo debe ser una elección explícita.
- Todo change que toque borrado necesita un test que demuestre que una ruta protegida es rechazada.
- **En desarrollo y en pruebas, borra solo dentro de directorios temporales** (`tempfile`). Nunca ejecutes borrados contra rutas reales del usuario, ni para probar.

## Privacidad

- Sin telemetría ni llamadas de red, salvo `ai-explain` cuando el usuario lo activa.
- Los fixtures que vengan de discos reales se anonimizan (`barrendero-cli dump --anonymize`) antes de entrar en el repo.

## Plataformas

Todo debe funcionar igual en **macOS** y **Windows 11**. Cuando el comportamiento difiere (Papelera, permisos, rutas, atajos, textos), cúbrelo en specs y pruebas para ambos. Diferencias clave en `docs/04-diseno-ui.md` §2.8 y `docs/02-arquitectura.md` §4.

Ojo con: firmlinks de APFS (`/System/Volumes/Data`), hardlinks, no cruzar volúmenes, «Acceso total al disco» en macOS, elevación de administrador en Windows.

## Comandos

Desde la raíz del repo (todo con pnpm; la CLI de Tauri busca `src-tauri/` desde ahí):

```bash
pnpm install                      # dependencias de la UI y CLI de Tauri
pnpm dev                          # UI en el navegador con el backend simulado (http://localhost:5173)
pnpm tauri dev                    # app real (compila Rust y regenera bindings.ts)
pnpm lint                         # rustfmt + clippy -D warnings + prettier + eslint + svelte-check (también sobre site/ y scripts/)
pnpm test                         # cargo test --workspace + vitest (ui/ y site/) + pruebas de scripts/ (node --test)
pnpm test:e2e                     # Playwright (Chromium) contra vite preview con el mock (+ vite dev para /catalog) y la web (site/e2e)
pnpm bindings                     # regenera ui/src/lib/ipc/bindings.ts sin abrir la app
pnpm tokens                       # regenera tokens.css y tokens.ts desde ui/src/lib/design/tokens.json
pnpm site:dev                     # web pública (site/) en http://localhost:5180; SITE_RELEASES=fixtures/releases/beta.json para una respuesta guardada de las Releases
pnpm site:build                   # web pública en site/build/ (BASE_PATH=/barrendero para probarla como en GitHub Pages)
pnpm site:shots                   # capturas de la web desde la UI con el árbol demo, en dos temas y dos idiomas (--skip-build, --only <nombre>)
pnpm tauri build --debug --no-bundle   # compilación de depuración sin instaladores
pnpm release                      # instaladores de este SO para la versión actual en dist/release/<versión>/ (árbol limpio; --only <target>, --allow-dirty)
pnpm audit:deps                   # dependencias: avisos de RustSec y npm, licencias compatibles con la GPL-3.0 (deny.toml) y THIRD-PARTY-NOTICES.md al día (necesita red, cargo-deny y cargo-about)
pnpm notices                      # regenera THIRD-PARTY-NOTICES.md (cargo about + paquetes npm de la compilación de la UI); generado: nunca a mano
BARRENDERO_LANG=en pnpm tauri dev     # app real con el sistema en inglés (solo depuración; es|en; Ajustes manda sobre ella)
cargo run -p barrendero-cli -- version # CLI de depuración
cargo run -p barrendero-cli -- drives  # unidades con su espacio y la clave del volumen (--raw: tabla de montaje completa)
cargo run --release -p barrendero-cli -- scan <ruta>  # análisis de solo lectura con el tipo de cada carpeta (--threshold, --top, --depth; Ctrl+C cancela)
cargo run --release -p barrendero-cli -- protected <ruta>…  # ¿protegida? y por qué regla, más la respuesta de la guarda (solo lectura)
cargo run --release -p barrendero-cli -- bench scan   # RNF-1: 1 M de ficheros en un directorio temporal que se borra al terminar
cargo run --release -p barrendero-cli -- bench tree   # RNF-3: memoria del árbol con 5 M de nodos
cargo run --release -p barrendero-cli -- bench view   # RNF-2: vistas del árbol (5 M de nodos + carpeta de 1 M de hijos) y borrar nodos
cargo run -p barrendero-cli -- delete-demo --mode trash|permanent  # borrado de demostración, solo en su carpeta temporal (la Papelera real en modo trash)
cargo run -p barrendero-cli -- delete-demo --mode trash --undo     # y deshacerlo (un elemento con el sitio ocupado se queda en la Papelera)
cargo run --release -p barrendero-cli -- delete-demo --mode permanent --files 100000  # medir el borrado definitivo (100.000 ficheros pequeños en la carpeta temporal)
cargo test -p barrendero-core --lib -- --ignored trash  # Papelera real (a mano), también restaurar; BARRENDERO_NO_TRASH_DIR=<unidad sin Papelera> para la que nunca debe borrar
BARRENDERO_FAT_DIR=<carpeta en FAT32/exFAT> cargo test -p barrendero-core --lib -- --ignored permanent_deletion_on_fat  # Windows: borrado definitivo en FAT32 (p. ej. un VHD de prueba), solo en una carpeta temporal
cargo run -p barrendero-cli -- trash <unidad>      # Papelera de una unidad: dónde está, si se fía de ella y su tamaño (solo lectura)
cargo run -p barrendero-cli -- saved              # análisis guardados y su unidad (--dir <carpeta>; solo lectura)
cargo run -p barrendero-cli -- permissions        # «Acceso total al disco» (macOS, con cada sondeo) o administrador (Windows); solo lectura
cargo run --release -p barrendero-cli -- bench cache   # guardar y abrir un análisis de 5 M de nodos en un directorio temporal
cargo run --release -p barrendero-cli -- suggest <ruta>  # sugerencias de limpieza de rules/suggestions.toml y lo que cada regla dejó fuera (solo lectura; --list-rules, --home)
cargo run --release -p barrendero-cli -- bench suggest # las reglas de sugerencias sobre 5 M de nodos (< 1 s)
cargo run --release -p barrendero-cli -- ai-digest <ruta>  # lo que «¿Qué es esto?» enviaría a Claude (solo lectura, sin red; --json para verlo entero)
cargo run -p barrendero-cli -- ai-status          # dónde está Claude Code y si tiene sesión, sin gastar uso
cargo run --release -p barrendero-cli -- ai-explain <ruta> --model haiku  # pregunta de verdad a tu Claude Code (gasta uso de la suscripción; --lang es|en)
cargo run --release -p barrendero-cli -- ai-digest <ruta> --drive  # lo que «Analizar la unidad con Claude» enviaría: la carpeta como raíz de la unidad, con las sugerencias de las reglas, el espacio libre y la Papelera (solo lectura, sin red)
cargo run --release -p barrendero-cli -- ai-explain <ruta> --drive --model haiku  # analiza de verdad la unidad con tu Claude Code, sin lo que ya sugieren las reglas (gasta uso; --save-output <fichero> guarda la salida tal cual, para los fixtures)
cargo run --release -p barrendero-cli -- bench ai-digest  # el resumen para Claude sobre 5 M de nodos y una carpeta de 1 M de hijos (< 50 ms)
cargo run --release -p barrendero-cli -- bench ai-digest --drive  # el resumen de toda la unidad, con las sugerencias de las reglas (< 100 ms)
BARRENDERO_EMPTY_TRASH_DRIVE=<unidad de prueba> cargo test -p barrendero-core --lib -- --ignored trash_of_the_test  # vacía de verdad la Papelera de una imagen de disco / VHD de prueba (nunca la de arranque)

openspec list                     # changes en curso
openspec validate <id> --strict   # validar un change
openspec view                     # panel interactivo
```

- **Dependencias** (3.10): Barrendero es `GPL-3.0-only` (`LICENSE`). Un change que añada o actualice dependencias de Rust o de la UI ejecuta `pnpm notices`, versiona el `THIRD-PARTY-NOTICES.md` resultante y ejecuta `pnpm audit:deps` (`cargo install --locked cargo-deny` y `cargo install --locked --features cli cargo-about`, una vez por máquina), y no se archiva con una licencia fuera de la lista `allow` de `deny.toml` (que también usa `scripts/licenses/` para npm) ni con un aviso de seguridad sin resolver; una excepción se justifica con un comentario allí. No entra en `pnpm lint` ni en `pnpm test`, que funcionan sin red.
- **Tipos IPC**: `ui/src/lib/ipc/bindings.ts` es generado; nunca lo edites a mano. Tras añadir o cambiar un comando o un tipo, regenera con `pnpm bindings` (o arrancando `pnpm tauri dev`) y versiona el resultado. La prueba `bindings_are_up_to_date` falla si se te olvida.
- **Tokens de diseño**: `ui/src/lib/design/tokens.css` y `tokens.ts` son generados; nunca los edites a mano. Flujo para un valor nuevo: añadirlo a `tokens.json` → `pnpm tokens` → comprobar que aparece en `/catalog` (`pnpm dev`) → usar la variable `--bz-*` (o `tokens.*` en el Canvas). `tokens.test.ts` falla si los generados no están al día, y `design-coverage.test.ts`, si un color del canvas no tiene token.
- **Idioma en desarrollo**: en el mock, `?lang=es|en` en la URL (si no, el idioma del navegador); en la app de depuración, `BARRENDERO_LANG=es|en` (PowerShell: `$env:BARRENDERO_LANG="en"; pnpm tauri dev`). Desde 3.5 los dos hacen de **idioma del sistema**: un idioma elegido en Ajustes manda sobre ellos. El mock recuerda la elección en `localStorage` (`barrendero.settings.language`) y `&langSaveFail` simula que no se puede guardar; `window.__barrenderoMock.openSettings()` hace de «Ajustes…» del menú de macOS. La app la guarda en `settings.json` de su carpeta de configuración (macOS: `~/Library/Application Support/<identificador>/`; Windows: `%APPDATA%\<identificador>\`); borrarlo vuelve a «Igual que el sistema». Playwright fija el navegador en `es-ES` (y, desde 3.6, el sistema en oscuro); las pruebas en inglés están en `ui/e2e/i18n.test.ts` y las de Ajustes en `ui/e2e/settings.test.ts`.
- **Tema** (3.6): la app sigue la apariencia del sistema y se fija en «Ajustes › Apariencia» («Igual que el sistema», «Claro», «Oscuro»; se guarda en el mismo `settings.json`). En el mock, `?theme=light|dark` hace de **apariencia del sistema** (sin él, la del navegador), `window.__barrenderoMock.setSystemTheme('light' | 'dark' | null)` la cambia en vivo, la elección se recuerda en `localStorage` (`barrendero.settings.appearance`) y `&settingsSaveFail` (antes `&langSaveFail`, que sigue valiendo) simula que no se puede guardar ningún ajuste. En `/catalog`, el selector «Oscuro / Claro» de arriba. En la app real, se prueba cambiando la apariencia de macOS o el modo de aplicaciones de Windows. Los colores nuevos van a `theme.dark` **y** a `theme.light` de `tokens.json` (mismas claves: `tokens.test.ts` lo exige) y el Canvas los lee con `palette()` de `#lib/design/theme.svelte.ts`. Las pruebas del tema claro están en `ui/e2e/theme.test.ts` (`test.use({ colorScheme: 'light' })`).
- **Instaladores**: `pnpm release` en cada máquina (macOS: `.dmg` universal; Windows: `.exe` x64; sin `.msi` ni ARM64), sin firmar. Nunca con `VITE_BACKEND` definida (el script lo rechaza). La versión es la de `[workspace.package]` en `Cargo.toml` y `ui/package.json` la repite (`pnpm test:scripts` falla si no coinciden). Detalle en `docs/02-arquitectura.md` §8 y en «Publicar una versión» de `docs/05-desarrollo.md`.
- **Permisos** (3.2): en el mock, `?perm=granted|missing|unknown` (por defecto `granted`; en Windows, elevado) y `&permFail=settings|cancelled|failed`. En macOS, «Acceso total al disco» se concede a un programa: en `pnpm tauri dev` y en la CLI cuenta el de la terminal (hay que cerrar todas sus ventanas tras concederlo); para probar el de Barrendero, el `.dmg` de `pnpm release`. Nunca se relanza elevado ni se abre Ajustes desde las pruebas automáticas.
- **Avisos del análisis en el Explorador** (3.3b): `&instant` termina al momento el análisis simulado de `?scan=`, para abrir el Explorador con sus carpetas sin permiso: `/scan/%2F?scan=no-access&instant&perm=missing` (197), `?scan=many-unreadable&instant` (447) o `/scan/C%3A%5C?scan=instant&drives=windows&perm=missing` (12).
- **Sugerencias** (4.1a, 4.1b, 4.1c): en el mock, `getSuggestions` da las de `ui/fixtures/suggestions/` para el sistema del árbol; `?suggest=none` ninguna, `?suggest=excluded` las de `*-excluded.json`, con lo que las reglas dejaron fuera y tarjetas sin casilla (con `/scan/%2F?scan=no-access&instant&perm=missing&trash=noAccess&suggest=excluded`, o `/scan/C%3A%5C?scan=instant&drives=windows&perm=missing&trashBefore&suggest=excluded`, «Ver los avisos del análisis» tiene avisos que abrir), `&suggestFail` el error (`&suggestFail=once`, solo la primera vez) y `&suggestDelay=<ms>` el estado cargando. La pantalla es una vista del Explorador: «Sugerencias» en su cabecera o `/explore/<id>?view=suggestions` (p. ej. `/scan/%2F?scan=instant&trashBefore` y luego «Sugerencias»). En la app real, `barrendero-cli suggest <ruta>` da las mismas que la pantalla, con lo que cada regla dejó fuera («left out: …», «nothing to delete: …»).
- **Treemap** (4.2, 4.2b): en el Explorador, el selector «Treemap / Icicle» junto a la ruta cambia el mapa y se recuerda en `localStorage` (`barrendero.explorer.mapView`); sin preferencia, el treemap. Playwright parte del icicle elegido (`storageState` en `ui/playwright.config.ts`); las pruebas de la vista por defecto lo anulan con `test.use({ storageState: { cookies: [], origins: [] } })`. En el mock, `&viz=treemap|icicle` en la URL con la que se carga la app abre el Explorador en esa vista sin tocar lo recordado: `/scan/%2F?scan=instant&viz=treemap` (`&tree=huge` para medir la fluidez). El interruptor del tooltip (4.2i), a la derecha del selector, apaga el tooltip de los dos mapas y se recuerda en `localStorage` (`barrendero.explorer.tooltips`, `on` | `off`; sin preferencia, encendido). `&tips=off|on` en la URL de carga lo fija sin tocar lo recordado, y las pruebas están en `ui/e2e/tooltip-toggle.test.ts`.
- **Volver a analizar una carpeta y desfase** (3.4): en el mock, «Volver a analizar esta carpeta» deja la carpeta en una décima parte; `&rescan=grow|gone|notAFolder|busy|fail` cambia el resultado y `&rescanDelay=<ms>` deja ver su diálogo (`/scan/%2F?scan=instant&rescanDelay=3000`). `&drift=more|less|unknown` da el aviso de desfase del Explorador, y `window.__barrenderoMock.setDrift('more', true)` lo hace aparecer como si cambiara el espacio de la unidad. En la app real, `barrendero-cli saved` muestra la versión del formato de cada análisis guardado y el espacio usado que espera frente al de ahora.
- **IA, «¿Qué es esto?»** (4.4a): Barrendero no pide ningún token; lanza el Claude Code del usuario (`claude -p`, versión ≥ 2.1.220, con sesión iniciada). En el mock, `?ai=` es el estado de Claude Code (`ready` por defecto, `notInstalled`, `notLoggedIn`, `unknown`), `&aiOn` activa la IA al arrancar (si no, «Ajustes › Inteligencia Artificial › Usar Claude», recordado en `localStorage` como `barrendero.settings.ai`), `&aiDelay=<ms>` lo que tarda una consulta (1500 por defecto; `0` para las pruebas), `&aiFail=notLoggedIn|usageLimit|serviceError|badResponse|timeout` cómo falla (`&aiFailOnce`, solo la primera vez) y `&aiReports` arranca con un informe guardado y desfasado de la carpeta personal (`/scan/%2F?scan=instant&aiReports`, entrar en Users y seleccionar jomalopez). Ejemplo: `/scan/%2F?scan=instant&aiOn&aiDelay=3000`, clic derecho en una carpeta y «¿Qué es esto?». En la app real, con Claude Code instalado: `barrendero-cli ai-status` y `ai-explain <ruta> --model haiku` (gasta uso). Los informes se guardan en `<app_data_dir>/ai/`. «Seguro» solo con el aval del núcleo (3.9 `harden-ai-explain`): caché estricta (`Caches`, `Temp`…) o una sugerencia segura de las reglas; en el mock, con `&suggest=none` el «Seguro» de DerivedData pasa a «Revisar» y el de `~/Library/Caches` se queda. Las pruebas en `ui/e2e/ai.test.ts`; las de Rust usan salidas grabadas en `crates/barrendero-core/tests/fixtures/ai/` y un `claude` falso (nunca el real).
- **IA, análisis de la unidad** (4.4b): en Sugerencias, con la IA activada, la sección «Sugerencias de Claude» y «Analizar la unidad con Claude» (el mismo `?ai=`, `&aiOn`, `&aiDelay=` y `&aiFail=` de 4.4a). `&aiDrive=saved` arranca con un análisis de la unidad guardado hace 3 h y `&aiDrive=stale`, con uno de hace 5 días y 80 GB más en uso entonces (aviso de desfase). Las respuestas son `ui/fixtures/ai/drive-macos.json` y `drive-windows.json`, contrastadas como en el backend: DerivedData / Temp repiten una regla y `~/Parallels` / `VirtualBox VMs` no están en el árbol, así que se descartan. Ejemplo: `/scan/%2F?scan=instant&trashBefore&aiOn&aiDrive=saved`, luego «Sugerencias». Las sugerencias de Claude nunca vienen seleccionadas. En la app real: `barrendero-cli ai-digest <ruta> --drive` y `ai-explain <ruta> --drive`. El análisis se guarda en `<app_data_dir>/ai/<volumen>/drive.json`. Las pruebas están en `ui/e2e/ai-drive.test.ts`; las de Rust usan `crates/barrendero-core/tests/fixtures/ai/drive-success.json` y el `claude` falso.
- **Capturas públicas** (3.10): las del README y cualquier otra que se publique se hacen con el árbol de demostración, con datos inventados (`/scan/%2F?scan=instant&tree=demo`, usuaria `lucia`), nunca con un análisis real. Están en `docs/images/explorer-{dark,light}.png`, en 1440 × 900 a 2×.
- **Backend simulado**: fuera de Tauri se usa siempre el mock. Para forzarlo dentro de la app: `VITE_BACKEND=mock pnpm tauri dev` (en PowerShell, `$env:VITE_BACKEND="mock"; pnpm tauri dev`).
- `pnpm lint` y `pnpm test` compilan antes la UI (`pnpm build:ui`), porque `src-tauri` necesita `ui/build/` para compilar.
- **SvelteKit 3**: la configuración de Kit va en `ui/vite.config.ts` (no hay `svelte.config.js`), `src/lib` se importa como `#lib/...` y los imports llevan extensión (`#lib/ipc/index.ts`, `./mock.ts`).
- **CI desactivada**: `.github/workflows/ci.yml` solo se ejecuta a mano (`workflow_dispatch`). Las pruebas se ejecutan en local en cada change, en macOS y en Windows. La única excepción es `.github/workflows/site.yml` (3.13): publica la web en GitHub Pages al hacer push de lo que la afecta, con cada Release y a mano, y solo prueba y compila la web.
- **Web pública** (3.13): SvelteKit estático en `site/`, sin JavaScript de framework (`csr = false`); textos en `site/src/lib/i18n/` (es y en, las mismas claves), colores solo de `tokens.css` (lo comprueba `no-hardcoded-colors.test.ts`), sin analítica ni peticiones a otros dominios. Los botones de descarga se deciden al compilar con la API de Releases (`site/scripts/releases.mjs`).
- Playwright necesita Chromium una vez por máquina: `pnpm --filter ui exec playwright install chromium`.

## Al terminar una tarea

- Las pruebas pasan (`cargo test`, `cargo clippy -D warnings`, `vitest`, capturas visuales según corresponda).
- La tarea está marcada en `tasks.md` y no hay tareas marcadas cuyas pruebas fallen.
- `docs/` y `README.md` reflejan lo hecho.
- Informa con honestidad: qué está hecho y verificado, qué no, y qué queda por probar a mano en cada SO.
