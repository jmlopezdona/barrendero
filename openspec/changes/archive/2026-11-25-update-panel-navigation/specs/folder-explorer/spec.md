# Spec Delta

## MODIFIED Requirements

### Requirement: Panel con la lista de hijos
Bajo la tarjeta de selección, el Explorador SHALL mostrar el panel «Dentro de <foco>» con el número de elementos y una fila por hijo directo del foco, ordenadas por tamaño, incluida una fila atenuada «Otros ficheros» si la carpeta tiene ficheros sueltos (RF-EXP-4). El panel MUST actualizarse al cambiar de foco.

#### Scenario: Raíz de macOS
- **WHEN** el foco es `Macintosh HD` con `Users`, `Applications`, `System`, `Library` y `private`
- **THEN** el panel se titula «Dentro de Macintosh HD», indica «5 elementos» y la primera fila es `Users`

#### Scenario: Entrar desde la lista
- **WHEN** el usuario hace clic en la fila `Users`
- **THEN** el foco pasa a `Users`, como al hacer clic en su bloque, y el panel pasa a «Dentro de Users»

### Requirement: Subir desde el panel
Cuando el foco no es la raíz, el panel SHALL tener, en una línea propia encima del título, un botón para subir un nivel que muestra una flecha hacia arriba y el nombre de la carpeta de arriba (recortado con puntos suspensivos si no cabe, completo en el `title`), con el nombre accesible «Subir a <carpeta de arriba>»; en la raíz MUST NOT aparecer. El botón es un punto de tabulación propio.

#### Scenario: Subir dos niveles
- **WHEN** el foco es `jomalopez` y el usuario pulsa «↑ Users» y después «↑ Macintosh HD»
- **THEN** el foco pasa a `Users` y después a la raíz, donde el botón desaparece

#### Scenario: El botón dice adónde lleva
- **WHEN** el foco es `jomalopez`
- **THEN** el botón muestra «Users» junto a la flecha, se anuncia como «Subir a Users» y el título «Dentro de jomalopez» queda debajo, en la misma posición horizontal que en la raíz

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y el foco es `jomalopez`
- **THEN** el botón muestra «Users» y se anuncia como «Up to Users»

#### Scenario: Carpeta de arriba con nombre largo
- **WHEN** la carpeta de arriba tiene un nombre que no cabe en el ancho del panel
- **THEN** el nombre del botón se recorta con puntos suspensivos y el nombre completo está en el `title` y en el nombre accesible

### Requirement: Filas del panel
Cada fila del panel SHALL mostrar el color de su tipo, el nombre (recortado con puntos suspensivos si no cabe, completo para el lector de pantalla), un candado tras el nombre si está protegido (nombre accesible «Protegida»), el tamaño, una barra con su proporción respecto al foco y, a la derecha, un icono decorativo: de carpeta en toda carpeta y de fichero en un fichero grande. Las filas MUST NOT tener botones propios para entrar.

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
- **THEN** la fila se ve atenuada y sin icono a la derecha, pero con su tamaño y su barra alineados con los de las demás filas (el hueco del icono se reserva vacío)

#### Scenario: Candado en las protegidas
- **WHEN** el foco es `Macintosh HD`
- **THEN** las filas `Users`, `Applications`, `System`, `Library` y `private` llevan el candado tras el nombre, y el nombre recortado nunca lo tapa

#### Scenario: Fichero protegido en Windows 11
- **WHEN** el foco es `C:` y la lista incluye `pagefile.sys`
- **THEN** su fila lleva el icono de fichero y el candado

### Requirement: Selección compartida entre icicle y lista
El icicle y la lista SHALL compartir una única selección: la tarjeta muestra la fila seleccionada y su bloque, si está visible, lleva el anillo de seleccionado; seleccionar un hijo del foco en el icicle MUST resaltar su fila. Un clic en una fila de carpeta con algo dentro SHALL entrar en ella (RF-EXP-2); en cualquier otra fila, solo seleccionarla. Un hijo sin bloque MUST poder seleccionarse desde la lista.

#### Scenario: Seleccionar una fila
- **WHEN** el foco es `Downloads` y el usuario hace clic en la fila `entrevista-completa.mov`
- **THEN** el foco sigue en `Downloads`, la tarjeta muestra el fichero y su bloque del icicle lleva el anillo de seleccionado

#### Scenario: Clic en una carpeta con algo dentro
- **WHEN** el foco es `Macintosh HD` y el usuario hace clic en la fila `Applications`
- **THEN** el foco pasa a `Applications`, la tarjeta muestra `Applications` y la ruta de navegación es `Macintosh HD › Applications`

#### Scenario: Clic en una carpeta vacía
- **WHEN** el usuario hace clic en la fila de una carpeta sin hijos ni ficheros sueltos
- **THEN** el foco no cambia y la tarjeta muestra esa carpeta

#### Scenario: Seleccionar en el icicle
- **WHEN** el usuario selecciona el bloque `System` con las flechas
- **THEN** la fila `System` aparece seleccionada en la lista

#### Scenario: Hijo sin bloque
- **WHEN** el usuario selecciona con ↑/↓ (o con clic derecho) una fila cuyo hijo es demasiado pequeño para el icicle
- **THEN** la tarjeta muestra ese hijo con su ruta, el foco no cambia y ningún bloque lleva el anillo

### Requirement: Teclado en la lista de hijos
La lista SHALL ser un único punto de tabulación que lleva a la fila seleccionada (o a la primera), con estas teclas (RF-EXP-7 sin Espacio, que llega con el marcado): ↑/↓ mueven la selección a la fila anterior o siguiente sin entrar en ella; Inicio y Fin, a la primera y a la última; Intro sobre una carpeta con algo dentro la convierte en el foco; Retroceso sube el foco un nivel. La fila activa MUST tener foco visible y anunciarse con su nombre, su tamaño y si es un fichero o «Otros ficheros».

#### Scenario: Recorrer la lista
- **WHEN** el foco de teclado está en la fila `Users` y el usuario pulsa ↓
- **THEN** la selección pasa a `Applications`, el foco del Explorador sigue en la carpeta actual y la tarjeta y el icicle lo reflejan

#### Scenario: Entrar con Intro
- **WHEN** la fila seleccionada es `Applications` y el usuario pulsa Intro
- **THEN** el foco pasa a `Applications`
