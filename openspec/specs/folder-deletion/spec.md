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
Marcar, desmarcar o quitar una marcada SHALL NOT mover ni borrar nada en el disco, y ninguna acción del Explorador MUST borrar sin pasar por la confirmación de RF-DEL-3. «Revisar y borrar…» y sus atajos MUST limitarse a abrir esa confirmación.

#### Scenario: Marcar y quitar
- **WHEN** el usuario marca `Developer` y `Caches` y después las quita del panel
- **THEN** ninguna carpeta ni fichero del disco se ha movido ni borrado

#### Scenario: Revisar y borrar deshabilitado
- **WHEN** no hay nada marcado y el usuario activa «Revisar y borrar…»
- **THEN** el botón está deshabilitado y no ocurre nada

#### Scenario: Revisar y borrar solo abre la confirmación
- **WHEN** hay dos carpetas marcadas y el usuario activa «Revisar y borrar…»
- **THEN** se abre el diálogo de confirmación y no se ha pedido ningún borrado al backend

#### Scenario: Cancelar la confirmación
- **WHEN** el usuario abre la confirmación y la cierra con «Cancelar» o Esc
- **THEN** no se ha pedido ningún borrado al backend y las dos carpetas siguen marcadas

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
El Explorador SHALL mostrar siempre al pie, a todo el ancho, la barra «Para borrar» con el total marcado, un chip «<nombre> · <tamaño>» por marcada en orden de marcado, con un botón «Quitar <nombre>», y «Revisar y borrar…», habilitado con algo marcado (RF-DEL-2). Sin marcadas MUST mostrar el total a cero, una ayuda para marcar en el sitio de los chips y el botón deshabilitado. Su alto MUST NOT cambiar al marcar o quitar, ni tapar la lista o el icicle.

#### Scenario: Dos marcadas
- **WHEN** están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la barra dice «Para borrar 108 GB» con los chips «Developer · 78,7 GB» y «Caches · 29,4 GB» y «Revisar y borrar…» está habilitado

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
Con algo marcado y la unidad en la lista del sistema, la barra de la unidad SHALL mostrar el segmento «Marcado» con el total marcado, el segmento «En uso» sin lo marcado ni lo que hay en la Papelera y la línea «→ hasta <libre + marcado> libres al borrar lo marcado» (RF-EXP-5). Si hay bytes en la Papelera (los de «En Papelera»), la línea MUST sumarlos y terminar en «… y vaciar la Papelera». Sin marcadas, el segmento «Marcado» MUST medir cero y la línea no se muestra.

#### Scenario: Macintosh HD con dos marcadas
- **WHEN** la unidad tiene 212,4 GB libres de 994,7 GB, nada en la Papelera y están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la leyenda dice «Marcado 108 GB», la barra pinta 108 GB rayados tras «En uso» y se lee «→ hasta 321 GB libres al borrar lo marcado» (212,4 + 108,1 GB)

#### Scenario: Con bytes en la Papelera
- **WHEN** la unidad tiene 212,4 GB libres, su Papelera tiene 6,8 GB (ya estaban antes de abrir Barrendero) y están marcados 108,1 GB
- **THEN** se lee «→ hasta 327 GB libres al borrar lo marcado y vaciar la Papelera»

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
En el modo «mover a la Papelera», el sistema MUST NOT borrar definitivamente ningún fichero. Si el volumen de un elemento no tiene Papelera (o la tiene desactivada), ese elemento SHALL fallar con el motivo «sin Papelera» sin tocarlo, y los demás elementos de la petición siguen su curso. En Windows 11, un elemento cuyo nombre termina en punto o en espacio SHALL fallar también con el motivo «sin Papelera» sin tocar nada.

#### Scenario: Unidad sin Papelera
- **WHEN** se pide mover a la Papelera un elemento de una unidad que no tiene Papelera (por ejemplo, un USB en Windows 11)
- **THEN** el elemento sigue en el disco y el informe lo da como fallido con el motivo «sin Papelera»

#### Scenario: El resto sigue
- **WHEN** en la misma petición hay un elemento sin Papelera y otro que sí la tiene
- **THEN** el segundo se mueve a la Papelera y el primero queda intacto

#### Scenario: Nombre acabado en punto en Windows 11
- **WHEN** en una carpeta temporal hay `cache.` y `cache` y se pide mover a la Papelera `cache.`
- **THEN** las dos siguen en el disco sin cambios y el informe da `cache.` como fallido con el motivo «sin Papelera»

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
Además de la comprobación previa, el sistema SHALL volver a pasar la guarda de rutas protegidas sobre cada elemento justo antes de borrarlo y MUST NOT borrar uno que la guarda rechace. El sistema MUST comprobar, abriéndolo sin seguir enlaces, que el objeto está en la ubicación real que se comprobó en el plan; si no (una carpeta de encima es ahora un enlace o una *junction*), MUST NOT tocarlo y SHALL fallar con «ha cambiado». En el modo Papelera SHALL pasar a la Papelera esa ubicación real.

#### Scenario: Ruta convertida en enlace tras comprobar
- **WHEN** entre la comprobación previa y el borrado, la carpeta de un elemento se sustituye por un enlace a una carpeta protegida (simulado en una prueba)
- **THEN** ese elemento no se borra y el informe lo da como fallido por protegido

#### Scenario: Carpeta de encima convertida en enlace tras comprobar
- **WHEN** entre la comprobación previa y el borrado definitivo de `a/b/cache`, la carpeta `a/b` se sustituye por un enlace a otra carpeta temporal que también contiene `cache` (simulado en una prueba)
- **THEN** no se borra nada en ninguna de las dos carpetas y el informe da el elemento como fallido con el motivo «ha cambiado»

