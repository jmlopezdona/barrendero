## MODIFIED Requirements

### Requirement: Tooltip de bloque
Al dejar el puntero sobre un bloque, el Explorador SHALL mostrar un tooltip con su nombre, su tamaño y su ruta completa, y MUST ocultarlo al salir del icicle, al hacer clic o al pulsar Esc. El tooltip no tapa el bloque bajo el puntero ni se sale de la ventana. Si el bloque no le deja sitio ni debajo ni encima (una carpeta que ocupa casi todo el alto del mapa), el tooltip MUST colocarse junto al puntero, debajo o, si no cabe, encima, sin taparlo y entero dentro del mapa.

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
