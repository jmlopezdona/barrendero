## ADDED Requirements

### Requirement: Selector Icicle / Treemap
El Explorador SHALL ofrecer, junto a la ruta de navegación, un selector «Icicle» / «Treemap» que cambia el mapa dibujado sin cambiar nada más (RF-EXP-8): foco, selección, marcadas, tarjeta, lista, «Para borrar» y leyenda MUST quedar igual. Al cambiar, MUST pedir al backend solo la vista del mismo foco con la profundidad del mapa elegido (4 niveles el icicle, 5 el treemap).

#### Scenario: Pasar al treemap con una selección y marcadas
- **WHEN** el foco es `Users`, la selección es `Library` y `Caches` está marcada, y el usuario elige «Treemap»
- **THEN** el treemap muestra `Users` como foco, `Library` con el anillo de seleccionado y `Caches` rayada, y la tarjeta, la lista y «Para borrar» no cambian

#### Scenario: Volver al icicle
- **WHEN** el usuario está en el treemap con el foco en `Downloads` y elige «Icicle»
- **THEN** el icicle muestra `Downloads` como foco con la misma selección

#### Scenario: Volver al icicle con un bloque que solo tiene el treemap
- **WHEN** el foco es `Macintosh HD` en el treemap, la selección es `DerivedData` (quinto nivel) y el usuario elige «Icicle»
- **THEN** el icicle muestra `Macintosh HD` como foco y la selección pasa a `Library`, su carpeta más cercana con bloque en el icicle

#### Scenario: Selector en inglés
- **WHEN** el idioma activo es el inglés
- **THEN** el selector se anuncia como «Map view» con las opciones «Icicle» y «Treemap»

### Requirement: Vista del mapa recordada
La vista elegida en el selector SHALL recordarse entre arranques de la app y aplicarse a cualquier análisis que se abra después. Sin preferencia guardada, o con una ilegible, el Explorador MUST abrir con el icicle.

#### Scenario: Reabrir la app
- **WHEN** el usuario elige «Treemap», cierra la app y vuelve a abrir un análisis
- **THEN** el Explorador abre con el treemap

#### Scenario: Primera vez
- **WHEN** el usuario abre el Explorador sin haber elegido nunca una vista
- **THEN** el Explorador abre con el icicle

### Requirement: Treemap anidado
El treemap SHALL dibujar una vista como la del icicle, pero con 5 niveles (el foco y 4 por debajo), como rectángulos anidados: el foco ocupa todo el mapa y cada carpeta lleva una franja de cabecera con su nombre y su tamaño y, debajo, sus hijos visibles como rectángulos de área proporcional a su tamaño, lo más cuadrados posible, de mayor a menor. Lo recortado por pequeño MUST dejar su hueco sin pintar.

#### Scenario: Foco en la raíz
- **WHEN** el foco es `Macintosh HD` (776 GB) y `Users` mide 530 GB
- **THEN** el rectángulo de `Users` ocupa ≈ 68 % del área bajo la cabecera del foco y es el primero, arriba a la izquierda

#### Scenario: Hueco de lo recortado
- **WHEN** una carpeta tiene hijos demasiado pequeños para la vista que suman el 10 % de su tamaño
- **THEN** sus hijos visibles ocupan ≈ 90 % del área bajo su cabecera y el resto queda vacío

#### Scenario: Carpeta sin sitio para su cabecera
- **WHEN** el rectángulo de una carpeta es demasiado pequeño para sus hijos o demasiado estrecho para el nombre en su cabecera
- **THEN** se pinta liso con el color de su tipo, sin texto y sin sus hijos, y su nombre y tamaño siguen en el tooltip y para el lector de pantalla

#### Scenario: Carpeta con 2.000 hijos pequeños
- **WHEN** el foco es una carpeta con 2.000 subcarpetas de igual tamaño
- **THEN** el treemap muestra solo la cabecera del foco y el área vacía bajo ella, sin error

#### Scenario: Carpeta con un solo hijo
- **WHEN** el foco tiene una única subcarpeta que contiene todo su tamaño
- **THEN** la subcarpeta ocupa toda el área bajo la cabecera del foco

### Requirement: Alto del treemap
El treemap SHALL ocupar el alto que queda en la columna del mapa con la ventana a su tamaño, sin crear scroll de página, y nunca menos de su alto mínimo. Al cambiar el tamaño de la ventana o el ancho del panel, MUST redibujarse con el nuevo tamaño sin pedir otra vista.