#### Scenario: Lo mismo en modo Papelera
- **WHEN** entre la comprobación previa y el movimiento a la Papelera, una carpeta de encima del elemento se sustituye por un enlace a otra carpeta temporal (simulado en una prueba)
- **THEN** nada se mueve a la Papelera y el informe da el elemento como fallido con el motivo «ha cambiado»

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** se pide borrar definitivamente un nodo cuya ruta real, una vez abierto, es una carpeta que las reglas de prueba protegen
- **THEN** el elemento no se borra y el informe lo da como fallido por protegido

### Requirement: Peticiones que se solapan
Si un elemento de la petición está dentro de otro de la misma petición, el sistema SHALL borrar solo el de fuera y MUST NOT contar dos veces lo de dentro ni en el disco ni en el informe.

#### Scenario: Carpeta y su subcarpeta
- **WHEN** se pide borrar `Developer` (78,7 GB) y `Developer/Xcode/DerivedData` (41,2 GB)
- **THEN** solo se borra `Developer` y el informe suma 78,7 GB

### Requirement: Borrado definitivo sin salirse del elemento
Al eliminar definitivamente una carpeta, el sistema MUST NOT seguir enlaces simbólicos ni *junctions* (borra el enlace, no su destino), tampoco los que aparezcan mientras borra, y MUST NOT entrar en otro volumen montado dentro: lo deja intacto y lo informa como no borrado. En Windows 11, un fichero de solo lectura dentro de lo confirmado SHALL borrarse igualmente, y un nombre acabado en punto o en espacio SHALL borrarse sin confundirlo con otro parecido.

#### Scenario: Enlace a una carpeta de fuera
- **WHEN** se elimina definitivamente una carpeta temporal que contiene un enlace simbólico a otra carpeta temporal con ficheros
- **THEN** desaparecen la carpeta y el enlace, y la carpeta de destino conserva todos sus ficheros

#### Scenario: Junction en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal que contiene una *junction* a otra carpeta temporal
- **THEN** desaparece la *junction* y el destino queda intacto

#### Scenario: Subcarpeta convertida en enlace durante el borrado en macOS
- **WHEN** se elimina definitivamente una carpeta temporal y, después de listarla y antes de entrar en su subcarpeta `pkg`, `pkg` se sustituye por un enlace simbólico a otra carpeta temporal con ficheros (simulado en una prueba)
- **THEN** la carpeta de destino conserva todos sus ficheros, y el enlace se borra o queda informado como no borrado

#### Scenario: Subcarpeta convertida en junction durante el borrado en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal y, después de listarla y antes de entrar en su subcarpeta `pkg`, `pkg` se sustituye por una *junction* a otra carpeta temporal con ficheros (simulado en una prueba)
- **THEN** la carpeta de destino conserva todos sus ficheros, y la *junction* se borra o queda informada como no borrada

#### Scenario: Fichero de solo lectura en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal que contiene un fichero con el atributo de solo lectura (como los de `.git/objects`)
- **THEN** la carpeta desaparece entera

#### Scenario: Nombre acabado en punto en Windows 11
- **WHEN** en una carpeta temporal hay `cache.` y `cache` y se elimina definitivamente `cache.`
- **THEN** desaparece `cache.` y `cache` sigue intacta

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
El sistema SHALL acumular, por unidad y mientras la app esté abierta, el tamaño de lo que Barrendero ha movido a su Papelera, para que la barra de la unidad pueda mostrarlo como «En Papelera», separado del espacio libre (RF-DEL-9). Lo eliminado definitivamente MUST NOT sumarse, lo restaurado al deshacer MUST restarse y vaciar la Papelera de la unidad MUST ponerlo a cero, o dejar solo lo que siga en ella si no se vació entera.

#### Scenario: Dos borrados a la Papelera
- **WHEN** en la misma unidad se mueven a la Papelera 108 GB y después 6,8 GB
- **THEN** el informe del segundo borrado y el resumen del análisis indican 114,8 GB en Papelera para esa unidad

#### Scenario: Definitivo no cuenta
- **WHEN** se eliminan definitivamente 20 GB
- **THEN** los bytes en Papelera de la unidad no cambian

#### Scenario: Un análisis nuevo de la misma unidad
- **WHEN** tras mover 108 GB a la Papelera el usuario vuelve a analizar la unidad
- **THEN** el resumen del análisis nuevo sigue indicando 108 GB en Papelera

#### Scenario: Deshacer resta
- **WHEN** tras mover 108 GB a la Papelera el usuario lo deshace entero
- **THEN** el resumen del análisis indica 0 B en Papelera para esa unidad

#### Scenario: Vaciar pone a cero
- **WHEN** tras mover 108 GB a la Papelera el usuario vacía la Papelera de esa unidad sin fallos
- **THEN** el resumen del análisis indica 0 B en Papelera para esa unidad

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

### Requirement: Diálogo de confirmación del borrado
«Revisar y borrar…» SHALL abrir un diálogo modal «Borrar N elementos · <total>» con la ruta completa y el tamaño de cada marcada y la elección del modo: «Mover a la Papelera» (preseleccionado) o «Eliminar definitivamente» (con aspecto de peligro) (RF-DEL-3). El botón principal MUST decir la acción del modo elegido. Al abrirse, el foco MUST ir al propio diálogo, sin ningún botón enfocado, para que Intro no confirme nada; la X y «Cancelar» lo cierran sin borrar, como Esc.

