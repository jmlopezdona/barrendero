# cleanup-suggestions Specification

## Purpose
Encontrar en el análisis abierto, con reglas fijas guardadas como datos y sin IA, las carpetas que suelen acumular basura (cachés, temporales, artefactos de compilación), decir si se regeneran solas o conviene revisarlas, y dar los nodos que se borrarían con el flujo de borrado normal, sin sugerir nunca nada protegido.

## Requirements

### Requirement: Reglas como datos versionados
El sistema SHALL definir las reglas de sugerencias en un fichero de datos versionado e incluido en la app, no en el código. Cada regla SHALL tener un identificador único, el SO al que se aplica, un grupo (`dev`, `caches`, `system` o `downloads`) y una seguridad (`safe` o `review`), y SHALL NOT contener textos para el usuario.

#### Scenario: Reglas incluidas válidas
- **WHEN** se construye la app
- **THEN** las pruebas leen el fichero de reglas incluido y fallan si alguna regla está mal formada, repite un identificador, usa un grupo o una seguridad desconocidos o no tiene criterio de búsqueda

#### Scenario: Regla de otro sistema
- **WHEN** se evalúan las reglas en Windows 11
- **THEN** las reglas marcadas solo para macOS no se aplican, y al revés en macOS

### Requirement: Sugerencias del análisis abierto
El sistema SHALL ofrecer las sugerencias del análisis abierto evaluando las reglas sobre su árbol en memoria, sin volver a analizar el disco. Cada sugerencia SHALL dar el código de su regla, su grupo, su seguridad, los nodos que se borrarían, sus bytes en total, lo que la regla ha dejado fuera (ver «Lo que una regla deja fuera») y la generación del árbol con la que se calculó.

#### Scenario: Carpeta de una ruta concreta
- **GIVEN** un análisis de «Macintosh HD» en el que `~/Library/Developer/Xcode/DerivedData` ocupa 41,2 GB
- **WHEN** la UI pide las sugerencias
- **THEN** hay una sugerencia `xcode-derived-data` del grupo `dev`, segura, con los 41,2 GB, los nodos que se borrarían y nada excluido

#### Scenario: Análisis cerrado o sustituido
- **WHEN** se piden las sugerencias de un análisis que se cerró, sigue en curso o fue sustituido
- **THEN** la petición se rechaza con el código `scanNotOpen`

#### Scenario: Ninguna sugerencia
- **WHEN** ninguna regla encuentra nada en el análisis (p. ej. un disco externo solo con fotos)
- **THEN** la lista de sugerencias está vacía, sin error

### Requirement: Carpeta o su contenido
Una regla SHALL poder proponer borrar la carpeta encontrada o solo lo que contiene. Al proponer el contenido, los nodos de la sugerencia SHALL ser los hijos de esa carpeta, y la carpeta en sí SHALL NOT borrarse.

#### Scenario: Cachés de usuario
- **GIVEN** `~/Library/Caches` con 29,4 GB en macOS
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-caches` propone borrar las entradas de dentro de `~/Library/Caches`, no la carpeta

#### Scenario: Temporales de Windows
- **GIVEN** `%LOCALAPPDATA%\Temp` (`~\AppData\Local\Temp`) con 9,8 GB en Windows 11
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-temp` propone borrar su contenido, no la carpeta `Temp`

### Requirement: Coincidencias por nombre agrupadas
Una regla SHALL poder buscar carpetas con un nombre en cualquier lugar del análisis, o solo dentro de una carpeta. Todas sus coincidencias SHALL formar una sola sugerencia con el número de carpetas y su carpeta común más profunda, y SHALL NOT buscarse más coincidencias dentro de una carpeta que ya coincide.

#### Scenario: Varios node_modules
- **GIVEN** 23 carpetas `node_modules` que cumplen la regla en distintos proyectos bajo `~/Development`
- **WHEN** se piden las sugerencias
- **THEN** hay una sola sugerencia `node-modules` con las 23 carpetas, la suma de sus bytes y `~/Development` como carpeta común

#### Scenario: node_modules anidado
- **GIVEN** un `node_modules` que contiene otro `node_modules` dentro de un paquete
- **WHEN** se piden las sugerencias
- **THEN** solo cuenta el exterior, y sus bytes no se suman dos veces

### Requirement: Nunca sugerir lo protegido
El sistema SHALL NOT incluir entre los nodos de una sugerencia una carpeta protegida (RF-PRT-1), ni una que esté dentro de una protegida, ni una carpeta sin permiso. Lo que deja fuera por esos motivos SHALL contarse en la sugerencia de su regla. Si al quitarlas una regla se queda sin nodos, su sugerencia SHALL aparecer sin nodos solo para decir lo excluido (ver «Regla sin nada que borrar»), y SHALL NOT aparecer si tampoco ha excluido nada.

