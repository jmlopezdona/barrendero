# fixtures/

Datos de ejemplo que usa el backend simulado (`src/lib/ipc/mock.ts`) para desarrollar y probar la UI en el navegador, sin Tauri.

- Cada fixture debe coincidir con los tipos generados en `src/lib/ipc/bindings.ts`. Los JSON se importan con un _cast_ (a `Drive[]`, `ScanFixture`, `TreeFixture`), y `mock.test.ts`, `mock-scan.test.ts` y `mock-tree.test.ts` comprueban que de verdad encajan (claves, valores de `kind` y `media`, `used + available = total`, totales de los análisis iguales a la raíz de su árbol).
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
| `edge-cases`   | Solo «Casos extremos» (SSD externo de 500 GB), la unidad del árbol `edge-cases`       |
| `empty`        | Ninguna unidad (la pantalla muestra el error)                                         |
| `loading`      | La lista no llega nunca (esqueleto de carga)                                          |
| `error`        | La primera consulta falla y las siguientes devuelven `macos` («Reintentar»)           |

Para simular que se conecta o se desconecta una unidad, en la consola del navegador o en Playwright: `window.__barrenderoMock.setDrives('single')` (un escenario) o `setDrives([...])` (una lista). Emite el mismo aviso que `drives://changed` en la app real. Solo existe con el backend simulado.

## Análisis (`scan/`)

Análisis simulados para la pantalla Analizando (`add-scan-progress`), con los datos de las mesas `docs/design-hifi/02*.png`. `src/lib/ipc/mock-scan.ts` reproduce cada uno como mensajes `ScanEvent` con el mismo contrato que el backend real: un `started`, avances que nunca retroceden (10 por segundo) y un único `finished` o `failed`. Cada fichero da los totales al terminar, la duración, las carpetas de «Lo más grande» con su tamaño final, en qué momento empiezan a crecer y su tipo (`kind`, el que les dan las reglas de clasificación del núcleo), las rutas que se van leyendo y las carpetas sin permiso.

Cada carpeta sin permiso lleva su motivo (`{ "path", "reason" }`, con `reason` `restricted`, `denied` u `other`; add-permissions-onboarding). Los permisos del proceso simulado se eligen con `?perm=` (`granted` por defecto, como las mesas: en Windows, elevado; `missing`: macOS sin «Acceso total al disco» o Windows sin elevar; `unknown`: macOS sin nada que sondear), y `&permFail=settings|cancelled|failed` hace fallar abrir Ajustes o relanzar como administrador (UAC rechazada o error). Las acciones se anotan en `window.__barrenderoMockActions` (`openPermissionSettings`, `restartApp`, `relaunchElevated`) y `window.__barrenderoMock.setPermissions('granted')` simula conceder el permiso: `/?perm=missing`, `/scan/%2F?scan=no-access&perm=missing&at=62`, `/scan/C%3A%5C?drives=windows&perm=missing&at=47`.

Se elige con `?scan=<escenario>` en la URL; sin él, `windows` para una unidad `C:\…` y `normal` para las demás:

| Escenario         | Contenido                                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `normal`          | Macintosh HD, ~34 s, sin carpetas sin permiso                                                                                            |
| `warnings`        | Como `normal`, con 37 carpetas sin permiso: 6 protegidas por macOS (SIP) y 31 denegadas (con «Acceso total al disco», mesas 02.2 y 02.3) |
| `no-access`       | Como `normal`, sin «Acceso total al disco»: 193 protegidas por macOS y 4 denegadas (mesas 02.7 y 02.8)                                   |
| `windows`         | Windows (C:), con rutas `C:\…` y 12 carpetas denegadas                                                                                   |
| `many-unreadable` | Como `no-access`, con 250 carpetas denegadas más (447): más de las 200 que lista el Explorador (add-explorer-scan-notices)               |
| `unmounted`       | Samsung T7, que se desconecta al 40 %                                                                                                    |
| `error`           | `startScan` se rechaza con `{ code: 'driveUnresponsive' }`                                                                               |
| `running`         | `startScan` se rechaza con `{ code: 'alreadyRunning' }`                                                                                  |
| `instant`         | Termina enseguida, completo (con el fixture que toque según la unidad)                                                                   |

`&at=<n>` congela el análisis en el n % del usado, para las capturas (`at=0`: solo el inicio). «Cancelar» tarda 400 ms en terminar, para poder ver el estado «Cancelando…»; `&stop=<ms>` cambia ese tiempo (las capturas usan uno largo).