#### Scenario: Abrir la confirmación en macOS
- **WHEN** están marcadas `Developer` y `Caches` de `~/Library` y el usuario activa «Revisar y borrar…»
- **THEN** el diálogo dice «Borrar 2 elementos · 108 GB», lista `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB), «Mover a la Papelera» está elegido, el botón principal dice «Mover a la Papelera», el foco está en el diálogo y ningún botón está resaltado

#### Scenario: Intro al abrir
- **WHEN** el usuario abre la confirmación con ⌘⌫ (macOS) o Supr (Windows) y pulsa Intro a continuación
- **THEN** no se borra nada y el diálogo sigue abierto

#### Scenario: Cerrar con la X
- **WHEN** el usuario activa la X de la confirmación
- **THEN** el diálogo se cierra sin pedir nada al backend, las marcadas siguen igual y el foco vuelve a «Revisar y borrar…»

#### Scenario: Elegir el borrado definitivo
- **WHEN** el usuario elige «Eliminar definitivamente»
- **THEN** la opción y el botón principal se pintan como peligro y el botón dice «Eliminar definitivamente»

#### Scenario: Windows 11
- **WHEN** en `C:` el usuario abre la confirmación con `Temp` de `AppData\Local` marcada
- **THEN** la ruta se lee `C:\Users\<usuario>\AppData\Local\Temp`, la opción dice «Mover a la Papelera de reciclaje» y ningún botón está resaltado al abrir

#### Scenario: Muchas marcadas
- **WHEN** hay 17 marcadas
- **THEN** la lista de rutas tiene alto máximo y desplazamiento propio, y el título, la X y los botones siguen visibles

#### Scenario: Confirmar
- **WHEN** el usuario confirma con la Papelera elegida
- **THEN** se pide al backend borrar exactamente los nodos marcados, en modo Papelera

#### Scenario: Descripción de las opciones
- **WHEN** se abre la confirmación en macOS
- **THEN** la opción de la Papelera dice «Se puede deshacer. Sigue ocupando espacio hasta que vacíes la Papelera.» y la definitiva «Libera el espacio al momento. No se puede deshacer.»
### Requirement: Atajo para revisar y borrar
Con algo marcado y ningún diálogo ni menú abierto, ⌘⌫ en macOS y Supr en Windows 11 SHALL abrir la confirmación con la Papelera preseleccionada, igual que «Revisar y borrar…». Sin marcadas, el atajo MUST NOT hacer nada, y nunca borra sin confirmar.

#### Scenario: ⌘⌫ en macOS
- **WHEN** hay algo marcado y el usuario pulsa ⌘⌫ en el Explorador
- **THEN** se abre la confirmación y no se ha pedido ningún borrado al backend

#### Scenario: Supr en Windows 11
- **WHEN** hay algo marcado y el usuario pulsa Supr en el Explorador
- **THEN** se abre la confirmación, como en macOS

#### Scenario: Sin marcadas
- **WHEN** no hay nada marcado y el usuario pulsa el atajo
- **THEN** no ocurre nada

### Requirement: Estado borrando
Mientras el backend borra, el diálogo SHALL mostrar una barra de progreso con los elementos hechos de los totales y los bytes tratados, anunciada al lector de pantalla. El diálogo MUST NOT cerrarse con Esc ni con ningún botón hasta que termine, y la pantalla de detrás sigue inerte.

#### Scenario: Avance
- **WHEN** se borran 3 elementos y el backend avisa de que lleva 1 de 3
- **THEN** el diálogo muestra «Borrando 1 de 3…» con la barra en un tercio y los bytes tratados

#### Scenario: Esc mientras se borra
- **WHEN** el usuario pulsa Esc mientras se borra
- **THEN** el diálogo sigue abierto y el borrado continúa

### Requirement: Aviso tras borrar sin fallos
Si todos los elementos se borraron (o ya no estaban), el diálogo SHALL cerrarse y un toast de éxito MUST indicar el modo y lo liberado: «Movido a la Papelera: <bytes>» con «Seguirá ocupando espacio hasta que vacíes la Papelera», o «Eliminado definitivamente: <bytes>» con «Ahora tienes <libre> libres». El foco MUST volver a un elemento de la pantalla que siga existiendo. El de la Papelera ofrece «Deshacer» y «Vaciar Papelera…» según sus requisitos; el definitivo se cierra solo.

#### Scenario: Papelera en macOS
- **WHEN** se mueven a la Papelera `Developer` y `Caches` (108 GB) sin fallos
- **THEN** el diálogo se cierra y el toast dice «Movido a la Papelera: 108 GB» y «Seguirá ocupando espacio hasta que vacíes la Papelera», con «Deshacer» y «Vaciar Papelera…»

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB y la unidad pasa a tener 321 GB libres
- **THEN** el toast dice «Eliminado definitivamente: 108 GB» y «Ahora tienes 321 GB libres»

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera en `C:`
- **THEN** el toast dice «Movido a la Papelera de reciclaje: 28,1 GB»

### Requirement: Resultado de un borrado con fallos
Si algún elemento se borró en parte o no se borró, el diálogo SHALL pasar a mostrar el resultado: lo liberado, cada elemento borrado en parte con lo liberado, lo que queda, el número de errores y los primeros con su ruta y su motivo, y cada elemento no borrado con su motivo (RF-DEL-7). El resultado MUST anunciarse como alerta y cerrarse con «Cerrar», que es su botón principal, con la X o con Esc. Al pasar al resultado, el foco MUST ir al propio diálogo, sin ningún botón resaltado.

#### Scenario: Borrado parcial
- **WHEN** se elimina definitivamente una carpeta de 3 GB y queda 1 GB por un fichero en uso
- **THEN** el resultado dice que se liberaron 2 GB, que en la carpeta queda 1 GB y muestra el error «En uso por otra app» con la ruta del fichero, con «Cerrar» como botón principal

#### Scenario: Elemento no borrado
- **WHEN** un elemento falla entero por falta de permiso y los demás se borran
- **THEN** el resultado lista los borrados, y ese elemento con «Sin permiso»

#### Scenario: Muchos errores
- **WHEN** un elemento borrado en parte tiene 140 errores
- **THEN** el resultado muestra los primeros que da el backend y «y 120 más»

#### Scenario: Cerrar el resultado con la X
- **WHEN** el usuario activa la X en el resultado
- **THEN** el diálogo se cierra como con «Cerrar» y el foco vuelve a un elemento de la pantalla que siga existiendo
### Requirement: Eliminar definitivamente lo que no cabe en la Papelera
Si en modo Papelera algún elemento falla por no tener Papelera, el resultado SHALL ofrecer «Eliminar definitivamente…», que vuelve a la confirmación solo con esos elementos y con «Eliminar definitivamente» preseleccionado. El sistema MUST NOT eliminar nada definitivamente sin esa nueva confirmación.

#### Scenario: USB sin Papelera
- **WHEN** se mueven a la Papelera dos carpetas y una, de una unidad sin Papelera, falla con «sin Papelera»
- **THEN** el resultado dice que esa carpeta no se movió porque la unidad no tiene Papelera y ofrece «Eliminar definitivamente…»

#### Scenario: Aceptar la oferta
- **WHEN** el usuario activa «Eliminar definitivamente…»
- **THEN** la confirmación muestra solo esa carpeta con «Eliminar definitivamente» elegido, y nada se borra hasta que la confirma

#### Scenario: Windows 11
- **WHEN** en Windows 11 un elemento falla porque la Papelera de reciclaje está desactivada en su unidad
- **THEN** el resultado lo explica con «Papelera de reciclaje» y ofrece lo mismo

### Requirement: Petición rechazada por el backend
Si el backend rechaza la petición entera (una protegida, un nodo que ya no existe, el análisis cerrado u otro borrado en curso), la UI SHALL mostrar el motivo en el diálogo, MUST NOT dar nada por borrado ni cambiar el carrito, y el árbol mostrado sigue igual. El diálogo se cierra con «Cerrar», que es su botón principal, con la X o con Esc.

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** la petición incluye un nodo que el backend considera protegido, aunque la UI lo dejara marcar
- **THEN** el diálogo dice que no se ha borrado nada porque `<nombre>` está protegida, con «Cerrar» como botón principal, el carrito no cambia y ningún elemento se ha movido ni borrado

#### Scenario: Análisis cerrado
- **WHEN** el backend responde que no hay análisis abierto
- **THEN** el diálogo lo dice y ofrece «Volver a Unidades» como secundario y «Cerrar» como principal, sin borrar nada
### Requirement: Carrito tras borrar
Tras un borrado, SHALL salir del carrito todo lo borrado entero, en parte o que ya no estaba, y MUST quedarse marcado lo que no se borró, para poder reintentarlo.

#### Scenario: Un fallo entre tres
- **WHEN** se borran `Developer`, `Caches` y `Docker` y `Docker` falla entero
- **THEN** la barra «Para borrar» muestra solo `Docker`

#### Scenario: Sin fallos
- **WHEN** todo se borra
- **THEN** la barra «Para borrar» queda vacía, con «0 B» y la ayuda para marcar

### Requirement: Recálculo tras borrar
Tras un borrado que cambia el árbol, la UI SHALL mostrar los tamaños que da el backend sin reanalizar el disco, animando el icicle y las barras hacia los nuevos tamaños (sin animación con «reducir movimiento»), y MUST volver a leer el espacio de la unidad del sistema (RF-DEL-4).

#### Scenario: Antepasados más pequeños
- **WHEN** el foco es `Library` (201 GB) y se borran `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** `Library` pasa a 92,4 GB en el icicle y en la tarjeta, los bloques borrados desaparecen y los demás se recolocan con la animación de cambio de tamaño

