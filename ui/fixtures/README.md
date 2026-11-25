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
