## MODIFIED Requirements

### Requirement: Avisos del análisis
La pantalla SHALL mostrar una sección «Avisos» con lo que no se recorre según el SO y, si hay carpetas sin permiso, sus avisos con «Ver lista», que abre un diálogo con las rutas agrupadas por motivo (RF-SCN-7). Ese diálogo MUST cerrarse con Esc, con la X o con «Cerrar» (su botón principal). Las carpetas `restricted` de macOS MUST tener su propio aviso. Cada aviso MUST ofrecer el permiso que puede abrir sus carpetas mientras falte (RF-PER-1, RF-PER-2).

#### Scenario: Aviso de otros volúmenes en macOS
- **WHEN** se analiza una unidad en macOS
- **THEN** los avisos explican que no se recorren otros volúmenes (`/Volumes`) ni dos veces los firmlinks de APFS

#### Scenario: Aviso de otros volúmenes en Windows 11
- **WHEN** se analiza una unidad en Windows 11
- **THEN** los avisos explican que no se siguen las unidades montadas en carpetas, los enlaces simbólicos ni las uniones

#### Scenario: Carpetas sin permiso
- **WHEN** el análisis ha encontrado 37 carpetas sin permiso, ninguna por privacidad
- **THEN** se muestra «37 carpetas sin permiso de lectura» con «Ver lista»
- **AND** «Ver lista» abre un diálogo con las rutas, sin ningún botón resaltado, que se cierra con Esc, con la X o con «Cerrar» y devuelve el foco a «Ver lista»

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
