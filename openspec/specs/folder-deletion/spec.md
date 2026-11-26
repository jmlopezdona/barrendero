# folder-deletion Specification

## Purpose
Define cómo se eligen en el Explorador las carpetas y los ficheros grandes que se van a borrar, qué no se puede elegir y cuánto espacio se liberaría, antes de cualquier confirmación o borrado. Los changes siguientes del hito 2 ampliarán esta capacidad con el diálogo, el borrado, deshacer y vaciar la Papelera.

## Requirements

### Requirement: Marcar y desmarcar para borrar
El usuario SHALL poder marcar y desmarcar una carpeta o un fichero grande del análisis abierto desde su casilla en la lista, desde «Marcar para borrar» / «Quitar de «Para borrar»» en el menú contextual de su bloque o su fila, y con Espacio cuando es la selección del icicle o de la lista (RF-DEL-1). Las marcadas MUST conservarse al cambiar de foco mientras el análisis siga abierto.

#### Scenario: Marcar desde la casilla
- **WHEN** el foco es `Library` y el usuario activa la casilla de la fila `Caches` (29,4 GB)
- **THEN** `Caches` queda marcada y la barra «Para borrar» muestra «Caches · 29,4 GB»

#### Scenario: Marcar desde el menú de un bloque
- **WHEN** el usuario abre el menú contextual del bloque `DerivedData` y elige «Marcar para borrar»
- **THEN** `DerivedData` queda marcada y el menú se cierra

#### Scenario: Marcar con Espacio
- **WHEN** la selección es `Developer`, en el icicle o en la lista, y el usuario pulsa Espacio
- **THEN** `Developer` queda marcada; con otro Espacio queda desmarcada

#### Scenario: Desmarcar desde el menú
- **WHEN** `Caches` está marcada y el usuario abre su menú contextual
- **THEN** la primera entrada es «Quitar de «Para borrar»» y al elegirla `Caches` deja de estar marcada

#### Scenario: Las marcadas sobreviven a la navegación
- **WHEN** el usuario marca `Caches` dentro de `Library`, sube a `Macintosh HD` y vuelve a `Library`
- **THEN** `Caches` sigue marcada y la barra «Para borrar» la ha mostrado todo el tiempo

#### Scenario: Igual en Windows 11
- **WHEN** en `C:` el usuario pulsa `Shift+F10` sobre la fila `Temp` de `AppData\Local` y elige «Marcar para borrar»
- **THEN** `Temp` queda marcada, como en macOS

### Requirement: Marcar no borra
Marcar, desmarcar o quitar una marcada SHALL NOT mover ni borrar nada en el disco, y ninguna acción del Explorador MUST borrar sin pasar por la confirmación de RF-DEL-3. Hasta que exista esa confirmación, «Revisar y borrar…» MUST estar deshabilitado.

#### Scenario: Marcar y quitar
- **WHEN** el usuario marca `Developer` y `Caches` y después las quita del panel
- **THEN** ninguna carpeta ni fichero del disco se ha movido ni borrado

#### Scenario: Revisar y borrar deshabilitado
- **WHEN** hay dos carpetas marcadas y el usuario activa «Revisar y borrar…»
- **THEN** el botón está deshabilitado y no ocurre nada

### Requirement: Una carpeta marcada incluye lo que contiene
Marcar una carpeta SHALL desmarcar a sus descendientes marcados, para que nada se cuente dos veces (RF-DEL-1). Lo que está dentro de una carpeta marcada MUST mostrarse como marcado y MUST NOT poder marcarse ni desmarcarse por separado: su casilla aparece marcada y deshabilitada, «Marcar para borrar» aparece deshabilitado con el motivo «Ya incluida en una carpeta marcada» y Espacio no hace nada.

#### Scenario: Marcar la carpeta de una marcada
- **WHEN** `DerivedData` (41,2 GB) está marcada y el usuario marca `Developer` (78,7 GB), que la contiene
- **THEN** la barra muestra solo «Developer · 78,7 GB» y el total es 78,7 GB

