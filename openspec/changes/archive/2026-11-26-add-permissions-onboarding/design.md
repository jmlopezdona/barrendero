# Design: add-permissions-onboarding

## Context

Ver proposal.md («Why»). Estado actual que condiciona el diseño:

- El recorrido (`scanner/walk.rs`, `visit`) trata cualquier error de `read_dir` salvo `NotFound` igual: `mark_unreadable(id)`, suma a `unreadable` y guarda la ruta en `pending_unreadable` (hasta `MAX_REPORTED_UNREADABLE` = 200). `io::ErrorKind::PermissionDenied` agrupa `EPERM` y `EACCES`; solo `raw_os_error()` los distingue. En Windows, `scanner/sys/windows.rs` ya convierte los errores con `io::Error::from_raw_os_error`, así que `ERROR_ACCESS_DENIED` (5) llega intacto.
- `tree::Flags` es un `u8` con `FILE`, `UNREADABLE`, `LOSSY_NAME` y `DELETED`; el análisis guardado escribe `Flags::SAVED` y `Flags::from_saved` rechaza cualquier bit fuera de `SAVED` como dañado.
- `src-tauri/src/scan.rs`: `ScanProgress { new_unreadable: Vec<String>, unreadable: u64 }` y `ScanFinished { unreadable }`. La UI acumula `unreadablePaths` (`lib/scan/progress.ts`) y la pantalla Analizando (`routes/scan/[id]/+page.svelte`) pinta un `Notice` con «Ver lista» y un `Dialog` con las rutas.
- `Banner` (0.3) ya existe con `action` como snippet (caben dos botones) y el canvas tiene en `Main.dc.html` un banner de permisos oculto (`bannerTitle`, `bannerText`, `bannerAction`), con la variante de Windows pensada para la MFT, que este change descarta.
- `tauri-plugin-opener` ya está en `src-tauri` (abre la Papelera en 2.5). 02-arquitectura §5.1 reserva `check_permissions` / `open_permission_settings` / `relaunch_elevated`, y §5.2 describe la detección por TCC y el `runas`.
- `unsafe` solo se permite en `drives/sys/`, `scanner/sys/` y `delete/sys/` (AGENTS.md).
- Las mesas de Unidades y Analizando se dibujan «con los permisos concedidos salvo donde el estado trata de ellos» (`docs/design-hifi/README.md`).

## Goals / Non-Goals

**Goals:**

- Clasificar el motivo y decidir el estado del permiso en código puro de `barrendero-core`, probado con errores y sondeos sintéticos en cualquier máquina; `sys/` solo traduce lo que dice el SO.
- No cambiar las capturas existentes salvo las de los avisos de Analizando (02.2, 02.3 y 02.6), que pasan a repartir las carpetas por motivo: el mock arranca con los permisos concedidos (macOS `granted`, Windows elevada).
- Los análisis guardados con 3.3 siguen abriéndose sin reanalizar.

**Non-Goals:**

- Distinguir en macOS las carpetas de TCC de las de SIP: las dos dan `EPERM` y no hay una API pública que diga cuál es; el texto del aviso cambia según el estado del permiso (D4).
- Un sistema de preferencias en el backend (llega con Ajustes en 3.5).

## Decisions

### D1 · El motivo, en el núcleo y en dos bits de `Flags`

- `scanner::UnreadableReason { Restricted, Denied, Other }` (con `specta`, `camelCase`). `fn reason_of(error: &io::Error, os: Os) -> UnreadableReason` es pura: macOS/Unix `EPERM` (1) → `Restricted`, `EACCES` (13) → `Denied`; Windows `ERROR_ACCESS_DENIED` (5) → `Denied` (también `ERROR_PRIVILEGE_NOT_HELD`, 1314); el resto → `Other`. `os` es un parámetro (no `cfg`) para probar las dos tablas en cualquier máquina, como `Classifier`.
- `Flags` gana `RESTRICTED = 1 << 4` y `DENIED = 1 << 5`, que solo acompañan a `UNREADABLE`; los dos a cero es `Other`. `Tree::unreadable_reason(id)` lo lee. Ambos entran en `Flags::SAVED`: un fichero de 3.3 (solo `UNREADABLE`) se abre como `Other` sin tocar la versión del formato. Un fichero nuevo abierto por la 0.1.0 da «dañado» y se reanaliza: aceptable (no hay vuelta atrás de versiones prevista).
- `Progress.new_unreadable: Vec<(PathBuf, UnreadableReason)>` y recuento por motivo (`UnreadableCounts { restricted, denied, other }`); la suma sigue siendo `unreadable`.
- **Alternativa descartada**: una lista paralela de motivos en `Tree`. Duplica `unreadable()` y no se guarda gratis en la caché.

