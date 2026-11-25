## ADDED Requirements

### Requirement: Caja de ruta
La UI SHALL ofrecer una caja de ruta presentacional con icono de carpeta y la ruta en tipografía monoespaciada sobre `bg.code`, en una sola línea que no desborda su contenedor; el texto que recibe ya viene recortado y la ruta completa MUST estar disponible para el lector de pantalla y como texto emergente.

#### Scenario: Caja de ruta en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** la caja de ruta aparece con una ruta corta y con una ruta recortada por el centro, con el aspecto de la mesa «Analizando»

#### Scenario: Ruta completa accesible
- **WHEN** la caja muestra `/Users/jomalopez/…/data/Containers`
- **THEN** el lector de pantalla y el texto emergente dan la ruta completa

### Requirement: Fila de tamaño
La UI SHALL ofrecer una fila de tamaño presentacional con una etiqueta en monoespaciada recortada con puntos suspensivos, el tamaño ya formateado y una barra fina cuya longitud es una fracción entre 0 y 1 y cuyo color sale de un token; los cambios de longitud se animan con `motion.resize`.

#### Scenario: Fila en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** la fila de tamaño aparece con barra llena, a media longitud y con una etiqueta larga recortada

#### Scenario: Etiqueta larga
- **WHEN** la etiqueta no cabe en la fila
- **THEN** se recorta con puntos suspensivos sin empujar el tamaño fuera de la fila, y la etiqueta completa sigue disponible para el lector de pantalla

#### Scenario: Reducir movimiento
- **WHEN** el sistema tiene activado «reducir movimiento» y cambia la fracción
- **THEN** la barra cambia de longitud sin animación

### Requirement: Aviso de lista
La UI SHALL ofrecer un aviso de lista presentacional, sin superficie propia, con icono de aviso (en `accent`) o de información (en `text.secondary`), título, texto y una acción opcional con aspecto de enlace operable con teclado.

#### Scenario: Aviso con acción
- **WHEN** se muestra el aviso «37 carpetas sin permiso de lectura» con la acción «Ver lista»
- **THEN** lleva el icono de aviso en `accent` y «Ver lista» se activa con clic, Intro o Espacio y avisa con un callback

#### Scenario: Aviso informativo
- **WHEN** se muestra el aviso informativo «Se omiten otros volúmenes»
- **THEN** lleva el icono de información en `text.secondary` y ninguna acción

#### Scenario: Avisos en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** el aviso de lista aparece en sus variantes de aviso con acción e informativo

### Requirement: Barra de progreso detenida
La barra de progreso SHALL ofrecer una variante detenida, para cuando el trabajo se está parando, con el relleno en `text.disabled` y sin brillo animado, conservando su valor y sus atributos `aria-*`.

#### Scenario: Cancelando un análisis
- **WHEN** la barra al 62 % pasa a la variante detenida
- **THEN** el relleno sigue ocupando el 62 %, se pinta en `text.disabled` y no tiene brillo