#### Scenario: Espacio de la unidad
- **WHEN** se eliminan definitivamente 108 GB
- **THEN** la barra de la unidad muestra el espacio libre que da el sistema tras el borrado

#### Scenario: Reducir movimiento
- **WHEN** el sistema pide reducir el movimiento
- **THEN** la vista nueva aparece sin animación

### Requirement: Saltar al antepasado que sigue existiendo
Si tras un borrado el foco o la selección ya no existen, SHALL pasar al antepasado más cercano que siga existiendo (RF-DEL-5), y el cambio de foco MUST anunciarse como cualquier otro.

#### Scenario: Se borra el foco
- **WHEN** el foco es `DerivedData`, dentro de `Developer`, y se borra `Developer`
- **THEN** el foco pasa a `Library` y se anuncia «Mostrando Library»

#### Scenario: Se borra la selección
- **WHEN** el foco es `Library`, la selección es `Caches` y se borra `Caches`
- **THEN** el foco sigue en `Library` y la selección pasa a `Library`

#### Scenario: Borrado parcial del foco
- **WHEN** el foco es `Developer` y se borra en parte
- **THEN** el foco sigue en `Developer`, con lo que queda dentro

### Requirement: Textos del borrado en los dos idiomas
Todos los textos del diálogo, del avance, del resultado, del aviso, de deshacer y de vaciar la Papelera SHALL existir en español y en inglés, con «Papelera» / «Papelera de reciclaje» según el SO, y los motivos de fallo, también los de deshacer y vaciar, MUST traducirse desde los códigos del backend.

#### Scenario: Confirmación en inglés
- **WHEN** el idioma es el inglés en macOS y se abre la confirmación con dos marcadas de 108 GB
- **THEN** el título dice «Delete 2 items · 108 GB» y las opciones «Move to Trash» y «Delete permanently»

#### Scenario: Motivo en inglés
- **WHEN** el idioma es el inglés y un elemento falla con el código «en uso»
- **THEN** el resultado dice «In use by another app»

#### Scenario: Deshacer en inglés
- **WHEN** el idioma es el inglés y se deshace un borrado de 108 GB sin fallos
- **THEN** el aviso ofrecía «Undo» y pasa a «Restored from the Trash: 108 GB»

#### Scenario: Vaciar en inglés
- **WHEN** el idioma es el inglés en macOS y se abre la confirmación de vaciar la Papelera de `Macintosh HD`
- **THEN** el título dice «Empty the Trash on Macintosh HD?» y el botón «Empty Trash»

