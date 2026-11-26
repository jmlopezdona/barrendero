## MODIFIED Requirements

### Requirement: Carpetas sin permiso
Una carpeta que no se puede leer SHALL quedar en el árbol marcada como sin permiso, con lo que se haya podido contar de ella, y el análisis MUST continuar con el resto (RF-SCN-7). El resultado MUST incluir la lista de rutas sin permiso. Cada carpeta sin permiso SHALL llevar su motivo: `restricted` (macOS, `EPERM`: privacidad o SIP), `denied` (acceso denegado) u `other`. El motivo MUST conservarse en el análisis guardado; uno guardado antes MUST abrirse con sus carpetas como `other`. La lista y sus avisos MUST poder consultarse después de terminar el análisis, desde el Explorador, también en un análisis reabierto desde el guardado.

#### Scenario: Carpeta protegida por la privacidad de macOS
- **WHEN** en macOS se analiza la carpeta personal sin «Acceso total al disco» y `~/Library/Mail` no se puede leer por la privacidad del sistema (`EPERM`)
- **THEN** el análisis termina, `Mail` aparece marcada como sin permiso con total 0, con el motivo `restricted`, y su ruta está en la lista de carpetas sin permiso

#### Scenario: Carpeta de otro usuario en macOS
- **WHEN** en macOS se analiza `/Users` y la carpeta personal de otro usuario deniega el acceso (`EACCES`)
- **THEN** esa carpeta aparece marcada como sin permiso con el motivo `denied`

#### Scenario: Carpeta del sistema en Windows
- **WHEN** en Windows 11 se analiza `C:\` sin permisos de administrador y `C:\System Volume Information` deniega el acceso
- **THEN** el análisis termina, esa carpeta aparece marcada como sin permiso con el motivo `denied` y su ruta está en la lista

#### Scenario: Otro error de lectura
- **WHEN** una carpeta falla al leerse con un error que no es de permisos (p. ej. un error de E/S)
- **THEN** aparece marcada como sin permiso con el motivo `other`

#### Scenario: Motivo en el análisis guardado
- **WHEN** se guarda un análisis con carpetas `restricted` y `denied` y se vuelve a abrir
- **THEN** cada carpeta conserva su motivo

#### Scenario: Análisis guardado por una versión anterior
- **WHEN** se abre un análisis guardado antes de este cambio, con carpetas sin permiso
- **THEN** se abre sin error y esas carpetas tienen el motivo `other`

#### Scenario: Fichero que desaparece durante el análisis
- **WHEN** un fichero o una carpeta se borra mientras se está analizando su carpeta
- **THEN** se omite sin error y el análisis continúa

#### Scenario: Consultarlas después de terminar
- **WHEN** un análisis con carpetas sin permiso termina y la app abre el Explorador, o el usuario lo reabre otro día con «Ver último análisis»
- **THEN** las carpetas sin permiso, con su motivo, y sus avisos se pueden volver a ver desde el Explorador sin reanalizar