Desde la consola o Playwright: `window.__barrenderoMock.scan.advanceTo(62)`, `.finish()` y `.unmount()`. Quitar la unidad con `setDrives` también hace fallar el análisis como desmontada, igual que en la app real.

## Árboles (`trees/`)

Árboles analizados de ejemplo para el Explorador (`add-folder-views`). Cuando un análisis simulado termina o se para, el mock le asocia un árbol y responde con él a `getTreeSummary`, `getView` y `getNode` (`src/lib/ipc/mock-tree.ts`), con el mismo contrato que el backend real: vistas planas por nivel y posición, recorte por debajo de la fracción mínima (≥ 0,3 %), como mucho 1.400 bloques, «Otros ficheros» sin id ni nombre, y los mismos rechazos (`{ code: 'scanNotOpen' }`, `'noSuchNode'`, `'invalidDepth'`, `'invalidFraction'`, `'notAFolder'`). Mientras el análisis corre, o después de `closeScan` o de empezar otro, se rechaza con `scanNotOpen`.

Se elige con `?tree=<nombre>` en la URL; sin él, `windows` para una unidad `C:\…` y `macos` para las demás:

| Árbol        | Contenido                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `macos`      | Macintosh HD: el árbol `seedMac` del canvas (`docs/design-hifi/sources/Explorer.dc.html`), con los totales del análisis `normal` (776,4 GB) y carpeta personal `/Users/jomalopez`                                 |
| `demo`       | Macintosh HD de demostración con datos inventados (usuaria `lucia`, 737 GB): el de las capturas públicas, como la del README (`/scan/%2F?scan=instant&tree=demo`). Las sugerencias de `macos` incluyen sus rutas  |
| `windows`    | Windows (C:): el árbol `seedWin` del canvas, con los totales del análisis `windows` (428,9 GB)                                                                                                                    |
| `huge`       | 2 M de carpetas generadas en código con semilla fija (`src/lib/ipc/mock-huge.ts`, en arrays tipados), para medir el icicle (RNF-2, `e2e/perf.test.ts`). Tarda en torno a un segundo en construirse la primera vez |
| `edge-cases` | Unidad externa con un nombre de 200 caracteres, tildes, eñes y emoji, una carpeta con una sola hija, otra con 2.000 hijas pequeñas, un foco a 12 niveles, una carpeta vacía y una carpeta sin permiso             |

Formato de cada entrada: `name`, `kind` (opcional, se hereda de la carpeta; obligatorio en la raíz), `file` (fichero grande), `unreadable` con su `reason` (`restricted`, `denied` u `other`, por defecto `other`; add-explorer-scan-notices), `protected` (`"self"`: la entrada en sí; `"tree"`: la entrada y todo lo que contiene; la raíz siempre lo está), `children` y, en las hojas, `bytes`, `files` y `dirs`. Una entrada `loose` (sin nombre) son los ficheros sueltos de su carpeta («Otros ficheros»). Una carpeta sin `children` representa una cuyo contenido no se detalla: sus bytes están en subcarpetas que no aparecen, así que tiene hijos (`hasChildren`) pero ninguno visible; en el panel (`getChildren`) todo su contenido queda en el pie («y N más», con N = sus `dirs`). Para simular un borrado (`deleteNodes`, add-folder-deletion), una entrada puede llevar `deleteFails` (`"inUse"`, `"permissionDenied"` o `"noTrash"`, este último solo en el modo Papelera: falla sin tocar nada) o `deletePartial` (bytes que quedan: un borrado parcial que deja solo esos bytes como ficheros sueltos); sin ellos, se borra entera. `edge-cases` tiene un caso de cada en nodos que ya existían, para no cambiar ninguna captura. En la URL, `&deleteDelay=<ms>` retrasa cada elemento para ver el avance, `&protect=<nombre>` hace que el borrado rechace la petición entera con `protected` si incluye un nodo con ese nombre (como la guarda del backend; add-deletion-dialog), y lo eliminado definitivamente se suma al espacio libre que da `listDrives`: `/scan/%2F?scan=instant&deleteDelay=1500`, `/scan/%2F?scan=instant&protect=Caches`.

