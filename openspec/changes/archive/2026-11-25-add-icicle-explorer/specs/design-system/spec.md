## ADDED Requirements

### Requirement: Leyenda de tipos
El componente de leyenda SHALL mostrar una lista de elementos, cada uno con una muestra de color tomada de un token y su nombre recibido como texto, y opcionalmente un elemento con el icono de fichero en lugar de la muestra. Las muestras MUST ser decorativas para el lector de pantalla, que lee la lista con su nombre accesible.

#### Scenario: Leyenda del Explorador
- **WHEN** se muestra con los seis tipos y el elemento de fichero
- **THEN** cada tipo tiene su muestra `kind.*` y el último elemento lleva el icono de fichero y el texto recibido («Fichero ≥ 1 GB»)

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la leyenda con y sin el elemento de fichero

### Requirement: Tooltip
El componente de tooltip SHALL mostrar un nombre, un tamaño en monoespaciada y una ruta recortada por el centro, sobre `bg.raised` con `shadow.menu`, en una posición dada. MUST colocarse dentro de los límites que se le indiquen, desplazándose al otro lado del punto si no cabe, y MUST tener `role="tooltip"`.

#### Scenario: Junto al borde derecho
- **WHEN** se coloca a 20 px del borde derecho de sus límites
- **THEN** aparece a la izquierda del punto, entero dentro de los límites

#### Scenario: Ruta larga
- **WHEN** la ruta no cabe en el ancho máximo
- **THEN** se recorta por el centro con puntos suspensivos y conserva el principio y el nombre final

## MODIFIED Requirements

### Requirement: Ruta de navegación
La ruta de navegación SHALL mostrar cada nivel como un botón con separadores, marcar el nivel actual con `aria-current="page"` y estar dentro de una región de navegación con nombre accesible. Un nivel más ancho que `crumb.max` MUST recortarse con puntos suspensivos y mostrar el nombre completo al dejar el puntero encima; los niveles que no caben en una línea pasan a la siguiente.

#### Scenario: Subir a un antepasado
- **WHEN** el usuario activa el nivel «Users» en la ruta «Macintosh HD › Users › Library»
- **THEN** la ruta notifica que se ha elegido «Users»

#### Scenario: Nivel actual
- **WHEN** se muestra la ruta
- **THEN** el último nivel se pinta con `bg.raised` y `text.primary`, se anuncia como página actual y los separadores no se anuncian

#### Scenario: Nombre muy largo
- **WHEN** un nivel se llama con un nombre de 200 caracteres
- **THEN** ocupa como mucho `crumb.max` en una sola línea, termina en «…» y su nombre completo está en el `title` y en el nombre accesible