#### Scenario: Regla sobre una ruta protegida
- **GIVEN** `C:\Windows\SoftwareDistribution\Download`, de la regla `windows-update`, dentro de `C:\Windows`, protegida con todo lo que contiene, de 7,2 GB
- **WHEN** se piden las sugerencias en Windows 11
- **THEN** la sugerencia `windows-update` no tiene nodos ni bytes, y dice que excluye 1 carpeta protegida de 7,2 GB

#### Scenario: Contenido con una carpeta protegida
- **GIVEN** una regla que propone el contenido de una carpeta, una de cuyas subcarpetas está protegida
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia incluye las demás entradas y no la protegida, sus bytes no la cuentan y dice que excluye 1 carpeta protegida con su tamaño

#### Scenario: Borrar sigue pasando por la guarda
- **WHEN** la UI pide borrar los nodos de una sugerencia
- **THEN** el borrado pasa por las mismas comprobaciones que cualquier otro, incluida la guarda de rutas protegidas en el backend (RF-PRT-2)

### Requirement: Condiciones comprobadas en el disco
Una regla SHALL poder exigir que junto a la carpeta exista un fichero (p. ej. `package.json`) o que no se haya modificado en un mínimo de días, contando la carpeta y lo que contiene directamente. Solo los candidatos de esas reglas SHALL comprobarse en el disco, con un tiempo límite, y un candidato que no se pueda comprobar SHALL NOT sugerirse.

#### Scenario: node_modules de un proyecto activo
- **GIVEN** la regla `node-modules` exige `package.json` al lado y 60 días sin cambios
- **WHEN** un `node_modules` se modificó hace 3 días
- **THEN** no forma parte de la sugerencia

#### Scenario: Carpeta con ese nombre que no es de npm
- **WHEN** una carpeta `node_modules` no tiene `package.json` al lado
- **THEN** no forma parte de la sugerencia

#### Scenario: Comprobación imposible
- **WHEN** un candidato ya no existe en el disco, no se puede leer o el tiempo límite se agota antes de comprobarlo
- **THEN** no se sugiere, y el resto de las sugerencias se devuelve igual

#### Scenario: Antigüedad en la sugerencia
- **WHEN** una sugerencia sale de una regla con antigüedad mínima
- **THEN** la sugerencia incluye esos días, para que la UI pueda explicar «ninguno modificado en los últimos 60 días»

### Requirement: Tamaño mínimo
Una sugerencia cuyo total no llegue al tamaño mínimo de su regla (50 MB si la regla no indica otro) SHALL NOT aparecer.

#### Scenario: Caché casi vacía
- **WHEN** la caché de npm ocupa 3 MB
- **THEN** no hay sugerencia de esa regla

### Requirement: Orden de las sugerencias
El sistema SHALL devolver las sugerencias de mayor a menor tamaño.

#### Scenario: Orden por bytes
- **GIVEN** sugerencias de 41,2 GB, 18,4 GB y 29,4 GB
- **WHEN** se piden las sugerencias
- **THEN** llegan en el orden 41,2 GB, 29,4 GB y 18,4 GB

### Requirement: Solo lectura y sin red
Calcular las sugerencias SHALL NOT modificar el disco ni el árbol, ni hacer llamadas de red (RNF-6).

#### Scenario: Pedir sugerencias no cambia nada
- **WHEN** se piden las sugerencias dos veces seguidas
- **THEN** la generación del árbol es la misma, el disco no ha cambiado y las dos respuestas coinciden

### Requirement: Sugerencias desde la CLI
La CLI de depuración SHALL mostrar, en solo lectura, las sugerencias del análisis de una carpeta con el mismo código que la app.

#### Scenario: barrendero-cli suggest
- **WHEN** se ejecuta `barrendero-cli suggest <ruta>`
- **THEN** analiza la ruta y muestra cada sugerencia con su regla, su seguridad, el número de carpetas, la carpeta común y los bytes, sin borrar nada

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

### Requirement: Lo que una regla deja fuera
Cada sugerencia SHALL decir cuántas carpetas ha dejado fuera su regla por no poder leerlas y cuántas por estar protegidas, con los bytes de estas, tanto la carpeta que encuentra como, con una regla de contenido, cada entrada. Lo que ya excluyó otra regla SHALL NOT contarse dos veces. Una carpeta protegida y sin permiso SHALL contarse como protegida. Lo que no se ve dentro de una carpeta sin permiso, lo que no pasa una condición en el disco y los nombres con pérdida SHALL NOT contarse.

