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
Dado un análisis abierto, una carpeta como foco y una profundidad de 2 a 5 niveles, el sistema SHALL devolver la lista plana de bloques visibles: el foco en el nivel 0 con posición 0 y ancho 1, y bajo cada bloque sus hijos, de mayor a menor, con posición y ancho relativos al foco proporcionales a su tamaño (RF-EXP-1).

#### Scenario: Foco en la raíz con 4 niveles
- **WHEN** se pide la vista de la raíz de `Macintosh HD` (776 GB) con profundidad 4 y `Users` mide 530 GB
- **THEN** la vista tiene bloques en los niveles 0 a 3, el primero es la raíz con posición 0 y ancho 1, y `Users` está en el nivel 1 con posición 0 y ancho ≈ 0,683

#### Scenario: Hermanos contiguos
- **WHEN** una carpeta de la vista tiene hijos visibles
- **THEN** sus hijos aparecen en orden de tamaño descendente, el primero empieza en la posición de la carpeta y cada uno empieza donde termina el anterior

#### Scenario: Profundidad fuera de rango
- **WHEN** se pide una vista con profundidad 1 o 6
- **THEN** la petición se rechaza con el motivo «profundidad no válida» y no se devuelve ninguna vista

#### Scenario: Foco en un fichero
- **WHEN** se pide una vista cuyo foco es un fichero grande
- **THEN** la petición se rechaza con el motivo «no es una carpeta»

### Requirement: Recorte de bloques pequeños
Los bloques más estrechos que la fracción mínima pedida SHALL omitirse junto con sus descendientes. La fracción no puede ser menor que el 0,3 % del foco, de modo que una vista con 5 niveles nunca supera los 1.400 bloques, tenga el árbol los nodos que tenga.

#### Scenario: Fracción demasiado pequeña
- **WHEN** se pide una vista con una fracción mínima del 0,1 %
- **THEN** la petición se rechaza con el motivo «fracción no válida» y no se devuelve ninguna vista

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco tiene 2.000 subcarpetas de igual tamaño
- **THEN** la vista no contiene ninguna de ellas, solo el foco

#### Scenario: Árbol de millones de nodos
- **WHEN** se pide la vista de la raíz de un árbol de 5 millones de nodos con profundidad 5
- **THEN** la vista tiene como mucho 1.400 bloques

### Requirement: Bloque «Otros ficheros»
Bajo cada carpeta de la vista, los ficheros sueltos que no llegan al umbral de fichero grande SHALL aparecer como un bloque «Otros ficheros», ordenado por tamaño con sus hermanos y sujeto al mismo recorte. Este bloque no es un nodo: no tiene identificador, hijos ni detalle, no puede ser foco y su tipo es el de su carpeta. El sistema lo marca como tal sin darle nombre, y la interfaz lo nombra en el idioma activo («Otros ficheros» / «Other files»).

#### Scenario: Descargas con ficheros sueltos
- **WHEN** `~/Downloads` (48,3 GB) tiene 307 MB en ficheros sueltos y es el foco
- **THEN** la vista incluye bajo `Downloads` un bloque «Otros ficheros» de 307 MB, después de sus hermanos mayores

#### Scenario: Sin ficheros sueltos
- **WHEN** una carpeta no tiene ficheros sueltos
- **THEN** la vista no incluye bloque «Otros ficheros» bajo ella

### Requirement: Datos de cada bloque
Cada bloque de la vista SHALL incluir su identificador de nodo (salvo «Otros ficheros»), su nivel, el bloque padre, su nombre, su tamaño en disco, su tipo y si es un fichero grande, si tiene hijos y si no se pudo leer (RF-EXP-10).

#### Scenario: Fichero grande en la vista
- **WHEN** la vista incluye `entrevista-completa.mov` (12,1 GB)
- **THEN** su bloque indica que es un fichero, sin hijos, con tipo Multimedia y tamaño 12,1 GB

#### Scenario: Carpeta sin permiso
- **WHEN** la vista incluye una carpeta que no se pudo leer durante el análisis
- **THEN** su bloque lo indica y no tiene hijos

### Requirement: Ruta del foco en la vista
Cada vista SHALL incluir la cadena de carpetas desde la raíz analizada hasta el foco, con el identificador y el nombre de cada una, para que la interfaz pueda mostrar la ruta de navegación (RF-EXP-2) sin más peticiones.

#### Scenario: Foco profundo
- **WHEN** se pide la vista de `/Users/ana/Library/Developer`
- **THEN** la vista incluye, en orden, la raíz, `Users`, `ana`, `Library` y `Developer`

#### Scenario: Foco en la raíz
- **WHEN** se pide la vista de la raíz
- **THEN** la cadena tiene un solo elemento, la raíz

### Requirement: Resumen del árbol analizado
Para un análisis abierto, el sistema SHALL devolver el identificador de la raíz, la ruta analizada, si el análisis es completo o parcial, el tamaño total, los ficheros, las carpetas, las carpetas sin permiso y la versión actual del árbol.

#### Scenario: Análisis parcial
- **WHEN** se pide el resumen de un análisis que se paró a mitad
- **THEN** indica que es parcial y sus totales son los de lo recorrido

### Requirement: Detalle de un nodo
Para un nodo de un análisis abierto, el sistema SHALL devolver su nombre, su ruta completa, su tamaño en disco, sus ficheros y carpetas, su tipo y si es un fichero grande o una carpeta sin permiso.

#### Scenario: Carpeta en macOS
- **WHEN** se pide el detalle de `Developer` dentro de `/Users/ana/Library`
- **THEN** la ruta es `/Users/ana/Library/Developer` y el tipo es Desarrollo

#### Scenario: Carpeta en Windows 11
- **WHEN** se pide el detalle de `Local` dentro de `C:\Users\ana\AppData`
- **THEN** la ruta es `C:\Users\ana\AppData\Local` y el tipo es Cachés

### Requirement: Versión del árbol en cada vista
Cada vista SHALL indicar la versión del árbol con la que se calculó, la misma que da el resumen, para que la interfaz pueda descartar vistas calculadas antes de un cambio del árbol.

#### Scenario: Vista y resumen coinciden
- **WHEN** se piden el resumen y una vista sin cambios en el árbol entre medias
- **THEN** las dos indican la misma versión

### Requirement: Análisis cerrado o nodo inexistente
Las peticiones de resumen, vista o detalle SHALL rechazarse si el análisis ya no está abierto (cerrado, sustituido por otro o todavía en curso) o si el nodo no existe en su árbol. El motivo MUST comunicarse como un código, no como un texto en un idioma concreto, para que la interfaz lo explique en el idioma activo.

#### Scenario: Análisis cerrado
- **WHEN** se pide una vista de un análisis después de cerrarlo
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

#### Scenario: Análisis en curso
- **WHEN** se pide el resumen de un análisis que todavía no ha terminado
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

#### Scenario: Nodo inexistente
- **WHEN** se pide el detalle de un identificador mayor que el número de nodos del árbol
- **THEN** la petición se rechaza con el motivo «nodo inexistente»

### Requirement: Vista rápida con árboles enormes
Calcular una vista SHALL tardar menos de 16 ms (un fotograma) en un árbol de 5 millones de nodos, en el MacBook y en el PC con Windows 11 de referencia, para que la navegación del icicle pueda ir a 60 fps (RNF-2).

#### Scenario: Medición en ambas máquinas
- **WHEN** se mide la vista de la raíz y de una carpeta profunda de un árbol sintético de 5 millones de nodos con profundidad 5, en compilación optimizada
- **THEN** la mediana queda por debajo de 16 ms en macOS y en Windows 11
