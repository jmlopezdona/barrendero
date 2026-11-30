## MODIFIED Requirements

### Requirement: Foco visible
Todo elemento interactivo que recibe el foco desde el teclado SHALL mostrar un anillo de foco de 2 px con el token `focus.ring`. Cuando la última interacción fue con el ratón (o el trackpad, o el tacto), el foco que mueve la app por su cuenta (al volver de una pantalla, al cerrar un diálogo, al quitar un chip, al cambiar la vista) MUST NOT pintar el anillo ni otro resaltado de foco, hasta que el usuario vuelva a usar el teclado.

#### Scenario: Navegar con Tab
- **WHEN** el usuario mueve el foco con Tab a un elemento interactivo
- **THEN** el elemento muestra el anillo de foco de 2 px con el color de `focus.ring`

#### Scenario: Volver de Sugerencias con el ratón
- **WHEN** el usuario abre Sugerencias con un clic y vuelve al Explorador con un clic en «Volver al explorador»
- **THEN** el foco está en «Sugerencias» de la cabecera, pero el botón no muestra el anillo ni ningún resaltado

#### Scenario: Del ratón al teclado
- **WHEN** después de usar el ratón el usuario pulsa Tab
- **THEN** el elemento que recibe el foco muestra el anillo de 2 px, como siempre

#### Scenario: Cerrar un diálogo con el ratón
- **WHEN** el usuario cierra con un clic la confirmación del borrado y el foco vuelve a una fila de la lista
- **THEN** la fila no muestra el resaltado de foco

#### Scenario: macOS y Windows 11
- **WHEN** en la app de macOS (WebKit) o de Windows 11 (WebView2) el foco se mueve por la app tras un clic
- **THEN** en los dos no se pinta el anillo, y con Tab sí

### Requirement: Botones
La UI SHALL ofrecer botones de acción en las variantes principal, secundaria, fantasma y peligro, con estados hover, foco, deshabilitado y cargando, un área de clic mínima de `target.min` (o `target.dense` en listas densas) y un icono decorativo opcional antes del texto. Un botón cargando o deshabilitado MUST NOT ejecutar su acción. La secundaria neutra MUST tener relleno y borde propios (`button.secondary-*`) que la distingan de cualquier fondo; las de tono conservan su aspecto.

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

#### Scenario: Icono en acento
- **WHEN** se muestra un botón fantasma denso con el icono `circle-alert` en acento y el texto «214 carpetas sin acceso»
- **THEN** el icono se pinta en `accent` y el texto conserva el color del botón

#### Scenario: Secundario en un diálogo, tema oscuro
- **WHEN** se muestra «Cancelar» (secundario) en un diálogo con el tema oscuro
- **THEN** el botón tiene un relleno distinto de `bg.surface` y un borde más claro que `border.strong`, y se reconoce como botón sin pasar el puntero por encima

#### Scenario: Secundario en el tema claro
- **WHEN** se muestra «Cancelar» (secundario) en un diálogo con el tema claro
- **THEN** el botón tiene un relleno gris suave distinto del blanco de `bg.surface` y un borde más oscuro que `border.strong`

#### Scenario: Secundario con tono
- **WHEN** se muestra «Deshacer» (secundario con tono) en un aviso de color
- **THEN** conserva el borde y el texto de su tono, sin el relleno del secundario neutro

### Requirement: Botones de icono con nombre accesible
Los botones que solo muestran un icono SHALL tener siempre un nombre accesible, en variantes con borde y fantasma. La variante con borde MUST usar el mismo relleno y el mismo borde que el botón secundario neutro.

#### Scenario: Nombre accesible obligatorio
- **WHEN** se usa un botón de icono sin nombre accesible
- **THEN** la comprobación de tipos de la UI falla

#### Scenario: Lector de pantalla
- **WHEN** un lector de pantalla llega a un botón de icono «Cerrar»
- **THEN** lo anuncia como botón «Cerrar» y el icono no se anuncia

#### Scenario: Con borde
- **WHEN** se muestra un botón de icono con borde junto a un botón secundario
- **THEN** los dos tienen el mismo relleno y el mismo borde

