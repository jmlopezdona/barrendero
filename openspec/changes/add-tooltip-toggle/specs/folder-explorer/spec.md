## MODIFIED Requirements

### Requirement: Tooltip de bloque
Al dejar el puntero sobre un bloque, el Explorador SHALL mostrar un tooltip con su nombre, su tamaño y su ruta completa, y MUST ocultarlo al salir del icicle, al hacer clic o al pulsar Esc. El tooltip no tapa el bloque bajo el puntero ni se sale de la ventana. Si el bloque no le deja sitio ni debajo ni encima (una carpeta que ocupa casi todo el alto del mapa), el tooltip MUST colocarse junto al puntero, debajo o, si no cabe, encima, sin taparlo y entero dentro del mapa. Con el interruptor del tooltip desactivado, el Explorador MUST NOT mostrar el tooltip de ningún bloque.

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

## ADDED Requirements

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
