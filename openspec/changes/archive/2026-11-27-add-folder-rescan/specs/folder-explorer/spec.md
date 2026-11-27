# Spec Delta

## MODIFIED Requirements

### Requirement: Menú contextual
Un clic derecho en un bloque del icicle o en una fila, o `Shift+F10` o la tecla de menú con uno activo, SHALL seleccionarlo y abrir un menú con su nombre, tamaño y ruta, y «Marcar para borrar» (o «Quitar de «Para borrar»», atajo «Espacio»), «Mostrar en Finder» o «en el Explorador», «Copiar ruta» (RF-EXP-9) y, en una carpeta que no es la raíz, «Volver a analizar esta carpeta» (RF-SYN-1). El menú SHALL NOT borrar nada.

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
- **THEN** «Marcar para borrar» estaba deshabilitado, el menú no ofrecía «Volver a analizar esta carpeta» y Finder muestra la carpeta `Library`

#### Scenario: Fichero grande y raíz
- **WHEN** el usuario abre el menú de `entrevista-completa.mov` o del bloque raíz `Macintosh HD`
- **THEN** el menú no ofrece «Volver a analizar esta carpeta»

#### Scenario: Menú en el treemap
- **WHEN** el usuario hace clic derecho en el bloque `node_modules` del treemap
- **THEN** el menú ofrece «Volver a analizar esta carpeta», igual que en el icicle

## ADDED Requirements

### Requirement: Volver a analizar desde la tarjeta de selección
Cuando la selección es una carpeta que no es la raíz del análisis, la tarjeta de selección SHALL ofrecer «Volver a analizar esta carpeta», que hace lo mismo que la entrada del menú contextual. Para un fichero grande, «Otros ficheros» o la raíz MUST NOT ofrecerlo.

#### Scenario: Carpeta seleccionada
- **WHEN** la selección es `Downloads` y el usuario activa «Volver a analizar esta carpeta» en la tarjeta con el teclado
- **THEN** empieza el reanálisis de `Downloads`, como desde el menú

#### Scenario: Raíz seleccionada
- **WHEN** la selección es `Macintosh HD`
- **THEN** la tarjeta no ofrece la acción (para la unidad está «Reanalizar» en la cabecera)

### Requirement: Avance del reanálisis de una carpeta en el Explorador
Al volver a analizar una carpeta, el Explorador SHALL mostrar un diálogo modal con el nombre de la carpeta, el avance (ficheros y tamaño contados) y «Cancelar»; mientras está abierto no se puede marcar, borrar ni navegar. Cancelar MUST cerrar el diálogo sin cambiar nada de lo que se ve.

#### Scenario: Reanálisis en curso
- **WHEN** el usuario elige «Volver a analizar esta carpeta» en `~/Library`
- **THEN** aparece el diálogo «Volviendo a analizar «Library»» con los ficheros y el tamaño contados hasta ese momento y «Cancelar», y el foco va a «Cancelar»

#### Scenario: Cancelar con Esc
- **WHEN** el usuario pulsa Esc o «Cancelar» durante el reanálisis
- **THEN** se cancela, el diálogo se cierra, el icicle y la lista siguen como estaban y el foco vuelve a donde estaba

### Requirement: Resultado del reanálisis de una carpeta en el Explorador
Al terminar el reanálisis, el Explorador SHALL actualizar el mapa, la lista, la tarjeta, la barra de la unidad y la cabecera con el árbol nuevo, y avisar del resultado: el tamaño de antes y el de ahora, o que la carpeta ya no existe. Un rechazo o un fallo MUST avisar con su motivo sin cambiar nada de lo que se ve.

#### Scenario: Carpeta que ha encogido
- **WHEN** termina el reanálisis de `node_modules`, que pasa de 1,8 GB a 0 B
- **THEN** el aviso dice «Carpeta actualizada: «node_modules»» con «Antes 1,8 GB · ahora 0 B», y los bloques de sus antepasados se redibujan con su tamaño nuevo

#### Scenario: Carpeta que ya no existe
- **WHEN** el reanálisis indica que `~/Downloads/viejo` ya no existe
- **THEN** el aviso dice que la carpeta ya no estaba y se ha quitado, y `viejo` desaparece del mapa y de la lista

#### Scenario: Operación en curso
- **WHEN** el reanálisis se rechaza con `busy`
- **THEN** un aviso de error dice que hay otra operación en curso y el árbol no cambia

#### Scenario: Resultado en inglés
- **WHEN** la app está en inglés y termina el reanálisis de `node_modules`
- **THEN** el aviso dice «Folder updated: “node_modules”» con «Before 1.8 GB · now 0 B»

### Requirement: Selección, foco y marcas tras volver a analizar
Tras volver a analizar una carpeta, el Explorador SHALL quitar de «Para borrar» las marcas de elementos que estaban dentro de ella (la marca de la propia carpeta se conserva con su tamaño nuevo), y si el foco o la selección estaban dentro, MUST pasar a la carpeta reanalizada. Las sugerencias, los avisos del análisis y «En Papelera» MUST volver a pedirse.

#### Scenario: Marcas dentro de la carpeta
- **GIVEN** `~/proyectos/web/node_modules` y `~/proyectos/web/dist` marcados para borrar
- **WHEN** el usuario vuelve a analizar `~/proyectos/web`
- **THEN** las dos marcas desaparecen de «Para borrar» y el lector de pantalla anuncia que se quitaron

#### Scenario: Reanalizar el foco
- **GIVEN** el foco del icicle en `~/Library/Developer`
- **WHEN** el usuario la vuelve a analizar desde el menú de su bloque
- **THEN** el foco y la selección siguen en `Developer`, y el mapa y la lista muestran su contenido nuevo

#### Scenario: Foco en una carpeta que ya no estaba
- **GIVEN** el foco del icicle en `~/Library/Developer`
- **WHEN** el usuario la vuelve a analizar y ya no existe
- **THEN** el foco y la selección pasan a `Library`

#### Scenario: Sugerencias tras reanalizar
- **WHEN** se vuelve a analizar una carpeta que contenía una sugerencia
- **THEN** las sugerencias se vuelven a pedir y el total de «Sugerencias» de la cabecera se actualiza