### D2 · Estado de los permisos: sondeo puro + `sys/`

- Módulo nuevo `barrendero-core/src/permissions/` con `PermissionStatus` (`specta`):
  - `{ os: "macos", fullDiskAccess: "granted" | "missing" | "unknown" }`
  - `{ os: "windows", elevated: bool }`
- macOS: `PROBES` = rutas de TCC bajo la carpeta personal y del sistema (`~/Library/Mail`, `~/Library/Safari`, `~/Library/Messages`, `~/Library/Containers/com.apple.stocks`, `/Library/Application Support/com.apple.TCC`). `sys/macos.rs` intenta `read_dir` de cada una y devuelve `Ok`, `NotFound` o el error. `fn full_disk_access(outcomes) -> FullDiskAccess` (pura): el primer `Ok` → `granted`; algún `EPERM` y ningún `Ok` → `missing`; todo `NotFound` u otros errores → `unknown`. Solo lectura, sin seguir enlaces, menos de 1 s (son 5 `opendir`).
- Windows: `sys/windows.rs` con `OpenProcessToken` + `GetTokenInformation(TokenElevation)`. `unsafe` con `// SAFETY:`; `permissions/sys/` se añade a la lista de AGENTS.md y 02-arquitectura.
- `barrendero-cli permissions` imprime el estado y, en macOS, el resultado de cada sondeo (solo lectura), para la comprobación a mano.
- **Alternativa descartada**: leer `TCC.db`. Necesita el propio permiso y su esquema no es público.

### D3 · Comandos

| Comando | Entrada | Salida |
|---|---|---|
| `check_permissions` | — | `PermissionStatus` |
| `open_permission_settings` | — | `Result<(), PermissionError>` · macOS: `opener` con `x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles`; en Windows, `notSupported` |
| `restart_app` | — | nunca vuelve · `AppHandle::restart()` (macOS; la UI solo lo ofrece allí) |
| `relaunch_elevated` | — | `Result<(), RelaunchError>` (`cancelled`, `alreadyElevated`, `notSupported`, `failed { detail }`) |

- `relaunch_elevated` (Windows): `ShellExecuteExW` con verbo `runas`, la ruta de `std::env::current_exe()` y `SEE_MASK_NOASYNC`, en `permissions/sys/windows.rs`. Si devuelve `ERROR_CANCELLED` (UAC rechazada) → `cancelled` y no se toca nada. Si arranca, `src-tauri` cancela el análisis en curso (`ScanState::cancel`, sin esperar al parcial) y llama a `app.exit(0)`. El `Saver` escribe de forma atómica (3.3, D2): si muere a mitad, queda el fichero anterior.
- `ScanProgress.newUnreadable: UnreadableFolder[]` (`path`, `reason`) y `unreadableByReason` en `ScanProgress` y `ScanFinished`. Cambio de forma del IPC: se regeneran `bindings.ts`; ningún consumidor externo.
- **Alternativa descartada**: un `relaunch_app { elevated }` único. Mezcla un comando que no puede fallar (macOS) con uno que sí, y en macOS no hay elevación que ofrecer.

### D4 · UI