### Requirement: Registro para deshacer el último borrado a la Papelera
Tras un borrado en modo Papelera, el sistema SHALL guardar, para el análisis abierto, dónde quedó en la Papelera cada elemento movido entero, e indicar en el informe un identificador para deshacerlo (RF-DEL-6). Si algún elemento movido no tiene ubicación conocida en la Papelera, o el borrado fue definitivo, el informe MUST indicar que no se puede deshacer. Solo se guarda el último borrado.

#### Scenario: Borrado a la Papelera que se puede deshacer
- **WHEN** se mueven a la Papelera `Developer` y `Caches` sin fallos
- **THEN** el informe trae un identificador para deshacer

#### Scenario: Borrado definitivo
- **WHEN** se eliminan definitivamente 20 GB
- **THEN** el informe indica que no se puede deshacer

#### Scenario: Ubicación desconocida
- **WHEN** el sistema no dice dónde quedó en la Papelera uno de los elementos movidos
- **THEN** el informe indica que no se puede deshacer y nada se restaura después

#### Scenario: Petición rechazada por una ruta protegida
- **WHEN** se pide mover a la Papelera un nodo protegido y el backend rechaza la petición entera
- **THEN** no se mueve nada, no se crea ningún registro para deshacer y el registro anterior, si lo había, sigue igual

### Requirement: Deshacer solo lo que el backend movió
El sistema SHALL deshacer a partir del identificador del análisis y del identificador del borrado, nunca a partir de rutas enviadas por la interfaz, y MUST restaurar únicamente los elementos que ese borrado movió, desde la ubicación de la Papelera que guardó. Deshacer MUST NOT borrar nada.

#### Scenario: Identificador que no es el último
- **WHEN** se pide deshacer con un identificador que no corresponde al último borrado a la Papelera del análisis abierto
- **THEN** la petición se rechaza con el código «nada que deshacer» y no se toca el disco

#### Scenario: Análisis cerrado o sustituido
- **WHEN** se pide deshacer tras cerrar el análisis o abrir otro
- **THEN** la petición se rechaza con el código «análisis no abierto» y no se toca el disco

#### Scenario: Una sola vez
- **WHEN** se deshace un borrado y se vuelve a pedir deshacer con el mismo identificador
- **THEN** la segunda petición se rechaza con «nada que deshacer»

### Requirement: Restaurar sin sobrescribir
Al deshacer, el sistema SHALL devolver cada elemento desde la Papelera a su ruta original y MUST NOT sobrescribir ni mezclar nada que exista ya en ella, ni restaurar a través de un enlace (si la ruta lleva ahora a otro sitio, su carpeta cuenta como inexistente). Un elemento que no se puede restaurar SHALL quedarse en la Papelera, intacto, con su motivo: sitio ocupado, ya no está en la Papelera, su carpeta ya no existe u otro fallo con el mensaje del sistema. Los demás siguen su curso.

#### Scenario: Restaurar en macOS
- **WHEN** se deshace un borrado que movió `~/Library/Developer` a la Papelera
- **THEN** `~/Library/Developer` vuelve a estar en su sitio con el mismo contenido y ya no está en `~/.Trash`

#### Scenario: Restaurar en Windows 11
- **WHEN** se deshace un borrado que movió `C:\Users\<usuario>\AppData\Local\Temp` a la Papelera de reciclaje
- **THEN** la carpeta vuelve a su sitio con el mismo contenido y la Papelera de reciclaje ya no la muestra

#### Scenario: Sitio ocupado
- **WHEN** tras mover `Caches` a la Papelera se crea otra `Caches` en la misma carpeta y se deshace
- **THEN** la `Caches` nueva no cambia, la movida sigue en la Papelera y el informe dice «sitio ocupado» para ese elemento

#### Scenario: Papelera vaciada
- **WHEN** el usuario vacía la Papelera desde el sistema y después deshace
- **THEN** el informe dice «ya no está en la Papelera» para cada elemento y no se toca nada

#### Scenario: Restauración parcial
- **WHEN** de dos elementos movidos uno se puede restaurar y el otro tiene el sitio ocupado
- **THEN** el primero se restaura y el informe indica el resultado de cada uno

#### Scenario: Carpeta de destino convertida en enlace
- **WHEN** tras mover `a/Caches` a la Papelera, la carpeta `a` se sustituye por un enlace a otra carpeta temporal y se deshace
- **THEN** no se escribe nada en la carpeta a la que apunta el enlace, `Caches` sigue en la Papelera y el informe dice «su carpeta ya no existe» para ese elemento

### Requirement: Volver a sumar sin reanalizar
Tras restaurar un elemento, el sistema SHALL volver a ponerlo en el árbol con el contenido que tenía al borrarlo y sumar su tamaño, sus ficheros y sus carpetas a todos sus antepasados sin volver a analizar el disco (RF-DEL-4), manteniendo los hijos de cada carpeta ordenados de mayor a menor. La versión del árbol MUST subir, y el informe indica la nueva. Lo que no se restaura MUST NOT volver al árbol.

#### Scenario: Restaurar dos carpetas
- **WHEN** se deshace el borrado de `Developer` (78,7 GB) y `Caches` (29,4 GB) de `~/Library`
- **THEN** `~/Library` y todos sus antepasados vuelven a sumar 108 GB, las dos carpetas vuelven a su posición por tamaño y la versión del árbol sube

#### Scenario: Otro cambio del árbol invalida el registro
- **WHEN** tras mover algo a la Papelera se hace otro borrado en el mismo análisis
- **THEN** el registro anterior se descarta y pedir deshacerlo se rechaza con «nada que deshacer»

### Requirement: Deshacer resta de los bytes en Papelera
Lo restaurado SHALL restarse de los bytes que Barrendero ha movido a la Papelera de esa unidad (RF-DEL-9), y el informe de deshacer MUST indicar el total que queda.

