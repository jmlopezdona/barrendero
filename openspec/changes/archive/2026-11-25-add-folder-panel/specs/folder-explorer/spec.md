## ADDED Requirements

### Requirement: Hijos de una carpeta por tamaño
Para una carpeta de un análisis abierto, el sistema SHALL devolver sus hijos directos (carpetas y ficheros grandes) ordenados de mayor a menor tamaño y, a igual tamaño, por nombre, como mucho tantos como pida la interfaz (entre 1 y 1.000), cada uno con su identificador, nombre, tamaño, tipo, si es un fichero grande, si tiene algo dentro y si es una carpeta sin permiso (RF-EXP-4). Un límite fuera de ese rango MUST rechazarse con un código.

#### Scenario: Carpeta con pocos hijos
- **WHEN** se piden como mucho 200 hijos de `/Users/ana/Library`, que tiene `Developer` (78,7 GB), `Application Support` (45,0 GB), `Containers` (38,1 GB) y `Caches` (29,4 GB)
- **THEN** llegan los cuatro hijos en ese orden

#### Scenario: Mismo tamaño
- **WHEN** dos hijos tienen exactamente el mismo tamaño
- **THEN** van ordenados por nombre, siempre en el mismo orden

#### Scenario: Carpeta con un millón de hijos
- **WHEN** se piden como mucho 200 hijos de una carpeta con 1 M de hijos
- **THEN** la respuesta llega en menos de 100 ms en el MacBook y en el PC de referencia

### Requirement: Resto y ficheros sueltos de una carpeta
Junto a los hijos de una carpeta, el sistema SHALL indicar cuántos hijos tiene en total, cuántos y cuántos bytes han quedado fuera por el límite, y el tamaño de sus ficheros sueltos. Pedir los hijos de un fichero grande MUST rechazarse con el motivo «no es una carpeta».

#### Scenario: Carpeta con miles de hijos
- **WHEN** se piden como mucho 200 hijos de una carpeta con 2.000 subcarpetas
- **THEN** llegan las 200 mayores, y se indica que quedan fuera 1.800 con la suma de sus tamaños

#### Scenario: Ficheros sueltos
- **WHEN** se piden los hijos de `/Users/ana/Library`, que tiene 9,3 GB en ficheros sueltos
- **THEN** la respuesta indica 9,3 GB de ficheros sueltos y ningún hijo fuera

#### Scenario: Fichero grande
- **WHEN** se piden los hijos de `entrevista-completa.mov`
- **THEN** la petición se rechaza con el motivo «no es una carpeta»

### Requirement: Mostrar en el gestor de archivos
El sistema SHALL abrir el gestor de archivos del sistema con el elemento indicado seleccionado: Finder en macOS y el Explorador de archivos en Windows 11 (RF-EXP-6). La ruta MUST resolverse en el backend a partir del nodo del análisis abierto; la interfaz nunca envía una ruta. Si la ruta ya no existe en el disco, la petición MUST rechazarse con el motivo «ya no existe» sin abrir nada. Esta acción no modifica el disco.

#### Scenario: Carpeta en macOS
- **WHEN** se pide mostrar `Developer` de `/Users/ana/Library`
- **THEN** se abre una ventana de Finder en `/Users/ana/Library` con `Developer` seleccionada

#### Scenario: Carpeta en Windows 11
- **WHEN** se pide mostrar `AppData` de `C:\Users\ana`
- **THEN** se abre el Explorador de archivos en `C:\Users\ana` con `AppData` seleccionada

#### Scenario: Borrada desde fuera
- **WHEN** se pide mostrar una carpeta que se borró desde fuera de la app después del análisis
- **THEN** la petición se rechaza con el motivo «ya no existe» y no se abre ninguna ventana

### Requirement: Copiar la ruta
El sistema SHALL copiar al portapapeles del sistema la ruta completa del nodo indicado, con el separador del SO, resuelta en el backend a partir del nodo. Si el portapapeles no está disponible, la petición MUST rechazarse con un código.