#### Scenario: Cachés sin «Acceso total al disco» en macOS
- **GIVEN** `~/Library/Caches` con 12 carpetas que el análisis no pudo leer y el resto legible, sin «Acceso total al disco»
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-caches` propone las entradas legibles y dice que excluye 12 carpetas sin permiso, sin bytes

#### Scenario: Sin permiso en Windows sin elevar
- **GIVEN** `%LOCALAPPDATA%\Temp` con 3 carpetas sin permiso de lectura en Windows 11 sin elevar
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-temp` dice que excluye 3 carpetas sin permiso

#### Scenario: La misma carpeta en dos reglas
- **GIVEN** `~/Library/Caches/Homebrew` sin permiso, que nombra `homebrew-cache` y que también es una entrada del contenido de `user-caches`
- **WHEN** se piden las sugerencias
- **THEN** solo `homebrew-cache` cuenta esa carpeta como excluida

#### Scenario: Un proyecto activo no es una exclusión
- **WHEN** un `node_modules` legible no se sugiere porque se modificó hace 3 días
- **THEN** no cuenta como excluido

#### Scenario: Reglas con condiciones en el disco
- **GIVEN** un `node_modules` sin permiso de lectura, de la regla `node-modules`, que exige `package.json` al lado y 60 días sin cambios
- **WHEN** se piden las sugerencias
- **THEN** no cuenta como excluido, porque no se puede saber si habría cumplido las condiciones

### Requirement: Regla sin nada que borrar
Una regla que solo encuentra carpetas excluidas SHALL dar una sugerencia sin nodos y sin bytes, con lo excluido y la carpeta común de lo que encontró, si ha excluido alguna carpeta sin permiso o carpetas protegidas que lleguen a su tamaño mínimo. Esa sugerencia SHALL ir detrás de las que tienen algo que borrar.

#### Scenario: Cachés enteras sin leer
- **GIVEN** `~/Library/Caches` entera sin permiso de lectura
- **WHEN** se piden las sugerencias
- **THEN** hay una sugerencia `user-caches` sin nodos, con 0 bytes, `~/Library/Caches` como carpeta y 1 carpeta sin permiso excluida

#### Scenario: Protegida pequeña
- **WHEN** una regla solo encuentra una carpeta protegida de 3 MB, por debajo de su mínimo de 50 MB
- **THEN** no hay sugerencia de esa regla

### Requirement: Lo excluido en la pantalla Sugerencias
La pantalla Sugerencias SHALL mostrar en cada tarjeta lo que su regla ha dejado fuera y, si es por falta de permiso, «Ver los avisos del análisis», que abre el diálogo de avisos del Explorador (RF-PER-1, RF-PER-2). Una sugerencia sin nodos SHALL mostrarse en su grupo como tarjeta sin casilla que dice por qué no se puede sugerir; no se puede seleccionar ni cuenta en el total ni en «N de M sugerencias».

#### Scenario: Tarjeta con carpetas sin permiso en macOS
- **GIVEN** la sugerencia `user-caches` con 29,4 GB y 12 carpetas sin permiso excluidas, sin «Acceso total al disco»
- **WHEN** se abre Sugerencias
- **THEN** la tarjeta dice «Sin contar 12 carpetas sin permiso» y «Ver los avisos del análisis» abre el diálogo de avisos con «Abrir Ajustes del Sistema»

#### Scenario: Windows 11 sin elevar
- **GIVEN** `user-temp` con 3 carpetas sin permiso excluidas en Windows 11 sin elevar
- **WHEN** el usuario pulsa «Ver los avisos del análisis»
- **THEN** se abre el diálogo de avisos con «Ejecutar como administrador»

#### Scenario: Tarjeta de una regla sin nada que borrar
- **GIVEN** una sugerencia `user-caches` sin nodos y con 1 carpeta sin permiso excluida
- **WHEN** se abre Sugerencias
- **THEN** su tarjeta aparece en «Cachés» sin casilla, dice que no se ha podido leer y ofrece «Ver los avisos del análisis»; «Solo las seguras» no la selecciona y el resumen no la cuenta

#### Scenario: Lo protegido no ofrece permisos
- **WHEN** una tarjeta solo tiene carpetas protegidas excluidas
- **THEN** dice cuántas y su tamaño, sin «Ver los avisos del análisis»

#### Scenario: Windows Update en Windows 11
- **GIVEN** la sugerencia `windows-update` sin nodos, con 1 carpeta protegida de 7,2 GB
- **WHEN** se abre Sugerencias
- **THEN** su tarjeta aparece en «Sistema y apps» sin casilla, dice «Protegida: no se puede borrar · 7,2 GB», explica que Windows la vacía solo y dónde probar a limpiarla, y no ofrece «Ver los avisos del análisis»

#### Scenario: Nada excluido no se puede borrar
- **GIVEN** una sugerencia con carpetas excluidas
- **WHEN** el usuario la selecciona y confirma el borrado
- **THEN** solo se piden borrar sus nodos; ninguna carpeta excluida llega a `delete_nodes`

