# folder-deletion Specification

## Purpose
Define cómo se eligen en el Explorador las carpetas y los ficheros grandes que se van a borrar, qué no se puede elegir y cuánto espacio se liberaría, antes de cualquier confirmación o borrado. Los changes siguientes del hito 2 ampliarán esta capacidad con el diálogo, el borrado, deshacer y vaciar la Papelera.

## Requirements

### Requirement: Marcar y desmarcar para borrar
El usuario SHALL poder marcar y desmarcar una carpeta o un fichero grande del análisis abierto desde su casilla en la lista, desde «Marcar para borrar» / «Quitar de «Para borrar»» en el menú contextual de su bloque o su fila, y con Espacio cuando es la selección del icicle o de la lista (RF-DEL-1). Las marcadas MUST conservarse al cambiar de foco mientras el análisis siga abierto.

#### Scenario: Marcar desde la casilla
- **WHEN** el foco es `Library` y el usuario activa la casilla de la fila `Caches` (29,4 GB)
- **THEN** `Caches` queda marcada y la barra «Para borrar» muestra «Caches · 29,4 GB»

#### Scenario: Marcar desde el menú de un bloque
- **WHEN** el usuario abre el menú contextual del bloque `DerivedData` y elige «Marcar para borrar»
- **THEN** `DerivedData` queda marcada y el menú se cierra

#### Scenario: Marcar con Espacio
- **WHEN** la selección es `Developer`, en el icicle o en la lista, y el usuario pulsa Espacio
- **THEN** `Developer` queda marcada; con otro Espacio queda desmarcada

#### Scenario: Desmarcar desde el menú
- **WHEN** `Caches` está marcada y el usuario abre su menú contextual
- **THEN** la primera entrada es «Quitar de «Para borrar»» y al elegirla `Caches` deja de estar marcada

#### Scenario: Las marcadas sobreviven a la navegación
- **WHEN** el usuario marca `Caches` dentro de `Library`, sube a `Macintosh HD` y vuelve a `Library`
- **THEN** `Caches` sigue marcada y la barra «Para borrar» la ha mostrado todo el tiempo

#### Scenario: Igual en Windows 11
- **WHEN** en `C:` el usuario pulsa `Shift+F10` sobre la fila `Temp` de `AppData\Local` y elige «Marcar para borrar»
- **THEN** `Temp` queda marcada, como en macOS

### Requirement: Marcar no borra
Marcar, desmarcar o quitar una marcada SHALL NOT mover ni borrar nada en el disco, y ninguna acción del Explorador MUST borrar sin pasar por la confirmación de RF-DEL-3. Hasta que exista esa confirmación, «Revisar y borrar…» MUST estar deshabilitado.

#### Scenario: Marcar y quitar
- **WHEN** el usuario marca `Developer` y `Caches` y después las quita del panel
- **THEN** ninguna carpeta ni fichero del disco se ha movido ni borrado

#### Scenario: Revisar y borrar deshabilitado
- **WHEN** hay dos carpetas marcadas y el usuario activa «Revisar y borrar…»
- **THEN** el botón está deshabilitado y no ocurre nada

### Requirement: Una carpeta marcada incluye lo que contiene
Marcar una carpeta SHALL desmarcar a sus descendientes marcados, para que nada se cuente dos veces (RF-DEL-1). Lo que está dentro de una carpeta marcada MUST mostrarse como marcado y MUST NOT poder marcarse ni desmarcarse por separado: su casilla aparece marcada y deshabilitada, «Marcar para borrar» aparece deshabilitado con el motivo «Ya incluida en una carpeta marcada» y Espacio no hace nada.

#### Scenario: Marcar la carpeta de una marcada
- **WHEN** `DerivedData` (41,2 GB) está marcada y el usuario marca `Developer` (78,7 GB), que la contiene
- **THEN** la barra muestra solo «Developer · 78,7 GB» y el total es 78,7 GB

#### Scenario: Dentro de una carpeta marcada
- **WHEN** `Developer` está marcada y el usuario entra en ella
- **THEN** las filas `DerivedData` y `CoreSimulator` tienen la casilla marcada y deshabilitada, y Espacio sobre ellas no cambia nada

#### Scenario: Desmarcar la carpeta
- **WHEN** `Developer` está marcada, incluye `DerivedData`, y el usuario desmarca `Developer`
- **THEN** ni `Developer` ni `DerivedData` quedan marcadas

### Requirement: Las protegidas no se pueden marcar
Un elemento que el backend informa como protegido SHALL NOT poder marcarse (RF-DEL-8): su casilla aparece deshabilitada junto al candado, «Marcar para borrar» aparece deshabilitado con el motivo «Protegida: no se puede borrar» y Espacio no hace nada. La UI MUST NOT decidir qué está protegido: usa la marca del backend.