#### Scenario: Copiar en macOS
- **WHEN** se pide copiar la ruta de `DerivedData`
- **THEN** el portapapeles contiene `/Users/ana/Library/Developer/Xcode/DerivedData`

#### Scenario: Copiar en Windows 11
- **WHEN** se pide copiar la ruta de `Local` de `C:\Users\ana\AppData`
- **THEN** el portapapeles contiene `C:\Users\ana\AppData\Local`

### Requirement: Panel con la lista de hijos
Bajo la tarjeta de selección, el Explorador SHALL mostrar el panel «Dentro de <foco>» con el número de elementos y una fila por hijo directo del foco, ordenadas por tamaño, incluida una fila atenuada «Otros ficheros» si la carpeta tiene ficheros sueltos (RF-EXP-4). El panel MUST actualizarse al cambiar de foco.

#### Scenario: Raíz de macOS
- **WHEN** el foco es `Macintosh HD` con `Users`, `Applications`, `System`, `Library` y `private`
- **THEN** el panel se titula «Dentro de Macintosh HD», indica «5 elementos» y la primera fila es `Users`

#### Scenario: Entrar desde la lista
- **WHEN** el usuario pulsa el botón de entrar de la fila `Users`
- **THEN** el foco pasa a `Users`, como al hacer clic en su bloque, y el panel pasa a «Dentro de Users»

### Requirement: Subir desde el panel
Cuando el foco no es la raíz, la cabecera del panel SHALL tener un botón para subir un nivel, con el nombre accesible «Subir a <carpeta de arriba>»; en la raíz MUST NOT aparecer.

#### Scenario: Subir dos niveles
- **WHEN** el foco es `jomalopez` y el usuario pulsa «Subir a Users» y después «Subir a Macintosh HD»
- **THEN** el foco pasa a `Users` y después a la raíz, donde el botón desaparece

### Requirement: Explorador ajustado a la ventana
El Explorador SHALL ocupar el alto de la ventana: la columna derecha no pasa de ese alto y la lista de hijos se desplaza dentro del panel, con al menos tres filas visibles. Con la ventana maximizada, la página MUST NOT tener scroll vertical; solo una ventana demasiado baja para el icicle lo tiene.

#### Scenario: Ventana maximizada con 2.000 hijos
- **WHEN** la ventana mide 1440 × 900 y el foco es una carpeta con 2.000 subcarpetas
- **THEN** la página no tiene scroll vertical, el pie «y 1.800 más» se ve y la lista se desplaza hasta su última fila

#### Scenario: Carpeta vacía
- **WHEN** el foco es una carpeta sin hijos ni ficheros sueltos
- **THEN** el panel indica que no hay nada dentro

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y el foco es `Library`
- **THEN** el panel se titula «Inside Library» y la fila de ficheros sueltos es «Other files»

### Requirement: Filas del panel
Cada fila del panel SHALL mostrar el color de su tipo, el nombre (recortado con puntos suspensivos si no cabe, completo para el lector de pantalla), el icono de fichero si es un fichero grande, el tamaño y una barra con su proporción respecto al foco. Las carpetas con algo dentro MUST tener un botón para entrar; los ficheros, las carpetas vacías y «Otros ficheros», no.

#### Scenario: Proporción respecto al foco
- **WHEN** el foco es `Macintosh HD` (776 GB) y la fila es `Users` (530 GB)
- **THEN** la fila muestra «530 GB» y una barra del 68 % aproximadamente

#### Scenario: Fichero grande en la lista
- **WHEN** el foco es `Downloads` y contiene `entrevista-completa.mov`
- **THEN** su fila lleva el icono de fichero y no tiene botón para entrar

### Requirement: Lista recortada a 200 filas
Si el foco tiene más de 200 hijos, el panel SHALL mostrar los 200 mayores y una última fila no interactiva con cuántos quedan y cuánto suman; el número de elementos del título MUST contarlos todos.

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco es una carpeta con 2.000 subcarpetas
- **THEN** el panel indica «2.000 elementos», muestra 200 filas y una última fila «y 1.800 más» con su tamaño total

