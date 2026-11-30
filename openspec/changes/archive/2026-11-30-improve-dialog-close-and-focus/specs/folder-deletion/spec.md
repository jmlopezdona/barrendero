## MODIFIED Requirements

### Requirement: Diálogo de confirmación del borrado
«Revisar y borrar…» SHALL abrir un diálogo modal «Borrar N elementos · <total>» con la ruta completa y el tamaño de cada marcada y la elección del modo: «Mover a la Papelera» (preseleccionado) o «Eliminar definitivamente» (con aspecto de peligro) (RF-DEL-3). El botón principal MUST decir la acción del modo elegido. Al abrirse, el foco MUST ir al propio diálogo, sin ningún botón enfocado, para que Intro no confirme nada; la X y «Cancelar» lo cierran sin borrar, como Esc.

#### Scenario: Abrir la confirmación en macOS
- **WHEN** están marcadas `Developer` y `Caches` de `~/Library` y el usuario activa «Revisar y borrar…»
- **THEN** el diálogo dice «Borrar 2 elementos · 108 GB», lista `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB), «Mover a la Papelera» está elegido, el botón principal dice «Mover a la Papelera», el foco está en el diálogo y ningún botón está resaltado

#### Scenario: Intro al abrir
- **WHEN** el usuario abre la confirmación con ⌘⌫ (macOS) o Supr (Windows) y pulsa Intro a continuación
- **THEN** no se borra nada y el diálogo sigue abierto

#### Scenario: Cerrar con la X
- **WHEN** el usuario activa la X de la confirmación
- **THEN** el diálogo se cierra sin pedir nada al backend, las marcadas siguen igual y el foco vuelve a «Revisar y borrar…»

#### Scenario: Elegir el borrado definitivo
- **WHEN** el usuario elige «Eliminar definitivamente»
- **THEN** la opción y el botón principal se pintan como peligro y el botón dice «Eliminar definitivamente»

#### Scenario: Windows 11
- **WHEN** en `C:` el usuario abre la confirmación con `Temp` de `AppData\Local` marcada
- **THEN** la ruta se lee `C:\Users\<usuario>\AppData\Local\Temp`, la opción dice «Mover a la Papelera de reciclaje» y ningún botón está resaltado al abrir

#### Scenario: Muchas marcadas
- **WHEN** hay 17 marcadas
- **THEN** la lista de rutas tiene alto máximo y desplazamiento propio, y el título, la X y los botones siguen visibles

#### Scenario: Confirmar
- **WHEN** el usuario confirma con la Papelera elegida
- **THEN** se pide al backend borrar exactamente los nodos marcados, en modo Papelera

#### Scenario: Descripción de las opciones
- **WHEN** se abre la confirmación en macOS
- **THEN** la opción de la Papelera dice «Se puede deshacer. Sigue ocupando espacio hasta que vacíes la Papelera.» y la definitiva «Libera el espacio al momento. No se puede deshacer.»

### Requirement: Resultado de un borrado con fallos
Si algún elemento se borró en parte o no se borró, el diálogo SHALL pasar a mostrar el resultado: lo liberado, cada elemento borrado en parte con lo liberado, lo que queda, el número de errores y los primeros con su ruta y su motivo, y cada elemento no borrado con su motivo (RF-DEL-7). El resultado MUST anunciarse como alerta y cerrarse con «Cerrar», que es su botón principal, con la X o con Esc. Al pasar al resultado, el foco MUST ir al propio diálogo, sin ningún botón resaltado.

#### Scenario: Borrado parcial
- **WHEN** se elimina definitivamente una carpeta de 3 GB y queda 1 GB por un fichero en uso
- **THEN** el resultado dice que se liberaron 2 GB, que en la carpeta queda 1 GB y muestra el error «En uso por otra app» con la ruta del fichero, con «Cerrar» como botón principal

#### Scenario: Elemento no borrado
- **WHEN** un elemento falla entero por falta de permiso y los demás se borran
- **THEN** el resultado lista los borrados, y ese elemento con «Sin permiso»

#### Scenario: Muchos errores
- **WHEN** un elemento borrado en parte tiene 140 errores
- **THEN** el resultado muestra los primeros que da el backend y «y 120 más»

#### Scenario: Cerrar el resultado con la X
- **WHEN** el usuario activa la X en el resultado
- **THEN** el diálogo se cierra como con «Cerrar» y el foco vuelve a un elemento de la pantalla que siga existiendo

### Requirement: Petición rechazada por el backend
Si el backend rechaza la petición entera (una protegida, un nodo que ya no existe, el análisis cerrado u otro borrado en curso), la UI SHALL mostrar el motivo en el diálogo, MUST NOT dar nada por borrado ni cambiar el carrito, y el árbol mostrado sigue igual. El diálogo se cierra con «Cerrar», que es su botón principal, con la X o con Esc.

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** la petición incluye un nodo que el backend considera protegido, aunque la UI lo dejara marcar
- **THEN** el diálogo dice que no se ha borrado nada porque `<nombre>` está protegida, con «Cerrar» como botón principal, el carrito no cambia y ningún elemento se ha movido ni borrado

#### Scenario: Análisis cerrado
- **WHEN** el backend responde que no hay análisis abierto
- **THEN** el diálogo lo dice y ofrece «Volver a Unidades» como secundario y «Cerrar» como principal, sin borrar nada

### Requirement: Confirmación de vaciar la Papelera
La confirmación SHALL titularse «¿Vaciar la Papelera de <unidad>?», decir que se eliminará todo lo que contiene, no solo lo movido con Barrendero, y que no se puede deshacer, y mostrar «Movido ahora con Barrendero», «Ya estaba en la Papelera» y «Se liberarán» con el total leído al abrirla. Al abrirse, el foco MUST ir al propio diálogo, sin ningún botón enfocado, y «Vaciar Papelera» MUST verse como acción peligrosa. La X arriba a la derecha la cierra igual que «Cancelar» y Esc.

#### Scenario: Macintosh HD
- **WHEN** la Papelera de `Macintosh HD` tiene 115 GB, de los que Barrendero movió 108 GB, y el usuario activa «Vaciar Papelera…»
- **THEN** el diálogo muestra «Movido ahora con Barrendero 108 GB», «Ya estaba en la Papelera 6,8 GB» y «Se liberarán 115 GB», con el foco en el diálogo y ningún botón resaltado

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar», la X o Esc en la confirmación
- **THEN** el diálogo se cierra sin pedir nada al backend y el aviso previo, si lo había, sigue igual

#### Scenario: Intro al abrir
- **WHEN** la confirmación acaba de abrirse y el usuario pulsa Intro
- **THEN** no se vacía nada y el diálogo sigue abierto

#### Scenario: Windows 11
- **WHEN** se abre la confirmación en `C:`
- **THEN** el título dice «¿Vaciar la Papelera de reciclaje de Windows (C:)?»