### Requirement: Sugerencias de Claude en la pantalla
Con la IA activada, o con un informe de unidad guardado, la pantalla Sugerencias SHALL mostrar la sección «Sugerencias de Claude» tras los grupos de las reglas y antes de la tarjeta de la Papelera, con «Analizar la unidad con Claude» si no hay informe, o con la visión general, una tarjeta por recomendación, la fecha, el modelo y «Volver a analizar con Claude» si lo hay.

#### Scenario: Sin informe
- **WHEN** con la IA activada se abre Sugerencias de una unidad que nunca se ha analizado con Claude
- **THEN** tras los grupos de las reglas aparece «Sugerencias de Claude» con una explicación breve y «Analizar la unidad con Claude»

#### Scenario: Con informe en macOS
- **WHEN** se abre Sugerencias de «Macintosh HD» con un informe de Claude guardado
- **THEN** la sección muestra la visión general, las tarjetas con carpeta (con `~`), tamaño, acción, «Seguro» o «Revisar» y motivo, y «Claude Opus 5.5 · hace 3 horas»

#### Scenario: Con informe en Windows 11
- **WHEN** se abre Sugerencias de `C:\` con un informe guardado
- **THEN** las carpetas de las tarjetas se muestran completas con `\`

#### Scenario: IA desactivada y sin informe
- **WHEN** con la IA desactivada se abre Sugerencias de una unidad sin informe
- **THEN** la sección no aparece y la pantalla es como sin este change

#### Scenario: IA desactivada con informe
- **WHEN** con la IA desactivada se abre Sugerencias de una unidad con informe guardado
- **THEN** la sección muestra el informe sin «Volver a analizar con Claude»

### Requirement: Seleccionar sugerencias de Claude
Cada sugerencia de Claude que se puede borrar SHALL tener casilla y MUST NOT venir seleccionada: ni al abrir la pantalla, ni con «Solo las seguras». Seleccionada por el usuario, SHALL contar en el resumen y borrarse con la misma confirmación (RF-DEL-3) que las de las reglas. Las protegidas y las de acción «conservar» o «mover» no tienen casilla.

#### Scenario: Nada preseleccionado
- **GIVEN** un informe de Claude con dos recomendaciones «Seguro»
- **WHEN** el usuario abre Sugerencias
- **THEN** esas dos tarjetas aparecen sin seleccionar y el resumen cuenta solo las seguras de las reglas

#### Scenario: Solo las seguras
- **WHEN** el usuario pulsa «Solo las seguras»
- **THEN** se seleccionan las seguras de las reglas y ninguna sugerencia de Claude

#### Scenario: Seleccionar una y borrar
- **WHEN** el usuario selecciona la sugerencia de Claude `~/Downloads/Instaladores` (12 GB) y pulsa «Revisar y borrar…»
- **THEN** la confirmación la incluye como una fila más, con su carpeta y su tamaño, y nada se borra hasta confirmar

#### Scenario: Ruta protegida rechazada por el backend
- **GIVEN** una sugerencia de Claude que, por un fallo, incluye un nodo protegido y está seleccionada
- **WHEN** el usuario confirma el borrado
- **THEN** el backend rechaza la petición entera con el código `protected`, la confirmación dice «No se ha borrado nada» y por qué, y no se ha movido nada

#### Scenario: Protegida sin casilla
- **WHEN** el informe muestra una recomendación protegida
- **THEN** su tarjeta no tiene casilla y lleva el candado de protegida

### Requirement: Análisis de la unidad en curso y errores
Mientras Claude analiza la unidad, la sección SHALL mostrar «Analizando la unidad con Claude…» con el modelo, el tiempo transcurrido y «Cancelar», sin bloquear el resto de la pantalla. Si falla, la sección MUST mostrar el error de Claude Code con sus instrucciones (los mismos códigos que «¿Qué es esto?») y «Reintentar», conservando el informe guardado anterior.

#### Scenario: Seguir usando la pantalla
- **WHEN** durante el análisis de Claude el usuario selecciona una sugerencia de las reglas
- **THEN** la selección y el resumen cambian con normalidad

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar» durante el análisis de Claude
- **THEN** el proceso de Claude Code termina y la sección vuelve a como estaba antes, con el informe anterior si lo había

#### Scenario: Sin sesión en Windows 11
- **WHEN** en Windows 11 el análisis falla porque Claude Code no tiene sesión
- **THEN** la sección explica que hay que abrir PowerShell, ejecutar `claude` e iniciar sesión, con «Reintentar»

#### Scenario: Salir de la pantalla durante el análisis
- **WHEN** durante el análisis de Claude el usuario vuelve al Explorador
- **THEN** el análisis sigue y, al volver a Sugerencias, se ve en curso o ya terminado
