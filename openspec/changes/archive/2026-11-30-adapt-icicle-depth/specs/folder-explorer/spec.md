## MODIFIED Requirements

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

### Requirement: Vista rápida con árboles enormes
Calcular una vista SHALL tardar menos de 16 ms (un fotograma) en un árbol de 5 millones de nodos, en el MacBook y en el PC con Windows 11 de referencia, para que la navegación del icicle pueda ir a 60 fps (RNF-2).

#### Scenario: Medición en ambas máquinas
- **WHEN** se mide la vista de la raíz y de una carpeta profunda de un árbol sintético de 5 millones de nodos con profundidad 8, en compilación optimizada
- **THEN** la mediana queda por debajo de 16 ms en macOS y en Windows 11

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

## ADDED Requirements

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