#### Scenario: Dentro de una carpeta marcada
- **WHEN** `Developer` está marcada y el usuario entra en ella
- **THEN** las filas `DerivedData` y `CoreSimulator` tienen la casilla marcada y deshabilitada, y Espacio sobre ellas no cambia nada

#### Scenario: Desmarcar la carpeta
- **WHEN** `Developer` está marcada, incluye `DerivedData`, y el usuario desmarca `Developer`
- **THEN** ni `Developer` ni `DerivedData` quedan marcadas

### Requirement: Las protegidas no se pueden marcar
Un elemento que el backend informa como protegido SHALL NOT poder marcarse (RF-DEL-8): su casilla aparece deshabilitada junto al candado, «Marcar para borrar» aparece deshabilitado con el motivo «Protegida: no se puede borrar» y Espacio no hace nada. La UI MUST NOT decidir qué está protegido: usa la marca del backend.

#### Scenario: Carpeta del sistema en macOS
- **WHEN** el foco es `Macintosh HD` y el usuario intenta marcar `System` con su casilla, con el menú o con Espacio
- **THEN** `System` no queda marcada y la barra «Para borrar» sigue vacía

#### Scenario: Fichero protegido en Windows 11
- **WHEN** el foco es `C:` y el usuario abre el menú contextual de `pagefile.sys`
- **THEN** «Marcar para borrar» aparece deshabilitado con «Protegida: no se puede borrar»

#### Scenario: Carpeta estándar en sí
- **WHEN** el foco es la carpeta personal en macOS
- **THEN** la casilla de `Library` está deshabilitada y, dentro de `Library`, la de `Caches` está habilitada

### Requirement: «Otros ficheros» no se marca
La fila y el bloque «Otros ficheros» SHALL NOT poder marcarse, porque no son un elemento del disco sino la suma de los ficheros sueltos de su carpeta: la fila no lleva casilla (su hueco se conserva para alinear), «Marcar para borrar» aparece deshabilitado con el motivo «Ficheros sueltos: no se pueden marcar en bloque» y Espacio no hace nada.

#### Scenario: Fila de ficheros sueltos
- **WHEN** el foco es `Library` y la lista incluye «Otros ficheros» (9,3 GB)
- **THEN** la fila no tiene casilla y su tamaño y su barra siguen alineados con los de las demás filas

#### Scenario: Espacio sobre «Otros ficheros»
- **WHEN** la selección es el bloque «Otros ficheros» y el usuario pulsa Espacio
- **THEN** no se marca nada

### Requirement: Barra «Para borrar»
El Explorador SHALL mostrar siempre al pie de la pantalla, a todo el ancho, la barra «Para borrar» con el total marcado, un chip «<nombre> · <tamaño>» por marcada en el orden en que se marcaron, cada uno con un botón «Quitar <nombre>» que la desmarca, y «Revisar y borrar…» (RF-DEL-2). Sin marcadas, la barra MUST mostrar el total a cero y una ayuda para marcar en el sitio de los chips. Su alto MUST NOT cambiar al marcar o quitar, ni tapar la lista o el icicle.

#### Scenario: Dos marcadas
- **WHEN** están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la barra dice «Para borrar 108 GB» con los chips «Developer · 78,7 GB» y «Caches · 29,4 GB»

#### Scenario: Quitar una marcada
- **WHEN** el usuario activa «Quitar Caches» con el ratón, Intro o Espacio
- **THEN** `Caches` deja de estar marcada en la barra, en la lista y en el icicle, y el total pasa a 78,7 GB

#### Scenario: Sin marcadas
- **WHEN** no hay nada marcado
- **THEN** la barra dice «Para borrar 0 B», muestra la ayuda «Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio) para ver cuánto espacio recuperarías antes de borrar nada» y «Revisar y borrar…» está deshabilitado

