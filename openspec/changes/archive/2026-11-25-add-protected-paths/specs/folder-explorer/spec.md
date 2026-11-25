# Spec Delta

## MODIFIED Requirements

### Requirement: Datos de cada bloque
Cada bloque de la vista SHALL incluir su identificador de nodo (salvo «Otros ficheros»), su nivel, el bloque padre, su nombre, su tamaño en disco, su tipo y si es un fichero grande, si tiene hijos, si no se pudo leer (RF-EXP-10) y si está protegido (RF-PRT-1). «Otros ficheros» MUST indicar que no está protegido: no es una ruta, y no se puede marcar en bloque.

#### Scenario: Fichero grande en la vista
- **WHEN** la vista incluye `entrevista-completa.mov` (12,1 GB)
- **THEN** su bloque indica que es un fichero, sin hijos, con tipo Multimedia y tamaño 12,1 GB

#### Scenario: Carpeta sin permiso
- **WHEN** la vista incluye una carpeta que no se pudo leer durante el análisis
- **THEN** su bloque lo indica y no tiene hijos

#### Scenario: Carpeta protegida en la vista
- **WHEN** la vista de la raíz de `Macintosh HD` incluye `System`, `Users` y `Applications`
- **THEN** `System` y `Users` indican que están protegidas, y `Applications` también por ser carpeta protegida en sí

### Requirement: Detalle de un nodo
Para un nodo de un análisis abierto, el sistema SHALL devolver su nombre, su ruta completa, su tamaño en disco, sus ficheros y carpetas, su tipo, si es un fichero grande o una carpeta sin permiso y si está protegido (RF-PRT-1).

#### Scenario: Carpeta en macOS
- **WHEN** se pide el detalle de `Developer` dentro de `/Users/ana/Library`
- **THEN** la ruta es `/Users/ana/Library/Developer`, el tipo es Desarrollo y no está protegida

#### Scenario: Carpeta en Windows 11
- **WHEN** se pide el detalle de `Local` dentro de `C:\Users\ana\AppData`
- **THEN** la ruta es `C:\Users\ana\AppData\Local`, el tipo es Cachés y está protegida

### Requirement: Hijos de una carpeta por tamaño
Para una carpeta de un análisis abierto, el sistema SHALL devolver sus hijos directos (carpetas y ficheros grandes) ordenados de mayor a menor tamaño y, a igual tamaño, por nombre, como mucho tantos como pida la interfaz (entre 1 y 1.000), cada uno con su identificador, nombre, tamaño, tipo, si es un fichero grande, si tiene algo dentro, si es una carpeta sin permiso y si está protegido (RF-EXP-4, RF-PRT-1). Un límite fuera de ese rango MUST rechazarse con un código.

#### Scenario: Carpeta con pocos hijos
- **WHEN** se piden como mucho 200 hijos de `/Users/ana/Library`, que tiene `Developer` (78,7 GB), `Application Support` (45,0 GB), `Containers` (38,1 GB) y `Caches` (29,4 GB)
- **THEN** llegan los cuatro hijos en ese orden

#### Scenario: Mismo tamaño
- **WHEN** dos hijos tienen exactamente el mismo tamaño
- **THEN** van ordenados por nombre, siempre en el mismo orden

#### Scenario: Carpeta con un millón de hijos
- **WHEN** se piden como mucho 200 hijos de una carpeta con 1 M de hijos
- **THEN** la respuesta llega en menos de 100 ms en el MacBook y en el PC de referencia