### Requirement: Selección compartida entre icicle y lista
El icicle y la lista SHALL compartir una única selección: un clic en una fila la selecciona y la tarjeta de selección la muestra, y el bloque correspondiente del icicle, si está visible, lleva el anillo de seleccionado; seleccionar un hijo del foco en el icicle MUST resaltar su fila. Un hijo demasiado pequeño para tener bloque en el icicle MUST poder seleccionarse desde la lista.

#### Scenario: Seleccionar una fila
- **WHEN** el usuario hace clic en la fila `Applications`
- **THEN** la tarjeta muestra `Applications` y su bloque del icicle lleva el anillo de seleccionado

#### Scenario: Seleccionar en el icicle
- **WHEN** el usuario selecciona el bloque `System` con las flechas
- **THEN** la fila `System` aparece seleccionada en la lista

#### Scenario: Hijo sin bloque
- **WHEN** el usuario hace clic en una fila cuyo hijo es demasiado pequeño para el icicle
- **THEN** la tarjeta muestra ese hijo con su ruta y ningún bloque lleva el anillo

### Requirement: Teclado en la lista de hijos
La lista SHALL ser un único punto de tabulación que lleva a la fila seleccionada (o a la primera), con estas teclas (RF-EXP-7 sin Espacio, que llega con el marcado): ↑/↓ mueven la selección a la fila anterior o siguiente; Inicio y Fin, a la primera y a la última; Intro sobre una carpeta con algo dentro la convierte en el foco; Retroceso sube el foco un nivel. La fila activa MUST tener foco visible y anunciarse con su nombre, su tamaño y si es un fichero o «Otros ficheros».

#### Scenario: Recorrer la lista
- **WHEN** el foco de teclado está en la fila `Users` y el usuario pulsa ↓
- **THEN** la selección pasa a `Applications` y la tarjeta y el icicle lo reflejan

#### Scenario: Entrar con Intro
- **WHEN** la fila seleccionada es `Applications` y el usuario pulsa Intro
- **THEN** el foco pasa a `Applications`

### Requirement: Menú contextual
Un clic derecho en un bloque del icicle o en una fila de la lista, o `Shift+F10` o la tecla de menú con uno de ellos activo, SHALL seleccionarlo y abrir un menú con su nombre, su tamaño y su ruta, y las acciones «Mostrar en Finder» (macOS) o «Mostrar en el Explorador» (Windows 11) y «Copiar ruta» (RF-EXP-9). En «Otros ficheros», las acciones MUST aplicarse a su carpeta. El menú SHALL NOT borrar nada.

#### Scenario: Menú en un bloque en macOS
- **WHEN** el usuario hace clic derecho en el bloque `DerivedData`
- **THEN** se abre un menú con «DerivedData», «41,2 GB», su ruta, «Mostrar en Finder» y «Copiar ruta»

#### Scenario: Menú en una fila en Windows 11
- **WHEN** el usuario pulsa `Shift+F10` con el foco en la fila `AppData`
- **THEN** se abre el menú con «Mostrar en el Explorador» y «Copiar ruta»

#### Scenario: Sin borrado
- **WHEN** el usuario elige cualquier acción del menú
- **THEN** ningún fichero ni carpeta se mueve ni se borra

#### Scenario: Otros ficheros
- **WHEN** el usuario elige «Mostrar en Finder» en el menú de «Otros ficheros» de `Library`
- **THEN** Finder muestra la carpeta `Library`

### Requirement: Manejo del menú contextual
El menú contextual SHALL manejarse con ↑/↓ e Intro, cerrarse con Esc, con un clic fuera o al ejecutar una acción, devolver el foco al bloque o fila de origen y quedar entero dentro de la ventana.

#### Scenario: Cerrar con Esc
- **WHEN** el menú de la fila `AppData` está abierto y el usuario pulsa Esc
- **THEN** el menú se cierra y el foco vuelve a la fila `AppData`

