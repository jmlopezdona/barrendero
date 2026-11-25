# Spec Delta

## MODIFIED Requirements

### Requirement: Botones
La UI SHALL ofrecer botones de acción en las variantes principal, secundaria, fantasma y peligro, con estados hover, foco, deshabilitado y cargando, un área de clic mínima de `target.min` (o `target.dense` en listas densas) y, opcionalmente, un icono decorativo antes del texto. Un botón cargando o deshabilitado MUST NOT ejecutar su acción.

#### Scenario: Botón deshabilitado
- **WHEN** el usuario hace clic o pulsa Intro sobre un botón deshabilitado
- **THEN** no se ejecuta la acción y el botón se muestra con `accent.disabled-surface` y `accent.disabled-text` (principal) o con `text.disabled`

#### Scenario: Botón cargando
- **WHEN** un botón está en estado cargando
- **THEN** muestra un indicador de actividad, mantiene su ancho, se anuncia como ocupado (`aria-busy`) y no ejecuta la acción al pulsarlo

#### Scenario: Activar con teclado
- **WHEN** un botón habilitado tiene el foco y el usuario pulsa Intro o Espacio
- **THEN** se ejecuta su acción, igual que con un clic

#### Scenario: Botón con icono
- **WHEN** se muestra un botón fantasma denso con el icono `arrow-up` y el texto «Users»
- **THEN** el icono va antes del texto con el tamaño y el color del texto del botón, no se anuncia al lector de pantalla y el texto se recorta con puntos suspensivos si no cabe

### Requirement: Fila de carpeta
El componente de fila de carpeta SHALL mostrar una muestra de color de un token, el nombre recortado con puntos suspensivos (completo en el `title` y para el lector de pantalla), el tamaño en monoespaciada, una barra con la proporción recibida (0–1) en el color del token y, a la derecha, un icono decorativo de carpeta o de fichero. No tiene textos propios ni botones ni llama al backend: avisa con callbacks de selección, apertura y menú contextual.

#### Scenario: Carpeta con hijos
- **WHEN** se muestra `Users` (530 GB, proporción 0,68, `kind.docs`) como carpeta que se puede abrir
- **THEN** se ven la muestra rosa, el nombre, «530 GB», una barra al 68 % y el icono de carpeta, y un clic en la fila avisa de apertura y no de selección

#### Scenario: Fila que no se puede abrir
- **WHEN** se hace clic en una fila de fichero o en una carpeta que no se puede abrir
- **THEN** la fila avisa de selección y no de apertura

#### Scenario: Nombre muy largo
- **WHEN** el nombre no cabe en el ancho de la fila
- **THEN** se recorta con puntos suspensivos y el tamaño sigue entero a la derecha

### Requirement: Variantes de la fila de carpeta
La fila de carpeta SHALL admitir las variantes de carpeta, de fichero, atenuada («Otros ficheros», sin icono pero con su hueco reservado), seleccionada, con foco visible y protegida (candado de `icon.12` en `text.secondary` tras el nombre, con el nombre accesible recibido, que no se recorta con el nombre), y MUST reservar el sitio de la casilla sin mostrarla mientras no se le pase.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la fila de carpeta, seleccionada, con foco, de carpeta vacía, de fichero, atenuada, protegida, de fichero protegido y con nombre largo protegido, ninguna con botón

#### Scenario: Nombre largo con candado
- **WHEN** una fila protegida tiene un nombre que no cabe
- **THEN** el nombre se recorta con puntos suspensivos y el candado sigue visible entero tras él

#### Scenario: Iconos y columnas alineados
- **WHEN** se muestran juntas una fila de carpeta, una de fichero y la de «Otros ficheros»
- **THEN** los iconos de carpeta y de fichero tienen el mismo tamaño y color, y el tamaño de las tres filas acaba en la misma posición