- `lib/permissions/` (lógica pura con el diccionario como argumento): `bannerState(status, dismissed, settingsOpened) → 'hidden' | 'ask' | 'reopen'` y `noticeActions(status, counts)` para Analizando. Pruebas vitest en los dos idiomas.
- **Unidades (macOS)**: `Banner` `warning` sobre la lista con «Abrir Ajustes del Sistema» (`Button` accent) y «Ahora no» (`Button` ghost). «Ahora no» guarda `barrendero.fdaBannerDismissed = "1"` en `localStorage` (decisión del usuario: se recuerda; vale igual en el mock y en la webview, y no necesita un comando para un dato de la UI). Tras «Abrir Ajustes», la pantalla escucha `focus` y `visibilitychange` de la ventana y vuelve a llamar a `check_permissions`: `granted` → oculta y anuncia «Barrendero ya tiene Acceso total al disco»; `missing` → estado `reopen` («Reabrir Barrendero»).
- **Analizando**: el `Notice` actual se reparte en `restricted` (solo macOS, título «<n> carpetas protegidas por macOS»; texto según `fullDiskAccess`: `missing` → «Muchas se pueden leer si concedes «Acceso total al disco» a Barrendero.» con la acción «Abrir Ajustes del Sistema»; `granted` / `unknown` → «Las protege la Protección de la integridad del sistema (SIP); ningún permiso las abre.») y el resto («<n> carpetas sin permiso de lectura», con el texto actual por SO). En Windows sin elevar, el segundo gana «Ejecutar como administrador». `Notice` tiene una sola acción: los avisos con dos acciones usan su `actionLabel` para «Ver lista» y la acción del permiso va como `Button` pequeño en su cuerpo; si el canvas pide otra cosa, `Notice` gana una segunda acción (se actualiza `/catalog` y `e2e/components.dev.test.ts`).
- **Diálogo de la lista**: grupos por motivo con un subtítulo cuando hay más de uno, el del aviso de origen primero; «y N más» por grupo con `unreadableByReason`; en `actions`, la acción del permiso si la tiene su aviso, y «Cerrar».
- **Confirmación de relanzar (Windows)**: `Dialog` con «¿Abrir Barrendero como administrador?», el texto de D3 de la spec y «Abrir como administrador» / «Cancelar»; mientras espera la UAC, el botón está ocupado. `cancelled` → `Toast` «No se ha concedido el permiso de administrador».
- **Mock**: `?perm=granted|missing|unknown` (por defecto `granted`; en Windows `granted` = elevada y `missing` = sin elevar) y las carpetas sin permiso de los fixtures de análisis con motivo (las de `~/Library/Mail`… `restricted`, las de otros usuarios `denied`). Con `granted` por defecto, las capturas actuales no cambian salvo 02.2, 02.3 y 02.6, que se reexportan con el canvas.

### D5 · Canvas

Alcance `3.2` en `Main.dc.html` y `Scan.dc.html`:

- 1.10 Unidades macOS con el banner (`ask`) y 1.11 con «Reabrir Barrendero» (`reopen`). El inglés lo cubren las capturas de Playwright.
- 2.7 Analizando macOS sin el permiso: «protegidas por macOS» con «Abrir Ajustes del Sistema» y «sin permiso de lectura»; 2.8 la lista con dos grupos; 2.9 Analizando Windows sin elevar con «Ejecutar como administrador»; 2.10 la confirmación de relanzar.
- La variante Windows del banner de `Main` (MFT) se quita del canvas: queda para 4.3.

Se exportan a `docs/design-hifi/` (`01.10-…`, `01.11-…`, `02.7-…` a `02.10-…`) y se reexportan 02.2, 02.3 y 02.6.

## Risks / Trade-offs

- [Un `EPERM` de SIP se presenta como «protegida por macOS» y, sin el permiso, el texto dice que «muchas» se pueden leer] → El texto no promete todas; la comprobación a mano en el MacBook (pendiente de 1.2) cuenta cuántas quedan con el permiso y, si son muchas, se ajusta el texto.
- [La firma *ad hoc* (3.1) cambia en cada compilación y macOS puede olvidar el permiso al instalar otra versión] → El banner vuelve a salir si se borró el recuerdo; documentarlo en el README («Publicar una versión») y resolverlo con la firma de 3.7.
- [En `pnpm tauri dev` el permiso es del terminal, no de Barrendero] → Comprobar con el `.dmg` de `pnpm release` y anotarlo en AGENTS.md / README.
- [Un usuario estándar de Windows que eleva con otra cuenta de administrador tiene otro `%APPDATA%` y otro `localStorage`: no ve sus análisis guardados] → Aceptado y escrito en la confirmación («las unidades de red conectadas y tus análisis guardados pueden no aparecer» si la prueba lo confirma); el caso habitual (usuario administrador con UAC) comparte perfil.
- [Las unidades de red mapeadas no se ven elevado (`EnableLinkedConnections`)] → Lo dice la confirmación.
- [El evento `focus` de la ventana puede no llegar a la webview al volver de Ajustes] → Se escuchan también `visibilitychange`; si en la prueba a mano no basta, se usa el evento de foco de la ventana de Tauri a través de `lib/ipc`.