#### Scenario: Copiar la ruta desde el menú
- **WHEN** el usuario elige «Copiar ruta» en el menú de `DerivedData`
- **THEN** el menú se cierra, la ruta queda en el portapapeles y aparece el aviso «Ruta copiada»

#### Scenario: Junto al borde de la ventana
- **WHEN** el usuario hace clic derecho en el último bloque de la derecha
- **THEN** el menú se abre hacia la izquierda y queda entero dentro de la ventana

### Requirement: Avisos de las acciones del menú
Si una acción del menú falla, el Explorador SHALL mostrar un aviso de error en el idioma activo a partir del código del rechazo: «ya no existe» MUST explicar que el elemento se ha movido o borrado desde fuera desde el análisis. Copiar con éxito MUST confirmarse con un aviso breve.

#### Scenario: Carpeta borrada desde fuera
- **WHEN** el usuario elige «Mostrar en Finder» en una carpeta que ya no existe en el disco
- **THEN** aparece un aviso de error que dice que ya no está en el disco

#### Scenario: Aviso en inglés
- **WHEN** el idioma activo es el inglés y el usuario copia una ruta
- **THEN** el aviso dice «Path copied»

## MODIFIED Requirements

### Requirement: Tarjeta de selección
El Explorador SHALL mostrar, en la columna junto al icicle y encima del panel con la lista de hijos, una tarjeta con el elemento seleccionado (en el icicle o en la lista): color de su tipo, nombre, ruta completa (recortada si no cabe, completa para el lector de pantalla), tamaño, porcentaje que supone del disco, nombre del tipo y, si es un fichero grande, la badge «Fichero» (RF-EXP-4 en su parte de selección). Para «Otros ficheros», MUST mostrar el nombre, el tamaño, el porcentaje y el tipo, y como ruta la de su carpeta.

#### Scenario: Raíz seleccionada en macOS
- **WHEN** la selección es `Macintosh HD` (776 GB de un disco de 995 GB)
- **THEN** la tarjeta muestra «Macintosh HD», «/», «776 GB» y «78,0 % del disco · Sistema»

#### Scenario: Fichero seleccionado
- **WHEN** la selección es `entrevista-completa.mov`
- **THEN** la tarjeta muestra la badge «Fichero», la ruta `/Users/jomalopez/Downloads/entrevista-completa.mov` y «1,2 % del disco · Multimedia»

#### Scenario: Ruta en Windows 11
- **WHEN** la selección es `AppData` de `C:\Users\ana`
- **THEN** la ruta mostrada es `C:\Users\ana\AppData`

#### Scenario: Selección desde la lista
- **WHEN** el usuario selecciona la fila `private` en el panel
- **THEN** la tarjeta muestra `private`, `/private` y su tamaño

### Requirement: Análisis cerrado o nodo inexistente
Las peticiones de resumen, vista, detalle, hijos, mostrar en el gestor de archivos y copiar la ruta SHALL rechazarse si el análisis ya no está abierto (cerrado, sustituido por otro o todavía en curso) o si el nodo no existe en su árbol. El motivo MUST comunicarse como un código, no como un texto en un idioma concreto, para que la interfaz lo explique en el idioma activo.

#### Scenario: Análisis cerrado
- **WHEN** se pide una vista de un análisis después de cerrarlo
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

#### Scenario: Análisis en curso
- **WHEN** se pide el resumen de un análisis que todavía no ha terminado
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

#### Scenario: Nodo inexistente
- **WHEN** se pide el detalle de un identificador mayor que el número de nodos del árbol
- **THEN** la petición se rechaza con el motivo «nodo inexistente»

#### Scenario: Copiar la ruta de un análisis cerrado
- **WHEN** se pide copiar la ruta de un nodo después de cerrar su análisis
- **THEN** la petición se rechaza con el motivo «análisis no abierto» y el portapapeles no cambia
