# Design

## Context

- **Núcleo**: `barrendero-core` solo tiene `app_info()`. El workspace prohíbe `unsafe` (`unsafe_code = "forbid"` en `[workspace.lints.rust]`). `docs/02-arquitectura.md` §4.1 preveía `sysinfo` con ajustes por SO y sondeo cada 5 s como primera versión.
- **App**: `src-tauri` registra un único comando (`app_info`) en `specta_builder()`; los tipos del núcleo derivan `specta::Type` con la *feature* `specta`; `bindings_are_up_to_date` protege `bindings.ts`. Capacidades de Tauri: solo `core:default` (incluye escuchar eventos).
- **UI**: `/` es la pantalla provisional de `setup-project-skeleton` (versión de la app). `Backend` (`ui/src/lib/ipc/types.ts`) tiene solo `appInfo()`; el mock devuelve datos fijos y `ui/fixtures/` está vacío. Hay 15 componentes base en `/catalog`, entre ellos `Card`, `Button`, `UsageBar` (modo `simple` con aviso > 85 % ya resuelto en `usage.ts`), `Banner`, `Toast` e `Icon`.
- **Diseño**: `docs/design-hifi/01-unidades-macos.png` y `01-unidades-windows.png` (fuente `sources/Main.dc.html`). Solo existe el estado normal; la captura de Windows sirve además de estado «casi llena» (`C:` al 91 %). La fuente fija el formato de tamaños (`fmt`: TB con un decimal desde 1.000 GB, entero desde 100 GB, un decimal por debajo) y la tarjeta (icono en recuadro de 44 px, nombre 17/600, subtítulo 13 `text.secondary`, porcentaje 26/700, usado / total en mono 13, barra simple, libres 13/500 en `text.body` o `usage.warning`, botones de 44 px, rejilla `minmax(340px, 1fr)`).
- **Pruebas**: Playwright con proyecto `preview` (build de producción con mock) y `dev` (`/catalog`), capturas por plataforma.

## Goals / Non-Goals

**Goals:**

- El núcleo decide qué es una unidad, cómo se llama, de qué tipo es, cuánto ocupa y en qué orden va; la UI solo formatea y pinta. Así la CLI y la app muestran lo mismo.
- Una unidad lenta o colgada nunca bloquea la lista ni la UI.
- Todos los estados de la pantalla diseñados en el canvas antes de maquetarlos, y reproducibles en el navegador con el mock para las capturas.

**Non-Goals:**

- Suscripción nativa a montajes (se sondea; ver proposal).
- Identificar el volumen por UUID: lo necesitará 3.3 `add-scan-cache` para asociar análisis guardados; aquí basta el punto de montaje (D4).
- Textos en inglés (la utilidad de formato sí admite el idioma).

## Decisions

### D1 · Diseñar primero los estados que faltan

Primera tarea del change, antes de tocar la UI. En el canvas «Barrendero — UI/UX» se añade una página **«Unidades · estados»** con mesas de 1280 × 800 hechas con los componentes del sistema de diseño (y `DriveCard`/`Skeleton` tal como se dibujen aquí):

| Mesa | Estado (`docs/04-diseno-ui.md` §3) | Contenido |
|---|---|---|
| 1.1 | Cargando | Cabecera + tres tarjetas esqueleto |
| 1.2 | Error al listar | Mensaje «No se pudieron leer las unidades», motivo y «Reintentar» |
| 1.3 | Solo una unidad | Una tarjeta en la rejilla (sin estirarse a todo el ancho) |
| 1.4 | Unidad desconectada | Lista sin la unidad y aviso breve «Se ha desconectado «Samsung T7»» (`Toast` simple) |
| 1.5 | Unidad de red que no responde | Tarjeta con «No responde», sin barra, «Analizar» deshabilitado |
| — | Casi llena | Ya cubierta por `01-unidades-windows.png` |
| — | Sin permisos | Ya cubierta por `01-unidades-*.png`; se implementa en 3.2 |

