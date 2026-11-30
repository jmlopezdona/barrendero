## MODIFIED Requirements

### Requirement: Tooltip
El componente de tooltip SHALL mostrar un nombre, un tamaño en monoespaciada y una ruta recortada por el centro, sobre `bg.raised` con `shadow.menu`, en una posición dada. MUST colocarse dentro de los límites que se le indiquen, desplazándose al otro lado del punto si no cabe, y MUST tener `role="tooltip"`. Si no cabe ni debajo ni encima del bloque que se le da, MUST colocarse debajo o encima del punto, sin taparlo.

#### Scenario: Junto al borde derecho
- **WHEN** se coloca a 20 px del borde derecho de sus límites
- **THEN** aparece a la izquierda del punto, entero dentro de los límites

#### Scenario: Ruta larga
- **WHEN** la ruta no cabe en el ancho máximo
- **THEN** se recorta por el centro con puntos suspensivos y conserva el principio y el nombre final

#### Scenario: Bloque tan alto como sus límites
- **WHEN** el bloque que se le da ocupa todo el alto de sus límites y el punto está en su mitad superior
- **THEN** aparece debajo del punto, separado por el hueco, sin taparlo y entero dentro de los límites
