## MODIFIED Requirements

### Requirement: Marcar no borra
Marcar, desmarcar o quitar una marcada SHALL NOT mover ni borrar nada en el disco, y ninguna acción del Explorador MUST borrar sin pasar por la confirmación de RF-DEL-3. «Revisar y borrar…» y sus atajos MUST limitarse a abrir esa confirmación.

#### Scenario: Marcar y quitar
- **WHEN** el usuario marca `Developer` y `Caches` y después las quita del panel
- **THEN** ninguna carpeta ni fichero del disco se ha movido ni borrado

#### Scenario: Revisar y borrar deshabilitado
- **WHEN** no hay nada marcado y el usuario activa «Revisar y borrar…»
- **THEN** el botón está deshabilitado y no ocurre nada

#### Scenario: Revisar y borrar solo abre la confirmación
- **WHEN** hay dos carpetas marcadas y el usuario activa «Revisar y borrar…»
- **THEN** se abre el diálogo de confirmación y no se ha pedido ningún borrado al backend

#### Scenario: Cancelar la confirmación
- **WHEN** el usuario abre la confirmación y la cierra con «Cancelar» o Esc
- **THEN** no se ha pedido ningún borrado al backend y las dos carpetas siguen marcadas

### Requirement: Barra «Para borrar»
El Explorador SHALL mostrar siempre al pie, a todo el ancho, la barra «Para borrar» con el total marcado, un chip «<nombre> · <tamaño>» por marcada en orden de marcado, con un botón «Quitar <nombre>», y «Revisar y borrar…», habilitado con algo marcado (RF-DEL-2). Sin marcadas MUST mostrar el total a cero, una ayuda para marcar en el sitio de los chips y el botón deshabilitado. Su alto MUST NOT cambiar al marcar o quitar, ni tapar la lista o el icicle.

#### Scenario: Dos marcadas
- **WHEN** están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la barra dice «Para borrar 108 GB» con los chips «Developer · 78,7 GB» y «Caches · 29,4 GB» y «Revisar y borrar…» está habilitado

#### Scenario: Quitar una marcada
- **WHEN** el usuario activa «Quitar Caches» con el ratón, Intro o Espacio
- **THEN** `Caches` deja de estar marcada en la barra, en la lista y en el icicle, y el total pasa a 78,7 GB

#### Scenario: Sin marcadas
- **WHEN** no hay nada marcado
- **THEN** la barra dice «Para borrar 0 B», muestra la ayuda «Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio) para ver cuánto espacio recuperarías antes de borrar nada» y «Revisar y borrar…» está deshabilitado

#### Scenario: La lista no cambia de tamaño
- **WHEN** el foco es `Library`, no hay nada marcado y el usuario marca `Developer` y después la quita
- **THEN** la lista de hijos y la barra «Para borrar» tienen el mismo alto antes, durante y después

#### Scenario: Más chips de los que caben
- **WHEN** hay 17 marcadas y solo caben 5 chips en una línea
- **THEN** la barra muestra esos 5 chips y un botón «+12» (anunciado «Ver las 12 restantes»); al activarlo, la barra crece y muestra todos los chips en varias líneas con desplazamiento propio y el botón pasa a «Ver menos»

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y está marcada `Caches` (29.4 GB)
- **THEN** la barra dice «To delete 29.4 GB», el chip «Caches · 29.4 GB» y su botón se anuncia «Remove Caches»

### Requirement: Espacio libre tras borrar
Con algo marcado y la unidad en la lista del sistema, la barra de la unidad SHALL mostrar el segmento «Marcado» con el total marcado, el segmento «En uso» sin lo marcado ni lo movido a la Papelera y la línea «→ hasta <libre + marcado> libres al borrar lo marcado» (RF-EXP-5). Si hay bytes en la Papelera, la línea MUST sumarlos y terminar en «… y vaciar la Papelera». Sin marcadas, el segmento «Marcado» MUST medir cero y la línea no se muestra.

