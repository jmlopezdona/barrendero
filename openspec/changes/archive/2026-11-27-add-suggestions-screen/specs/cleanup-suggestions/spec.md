## ADDED Requirements

### Requirement: Pantalla Sugerencias
La UI SHALL ofrecer la pantalla Sugerencias del análisis abierto, con «Volver al explorador», un título, una explicación que nombra el SO y las sugerencias en los grupos «Desarrollo», «Cachés», «Sistema y apps» y «Descargas», en ese orden, cada uno con su total y sus sugerencias de mayor a menor. Un grupo vacío MUST NOT aparecer. Cada sugerencia SHALL mostrar casilla, título, «Seguro» o «Revisar», carpeta común (con `~` en macOS) y tamaño.

#### Scenario: Sugerencias de macOS
- **GIVEN** un análisis de «Macintosh HD» con sugerencias de los grupos `dev` y `caches`
- **WHEN** el usuario abre Sugerencias
- **THEN** ve el grupo «Desarrollo» antes que «Cachés», cada uno con su total, y en cada tarjeta la carpeta con `~`, como en `docs/design-hifi/04-sugerencias-macos.png`

#### Scenario: Sugerencias de Windows 11
- **GIVEN** un análisis de `C:\` en Windows 11
- **WHEN** el usuario abre Sugerencias
- **THEN** la explicación nombra Windows y cada carpeta se muestra completa con `\`, como en `docs/design-hifi/04-sugerencias-windows.png`

#### Scenario: Grupo vacío
- **WHEN** ninguna sugerencia es del grupo `downloads`
- **THEN** no aparece el grupo «Descargas»

#### Scenario: Volver
- **WHEN** el usuario pulsa «Volver al explorador»
- **THEN** vuelve al Explorador con el mismo foco, la misma selección y lo marcado en «Para borrar» sin cambios

### Requirement: Título y explicación de cada regla en los dos idiomas
La UI SHALL poner el título y la explicación de cada sugerencia a partir del código de su regla, en español y en inglés (RNF-9). Cada regla del fichero de reglas MUST tener su título y su explicación en los dos idiomas, y la UI MUST NOT tener textos de reglas que no existan. Si la sugerencia agrupa varias carpetas, el título SHALL decir cuántas; si la regla exige antigüedad, la explicación SHALL decir los días.

#### Scenario: Todas las reglas tienen texto
- **WHEN** se ejecutan las pruebas de la UI
- **THEN** fallan si algún `id` de `rules/suggestions.toml` no tiene título o explicación en `es` o en `en`, o si hay textos de un `id` que no está en el fichero

#### Scenario: Varias carpetas con antigüedad
- **GIVEN** la sugerencia `node-modules` con 23 carpetas y 60 días de antigüedad
- **WHEN** se muestra en español
- **THEN** el título es «node_modules (23 carpetas)» y la explicación dice que ninguna se ha modificado en los últimos 60 días

#### Scenario: En inglés
- **WHEN** la app está en inglés
- **THEN** el título, la explicación, la etiqueta («Safe» / «Review») y los grupos están en inglés, y los tamaños usan el formato inglés (`41.2 GB`)

#### Scenario: Regla desconocida
- **WHEN** el backend devuelve una sugerencia de una regla que la UI no conoce
- **THEN** la UI la muestra con el código de la regla como título y sin explicación, sin fallar

### Requirement: Selección de sugerencias
La pantalla SHALL tener su propia selección, independiente de «Para borrar» del Explorador. Al abrirla, las sugerencias «Seguro» SHALL venir seleccionadas y las «Revisar», no. La selección SHALL cambiarse con la casilla de cada tarjeta (ratón o Espacio), con «Solo las seguras» (selecciona todas las seguras y ninguna «Revisar») y con «Ninguna». La selección se conserva por regla mientras el análisis esté abierto, también al volver al Explorador y regresar.

#### Scenario: Selección inicial
- **GIVEN** cinco sugerencias seguras y una «Revisar»
- **WHEN** el usuario abre Sugerencias por primera vez en este análisis
- **THEN** están seleccionadas las cinco seguras y no la «Revisar»

#### Scenario: Solo las seguras
- **GIVEN** la «Revisar» seleccionada y una segura sin seleccionar
- **WHEN** el usuario pulsa «Solo las seguras»
- **THEN** quedan seleccionadas todas las seguras y ninguna «Revisar»

#### Scenario: Ninguna
- **WHEN** el usuario pulsa «Ninguna»
- **THEN** no queda ninguna seleccionada y el resumen muestra el estado sin selección

#### Scenario: No toca «Para borrar»
- **GIVEN** dos carpetas marcadas en el Explorador
- **WHEN** el usuario selecciona y deselecciona sugerencias
- **THEN** «Para borrar» sigue con las mismas dos carpetas

### Requirement: Resumen de lo seleccionado
La pantalla SHALL mostrar un resumen con el total seleccionado, cuántas sugerencias de cuántas, el espacio libre que habría al borrarlas (contando la Papelera, como la barra de la unidad del Explorador) y «Revisar y borrar…». Sin nada seleccionado, el total SHALL ser «0 B», el resumen SHALL explicar que no hay nada seleccionado y «Revisar y borrar…» SHALL estar deshabilitado. Los cambios del total SHALL anunciarse a los lectores de pantalla.

#### Scenario: Cinco de ocho
- **GIVEN** 212 GB libres y cinco de ocho sugerencias seleccionadas que suman 116 GB
- **WHEN** se muestra el resumen
- **THEN** dice «116 GB», «5 de 8 sugerencias» y que habría hasta 328 GB libres al borrarlas

#### Scenario: Todas desmarcadas
- **WHEN** no hay ninguna sugerencia seleccionada
- **THEN** el total es «0 B», «Revisar y borrar…» está deshabilitado y ⌘⌫ (macOS) o Supr (Windows) no hacen nada

### Requirement: Borrar sugerencias con la confirmación
«Revisar y borrar…» (y ⌘⌫ en macOS o Supr en Windows) SHALL abrir la confirmación de RF-DEL-3 con las sugerencias seleccionadas: «Borrar N sugerencias · <total>», una fila por sugerencia, la Papelera preseleccionada y el foco en «Cancelar». Después SHALL seguir el mismo flujo que «Para borrar» (avance, resultado, «Eliminar definitivamente…», aviso con «Deshacer»). Nada SHALL borrarse sin esa confirmación.

#### Scenario: Confirmación agrupada
- **GIVEN** seleccionadas `xcode-derived-data` (41,2 GB) y `node-modules` (23 carpetas, 18,4 GB)
- **WHEN** el usuario pulsa «Revisar y borrar…»
- **THEN** la confirmación dice «Borrar 2 sugerencias · 59,6 GB» y lista dos filas, una por sugerencia, con su título, su carpeta, «23 carpetas» en la de `node_modules` y su tamaño

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar» o Esc en la confirmación
- **THEN** no se borra nada y la selección no cambia

#### Scenario: Mover a la Papelera
- **WHEN** el usuario confirma con la Papelera
- **THEN** se mueven los nodos de esas sugerencias, aparece el aviso «Movido a la Papelera: 59,6 GB» con «Deshacer» y «Vaciar Papelera…», y las sugerencias se vuelven a pedir: las borradas desaparecen y la selección de las demás se conserva

#### Scenario: Ruta protegida rechazada por el backend
- **GIVEN** una sugerencia que, por un fallo, incluye un nodo protegido
- **WHEN** el usuario confirma el borrado
- **THEN** el backend rechaza la petición entera con el código `protected`, la confirmación dice «No se ha borrado nada» y por qué, y no se ha movido nada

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

### Requirement: Tarjeta de la Papelera
La pantalla SHALL mostrar la Papelera de la unidad como tarjeta propia, al final y fuera de los grupos, sin casilla ni contar en la selección, con su nombre del SO, su tamaño y «Vaciar Papelera…», que abre la confirmación de vaciado de RF-DEL-10. Sin «Acceso total al disco» en macOS, SHALL explicar que no la puede leer y ofrecer lo mismo que el Explorador. Con la Papelera vacía o sin Papelera, la tarjeta MUST NOT aparecer.

#### Scenario: Papelera con contenido
- **GIVEN** la Papelera de «Macintosh HD» con 6,8 GB
- **WHEN** se abre Sugerencias
- **THEN** la tarjeta «Papelera» muestra 6,8 GB y «Vaciar Papelera…», y el total seleccionado no los cuenta

#### Scenario: Vaciar desde Sugerencias
- **WHEN** el usuario pulsa «Vaciar Papelera…» en la tarjeta y confirma
- **THEN** se vacía solo la Papelera de esa unidad, aparece el aviso «Papelera vaciada» y la tarjeta desaparece

#### Scenario: Sin acceso en macOS
- **GIVEN** macOS sin «Acceso total al disco»
- **WHEN** se abre Sugerencias
- **THEN** la tarjeta explica que no se puede leer la Papelera y su botón abre el diálogo que ofrece «Abrir la Papelera» en Finder

#### Scenario: Papelera de reciclaje en Windows 11
- **GIVEN** la Papelera de reciclaje de `C:\` con 4,1 GB
- **WHEN** se abre Sugerencias en Windows 11
- **THEN** la tarjeta se llama «Papelera de reciclaje» y su botón «Vaciar Papelera de reciclaje…»

### Requirement: Estados de la pantalla Sugerencias
Mientras se calculan las sugerencias, la pantalla SHALL mostrar esqueletos con la forma de las tarjetas y el resumen ocupado. Sin sugerencias, SHALL decir que no hay nada que sugerir en este análisis, sin resumen, y mostrar igualmente la tarjeta de la Papelera si corresponde. Si el cálculo falla, SHALL decirlo con «Reintentar». Si el análisis ya no está abierto, SHALL comportarse como el Explorador sin análisis.

#### Scenario: Cargando
- **WHEN** las sugerencias tardan en llegar
- **THEN** se ven esqueletos de tarjetas, la región está marcada como ocupada y no se puede borrar nada

#### Scenario: Sin sugerencias
- **GIVEN** un disco externo solo con fotos
- **WHEN** se abre Sugerencias
- **THEN** la pantalla dice que no hay sugerencias en este análisis y ofrece volver al Explorador

#### Scenario: Error
- **WHEN** `get_suggestions` falla con `failed`
- **THEN** la pantalla lo dice con su detalle técnico y «Reintentar» vuelve a pedirlas

### Requirement: Teclado y lectores de pantalla en Sugerencias
Todo en la pantalla Sugerencias SHALL poder hacerse con el teclado, con el foco visible. Cada grupo SHALL ser una sección con su nombre como encabezado; cada casilla SHALL tener como nombre accesible el título de la sugerencia, y su descripción SHALL incluir la etiqueta, la carpeta y el tamaño.

#### Scenario: Con el teclado
- **WHEN** el usuario recorre la pantalla con Tab
- **THEN** pasa por «Volver al explorador», cada casilla, el botón de la Papelera, «Solo las seguras», «Ninguna» y «Revisar y borrar…», y Espacio cambia la casilla enfocada
