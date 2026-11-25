# fixtures/

Datos de ejemplo que usa el backend simulado (`src/lib/ipc/mock.ts`) para desarrollar y probar la UI en el navegador, sin Tauri.

- Cada fixture debe coincidir con los tipos generados en `src/lib/ipc/bindings.ts`. Los JSON se importan con un _cast_ a `Drive[]`, y `mock.test.ts` comprueba que de verdad encajan (claves, valores de `kind` y `media`, `used + available = total`).
- Los árboles de ejemplo (`*.json`) llegan con los changes que los usan (a partir de 1.4).
- Los fixtures que salgan de discos reales se anonimizan con `barrendero-cli dump --anonymize` antes de entrar en el repo.

El backend simulado se usa automáticamente fuera de Tauri (`pnpm dev`, Playwright) y se puede forzar dentro de Tauri con `VITE_BACKEND=mock`.

## Unidades (`drives/`)

Listas de unidades para la pantalla Unidades (`add-drive-listing`), con los datos del diseño validado (`docs/design-hifi/sources/Main.dc.html`). Se elige el escenario con `?drives=<nombre>` en la URL (por defecto `macos`):

| Escenario      | Contenido                                                                             |
| -------------- | ------------------------------------------------------------------------------------- |
| `macos`        | Macintosh HD, Samsung T7 (externo) y Backups (red SMB)                                |
| `windows`      | `C:` al 91 % (casi llena), `D:` disco duro y `E:` USB                                 |
| `single`       | Solo Macintosh HD                                                                     |
| `unresponsive` | Como `macos`, con Backups sin espacio («No responde»)                                 |
| `long-names`   | Nombres muy largos, con tildes y eñes, una unidad de 512 MB y una sin etiqueta (`G:`) |
| `empty`        | Ninguna unidad (la pantalla muestra el error)                                         |
| `loading`      | La lista no llega nunca (esqueleto de carga)                                          |
| `error`        | La primera consulta falla y las siguientes devuelven `macos` («Reintentar»)           |

Para simular que se conecta o se desconecta una unidad, en la consola del navegador o en Playwright: `window.__barrenderoMock.setDrives('single')` (un escenario) o `setDrives([...])` (una lista). Emite el mismo aviso que `drives://changed` en la app real. Solo existe con el backend simulado.

## Análisis (`scan/`)

Análisis simulados para la pantalla Analizando (`add-scan-progress`), con los datos de las mesas `docs/design-hifi/02*.png`. `src/lib/ipc/mock-scan.ts` reproduce cada uno como mensajes `ScanEvent` con el mismo contrato que el backend real: un `started`, avances que nunca retroceden (10 por segundo) y un único `finished` o `failed`. Cada fichero da los totales al terminar, la duración, las carpetas de «Lo más grande» con su tamaño final y en qué momento empiezan a crecer, las rutas que se van leyendo y las carpetas sin permiso.

Se elige con `?scan=<escenario>` en la URL; sin él, `windows` para una unidad `C:\…` y `normal` para las demás:

| Escenario   | Contenido                                                              |
| ----------- | ---------------------------------------------------------------------- |
| `normal`    | Macintosh HD, ~34 s, sin carpetas sin permiso                          |
| `warnings`  | Como `normal`, con 37 carpetas sin permiso                             |
| `windows`   | Windows (C:), con rutas `C:\…` y 12 carpetas sin permiso               |
| `unmounted` | Samsung T7, que se desconecta al 40 %                                  |
| `error`     | `startScan` se rechaza con `{ code: 'driveUnresponsive' }`             |
| `running`   | `startScan` se rechaza con `{ code: 'alreadyRunning' }`                |
| `instant`   | Termina enseguida, completo (con el fixture que toque según la unidad) |

`&at=<n>` congela el análisis en el n % del usado, para las capturas (`at=0`: solo el inicio). «Cancelar» tarda 400 ms en terminar, para poder ver el estado «Cancelando…»; `&stop=<ms>` cambia ese tiempo (las capturas usan uno largo).

Desde la consola o Playwright: `window.__barrenderoMock.scan.advanceTo(62)`, `.finish()` y `.unmount()`. Quitar la unidad con `setDrives` también hace fallar el análisis como desmontada, igual que en la app real.