#### Scenario: Macintosh HD con dos marcadas
- **WHEN** la unidad tiene 212,4 GB libres de 994,7 GB, nada en la Papelera y están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la leyenda dice «Marcado 108 GB», la barra pinta 108 GB rayados tras «En uso» y se lee «→ hasta 321 GB libres al borrar lo marcado» (212,4 + 108,1 GB)

#### Scenario: Con bytes en la Papelera
- **WHEN** la unidad tiene 212,4 GB libres, Barrendero ha movido 6,8 GB a la Papelera y están marcados 108,1 GB
- **THEN** se lee «→ hasta 327 GB libres al borrar lo marcado y vaciar la Papelera»

#### Scenario: Quitar la última marcada
- **WHEN** el usuario quita la única marcada
- **THEN** el segmento «Marcado» se encoge hasta cero con la animación de cambio de tamaño y la línea de «libre tras borrar» desaparece

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema
- **THEN** se puede marcar igual y la barra «Para borrar» muestra el total, aunque no haya barra de la unidad

## ADDED Requirements

### Requirement: Diálogo de confirmación del borrado
«Revisar y borrar…» SHALL abrir un diálogo modal «Borrar N elementos · <total>» con la ruta completa y el tamaño de cada marcada y la elección del modo: «Mover a la Papelera» (preseleccionado) o «Eliminar definitivamente» (con aspecto de peligro) (RF-DEL-3). El botón principal MUST decir la acción del modo elegido, y el foco inicial MUST ir a «Cancelar».

