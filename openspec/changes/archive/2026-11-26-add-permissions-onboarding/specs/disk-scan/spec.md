## MODIFIED Requirements

### Requirement: Carpetas sin permiso
Una carpeta que no se puede leer SHALL quedar en el árbol marcada como sin permiso, con lo que se haya podido contar de ella, y el análisis MUST continuar con el resto (RF-SCN-7). El resultado MUST incluir la lista de rutas sin permiso. Cada carpeta sin permiso SHALL llevar su motivo: `restricted` cuando en macOS la protege el sistema (`EPERM`: la privacidad de macOS, que se resuelve con «Acceso total al disco», o la Protección de la integridad del sistema, SIP, que no se resuelve con ningún permiso), `denied` cuando el sistema deniega el acceso (`EACCES` en macOS, acceso denegado en Windows; en Windows se puede resolver como administrador) u `other` con cualquier otro error. El motivo MUST conservarse en el análisis guardado, y un análisis guardado antes de este cambio MUST seguir abriéndose, con sus carpetas sin permiso como `other`.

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

### Requirement: Avance del análisis
Mientras analiza, el motor SHALL informar periódicamente, como máximo 10 veces por segundo, de los bytes en disco contados, los ficheros y carpetas recorridos, la ruta que está leyendo, el tiempo transcurrido, las carpetas más grandes encontradas hasta el momento y las carpetas sin permiso nuevas desde el aviso anterior, cada una con su motivo, y una última vez al terminar (RF-SCN-2, RF-SCN-3, RF-SCN-7). El recuento acumulado de carpetas sin permiso MUST darse también por motivo.

#### Scenario: Análisis largo
- **WHEN** un análisis dura 3 s
- **THEN** se reciben como mucho 31 avisos de avance, con bytes, contadores y tiempo que nunca disminuyen
- **AND** el último aviso coincide con los totales del árbol resultante

#### Scenario: Carpetas sin permiso en el avance
- **WHEN** el análisis encuentra 3 carpetas sin permiso de lectura, 2 protegidas por macOS y 1 denegada
- **THEN** cada una aparece con su motivo en un único aviso de avance, el primero posterior a encontrarla, y el recuento acumulado de los avisos es 3, con 2 `restricted` y 1 `denied`

### Requirement: Fin del análisis
Al terminar, el canal SHALL recibir un único mensaje final con los totales (bytes, ficheros, carpetas, nº de carpetas sin permiso en total y por motivo, tiempo) y si el árbol está completo, y después ningún mensaje más.

#### Scenario: Análisis completo
- **WHEN** el análisis recorre toda la unidad
- **THEN** el mensaje final indica que está completo, con los mismos totales que el último aviso de avance, también por motivo

#### Scenario: Error al empezar
- **WHEN** la raíz de la unidad no se puede leer
- **THEN** el canal recibe un único mensaje de error con el motivo y no se conserva ningún árbol

### Requirement: Avisos del análisis
La pantalla SHALL mostrar una sección «Avisos» con la explicación de lo que no se recorre según el SO y, si hay carpetas sin permiso, los avisos de esas carpetas con la acción «Ver lista», que abre un diálogo con sus rutas (RF-SCN-7). En macOS, las carpetas con motivo `restricted` MUST tener su propio aviso, «<n> carpetas protegidas por macOS»: mientras falte «Acceso total al disco», explica que muchas se pueden leer con ese permiso y ofrece también «Abrir Ajustes del Sistema» (RF-PER-1); con el permiso, explica que las protege SIP y ningún permiso las abre. El resto va en «<n> carpetas sin permiso de lectura». En Windows 11, sin elevar, el aviso de carpetas sin permiso MUST ofrecer también «Ejecutar como administrador» (RF-PER-2). El diálogo de la lista MUST agrupar las rutas por motivo cuando hay más de uno y ofrecer la misma acción que su aviso.

#### Scenario: Aviso de otros volúmenes en macOS
- **WHEN** se analiza una unidad en macOS
- **THEN** los avisos explican que no se recorren otros volúmenes (`/Volumes`) ni dos veces los firmlinks de APFS

#### Scenario: Aviso de otros volúmenes en Windows 11
- **WHEN** se analiza una unidad en Windows 11
- **THEN** los avisos explican que no se siguen las unidades montadas en carpetas, los enlaces simbólicos ni las uniones

#### Scenario: Carpetas sin permiso
- **WHEN** el análisis ha encontrado 37 carpetas sin permiso, ninguna por privacidad
- **THEN** se muestra «37 carpetas sin permiso de lectura» con «Ver lista»
- **AND** «Ver lista» abre un diálogo con las rutas, que se cierra con Esc y devuelve el foco a «Ver lista»

#### Scenario: Carpetas protegidas por macOS sin el permiso
- **WHEN** en macOS sin «Acceso total al disco» el análisis ha encontrado 193 carpetas `restricted` y 4 `denied`
- **THEN** se muestran «193 carpetas protegidas por macOS», con «Abrir Ajustes del Sistema» y «Ver lista», y «4 carpetas sin permiso de lectura» con «Ver lista»
- **AND** «Abrir Ajustes del Sistema» abre el panel «Acceso total al disco» sin parar el análisis

#### Scenario: Carpetas protegidas por macOS con el permiso
- **WHEN** en macOS con «Acceso total al disco» aparecen carpetas `restricted` (las que protege SIP)
- **THEN** su aviso explica que las protege SIP y aparece sin «Abrir Ajustes del Sistema»

#### Scenario: Windows sin elevar
- **WHEN** en Windows 11, sin elevar, el análisis encuentra carpetas sin permiso
- **THEN** su aviso ofrece «Ejecutar como administrador», que abre la confirmación de relanzar

#### Scenario: Windows elevada
- **WHEN** en Windows 11, elevada, el análisis encuentra carpetas sin permiso
- **THEN** su aviso solo ofrece «Ver lista»

#### Scenario: Lista con dos motivos
- **WHEN** se abre la lista desde cualquiera de los dos avisos de macOS con carpetas de los dos motivos
- **THEN** el diálogo muestra las rutas en dos grupos con su título, primero el del aviso desde el que se abrió

#### Scenario: Sin carpetas sin permiso
- **WHEN** no hay carpetas sin permiso
- **THEN** no aparece ningún aviso de carpetas sin permiso
