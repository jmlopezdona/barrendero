# Spec Delta

## MODIFIED Requirements

### Requirement: Barra de espacio de la unidad
El Explorador SHALL mostrar el espacio libre de la unidad sobre su total y una barra con «En uso», «Marcado» y «Libre» con sus tamaños, y la línea de «libre tras borrar» cuando hay algo marcado (RF-EXP-5 sin el segmento «En Papelera», que llega con el borrado). Los datos MUST ser los de la unidad tal como la lista el sistema al abrir el Explorador.

#### Scenario: Macintosh HD
- **WHEN** se abre el Explorador de `Macintosh HD` con 212 GB libres de 995 GB y nada marcado
- **THEN** se lee «212 GB libres de 995 GB» y la leyenda muestra «En uso», «Marcado 0 GB» y «Libre 212 GB»

#### Scenario: Con marcadas
- **WHEN** hay 108,1 GB marcados en `Macintosh HD`, con 212,4 GB libres
- **THEN** la barra muestra «En uso» sin esos 108 GB, «Marcado 108 GB» rayado tras él, «Libre 212 GB» y «→ hasta 321 GB libres al borrar lo marcado»

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema al abrir el Explorador
- **THEN** el Explorador funciona con el árbol, nombra la unidad por su ruta y no muestra la barra de espacio

### Requirement: Teclado en el icicle
El icicle SHALL ser un único punto de tabulación que lleva al bloque activo (al entrar, el seleccionado), con estas teclas (RF-EXP-7): ←/→ mueven la selección al bloque anterior o siguiente de la misma fila; ↓ selecciona el primer hijo visible; ↑ selecciona el bloque de arriba; Intro sobre un bloque con subcarpetas lo convierte en el foco; Retroceso sube el foco un nivel; Espacio marca o desmarca el bloque seleccionado si se puede marcar. El bloque activo MUST tener foco visible.

#### Scenario: Moverse por una fila
- **WHEN** el foco de teclado está en `Users` y el usuario pulsa →
- **THEN** la selección pasa a `Applications` y la tarjeta de selección lo muestra

#### Scenario: Entrar con Intro y subir con Retroceso
- **WHEN** la selección es `Users` y el usuario pulsa Intro y después Retroceso
- **THEN** el foco pasa a `Users` y después vuelve a `Macintosh HD`

#### Scenario: Marcar con Espacio
- **WHEN** el foco de teclado está en el bloque `Caches` y el usuario pulsa Espacio
- **THEN** `Caches` queda marcada, el foco de teclado sigue en su bloque y la página no se desplaza

#### Scenario: Un solo punto de tabulación
- **WHEN** el usuario recorre la pantalla con Tab
- **THEN** el icicle recibe el foco una sola vez, tenga los bloques que tenga

### Requirement: Alternativa accesible al Canvas
Cada bloque visible SHALL tener un elemento accesible equivalente que el lector de pantalla anuncia con su nombre, su tamaño y si es un fichero, «Otros ficheros», una carpeta sin permiso, un elemento protegido o un elemento marcado (también por estar dentro de una carpeta marcada) (RNF-7). Los cambios de foco MUST anunciarse con el nombre de la nueva carpeta.

#### Scenario: Lector de pantalla sobre un fichero
- **WHEN** el foco de teclado llega a `entrevista-completa.mov`
- **THEN** se anuncia «Fichero entrevista-completa.mov, 12,1 GB»

#### Scenario: Cambio de foco anunciado
- **WHEN** el foco pasa a `Users`
- **THEN** el lector de pantalla anuncia que se muestra `Users`

#### Scenario: Bloque protegido
- **WHEN** el foco de teclado llega al bloque `System` (63,8 GB)
- **THEN** se anuncia «System, 63,8 GB, protegida»

#### Scenario: Bloque marcado
- **WHEN** `Developer` está marcada y el foco de teclado llega al bloque `DerivedData` (41,2 GB)
- **THEN** se anuncia «DerivedData, 41,2 GB, marcada»

### Requirement: Filas del panel
Cada fila del panel SHALL mostrar, a la izquierda, la casilla de marcar (salvo «Otros ficheros»), el color de su tipo, el nombre (recortado con puntos suspensivos si no cabe, completo para el lector de pantalla, tachado si está marcada), un candado tras el nombre si está protegido (nombre accesible «Protegida»), el tamaño, una barra con su proporción respecto al foco y, a la derecha, un icono decorativo: de carpeta en toda carpeta y de fichero en un fichero grande. Las filas MUST NOT tener botones propios para entrar, y un clic en la casilla MUST NOT entrar en la carpeta.

#### Scenario: Proporción respecto al foco
- **WHEN** el foco es `Macintosh HD` (776 GB) y la fila es `Users` (530 GB)
- **THEN** la fila muestra «530 GB» y una barra del 68 % aproximadamente