#### Scenario: Abrir la confirmación en macOS
- **WHEN** están marcadas `Developer` y `Caches` de `~/Library` y el usuario activa «Revisar y borrar…»
- **THEN** el diálogo dice «Borrar 2 elementos · 108 GB», lista `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB), «Mover a la Papelera» está elegido, el botón principal dice «Mover a la Papelera» y el foco está en «Cancelar»

#### Scenario: Elegir el borrado definitivo
- **WHEN** el usuario elige «Eliminar definitivamente»
- **THEN** la opción y el botón principal se pintan como peligro y el botón dice «Eliminar definitivamente»

#### Scenario: Windows 11
- **WHEN** en `C:` el usuario abre la confirmación con `Temp` de `AppData\Local` marcada
- **THEN** la ruta se lee `C:\Users\<usuario>\AppData\Local\Temp` y la opción dice «Mover a la Papelera de reciclaje»

#### Scenario: Muchas marcadas
- **WHEN** hay 17 marcadas
- **THEN** la lista de rutas tiene alto máximo y desplazamiento propio, y el título y los botones siguen visibles

#### Scenario: Confirmar
- **WHEN** el usuario confirma con la Papelera elegida
- **THEN** se pide al backend borrar exactamente los nodos marcados, en modo Papelera

### Requirement: Atajo para revisar y borrar
Con algo marcado y ningún diálogo ni menú abierto, ⌘⌫ en macOS y Supr en Windows 11 SHALL abrir la confirmación con la Papelera preseleccionada, igual que «Revisar y borrar…». Sin marcadas, el atajo MUST NOT hacer nada, y nunca borra sin confirmar.

#### Scenario: ⌘⌫ en macOS
- **WHEN** hay algo marcado y el usuario pulsa ⌘⌫ en el Explorador
- **THEN** se abre la confirmación y no se ha pedido ningún borrado al backend

#### Scenario: Supr en Windows 11
- **WHEN** hay algo marcado y el usuario pulsa Supr en el Explorador
- **THEN** se abre la confirmación, como en macOS

#### Scenario: Sin marcadas
- **WHEN** no hay nada marcado y el usuario pulsa el atajo
- **THEN** no ocurre nada

### Requirement: Estado borrando
Mientras el backend borra, el diálogo SHALL mostrar una barra de progreso con los elementos hechos de los totales y los bytes tratados, anunciada al lector de pantalla. El diálogo MUST NOT cerrarse con Esc ni con ningún botón hasta que termine, y la pantalla de detrás sigue inerte.

#### Scenario: Avance
- **WHEN** se borran 3 elementos y el backend avisa de que lleva 1 de 3
- **THEN** el diálogo muestra «Borrando 1 de 3…» con la barra en un tercio y los bytes tratados

#### Scenario: Esc mientras se borra
- **WHEN** el usuario pulsa Esc mientras se borra
- **THEN** el diálogo sigue abierto y el borrado continúa

### Requirement: Aviso tras borrar sin fallos
Si todos los elementos se borraron (o ya no estaban), el diálogo SHALL cerrarse y un toast de éxito MUST indicar el modo y lo liberado: «Movido a la Papelera: <bytes>» con «Seguirá ocupando espacio hasta que vacíes la Papelera», o «Eliminado definitivamente: <bytes>» con «Ahora tienes <libre> libres». El foco MUST volver a un elemento de la pantalla que siga existiendo.

#### Scenario: Papelera en macOS
- **WHEN** se mueven a la Papelera `Developer` y `Caches` (108 GB) sin fallos
- **THEN** el diálogo se cierra y el toast dice «Movido a la Papelera: 108 GB» y «Seguirá ocupando espacio hasta que vacíes la Papelera»

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB y la unidad pasa a tener 321 GB libres
- **THEN** el toast dice «Eliminado definitivamente: 108 GB» y «Ahora tienes 321 GB libres»

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera en `C:`
- **THEN** el toast dice «Movido a la Papelera de reciclaje: 28,1 GB»

### Requirement: Resultado de un borrado con fallos
Si algún elemento se borró en parte o no se borró, el diálogo SHALL pasar a mostrar el resultado: lo liberado, cada elemento borrado en parte con lo liberado, lo que queda, el número de errores y los primeros con su ruta y su motivo, y cada elemento no borrado con su motivo (RF-DEL-7). El resultado MUST anunciarse como alerta y cerrarse con «Cerrar» o Esc.

#### Scenario: Borrado parcial
- **WHEN** se elimina definitivamente una carpeta de 3 GB y queda 1 GB por un fichero en uso
- **THEN** el resultado dice que se liberaron 2 GB, que en la carpeta queda 1 GB y muestra el error «En uso por otra app» con la ruta del fichero

#### Scenario: Elemento no borrado
- **WHEN** un elemento falla entero por falta de permiso y los demás se borran
- **THEN** el resultado lista los borrados, y ese elemento con «Sin permiso»

#### Scenario: Muchos errores
- **WHEN** un elemento borrado en parte tiene 140 errores
- **THEN** el resultado muestra los primeros que da el backend y «y 120 más»

### Requirement: Eliminar definitivamente lo que no cabe en la Papelera
Si en modo Papelera algún elemento falla por no tener Papelera, el resultado SHALL ofrecer «Eliminar definitivamente…», que vuelve a la confirmación solo con esos elementos y con «Eliminar definitivamente» preseleccionado. El sistema MUST NOT eliminar nada definitivamente sin esa nueva confirmación.

#### Scenario: USB sin Papelera
- **WHEN** se mueven a la Papelera dos carpetas y una, de una unidad sin Papelera, falla con «sin Papelera»
- **THEN** el resultado dice que esa carpeta no se movió porque la unidad no tiene Papelera y ofrece «Eliminar definitivamente…»

#### Scenario: Aceptar la oferta
- **WHEN** el usuario activa «Eliminar definitivamente…»
- **THEN** la confirmación muestra solo esa carpeta con «Eliminar definitivamente» elegido, y nada se borra hasta que la confirma

#### Scenario: Windows 11
- **WHEN** en Windows 11 un elemento falla porque la Papelera de reciclaje está desactivada en su unidad
- **THEN** el resultado lo explica con «Papelera de reciclaje» y ofrece lo mismo

### Requirement: Petición rechazada por el backend
Si el backend rechaza la petición entera (una protegida, un nodo que ya no existe, el análisis cerrado u otro borrado en curso), la UI SHALL mostrar el motivo en el diálogo, MUST NOT dar nada por borrado ni cambiar el carrito, y el árbol mostrado sigue igual.

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** la petición incluye un nodo que el backend considera protegido, aunque la UI lo dejara marcar
- **THEN** el diálogo dice que no se ha borrado nada porque `<nombre>` está protegida, el carrito no cambia y ningún elemento se ha movido ni borrado

#### Scenario: Análisis cerrado
- **WHEN** el backend responde que no hay análisis abierto
- **THEN** el diálogo lo dice y ofrece volver a Unidades, sin borrar nada

### Requirement: Carrito tras borrar
Tras un borrado, SHALL salir del carrito todo lo borrado entero, en parte o que ya no estaba, y MUST quedarse marcado lo que no se borró, para poder reintentarlo.

#### Scenario: Un fallo entre tres
- **WHEN** se borran `Developer`, `Caches` y `Docker` y `Docker` falla entero
- **THEN** la barra «Para borrar» muestra solo `Docker`

#### Scenario: Sin fallos
- **WHEN** todo se borra
- **THEN** la barra «Para borrar» queda vacía, con «0 B» y la ayuda para marcar

### Requirement: Recálculo tras borrar
Tras un borrado que cambia el árbol, la UI SHALL mostrar los tamaños que da el backend sin reanalizar el disco, animando el icicle y las barras hacia los nuevos tamaños (sin animación con «reducir movimiento»), y MUST volver a leer el espacio de la unidad del sistema (RF-DEL-4).

#### Scenario: Antepasados más pequeños
- **WHEN** el foco es `Library` (201 GB) y se borran `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** `Library` pasa a 92,4 GB en el icicle y en la tarjeta, los bloques borrados desaparecen y los demás se recolocan con la animación de cambio de tamaño