#### Scenario: Restaurar todo
- **WHEN** había 114,8 GB en Papelera para la unidad y se deshace el último borrado, de 6,8 GB
- **THEN** el informe y el resumen del análisis indican 108 GB en Papelera

#### Scenario: Restaurar en parte
- **WHEN** se deshace un borrado de 108 GB y solo se restauran 78,7 GB
- **THEN** los bytes en Papelera de la unidad bajan 78,7 GB

### Requirement: Deshacer no se solapa con un borrado
El sistema SHALL tratar deshacer como un borrado más a efectos de exclusión: MUST rechazar deshacer mientras hay un borrado en curso, y un borrado mientras se deshace, con el código «ya hay un borrado en curso».

#### Scenario: Deshacer durante un borrado
- **WHEN** se pide deshacer mientras otro borrado está en curso
- **THEN** la petición se rechaza con «ya hay un borrado en curso» y no se toca el disco

### Requirement: «Deshacer» en el aviso
El aviso de un borrado a la Papelera sin fallos SHALL ofrecer el botón «Deshacer» cuando el backend dio un identificador para deshacer. Un aviso con «Deshacer» o con «Vaciar Papelera…» MUST NOT cerrarse solo: se cierra con su botón de cerrar, al mostrarse otro aviso, al empezar otro borrado o al vaciar la Papelera, y «Deshacer» deja de ofrecerse. El resultado con fallos del diálogo y el aviso del borrado definitivo MUST NOT ofrecerlo.

#### Scenario: Aviso con Deshacer en macOS
- **WHEN** se mueven a la Papelera 108 GB sin fallos
- **THEN** el aviso dice «Movido a la Papelera: 108 GB» con «Seguirá ocupando espacio hasta que vacíes la Papelera» y el botón «Deshacer», y sigue visible pasados unos segundos

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera de reciclaje en `C:` sin fallos
- **THEN** el aviso dice «Movido a la Papelera de reciclaje: 28,1 GB» con el botón «Deshacer»

#### Scenario: Sin identificador
- **WHEN** el informe de un borrado a la Papelera sin fallos indica que no se puede deshacer
- **THEN** el aviso se muestra sin «Deshacer», con «Vaciar Papelera…», y no se cierra solo

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB
- **THEN** el aviso no ofrece «Deshacer»

### Requirement: Deshaciendo
Al activar «Deshacer», el botón SHALL pasar a ocupado (anunciado como tal, sin cambiar de ancho) y MUST ignorar nuevas activaciones hasta que el backend responda. Mientras tanto, «Revisar y borrar…» y su atajo MUST NOT abrir la confirmación.

#### Scenario: Doble clic
- **WHEN** el usuario activa «Deshacer» dos veces seguidas
- **THEN** solo se pide deshacer una vez al backend

### Requirement: Tras deshacer
Si todo se restauró, el aviso SHALL pasar a «Restaurado desde la Papelera: <bytes>», que se cierra solo; la UI MUST mostrar los tamaños que da el backend sin reanalizar, animando el icicle y las barras (sin animación con «reducir movimiento»), volver a leer el espacio de la unidad y actualizar «En Papelera». El foco de la vista no cambia, lo restaurado no vuelve a marcarse y el foco del teclado pasa a la selección.

#### Scenario: Deshacer el borrado de dos carpetas
- **WHEN** tras mover `Developer` y `Caches` (108 GB) a la Papelera el usuario activa «Deshacer» y todo se restaura
- **THEN** las dos carpetas vuelven al icicle y a la lista con sus tamaños, «En Papelera» baja 108 GB, el aviso dice «Restaurado desde la Papelera: 108 GB» y «Para borrar» sigue vacío

#### Scenario: Reducir movimiento
- **WHEN** «reducir movimiento» está activo y se deshace un borrado
- **THEN** el icicle pasa a los nuevos tamaños sin animación

### Requirement: Deshacer con fallos
Si algún elemento no se pudo restaurar, o el backend rechaza la petición, la UI SHALL sustituir el aviso por uno de error que diga cuántos elementos no se restauraron y, por cada uno, su nombre y su motivo traducido desde el código del backend; lo restaurado MUST volver al árbol igualmente. El aviso de error no se cierra solo y no ofrece «Deshacer».

#### Scenario: Sitio ocupado
- **WHEN** se deshace un borrado de `Developer` y `Caches` y `Caches` tiene el sitio ocupado
- **THEN** `Developer` vuelve al árbol y el aviso de error dice «No se ha restaurado 1 elemento» y «Caches: ya hay algo con ese nombre en su sitio. Sigue en la Papelera.»

#### Scenario: Nada que deshacer
- **WHEN** el backend rechaza deshacer con «nada que deshacer»
- **THEN** el aviso de error lo explica, el árbol mostrado sigue igual y el aviso no ofrece «Deshacer»

### Requirement: Papelera de una unidad
El sistema SHALL dar, para una unidad de la lista del sistema, el tamaño total en disco de su Papelera y su número de elementos, incluido lo que ya estaba antes de abrir Barrendero (RF-DEL-10), junto con lo que Barrendero ha movido a ella en la sesión. En macOS es la Papelera del usuario en esa unidad (la de su carpeta personal en el disco de arranque); en Windows, la Papelera de reciclaje de esa unidad.

#### Scenario: Macintosh HD con algo que ya estaba
- **WHEN** la Papelera de `Macintosh HD` tenía 6,8 GB y Barrendero mueve a ella 108 GB
- **THEN** la Papelera de la unidad indica 115 GB en total, de los que 108 GB los movió Barrendero

#### Scenario: Disco externo en macOS
- **WHEN** se pregunta por la Papelera de un disco externo montado en `/Volumes/T7` en el que el usuario no ha tirado nada
- **THEN** indica 0 B y ningún elemento