#### Scenario: La lista no cambia de tamaño
- **WHEN** el foco es `Library`, no hay nada marcado y el usuario marca `Developer` y después la quita
- **THEN** la lista de hijos y la barra «Para borrar» tienen el mismo alto antes, durante y después

#### Scenario: Más chips de los que caben
- **WHEN** hay 17 marcadas y solo caben 5 chips en una línea
- **THEN** la barra muestra esos 5 chips y un botón «+12» (anunciado «Ver las 12 restantes»); al activarlo, la barra crece y muestra todos los chips en varias líneas con desplazamiento propio y el botón pasa a «Ver menos»

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y está marcada `Caches` (29.4 GB)
- **THEN** la barra dice «To delete 29.4 GB», el chip «Caches · 29.4 GB» y su botón se anuncia «Remove Caches»

### Requirement: Espacio libre tras borrar
Con algo marcado y la unidad en la lista del sistema, la barra de la unidad SHALL mostrar el segmento «Marcado» con el total marcado, el segmento «En uso» sin lo marcado y la línea «→ hasta <libre + marcado> libres al borrar lo marcado» (RF-EXP-5). Sin marcadas, el segmento «Marcado» MUST medir cero y la línea no se muestra.

#### Scenario: Macintosh HD con dos marcadas
- **WHEN** la unidad tiene 212,4 GB libres de 994,7 GB y están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la leyenda dice «Marcado 108 GB», la barra pinta 108 GB rayados tras «En uso» y se lee «→ hasta 321 GB libres al borrar lo marcado» (212,4 + 108,1 GB)

#### Scenario: Quitar la última marcada
- **WHEN** el usuario quita la única marcada
- **THEN** el segmento «Marcado» se encoge hasta cero con la animación de cambio de tamaño y la línea de «libre tras borrar» desaparece

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema
- **THEN** se puede marcar igual y la barra «Para borrar» muestra el total, aunque no haya barra de la unidad

### Requirement: Lo marcado se distingue sin depender del color
Los bloques del icicle marcados, y los que están dentro de uno marcado, SHALL dibujarse con un rayado diagonal del color de su tipo con `accent`; las filas marcadas, con la casilla marcada y el nombre tachado. El elemento accesible de un bloque o una fila marcados MUST anunciarlo («Caches, 29,4 GB, marcada»), y cada marca o desmarque MUST anunciarse por la región viva de la pantalla (RNF-7).

#### Scenario: Bloques dentro de una marcada
- **WHEN** `Developer` está marcada y el foco es `Library`
- **THEN** los bloques `Developer`, `DerivedData` y `CoreSimulator` están rayados y `Application Support` no

#### Scenario: Lector de pantalla
- **WHEN** el usuario marca `Caches` con Espacio desde el icicle
- **THEN** se anuncia que `Caches` está marcada para borrar y el total, y al volver al bloque se anuncia «Caches, 29,4 GB, marcada»

### Requirement: Borrar elementos del análisis abierto
Dado un análisis abierto, una lista de nodos y un modo, el sistema SHALL borrar esos elementos del disco y devolver un informe con el resultado de cada uno (RF-DEL-3). El modo MUST indicarse siempre en la petición, sin valor por defecto en el backend: «mover a la Papelera» o «eliminar definitivamente». La ruta de cada nodo MUST resolverse en el backend a partir del árbol; la interfaz nunca envía rutas.

#### Scenario: Mover a la Papelera en macOS
- **WHEN** se pide mover a la Papelera un nodo `DerivedData` de un análisis de una carpeta temporal en macOS
- **THEN** la carpeta ya no está en su sitio, está en la Papelera de ese volumen y el informe la da como borrada con su tamaño

