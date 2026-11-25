# Spec Delta

## MODIFIED Requirements

### Requirement: Variantes de la fila de carpeta
La fila de carpeta SHALL admitir las variantes de carpeta, de fichero, atenuada («Otros ficheros», sin icono pero con su hueco reservado), seleccionada, con foco visible, protegida (candado de `icon.12` en `text.secondary` tras el nombre, con el nombre accesible recibido, que no se recorta con el nombre) y marcada (nombre tachado), y MUST reservar el sitio de la casilla aunque no se le pase. La casilla que recibe en ese sitio queda fuera de la opción de la lista: activarla MUST NOT avisar de selección ni de apertura de la fila.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la fila de carpeta, seleccionada, con foco, de carpeta vacía, de fichero, atenuada, protegida, de fichero protegido, con nombre largo protegido, con casilla, marcada, protegida con la casilla deshabilitada y dentro de una marcada (casilla marcada y deshabilitada), ninguna con botón

#### Scenario: Nombre largo con candado
- **WHEN** una fila protegida tiene un nombre que no cabe
- **THEN** el nombre se recorta con puntos suspensivos y el candado sigue visible entero tras él

#### Scenario: Iconos y columnas alineados
- **WHEN** se muestran juntas una fila de carpeta con casilla, una de fichero con casilla y la de «Otros ficheros» sin casilla
- **THEN** los iconos de carpeta y de fichero tienen el mismo tamaño y color, y la muestra de color y el tamaño de las tres filas empiezan y acaban en la misma posición

#### Scenario: Clic en la casilla
- **WHEN** se hace clic en la casilla de una fila de carpeta que se puede abrir
- **THEN** la casilla cambia de estado y la fila no avisa de apertura ni de selección

### Requirement: Menú contextual
El componente de menú contextual SHALL mostrar, sobre `bg.raised` con `border.strong` y `shadow.menu`, una cabecera opcional (nombre, tamaño en monoespaciada y ruta recortada por el centro) y una lista de elementos con icono, texto y atajo opcional, separadores, elementos deshabilitados con un motivo opcional en una línea bajo su texto (`text.secondary`) y elementos opcionales con una badge. MUST tener `role="menu"` con elementos `menuitem` y avisar con callbacks al elegir un elemento y al cerrarse; el motivo MUST formar parte del nombre accesible del elemento deshabilitado.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el menú con cabecera, atajo, separador, elemento deshabilitado, elemento deshabilitado con motivo y elemento opcional con badge

#### Scenario: Motivo de un elemento deshabilitado
- **WHEN** el menú tiene «Marcar para borrar» deshabilitado con el motivo «Protegida: no se puede borrar»
- **THEN** el motivo se lee bajo el texto del elemento y el lector de pantalla anuncia los dos

## ADDED Requirements

### Requirement: Barra «Para borrar»
El componente de barra «Para borrar» SHALL mostrar en una fila, sobre `accent.surface` con borde `accent.border`, su título, el total recibido en monoespaciada con `accent`, un chip eliminable por elemento (o, sin elementos, el texto de ayuda recibido) y, a la derecha, el botón principal recibido, que puede estar deshabilitado. Es presentacional: recibe los textos ya formateados y avisa con callbacks al quitar un elemento y al activar el botón principal.

#### Scenario: Con elementos
- **WHEN** recibe el total «108 GB» y los elementos «Developer · 78,7 GB» y «Caches · 29,4 GB»
- **THEN** muestra en una fila el título, el total, un chip por elemento y el botón, y activar «Quitar Caches» avisa de que se quiere quitar `Caches`

#### Scenario: Sin elementos
- **WHEN** no recibe elementos
- **THEN** muestra el total recibido, la ayuda recibida en el sitio de los chips y el botón principal, con el mismo alto que con chips

#### Scenario: Nombre largo
- **WHEN** un elemento tiene un nombre más ancho que el máximo de un chip
- **THEN** el nombre se recorta con puntos suspensivos, completo en el `title`, y el botón de quitar sigue visible

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la barra vacía, con dos elementos, con muchos elementos recogida y desplegada, y con nombres largos

### Requirement: Chips que no caben en la barra
Los chips de la barra «Para borrar» SHALL ocupar una sola línea; los que no caben MUST resumirse en un botón «+N» que despliega la barra en varias líneas, con un alto máximo y desplazamiento propio, y que la recoge de nuevo.

#### Scenario: Más elementos de los que caben
- **WHEN** recibe 17 elementos y en el ancho disponible caben 5 chips
- **THEN** muestra 5 chips y «+12» con `aria-expanded="false"`; al activarlo, muestra los 17 en varias líneas sin pasar de su alto máximo y el botón dice «Ver menos» con `aria-expanded="true"`

#### Scenario: Cambio de ancho
- **WHEN** la ventana se estrecha con la barra recogida
- **THEN** caben menos chips y el número de «+N» crece en la misma medida, sin que ningún chip quede cortado