#### Scenario: Windows 11
- **WHEN** la Papelera de reciclaje de `C:` tiene 32,2 GB en 140 elementos
- **THEN** la Papelera de la unidad indica 32,2 GB y 140 elementos

#### Scenario: Lo movido ya no está
- **WHEN** Barrendero movió 108 GB a la Papelera y el usuario la vació después desde Finder o el Explorador de archivos
- **THEN** la Papelera de la unidad indica 0 B en total y 0 B movidos por Barrendero

### Requirement: Papelera que no se puede leer
Si el sistema no deja a Barrendero leer la Papelera de la unidad, el backend SHALL indicarlo con un código propio, sin tamaño total, en lugar de dar un tamaño parcial o cero, y MUST seguir dando lo movido por Barrendero en la sesión. En macOS es el caso de la Papelera del disco de arranque sin «Acceso total al disco».

#### Scenario: macOS sin Acceso total al disco
- **WHEN** Barrendero no tiene «Acceso total al disco» y se pregunta por la Papelera de `Macintosh HD` tras mover a ella 108 GB
- **THEN** la respuesta es «sin acceso», sin tamaño total, con 108 GB movidos por Barrendero

### Requirement: Unidad sin Papelera
Si la unidad no tiene Papelera (o la tiene desactivada), el backend SHALL indicarlo con un código propio y vaciarla MUST rechazarse sin tocar nada.

#### Scenario: Unidad sin Papelera de reciclaje en Windows
- **WHEN** se pregunta por la Papelera de una unidad `subst` de Windows 11
- **THEN** la respuesta es «sin Papelera» y pedir vaciarla se rechaza con ese código

### Requirement: Vaciar solo dentro de la Papelera de la unidad
El sistema SHALL vaciar a partir del identificador de la unidad, nunca de una ruta enviada por la interfaz, y MUST borrar solo lo que hay dentro de la Papelera de esa unidad, sin borrar la propia Papelera, sin seguir enlaces (tampoco los que aparezcan mientras se vacía) y sin cruzar a otro volumen. Si la ubicación de la Papelera no es una carpeta real de esa unidad, la petición MUST rechazarse sin tocar nada. Lo vaciado no se puede deshacer.

#### Scenario: Vaciar la Papelera de un disco externo en macOS
- **WHEN** se vacía la Papelera de `/Volumes/T7`, que contiene una carpeta y un fichero
- **THEN** los dos desaparecen, la Papelera sigue existiendo vacía y no se toca nada fuera de ella

#### Scenario: Ubicación que apunta a una ruta protegida
- **WHEN** la Papelera de la unidad es un enlace simbólico a `/System` y se pide vaciarla
- **THEN** el backend rechaza la petición con el código «no es una Papelera» y no se borra nada

#### Scenario: Enlace dentro de la Papelera
- **WHEN** la Papelera contiene un enlace simbólico a una carpeta del usuario y se vacía
- **THEN** se borra el enlace y la carpeta a la que apuntaba sigue intacta

#### Scenario: Carpeta de la Papelera convertida en enlace mientras se vacía
- **WHEN** mientras se vacía una Papelera de prueba, una carpeta de dentro se sustituye por un enlace a una carpeta temporal con ficheros (simulado en una prueba)
- **THEN** la carpeta temporal conserva todos sus ficheros

#### Scenario: Unidad que no está en la lista
- **WHEN** se pide vaciar la Papelera de un identificador que no es una unidad de la lista del sistema
- **THEN** la petición se rechaza con el código «no es una unidad» y no se toca nada

#### Scenario: Windows 11
- **WHEN** se vacía la Papelera de reciclaje de `D:`
- **THEN** queda vacía la de `D:` y la de `C:` no cambia, sin que el sistema muestre su propia confirmación ni su avance

### Requirement: Vaciar no se solapa con un borrado
Vaciar SHALL contar como un borrado: mientras se borra, se deshace o se vacía, una petición de vaciar MUST rechazarse con el código «ya hay un borrado en curso», y un borrado o deshacer pedidos mientras se vacía, también.

#### Scenario: Vaciar mientras se borra
- **WHEN** se pide vaciar la Papelera mientras se mueven elementos a ella
- **THEN** la petición de vaciar se rechaza con «ya hay un borrado en curso» y no se toca nada

### Requirement: Vaciar pone a cero lo movido y deshacer
Al vaciar la Papelera de una unidad, el sistema SHALL poner a cero lo movido por Barrendero en esa unidad (o dejar solo lo que siga en ella si no se vació entera) y MUST invalidar el registro para deshacer de un borrado desde esa unidad.

#### Scenario: Deshacer tras vaciar
- **WHEN** se mueven 108 GB a la Papelera, se vacía la Papelera de esa unidad y se pide deshacer el borrado
- **THEN** deshacer se rechaza con «nada que deshacer» y lo movido por Barrendero en la unidad es 0 B

### Requirement: Vaciar actualiza el árbol sin reanalizar
Si el análisis abierto contiene la carpeta de la Papelera de la unidad, el sistema SHALL actualizar sus tamaños y los de sus antepasados tras vaciar, volviendo a leer solo esa carpeta y nunca el resto del disco, y la vista MUST llevar una `generation` nueva.

#### Scenario: Papelera de un disco externo analizado
- **WHEN** el análisis abierto de `/Volumes/T7` incluye `.Trashes/501` con 3,2 GB y se vacía su Papelera
- **THEN** esa carpeta pasa a 0 B, la raíz baja 3,2 GB y no se analiza ninguna otra carpeta

### Requirement: Vaciado con fallos
Si algo de la Papelera no se pudo borrar (en uso, sin permiso), el sistema SHALL seguir con lo demás e informar de lo liberado, lo que queda en la Papelera, el número de errores y los primeros con su ruta y su motivo como códigos.