#### Scenario: Mover a la Papelera de reciclaje en Windows 11
- **WHEN** se pide mover a la Papelera un nodo `Temp` de un análisis de una carpeta temporal en `C:`
- **THEN** la carpeta ya no está en su sitio, está en la Papelera de reciclaje y el informe la da como borrada con su tamaño

#### Scenario: Eliminar definitivamente
- **WHEN** se pide eliminar definitivamente una carpeta y un fichero grande de un análisis de una carpeta temporal
- **THEN** los dos desaparecen del disco sin pasar por la Papelera y el informe da los dos como borrados

#### Scenario: Petición sin elementos
- **WHEN** se pide borrar una lista vacía de nodos
- **THEN** la petición se rechaza sin tocar el disco

### Requirement: La Papelera nunca borra definitivamente
En el modo «mover a la Papelera», el sistema MUST NOT borrar definitivamente ningún fichero. Si el volumen de un elemento no tiene Papelera (o el sistema la tiene desactivada para esa unidad), ese elemento SHALL fallar con el motivo «sin Papelera» sin tocarlo, y los demás elementos de la petición siguen su curso.

#### Scenario: Unidad sin Papelera
- **WHEN** se pide mover a la Papelera un elemento de una unidad que no tiene Papelera (por ejemplo, un USB en Windows 11)
- **THEN** el elemento sigue en el disco y el informe lo da como fallido con el motivo «sin Papelera»

#### Scenario: El resto sigue
- **WHEN** en la misma petición hay un elemento sin Papelera y otro que sí la tiene
- **THEN** el segundo se mueve a la Papelera y el primero queda intacto

### Requirement: Comprobación de toda la petición antes de borrar
Antes de tocar el disco, el sistema SHALL comprobar todos los elementos de la petición y MUST rechazarla entera, sin borrar nada, si alguno no existe en el árbol, es la raíz analizada, está protegido (según la marca del árbol o la guarda del backend sobre su ruta real, RF-PRT-2) o tiene un nombre que no se pudo leer sin pérdida. El rechazo indica el código del motivo y el nodo.

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** se pide borrar `C:\Program Files\Steam` junto con `C:\Users\ana\AppData\Local\Temp`, aunque la interfaz no hubiera permitido marcar el primero
- **THEN** la petición se rechaza indicando que `Steam` está protegido y ninguno de los dos se toca

#### Scenario: Protegida a través de un enlace
- **WHEN** dentro de la carpeta temporal analizada hay un enlace simbólico a una carpeta que las reglas de prueba protegen y se pide borrar una carpeta a la que se llega por ese enlace
- **THEN** la petición se rechaza por la ruta real protegida y nada se toca

#### Scenario: La raíz analizada
- **WHEN** se pide borrar la raíz del análisis
- **THEN** la petición se rechaza porque la raíz está protegida

#### Scenario: Nodo inexistente o ya borrado
- **WHEN** se pide borrar un nodo que no está en el árbol o que ya se borró antes
- **THEN** la petición se rechaza con «el nodo no existe» y nada se toca

#### Scenario: Nombre ilegible
- **WHEN** se pide borrar un nodo cuyo nombre, o el de una de sus carpetas, no era Unicode válido y se guardó con caracteres de sustitución
- **THEN** la petición se rechaza con su código propio y nada se toca

### Requirement: Guarda justo antes de cada elemento
Además de la comprobación previa, el sistema SHALL volver a pasar la guarda de rutas protegidas sobre cada elemento inmediatamente antes de borrarlo, y MUST NOT borrar un elemento que la guarda rechace.

#### Scenario: Ruta convertida en enlace tras comprobar
- **WHEN** entre la comprobación previa y el borrado, la carpeta de un elemento se sustituye por un enlace a una carpeta protegida (simulado en una prueba)
- **THEN** ese elemento no se borra y el informe lo da como fallido por protegido

### Requirement: Peticiones que se solapan
Si un elemento de la petición está dentro de otro de la misma petición, el sistema SHALL borrar solo el de fuera y MUST NOT contar dos veces lo de dentro ni en el disco ni en el informe.