- Las mesas nuevas se dibujan **sin** el aviso de permisos (es el caso con permisos concedidos, que es lo que implementa este change).
- La etiqueta de plataforma de la cabecera («macOS» / «Windows 11», arriba a la derecha) es una anotación del canvas para distinguir la variante, no un elemento de la app: se quita de la mesa de Unidades (D9).
- Se exportan a `docs/design-hifi/01.1-…01.5-*.png` con el método de `docs/design-hifi/README.md` (Playwright a 2×), se copian las fuentes a `sources/` y se añaden al `README.md`. `design-coverage.test.ts` obliga a que cualquier color nuevo tenga token.
- **Alternativa descartada**: derivar los estados en código sin mesa. Rompe la regla 1 de `04-diseno-ui` §5 y deja las capturas de Playwright sin referencia.

### D2 · Enumeración con API nativa por SO y `unsafe` acotado

`sysinfo` por sí solo no basta: en Windows no lista unidades de red; no distingue interna de externa (un SSD USB es `DRIVE_FIXED`); en macOS su libre es el de `statfs`, que no coincide con Finder (Finder cuenta el espacio purgable como disponible), y consulta todos los discos a la vez, así que un recurso de red colgado bloquea la lista entera. Por eso el módulo `drives` usa la API de cada SO:

- **macOS**: `NSFileManager.mountedVolumeURLs(includingResourceValuesForKeys:options: .skipHiddenVolumes)` vía `objc2-foundation`, con las claves `volumeLocalizedName`, `volumeIsBrowsable` (descarta `Preboot`, `VM`, `Update`, `Data`…), `volumeIsRootFileSystem`, `volumeIsInternal`, `volumeIsRemovable`, `volumeIsEjectable`, `volumeIsLocal`, `volumeTotalCapacity` y `volumeAvailableCapacityForImportantUsage` (el libre de Finder). Tipo de sistema de ficheros con `statfs` (`f_fstypename`: `apfs`, `exfat`, `msdos`, `smbfs`, `hfs`…).
- **Windows**: crate `windows` con `GetLogicalDriveStringsW`, `GetDriveTypeW` (fijo, extraíble, red, óptico), `GetVolumeInformationW` (etiqueta, sistema de ficheros; falla si no hay medio → se omite), `GetDiskFreeSpaceExW` (total y libre para el usuario) e `IOCTL_STORAGE_QUERY_PROPERTY` (`BusType` USB/SD/1394 → externa; `IncursSeekPenalty` → SSD o disco duro).
- **SSD / disco duro en macOS**: `sysinfo` (`Disk::kind`), solo para eso; si no lo sabe, `media = Unknown`.
- **`unsafe`**: el workspace pasa de `forbid` a `deny`, y solo `crates/barrendero-core/src/drives/sys/{macos,windows}.rs` llevan `#![allow(unsafe_code)]`, con cada bloque comentado `// SAFETY:` y `clippy::undocumented_unsafe_blocks = "warn"` (con `-D warnings` es obligatorio). El resto del núcleo sigue sin `unsafe`.
- **Spike previo** (tarea 2.1): `barrendero-cli drives --raw` en el MacBook y en pc-juegos, comparando con Finder / `df -H` y con el Explorador de archivos, antes de cerrar la clasificación. Si algo de lo anterior no funciona como se espera, se ajusta aquí y en `docs/02-arquitectura.md` §4.1.
- **Resultado del spike (2026-11-25)**, `barrendero-cli drives --raw`:
  - **macOS (MacBook)**: `mountedVolumeURLs` no hace falta. La tabla de montaje sale de `getfsstat(MNT_NOWAIT)` (vía `libc`), que no toca los volúmenes y da `f_fstypename`, `MNT_LOCAL` (red), `MNT_ROOTFS` (arranque) y `MNT_DONTBROWSE`. Este último oculta los 8 volúmenes de sistema (`Data`, `VM`, `Preboot`, `Update`, `xarts`, `iSCPreboot`, `Hardware`, `/System/Volumes/Data/home`); `volumeIsBrowsable` **no** sirve, porque considera navegable `Data` (lo confirma el propio código de `sysinfo`). `devfs` y `autofs` se descartan por tipo. Los detalles salen de `NSURL.resourceValuesForKeys` (nombre, extraíble, interno, total y libre «para uso importante»): «Macintosh HD», SSD interno, APFS, 494,4 GB en total y 116,3 GB libres, frente a los 109 GB de `df -H`, porque se cuenta el espacio purgable, como en Finder.
  - **`sysinfo` en macOS** consulta las propiedades de **todos** los volúmenes, también los de red (se podría colgar) y luego descarta los de red. Por eso solo se usa para SSD / disco duro, en un hilo aparte con caché de 60 s, y la primera consulta espera como mucho 1,5 s.
  - **Windows 11 (pc-juegos)**: `C:` y `D:`, NTFS, sin etiqueta, SSD interno. Total y libre coinciden byte a byte con `Get-Volume`, y el medio y el bus, con `Get-PhysicalDisk` (NVMe). Los campos de `IOCTL_STORAGE_QUERY_PROPERTY` se leen por desplazamiento (`mem::offset_of!`) en lugar de reinterpretar la memoria, porque un `BOOLEAN` del controlador no tiene por qué valer 0 o 1. `SetErrorMode(SEM_FAILCRITICALERRORS)` evita el diálogo «No hay ningún disco en la unidad».
  - Sin disco externo ni unidad de red en ninguna de las dos máquinas en este momento: esos casos se cubren con las pruebas del modelo y quedan en la comprobación manual (tareas 7.4 y 7.5).