#### Scenario: Un fichero en uso
- **WHEN** se vacía una Papelera de 115 GB y un fichero de 2 GB está abierto por otra app
- **THEN** el informe indica 113 GB liberados, 2 GB que quedan y un error con la ruta del fichero y el motivo «en uso»

### Requirement: «Vaciar Papelera…» en el Explorador
La UI SHALL ofrecer «Vaciar Papelera…» en el aviso tras mover a la Papelera, junto a «Deshacer», y en la barra de la unidad, siempre que su Papelera tenga algo o no se pueda leer. Con la Papelera vacía o en una unidad sin Papelera, MUST NOT ofrecerse. Activarlo nunca vacía: abre la confirmación.

#### Scenario: Aviso tras mover a la Papelera
- **WHEN** se mueven 108 GB a la Papelera sin fallos
- **THEN** el aviso ofrece «Deshacer» y «Vaciar Papelera…», y la barra de la unidad, «Vaciar Papelera…»

#### Scenario: Papelera vacía
- **WHEN** se abre el Explorador de una unidad cuya Papelera está vacía y no se ha movido nada
- **THEN** no se ofrece «Vaciar Papelera…»

#### Scenario: Windows 11
- **WHEN** se abre el Explorador de `C:` con 32,2 GB en la Papelera de reciclaje
- **THEN** la barra de la unidad ofrece «Vaciar Papelera de reciclaje…»

### Requirement: Confirmación de vaciar la Papelera
La confirmación SHALL titularse «¿Vaciar la Papelera de <unidad>?», decir que se eliminará todo lo que contiene, no solo lo movido con Barrendero, y que no se puede deshacer, y mostrar «Movido ahora con Barrendero», «Ya estaba en la Papelera» y «Se liberarán» con el total leído al abrirla. Al abrirse, el foco MUST ir al propio diálogo, sin ningún botón enfocado, y «Vaciar Papelera» MUST verse como acción peligrosa. La X arriba a la derecha la cierra igual que «Cancelar» y Esc.

#### Scenario: Macintosh HD
- **WHEN** la Papelera de `Macintosh HD` tiene 115 GB, de los que Barrendero movió 108 GB, y el usuario activa «Vaciar Papelera…»
- **THEN** el diálogo muestra «Movido ahora con Barrendero 108 GB», «Ya estaba en la Papelera 6,8 GB» y «Se liberarán 115 GB», con el foco en el diálogo y ningún botón resaltado

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar», la X o Esc en la confirmación
- **THEN** el diálogo se cierra sin pedir nada al backend y el aviso previo, si lo había, sigue igual

#### Scenario: Intro al abrir
- **WHEN** la confirmación acaba de abrirse y el usuario pulsa Intro
- **THEN** no se vacía nada y el diálogo sigue abierto

#### Scenario: Windows 11
- **WHEN** se abre la confirmación en `C:`
- **THEN** el título dice «¿Vaciar la Papelera de reciclaje de Windows (C:)?»
### Requirement: Vaciar sin acceso a la Papelera
Si el backend dice que no puede leer la Papelera de la unidad, la confirmación SHALL explicarlo, mostrar solo lo movido con Barrendero y ofrecer «Abrir la Papelera», que la abre en el gestor de archivos del sistema para vaciarla allí, en lugar de «Vaciar Papelera». Barrendero MUST NOT vaciarla por otra vía.

#### Scenario: macOS sin Acceso total al disco
- **WHEN** Barrendero no tiene «Acceso total al disco», movió 108 GB a la Papelera y el usuario activa «Vaciar Papelera…»
- **THEN** el diálogo dice que Barrendero no puede ver ni vaciar la Papelera de este disco sin «Acceso total al disco», muestra «Movido ahora con Barrendero 108 GB» y ofrece «Abrir la Papelera», que abre la Papelera en Finder y cierra el diálogo

### Requirement: Vaciando
Mientras se vacía, el diálogo SHALL mostrar «Vaciando la Papelera…» con un indicador de actividad, sin botones, y MUST NOT poder cerrarse ni cancelarse; «Revisar y borrar…», su atajo, «Deshacer» y «Vaciar Papelera…» MUST NOT actuar.

#### Scenario: Esc mientras se vacía
- **WHEN** el usuario pulsa Esc mientras se vacía la Papelera
- **THEN** el diálogo sigue abierto hasta que el backend responde

### Requirement: Tras vaciar la Papelera
Si se vació entera, el diálogo SHALL cerrarse con el aviso «Papelera vaciada: <liberado> liberados» y «Ahora tienes <libre> libres», que sustituye al aviso anterior y se cierra solo; la UI MUST volver a leer el espacio de la unidad y su Papelera, «En Papelera» pasa a 0 B y, si el árbol cambió, se muestra sin reanalizar.

#### Scenario: Macintosh HD
- **WHEN** se vacían los 115 GB de la Papelera de `Macintosh HD`, que tenía 212 GB libres
- **THEN** el aviso dice «Papelera vaciada: 115 GB liberados» y «Ahora tienes 327 GB libres», «En Papelera» marca 0 B y ya no se ofrece «Vaciar Papelera…» ni «Deshacer»

### Requirement: Vaciado con fallos o rechazado en la UI
Si algo no se pudo vaciar, la UI SHALL mostrar un aviso de error con lo liberado, lo que queda en la Papelera y los primeros elementos con su motivo traducido; si el backend rechaza la petición, un aviso de error con el motivo y nada cambia. Ninguno de los dos se cierra solo.

#### Scenario: Un fichero en uso
- **WHEN** al vaciar 115 GB queda un fichero de 2 GB en uso
- **THEN** el aviso de error dice que se liberaron 113 GB, que quedan 2 GB en la Papelera y el nombre del fichero con «En uso por otra app»

#### Scenario: Rechazado
- **WHEN** el backend rechaza vaciar con «ya hay un borrado en curso»
- **THEN** el aviso de error lo explica y la barra de la unidad sigue igual