## Migration Plan

Sin migración: los análisis guardados con 3.3 se abren con sus carpetas sin permiso como `other` hasta el siguiente análisis.

## Cambios al implementar

- **Sondeo de macOS sin `sys/macos.rs`**: leer las carpetas de `PROBES` no necesita `unsafe` ni APIs de macOS; va con `std` en `permissions/sys/mod.rs` (`try_read`, con `symlink_metadata` para no seguir un enlace al final). `permissions/sys/` solo tiene `windows.rs` con `unsafe`. Las rutas de `PROBES` que empiezan por `/` se tratan como absolutas también al probar en Windows.
- **`relaunch_elevated` no cancela el análisis antes de salir**: `app.exit(0)` termina el proceso y sus hilos; el `Saver` escribe de forma atómica (3.3), así que basta con salir.
- **Comandos `pub(crate)`** en `src-tauri/src/permissions.rs` (clippy pide `# Errors` en los `pub` que devuelven `Result`).
- **Mock**: `&permFail=settings|cancelled|failed` en lugar de `&relaunch=`, y `window.__barrenderoMock.setPermissions()` para simular conceder el permiso. El SO del mock sale de las unidades listadas (`?drives=windows`).
- **`Notice` gana `extra`** (D4 lo dejaba abierto): el canvas pone el botón del permiso y «Ver lista» en una fila, así que la spec `design-system` («Aviso de lista») tiene una delta, con su entrada en `/catalog` y su prueba en `e2e/components.dev.test.ts`. Las capturas del catálogo (`components`, `scan-parts`, `cart-bars*`, `delete-lists`, `catalog`) se regeneraron: las tres últimas solo por el suavizado del texto al crecer la página.
- **Texto de macOS de «sin permiso de lectura»**: decía «Suelen ser cachés del sistema protegidas por SIP»; las de SIP pasan al aviso «protegidas por macOS», así que pasa a «Suelen ser carpetas de otros usuarios o del sistema».
- **Canvas versión 35**: el icono del diálogo de relanzar usaba un color sin token (`#2B2414`, lo detectó `design-coverage.test.ts`); pasa a `accent.icon-surface` (`#3A3326`), como el diálogo de vaciar la Papelera sin acceso.
- **Capturas e2e con tolerancia**: con `maxDiffPixelRatio: 0.01`, `scan-unreadable-list` y `en-scan-running` seguían pasando con los avisos nuevos; se regeneraron igualmente para que reflejen el diseño.

## Impacto en docs/

- `01-funcional.md`: RF-PER-1 (banner cerrable y recordado, reabrir) y RF-PER-2 (solo con carpetas sin permiso, sin el análisis rápido hasta 4.3); RF-SCN-7 con el motivo; §7 con las decisiones del usuario (sin banner en Windows, banner cerrable y recordado, sin «Primer arranque»).
- `02-arquitectura.md`: §3 (`permissions/` en el núcleo), §4.2 (`RESTRICTED`, `DENIED`), §4.3 (motivo), §4.8 (banderas guardadas), §5.1 (comandos y `ScanProgress` / `ScanFinished`), §5.2 (sondeo, `restart_app`, `runas`), §7 (pruebas), §9 (riesgos de firma *ad hoc* y perfil elevado), y la lista de carpetas con `unsafe`.
- `03-planificacion.md`: fila 3.2 con lo que cubre de verdad y paso en §5.
- `04-diseno-ui.md`: §2.9 glosario y textos nuevos, §3 (Unidades «sin permisos (3.2)», Analizando con los avisos por motivo y la confirmación de Windows; «Primer arranque» sigue pendiente), §4 estado del canvas.
- `design-hifi/`: mesas 1.10, 1.11 y 2.7–2.10, y README.
- Fuera de `docs/`: `AGENTS.md` (`permissions/sys/` con `unsafe`, `barrendero-cli permissions`, `?perm=` y `&permFail=`, el permiso es de la terminal en `pnpm tauri dev`), `README.md` y `ui/fixtures/README.md` (motivo de cada carpeta sin permiso, `?scan=no-access`, `?perm=`).
- Spec `design-system` (delta «Aviso de lista»), además de `permissions` y `disk-scan`.