- La raíz se llama como la ruta analizada (`/`, `C:\`), igual que en el núcleo; la UI la sustituye por el nombre de la unidad.
- Las protegidas son las de las reglas del núcleo (`crates/barrendero-core/src/protected/`, `add-protected-paths`): en `macos`, `System`, `Library` y `private` con su contenido; `Users`, `Shared`, `jomalopez`, sus carpetas estándar y `Applications` en sí. En `windows`, `Program Files*`, `Windows` y `ProgramData` con su contenido; `Users`, `Public`, `jomalopez`, sus carpetas estándar, `AppData` con `Local` y `Roaming`, `pagefile.sys` e `hiberfil.sys` en sí. Toda carpeta que contiene una protegida tiene que estar marcada también (lo comprueba `mock-tree.test.ts`).
- Los tipos son los de las reglas del núcleo (`crates/barrendero-core/src/kind/`): `~/Library/Developer` es Desarrollo, `Application Support/Docker` es Cachés y el `.iso` de Windows es Aplicaciones. El canvas del Explorador usa los mismos desde 1.4b (versión 15), y sus mesas de casos extremos (3.10–3.13) usan `edge-cases`.
- En un análisis parado, el resumen da los totales recorridos (`complete: false`) y las vistas siguen mostrando el árbol entero.
- Carpetas sin permiso (add-explorer-scan-notices): los fixtures de `scan/` dan rutas que los árboles no tienen, así que el mock las guarda junto al árbol (también en el análisis guardado). El resumen (`unreadable`, `unreadableByReason`) y `getUnreadableFolders` (ordenadas por ruta, de 1 a 1.000, `invalidLimit` fuera de rango) son las que informó el análisis más las del árbol, sin las que estaban dentro de algo borrado después: 37 en `warnings`, 197 en `no-access`, 447 en `many-unreadable`, 12 en `windows` y la de «Sin permiso» (`denied`) en `edge-cases`. Con alguna, el Explorador muestra «N carpetas sin acceso» en la cabecera.

Para ver el Explorador de casos extremos con su unidad, `?drives=edge-cases` lista «Casos extremos» (`/Volumes/Casos extremos`, 500 GB): `/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases`. Sin esa unidad en la lista, el Explorador la nombra por su ruta y no muestra la barra de espacio. `&load=<ms>` retrasa el resumen del árbol para ver el estado de carga del Explorador.

Menú contextual (add-folder-panel): «Mostrar en Finder» y «Copiar ruta» construyen la ruta como el backend y la anotan en `window.__barrenderoMockActions` (`{ action: 'reveal' | 'copy', path }`); «Copiar ruta» la escribe además en el portapapeles del navegador si lo permite. `&gone=<nombre>` hace que las dos acciones rechacen con `pathGone` para los nodos con ese nombre, para ver el aviso «Ya no está en el disco»: `/scan/%2F?scan=instant&gone=Containers`.

Volver a analizar una carpeta y desfase (add-folder-rescan): como el fixture no sabe qué cambió en el disco, `rescanFolder` simula el resultado sobre el árbol, con el mismo contrato que `rescan_folder` (antepasados ajustados, `generation` nueva, «Deshacer» anulado, `busy` con un borrado en curso y nada cambiado si se cancela). La anota en `window.__barrenderoMockActions` (`{ action: 'rescan', path }`). `getScanDrift` responde lo que diga la URL, y `window.__barrenderoMock.setDrift(<valor>, true)` lo cambia y avisa como `drives://changed`.

| URL                  | Efecto                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------ |
| (sin parámetro)      | La carpeta reanalizada se queda en una décima parte (se fue su `node_modules`)             |
| `&rescan=grow`       | Crece la mitad                                                                             |
| `&rescan=gone`       | Ya no estaba: se quita del árbol                                                           |
| `&rescan=notAFolder` | Se rechaza con `notAFolder` (también, siempre, en un fichero grande)                       |
| `&rescan=busy`       | Se rechaza con `busy`                                                                      |
| `&rescan=fail`       | Se rechaza con `{ code: "failed", detail }`                                                |
| `&rescanDelay=<ms>`  | El reanálisis tarda eso, con avance, para ver su diálogo y cancelarlo                      |
| `&drift=more`        | El análisis está desfasado: 12,4 GB más en uso                                             |
| `&drift=less`        | Desfasado: 8 GB menos en uso                                                               |
| `&drift=unknown`     | No se puede saber (un análisis guardado con el formato anterior); sin el parámetro, al día |

## Análisis guardados (`saved/`)

Análisis guardados para las tarjetas de Unidades (`add-scan-cache`), con los datos de las mesas `docs/design-hifi/01.6`–`01.9`: por id de unidad, hace cuánto terminó (`ageMs`) y si es completo. Sin `?saved=` no hay ninguno (las capturas anteriores a 3.3 lo suponen), aunque un análisis que termina en la sesión se guarda igual que en la app.

| `?saved=` | Contenido                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------ |
| `some`    | Macintosh HD hace 2 días; Samsung T7 hace 3 h, parcial; `C:` hace 5 días; `E:` hace 1 h, parcial |
| `damaged` | Como `some`, pero el de la primera unidad está dañado: abrirlo da `damaged` y se descarta        |
| `slow`    | Como `some`, y abrir no termina nunca (para ver «Ver último análisis» ocupado)                   |

## Sugerencias (`suggestions/`)

Sugerencias de limpieza para `getSuggestions` (`add-suggestion-rules`, D6), una lista por sistema: `macos.json` para cualquier árbol de macOS y `windows.json` para uno de `C:\…`. Cada entrada nombra una regla de `rules/suggestions.toml` (`rule`, `group`, `safety`, `olderThanDays`) y las rutas de los nodos que se borrarían (`paths`). El mock no repite las reglas del núcleo: los bytes, el número de carpetas y la carpeta común salen del árbol simulado, así que un borrado se nota solo, y una ruta que el árbol no tiene se ignora (`edge-cases` y `huge` no dan ninguna). `mock-suggest.test.ts` comprueba que cada ruta existe y no está protegida, y que cada regla está en el fichero de reglas.

Desde `add-suggestions-screen` (D9) son las de `docs/design-hifi/04-sugerencias-*.png`: en macOS, `xcode-derived-data`, `node-modules` (tres carpetas, 60 días), `simulator-caches`, `xcode-archives` («Revisar») y `user-caches`, 98,3 GB; en Windows, `node-modules` (dos carpetas), `user-temp` y `nuget-cache`, 30,3 GB. Para ello los árboles ganaron `node_modules` dentro de `monorepo-api`, `mobile-app` y `web-portfolio` (Windows: de `monorepo-api` y `mobile-app`), `CoreSimulator/Caches` y `Developer/Archives`, partiendo hojas que ya existían **sin cambiar los bytes, ficheros ni carpetas de ningún antepasado**. Para las reglas que proponen el contenido de una carpeta, el fixture nombra la carpeta, porque su contenido no está detallado en el árbol.

Desde `add-suggestion-exclusions` (D5), `macos-excluded.json` y `windows-excluded.json` son las mismas con lo que las reglas dejaron fuera, para las mesas `04.7-excluidas.png` y `04.8-excluidas-windows.png`: cada entrada puede llevar `excluded` (`unreadable`, `protected`, `protectedBytes`, tal cual: el mock no lo calcula desde el árbol, porque sus carpetas sin permiso no están en él) y una regla sin nada que borrar lleva `folder` en lugar de `paths`. En macOS, `user-caches` sin contar 12 carpetas sin permiso y `user-logs` sin nodos (1 sin permiso); en Windows, `user-temp` sin contar 3 y `windows-update` sin nodos (protegida, 7,2 GB). Se eligen con `?suggest=excluded`; para que «Ver los avisos del análisis» tenga avisos que abrir, junto con `?scan=no-access&instant&perm=missing` (macOS) o `?scan=instant&drives=windows&perm=missing` (Windows).

| URL                  | Contenido                                                     |
| -------------------- | ------------------------------------------------------------- |
| (sin parámetro)      | Las sugerencias del sistema del árbol                         |
| `?suggest=none`      | Ninguna sugerencia                                            |
| `?suggest=excluded`  | Las de `*-excluded.json`: con lo que las reglas dejaron fuera |
| `&suggestFail=once`  | `getSuggestions` falla la primera vez («Reintentar»)          |
| `&suggestDelay=<ms>` | `getSuggestions` tarda eso (Sugerencias cargando)             |
| `&suggestFail`       | `getSuggestions` se rechaza con `{ code: "failed", detail }`  |

## IA (`ai/`)

Respuestas de Claude de ejemplo para el backend simulado (`src/lib/ipc/mock-ai.ts`), comprobadas contra el árbol abierto como hace el backend: una ruta que no está se descarta, una protegida nunca sale como «borrar» y «Seguro» solo se queda con el aval de una caché o de una regla.

| Fichero                                  | Qué es                                                                                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `macos.json`, `windows.json`             | Informe de «¿Qué es esto?» de la carpeta personal de los árboles `macos` y `windows` (add-ai-folder-explain)                                                             |
| `drive-macos.json`, `drive-windows.json` | «Analizar la unidad con Claude» de esos árboles (add-ai-drive-analysis)                                                                                                  |
| `demo.json`                              | Informe de `~/Library` del árbol `demo`, con datos inventados, para las capturas públicas de la web (`/scan/%2F?scan=instant&tree=demo&aiOn&aiDelay=0`, add-public-site) |