#### Scenario: Espacio de la unidad
- **WHEN** se eliminan definitivamente 108 GB
- **THEN** la barra de la unidad muestra el espacio libre que da el sistema tras el borrado

#### Scenario: Reducir movimiento
- **WHEN** el sistema pide reducir el movimiento
- **THEN** la vista nueva aparece sin animación

### Requirement: Saltar al antepasado que sigue existiendo
Si tras un borrado el foco o la selección ya no existen, SHALL pasar al antepasado más cercano que siga existiendo (RF-DEL-5), y el cambio de foco MUST anunciarse como cualquier otro.

#### Scenario: Se borra el foco
- **WHEN** el foco es `DerivedData`, dentro de `Developer`, y se borra `Developer`
- **THEN** el foco pasa a `Library` y se anuncia «Mostrando Library»

#### Scenario: Se borra la selección
- **WHEN** el foco es `Library`, la selección es `Caches` y se borra `Caches`
- **THEN** el foco sigue en `Library` y la selección pasa a `Library`

#### Scenario: Borrado parcial del foco
- **WHEN** el foco es `Developer` y se borra en parte
- **THEN** el foco sigue en `Developer`, con lo que queda dentro

### Requirement: Textos del borrado en los dos idiomas
Todos los textos del diálogo, del avance, del resultado y del aviso SHALL existir en español y en inglés, con «Papelera» / «Papelera de reciclaje» según el SO, y los motivos de fallo MUST traducirse desde los códigos del backend.

#### Scenario: Confirmación en inglés
- **WHEN** el idioma es el inglés en macOS y se abre la confirmación con dos marcadas de 108 GB
- **THEN** el título dice «Delete 2 items · 108 GB» y las opciones «Move to Trash» y «Delete permanently»

#### Scenario: Motivo en inglés
- **WHEN** el idioma es el inglés y un elemento falla con el código «en uso»
- **THEN** el resultado dice «In use by another app»
