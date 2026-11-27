## ADDED Requirements

### Requirement: Tarjeta de sugerencia
La UI SHALL ofrecer una tarjeta de sugerencia presentacional con casilla, título, badge «Seguro» o «Revisar», la carpeta en monoespaciada recortada por el centro (completa en el `title`), una explicación opcional y el tamaño en monoespaciada a la derecha. Seleccionada, el borde SHALL ser de acento. La casilla MUST tener el título como nombre accesible y la etiqueta, la carpeta y el tamaño como descripción. Recibe los textos ya formateados.

#### Scenario: Seleccionada y sin seleccionar
- **WHEN** se muestra «Xcode DerivedData» seleccionada y «Xcode Archives» sin seleccionar
- **THEN** la primera lleva la casilla marcada y el borde de acento, y la segunda la casilla vacía y el borde normal, como en `docs/design-hifi/04-sugerencias-macos.png`

#### Scenario: Activar la casilla
- **WHEN** el usuario pulsa la casilla o Espacio con ella enfocada
- **THEN** la tarjeta avisa del cambio una sola vez y no hace nada más

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la tarjeta segura y para revisar, seleccionada y sin seleccionar, con una carpeta larga y sin explicación

### Requirement: Resumen de la selección
La UI SHALL ofrecer un resumen presentacional de lo seleccionado sobre una tarjeta de acento: la etiqueta «Seleccionado», el total en monoespaciada grande con `accent`, una línea de detalle, dos acciones secundarias («Solo las seguras», «Ninguna»), la acción principal («Revisar y borrar…», que puede estar deshabilitada) y una nota en `text.secondary`. El total y la línea de detalle SHALL anunciarse como estado al cambiar.

#### Scenario: Con selección
- **WHEN** recibe «116 GB» y «5 de 8 sugerencias · hasta 328 GB libres al borrarlas»
- **THEN** los muestra como en `docs/design-hifi/04-sugerencias-macos.png`, con la acción principal habilitada

#### Scenario: Sin selección
- **WHEN** recibe «0 B» y la acción principal deshabilitada
- **THEN** la acción principal está deshabilitada y no avisa al pulsarla

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el resumen con selección, sin selección y ocupado

## MODIFIED Requirements

### Requirement: Lista de rutas a borrar
La UI SHALL ofrecer una lista de rutas con su tamaño para la confirmación de borrado: cada ruta completa en monoespaciada sobre `bg.code`, recortada por el centro si no cabe (completa en el `title` y para el lector de pantalla), con el tamaño alineado a la derecha. Cada fila MAY llevar además un título encima de la ruta (en la tipografía de la interfaz) y un detalle tras la ruta (p. ej. «23 carpetas»), que también forman parte de lo que oye el lector de pantalla. Con muchas rutas, la lista MUST tener alto máximo y desplazamiento propio. Es presentacional: recibe los textos ya formateados.

#### Scenario: Dos rutas
- **WHEN** recibe `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB)
- **THEN** muestra las dos filas con la ruta a la izquierda y el tamaño a la derecha, como en `03.3-confirmar.png`

#### Scenario: Ruta larga
- **WHEN** una ruta es más ancha que la lista
- **THEN** se recorta por el centro con «…», conserva el nombre final y el tamaño sigue visible

#### Scenario: Filas con título y detalle
- **WHEN** recibe «node_modules» con la ruta `~/Development`, el detalle «23 carpetas» y 18,4 GB
- **THEN** la fila muestra el título encima, la ruta con su detalle debajo y el tamaño a la derecha, y el lector de pantalla oye el título, la ruta, el detalle y el tamaño

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la lista con dos rutas, con rutas largas, con 17 rutas y con filas con título y detalle