#### Scenario: Carpeta en la lista
- **WHEN** el foco es `jomalopez` y la lista incluye `Library`
- **THEN** su fila lleva el icono de carpeta a la derecha y ningún botón

#### Scenario: Fichero grande en la lista
- **WHEN** el foco es `Downloads` y contiene `entrevista-completa.mov`
- **THEN** su fila lleva el icono de fichero y ningún botón

#### Scenario: Carpeta vacía en la lista
- **WHEN** la lista incluye una carpeta sin hijos ni ficheros sueltos
- **THEN** su fila lleva el icono de carpeta, igual que las demás carpetas

#### Scenario: Otros ficheros sin icono
- **WHEN** la lista incluye la fila «Otros ficheros»
- **THEN** la fila se ve atenuada, sin casilla y sin icono a la derecha, pero con su tamaño y su barra alineados con los de las demás filas (los huecos de la casilla y del icono se reservan vacíos)

#### Scenario: Candado en las protegidas
- **WHEN** el foco es `Macintosh HD`
- **THEN** las filas `Users`, `Applications`, `System`, `Library` y `private` llevan el candado tras el nombre y la casilla deshabilitada, y el nombre recortado nunca tapa el candado

#### Scenario: Fichero protegido en Windows 11
- **WHEN** el foco es `C:` y la lista incluye `pagefile.sys`
- **THEN** su fila lleva el icono de fichero, el candado y la casilla deshabilitada

#### Scenario: La casilla no entra en la carpeta
- **WHEN** el foco es `Library` y el usuario hace clic en la casilla de la fila `Developer`, que tiene subcarpetas
- **THEN** `Developer` queda marcada, el foco sigue en `Library` y su nombre aparece tachado

### Requirement: Teclado en la lista de hijos
La lista SHALL ser un único punto de tabulación que lleva a la fila seleccionada (o a la primera), con estas teclas (RF-EXP-7): ↑/↓ mueven la selección a la fila anterior o siguiente sin entrar en ella; Inicio y Fin, a la primera y a la última; Intro sobre una carpeta con algo dentro la convierte en el foco; Retroceso sube el foco un nivel; Espacio marca o desmarca la fila seleccionada si se puede marcar. La fila activa MUST tener foco visible y anunciarse con su nombre, su tamaño y si es un fichero, «Otros ficheros», protegida o marcada.

#### Scenario: Recorrer la lista
- **WHEN** el foco de teclado está en la fila `Users` y el usuario pulsa ↓
- **THEN** la selección pasa a `Applications`, el foco del Explorador sigue en la carpeta actual y la tarjeta y el icicle lo reflejan

#### Scenario: Entrar con Intro
- **WHEN** la fila seleccionada es `Applications` y el usuario pulsa Intro
- **THEN** el foco pasa a `Applications`

#### Scenario: Marcar con Espacio
- **WHEN** el foco de teclado está en la fila `Containers` y el usuario pulsa Espacio
- **THEN** `Containers` queda marcada, la selección y el foco de teclado siguen en su fila y la lista no se desplaza

### Requirement: Menú contextual
Un clic derecho en un bloque del icicle o en una fila de la lista, o `Shift+F10` o la tecla de menú con uno de ellos activo, SHALL seleccionarlo y abrir un menú con su nombre, su tamaño y su ruta, y las acciones «Marcar para borrar» (o «Quitar de «Para borrar»» si ya está marcado, con el atajo «Espacio»), «Mostrar en Finder» (macOS) o «Mostrar en el Explorador» (Windows 11) y «Copiar ruta» (RF-EXP-9). «Marcar para borrar» MUST aparecer deshabilitado, con el motivo en una línea bajo él, cuando el elemento no se puede marcar. En «Otros ficheros», las acciones de mostrar y copiar MUST aplicarse a su carpeta. El menú SHALL NOT borrar nada.

#### Scenario: Menú en un bloque en macOS
- **WHEN** el usuario hace clic derecho en el bloque `DerivedData`
- **THEN** se abre un menú con «DerivedData», «41,2 GB», su ruta, «Marcar para borrar» con «Espacio», «Mostrar en Finder» y «Copiar ruta»

#### Scenario: Menú en una fila en Windows 11
- **WHEN** el usuario pulsa `Shift+F10` con el foco en la fila `AppData`
- **THEN** se abre el menú con «Marcar para borrar» deshabilitado («Protegida: no se puede borrar»), «Mostrar en el Explorador» y «Copiar ruta», y el foco va a la primera entrada habilitada

#### Scenario: Sin borrado
- **WHEN** el usuario elige cualquier acción del menú
- **THEN** ningún fichero ni carpeta se mueve ni se borra

#### Scenario: Otros ficheros
- **WHEN** el usuario abre el menú de «Otros ficheros» de `Library` y elige «Mostrar en Finder»
- **THEN** «Marcar para borrar» estaba deshabilitado y Finder muestra la carpeta `Library`