#### Scenario: Carpeta y su subcarpeta
- **WHEN** se pide borrar `Developer` (78,7 GB) y `Developer/Xcode/DerivedData` (41,2 GB)
- **THEN** solo se borra `Developer` y el informe suma 78,7 GB

### Requirement: Borrado definitivo sin salirse del elemento
Al eliminar definitivamente una carpeta, el sistema MUST NOT seguir enlaces simbólicos ni *junctions* (borra el enlace, no su destino) y MUST NOT entrar en otro volumen montado dentro de ella: lo deja intacto y lo informa como no borrado. En Windows 11, un fichero de solo lectura dentro de lo confirmado SHALL borrarse igualmente.

#### Scenario: Enlace a una carpeta de fuera
- **WHEN** se elimina definitivamente una carpeta temporal que contiene un enlace simbólico a otra carpeta temporal con ficheros
- **THEN** desaparecen la carpeta y el enlace, y la carpeta de destino conserva todos sus ficheros

#### Scenario: Junction en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal que contiene una *junction* a otra carpeta temporal
- **THEN** desaparece la *junction* y el destino queda intacto

#### Scenario: Fichero de solo lectura en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal que contiene un fichero con el atributo de solo lectura (como los de `.git/objects`)
- **THEN** la carpeta desaparece entera

### Requirement: Restar sin reanalizar
Tras borrar un elemento, el sistema SHALL quitarlo del árbol y restar su tamaño, sus ficheros y sus carpetas a todos sus antepasados sin volver a analizar el disco (RF-DEL-4), y MUST mantener los hijos de cada carpeta ordenados de mayor a menor. La versión del árbol MUST subir, y el informe indica la nueva.

#### Scenario: Antepasados actualizados
- **WHEN** se borra `Caches` (29,4 GB) dentro de `Library` (201 GB)
- **THEN** la vista de `Library` mide 171,6 GB, ya no incluye `Caches` y el resumen del análisis ha bajado 29,4 GB, sin un análisis nuevo

#### Scenario: Cambia el orden entre hermanos
- **WHEN** `Library` era el hijo mayor de la carpeta personal y, tras borrar dentro de ella, pasa a ser más pequeña que `Movies`
- **THEN** los hijos de la carpeta personal salen con `Movies` antes que `Library`

#### Scenario: Vistas antiguas
- **WHEN** tras un borrado se piden la vista, los hijos o el detalle
- **THEN** llevan la versión nueva del árbol y pedir el nodo borrado se rechaza con «el nodo no existe»

#### Scenario: Igual tras cualquier secuencia de borrados
- **WHEN** en árboles aleatorios se borran nodos aleatorios uno tras otro
- **THEN** cada carpeta sigue sumando exactamente sus ficheros sueltos más sus hijos y los hijos siguen de mayor a menor

### Requirement: Elemento que ya no estaba
Si al ir a borrar un elemento su ruta ya no existe en el disco, el sistema SHALL quitarlo del árbol y restarlo como si se hubiera borrado, e indicarlo en el informe como «ya no estaba», sin contarlo como liberado.

#### Scenario: Borrado desde fuera
- **WHEN** una carpeta del análisis se borra desde el gestor de archivos y después se pide borrarla desde Barrendero
- **THEN** el informe la da como «ya no estaba», el árbol deja de incluirla y no cuenta como espacio liberado

#### Scenario: Cambió de tipo
- **WHEN** el elemento era una carpeta en el análisis y ahora en esa ruta hay un fichero (o al revés)
- **THEN** no se toca y el informe lo da como fallido porque ha cambiado desde el análisis

### Requirement: Fallos parciales
Si un elemento no se puede borrar entero (fichero en uso, sin permiso, otro volumen dentro), el sistema SHALL informar de qué no se borró, con el número de errores y los primeros con su ruta y su código, y MUST recalcular el árbol solo con lo realmente borrado (RF-DEL-7): vuelve a analizar únicamente lo que queda de ese elemento y lo sustituye en el árbol.