- **Alternativas descartadas**: solo `sysinfo` (pierde unidades de red en Windows, interna/externa y el libre de Finder); un crate aparte `barrendero-sys` para el código `unsafe` (más ceremonia para lo mismo que un módulo con `allow` local); llamar a `diskutil` / `wmic` y parsear su salida (lento, frágil y dependiente del idioma del sistema).

### D3 · Núcleo puro y probable: fuentes, clasificación y orden

```
drives/
├── mod.rs        // Drive, DriveKind, DriveMedia, DriveSpace, list_drives()
├── model.rs      // RawVolume → Drive: filtrado, nombre, clasificación, orden (puro)
├── probe.rs      // consulta del espacio con límite de tiempo
└── sys/          // macos.rs, windows.rs: API nativa → Vec<RawVolume>
```

- `sys` solo traduce la API del SO a `RawVolume` (punto de montaje, nombre, etiqueta, banderas, sistema de ficheros) sin decidir nada. Toda la lógica está en `model.rs` y se prueba con `cargo test` con volúmenes sintéticos de ambos SO, en cualquier máquina: filtrado de APFS y de unidades sin medio, nombre «Etiqueta (C:)» / «Disco local (D:)», clasificación, `used = total − available` acotado a 0, normalización del sistema de ficheros (`apfs` → `APFS`, `smbfs` → `SMB`, `msdos` → `FAT32`/`FAT` según `f_fstypename`, `ntfs` → `NTFS`…) y orden (arranque, internas, externas, extraíbles, red; luego por nombre sin distinguir mayúsculas).
- Tipos expuestos (con `specta::Type` bajo la *feature*):

```rust
pub struct Drive {
    pub id: String,            // = mount_point (D4)
    pub name: String,          // «Macintosh HD», «Windows (C:)»
    pub mount_point: String,   // «/», «/Volumes/Samsung T7», «C:\»
    pub kind: DriveKind,       // Internal | External | Network | Removable
    pub media: DriveMedia,     // Ssd | Hdd | Unknown
    pub file_system: String,   // «APFS», «NTFS», «SMB»…
    pub is_boot: bool,
    pub space: Option<DriveSpace>, // None = no responde (D5)
}
pub struct DriveSpace { pub total_bytes: u64, pub used_bytes: u64, pub available_bytes: u64 }
```

- **Bytes en TypeScript**: `specta-typescript` rechaza `u64` (sería `bigint`). Los campos de bytes llevan `#[cfg_attr(feature = "specta", specta(type = f64))]` y se serializan como número: es exacto hasta 2⁵³ bytes (9 PB). Se documenta en `docs/02-arquitectura.md` §5.1 como convención para todos los tamaños.
- Las etiquetas en español («SSD interno», «Unidad de red») **no** están en el núcleo: son textos de UI (D7).
- **Cambio al implementar: `label: Option<String>` en lugar de `name`**. El nombre que se muestra en Windows («Windows (C:)», «Disco local (D:)») lleva un texto que depende del idioma, así que lo compone la UI (`labels.ts`) a partir de la etiqueta y la letra. En macOS, una unidad sin nombre usa el último componente del punto de montaje. Las unidades sin etiqueta se ordenan por su punto de montaje.
- **Una unidad de red mapeada en Windows cuyo servidor no está** (`GetVolumeInformationW` falla) se lista como «No responde» (`Probe::TimedOut`), no se oculta; una unidad local sin medio sí se oculta.