#### Scenario: Ventana maximizada
- **WHEN** la ventana mide 1440 × 900 y la vista es el treemap
- **THEN** el treemap llega hasta la leyenda y la página no tiene scroll vertical

#### Scenario: Arrastrar el divisor del panel
- **WHEN** el usuario arrastra el divisor del panel con el treemap a la vista
- **THEN** el treemap se redibuja con su nuevo ancho, sin pedir otra vista al backend

### Requirement: Entrar y subir en el treemap
En el treemap, un clic en una carpeta con algo dentro SHALL convertirla en el foco y seleccionarla, y un clic en un fichero grande, en una carpeta vacía o sin permiso o en «Otros ficheros» SHALL solo seleccionarlo (RF-EXP-2). Un clic en la cabecera del foco SHALL subir un nivel, y la cabecera MUST llevar «↑» cuando el foco no es la raíz. Un clic en el hueco de una carpeta actúa sobre esa carpeta; en el hueco del foco, solo lo selecciona.

#### Scenario: Entrar en una carpeta
- **WHEN** el foco es `Macintosh HD` y el usuario hace clic en `Users`
- **THEN** el foco pasa a `Users`, su cabecera lleva «↑» y la ruta de navegación es `Macintosh HD › Users`

#### Scenario: Subir desde la cabecera del foco
- **WHEN** el foco es `Downloads` y el usuario hace clic en su cabecera
- **THEN** el foco y la selección pasan a `jomalopez`

#### Scenario: Seleccionar un fichero grande
- **WHEN** el foco es `Downloads` y el usuario hace clic en `entrevista-completa.mov`
- **THEN** el foco sigue en `Downloads` y la tarjeta muestra el fichero

#### Scenario: Hueco del foco
- **WHEN** el usuario hace clic en el área vacía que deja lo recortado bajo la cabecera del foco
- **THEN** el foco no cambia y la selección pasa al foco

### Requirement: Teclado y alternativa accesible del treemap
El treemap SHALL manejarse con el teclado igual que el icicle (RF-EXP-7): un único punto de Tab que lleva al bloque activo; ←/→ al bloque anterior o siguiente del mismo nivel; ↓ al primer hijo visible; ↑ a su carpeta; Intro entra; Retroceso sube; Espacio marca o desmarca. Cada bloque dibujado MUST tener un elemento accesible con el mismo anuncio que en el icicle (RNF-7).

#### Scenario: Moverse entre hermanos
- **WHEN** el foco de teclado está en `Users` en el treemap y el usuario pulsa →
- **THEN** la selección pasa a `Applications` y la tarjeta la muestra

#### Scenario: Entrar con Intro y subir con Retroceso
- **WHEN** la selección es `Users` en el treemap y el usuario pulsa Intro y después Retroceso
- **THEN** el foco pasa a `Users` y después vuelve a `Macintosh HD`

#### Scenario: Un solo punto de tabulación
- **WHEN** el usuario recorre la pantalla con Tab con el treemap a la vista
- **THEN** el treemap recibe el foco una sola vez, tenga los bloques que tenga

#### Scenario: Anuncio de un bloque marcado
- **WHEN** `Developer` está marcada y el foco de teclado llega al bloque `DerivedData` (41,2 GB) del treemap
- **THEN** se anuncia «DerivedData, 41,2 GB, marcada»

#### Scenario: Bloque sin sitio
- **WHEN** una carpeta se pinta lisa por falta de sitio
- **THEN** sus hijos no tienen elemento accesible ni se llega a ellos con las flechas, y siguen en la lista de hijos del panel si son hijos del foco

### Requirement: Bloques del treemap como los del icicle
Los bloques del treemap SHALL pintarse y comportarse como los del icicle: color de su tipo (RF-EXP-3), fichero grande con icono y borde interior (RF-EXP-10), «Otros ficheros» atenuado, rayado de lo marcado y de lo que hay dentro de una marcada (RF-DEL-1), anillo del seleccionado, resaltado bajo el puntero, nombre y tamaño solo si caben, tooltip y menú contextual (RF-EXP-9).

#### Scenario: Fichero grande y ficheros sueltos
- **WHEN** el foco es `Downloads`, que contiene `entrevista-completa.mov` (12,1 GB) y 307 MB en ficheros sueltos
- **THEN** el fichero se pinta en Multimedia con su icono y su borde, y hay un bloque atenuado «Otros ficheros» de 307 MB

#### Scenario: Menú contextual en un bloque
- **WHEN** el usuario hace clic derecho en el bloque `DerivedData` del treemap
- **THEN** se selecciona y se abre el mismo menú que en el icicle, con «Marcar para borrar» y «Espacio», y el menú no borra nada

