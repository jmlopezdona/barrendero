## MODIFIED Requirements

### Requirement: Borrar sugerencias con la confirmación
«Revisar y borrar…» (y ⌘⌫ en macOS o Supr en Windows) SHALL abrir la confirmación de RF-DEL-3 con las sugerencias seleccionadas: «Borrar N sugerencias · <total>», una fila por sugerencia, la Papelera preseleccionada y el foco en el propio diálogo, sin ningún botón enfocado ni resaltado. Después SHALL seguir el mismo flujo que «Para borrar» (avance, resultado, «Eliminar definitivamente…», aviso con «Deshacer»). Nada SHALL borrarse sin esa confirmación.

#### Scenario: Confirmación agrupada
- **GIVEN** seleccionadas `xcode-derived-data` (41,2 GB) y `node-modules` (23 carpetas, 18,4 GB)
- **WHEN** el usuario pulsa «Revisar y borrar…»
- **THEN** la confirmación dice «Borrar 2 sugerencias · 59,6 GB» y lista dos filas, una por sugerencia, con su título, su carpeta, «23 carpetas» en la de `node_modules` y su tamaño, y ningún botón está resaltado

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar», la X o Esc en la confirmación
- **THEN** no se borra nada y la selección no cambia

#### Scenario: Intro al abrir
- **WHEN** el usuario abre la confirmación con ⌘⌫ (macOS) o Supr (Windows) y pulsa Intro a continuación
- **THEN** no se borra nada y la confirmación sigue abierta

#### Scenario: Mover a la Papelera
- **WHEN** el usuario confirma con la Papelera
- **THEN** se mueven los nodos de esas sugerencias, aparece el aviso «Movido a la Papelera: 59,6 GB» con «Deshacer» y «Vaciar Papelera…», y las sugerencias se vuelven a pedir: las borradas desaparecen y la selección de las demás se conserva

#### Scenario: Ruta protegida rechazada por el backend
- **GIVEN** una sugerencia que, por un fallo, incluye un nodo protegido
- **WHEN** el usuario confirma el borrado
- **THEN** el backend rechaza la petición entera con el código `protected`, la confirmación dice «No se ha borrado nada» y por qué, con «Cerrar» como botón principal, y no se ha movido nada

#### Scenario: Sin Papelera en la unidad
- **WHEN** algunos nodos no caben en la Papelera
- **THEN** el resultado los lista y ofrece «Eliminar definitivamente…», que vuelve a la confirmación solo con ellos y el modo definitivo elegido

#### Scenario: Sugerencias desfasadas
- **GIVEN** las sugerencias se calcularon antes de un borrado hecho desde el Explorador
- **WHEN** el usuario pulsa «Revisar y borrar…»
- **THEN** se vuelven a pedir las sugerencias antes de abrir la confirmación, y la confirmación lista solo lo que sigue existiendo y seleccionado

#### Scenario: Marcadas que ya no existen
- **GIVEN** una carpeta marcada en «Para borrar» que está dentro de una sugerencia
- **WHEN** se borra esa sugerencia
- **THEN** la carpeta sale de «Para borrar», y lo marcado fuera de lo borrado sigue marcado
