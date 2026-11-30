## ADDED Requirements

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
