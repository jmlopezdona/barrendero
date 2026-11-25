## ADDED Requirements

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
El Explorador SHALL dibujar el foco como un icicle de 4 niveles: el foco ocupa todo el ancho en la fila superior y, bajo cada bloque, sus hijos visibles de mayor a menor con un ancho proporcional a su tamaño, tal como llegan en la vista del backend (RF-EXP-1). Los bloques demasiado estrechos MUST omitirse dejando su hueco. Cada bloque MUST mostrar su nombre y su tamaño cuando es lo bastante ancho para leerlos, y ningún texto cuando no lo es.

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
El Explorador SHALL mostrar, como única columna junto al icicle, una tarjeta con el elemento seleccionado: color de su tipo, nombre, ruta completa (recortada si no cabe, completa para el lector de pantalla), tamaño, porcentaje que supone del disco, nombre del tipo y, si es un fichero grande, la badge «Fichero» (RF-EXP-4 en su parte de selección). Para «Otros ficheros», MUST mostrar el nombre, el tamaño, el porcentaje y el tipo, y como ruta la de su carpeta.

#### Scenario: Raíz seleccionada en macOS
- **WHEN** la selección es `Macintosh HD` (776 GB de un disco de 995 GB)
- **THEN** la tarjeta muestra «Macintosh HD», «/», «776 GB» y «78,0 % del disco · Sistema»

#### Scenario: Fichero seleccionado
- **WHEN** la selección es `entrevista-completa.mov`
- **THEN** la tarjeta muestra la badge «Fichero», la ruta `/Users/jomalopez/Downloads/entrevista-completa.mov` y «1,2 % del disco · Multimedia»

#### Scenario: Ruta en Windows 11
- **WHEN** la selección es `AppData` de `C:\Users\ana`
- **THEN** la ruta mostrada es `C:\Users\ana\AppData`

### Requirement: Tooltip de bloque
Al dejar el puntero sobre un bloque, el Explorador SHALL mostrar un tooltip con su nombre, su tamaño y su ruta completa, y MUST ocultarlo al salir del icicle, al hacer clic o al pulsar Esc. El tooltip no tapa el bloque bajo el puntero ni se sale de la ventana.

#### Scenario: Bloque sin etiqueta
- **WHEN** el puntero está sobre un bloque demasiado estrecho para su etiqueta
- **THEN** el tooltip muestra su nombre, tamaño y ruta

#### Scenario: Cerca del borde
- **WHEN** el puntero está sobre el último bloque de la derecha
- **THEN** el tooltip se coloca hacia la izquierda y queda entero dentro de la ventana

### Requirement: Barra de espacio de la unidad
El Explorador SHALL mostrar el espacio libre de la unidad sobre su total y una barra con «En uso» y «Libre» con sus tamaños (RF-EXP-5 sin los segmentos de borrado, que llegan con el hito 2). Los datos MUST ser los de la unidad tal como la lista el sistema al abrir el Explorador.

#### Scenario: Macintosh HD
- **WHEN** se abre el Explorador de `Macintosh HD` con 212 GB libres de 995 GB
- **THEN** se lee «212 GB libres de 995 GB» y la barra muestra «En uso» y «Libre 212 GB»

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema al abrir el Explorador
- **THEN** el Explorador funciona con el árbol, nombra la unidad por su ruta y no muestra la barra de espacio

### Requirement: Cabecera del Explorador
La cabecera SHALL mostrar el botón de la app, que vuelve a Unidades y cierra el análisis; el nombre de la unidad; cuánto hace del análisis y cuántos ficheros contó; la indicación «Análisis parcial» cuando lo es; y «Reanalizar», que cierra el análisis y vuelve a analizar la misma unidad.

#### Scenario: Volver a Unidades
- **WHEN** el usuario pulsa el botón de la app
- **THEN** se cierra el análisis, se libera su árbol y se muestra Unidades

#### Scenario: Reanalizar
- **WHEN** el usuario pulsa «Reanalizar»
- **THEN** se cierra el análisis y se abre la pantalla Analizando de la misma unidad

### Requirement: Teclado en el icicle
El icicle SHALL ser un único punto de tabulación que lleva al bloque activo (al entrar, el seleccionado), con estas teclas (RF-EXP-7 sin Espacio, que llega con el marcado): ←/→ mueven la selección al bloque anterior o siguiente de la misma fila; ↓ selecciona el primer hijo visible; ↑ selecciona el bloque de arriba; Intro sobre un bloque con subcarpetas lo convierte en el foco; Retroceso sube el foco un nivel. El bloque activo MUST tener foco visible.

#### Scenario: Moverse por una fila
- **WHEN** el foco de teclado está en `Users` y el usuario pulsa →
- **THEN** la selección pasa a `Applications` y la tarjeta de selección lo muestra

#### Scenario: Entrar con Intro y subir con Retroceso
- **WHEN** la selección es `Users` y el usuario pulsa Intro y después Retroceso
- **THEN** el foco pasa a `Users` y después vuelve a `Macintosh HD`

#### Scenario: Un solo punto de tabulación
- **WHEN** el usuario recorre la pantalla con Tab
- **THEN** el icicle recibe el foco una sola vez, tenga los bloques que tenga

### Requirement: Alternativa accesible al Canvas
Cada bloque visible SHALL tener un elemento accesible equivalente que el lector de pantalla anuncia con su nombre, su tamaño y si es un fichero, «Otros ficheros» o una carpeta sin permiso (RNF-7). Los cambios de foco MUST anunciarse con el nombre de la nueva carpeta.

#### Scenario: Lector de pantalla sobre un fichero
- **WHEN** el foco de teclado llega a `entrevista-completa.mov`
- **THEN** se anuncia «Fichero entrevista-completa.mov, 12,1 GB»

#### Scenario: Cambio de foco anunciado
- **WHEN** el foco pasa a `Users`
- **THEN** el lector de pantalla anuncia que se muestra `Users`

### Requirement: Animación entre focos
Al cambiar de foco, el icicle SHALL animar posiciones y anchos de los bloques desde la vista anterior a la nueva con la duración y curva de `motion.resize`; con «reducir movimiento» activo, MUST cambiar sin animación.

#### Scenario: Entrar animado
- **WHEN** el usuario entra en `Users` sin «reducir movimiento»
- **THEN** `Users` crece hasta ocupar la fila superior en ≈ 450 ms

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
