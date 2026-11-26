## MODIFIED Requirements

### Requirement: Diálogo modal
La UI SHALL ofrecer un diálogo modal con velo `overlay.scrim`, título como nombre accesible y sombra `shadow.dialog`. Mientras está abierto, el foco MUST quedar atrapado dentro y el resto de la página MUST NOT ser operable. Mientras dura una operación que no se puede interrumpir, el diálogo MUST poder bloquearse para que Esc no lo cierre.

#### Scenario: Abrir el diálogo
- **WHEN** se abre un diálogo
- **THEN** el foco pasa a su primer elemento enfocable (o al que se indique) y un lector de pantalla anuncia su título

#### Scenario: Foco atrapado
- **WHEN** el foco está en el último elemento del diálogo y el usuario pulsa Tab
- **THEN** el foco vuelve al primer elemento del diálogo y nunca llega a la página de detrás

#### Scenario: Cerrar con Esc
- **WHEN** el diálogo está abierto y el usuario pulsa Esc
- **THEN** el diálogo se cierra como si se hubiera cancelado y el foco vuelve al elemento que lo abrió

#### Scenario: Clic fuera
- **WHEN** el usuario hace clic en el velo, fuera del diálogo
- **THEN** el diálogo no se cierra, para que una confirmación de borrado no se pierda por accidente

#### Scenario: Diálogo bloqueado
- **WHEN** el diálogo está bloqueado (p. ej. mientras se borra) y el usuario pulsa Esc
- **THEN** el diálogo sigue abierto, con el foco dentro, y no avisa de cierre

#### Scenario: Foco al desaparecer quien lo abrió
- **WHEN** el diálogo se cierra y el elemento que lo abrió ya no está en la página
- **THEN** el foco va al elemento alternativo que indique la pantalla, nunca al cuerpo de la página

## ADDED Requirements

### Requirement: Lista de rutas a borrar
La UI SHALL ofrecer una lista de rutas con su tamaño para la confirmación de borrado: cada ruta completa en monoespaciada sobre `bg.code`, recortada por el centro si no cabe (completa en el `title` y para el lector de pantalla), con el tamaño alineado a la derecha. Con muchas rutas, la lista MUST tener alto máximo y desplazamiento propio. Es presentacional: recibe los textos ya formateados.

#### Scenario: Dos rutas
- **WHEN** recibe `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB)
- **THEN** muestra las dos filas con la ruta a la izquierda y el tamaño a la derecha, como en `03.3-confirmar.png`

#### Scenario: Ruta larga
- **WHEN** una ruta es más ancha que la lista
- **THEN** se recorta por el centro con «…», conserva el nombre final y el tamaño sigue visible

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la lista con dos rutas, con rutas largas y con 17 rutas

### Requirement: Resultado de un borrado
La UI SHALL ofrecer un componente presentacional que muestra el resultado de un borrado con fallos: un resumen y una fila por elemento con su estado (borrado, borrado en parte, no borrado), su nombre, su tamaño o lo liberado y lo que queda, su motivo y, si los hay, los primeros errores con su ruta en monoespaciada y «y N más». Los estados MUST distinguirse por icono y texto, no solo por color.

#### Scenario: Tres estados
- **WHEN** recibe un elemento borrado, uno borrado en parte con dos errores y uno no borrado
- **THEN** cada fila lleva su icono y su texto de estado, la parcial lista sus dos errores con la ruta, y la no borrada su motivo

#### Scenario: Resumen anunciado
- **WHEN** se muestra el resultado
- **THEN** su resumen se anuncia como alerta, sin mover el foco

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el resultado con los tres estados y con muchos errores