#### Scenario: Marcar desde el treemap
- **WHEN** el usuario marca `Developer` desde el treemap
- **THEN** `Developer` y todo lo que tiene dentro se ve rayado, y la barra «Para borrar» la incluye

#### Scenario: Tooltip
- **WHEN** el puntero se detiene sobre un bloque del treemap
- **THEN** se muestra el tooltip con su nombre, su tamaño y su ruta, sin tapar el bloque

### Requirement: Animación del treemap
Al cambiar de foco, el treemap SHALL animar los rectángulos desde la vista anterior a la nueva con la duración y la curva de `motion.resize`, y tras un borrado, deshacer o vaciar la Papelera, hacia los nuevos tamaños sin reanalizar (RF-DEL-4). Con «reducir movimiento» activo, MUST cambiar sin animación. Cambiar entre icicle y treemap no se anima.

#### Scenario: Entrar animado
- **WHEN** el usuario entra en `Users` en el treemap sin «reducir movimiento»
- **THEN** el rectángulo de `Users` crece hasta ocupar todo el mapa en ≈ 450 ms

#### Scenario: Tras borrar
- **WHEN** el usuario mueve a la Papelera `DerivedData` con el treemap a la vista
- **THEN** el treemap anima sus antepasados hacia los nuevos tamaños y `DerivedData` desaparece, sin reanalizar

#### Scenario: Reducir movimiento
- **WHEN** «reducir movimiento» está activo y el usuario entra en `Users` en el treemap
- **THEN** el treemap muestra la vista nueva directamente

### Requirement: Fluidez del treemap con árboles enormes
Con un árbol de 2 M de carpetas cargado, cambiar de foco y animar el treemap SHALL mantenerse a 60 fps: cada fotograma se dibuja en menos de 16 ms y la nueva vista aparece en menos de 100 ms desde el clic (RNF-2), en el MacBook y en el PC con Windows 11 de referencia.

#### Scenario: Navegación con el árbol enorme del backend simulado
- **WHEN** se navega por el árbol simulado de 2 M de carpetas en el navegador con el treemap
- **THEN** la mediana del tiempo de dibujo de un fotograma queda por debajo de 16 ms

#### Scenario: Navegación con un disco real
- **WHEN** se navega con el treemap por el análisis de la unidad de arranque en la app real, en macOS y en Windows 11
- **THEN** la animación no se entrecorta y cada vista nueva aparece en menos de 100 ms

## MODIFIED Requirements

### Requirement: Selección compartida entre icicle y lista
El mapa (el icicle o el treemap, el que esté a la vista) y la lista SHALL compartir una única selección: la tarjeta muestra la fila seleccionada y su bloque, si está visible, lleva el anillo de seleccionado; seleccionar un hijo del foco en el mapa MUST resaltar su fila. Un clic en una fila de carpeta con algo dentro SHALL entrar en ella (RF-EXP-2); en cualquier otra fila, solo seleccionarla. Un hijo sin bloque MUST poder seleccionarse desde la lista.

#### Scenario: Seleccionar una fila
- **WHEN** el foco es `Downloads` y el usuario hace clic en la fila `entrevista-completa.mov`
- **THEN** el foco sigue en `Downloads`, la tarjeta muestra el fichero y su bloque del icicle lleva el anillo de seleccionado

#### Scenario: Clic en una carpeta con algo dentro
- **WHEN** el foco es `Macintosh HD` y el usuario hace clic en la fila `Applications`
- **THEN** el foco pasa a `Applications`, la tarjeta muestra `Applications` y la ruta de navegación es `Macintosh HD › Applications`

#### Scenario: Clic en una carpeta vacía
- **WHEN** el usuario hace clic en la fila de una carpeta sin hijos ni ficheros sueltos
- **THEN** el foco no cambia y la tarjeta muestra esa carpeta

#### Scenario: Seleccionar en el icicle
- **WHEN** el usuario selecciona el bloque `System` con las flechas
- **THEN** la fila `System` aparece seleccionada en la lista

#### Scenario: Seleccionar en el treemap
- **WHEN** el treemap está a la vista y el usuario hace clic en la fila `System`
- **THEN** el bloque `System` del treemap lleva el anillo de seleccionado

#### Scenario: Hijo sin bloque
- **WHEN** el usuario selecciona con ↑/↓ (o con clic derecho) una fila cuyo hijo es demasiado pequeño para el icicle
- **THEN** la tarjeta muestra ese hijo con su ruta, el foco no cambia y ningún bloque lleva el anillo
