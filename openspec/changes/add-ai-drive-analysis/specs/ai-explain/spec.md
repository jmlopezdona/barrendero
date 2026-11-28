# Spec Delta

## ADDED Requirements

### Requirement: Resumen acotado de la unidad
Para analizar la unidad, la app SHALL enviar un resumen del análisis abierto desde su raíz con los mismos datos que el de una carpeta, más el espacio libre y el tamaño de la Papelera. El resumen MUST tener sus propios topes de profundidad, de hijos por carpeta y de entradas, con el resto sumado, y MUST NOT incluir el contenido de ningún fichero.

#### Scenario: Unidad de arranque de macOS
- **WHEN** se analiza con Claude un análisis de «Macintosh HD» con 4,5 millones de ficheros
- **THEN** el resumen enviado parte de `/`, no supera su tope de entradas y nombra la carpeta personal como `~`

#### Scenario: Unidad de Windows 11
- **WHEN** se analiza con Claude un análisis de `C:\`
- **THEN** el resumen enviado parte de `C:\` y nombra `C:\Users\<usuario>` como `~`

#### Scenario: Papelera sin acceso
- **WHEN** en macOS sin «Acceso total al disco» se analiza la unidad con Claude
- **THEN** el resumen dice que el tamaño de la Papelera es desconocido, en lugar de enviar 0

### Requirement: Lo que ya sugieren las reglas
El mensaje del análisis de la unidad SHALL incluir las sugerencias de las reglas del análisis abierto, con su regla, sus carpetas y su tamaño, y pedir a Claude que no las repita y busque lo que no cubren.

#### Scenario: Reglas incluidas
- **GIVEN** las reglas sugieren `xcode-derived-data` (41,2 GB) y `node-modules` (23 carpetas, 18,4 GB)
- **WHEN** se analiza la unidad con Claude
- **THEN** el mensaje enviado incluye esas dos sugerencias con sus carpetas y tamaños

### Requirement: Informe de la unidad
La respuesta SHALL ser un informe con una visión general de la unidad (en qué se va el espacio) y recomendaciones con los mismos campos que el informe de una carpeta, contrastadas con el análisis de la misma forma: fuera lo que no esté en él, y las protegidas sin acción de borrar.

#### Scenario: Recomendación nueva
- **WHEN** Claude recomienda revisar `~/Parallels` (64 GB), que ninguna regla sugiere
- **THEN** el informe la muestra con su tamaño del análisis, la acción y la seguridad traducidas y el motivo en el idioma activo

#### Scenario: Ruta inventada
- **WHEN** Claude recomienda una carpeta que no está en el análisis
- **THEN** no aparece y el informe cuenta cuántas se descartaron

### Requirement: Sin repetir las reglas
La app SHALL descartar del informe de la unidad las recomendaciones cuya carpeta ya está en una sugerencia de las reglas, o dentro de una carpeta de una sugerencia, y MUST contarlas como descartadas.

#### Scenario: Repite una regla
- **GIVEN** las reglas sugieren `~/Library/Developer/Xcode/DerivedData`
- **WHEN** Claude recomienda borrar `~/Library/Developer/Xcode/DerivedData/MiApp-abc`
- **THEN** esa recomendación no aparece y cuenta entre las descartadas

### Requirement: Análisis de la unidad guardado
La app SHALL guardar el último informe de cada unidad, por volumen, con la fecha, el modelo, el idioma, el resumen y las sugerencias de las reglas enviadas, y mostrarlo sin lanzar Claude Code. Al abrirlo MUST contrastarlo de nuevo con el análisis abierto y, si el espacio usado ha cambiado mucho desde entonces, decirlo.

#### Scenario: Volver a verlo
- **WHEN** se analizó la unidad con Claude ayer y hoy se abre su análisis guardado y Sugerencias
- **THEN** la sección de Claude muestra el informe de ayer con su fecha y su modelo, sin lanzar Claude Code

#### Scenario: Ya borrado
- **WHEN** una carpeta recomendada en el informe guardado se borró después desde el Explorador
- **THEN** al volver a Sugerencias esa recomendación ya no aparece

#### Scenario: Unidad muy cambiada
- **WHEN** el espacio usado de la unidad ha bajado 80 GB desde que se hizo el informe
- **THEN** la sección dice que la unidad ha cambiado desde el análisis de Claude y ofrece «Volver a analizar con Claude»

#### Scenario: Otro disco en el mismo sitio
- **WHEN** un disco externo distinto se monta donde estaba otro con un informe de unidad guardado
- **THEN** su pantalla Sugerencias no muestra el informe del otro disco
