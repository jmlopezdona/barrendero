## ADDED Requirements

### Requirement: Fila de carpeta
El componente de fila de carpeta SHALL mostrar una muestra de color tomada de un token, un nombre recortado con puntos suspensivos (completo en el `title` y para el lector de pantalla), un tamaño en monoespaciada y una barra fina con la proporción recibida (0–1) en el color del token, y opcionalmente un botón para abrir con nombre accesible recibido. No tiene textos propios ni llama al backend: avisa con callbacks de selección, apertura y menú contextual.

#### Scenario: Carpeta con hijos
- **WHEN** se muestra `Users` (530 GB, proporción 0,68, `kind.docs`) con el botón de abrir
- **THEN** se ven la muestra rosa, el nombre, «530 GB», una barra al 68 % y el botón con el nombre accesible recibido («Entrar en Users»)

#### Scenario: Nombre muy largo
- **WHEN** el nombre no cabe en el ancho de la fila
- **THEN** se recorta con puntos suspensivos y el tamaño sigue entero a la derecha

### Requirement: Variantes de la fila de carpeta
La fila de carpeta SHALL admitir las variantes de fichero (icono de fichero), atenuada («Otros ficheros»), seleccionada y con foco visible, y MUST reservar el sitio de la casilla y del candado sin mostrarlos mientras no se le pasen.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la fila normal, seleccionada, con foco, de fichero, atenuada, sin botón de abrir y con nombre largo

### Requirement: Menú contextual
El componente de menú contextual SHALL mostrar, sobre `bg.raised` con `border.strong` y `shadow.menu`, una cabecera opcional (nombre, tamaño en monoespaciada y ruta recortada por el centro) y una lista de elementos con icono, texto y atajo opcional, separadores, elementos deshabilitados y elementos opcionales con una badge. MUST tener `role="menu"` con elementos `menuitem` y avisar con callbacks al elegir un elemento y al cerrarse.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el menú con cabecera, atajo, separador, elemento deshabilitado y elemento opcional con badge

### Requirement: Teclado y colocación del menú contextual
Al abrirse, el menú contextual SHALL poner el foco en el primer elemento habilitado, moverse con ↑/↓ (saltando separadores y deshabilitados), Inicio y Fin, activar con Intro o Espacio y cerrarse con Esc, Tab o un clic fuera. MUST colocarse en el punto dado, reflejándose en cada eje para quedar entero dentro de los límites indicados.

#### Scenario: Teclado
- **WHEN** el menú está abierto con «Mostrar en Finder» y «Copiar ruta» y el usuario pulsa ↓ e Intro
- **THEN** se activa «Copiar ruta» y se llama al callback de ese elemento

#### Scenario: Elemento deshabilitado
- **WHEN** el primer elemento está deshabilitado
- **THEN** el foco empieza en el segundo y ↑/↓ no se detienen en el deshabilitado

#### Scenario: Junto al borde inferior derecho
- **WHEN** se abre a 30 px de la esquina inferior derecha de sus límites
- **THEN** se coloca hacia arriba y a la izquierda del punto, entero dentro de los límites