#### Scenario: Carpeta del sistema en macOS
- **WHEN** el foco es `Macintosh HD` y el usuario intenta marcar `System` con su casilla, con el menú o con Espacio
- **THEN** `System` no queda marcada y la barra «Para borrar» sigue vacía

#### Scenario: Fichero protegido en Windows 11
- **WHEN** el foco es `C:` y el usuario abre el menú contextual de `pagefile.sys`
- **THEN** «Marcar para borrar» aparece deshabilitado con «Protegida: no se puede borrar»

#### Scenario: Carpeta estándar en sí
- **WHEN** el foco es la carpeta personal en macOS
- **THEN** la casilla de `Library` está deshabilitada y, dentro de `Library`, la de `Caches` está habilitada

### Requirement: «Otros ficheros» no se marca
La fila y el bloque «Otros ficheros» SHALL NOT poder marcarse, porque no son un elemento del disco sino la suma de los ficheros sueltos de su carpeta: la fila no lleva casilla (su hueco se conserva para alinear), «Marcar para borrar» aparece deshabilitado con el motivo «Ficheros sueltos: no se pueden marcar en bloque» y Espacio no hace nada.

#### Scenario: Fila de ficheros sueltos
- **WHEN** el foco es `Library` y la lista incluye «Otros ficheros» (9,3 GB)
- **THEN** la fila no tiene casilla y su tamaño y su barra siguen alineados con los de las demás filas

#### Scenario: Espacio sobre «Otros ficheros»
- **WHEN** la selección es el bloque «Otros ficheros» y el usuario pulsa Espacio
- **THEN** no se marca nada

### Requirement: Barra «Para borrar»
El Explorador SHALL mostrar siempre al pie de la pantalla, a todo el ancho, la barra «Para borrar» con el total marcado, un chip «<nombre> · <tamaño>» por marcada en el orden en que se marcaron, cada uno con un botón «Quitar <nombre>» que la desmarca, y «Revisar y borrar…» (RF-DEL-2). Sin marcadas, la barra MUST mostrar el total a cero y una ayuda para marcar en el sitio de los chips. Su alto MUST NOT cambiar al marcar o quitar, ni tapar la lista o el icicle.

#### Scenario: Dos marcadas
- **WHEN** están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la barra dice «Para borrar 108 GB» con los chips «Developer · 78,7 GB» y «Caches · 29,4 GB»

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
Con algo marcado y la unidad en la lista del sistema, la barra de la unidad SHALL mostrar el segmento «Marcado» con el total marcado, el segmento «En uso» sin lo marcado y la línea «→ hasta <libre + marcado> libres al borrar lo marcado» (RF-EXP-5). Sin marcadas, el segmento «Marcado» MUST medir cero y la línea no se muestra.

#### Scenario: Macintosh HD con dos marcadas
- **WHEN** la unidad tiene 212,4 GB libres de 994,7 GB y están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la leyenda dice «Marcado 108 GB», la barra pinta 108 GB rayados tras «En uso» y se lee «→ hasta 321 GB libres al borrar lo marcado» (212,4 + 108,1 GB)

#### Scenario: Quitar la última marcada
- **WHEN** el usuario quita la única marcada
- **THEN** el segmento «Marcado» se encoge hasta cero con la animación de cambio de tamaño y la línea de «libre tras borrar» desaparece

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema
- **THEN** se puede marcar igual y la barra «Para borrar» muestra el total, aunque no haya barra de la unidad

### Requirement: Lo marcado se distingue sin depender del color
Los bloques del icicle marcados, y los que están dentro de uno marcado, SHALL dibujarse con un rayado diagonal del color de su tipo con `accent`; las filas marcadas, con la casilla marcada y el nombre tachado. El elemento accesible de un bloque o una fila marcados MUST anunciarlo («Caches, 29,4 GB, marcada»), y cada marca o desmarque MUST anunciarse por la región viva de la pantalla (RNF-7).

#### Scenario: Bloques dentro de una marcada
- **WHEN** `Developer` está marcada y el foco es `Library`
- **THEN** los bloques `Developer`, `DerivedData` y `CoreSimulator` están rayados y `Application Support` no

#### Scenario: Lector de pantalla
- **WHEN** el usuario marca `Caches` con Espacio desde el icicle
- **THEN** se anuncia que `Caches` está marcada para borrar y el total, y al volver al bloque se anuncia «Caches, 29,4 GB, marcada»