#### Scenario: Fichero en uso en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal de 3 ficheros de 1 MB con uno abierto por otro proceso sin permiso de borrado
- **THEN** el informe la da como parcial, con 2 MB liberados, 1 MB que queda y un error «en uso» con la ruta del fichero, y la carpeta mide 1 MB en el árbol

#### Scenario: Sin permiso en macOS
- **WHEN** se elimina definitivamente una carpeta temporal con una subcarpeta sin permiso de escritura que contiene ficheros
- **THEN** el informe la da como parcial con un error «sin permiso», y en el árbol la carpeta conserva solo esa subcarpeta con su tamaño real

#### Scenario: No se pudo borrar nada
- **WHEN** ningún fichero de un elemento se pudo borrar
- **THEN** el informe lo da como fallido con su motivo y el árbol no cambia para ese elemento

### Requirement: Bytes movidos a la Papelera por unidad
El sistema SHALL acumular, por unidad y mientras la app esté abierta, el tamaño de lo que Barrendero ha movido a su Papelera, para que la barra de la unidad pueda mostrarlo como «En Papelera», separado del espacio libre (RF-DEL-9). Lo eliminado definitivamente MUST NOT sumarse.

#### Scenario: Dos borrados a la Papelera
- **WHEN** en la misma unidad se mueven a la Papelera 108 GB y después 6,8 GB
- **THEN** el informe del segundo borrado y el resumen del análisis indican 114,8 GB en Papelera para esa unidad

#### Scenario: Definitivo no cuenta
- **WHEN** se eliminan definitivamente 20 GB
- **THEN** los bytes en Papelera de la unidad no cambian

#### Scenario: Un análisis nuevo de la misma unidad
- **WHEN** tras mover 108 GB a la Papelera el usuario vuelve a analizar la unidad
- **THEN** el resumen del análisis nuevo sigue indicando 108 GB en Papelera

### Requirement: Un borrado a la vez y avance
El sistema SHALL ejecutar como mucho un borrado a la vez y MUST rechazar otro mientras tanto con su código. Durante el borrado SHALL notificar el avance tras cada elemento (elementos hechos de los totales y bytes tratados), y las vistas, los hijos y el detalle del análisis MUST seguir respondiendo con el árbol anterior hasta que el borrado termine.

#### Scenario: Segundo borrado a la vez
- **WHEN** se pide un borrado mientras otro sigue en curso
- **THEN** el segundo se rechaza con «ya hay un borrado en curso» y no toca el disco

#### Scenario: Avance
- **WHEN** se borran tres elementos
- **THEN** llegan tres avisos de avance, con 1, 2 y 3 de 3 elementos, antes del informe

#### Scenario: Navegar mientras se borra
- **WHEN** mientras se borra una carpeta grande se pide una vista
- **THEN** la vista llega sin esperar al borrado, con la versión anterior del árbol

#### Scenario: Análisis cerrado durante el borrado
- **WHEN** el análisis se cierra mientras se borra
- **THEN** el borrado termina, el informe se entrega y los bytes en Papelera se acumulan, aunque ya no haya árbol que actualizar

### Requirement: Demostración del borrado desde la CLI
La CLI de depuración SHALL poder demostrar el borrado en los dos modos sobre un árbol que ella misma crea en un directorio temporal, con el mismo código que la app y un fallo parcial provocado, e imprimir el informe y el árbol antes y después. MUST NOT borrar nada fuera de ese directorio.

#### Scenario: Demostración en la Papelera
- **WHEN** se ejecuta la demostración en modo Papelera
- **THEN** imprime el informe, los tamaños antes y después, y la carpeta movida aparece en la Papelera del sistema con un nombre que empieza por `barrendero-demo`