### Requirement: Diálogo modal
La UI SHALL ofrecer un diálogo modal con velo `overlay.scrim`, el título como nombre accesible y una X arriba a la derecha («Cerrar» / «Close») que MUST hacer lo mismo que Esc. Al abrirse, el foco MUST ir al propio diálogo, sin ningún control enfocado ni resaltado. Mientras está abierto, el foco MUST quedar atrapado dentro y el resto de la página MUST NOT ser operable. Durante una operación que no se puede interrumpir, MUST poder bloquearse: Esc no lo cierra y la X MUST NOT mostrarse.

#### Scenario: Abrir el diálogo
- **WHEN** el usuario abre un diálogo con un clic
- **THEN** el foco está en el propio diálogo, ningún botón ni control muestra el anillo de foco ni aspecto de enfocado, y un lector de pantalla anuncia su título

#### Scenario: Abrir el diálogo con el teclado
- **WHEN** el usuario abre un diálogo con el teclado (Intro sobre un botón, un atajo o un elemento del menú contextual)
- **THEN** el foco está en el propio diálogo, sin anillo en ningún elemento, y el primer Tab lleva a la X con el anillo de foco visible

#### Scenario: Intro al abrir
- **WHEN** un diálogo de confirmación acaba de abrirse y el usuario pulsa Intro sin haber movido el foco
- **THEN** no se ejecuta ninguna acción

#### Scenario: Foco atrapado
- **WHEN** el foco está en el último elemento del diálogo y el usuario pulsa Tab
- **THEN** el foco vuelve al primer elemento del diálogo, la X, y nunca llega a la página de detrás

#### Scenario: Cerrar con Esc
- **WHEN** el diálogo está abierto y el usuario pulsa Esc
- **THEN** el diálogo se cierra como si se hubiera cancelado y el foco vuelve al elemento que lo abrió

#### Scenario: Cerrar con la X
- **WHEN** el diálogo está abierto y el usuario activa la X con un clic, con Intro o con Espacio
- **THEN** pasa lo mismo que con Esc: se cierra como si se hubiera cancelado y el foco vuelve al elemento que lo abrió

#### Scenario: Clic fuera
- **WHEN** el usuario hace clic en el velo, fuera del diálogo
- **THEN** el diálogo no se cierra, para que una confirmación de borrado no se pierda por accidente

#### Scenario: Diálogo bloqueado
- **WHEN** el diálogo está bloqueado (p. ej. mientras se borra) y el usuario pulsa Esc
- **THEN** el diálogo sigue abierto, con el foco dentro, sin la X, y no avisa de cierre

#### Scenario: Cambio de paso
- **WHEN** el contenido del diálogo cambia de paso sin cerrarse (p. ej. de la confirmación al resultado de un borrado)
- **THEN** el foco vuelve al propio diálogo, sin anillo en ningún elemento, y el lector de pantalla puede leer el nuevo contenido

#### Scenario: Foco al desaparecer quien lo abrió
- **WHEN** el diálogo se cierra y el elemento que lo abrió ya no está en la página
- **THEN** el foco va al elemento alternativo que indique la pantalla, nunca al cuerpo de la página

#### Scenario: macOS y Windows 11
- **WHEN** se abre un diálogo con un clic en la app de macOS (WebKit) y en la de Windows 11 (WebView2)
- **THEN** en los dos el foco está en el diálogo y ningún botón sale resaltado

## ADDED Requirements

### Requirement: Botones de un diálogo
Los botones de abajo de un diálogo SHALL seguir una sola jerarquía: el botón principal es la acción a la que lleva el diálogo. En una confirmación, la acción confirmada es la principal (o de peligro) y «Cancelar» es secundario. Cuando cerrar es la salida natural del diálogo (un diálogo que solo informa o el resultado de una operación), «Cerrar» MUST ser el botón principal, y cualquier otra acción que ofrezca MUST ser secundaria.

#### Scenario: Confirmación
- **WHEN** se abre una confirmación con «Cancelar» y «Mover a la Papelera»
- **THEN** «Mover a la Papelera» es el botón principal y «Cancelar» es secundario

#### Scenario: Diálogo que solo informa
- **WHEN** se abre un diálogo cuyo único botón es «Cerrar»
- **THEN** «Cerrar» es el botón principal

#### Scenario: Resultado con otra acción
- **WHEN** el resultado de una operación ofrece «Cerrar» y otra acción, como «Eliminar definitivamente…»
- **THEN** «Cerrar» es el botón principal y la otra acción es secundaria, con su tono si lo tiene
