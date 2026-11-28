# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
