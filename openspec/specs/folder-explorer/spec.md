# folder-explorer Specification

## Purpose

Permite explorar el árbol de una unidad analizada: clasifica cada carpeta y fichero grande por tipo de contenido y entrega a la interfaz vistas recortadas del árbol y el detalle de cada nodo, sin mandarle nunca el árbol entero.

## Requirements

### Requirement: Tipo de contenido por reglas de ruta
El sistema SHALL asignar a cada carpeta y fichero grande uno de seis tipos (Sistema, Documentos, Cachés, Desarrollo, Multimedia, Aplicaciones) con reglas fijas por sistema operativo sobre su ruta, su nombre o la extensión del fichero, sin leer el disco (RF-EXP-3). Los nombres se comparan sin distinguir mayúsculas.

#### Scenario: Carpetas conocidas en macOS
- **WHEN** se clasifica el árbol de `Macintosh HD` con la carpeta personal `/Users/ana`
- **THEN** `/` y `/System` son Sistema, `/Applications` es Aplicaciones, `/Users` es Documentos, `/Users/ana/Library` es Cachés, `/Users/ana/Library/Developer` es Desarrollo y `/Users/ana/Movies` es Multimedia

#### Scenario: Carpetas conocidas en Windows 11
- **WHEN** se clasifica el árbol de `C:\` con la carpeta personal `C:\Users\ana`
- **THEN** `C:\` y `C:\Windows` son Sistema, `C:\Program Files` y `C:\Program Files (x86)` son Aplicaciones, `C:\Users` es Documentos, `C:\Users\ana\AppData` es Cachés, `C:\Users\ana\source` es Desarrollo y `C:\Users\ana\Videos` es Multimedia

#### Scenario: Reglas por nombre en cualquier sitio
- **WHEN** hay una carpeta `node_modules` dentro de `~/Documents/web` y un paquete `Xcode.app` dentro de `/Applications`
- **THEN** `node_modules` es Desarrollo aunque su carpeta sea Documentos, y `Xcode.app` es Aplicaciones

#### Scenario: Mayúsculas distintas
- **WHEN** en Windows la carpeta se llama `c:\PROGRAM FILES`
- **THEN** es Aplicaciones

### Requirement: Herencia del tipo
Una carpeta o fichero grande sin regla propia SHALL tener el tipo de su carpeta. La raíz analizada sin regla propia SHALL ser Sistema si es la raíz de la unidad de arranque y Documentos en cualquier otro caso.

#### Scenario: Subcarpeta sin regla
- **WHEN** `~/Library/Caches/com.apple.Safari` no tiene regla propia
- **THEN** es Cachés, como `~/Library/Caches`

#### Scenario: Unidad externa
- **WHEN** se analiza `/Volumes/Samsung T7` y su carpeta `Fotos 2024` no tiene regla propia
- **THEN** la raíz y `Fotos 2024` son Documentos

### Requirement: Tipo de los ficheros grandes por extensión
Un fichero grande SHALL tomar el tipo de su extensión cuando está en la lista de extensiones conocidas (vídeo, audio e imagen → Multimedia; instaladores e imágenes de disco → Aplicaciones; ficheros de paginación e hibernación → Sistema) y el de su carpeta en otro caso (RF-EXP-10).

#### Scenario: Vídeo en Descargas
- **WHEN** `~/Downloads/entrevista-completa.mov` es un fichero grande y `~/Downloads` es Documentos
- **THEN** el fichero es Multimedia

#### Scenario: Instalador en Windows
- **WHEN** `C:\Users\ana\Downloads\Win11_24H2.iso` es un fichero grande
- **THEN** es Aplicaciones

#### Scenario: Extensión desconocida
- **WHEN** `~/Backups/copia.bak` es un fichero grande y `~/Backups` es Documentos
- **THEN** el fichero es Documentos

### Requirement: Vista recortada desde un foco
Dado un análisis abierto, una carpeta como foco y una profundidad de 2 a 8 niveles, el sistema SHALL devolver la lista plana de bloques visibles: el foco en el nivel 0 con posición 0 y ancho 1, y bajo cada bloque sus hijos, de mayor a menor, con posición y ancho relativos al foco proporcionales a su tamaño (RF-EXP-1).

#### Scenario: Foco en la raíz con 4 niveles
- **WHEN** se pide la vista de la raíz de `Macintosh HD` (776 GB) con profundidad 4 y `Users` mide 530 GB
- **THEN** la vista tiene bloques en los niveles 0 a 3, el primero es la raíz con posición 0 y ancho 1, y `Users` está en el nivel 1 con posición 0 y ancho ≈ 0,683

#### Scenario: Foco en la raíz con 8 niveles
- **WHEN** se pide la vista de la raíz de `Macintosh HD` con profundidad 8
- **THEN** la vista llega hasta el nivel 7 por las ramas lo bastante anchas, como `Users › jomalopez › Library › Developer › Xcode › DerivedData`

#### Scenario: Hermanos contiguos
- **WHEN** una carpeta de la vista tiene hijos visibles
- **THEN** sus hijos aparecen en orden de tamaño descendente, el primero empieza en la posición de la carpeta y cada uno empieza donde termina el anterior

#### Scenario: Profundidad fuera de rango
- **WHEN** se pide una vista con profundidad 1 o 9
- **THEN** la petición se rechaza con el motivo «profundidad no válida» y no se devuelve ninguna vista

#### Scenario: Foco en un fichero
- **WHEN** se pide una vista cuyo foco es un fichero grande
- **THEN** la petición se rechaza con el motivo «no es una carpeta»

### Requirement: Recorte de bloques pequeños
Los bloques más estrechos que la fracción mínima pedida SHALL omitirse junto con sus descendientes. La fracción no puede ser menor que el 0,3 % del foco, de modo que una vista con 8 niveles nunca supera los 2.400 bloques, tenga el árbol los nodos que tenga.

#### Scenario: Fracción demasiado pequeña
- **WHEN** se pide una vista con una fracción mínima del 0,1 %
- **THEN** la petición se rechaza con el motivo «fracción no válida» y no se devuelve ninguna vista

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco tiene 2.000 subcarpetas de igual tamaño
- **THEN** la vista no contiene ninguna de ellas, solo el foco

#### Scenario: Árbol de millones de nodos
- **WHEN** se pide la vista de la raíz de un árbol de 5 millones de nodos con profundidad 8
- **THEN** la vista tiene como mucho 2.400 bloques

### Requirement: Bloque «Otros ficheros»
Bajo cada carpeta de la vista, los ficheros sueltos que no llegan al umbral de fichero grande SHALL aparecer como un bloque «Otros ficheros», ordenado por tamaño con sus hermanos y sujeto al mismo recorte. Este bloque no es un nodo: no tiene identificador, hijos ni detalle, no puede ser foco y su tipo es el de su carpeta. El sistema lo marca como tal sin darle nombre, y la interfaz lo nombra en el idioma activo («Otros ficheros» / «Other files»).

#### Scenario: Descargas con ficheros sueltos
- **WHEN** `~/Downloads` (48,3 GB) tiene 307 MB en ficheros sueltos y es el foco
- **THEN** la vista incluye bajo `Downloads` un bloque «Otros ficheros» de 307 MB, después de sus hermanos mayores

#### Scenario: Sin ficheros sueltos
- **WHEN** una carpeta no tiene ficheros sueltos
- **THEN** la vista no incluye bloque «Otros ficheros» bajo ella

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

### Requirement: Ruta del foco en la vista
Cada vista SHALL incluir la cadena de carpetas desde la raíz analizada hasta el foco, con el identificador y el nombre de cada una, para que la interfaz pueda mostrar la ruta de navegación (RF-EXP-2) sin más peticiones.

#### Scenario: Foco profundo
- **WHEN** se pide la vista de `/Users/ana/Library/Developer`
- **THEN** la vista incluye, en orden, la raíz, `Users`, `ana`, `Library` y `Developer`

#### Scenario: Foco en la raíz
- **WHEN** se pide la vista de la raíz
- **THEN** la cadena tiene un solo elemento, la raíz

### Requirement: Resumen del árbol analizado
Para un análisis abierto, el sistema SHALL devolver el identificador de la raíz, la ruta analizada, si el análisis es completo o parcial, el tamaño total, los ficheros, las carpetas, las carpetas sin permiso en total y por motivo (`restricted`, `denied`, `other`), la versión actual del árbol, los bytes que Barrendero ha movido a la Papelera desde esa unidad mientras la app está abierta (RF-DEL-9) y cuándo terminó el análisis, también si se ha reabierto desde el análisis guardado (RF-CCH-2).

#### Scenario: Análisis parcial
- **WHEN** se pide el resumen de un análisis que se paró a mitad
- **THEN** indica que es parcial y sus totales son los de lo recorrido

#### Scenario: Sin nada movido a la Papelera
- **WHEN** se pide el resumen de un análisis de una unidad desde la que no se ha movido nada a la Papelera
- **THEN** indica 0 bytes en Papelera

#### Scenario: Tras un borrado
- **WHEN** se han movido a la Papelera 29,4 GB del análisis abierto
- **THEN** el resumen indica 29,4 GB en Papelera, un tamaño total 29,4 GB menor y una versión del árbol mayor que la anterior

#### Scenario: Análisis reabierto
- **WHEN** se pide el resumen de un análisis que terminó hace 2 días y se ha reabierto desde el análisis guardado
- **THEN** indica que terminó hace 2 días, no cuando se reabrió

#### Scenario: Carpetas sin permiso por motivo
- **WHEN** se pide el resumen de un análisis con 193 carpetas `restricted`, 4 `denied` y 1 `other`
- **THEN** indica 198 carpetas sin permiso y ese recuento por motivo, también si se ha reabierto desde el análisis guardado

### Requirement: Detalle de un nodo
Para un nodo de un análisis abierto, el sistema SHALL devolver su nombre, su ruta completa, su tamaño en disco, sus ficheros y carpetas, su tipo, si es un fichero grande o una carpeta sin permiso y si está protegido (RF-PRT-1).

#### Scenario: Carpeta en macOS
- **WHEN** se pide el detalle de `Developer` dentro de `/Users/ana/Library`
- **THEN** la ruta es `/Users/ana/Library/Developer`, el tipo es Desarrollo y no está protegida

#### Scenario: Carpeta en Windows 11
- **WHEN** se pide el detalle de `Local` dentro de `C:\Users\ana\AppData`
- **THEN** la ruta es `C:\Users\ana\AppData\Local`, el tipo es Cachés y está protegida

### Requirement: Versión del árbol en cada vista
Cada vista SHALL indicar la versión del árbol con la que se calculó, la misma que da el resumen, para que la interfaz pueda descartar vistas calculadas antes de un cambio del árbol.

#### Scenario: Vista y resumen coinciden
- **WHEN** se piden el resumen y una vista sin cambios en el árbol entre medias
- **THEN** las dos indican la misma versión

### Requirement: Análisis cerrado o nodo inexistente
Las peticiones de resumen, vista, detalle, hijos, carpetas sin permiso, mostrar en el gestor de archivos y copiar la ruta SHALL rechazarse si el análisis ya no está abierto (cerrado, sustituido por otro o todavía en curso) o si el nodo no existe en su árbol. El motivo MUST comunicarse como un código, no como un texto en un idioma concreto, para que la interfaz lo explique en el idioma activo.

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

#### Scenario: Carpetas sin permiso de un análisis cerrado
- **WHEN** se piden las carpetas sin permiso de un análisis después de cerrarlo
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

### Requirement: Vista rápida con árboles enormes
Calcular una vista SHALL tardar menos de 16 ms (un fotograma) en un árbol de 5 millones de nodos, en el MacBook y en el PC con Windows 11 de referencia, para que la navegación del icicle pueda ir a 60 fps (RNF-2).

#### Scenario: Medición en ambas máquinas
- **WHEN** se mide la vista de la raíz y de una carpeta profunda de un árbol sintético de 5 millones de nodos con profundidad 8, en compilación optimizada
- **THEN** la mediana queda por debajo de 16 ms en macOS y en Windows 11

### Requirement: Explorador como destino de los resultados
Al terminar un análisis (completo o parado con «Explorar resultados parciales»), la app SHALL abrir el Explorador de ese análisis, con el foco en la raíz analizada y la raíz seleccionada (RF-EXP-1, RF-SCN-4). El Explorador MUST leer todo lo que muestra del árbol que guarda el backend para ese análisis, de modo que no depende de datos guardados solo en la interfaz.

#### Scenario: Análisis completo en macOS
- **WHEN** termina el análisis de `Macintosh HD`
- **THEN** se abre el Explorador con el foco en `Macintosh HD`, la ruta de navegación muestra solo `Macintosh HD` y la tarjeta de selección muestra `Macintosh HD`, `/` y 776 GB

#### Scenario: Análisis completo en Windows 11
- **WHEN** termina el análisis de `C:`
- **THEN** se abre el Explorador con el foco en la raíz, nombrada como la unidad («Windows (C:)»), y la ruta de la tarjeta de selección es `C:\`

#### Scenario: Resultados parciales
- **WHEN** el usuario para el análisis con «Explorar resultados parciales»
- **THEN** se abre el Explorador con lo recorrido y la cabecera indica «Análisis parcial»

### Requirement: Icicle de arriba abajo
El Explorador SHALL dibujar el foco como un icicle: el foco ocupa todo el ancho en la fila superior y, bajo cada bloque, sus hijos visibles de mayor a menor con un ancho proporcional a su tamaño, tal como llegan en la vista del backend, con las filas que indica «Alto y filas del icicle» (RF-EXP-1). Los bloques demasiado estrechos MUST omitirse dejando su hueco. Cada bloque MUST mostrar su nombre y su tamaño cuando es lo bastante ancho para leerlos, y ningún texto cuando no lo es.

#### Scenario: Foco en la raíz
- **WHEN** el foco es `Macintosh HD` (776 GB) y `Users` mide 530 GB
- **THEN** la segunda fila empieza por `Users`, que ocupa ≈ 68 % del ancho, seguido de `Applications`, `System` y `Library`

#### Scenario: Bloque estrecho
- **WHEN** un bloque visible mide menos de lo necesario para su etiqueta
- **THEN** se dibuja con su color y sin texto, y su nombre y tamaño siguen disponibles en el tooltip y para el lector de pantalla

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco es una carpeta con 2.000 subcarpetas de igual tamaño
- **THEN** el icicle muestra solo el foco y el hueco vacío bajo él, sin error

#### Scenario: Carpeta con un solo hijo
- **WHEN** el foco tiene una única subcarpeta que contiene todo su tamaño
- **THEN** la subcarpeta ocupa todo el ancho de la segunda fila

### Requirement: Entrar y subir con el ratón
Un clic en un bloque con subcarpetas SHALL convertirlo en el foco y seleccionarlo. Un clic en un fichero grande, en una carpeta sin hijos o en «Otros ficheros» SHALL solo seleccionarlo, sin cambiar el foco. Un clic en la fila superior SHALL subir un nivel (el foco y la selección pasan a la carpeta de arriba); en la raíz no hace nada más que seleccionarla (RF-EXP-2). La fila superior MUST indicar con una flecha hacia arriba que sube cuando el foco no es la raíz.

#### Scenario: Entrar en una carpeta
- **WHEN** el foco es `Macintosh HD` y el usuario hace clic en `Users`
- **THEN** el foco pasa a `Users`, el icicle muestra `Users` en la fila superior con «↑» y la ruta de navegación es `Macintosh HD › Users`

#### Scenario: Seleccionar un fichero grande
- **WHEN** el foco es `Downloads` y el usuario hace clic en `entrevista-completa.mov`
- **THEN** el foco sigue en `Downloads` y la tarjeta de selección muestra el fichero

#### Scenario: Subir desde la fila superior
- **WHEN** el foco es `Downloads` y el usuario hace clic en la fila superior
- **THEN** el foco y la selección pasan a `jomalopez`

### Requirement: Ruta de navegación del foco
El Explorador SHALL mostrar siempre la ruta de navegación desde la raíz hasta el foco, con la raíz nombrada como la unidad, y activar un nivel SHALL llevar el foco y la selección a esa carpeta (RF-EXP-2). Con una ruta más larga que el ancho disponible, la ruta MUST seguir mostrando todos los niveles, pasando a varias líneas, sin desbordar la pantalla.

#### Scenario: Volver a un antepasado
- **WHEN** el foco es `Downloads` y el usuario activa `Users` en la ruta `Macintosh HD › Users › jomalopez › Downloads`
- **THEN** el foco pasa a `Users`

#### Scenario: Foco profundo
- **WHEN** el foco está a 12 niveles de la raíz
- **THEN** la ruta muestra los 13 niveles sin cortar ninguno ni desbordar la pantalla

### Requirement: Color por tipo con leyenda
Cada bloque SHALL pintarse con el color de su tipo (Sistema, Documentos, Cachés, Desarrollo, Multimedia, Aplicaciones) y el Explorador MUST mostrar bajo el icicle una leyenda con los seis tipos y el símbolo de fichero grande, con los nombres en el idioma activo (RF-EXP-3).

#### Scenario: Leyenda en español
- **WHEN** el idioma activo es el español
- **THEN** la leyenda dice «Sistema, Documentos, Cachés, Desarrollo, Multimedia, Aplicaciones» y «Fichero ≥ 1 GB»

#### Scenario: Leyenda en inglés
- **WHEN** el idioma activo es el inglés
- **THEN** la leyenda dice «System, Documents, Caches, Development, Media, Apps» y «File ≥ 1 GB»

### Requirement: Ficheros grandes y «Otros ficheros» en el icicle
Los bloques de fichero grande SHALL distinguirse de las carpetas con un icono de fichero junto al nombre y un borde interior, y nunca se puede entrar en ellos (RF-EXP-10). El bloque de ficheros sueltos de cada carpeta SHALL mostrarse atenuado y nombrado «Otros ficheros» / «Other files» según el idioma.

#### Scenario: Fichero de vídeo en Descargas
- **WHEN** el foco es `Downloads` y contiene `entrevista-completa.mov` (12,1 GB)
- **THEN** su bloque es Multimedia, lleva el icono de fichero y un clic solo lo selecciona

#### Scenario: Ficheros sueltos
- **WHEN** `Downloads` tiene 307 MB en ficheros sueltos y el bloque es lo bastante ancho
- **THEN** se ve un bloque atenuado «Otros ficheros» de 307 MB tras sus hermanos mayores

### Requirement: Tarjeta de selección
El Explorador SHALL mostrar, en la columna junto al icicle y encima del panel con la lista de hijos, una tarjeta con el elemento seleccionado (en el icicle o en la lista): color de su tipo, nombre, ruta completa (recortada si no cabe, completa para el lector de pantalla), tamaño, porcentaje que supone del disco y nombre del tipo (RF-EXP-4 en su parte de selección).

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

### Requirement: Tarjeta de un fichero, de una protegida y de «Otros ficheros»
La tarjeta de selección SHALL añadir la badge «Fichero» si la selección es un fichero grande y, si está protegida, un candado con «Protegida: no se puede borrar desde Barrendero» (RF-DEL-8). Para «Otros ficheros», MUST mostrar el nombre, el tamaño, el porcentaje y el tipo, y como ruta la de su carpeta.

#### Scenario: Carpeta protegida
- **WHEN** la selección es `System`
- **THEN** la tarjeta muestra el candado y «Protegida: no se puede borrar desde Barrendero», sin la badge «Fichero»

#### Scenario: Otros ficheros seleccionados
- **WHEN** la selección es «Otros ficheros» de `Downloads`
- **THEN** la tarjeta muestra «Otros ficheros», su tamaño, su porcentaje del disco y su tipo, y la ruta `/Users/jomalopez/Downloads`

### Requirement: Tooltip de bloque
Al dejar el puntero sobre un bloque, el Explorador SHALL mostrar un tooltip con su nombre, su tamaño y su ruta completa, y MUST ocultarlo al salir del icicle, al hacer clic o al pulsar Esc. El tooltip no tapa el bloque bajo el puntero ni se sale de la ventana. Si el bloque no le deja sitio ni debajo ni encima, MUST colocarse junto al puntero, debajo o, si no cabe, encima, sin taparlo y entero dentro del mapa. Con el interruptor del tooltip desactivado, MUST NOT mostrarse.

#### Scenario: Bloque sin etiqueta
- **WHEN** el puntero está sobre un bloque demasiado estrecho para su etiqueta
- **THEN** el tooltip muestra su nombre, tamaño y ruta

#### Scenario: Cerca del borde
- **WHEN** el puntero está sobre el último bloque de la derecha
- **THEN** el tooltip se coloca hacia la izquierda y queda entero dentro de la ventana

#### Scenario: Cabecera de una carpeta que llena el mapa
- **WHEN** en el treemap de macOS el puntero está sobre la cabecera de `Users`, que ocupa casi todo el alto del mapa
- **THEN** el tooltip de `Users` aparece justo debajo del puntero, sin taparlo, y no pegado arriba del mapa

#### Scenario: Parte baja de una carpeta que llena el mapa
- **WHEN** en el treemap el puntero está en el borde inferior de `Users`, sin sitio debajo del puntero
- **THEN** el tooltip aparece justo encima del puntero, sin taparlo y entero dentro del mapa

#### Scenario: Bloque con sitio debajo
- **WHEN** el puntero está sobre un bloque del icicle con sitio debajo
- **THEN** el tooltip sigue debajo del bloque, empezando en el puntero, como hasta ahora

#### Scenario: Interruptor desactivado
- **WHEN** el interruptor del tooltip está desactivado y el puntero recorre bloques del icicle o del treemap
- **THEN** no aparece ningún tooltip, y el bloque bajo el puntero se sigue resaltando y responde igual al clic, al menú contextual y al teclado

### Requirement: Barra de espacio de la unidad
El Explorador SHALL mostrar el espacio libre de la unidad sobre su total y una barra con «En uso», «En Papelera», «Marcado» y «Libre» con sus tamaños, y la línea de «libre tras borrar» con algo marcado (RF-EXP-5). «En Papelera» MUST ser el total de la Papelera de la unidad o, sin acceso a ella, lo movido por Barrendero en la sesión, rayado y aparte del espacio libre (RF-DEL-9); «En uso» MUST excluirlo. Los datos MUST ser los del sistema al abrir y tras cada borrado, deshacer o vaciado.

#### Scenario: Macintosh HD
- **WHEN** se abre el Explorador de `Macintosh HD` con 212 GB libres de 995 GB, nada marcado y nada en la Papelera
- **THEN** se lee «212 GB libres de 995 GB», la leyenda muestra «En uso», «En Papelera 0 B», «Marcado 0 B» y «Libre 212 GB» y no se ofrece «Vaciar Papelera…»

#### Scenario: Con marcadas
- **WHEN** hay 108,1 GB marcados en `Macintosh HD`, con 212,4 GB libres y nada en la Papelera
- **THEN** la barra muestra «En uso» sin esos 108 GB, «Marcado 108 GB» rayado tras él, «Libre 212 GB» y «→ hasta 321 GB libres al borrar lo marcado»

#### Scenario: Lo que ya estaba en la Papelera
- **WHEN** se abre el Explorador de `Macintosh HD` y su Papelera ya tenía 6,8 GB
- **THEN** la leyenda dice «En Papelera 6,8 GB», «En uso» los excluye y la barra ofrece «Vaciar Papelera…»

#### Scenario: Tras mover a la Papelera
- **WHEN** había 6,8 GB en la Papelera y se mueven a ella otros 108 GB, con 212 GB libres
- **THEN** la leyenda dice «En Papelera 115 GB», la barra los pinta rayados tras «En uso», que encoge en la misma medida, y «Libre» sigue en 212 GB

#### Scenario: Sin acceso a la Papelera
- **WHEN** el backend no puede leer la Papelera de `Macintosh HD` y Barrendero ha movido a ella 108 GB
- **THEN** la leyenda dice «En Papelera 108 GB» y la barra ofrece «Vaciar Papelera…»

#### Scenario: Windows 11
- **WHEN** se abre el Explorador de `C:` con 32,2 GB en la Papelera de reciclaje
- **THEN** la leyenda dice «En Papelera de reciclaje 32,2 GB» y la barra ofrece «Vaciar Papelera de reciclaje…»

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema al abrir el Explorador
- **THEN** el Explorador funciona con el árbol, nombra la unidad por su ruta y no muestra la barra de espacio

### Requirement: Cabecera del Explorador
La cabecera SHALL mostrar el botón de la app (vuelve a Unidades y cierra el análisis), el nombre de la unidad, cuánto hace que terminó el análisis y cuántos ficheros contó, «Análisis parcial» si lo es, «N carpetas sin acceso» solo si hay carpetas sin permiso, «Sugerencias» (abre esa pantalla; con su total cuando se conoce) y «Reanalizar», que cierra el análisis y vuelve a analizar la misma unidad.

#### Scenario: Volver a Unidades
- **WHEN** el usuario pulsa el botón de la app
- **THEN** se cierra el análisis, se libera su árbol y se muestra Unidades

#### Scenario: Reanalizar
- **WHEN** el usuario pulsa «Reanalizar»
- **THEN** se cierra el análisis y se abre la pantalla Analizando de la misma unidad

#### Scenario: Análisis reabierto otro día
- **WHEN** el usuario abre con «Ver último análisis» un análisis de «Macintosh HD» que terminó hace 2 días
- **THEN** la cabecera muestra «Analizado hace 2 días» y el número de ficheros de ese análisis

#### Scenario: Análisis con carpetas sin permiso
- **WHEN** se abre el Explorador de un análisis con 214 carpetas sin permiso, recién hecho o reabierto
- **THEN** la cabecera muestra «214 carpetas sin acceso», que se puede activar con el ratón y con el teclado y abre los avisos del análisis

#### Scenario: Análisis sin carpetas sin permiso
- **WHEN** se abre el Explorador de un análisis sin carpetas sin permiso
- **THEN** la cabecera no muestra el acceso a los avisos

#### Scenario: Se borran todas las carpetas sin permiso
- **WHEN** se mueve a la Papelera la única carpeta que contenía las carpetas sin permiso
- **THEN** el acceso desaparece de la cabecera

#### Scenario: Acceso a Sugerencias
- **GIVEN** un análisis de «Macintosh HD» cuyas sugerencias suman 128 GB
- **WHEN** se abre el Explorador
- **THEN** la cabecera muestra «Sugerencias · 128 GB» en cuanto llegan (solo «Sugerencias» mientras tanto, sin hacer esperar al Explorador) y, al activarlo con el ratón o el teclado, se abre la pantalla Sugerencias de ese análisis

#### Scenario: Sin sugerencias
- **WHEN** el análisis no tiene sugerencias o no se han podido calcular
- **THEN** la cabecera muestra «Sugerencias» sin tamaño, y abrirlo lleva a la pantalla con su estado vacío o de error

#### Scenario: Total tras borrar
- **WHEN** se borra desde el Explorador una carpeta que formaba parte de una sugerencia
- **THEN** las sugerencias se vuelven a pedir y el total de «Sugerencias» se actualiza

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

### Requirement: Animación entre focos
Al cambiar de foco, el icicle SHALL animar posiciones y anchos de los bloques desde la vista anterior a la nueva con la duración y curva de `motion.resize`, y también el alto de las filas y las filas que aparecen o desaparecen; con «reducir movimiento» activo, MUST cambiar sin animación.

#### Scenario: Entrar animado
- **WHEN** el usuario entra en `Users` sin «reducir movimiento»
- **THEN** `Users` crece hasta ocupar la fila superior en ≈ 450 ms

#### Scenario: Cambia el número de filas
- **WHEN** el icicle muestra 5 filas, el usuario entra en una carpeta cuya vista necesita 3 y no está activo «reducir movimiento»
- **THEN** las filas sobrantes se desvanecen y las que quedan crecen hasta llenar el alto en ≈ 450 ms, sin saltos

#### Scenario: Reducir movimiento
- **WHEN** «reducir movimiento» está activo y el usuario entra en `Users`
- **THEN** el icicle muestra la vista nueva directamente

### Requirement: Estados de carga y error del Explorador
Mientras llegan el resumen y la primera vista, el Explorador SHALL mostrar un estado de carga con la forma de la pantalla. Si el análisis ya no está abierto (tras recargar, cerrarlo o empezar otro), MUST mostrar «No hay ningún análisis abierto» con «Volver a Unidades». Cualquier otro rechazo del backend MUST explicarse en el idioma activo a partir de su código.

#### Scenario: Tras recargar
- **WHEN** se abre el Explorador de un análisis que el backend ya no tiene
- **THEN** se muestra «No hay ningún análisis abierto» y «Volver a Unidades»

#### Scenario: Rechazo en inglés
- **WHEN** el idioma activo es el inglés y el backend rechaza una vista con `scanNotOpen`
- **THEN** el texto del estado de error está en inglés

### Requirement: Fluidez con árboles enormes
Con un árbol de 2 M de carpetas cargado, cambiar de foco y animar el icicle SHALL mantenerse a 60 fps: cada fotograma de la animación se dibuja en menos de 16 ms y la nueva vista aparece en menos de 100 ms desde el clic (RNF-2), en el MacBook y en el PC con Windows 11 de referencia.

#### Scenario: Navegación con el árbol enorme del backend simulado
- **WHEN** se navega por el árbol simulado de 2 M de carpetas en el navegador
- **THEN** la mediana del tiempo de dibujo de un fotograma queda por debajo de 16 ms

#### Scenario: Navegación con un disco real
- **WHEN** se navega por el análisis de la unidad de arranque en la app real, en macOS y en Windows 11
- **THEN** la animación no se entrecorta y cada vista nueva aparece en menos de 100 ms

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

### Requirement: Explorador ajustado a la ventana
El Explorador SHALL ocupar el alto de la ventana: la columna derecha no pasa de ese alto y la lista de hijos se desplaza dentro del panel, con al menos tres filas visibles. Con la ventana maximizada, la página MUST NOT tener scroll vertical; solo una ventana demasiado baja para el alto mínimo del mapa lo tiene.

#### Scenario: Ventana maximizada con 2.000 hijos
- **WHEN** la ventana mide 1440 × 900 y el foco es una carpeta con 2.000 subcarpetas
- **THEN** la página no tiene scroll vertical, el pie «y 1.800 más» se ve y la lista se desplaza hasta su última fila

#### Scenario: Carpeta vacía
- **WHEN** el foco es una carpeta sin hijos ni ficheros sueltos
- **THEN** el panel indica que no hay nada dentro

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y el foco es `Library`
- **THEN** el panel se titula «Inside Library» y la fila de ficheros sueltos es «Other files»

### Requirement: Ventana baja o estrecha
Cuando el mapa (con su ruta, su selector, la leyenda y la ayuda de uso) o el panel bajo el mapa no caben en la ventana, la página SHALL desplazarse y la barra «Para borrar» MUST quedar debajo de ellos, sin tapar el mapa ni el panel.

#### Scenario: Ventana baja con el icicle
- **WHEN** la ventana mide 1280 × 600 y la vista es el icicle
- **THEN** el icicle mide su alto mínimo, se ve entero con su leyenda y su ayuda de uso, la barra «Para borrar» empieza por debajo de ellos y la página se desplaza hasta la barra

#### Scenario: Ventana estrecha con el panel bajo el mapa
- **WHEN** la ventana mide 900 × 900, el panel está bajo el mapa y el foco tiene más hijos de los que caben en la lista
- **THEN** la barra «Para borrar» empieza por debajo del panel, la página se desplaza hasta ella, el panel no pasa del alto de la ventana y la lista se desplaza dentro del panel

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

### Requirement: Casilla y marcado en las filas del panel
Cada fila del panel SHALL llevar a la izquierda la casilla de marcar para borrar, salvo «Otros ficheros», y su nombre MUST aparecer tachado mientras está marcada (también por estar dentro de una carpeta marcada). Un clic en la casilla MUST NOT entrar en la carpeta ni cambiar el foco.

#### Scenario: Fila marcada
- **WHEN** el foco es `Library` y `Caches` está marcada
- **THEN** la fila `Caches` tiene la casilla marcada y el nombre tachado, y la fila `Containers` no

#### Scenario: Sin casilla en «Otros ficheros»
- **WHEN** el foco es `Library`
- **THEN** todas las filas salvo «Otros ficheros» llevan casilla

### Requirement: Lista recortada a 200 filas
Si el foco tiene más de 200 hijos, el panel SHALL mostrar los 200 mayores y una última fila no interactiva con cuántos quedan y cuánto suman; el número de elementos del título MUST contarlos todos.

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco es una carpeta con 2.000 subcarpetas
- **THEN** el panel indica «2.000 elementos», muestra 200 filas y una última fila «y 1.800 más» con su tamaño total

### Requirement: Selección compartida entre icicle y lista
El mapa (el icicle o el treemap, el que esté a la vista) y la lista SHALL compartir una única selección: la tarjeta muestra la fila seleccionada y su bloque, si está visible, lleva el anillo de seleccionado; seleccionar un hijo del foco en el mapa MUST resaltar su fila. Un clic en una fila de carpeta con algo dentro SHALL entrar en ella (RF-EXP-2); en cualquier otra fila, solo seleccionarla. Un hijo sin bloque MUST poder seleccionarse desde la lista.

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

#### Scenario: Seleccionar en el treemap
- **WHEN** el treemap está a la vista y el usuario hace clic en la fila `System`
- **THEN** el bloque `System` del treemap lleva el anillo de seleccionado

#### Scenario: Hijo sin bloque
- **WHEN** el usuario selecciona con ↑/↓ (o con clic derecho) una fila cuyo hijo es demasiado pequeño para el icicle
- **THEN** la tarjeta muestra ese hijo con su ruta, el foco no cambia y ningún bloque lleva el anillo

### Requirement: Teclado en la lista de hijos
La lista SHALL ser un único punto de tabulación que lleva a la fila seleccionada (o a la primera), con estas teclas (RF-EXP-7): ↑/↓ mueven la selección a la fila anterior o siguiente sin entrar en ella; Inicio y Fin, a la primera y a la última; Intro sobre una carpeta con algo dentro la convierte en el foco; Retroceso sube el foco un nivel; Espacio marca o desmarca la fila seleccionada si se puede marcar.

#### Scenario: Recorrer la lista
- **WHEN** el foco de teclado está en la fila `Users` y el usuario pulsa ↓
- **THEN** la selección pasa a `Applications`, el foco del Explorador sigue en la carpeta actual y la tarjeta y el icicle lo reflejan

#### Scenario: Entrar con Intro
- **WHEN** la fila seleccionada es `Applications` y el usuario pulsa Intro
- **THEN** el foco pasa a `Applications`

#### Scenario: Marcar con Espacio
- **WHEN** el foco de teclado está en la fila `Containers` y el usuario pulsa Espacio
- **THEN** `Containers` queda marcada, la selección y el foco de teclado siguen en su fila y la lista no se desplaza

### Requirement: Foco y anuncio de la fila activa
La fila activa de la lista SHALL tener foco visible y anunciarse al lector de pantalla con su nombre, su tamaño y si es un fichero, «Otros ficheros», protegida o marcada (RNF-7).

#### Scenario: Fila protegida
- **WHEN** el foco de teclado llega a la fila `System` (63,8 GB)
- **THEN** la fila tiene foco visible y se anuncia «System, 63,8 GB, protegida»

#### Scenario: Fila marcada
- **WHEN** `Caches` (29,4 GB) está marcada y el foco de teclado llega a su fila
- **THEN** se anuncia «Caches, 29,4 GB, marcada»

### Requirement: Menú contextual
Un clic derecho en un bloque del icicle o en una fila, o `Shift+F10` o la tecla de menú con uno activo, SHALL seleccionarlo y abrir un menú con su nombre, tamaño y ruta, y «Marcar para borrar» (o «Quitar de «Para borrar»», atajo «Espacio»), «Mostrar en Finder» o «en el Explorador», «Copiar ruta» (RF-EXP-9), en una carpeta que no es la raíz, «Volver a analizar esta carpeta» (RF-SYN-1) y, en una carpeta con la IA activada, «¿Qué es esto?» (RF-AI-1). El menú SHALL NOT borrar nada.

#### Scenario: Menú en un bloque en macOS
- **WHEN** el usuario hace clic derecho en el bloque `DerivedData`
- **THEN** se abre un menú con «DerivedData», «41,2 GB», su ruta, «Marcar para borrar» con «Espacio», «Mostrar en Finder», «Copiar ruta» y «Volver a analizar esta carpeta»

#### Scenario: Menú en una fila en Windows 11
- **WHEN** el usuario pulsa `Shift+F10` con el foco en la fila `AppData`
- **THEN** se abre el menú con «Marcar para borrar» deshabilitado («Protegida: no se puede borrar»), «Mostrar en el Explorador», «Copiar ruta» y «Volver a analizar esta carpeta» (habilitada: reanalizar no borra), y el foco va a la primera entrada habilitada

#### Scenario: Sin borrado
- **WHEN** el usuario elige cualquier acción del menú
- **THEN** ningún fichero ni carpeta se mueve ni se borra

#### Scenario: Otros ficheros
- **WHEN** el usuario abre el menú de «Otros ficheros» de `Library` y elige «Mostrar en Finder»
- **THEN** «Marcar para borrar» estaba deshabilitado, el menú no ofrecía «Volver a analizar esta carpeta» ni «¿Qué es esto?» y Finder muestra la carpeta `Library`

#### Scenario: Fichero grande y raíz
- **WHEN** el usuario abre el menú de `entrevista-completa.mov` o del bloque raíz `Macintosh HD`
- **THEN** el menú no ofrece «Volver a analizar esta carpeta»

#### Scenario: Menú en el treemap
- **WHEN** el usuario hace clic derecho en el bloque `node_modules` del treemap
- **THEN** el menú ofrece «Volver a analizar esta carpeta», igual que en el icicle

#### Scenario: «¿Qué es esto?» con la IA activada
- **WHEN** con la IA activada el usuario abre el menú del bloque `DerivedData` o de la raíz `Macintosh HD`
- **THEN** el menú ofrece «¿Qué es esto?» al final, separado de las demás entradas

#### Scenario: «¿Qué es esto?» en un fichero o una protegida
- **WHEN** con la IA activada el usuario abre el menú de `entrevista-completa.mov` o de la carpeta protegida `System`
- **THEN** el fichero no ofrece «¿Qué es esto?» y la carpeta protegida sí (preguntar no borra)

#### Scenario: Sin la IA
- **WHEN** con la IA desactivada el usuario abre el menú de cualquier carpeta
- **THEN** el menú no ofrece «¿Qué es esto?»

### Requirement: «Marcar para borrar» deshabilitado con su motivo
Cuando el elemento del menú contextual no se puede marcar (protegido, «Otros ficheros» o dentro de una carpeta marcada), «Marcar para borrar» SHALL aparecer deshabilitado, con el motivo en una línea bajo él.

#### Scenario: Carpeta protegida
- **WHEN** el usuario hace clic derecho en el bloque `System`
- **THEN** «Marcar para borrar» está deshabilitado y debajo se lee «Protegida: no se puede borrar»

#### Scenario: Dentro de una carpeta marcada
- **WHEN** `Developer` está marcada y el usuario abre el menú de `DerivedData`
- **THEN** «Marcar para borrar» está deshabilitado y debajo se lee «Ya incluida en una carpeta marcada»

### Requirement: Menú de «Otros ficheros»
En el menú contextual de «Otros ficheros», «Mostrar en Finder» / «Mostrar en el Explorador» y «Copiar ruta» SHALL aplicarse a su carpeta.

#### Scenario: Copiar la ruta de los ficheros sueltos
- **WHEN** el usuario elige «Copiar ruta» en el menú de «Otros ficheros» de `Library`
- **THEN** queda en el portapapeles la ruta `/Users/jomalopez/Library`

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

### Requirement: Carpetas sin permiso de un análisis abierto
Para un análisis abierto, el sistema SHALL devolver hasta un límite de 1 a 1 000 de sus carpetas sin permiso, cada una con su ruta completa y su motivo, y el total (RF-SCN-7). La respuesta MUST ser la misma en un análisis reabierto desde el guardado (RF-CCH-1) y MUST dejar fuera las carpetas ya borradas. Un límite fuera de rango MUST rechazarse con un código.

#### Scenario: Análisis recién hecho
- **WHEN** se piden, con límite 200, las carpetas sin permiso de un análisis que encontró 193 `restricted` y 4 `denied`
- **THEN** la respuesta trae 197 carpetas con su ruta y su motivo, y un total de 197

#### Scenario: Más carpetas que el límite
- **WHEN** se piden con límite 200 las carpetas sin permiso de un análisis que tiene 450
- **THEN** la respuesta trae 200 carpetas y un total de 450

#### Scenario: Análisis reabierto
- **WHEN** se piden las carpetas sin permiso de un análisis reabierto desde el guardado
- **THEN** la respuesta trae las mismas rutas y motivos que al terminar ese análisis

#### Scenario: Tras borrar una carpeta que las contenía
- **WHEN** se mueve a la Papelera una carpeta que contenía 3 de las carpetas sin permiso
- **THEN** la respuesta ya no trae esas 3, y el total y el recuento por motivo del resumen bajan en 3

#### Scenario: Límite fuera de rango
- **WHEN** se piden las carpetas sin permiso con límite 0 o 1 001
- **THEN** la petición se rechaza con el código de límite no válido

#### Scenario: Ruta en Windows 11
- **WHEN** en Windows 11 se piden las carpetas sin permiso de `C:\`
- **THEN** cada ruta usa `\` como separador, como `C:\System Volume Information`

### Requirement: Avisos del análisis en el Explorador
El acceso a los avisos de la cabecera SHALL abrir el diálogo «Avisos del análisis» (RF-SCN-7) con los avisos de carpetas sin permiso por motivo, como en Analizando, sus rutas agrupadas por motivo y el aviso de lo que no se recorre según el SO. Si hay más carpetas que las listadas, la lista MUST terminar con cuántas más hay. El diálogo MUST cerrarse con Esc, con la X o con «Cerrar» (su botón principal), devolviendo el foco al acceso, y sus textos MUST existir en español y en inglés (RNF-9).

#### Scenario: Aviso de lo que no se recorre
- **WHEN** se abre el diálogo en macOS o en Windows 11
- **THEN** incluye el mismo aviso de otros volúmenes que la pantalla Analizando de ese SO

#### Scenario: Muchas carpetas
- **WHEN** se abre el diálogo de un análisis con 450 carpetas sin permiso de un solo motivo
- **THEN** la lista muestra 200 rutas y termina con «Y 250 más.»

#### Scenario: Cerrar con el teclado
- **WHEN** el diálogo está abierto y el usuario pulsa Esc
- **THEN** se cierra y el foco vuelve al acceso de la cabecera

#### Scenario: Abrir sin nada resaltado
- **WHEN** el usuario abre el diálogo con un clic en el acceso de la cabecera
- **THEN** el foco está en el diálogo, ni «Cerrar» ni las acciones de los avisos salen resaltados, y «Cerrar» se ve como botón principal

### Requirement: Permisos desde los avisos del Explorador
Cada aviso de carpetas sin permiso del Explorador SHALL ofrecer el permiso que puede abrirlas mientras falte (RF-PER-1, RF-PER-2). Si el permiso ya está concedido, el aviso MUST sugerir reanalizar en lugar de ofrecer la acción del permiso.

#### Scenario: macOS sin «Acceso total al disco»
- **WHEN** en macOS sin «Acceso total al disco» se abre el diálogo de un análisis con 193 carpetas `restricted` y 4 `denied`
- **THEN** muestra «193 carpetas protegidas por macOS» con «Abrir Ajustes del Sistema» y «4 carpetas sin permiso de lectura», y las rutas en dos grupos, primero el de las protegidas por macOS
- **AND** «Abrir Ajustes del Sistema» abre el panel «Acceso total al disco» sin cerrar el análisis

#### Scenario: macOS con el permiso ya concedido
- **WHEN** en macOS con «Acceso total al disco» se abre el diálogo de un análisis con carpetas `restricted`
- **THEN** su aviso no ofrece «Abrir Ajustes del Sistema» y explica que, si el análisis se hizo sin el permiso, reanalizar leerá las que el permiso abre, y que las que protege SIP no se abren con ningún permiso

#### Scenario: Windows 11 sin elevar
- **WHEN** en Windows 11, sin elevar, se abre el diálogo de un análisis con 12 carpetas sin permiso
- **THEN** muestra «12 carpetas sin permiso de lectura» con «Ejecutar como administrador», que abre una confirmación que avisa de que la app se cerrará y de que el análisis se podrá volver a abrir desde Unidades

#### Scenario: Windows 11 elevada
- **WHEN** en Windows 11, elevada, se abre el diálogo de un análisis con carpetas sin permiso
- **THEN** su aviso no ofrece «Ejecutar como administrador» y sugiere reanalizar

### Requirement: Reparto del ancho entre el icicle y el panel
Cuando el icicle (640 px como mínimo) y el panel derecho (360 px como mínimo) caben lado a lado, el Explorador SHALL darle al panel, mientras el usuario no haya elegido otro ancho, el 25 % del ancho del Explorador, entre 360 px y 720 px, y el resto al icicle (RF-EXP-4). Si no caben, el panel MUST ir bajo el icicle, a todo el ancho y sin divisor.

#### Scenario: Ventana de 1440 px
- **WHEN** la ventana mide 1440 × 900 y el usuario no ha elegido un ancho
- **THEN** el panel mide 360 px, como hasta ahora

#### Scenario: Monitor grande
- **WHEN** la ventana mide 2560 × 1440 y el usuario no ha elegido un ancho
- **THEN** el panel mide el 25 % del ancho del Explorador (unos 620 px) y el icicle ocupa el resto

#### Scenario: Ventana muy ancha
- **WHEN** el Explorador mide más de 2880 px de ancho
- **THEN** el panel se queda en 720 px

#### Scenario: Ventana estrecha
- **WHEN** la ventana mide 960 px de ancho, el mínimo de la app
- **THEN** el panel va bajo el icicle a todo el ancho y no hay divisor

### Requirement: Ancho del panel arrastrable
Con el icicle y el panel lado a lado, el Explorador SHALL mostrar entre ambos un divisor vertical que cambia el ancho del panel al arrastrarlo: entre 360 px y el ancho que deja al icicle 640 px. El icicle MUST redibujarse con su nuevo ancho mientras se arrastra, sin animación. Un doble clic en el divisor MUST devolver el panel a su ancho automático.

#### Scenario: Ensanchar el panel
- **WHEN** la ventana mide 1440 px y el usuario arrastra el divisor 200 px hacia la izquierda
- **THEN** el panel mide 560 px y el icicle se estrecha en la misma medida

#### Scenario: Más allá de los límites
- **WHEN** el usuario arrastra el divisor más allá del mínimo del panel o del mínimo del icicle
- **THEN** el panel se queda en 360 px o en el ancho que deja al icicle 640 px, sin pasar de ahí

#### Scenario: Doble clic
- **WHEN** el usuario ha ensanchado el panel y hace doble clic en el divisor
- **THEN** el panel vuelve a su ancho automático

#### Scenario: Puntero sobre el divisor
- **WHEN** el puntero pasa sobre el hueco entre el icicle y el panel
- **THEN** el cursor indica redimensionar en horizontal y el divisor se resalta

#### Scenario: Igual en Windows 11
- **WHEN** el Explorador se abre en Windows 11 con la ventana a 1440 px
- **THEN** el divisor, sus límites y el doble clic se comportan como en macOS

### Requirement: Teclado del divisor del panel
El divisor SHALL ser un punto de tabulación propio entre el icicle y el panel, anunciado como separador vertical con el nombre «Ancho del panel» y el valor actual (RNF-7): ←/→ mueven el borde 16 px (64 px con Mayús), Fin lleva el panel al máximo e Inicio lo devuelve al ancho automático. Al tener el foco, MUST mostrarse resaltado con el foco visible.

#### Scenario: Ensanchar con el teclado
- **WHEN** el divisor tiene el foco con el panel en 360 px y el usuario pulsa ← tres veces
- **THEN** el panel mide 408 px y el lector de pantalla anuncia el nuevo valor

#### Scenario: Paso grande y extremos
- **WHEN** el usuario pulsa Mayús+→ con el panel en 400 px, y después Fin
- **THEN** el panel pasa a 360 px (el mínimo) y después al máximo

#### Scenario: Volver al automático con el teclado
- **WHEN** el panel tiene un ancho elegido y el usuario pulsa Inicio con el divisor enfocado
- **THEN** el panel vuelve a su ancho automático

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés
- **THEN** el divisor se anuncia como «Panel width»

### Requirement: Ancho del panel recordado
El ancho elegido con el divisor SHALL guardarse en la UI como proporción del ancho del Explorador y aplicarse en los siguientes Explorador y arranques. Con otro ancho de ventana, la proporción guardada MUST ajustarse a los mínimos sin cambiar lo guardado. Volver al ancho automático MUST borrar lo guardado.

#### Scenario: Al reabrir la app
- **WHEN** el usuario ensancha el panel, cierra la app y vuelve a abrir un análisis con la ventana del mismo tamaño
- **THEN** el panel tiene el ancho que eligió

#### Scenario: Otra ventana
- **WHEN** el panel se dejó en el 40 % con una ventana de 2560 px y ahora la ventana mide 1440 px
- **THEN** el panel mide el 40 % del Explorador si deja al icicle 640 px, o el ancho que se los deja si no

#### Scenario: Ventana estrecha y de nuevo ancha
- **WHEN** el usuario estrecha la ventana hasta que el panel baja bajo el icicle y luego la vuelve a ensanchar
- **THEN** el panel vuelve al lado del icicle con la proporción guardada

#### Scenario: Volver al automático
- **WHEN** el usuario vuelve al ancho automático y reabre la app en un monitor grande
- **THEN** el panel tiene el 25 % del ancho, entre 360 px y 720 px

### Requirement: Selector Icicle / Treemap
El Explorador SHALL ofrecer, junto a la ruta de navegación, un selector «Treemap» / «Icicle», con el treemap como primera opción, que cambia el mapa dibujado sin cambiar nada más (RF-EXP-8): foco, selección, marcadas, tarjeta, lista, «Para borrar» y leyenda MUST quedar igual. Al cambiar, MUST pedir al backend solo la vista del mismo foco con la profundidad del mapa elegido (8 niveles el icicle, 5 el treemap).

#### Scenario: Pasar al treemap con una selección y marcadas
- **WHEN** el foco es `Users`, la selección es `Library` y `Caches` está marcada, y el usuario elige «Treemap»
- **THEN** el treemap muestra `Users` como foco, `Library` con el anillo de seleccionado y `Caches` rayada, y la tarjeta, la lista y «Para borrar» no cambian

#### Scenario: Volver al icicle
- **WHEN** el usuario está en el treemap con el foco en `Downloads` y elige «Icicle»
- **THEN** el icicle muestra `Downloads` como foco con la misma selección

#### Scenario: Volver al icicle con un bloque que solo tiene el treemap
- **WHEN** el foco es `Macintosh HD` en el treemap, la selección es `DerivedData` (quinto nivel) y el usuario elige «Icicle»
- **THEN** el icicle muestra `Macintosh HD` como foco, al menos cinco filas y `DerivedData` con el anillo de seleccionado: el icicle tiene sitio para las filas de todo bloque del treemap

#### Scenario: Pasar al treemap con un bloque que solo tiene el icicle
- **WHEN** el foco es `Macintosh HD` en el icicle, la selección está en el séptimo nivel y el usuario elige «Treemap»
- **THEN** el treemap muestra `Macintosh HD` como foco y la selección pasa a su carpeta más cercana con bloque en el treemap

#### Scenario: Selector en inglés
- **WHEN** el idioma activo es el inglés
- **THEN** el selector se anuncia como «Map view» con las opciones «Treemap» e «Icicle», en ese orden

#### Scenario: Orden de las opciones
- **WHEN** el usuario mira el selector o lo recorre con el lector de pantalla
- **THEN** «Treemap» es la primera opción, a la izquierda, e «Icicle» la segunda

#### Scenario: Inicio y Fin en el selector
- **WHEN** el foco de teclado está en el selector y el usuario pulsa Inicio y después Fin
- **THEN** Inicio elige el treemap y Fin el icicle, y el foco sigue a la opción elegida

### Requirement: Vista del mapa recordada
La vista elegida en el selector SHALL recordarse entre arranques de la app y aplicarse a cualquier análisis que se abra después. Sin preferencia guardada, o con una ilegible, el Explorador MUST abrir con el treemap.

#### Scenario: Reabrir la app
- **WHEN** el usuario elige «Icicle», cierra la app y vuelve a abrir un análisis
- **THEN** el Explorador abre con el icicle

#### Scenario: Primera vez
- **WHEN** el usuario abre el Explorador sin haber elegido nunca una vista
- **THEN** el Explorador abre con el treemap

#### Scenario: Preferencia ilegible
- **WHEN** la vista guardada no es ni el icicle ni el treemap, o no se puede leer
- **THEN** el Explorador abre con el treemap y la app no falla

#### Scenario: Quien ya eligió el icicle
- **WHEN** el usuario eligió «Icicle» antes de este cambio y abre un análisis con la nueva versión
- **THEN** el Explorador abre con el icicle

### Requirement: Treemap anidado
El treemap SHALL dibujar una vista como la del icicle, pero con 5 niveles (el foco y 4 por debajo), como rectángulos anidados: el foco ocupa todo el mapa y cada carpeta lleva una franja de cabecera con su nombre y su tamaño y, debajo, sus hijos visibles como rectángulos de área proporcional a su tamaño, lo más cuadrados posible, de mayor a menor. Lo recortado por pequeño MUST dejar su hueco sin pintar.

#### Scenario: Foco en la raíz
- **WHEN** el foco es `Macintosh HD` (776 GB) y `Users` mide 530 GB
- **THEN** el rectángulo de `Users` ocupa ≈ 68 % del área bajo la cabecera del foco y es el primero, arriba a la izquierda

#### Scenario: Hueco de lo recortado
- **WHEN** una carpeta tiene hijos demasiado pequeños para la vista que suman el 10 % de su tamaño
- **THEN** sus hijos visibles ocupan ≈ 90 % del área bajo su cabecera y el resto queda vacío

#### Scenario: Carpeta sin sitio para su cabecera
- **WHEN** el rectángulo de una carpeta es demasiado pequeño para sus hijos o demasiado estrecho para el nombre en su cabecera
- **THEN** se pinta liso con el color de su tipo, sin texto y sin sus hijos, y su nombre y tamaño siguen en el tooltip y para el lector de pantalla

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco es una carpeta con 2.000 subcarpetas de igual tamaño
- **THEN** el treemap muestra solo la cabecera del foco y el área vacía bajo ella, sin error

#### Scenario: Carpeta con un solo hijo
- **WHEN** el foco tiene una única subcarpeta que contiene todo su tamaño
- **THEN** la subcarpeta ocupa toda el área bajo la cabecera del foco

### Requirement: Alto del treemap
El treemap SHALL ocupar el alto que queda en la columna del mapa con la ventana a su tamaño, sin crear scroll de página, y nunca menos de su alto mínimo. Al cambiar el tamaño de la ventana o el ancho del panel, MUST redibujarse con el nuevo tamaño sin pedir otra vista.

#### Scenario: Ventana maximizada
- **WHEN** la ventana mide 1440 × 900 y la vista es el treemap
- **THEN** el treemap llega hasta la leyenda y la página no tiene scroll vertical

#### Scenario: Ventana baja
- **WHEN** la ventana mide 1280 × 600 y la vista es el treemap
- **THEN** el treemap mide su alto mínimo, la leyenda y la ayuda de uso quedan debajo, la barra «Para borrar» empieza por debajo de ellas y la página se desplaza hasta la barra

#### Scenario: Arrastrar el divisor del panel
- **WHEN** el usuario arrastra el divisor del panel con el treemap a la vista
- **THEN** el treemap se redibuja con su nuevo ancho, sin pedir otra vista al backend

### Requirement: Entrar y subir en el treemap
En el treemap, un clic en una carpeta con algo dentro SHALL convertirla en el foco y seleccionarla, y un clic en un fichero grande, en una carpeta vacía o sin permiso o en «Otros ficheros» SHALL solo seleccionarlo (RF-EXP-2). Un clic en la cabecera del foco SHALL subir un nivel, y la cabecera MUST llevar «↑» cuando el foco no es la raíz. Un clic en el hueco de una carpeta actúa sobre esa carpeta; en el hueco del foco, solo lo selecciona.

#### Scenario: Entrar en una carpeta
- **WHEN** el foco es `Macintosh HD` y el usuario hace clic en `Users`
- **THEN** el foco pasa a `Users`, su cabecera lleva «↑» y la ruta de navegación es `Macintosh HD › Users`

#### Scenario: Subir desde la cabecera del foco
- **WHEN** el foco es `Downloads` y el usuario hace clic en su cabecera
- **THEN** el foco y la selección pasan a `jomalopez`

#### Scenario: Seleccionar un fichero grande
- **WHEN** el foco es `Downloads` y el usuario hace clic en `entrevista-completa.mov`
- **THEN** el foco sigue en `Downloads` y la tarjeta muestra el fichero

#### Scenario: Hueco del foco
- **WHEN** el usuario hace clic en el área vacía que deja lo recortado bajo la cabecera del foco
- **THEN** el foco no cambia y la selección pasa al foco

### Requirement: Teclado y alternativa accesible del treemap
El treemap SHALL manejarse con el teclado igual que el icicle (RF-EXP-7): un único punto de Tab que lleva al bloque activo; ←/→ al bloque anterior o siguiente del mismo nivel; ↓ al primer hijo visible; ↑ a su carpeta; Intro entra; Retroceso sube; Espacio marca o desmarca. Cada bloque dibujado MUST tener un elemento accesible con el mismo anuncio que en el icicle (RNF-7).

#### Scenario: Moverse entre hermanos
- **WHEN** el foco de teclado está en `Users` en el treemap y el usuario pulsa →
- **THEN** la selección pasa a `Applications` y la tarjeta la muestra

#### Scenario: Entrar con Intro y subir con Retroceso
- **WHEN** la selección es `Users` en el treemap y el usuario pulsa Intro y después Retroceso
- **THEN** el foco pasa a `Users` y después vuelve a `Macintosh HD`

#### Scenario: Un solo punto de tabulación
- **WHEN** el usuario recorre la pantalla con Tab con el treemap a la vista
- **THEN** el treemap recibe el foco una sola vez, tenga los bloques que tenga

#### Scenario: Anuncio de un bloque marcado
- **WHEN** `Developer` está marcada y el foco de teclado llega al bloque `DerivedData` (41,2 GB) del treemap
- **THEN** se anuncia «DerivedData, 41,2 GB, marcada»

#### Scenario: Bloque sin sitio
- **WHEN** una carpeta se pinta lisa por falta de sitio
- **THEN** sus hijos no tienen elemento accesible ni se llega a ellos con las flechas, y siguen en la lista de hijos del panel si son hijos del foco

### Requirement: Bloques del treemap como los del icicle
Los bloques del treemap SHALL pintarse y comportarse como los del icicle: color de su tipo (RF-EXP-3), fichero grande con icono y borde interior (RF-EXP-10), «Otros ficheros» atenuado, rayado de lo marcado y de lo que hay dentro de una marcada (RF-DEL-1), anillo del seleccionado, resaltado bajo el puntero, nombre y tamaño solo si caben, tooltip y menú contextual (RF-EXP-9).

#### Scenario: Fichero grande y ficheros sueltos
- **WHEN** el foco es `Downloads`, que contiene `entrevista-completa.mov` (12,1 GB) y 307 MB en ficheros sueltos
- **THEN** el fichero se pinta en Multimedia con su icono y su borde, y hay un bloque atenuado «Otros ficheros» de 307 MB

#### Scenario: Menú contextual en un bloque
- **WHEN** el usuario hace clic derecho en el bloque `DerivedData` del treemap
- **THEN** se selecciona y se abre el mismo menú que en el icicle, con «Marcar para borrar» y «Espacio», y el menú no borra nada

#### Scenario: Marcar desde el treemap
- **WHEN** el usuario marca `Developer` desde el treemap
- **THEN** `Developer` y todo lo que tiene dentro se ve rayado, y la barra «Para borrar» la incluye

#### Scenario: Tooltip
- **WHEN** el puntero se detiene sobre un bloque del treemap
- **THEN** se muestra el tooltip con su nombre, su tamaño y su ruta, sin tapar el bloque

### Requirement: Animación del treemap
Al cambiar de foco, el treemap SHALL animar los rectángulos desde la vista anterior a la nueva con la duración y la curva de `motion.resize`, y tras un borrado, deshacer o vaciar la Papelera, hacia los nuevos tamaños sin reanalizar (RF-DEL-4). Con «reducir movimiento» activo, MUST cambiar sin animación. Cambiar entre icicle y treemap no se anima.

#### Scenario: Entrar animado
- **WHEN** el usuario entra en `Users` en el treemap sin «reducir movimiento»
- **THEN** el rectángulo de `Users` crece hasta ocupar todo el mapa en ≈ 450 ms

#### Scenario: Tras borrar
- **WHEN** el usuario mueve a la Papelera `DerivedData` con el treemap a la vista
- **THEN** el treemap anima sus antepasados hacia los nuevos tamaños y `DerivedData` desaparece, sin reanalizar

#### Scenario: Reducir movimiento
- **WHEN** «reducir movimiento» está activo y el usuario entra en `Users` en el treemap
- **THEN** el treemap muestra la vista nueva directamente

### Requirement: Fluidez del treemap con árboles enormes
Con un árbol de 2 M de carpetas cargado, cambiar de foco y animar el treemap SHALL mantenerse a 60 fps: cada fotograma se dibuja en menos de 16 ms y la nueva vista aparece en menos de 100 ms desde el clic (RNF-2), en el MacBook y en el PC con Windows 11 de referencia.

#### Scenario: Navegación con el árbol enorme del backend simulado
- **WHEN** se navega por el árbol simulado de 2 M de carpetas en el navegador con el treemap
- **THEN** la mediana del tiempo de dibujo de un fotograma queda por debajo de 16 ms

#### Scenario: Navegación con un disco real
- **WHEN** se navega con el treemap por el análisis de la unidad de arranque en la app real, en macOS y en Windows 11
- **THEN** la animación no se entrecorta y cada vista nueva aparece en menos de 100 ms

### Requirement: Volver a analizar desde la tarjeta de selección
Cuando la selección es una carpeta que no es la raíz del análisis, la tarjeta de selección SHALL ofrecer «Volver a analizar esta carpeta», que hace lo mismo que la entrada del menú contextual. Para un fichero grande, «Otros ficheros» o la raíz MUST NOT ofrecerlo.

#### Scenario: Carpeta seleccionada
- **WHEN** la selección es `Downloads` y el usuario activa «Volver a analizar esta carpeta» en la tarjeta con el teclado
- **THEN** empieza el reanálisis de `Downloads`, como desde el menú

#### Scenario: Raíz seleccionada
- **WHEN** la selección es `Macintosh HD`
- **THEN** la tarjeta no ofrece la acción (para la unidad está «Reanalizar» en la cabecera)

### Requirement: Avance del reanálisis de una carpeta en el Explorador
Al volver a analizar una carpeta, el Explorador SHALL mostrar un diálogo modal con el nombre de la carpeta, el avance (ficheros y tamaño contados), la X y «Cancelar»; mientras está abierto no se puede marcar, borrar ni navegar. Cancelar, con «Cancelar», con la X o con Esc, MUST cerrar el diálogo sin cambiar nada de lo que se ve.

#### Scenario: Reanálisis en curso
- **WHEN** el usuario elige «Volver a analizar esta carpeta» en `~/Library`
- **THEN** aparece el diálogo «Volviendo a analizar «Library»» con los ficheros y el tamaño contados hasta ese momento, la X y «Cancelar», y el foco va al diálogo, sin ningún botón resaltado

#### Scenario: Cancelar con Esc
- **WHEN** el usuario pulsa Esc, la X o «Cancelar» durante el reanálisis
- **THEN** se cancela, el diálogo se cierra, el icicle y la lista siguen como estaban y el foco vuelve a donde estaba

### Requirement: Resultado del reanálisis de una carpeta en el Explorador
Al terminar el reanálisis, el Explorador SHALL actualizar el mapa, la lista, la tarjeta, la barra de la unidad y la cabecera con el árbol nuevo, y avisar del resultado: el tamaño de antes y el de ahora, o que la carpeta ya no existe. Un rechazo o un fallo MUST avisar con su motivo sin cambiar nada de lo que se ve.

#### Scenario: Carpeta que ha encogido
- **WHEN** termina el reanálisis de `node_modules`, que pasa de 1,8 GB a 0 B
- **THEN** el aviso dice «Carpeta actualizada: «node_modules»» con «Antes 1,8 GB · ahora 0 B», y los bloques de sus antepasados se redibujan con su tamaño nuevo

#### Scenario: Carpeta que ya no existe
- **WHEN** el reanálisis indica que `~/Downloads/viejo` ya no existe
- **THEN** el aviso dice que la carpeta ya no estaba y se ha quitado, y `viejo` desaparece del mapa y de la lista

#### Scenario: Operación en curso
- **WHEN** el reanálisis se rechaza con `busy`
- **THEN** un aviso de error dice que hay otra operación en curso y el árbol no cambia

#### Scenario: Resultado en inglés
- **WHEN** la app está en inglés y termina el reanálisis de `node_modules`
- **THEN** el aviso dice «Folder updated: “node_modules”» con «Before 1.8 GB · now 0 B»

### Requirement: Selección, foco y marcas tras volver a analizar
Tras volver a analizar una carpeta, el Explorador SHALL quitar de «Para borrar» las marcas de elementos que estaban dentro de ella (la marca de la propia carpeta se conserva con su tamaño nuevo), y si el foco o la selección estaban dentro, MUST pasar a la carpeta reanalizada. Las sugerencias, los avisos del análisis y «En Papelera» MUST volver a pedirse.

#### Scenario: Marcas dentro de la carpeta
- **GIVEN** `~/proyectos/web/node_modules` y `~/proyectos/web/dist` marcados para borrar
- **WHEN** el usuario vuelve a analizar `~/proyectos/web`
- **THEN** las dos marcas desaparecen de «Para borrar» y el lector de pantalla anuncia que se quitaron

#### Scenario: Reanalizar el foco
- **GIVEN** el foco del icicle en `~/Library/Developer`
- **WHEN** el usuario la vuelve a analizar desde el menú de su bloque
- **THEN** el foco y la selección siguen en `Developer`, y el mapa y la lista muestran su contenido nuevo

#### Scenario: Foco en una carpeta que ya no estaba
- **GIVEN** el foco del icicle en `~/Library/Developer`
- **WHEN** el usuario la vuelve a analizar y ya no existe
- **THEN** el foco y la selección pasan a `Library`

#### Scenario: Sugerencias tras reanalizar
- **WHEN** se vuelve a analizar una carpeta que contenía una sugerencia
- **THEN** las sugerencias se vuelven a pedir y el total de «Sugerencias» de la cabecera se actualiza

### Requirement: Informe guardado en la tarjeta de selección
Si la carpeta seleccionada tiene un informe de Claude guardado, la tarjeta de selección SHALL mostrar una línea «Informe de Claude · <hace cuánto>» que abre ese informe, esté la IA activada o no, sin lanzar Claude Code.

#### Scenario: Carpeta con informe
- **WHEN** se selecciona `~/Library/Developer`, que tiene un informe de hace 2 días
- **THEN** la tarjeta muestra «Informe de Claude · hace 2 días», y al pulsarla se abre el informe guardado

#### Scenario: Carpeta sin informe
- **WHEN** se selecciona una carpeta sin informe guardado
- **THEN** la tarjeta no muestra esa línea

#### Scenario: Teclado
- **WHEN** el usuario llega con Tab a la línea del informe y pulsa Intro
- **THEN** se abre el informe y, al cerrarlo, el foco vuelve a esa línea

### Requirement: Lienzo del mapa a la resolución de la pantalla
El lienzo del icicle y el del treemap SHALL tener tantos píxeles como píxeles físicos ocupan en la pantalla, sin que el navegador los reescale, con cualquier ancho de la ventana o del panel y con cualquier escalado del sistema (100 %, 150 %, 200 %).

#### Scenario: Columna del mapa con un ancho fraccionario en Retina
- **WHEN** la ventana mide 1440 × 900 en un Mac con pantalla Retina (escalado 2×), la vista es el treemap y la columna del mapa mide 989,64 px de ancho
- **THEN** el lienzo del treemap mide exactamente lo que ocupa en la pantalla, en píxeles físicos, y el navegador no lo reescala al pintarlo

#### Scenario: Escalado del 150 % en Windows
- **WHEN** Windows 11 está al 150 % y la columna del mapa empieza a medio píxel físico
- **THEN** el lienzo del mapa se pinta sin reescalar y los bordes de los bloques caen en píxeles físicos enteros

#### Scenario: Cambiar el ancho del panel
- **WHEN** el usuario arrastra el divisor del panel y la columna del mapa pasa a medir un ancho fraccionario cualquiera
- **THEN** el mapa se redibuja con el lienzo ajustado al nuevo ancho, sin reescalar y sin pedir otra vista al backend

### Requirement: Bordes de los bloques en píxeles enteros
Los bordes rectos de cada bloque del mapa (relleno, velo del interior de una carpeta del treemap, borde interior, anillo del seleccionado y rayado de lo marcado) SHALL caer en píxeles físicos enteros, de modo que un borde de 1 px se vea como una línea y no como una franja suavizada. El ajuste MUST NOT cambiar la disposición: cada borde se mueve como mucho un píxel físico.

#### Scenario: Borde de un bloque del treemap con coordenadas fraccionarias
- **WHEN** un bloque del treemap empieza en x = 412,37 px con un escalado de 2×
- **THEN** su relleno y su borde interior se dibujan desde un múltiplo de medio píxel CSS (un píxel físico entero), y el borde de 1 px ocupa una sola columna de píxeles físicos

#### Scenario: Bloques del icicle
- **WHEN** el icicle reparte el ancho y un bloque termina en x = 301,8 px
- **THEN** el borde de ese bloque cae en un píxel físico entero y el hueco con su hermano mide lo mismo que los demás huecos de la fila, con una diferencia máxima de un píxel físico

#### Scenario: La disposición no cambia
- **WHEN** se ajustan los bordes a píxeles físicos
- **THEN** los botones de la capa accesible, el orden de Tab, el tooltip y el menú contextual siguen correspondiendo a los mismos bloques que antes

### Requirement: Hueco alrededor de los hijos en el treemap
Dentro de una carpeta del treemap, sus hijos SHALL quedar rodeados por el mismo hueco oscuro que los separa entre sí, por los cuatro lados: entre el margen del color de la carpeta y sus hijos MUST haber ese hueco arriba, abajo, a la izquierda y a la derecha, sin que ningún hijo toque el margen de su carpeta. Lo que la vista deja fuera por pequeño MUST seguir dejando su hueco, al final.

#### Scenario: Carpeta con un solo hijo
- **WHEN** el treemap muestra `.colima`, cuyo único hijo `_lima` ocupa casi todo su tamaño
- **THEN** entre el margen de `.colima` y `_lima` hay el mismo hueco oscuro por los cuatro lados

#### Scenario: Hijo del mismo tipo que su carpeta
- **WHEN** `Development` (Desarrollo) contiene `work` y `personal`, también de Desarrollo
- **THEN** cada uno se distingue de `Development` por el hueco oscuro que los rodea, sin necesidad de un borde

#### Scenario: Lo recortado por pequeño
- **WHEN** una carpeta tiene hijos demasiado pequeños para la vista
- **THEN** su espacio queda como hueco oscuro al final del interior, como hasta ahora

### Requirement: Bordes del treemap sin tonos intermedios
Los bloques de carpeta del treemap SHALL dibujarse sin borde interior, de modo que cada borde sea un salto entre el color del bloque y el oscuro que lo rodea, como en el icicle. Solo MUST llevar borde interior los ficheros grandes (RF-EXP-10) y el bloque seleccionado (su anillo).

#### Scenario: Carpeta sin seleccionar
- **WHEN** el treemap dibuja `Library` sin seleccionar
- **THEN** su color llega hasta el hueco oscuro que la rodea, sin una franja de un tono intermedio entre los dos

#### Scenario: Fichero grande y selección
- **WHEN** el treemap dibuja el fichero `entrevista-completa.mov` y la carpeta seleccionada `Users`
- **THEN** el fichero lleva su borde interior y `Users` el anillo de seleccionado, como en el icicle

### Requirement: Alto y filas del icicle
El icicle SHALL ocupar el mismo alto que el treemap en la columna del mapa. Muestra las filas útiles: hasta la más profunda con algún bloque con sitio para su nombre, o hasta la del bloque seleccionado si está más abajo, sin bajar ninguna fila de su alto mínimo. La fila del foco MUST tener alto fijo y las demás MUST repartirse el resto. Al redimensionar, MUST recalcularse sin pedir otra vista.

#### Scenario: Ventana maximizada en la raíz
- **WHEN** la ventana mide 1440 × 900, la vista es el icicle y el foco es `Macintosh HD`
- **THEN** el icicle llega hasta la leyenda como el treemap, la página no tiene scroll vertical y se ven más de 4 filas si hay bloques con nombre en ellas

#### Scenario: Filas sin nombres
- **WHEN** a partir de cierta fila ningún bloque tiene sitio para su nombre
- **THEN** esa fila y las de debajo no se dibujan y las filas que quedan se estiran para llenar el alto

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco es una carpeta con 2.000 subcarpetas de igual tamaño
- **THEN** el icicle muestra solo la fila del foco con su alto fijo y el resto del alto vacío, sin error

#### Scenario: Ventana baja
- **WHEN** la ventana mide 1280 × 600 y hay más filas útiles de las que caben a su alto mínimo
- **THEN** el icicle mide su alto mínimo, muestra solo las filas que caben y ninguna fila mide menos que su alto mínimo

#### Scenario: Selección en una fila que deja de caber
- **WHEN** la selección está en la octava fila y el usuario reduce la ventana hasta que el icicle mide su alto mínimo y solo caben 6 filas
- **THEN** la selección pasa a su carpeta más cercana con bloque en las filas visibles y la tarjeta la muestra

#### Scenario: Arrastrar el divisor del panel
- **WHEN** el usuario estrecha el mapa con el divisor del panel y una fila se queda sin bloques con sitio para su nombre
- **THEN** el icicle deja de dibujar esa fila sin pedir otra vista al backend

#### Scenario: Igual en macOS y en Windows 11
- **WHEN** se abre el mismo análisis con el icicle en macOS y en Windows 11 con la ventana del mismo tamaño
- **THEN** el icicle muestra las mismas filas con el mismo reparto del alto

### Requirement: Texto de la cabecera del treemap centrado
En la franja de cabecera de una carpeta del treemap, el texto («nombre · tamaño», con «↑ » delante en el foco que no es la raíz) SHALL quedar centrado en vertical: el centro de sus mayúsculas MUST coincidir con el centro de la parte visible de la franja, con un margen de un píxel físico. Si el bloque está seleccionado, la parte visible es la franja menos el anillo de seleccionado de arriba. El nombre y el tamaño MUST compartir la misma línea base.

#### Scenario: Cabecera de una carpeta anidada
- **WHEN** el treemap muestra la cabecera de `Library` (sin seleccionar) con «Library 201 GB»
- **THEN** hay el mismo espacio entre la parte de arriba de la franja y las mayúsculas que entre su línea base y la parte de abajo de la franja

#### Scenario: Cabecera del foco seleccionado
- **WHEN** el usuario entra en `Users` y el foco queda seleccionado, con su anillo blanco
- **THEN** «↑ Users 530 GB» queda centrado entre el anillo de arriba y la parte de abajo de la franja, sin tocar el anillo

#### Scenario: En macOS y en Windows
- **WHEN** el treemap se ve en macOS a 2× y en Windows 11 con otra escala (por ejemplo 2,1 con el texto de Windows al 105 %)
- **THEN** el texto de las cabeceras queda centrado igual en los dos, porque se mide con las letras del sistema

### Requirement: Interruptor del tooltip
El Explorador SHALL ofrecer, a la derecha del selector «Treemap / Icicle», un botón de dos estados solo con icono que activa o desactiva el tooltip de los bloques en los dos mapas a la vez (RF-EXP-11). MUST tener un nombre accesible fijo, anunciar si está activado, ser un punto de Tab operable con Espacio e Intro, tener el mismo alto que el selector y cambiar de icono con el estado. Está activado por defecto.

#### Scenario: Desactivar el tooltip
- **WHEN** el tooltip está activado y el usuario pulsa el interruptor
- **THEN** el interruptor se anuncia como no pulsado, su icono pasa al tachado y, al volver al mapa, ningún bloque muestra tooltip

#### Scenario: Volver a activarlo
- **WHEN** el tooltip está desactivado y el usuario pulsa el interruptor
- **THEN** el interruptor se anuncia como pulsado y el tooltip vuelve a aparecer al dejar el puntero sobre un bloque

#### Scenario: Un solo estado para los dos mapas
- **WHEN** el usuario desactiva el tooltip en el treemap y elige «Icicle»
- **THEN** el icicle tampoco muestra tooltip y el interruptor sigue desactivado

#### Scenario: Teclado
- **WHEN** el foco del teclado está en el selector «Treemap / Icicle» y el usuario pulsa Tab y después Espacio
- **THEN** el foco pasa al interruptor, con el anillo de foco, y Espacio cambia su estado

#### Scenario: Nombre en los dos idiomas
- **WHEN** el lector de pantalla llega al interruptor con la app en español y después en inglés
- **THEN** lo anuncia como botón «Detalles al pasar el puntero» o «Details on hover», pulsado o no según el estado

#### Scenario: En macOS y en Windows 11
- **WHEN** se abre el Explorador en macOS y en Windows 11
- **THEN** el interruptor está a la derecha del selector, con el mismo alto, y funciona igual en los dos

### Requirement: Interruptor del tooltip recordado
El estado del interruptor del tooltip SHALL recordarse entre arranques de la app y aplicarse a cualquier análisis que se abra después. Sin preferencia guardada, o con una ilegible, el tooltip MUST estar activado.

#### Scenario: Reabrir la app
- **WHEN** el usuario desactiva el tooltip, cierra la app y vuelve a abrir un análisis
- **THEN** el interruptor está desactivado y no aparece el tooltip

#### Scenario: Primera vez
- **WHEN** el usuario abre el Explorador sin haber tocado nunca el interruptor
- **THEN** el tooltip está activado, como antes de este cambio

#### Scenario: Preferencia ilegible
- **WHEN** el estado guardado no es ni activado ni desactivado, o no se puede leer ni guardar
- **THEN** el tooltip está activado y la app no falla