### D4 · Identificador de unidad = punto de montaje

`id` es el punto de montaje tal cual (`/`, `/Volumes/Samsung T7`, `C:\`). Es estable mientras la unidad sigue montada, único y legible en la CLI. En la URL va codificado (`/scan/%2FVolumes%2FSamsung%20T7`). 3.3 añadirá el UUID del volumen para asociar análisis guardados, sin cambiar este `id`.

### D5 · Límite de tiempo por unidad

`list_drives()` enumera (rápido en ambos SO: `mountedVolumeURLs` y `GetLogicalDriveStringsW` no tocan el volumen) y después consulta espacio, etiqueta y tipo de cada unidad en un hilo con límite de **2 s**. Si se pasa, la unidad vuelve con `space: None` y la UI la muestra como «No responde». El hilo que se quedó colgado no se mata (no se puede de forma segura): `probe.rs` recuerda que esa unidad tiene una consulta en curso y no lanza otra hasta que termine, así que como mucho hay un hilo bloqueado por unidad. Las consultas de distintas unidades van en paralelo, así que la lista tarda lo que la unidad más lenta, con tope de 2 s. Prueba con un `VolumeSource` falso que tarda 5 s.

**Cambio al implementar**: la primera versión marcaba como «No responde» cualquier unidad con un sondeo en curso, y las pruebas de integración en Windows lo destaparon. Dos llamadas simultáneas a `list_drives()`, como el comando de la UI y el hilo de sondeo de D6, se quitaban la respuesta la una a la otra. Ahora cada sondeo en curso tiene un `Slot` (`Mutex` + `Condvar`) que comparten todas las llamadas, y cada una espera su resultado hasta su propio límite. Sigue habiendo como mucho un hilo por unidad. Lo cubre `concurrent_callers_share_the_probe_in_progress`.

### D6 · IPC: comando, evento y sondeo

- **Comando** `list_drives() -> Result<Vec<Drive>, String>`, `async` y ejecutado con `spawn_blocking` para no bloquear el hilo principal. El error es el mensaje del núcleo (`DriveError` con `Display`), que la UI muestra como motivo.
- **Evento** `drives://changed` con la lista completa (`Vec<Drive>`) como carga, declarado con `tauri_specta::Event` y registrado en `specta_builder()` (`collect_events!`), así entra en `bindings.ts`. Si `tauri-specta` no permite fijar el nombre `drives://changed`, se usa el que genere y se actualiza `docs/02-arquitectura.md` §5.1.
- **Sondeo** en `src-tauri` (no en el núcleo, que no sabe de hilos de app ni de eventos): un hilo arrancado en `setup` llama a `list_drives()` cada 5 s y emite el evento solo si la lista cambió (`PartialEq` sobre `Vec<Drive>`). Cambios de espacio libre también cuentan (spec: «Cambio del espacio libre»). Coste: unas pocas llamadas al SO cada 5 s.
- **Alternativa descartada**: sondear desde la UI con `setInterval` + `list_drives`. Funciona, pero duplica la lógica en mock y Tauri y deja la detección de cambios en la UI; con el evento, 3.4/2.5 podrán emitir `drives://changed` tras vaciar la Papelera sin tocar la pantalla.

### D7 · UI: datos, formato y estado de la pantalla

- **`Backend`** gana `listDrives(): Promise<Drive[]>` (lanza con el mensaje si el comando devuelve error) y `onDrivesChanged(cb): Promise<() => void>`. `tauri.ts` usa `commands.listDrives` y `events.drivesChanged.listen`.
- **Formato** en `ui/src/lib/format/size.ts` (puro, vitest): `formatBytes(bytes, locale)` con la regla de `Main.dc.html` (MB por debajo de 1 GB) y `Intl.NumberFormat` para el separador decimal; `formatPercent(ratio, locale)` → «79 %» en español (espacio de no separación) y «79%» en inglés. `locale` es siempre `es` hasta 3.5.
- **Presentación** en `ui/src/lib/drives/` (puro, vitest):
  - `labels.ts`: subtítulo según `kind` + `media` («SSD interno», «Disco duro», «Unidad interna», «SSD externo», «Disco duro externo», «Unidad externa», «Extraíble», «Unidad de red») + « · » + sistema de ficheros. «Disco duro» interno va sin «interno», como en la captura.
  - `card.ts`: `Drive` → props de `DriveCard` (textos ya formateados, `warning` con `usageSegments`, resumen accesible «79 % usado: 782 GB de 995 GB, 212 GB libres»).
  - `changes.ts`: compara dos listas por `id` y devuelve los avisos «Se ha conectado …» / «Se ha desconectado …».
- **Pantalla** `ui/src/routes/+page.svelte` con una máquina de estados simple (`loading` → `ready` | `error`; `retry` vuelve a `loading`); en `ready`, la lista se reemplaza al llegar `drives://changed` y se muestra un `Toast` simple con el aviso, que desaparece a los `motion.toast` ms (token nuevo) y lo sustituye el siguiente. Las tarjetas son `<ul>`/`<li>` dentro de la `section` «Unidades» con `aria-busy` mientras carga. «Analizar» → `goto('/scan/' + encodeURIComponent(id))`.
- **Ruta provisional** `ui/src/routes/scan/[id]/+page.svelte`: título «Analizar <nombre>», texto «El análisis de carpetas llegará en una próxima versión.» y botón «Volver a Unidades». Si la unidad ya no está, «La unidad ya no está conectada.». La sustituye 1.3.
- **Componentes nuevos** en `ui/src/lib/components/` (presentacionales, solo tokens, primero en `/catalog` con pruebas en `components.dev.test.ts`):
  - `DriveCard`: props `name`, `subtitle`, `percent`, `usedOfTotal`, `freeLabel`, `status`, `usage` (`{ total, used }` para `UsageBar`), `barLabel`, `warning`, `unresponsive`, snippet `actions`. Compone `Card`, `Icon` (`hard-drive`; red: `server`; extraíble: `usb`, si el canvas lo confirma en D1) y `UsageBar`.
  - `Skeleton`: variantes `card` y `row`, `aria-hidden`, brillo con `motion.shimmer` desactivado con «reducir movimiento».
- **Alternativa descartada**: formatear en Rust. El formato depende del idioma de la interfaz, que vive en la UI (3.5).

### D8 · Backend simulado con escenarios

- Fixtures en `ui/fixtures/drives/`: `macos.json` y `windows.json` (los datos de `Main.dc.html`, que cuadran con el resto del canvas), `single.json`, `unresponsive.json` (con `space: null`) y `long-names.json`. Tipados contra `Drive` de `bindings.ts` (comprobado por `svelte-check` al importarlos en el mock).
- Escenario elegido con `?drives=<nombre>` en la URL (por defecto `macos`). Escenarios especiales: `loading` (la promesa no se resuelve nunca, para la captura del esqueleto) y `error` (falla la primera llamada y acierta la siguiente, para probar «Reintentar»).
- `window.__barrenderoMock.setDrives(list | nombre)` emite `drives://changed` simulado. Solo existe con el backend simulado; en Tauri no se define.
- Las pruebas de Playwright de la pantalla van en el proyecto `preview` (build de producción con `VITE_BACKEND=mock`), como `smoke.test.ts`, que se actualiza porque la pantalla provisional desaparece.

### D9 · Coincidencia con el diseño y desviaciones previstas

Implementa `01-unidades-macos.png`, `01-unidades-windows.png` (sin el aviso de permisos, D1) y las mesas nuevas `01.1`–`01.5`. Estados cubiertos de `docs/04-diseno-ui.md` §3: normal, unidad casi llena, unidad desconectada, solo una unidad, unidad de red lenta, más cargando y error (nuevos en §3). «Sin permisos» queda para 3.2.

Desviaciones conocidas, que se llevan al canvas en la tarea de diseño:

- «NVMe interno» de la captura de Windows: el SO no informa del bus NVMe de forma fiable sin más IOCTL; se muestra «SSD interno». Se cambia el texto en `Main.dc.html` y se reexporta `01-unidades-windows.png`.
- «Analizado hace N días» y «Ver último análisis»: en la app aparecen como «Sin analizar» hasta 3.3. Las capturas siguen mostrándolos porque son el diseño final; las capturas de Playwright usan fixtures sin análisis.
- Etiqueta de plataforma de la cabecera: se quita del canvas (D1).

Cualquier otra diferencia que obligue el código se anota aquí y se lleva al canvas en el mismo change.

**Resultado de la implementación** (comparado con `01-unidades-*.png` y `01.1`–`01.5`):

- Las mesas se hicieron en el canvas (versión 11, página «Unidades · estados»), las validó el usuario y se exportaron, junto con `01-unidades-*.png`, sin etiqueta de plataforma y con «SSD interno». Los esqueletos usan `bg.raised` y no añaden colores nuevos; `design-coverage.test.ts` sigue en verde.
- Tokens nuevos: `icon.24` (logo), `tile.md` (alias de `target.min`, recuadro de icono), `card.drive-min` (340 px) y `motion.toast` (5000 ms).
- `Toast` gana la variante `info` y la propiedad `icon` para el aviso de conexión de la mesa 01.4 (icono de disco en `text.inverse-muted`), sin cambiar las variantes de 0.3.
- El logo usa `brush` de Lucide: el del canvas es un trazo dibujado a mano muy parecido. No se cambia el canvas.
- Todas las unidades usan el icono `hard-drive`, como el canvas (D7 preveía iconos por tipo «si el canvas lo confirma»; no lo hace).
- La pantalla es un `main` con `section` «Unidades» (`aria-busy` mientras carga), lista `ul`/`li` de `article` con el nombre como etiqueta, y un aviso en una región `aria-live`.
- La navegación pasa por `resolve()` de `$app/paths` (regla de ESLint). `resolve` rechaza parámetros que empiezan por `/` y no los codifica, así que el id viaja codificado con `encodeURIComponent` y `page.params.id` lo devuelve descodificado.
- Los fixtures JSON se importan con `with { type: 'json' }` para que Playwright (Node) pueda cargar `mock.ts`.
- Comprobado en `pnpm tauri dev` (macOS) montando una imagen de disco temporal con `hdiutil`: la tarjeta «Prueba BZ» («Extraíble · exFAT») aparece en 3 s con «Se ha conectado «Prueba BZ»» y desaparece en 4 s con «Se ha desconectado». Las ventanas se leyeron con la API de accesibilidad.

### D10 · Pruebas

| Prueba | Herramienta | Qué comprueba |
|---|---|---|
| `drives::model` | `cargo test` | Filtrado APFS y sin medio, nombres, clasificación, sistema de ficheros, `used`, orden; ambos SO con datos sintéticos en cualquier máquina |
| `drives::probe` | `cargo test` | Límite de 2 s con fuente lenta, sin segundo hilo para la misma unidad, unidades en paralelo |
| `list_drives` real | `cargo test` (integración) | En la máquina actual devuelve al menos la unidad de arranque, con `is_boot`, total > 0 y `used + available ≤ total`. Solo lectura |
| `barrendero-cli drives` | `cargo test` (`assert_cmd`, como `tests/version.rs`) | Sale con 0 e imprime la unidad de arranque |
| `bindings_are_up_to_date` | `cargo test` | `Drive`, `list_drives` y el evento en `bindings.ts` |
| `size.test.ts`, `labels.test.ts`, `card.test.ts`, `changes.test.ts` | vitest | Escenarios de «Formato de tamaños», subtítulos, aviso 85 %, resumen accesible, altas y bajas |
| `components.dev.test.ts` | Playwright (`dev`) | `DriveCard` y `Skeleton` en `/catalog`: variantes, recorte de nombres largos, esqueleto sin animación con `reducedMotion` y oculto al árbol de accesibilidad; capturas |
| `drives.test.ts` | Playwright (`preview`) | Pantalla por escenario: normal (macOS y Windows), casi llena, una unidad, no responde, cargando, error → Reintentar, conexión y desconexión con aviso, «Analizar» → `/scan/…` → volver, orden de Tab y nombres accesibles; capturas `-darwin` y `-win32` |

## Risks / Trade-offs

- **[`volumeAvailableCapacityForImportantUsage` difiere de `statfs` y de `df`]** → Es intencionado (coincide con Finder). Se documenta en `docs/01-funcional.md` RF-DRV-2 y se comprueba a mano frente a Finder (tarea manual de macOS). Si sale 0 o falla, se usa `volumeAvailableCapacity`.
- **[El «Usado» de «Obtener información» de Finder no coincide con el de la tarjeta]** → Finder solo cuenta lo que ocupa ese volumen (359,6 GB en el MacBook). La app usa total − disponible (380 GB), que incluye los demás volúmenes del contenedor APFS (`VM`, `Preboot`, `Update`…), para que usado + libre = capacidad y la barra cuadre. El disponible sí coincide con Finder (114,27 GB). Se documenta en `docs/01-funcional.md` RF-DRV-2.
- **[`unsafe` nuevo en el núcleo]** → Acotado a `drives/sys/`, con `SAFETY:` obligatorio por clippy y la prueba de integración real en ambos SO. El resto del workspace sigue con `deny`.
- **[Unidades de red mapeadas invisibles al ejecutar como administrador en Windows]** (las conexiones de red son por sesión de inicio y la elevada no las ve) → Se anota en `docs/02-arquitectura.md` §5.2 para 3.2; no afecta a este change, que se ejecuta sin elevar.
- **[Hilos colgados por un recurso de red muerto]** → Como mucho uno por unidad (D5); se liberan cuando el SO devuelve el error de red.
- **[El sondeo cada 5 s gasta batería]** → Llamadas baratas sin tocar los volúmenes; se sustituirá por suscripción nativa si el perfil lo justifica (fuera de alcance).
- **[Las mesas nuevas cambian el canvas a mitad del change]** → Se hacen en la primera tarea y se validan con el usuario antes de maquetar.
- **[El change crece]** → Plan de división de la proposal: separar el núcleo multiplataforma en `add-drive-enumeration`.

## Migration Plan

La pantalla provisional de `/` se sustituye; `app_info` se conserva como comando de diagnóstico. El cambio de `forbid` a `deny` de `unsafe_code` es el único cambio de política del workspace. Para deshacer basta con revertir.

## Impacto en docs/

| Documento | Cambio |
|---|---|
| `docs/01-funcional.md` | §4.1: RF-DRV-2 aclara que el libre es el que muestra Finder / el Explorador; RF-DRV-4 fija «en 5 s como máximo» y el aviso; nuevo comportamiento de unidad que no responde (dentro de RF-DRV-1/2, sin id nuevo) |
| `docs/02-arquitectura.md` | §1/§3: política de `unsafe` (`deny` + `drives/sys/`); §4.1: API nativa por SO (D2), límite de 2 s (D5) y papel de `sysinfo`; §5.1: firma real de `list_drives`, carga y nombre de `drives://changed`, convención de bytes como `f64` (D3); §5.2: unidades de red y elevación; §3: `ui/src/lib/format/`, `ui/src/lib/drives/`, `ui/fixtures/drives/`, rutas `/` y `scan/[id]`; §7: pruebas nuevas (unitarias del núcleo con fuentes falsas e integración contra las unidades reales) |
| `docs/03-planificacion.md` | Fila 1.1: tamaño M y alcance (mesas de estados, `drives` CLI). Al archivar: 1.1 hecho y §5 «Siguiente paso» → 1.2 `add-scan-engine` |
| `docs/04-diseno-ui.md` | §2.6: `DriveCard` y `Skeleton` hechos en 1.1 (variantes reales) y variante `info` del `Toast` para el aviso de conexión; §2.2/§2.4: tokens nuevos (`motion.toast`, ancho mínimo de tarjeta, recuadro de icono, esqueleto); §3: estados de Unidades añadiendo cargando y error; §4 nivel 2: estado de las mesas de Unidades |
| `docs/design-hifi/` | Mesas nuevas `01.1`–`01.5` (capturas y fuentes), `Main.dc.html` sin etiqueta de plataforma y con «SSD interno», `01-unidades-*.png` reexportadas, `README.md` (tabla «Unidades · estados» y versión del canvas) |
| `README.md` / `AGENTS.md` | `README.md`: estado (pantalla Unidades) y `cargo run -p barrendero-cli -- drives`. `AGENTS.md`: regla de `unsafe` (solo en `drives/sys/` con `SAFETY:`) y el comando nuevo de la CLI. `ui/fixtures/README.md`: fixtures de unidades y escenarios `?drives=` |