#### Scenario: Hijos protegidos en Windows 11
- **WHEN** se piden los hijos de `C:\`
- **THEN** `Windows`, `Program Files`, `ProgramData`, `Users` y `pagefile.sys` indican que están protegidos

#### Scenario: Hijos de la carpeta personal en Windows 11
- **WHEN** se piden los hijos de `C:\Users\ana`
- **THEN** `AppData`, `Documents`, `Downloads` y `Videos` indican que están protegidos y `source` no

### Requirement: Tarjeta de selección
El Explorador SHALL mostrar, en la columna junto al icicle y encima del panel con la lista de hijos, una tarjeta con el elemento seleccionado (en el icicle o en la lista): color de su tipo, nombre, ruta completa (recortada si no cabe, completa para el lector de pantalla), tamaño, porcentaje que supone del disco, nombre del tipo, si es un fichero grande, la badge «Fichero» (RF-EXP-4 en su parte de selección) y, si está protegido, un candado con «Protegida: no se puede borrar desde Barrendero» (RF-DEL-8). Para «Otros ficheros», MUST mostrar el nombre, el tamaño, el porcentaje y el tipo, y como ruta la de su carpeta.

#### Scenario: Raíz seleccionada en macOS
- **WHEN** la selección es `Macintosh HD` (776 GB de un disco de 995 GB)
- **THEN** la tarjeta muestra «Macintosh HD», «/», «776 GB», «78,0 % del disco · Sistema» y la línea de protegida

#### Scenario: Fichero seleccionado
- **WHEN** la selección es `entrevista-completa.mov`
- **THEN** la tarjeta muestra la badge «Fichero», la ruta `/Users/jomalopez/Downloads/entrevista-completa.mov` y «1,2 % del disco · Multimedia», sin la línea de protegida

#### Scenario: Ruta en Windows 11
- **WHEN** la selección es `AppData` de `C:\Users\ana`
- **THEN** la ruta mostrada es `C:\Users\ana\AppData`

#### Scenario: Selección desde la lista
- **WHEN** el usuario selecciona la fila `private` en el panel
- **THEN** la tarjeta muestra `private`, `/private`, su tamaño y la línea de protegida

#### Scenario: Protegida en inglés
- **WHEN** la app está en inglés y la selección es `System`
- **THEN** la línea dice «Protected: Barrendero can’t delete this»

### Requirement: Filas del panel
Cada fila del panel SHALL mostrar el color de su tipo, el nombre (recortado con puntos suspensivos si no cabe, completo para el lector de pantalla), el icono de fichero si es un fichero grande, un candado tras el nombre si está protegido (con el nombre accesible «Protegida»), el tamaño y una barra con su proporción respecto al foco. Las carpetas con algo dentro MUST tener un botón para entrar; los ficheros, las carpetas vacías y «Otros ficheros», no.

#### Scenario: Proporción respecto al foco
- **WHEN** el foco es `Macintosh HD` (776 GB) y la fila es `Users` (530 GB)
- **THEN** la fila muestra «530 GB» y una barra del 68 % aproximadamente

#### Scenario: Fichero grande en la lista
- **WHEN** el foco es `Downloads` y contiene `entrevista-completa.mov`
- **THEN** su fila lleva el icono de fichero y no tiene botón para entrar

#### Scenario: Candado en las protegidas
- **WHEN** el foco es `Macintosh HD`
- **THEN** las filas `Users`, `Applications`, `System`, `Library` y `private` llevan el candado tras el nombre, y el nombre recortado nunca lo tapa

#### Scenario: Fichero protegido en Windows 11
- **WHEN** el foco es `C:` y la lista incluye `pagefile.sys`
- **THEN** su fila lleva el icono de fichero y el candado

### Requirement: Alternativa accesible al Canvas
Cada bloque visible SHALL tener un elemento accesible equivalente que el lector de pantalla anuncia con su nombre, su tamaño y si es un fichero, «Otros ficheros», una carpeta sin permiso o un elemento protegido (RNF-7). Los cambios de foco MUST anunciarse con el nombre de la nueva carpeta.

#### Scenario: Lector de pantalla sobre un fichero
- **WHEN** el foco de teclado llega a `entrevista-completa.mov`
- **THEN** se anuncia «Fichero entrevista-completa.mov, 12,1 GB»

#### Scenario: Cambio de foco anunciado
- **WHEN** el foco pasa a `Users`
- **THEN** el lector de pantalla anuncia que se muestra `Users`

#### Scenario: Bloque protegido
- **WHEN** el foco de teclado llega al bloque `System` (63,8 GB)
- **THEN** se anuncia «System, 63,8 GB, protegida»
