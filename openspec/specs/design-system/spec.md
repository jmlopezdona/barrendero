# design-system Specification

## Purpose

Define la fuente única de valores visuales de la interfaz de Barrendero (colores, tipografía, espaciado, radios, elevación y movimiento) y las garantías base de apariencia y accesibilidad que comparten todas las pantallas en macOS y Windows.

## Requirements

### Requirement: Fuente única de tokens
Todos los colores, tamaños, radios, sombras y duraciones de la UI SHALL salir de un único fichero de tokens. Las salidas que consumen los componentes (variables CSS) y el Canvas (constantes) SHALL generarse a partir de él y MUST NOT editarse a mano.

#### Scenario: Salidas generadas al día
- **WHEN** se ejecutan las pruebas de la UI con los ficheros generados tal como están en el repositorio
- **THEN** las pruebas pasan solo si regenerarlos desde la fuente de tokens produce exactamente el mismo contenido

#### Scenario: Salida editada a mano
- **WHEN** alguien cambia un valor directamente en un fichero generado sin cambiar la fuente de tokens
- **THEN** las pruebas de la UI fallan e indican cómo regenerar los ficheros

### Requirement: Capas de tokens
Los tokens SHALL organizarse en tres capas: primitivos, semánticos y de dominio (`kind.*`, `usage.*`). Los semánticos se definen una vez por tema (claro y oscuro) con las mismas claves. Los componentes y pantallas MUST usar solo tokens semánticos y de dominio; los primitivos solo se referencian desde otros tokens.

#### Scenario: Los primitivos no se exponen a los componentes
- **WHEN** se generan las variables CSS
- **THEN** existen variables para los tokens semánticos y de dominio (p. ej. `bg.canvas`, `kind.dev`, `usage.trash`) y no existe ninguna para los primitivos (p. ej. `gray.900`)

#### Scenario: Una variable por token, con el valor del tema activo
- **WHEN** se generan las variables CSS
- **THEN** cada token semántico tiene una sola variable (p. ej. `--bz-bg-canvas`), cuyo valor es el del tema activo

### Requirement: Cobertura del diseño validado
Cada color y cada sombra que usa el diseño de alta fidelidad validado (`docs/design-hifi/sources/`) SHALL corresponder a un token con el mismo valor, para que ninguna pantalla necesite valores escritos a mano.

#### Scenario: Todos los colores del canvas tienen token
- **WHEN** se extraen todos los colores (hexadecimales y `rgba`) de las fuentes del diseño validado
- **THEN** cada uno coincide con el valor de algún token de color

#### Scenario: Color nuevo en el diseño
- **WHEN** una versión nueva del diseño validado introduce un color sin token
- **THEN** la prueba de cobertura falla y nombra ese color

### Requirement: Valores del tema oscuro
El tema oscuro SHALL usar los valores del diseño validado (`docs/04-diseno-ui.md` §2.2 y `05-sistema-de-diseno.png`): por ejemplo, `bg.canvas` `#111317`, `text.primary` `#E8EAED`, `accent` `#F5B544`, `kind.dev` `#5B9BF8` y `usage.free` `#262A31`.

#### Scenario: Catálogo frente a la captura de referencia
- **WHEN** se abre el catálogo de tokens en desarrollo
- **THEN** cada color semántico, de tipo y de barra muestra su nombre y el mismo valor que la página «Sistema de diseño» del diseño validado

### Requirement: Tipografías incluidas en la app
La UI SHALL usar Inter para la interfaz y JetBrains Mono para tamaños, rutas y contadores, ambas incluidas en la app. La app MUST NOT pedir tipografías ni ningún otro recurso de estilo a servidores externos.

#### Scenario: Sin conexión
- **WHEN** la app se abre sin conexión a internet
- **THEN** los textos se muestran en Inter y los valores numéricos en JetBrains Mono

#### Scenario: Ninguna petición externa
- **WHEN** se carga cualquier pantalla de la UI
- **THEN** todas las peticiones de tipografías y estilos van a la propia app y ninguna a otro origen

### Requirement: Cifras tabulares
Los textos en la tipografía monoespaciada SHALL usar cifras tabulares, para que los números no cambien de ancho al recalcular.

#### Scenario: Recalcular un tamaño
- **WHEN** un valor monoespaciado cambia, por ejemplo de `41,2 GB` a `11,8 GB`
- **THEN** cada cifra ocupa el mismo ancho antes y después del cambio

### Requirement: Reducir movimiento
Con la preferencia «reducir movimiento» del sistema activa, las transiciones de cambio de tamaño (`motion.resize`) SHALL durar 0 ms tanto en los componentes como en el Canvas.

#### Scenario: Preferencia activa
- **WHEN** el sistema (macOS o Windows 11) tiene activa la reducción de movimiento
- **THEN** la duración de `motion.resize` que reciben los componentes y el Canvas es 0 ms

#### Scenario: Preferencia inactiva
- **WHEN** la reducción de movimiento está desactivada
- **THEN** `motion.resize` dura 450 ms con la curva `cubic-bezier(.2,.8,.2,1)`

### Requirement: Contraste de texto
Cada combinación de token de texto y fondo prevista por el sistema de diseño SHALL cumplir contraste AA (≥ 4,5:1) en los dos temas, incluido el texto oscuro sobre los colores `kind.*`.

#### Scenario: Comprobación de pares
- **WHEN** se calcula el contraste de cada par texto/fondo declarado en los tokens, con los valores del tema claro y con los del oscuro
- **THEN** todos alcanzan al menos 4,5:1, y un par por debajo en cualquiera de los dos temas hace fallar las pruebas y dice en cuál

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
### Requirement: Catálogo solo en desarrollo
El catálogo del sistema de diseño (`/catalog`) SHALL estar disponible en desarrollo para revisar los tokens y los componentes base con todas sus variantes y estados, en el tema claro y en el oscuro, y MUST NOT estar accesible en la app distribuida.

#### Scenario: Desarrollo
- **WHEN** se abre `/catalog` con la UI en modo desarrollo
- **THEN** se muestran los tokens de color, tipografía, espaciado, radios, elevación y movimiento

#### Scenario: Componentes en el catálogo
- **WHEN** se abre `/catalog` con la UI en modo desarrollo
- **THEN** se muestra una sección «Componentes» con cada componente base en todas sus variantes y estados, y los interactivos (diálogo, chip, casillas, radios) funcionan

#### Scenario: Los dos temas en el catálogo
- **WHEN** en `/catalog` se cambia el tema con su selector
- **THEN** los tokens muestran los valores de ese tema y los componentes se dibujan con ellos

#### Scenario: Compilación de producción
- **WHEN** se navega a `/catalog` en la app compilada para distribuir
- **THEN** el catálogo no se muestra

### Requirement: Componentes base solo con tokens
Los componentes base (botones, casillas, radios, barras, badges, chips, tarjetas, avisos, toasts, diálogo y ruta) SHALL tomar todos sus colores, tamaños, radios, sombras y duraciones de los tokens. Un valor que el diseño validado necesite y no tenga token MUST añadirse antes a la fuente de tokens.

#### Scenario: Valor escrito a mano
- **WHEN** el estilo de un componente base contiene un color hexadecimal, `rgb(…)`, `rgba(…)` o una longitud en px que no sale de una variable de token
- **THEN** las pruebas de la UI fallan y nombran el componente y el valor

#### Scenario: Catálogo frente a la captura de referencia
- **WHEN** se abre la sección de componentes del catálogo en desarrollo
- **THEN** cada componente muestra las variantes de la sección «Componentes» de `05-sistema-de-diseno.png` con los mismos colores, radios y tamaños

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
Los botones que solo muestran un icono SHALL tener siempre un nombre accesible, en variantes con borde, fantasma y en pista. La variante con borde MUST usar el mismo relleno y el mismo borde que el botón secundario neutro. La variante en pista MUST verse como la pista del selector de opciones. Un botón de icono MAY ser de dos estados: entonces MUST anunciar si está pulsado (`aria-pressed`) y distinguir los estados con colores de los tokens, sin cambiar su nombre accesible.

#### Scenario: Nombre accesible obligatorio
- **WHEN** se usa un botón de icono sin nombre accesible
- **THEN** la comprobación de tipos de la UI falla

#### Scenario: Lector de pantalla
- **WHEN** un lector de pantalla llega a un botón de icono «Cerrar»
- **THEN** lo anuncia como botón «Cerrar» y el icono no se anuncia

#### Scenario: Con borde
- **WHEN** se muestra un botón de icono con borde junto a un botón secundario
- **THEN** los dos tienen el mismo relleno y el mismo borde

#### Scenario: En pista
- **WHEN** se muestra un botón de icono en pista junto al selector de opciones
- **THEN** los dos tienen el mismo alto, el mismo fondo y el mismo borde de pista, y pulsado el botón tiene el fondo de la opción elegida

#### Scenario: Dos estados
- **WHEN** un botón de icono de dos estados pasa de pulsado a no pulsado
- **THEN** el lector de pantalla lo anuncia con el mismo nombre y su nuevo estado, y el icono y su color cambian

#### Scenario: Dos estados en el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el botón de icono de dos estados en pista, pulsado y sin pulsar, y se puede cambiar con el ratón y con el teclado

### Requirement: Casillas de verificación
La UI SHALL ofrecer casillas con los estados sin marcar, marcada, indeterminada y deshabilitada, usando `accent` para lo marcado, y operables con Espacio.

#### Scenario: Marcar con teclado
- **WHEN** una casilla tiene el foco y el usuario pulsa Espacio
- **THEN** cambia entre marcada y sin marcar y se anuncia su nuevo estado

#### Scenario: Estado indeterminado
- **WHEN** una casilla está en estado indeterminado
- **THEN** se muestra con un guion y se anuncia como «mixta» (`aria-checked="mixed"` o equivalente nativo)

#### Scenario: Casilla deshabilitada
- **WHEN** el usuario hace clic o pulsa Espacio sobre una casilla deshabilitada
- **THEN** su estado no cambia y su etiqueta se muestra con `text.disabled`

### Requirement: Grupos de opciones
La UI SHALL ofrecer grupos de opciones excluyentes con nombre accesible, navegables con las flechas, en los que una opción puede tener la variante de peligro (`danger`).

#### Scenario: Cambiar de opción con las flechas
- **WHEN** el foco está en la opción «Papelera» de un grupo y el usuario pulsa la flecha abajo
- **THEN** queda seleccionada la opción «Definitivo» y la anterior se deselecciona

#### Scenario: Opción de peligro
- **WHEN** se selecciona una opción con la variante de peligro
- **THEN** su marca se pinta con `danger` en lugar de `accent`

### Requirement: Barra de uso de la unidad
La barra de uso SHALL mostrar los segmentos en el orden usado → en Papelera → marcado → libre, con el rayado de `usage.trash` y `usage.marked`, proporcionales a sus bytes, y exponer un resumen accesible con su texto.

#### Scenario: Barra apilada
- **WHEN** una unidad de 1.000 GB tiene 580 GB usados, 90 GB en la Papelera y 110 GB marcados
- **THEN** la barra muestra 58 %, 9 % y 11 % en ese orden, y el resto con `usage.free`

#### Scenario: Aviso por encima del 85 %
- **WHEN** una barra simple representa un uso del 91 %
- **THEN** el relleno usa el color de aviso del diseño validado en lugar de `usage.used`

#### Scenario: Uso del 85 % justo
- **WHEN** una barra simple representa un uso del 85 %
- **THEN** el relleno usa `usage.used`

#### Scenario: Valores fuera de rango
- **WHEN** la suma de los segmentos supera la capacidad o algún valor es negativo
- **THEN** cada segmento se acota entre 0 y lo que queda de la barra, sin desbordarla

### Requirement: Barra de progreso
La barra de progreso SHALL mostrar un valor determinado entre 0 y 100 con el rol `progressbar` y sus valores `aria-valuenow`, `aria-valuemin` y `aria-valuemax`, con un brillo animado en bucle de `motion.shimmer`.

#### Scenario: Progreso en curso
- **WHEN** la barra recibe un valor de 62
- **THEN** el relleno ocupa el 62 % y `aria-valuenow` es 62

#### Scenario: Reducir movimiento
- **WHEN** el sistema (macOS o Windows 11) tiene activa la reducción de movimiento
- **THEN** la barra no muestra el brillo animado y los cambios de valor no se animan

### Requirement: Animación de cambios de tamaño en las barras
Cuando cambia el valor de una barra de uso o de progreso, el cambio de ancho SHALL animarse con `motion.resize`, que dura 0 ms con «reducir movimiento».

#### Scenario: Recalcular tras borrar
- **WHEN** el segmento usado de una barra pasa del 58 % al 47 %
- **THEN** el ancho se anima durante la duración de `motion.resize` (450 ms, o 0 ms con reducir movimiento)

### Requirement: Badges y chips
La UI SHALL ofrecer badges de estado (seguro, revisar y neutral) y chips eliminables. El botón de quitar de un chip MUST tener un nombre accesible que incluya el texto del chip y un área de clic de al menos 28 px.

#### Scenario: Quitar un chip
- **WHEN** el usuario activa el botón de quitar del chip «Caches · 29,4 GB» con clic, Intro o Espacio
- **THEN** el chip notifica que se quiere quitar, y el botón se anuncia como «Quitar Caches»

#### Scenario: Badge no depende solo del color
- **WHEN** se muestra un badge «Protegida»
- **THEN** lleva texto y, si el diseño lo indica, icono de candado; nunca solo color

### Requirement: Tarjetas, avisos y cifras destacadas
La UI SHALL ofrecer tarjetas (superficie y acento), avisos en línea (aviso e info) con icono, título, texto y una acción opcional, y cifras destacadas con etiqueta y valor en tipografía monoespaciada.

#### Scenario: Aviso de permisos
- **WHEN** se muestra un aviso de tipo aviso con la acción «Abrir Ajustes del Sistema»
- **THEN** se pinta sobre `accent.surface` con borde `accent.border`, y la acción es un botón con borde `accent.border-strong` operable con teclado

#### Scenario: Cifra destacada
- **WHEN** una cifra destacada muestra «1.284.311» con la etiqueta «Ficheros»
- **THEN** el valor usa la tipografía monoespaciada con cifras tabulares

### Requirement: Toasts
La UI SHALL ofrecer toasts de éxito (claro, con o sin acciones) y de error (con acción opcional). El de éxito MUST anunciarse como estado (`role="status"`) y el de error como alerta (`role="alert"`).

#### Scenario: Toast de éxito con acciones
- **WHEN** se muestra el toast «Movido a la Papelera: 108 GB» con las acciones «Deshacer» y «Vaciar Papelera…»
- **THEN** se pinta sobre `bg.inverse` con sombra `shadow.float`, las dos acciones son alcanzables con Tab y un lector de pantalla lo anuncia sin mover el foco

#### Scenario: Toast de error
- **WHEN** se muestra el toast «Borrado parcial: 2 elementos no se pudieron borrar»
- **THEN** se pinta con `danger.surface` y `danger.border` y se anuncia como alerta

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
### Requirement: Ruta de navegación
La ruta de navegación SHALL mostrar cada nivel como un botón con separadores, marcar el nivel actual con `aria-current="page"` y estar dentro de una región de navegación con nombre accesible. Un nivel más ancho que `crumb.max` MUST recortarse con puntos suspensivos y mostrar el nombre completo al dejar el puntero encima; los niveles que no caben en una línea pasan a la siguiente.

#### Scenario: Subir a un antepasado
- **WHEN** el usuario activa el nivel «Users» en la ruta «Macintosh HD › Users › Library»
- **THEN** la ruta notifica que se ha elegido «Users»

#### Scenario: Nivel actual
- **WHEN** se muestra la ruta
- **THEN** el último nivel se pinta con `bg.raised` y `text.primary`, se anuncia como página actual y los separadores no se anuncian

#### Scenario: Nombre muy largo
- **WHEN** un nivel se llama con un nombre de 200 caracteres
- **THEN** ocupa como mucho `crumb.max` en una sola línea, termina en «…» y su nombre completo está en el `title` y en el nombre accesible

### Requirement: Iconos de la interfaz
Los iconos de los componentes SHALL ser de trazo de 2 px de un único conjunto incluido en la app, con tamaños de token. Los iconos decorativos MUST estar ocultos a los lectores de pantalla y la UI MUST NOT usar emojis como iconos.

#### Scenario: Icono decorativo
- **WHEN** un componente muestra un icono junto a un texto
- **THEN** el icono lleva `aria-hidden="true"`

#### Scenario: Sin conexión
- **WHEN** la app se abre sin conexión a internet
- **THEN** todos los iconos se muestran, porque ninguno se pide a otro origen

### Requirement: Mismo comportamiento en macOS y Windows 11
Los componentes base SHALL verse y comportarse igual en el webview de macOS (WebKit) y en el de Windows 11 (WebView2): mismas variantes, mismo teclado y mismo anillo de foco.

#### Scenario: macOS
- **WHEN** se recorre la sección de componentes del catálogo con Tab en `pnpm tauri dev` en macOS
- **THEN** cada componente interactivo muestra el anillo `focus.ring` de 2 px y el diálogo se cierra con Esc

#### Scenario: Windows 11
- **WHEN** se recorre la sección de componentes del catálogo con Tab en `pnpm tauri dev` en Windows 11
- **THEN** cada componente interactivo muestra el anillo `focus.ring` de 2 px y el diálogo se cierra con Esc

### Requirement: Tarjeta de unidad
La UI SHALL ofrecer una tarjeta de unidad presentacional con icono, nombre, subtítulo, porcentaje, usado / total, barra simple, espacio libre, estado del análisis y acciones, en las variantes sin analizar, analizada (con acción secundaria), poco espacio y sin respuesta, construida sobre los componentes base y solo con tokens.

#### Scenario: Variantes en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** la tarjeta de unidad aparece en sus variantes sin analizar, analizada con «Ver último análisis», poco espacio y sin respuesta, con el aspecto de `01-unidades-macos.png` y de las mesas de estados de Unidades

#### Scenario: Variante poco espacio
- **WHEN** la tarjeta recibe un uso del 91 %
- **THEN** la barra usa `usage.warning-fill` y el texto del espacio libre usa `usage.warning`

#### Scenario: Variante sin respuesta
- **WHEN** la tarjeta no recibe datos de espacio
- **THEN** muestra «No responde» en lugar del porcentaje y la barra, y su acción principal está deshabilitada

#### Scenario: Nombres largos
- **WHEN** el nombre de la unidad no cabe en una línea de la tarjeta
- **THEN** se recorta con puntos suspensivos sin desbordar la tarjeta y el nombre completo sigue disponible para el lector de pantalla

### Requirement: Esqueleto de carga
La UI SHALL ofrecer un esqueleto de carga con la forma de los elementos que sustituye (tarjetas y filas), oculto a los lectores de pantalla, con un brillo animado que se desactiva con «reducir movimiento».

#### Scenario: Esqueleto en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** el esqueleto aparece en sus variantes de tarjeta y de fila

#### Scenario: Reducir movimiento
- **WHEN** el sistema tiene activado «reducir movimiento»
- **THEN** el esqueleto se muestra sin animación

#### Scenario: Lector de pantalla
- **WHEN** un lector de pantalla recorre una región con esqueletos
- **THEN** no anuncia los esqueletos; el estado de carga lo comunica la región que los contiene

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
La UI SHALL ofrecer un aviso de lista presentacional, sin superficie propia, con icono de aviso (en `accent`) o de información (en `text.secondary`), título, texto y una acción opcional con aspecto de enlace operable con teclado. El aviso MAY llevar además una acción propia (un botón denso), que va en la misma fila que el enlace y antes de él (add-permissions-onboarding).

#### Scenario: Aviso con acción
- **WHEN** se muestra el aviso «37 carpetas sin permiso de lectura» con la acción «Ver lista»
- **THEN** lleva el icono de aviso en `accent` y «Ver lista» se activa con clic, Intro o Espacio y avisa con un callback

#### Scenario: Aviso con una acción propia
- **WHEN** se muestra el aviso «193 carpetas protegidas por macOS» con «Abrir Ajustes del Sistema» y «Ver lista»
- **THEN** «Abrir Ajustes del Sistema» es un botón denso de 36 px de alto a la izquierda de «Ver lista», en la misma fila, y cada uno avisa con su callback

#### Scenario: Aviso informativo
- **WHEN** se muestra el aviso informativo «Se omiten otros volúmenes»
- **THEN** lleva el icono de información en `text.secondary` y ninguna acción

#### Scenario: Avisos en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** el aviso de lista aparece en sus variantes de aviso con acción, con acción propia e informativo

### Requirement: Barra de progreso detenida
La barra de progreso SHALL ofrecer una variante detenida, para cuando el trabajo se está parando, con el relleno en `text.disabled` y sin brillo animado, conservando su valor y sus atributos `aria-*`.

#### Scenario: Cancelando un análisis
- **WHEN** la barra al 62 % pasa a la variante detenida
- **THEN** el relleno sigue ocupando el 62 %, se pinta en `text.disabled` y no tiene brillo

### Requirement: Leyenda de tipos
El componente de leyenda SHALL mostrar una lista de elementos, cada uno con una muestra de color tomada de un token y su nombre recibido como texto, y opcionalmente un elemento con el icono de fichero en lugar de la muestra. Las muestras MUST ser decorativas para el lector de pantalla, que lee la lista con su nombre accesible.

#### Scenario: Leyenda del Explorador
- **WHEN** se muestra con los seis tipos y el elemento de fichero
- **THEN** cada tipo tiene su muestra `kind.*` y el último elemento lleva el icono de fichero y el texto recibido («Fichero ≥ 1 GB»)

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la leyenda con y sin el elemento de fichero

### Requirement: Tooltip
El componente de tooltip SHALL mostrar un nombre, un tamaño en monoespaciada y una ruta recortada por el centro, sobre `bg.raised` con `shadow.menu`, en una posición dada. MUST colocarse dentro de los límites que se le indiquen, desplazándose al otro lado del punto si no cabe, y MUST tener `role="tooltip"`. Si no cabe ni debajo ni encima del bloque que se le da, MUST colocarse debajo o encima del punto, sin taparlo.

#### Scenario: Junto al borde derecho
- **WHEN** se coloca a 20 px del borde derecho de sus límites
- **THEN** aparece a la izquierda del punto, entero dentro de los límites

#### Scenario: Ruta larga
- **WHEN** la ruta no cabe en el ancho máximo
- **THEN** se recorta por el centro con puntos suspensivos y conserva el principio y el nombre final

#### Scenario: Bloque tan alto como sus límites
- **WHEN** el bloque que se le da ocupa todo el alto de sus límites y el punto está en su mitad superior
- **THEN** aparece debajo del punto, separado por el hueco, sin taparlo y entero dentro de los límites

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
La fila de carpeta SHALL admitir las variantes de carpeta, de fichero, atenuada («Otros ficheros», sin icono pero con su hueco reservado), seleccionada, con foco visible, protegida (candado de `icon.12` en `text.secondary` tras el nombre, con el nombre accesible recibido, que no se recorta con el nombre) y marcada (nombre tachado), y MUST reservar el sitio de la casilla aunque no se le pase.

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

### Requirement: Casilla de la fila de carpeta
La casilla que recibe la fila de carpeta SHALL quedar fuera de la opción de la lista: activarla MUST avisar solo del cambio de la casilla, nunca de selección ni de apertura de la fila.

#### Scenario: Casilla de una fila de fichero
- **WHEN** se hace clic en la casilla de una fila de fichero
- **THEN** la fila avisa de que la casilla cambia y no avisa de selección

### Requirement: Menú contextual
El componente de menú contextual SHALL mostrar, sobre `bg.raised` con `border.strong` y `shadow.menu`, una cabecera opcional (nombre, tamaño en monoespaciada y ruta recortada por el centro) y una lista de elementos con icono, texto y atajo opcional, separadores, elementos deshabilitados con un motivo opcional en una línea bajo su texto (`text.secondary`) y elementos opcionales con una badge.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el menú con cabecera, atajo, separador, elemento deshabilitado, elemento deshabilitado con motivo y elemento opcional con badge

#### Scenario: Motivo de un elemento deshabilitado
- **WHEN** el menú tiene «Marcar para borrar» deshabilitado con el motivo «Protegida: no se puede borrar»
- **THEN** el motivo se lee bajo el texto del elemento y el lector de pantalla anuncia los dos

### Requirement: Semántica del menú contextual
El menú contextual SHALL tener `role="menu"` con elementos `menuitem` y avisar con callbacks al elegir un elemento y al cerrarse. El motivo de un elemento deshabilitado MUST formar parte de su nombre accesible.

#### Scenario: Elegir un elemento
- **WHEN** el usuario elige «Copiar ruta» con un clic
- **THEN** el menú avisa con el id de ese elemento

#### Scenario: Nombre accesible con el motivo
- **WHEN** «Marcar para borrar» está deshabilitado con el motivo «Protegida: no se puede borrar»
- **THEN** su nombre accesible es «Marcar para borrar. Protegida: no se puede borrar»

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

### Requirement: Lista de rutas a borrar
La UI SHALL ofrecer una lista de rutas con su tamaño para la confirmación de borrado: cada ruta completa en monoespaciada sobre `bg.code`, recortada por el centro si no cabe (completa en el `title` y para el lector de pantalla), con el tamaño a la derecha y, si se da, un título encima y un detalle tras la ruta. Con muchas rutas, la lista MUST tener alto máximo y desplazamiento propio. Recibe los textos ya formateados.

#### Scenario: Dos rutas
- **WHEN** recibe `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB)
- **THEN** muestra las dos filas con la ruta a la izquierda y el tamaño a la derecha, como en `03.3-confirmar.png`

#### Scenario: Ruta larga
- **WHEN** una ruta es más ancha que la lista
- **THEN** se recorta por el centro con «…», conserva el nombre final y el tamaño sigue visible

#### Scenario: Filas con título y detalle
- **WHEN** recibe «node_modules» con la ruta `~/Development`, el detalle «23 carpetas» y 18,4 GB
- **THEN** la fila muestra el título encima, la ruta con su detalle debajo y el tamaño a la derecha, y el lector de pantalla oye el título, la ruta, el detalle y el tamaño

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la lista con dos rutas, con rutas largas, con 17 rutas y con filas con título y detalle

### Requirement: Resultado de un borrado
La UI SHALL ofrecer un componente presentacional que muestra el resultado de un borrado con fallos: un resumen y una fila por elemento con su estado (borrado, borrado en parte, no borrado), su nombre, su tamaño o lo liberado y lo que queda, su motivo y, si los hay, los primeros errores con su ruta en monoespaciada y «y N más». Los estados MUST distinguirse por icono y texto, no solo por color.

#### Scenario: Tres estados
- **WHEN** recibe un elemento borrado, uno borrado en parte con dos errores y uno no borrado
- **THEN** cada fila lleva su icono y su texto de estado, la parcial lista sus dos errores con la ruta, y la no borrada su motivo

#### Scenario: Resumen anunciado
- **WHEN** se muestra el resultado
- **THEN** su resumen se anuncia como alerta, sin mover el foco

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el resultado con los tres estados y con muchos errores

### Requirement: Icono del diálogo según lo que hace
Un diálogo con icono SHALL mostrarlo en una caja de peligro (`danger.icon-surface` con el icono en `danger`) cuando confirma algo que borra, y en una caja de acento (`accent.icon-surface` con el icono en `accent`) cuando no borra nada, para no alarmar donde no hay riesgo. Los dos colores salen de tokens.

#### Scenario: Vaciar la Papelera
- **WHEN** se abre la confirmación de vaciar la Papelera
- **THEN** su icono de papelera está en la caja de peligro

#### Scenario: Sin acceso a la Papelera
- **WHEN** se abre el diálogo que ofrece abrir la Papelera en Finder porque Barrendero no la puede leer
- **THEN** su icono de candado está en la caja de acento y el diálogo no tiene ningún botón de peligro

### Requirement: Lista de carpetas sin permiso
La UI SHALL ofrecer una lista de carpetas sin permiso agrupada por motivo, sobre `bg.code`: cada grupo con su título (solo si hay varios grupos), las rutas en monoespaciada recortadas con «…» (completas en el `title`) y, si se han dejado rutas fuera, una línea con cuántas más hay. La lista MUST tener alto máximo (`dialog.list-max`), desplazamiento propio y foco de teclado para desplazarla. Es presentacional: recibe los textos ya escritos y la usan Analizando y el Explorador.

#### Scenario: Dos motivos
- **WHEN** recibe 193 carpetas protegidas por macOS (4 listadas) y 21 sin permiso de lectura (3 listadas)
- **THEN** muestra los dos grupos con su título, `~/Library/Mail` con su ruta completa en el `title`, «Y 189 más.» y «Y 18 más.»

#### Scenario: Un solo motivo
- **WHEN** recibe solo las carpetas sin permiso de lectura de Windows, todas listadas
- **THEN** no muestra título de grupo ni línea de «más»

#### Scenario: Con el teclado
- **WHEN** el usuario llega a la lista con Tab
- **THEN** la lista recibe el foco y se puede desplazar con las flechas

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la lista con dos motivos y con uno solo

### Requirement: Divisor redimensionable
La UI SHALL ofrecer un divisor vertical presentacional que ocupa el hueco entre dos zonas: invisible en reposo, con una línea `accent` y el cursor de redimensionar en horizontal al pasar el puntero, al arrastrar o con el foco. Recibe su valor, sus límites y su nombre accesible, avisa de cada cambio y del doble clic, y no guarda ni calcula anchos. Sus tamaños y pasos MUST salir de los tokens.

#### Scenario: Estados
- **WHEN** el divisor está en reposo, con el puntero encima, arrastrándose y con el foco del teclado
- **THEN** en reposo no se ve, y en los otros tres estados muestra la línea `accent` del grosor de su token, más el anillo de `focus.ring` cuando tiene el foco

#### Scenario: Arrastrar
- **WHEN** el usuario pulsa sobre el divisor y mueve el puntero 50 px a la izquierda
- **THEN** el divisor avisa de los nuevos valores, limitados a su mínimo y su máximo, y sigue el puntero aunque salga del divisor hasta que se suelta

#### Scenario: Semántica accesible
- **WHEN** el lector de pantalla llega al divisor
- **THEN** lo anuncia como separador vertical con su nombre y sus valores actual, mínimo y máximo

#### Scenario: Teclado
- **WHEN** el divisor tiene el foco y el usuario pulsa ←, Mayús+←, Fin o Inicio
- **THEN** avisa de un cambio de un paso normal, de un paso grande, del máximo o de que se pide volver al valor automático, respectivamente

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el divisor entre dos zonas que se puede arrastrar y manejar con el teclado, con su valor a la vista

### Requirement: Tarjeta de sugerencia
La UI SHALL ofrecer una tarjeta de sugerencia presentacional con casilla, título, badge «Seguro» o «Revisar», la carpeta en monoespaciada recortada por el centro (completa en el `title`), una explicación opcional y el tamaño en monoespaciada a la derecha. Seleccionada, el borde SHALL ser de acento. La casilla MUST tener el título como nombre accesible y la etiqueta, la carpeta y el tamaño como descripción. Recibe los textos ya formateados.

#### Scenario: Seleccionada y sin seleccionar
- **WHEN** se muestra «Xcode DerivedData» seleccionada y «Xcode Archives» sin seleccionar
- **THEN** la primera lleva la casilla marcada y el borde de acento, y la segunda la casilla vacía y el borde normal, como en `docs/design-hifi/04-sugerencias-macos.png`

#### Scenario: Activar la casilla
- **WHEN** el usuario pulsa la casilla o Espacio con ella enfocada
- **THEN** la tarjeta avisa del cambio una sola vez y no hace nada más

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la tarjeta segura y para revisar, seleccionada y sin seleccionar, con una carpeta larga y sin explicación

### Requirement: Resumen de la selección
La UI SHALL ofrecer un resumen presentacional de lo seleccionado sobre una tarjeta de acento: la etiqueta «Seleccionado», el total en monoespaciada grande con `accent`, una línea de detalle, dos acciones secundarias («Solo las seguras», «Ninguna»), la acción principal («Revisar y borrar…», que puede estar deshabilitada) y una nota en `text.secondary`. El total y la línea de detalle SHALL anunciarse como estado al cambiar.

#### Scenario: Con selección
- **WHEN** recibe «116 GB» y «5 de 8 sugerencias · hasta 328 GB libres al borrarlas»
- **THEN** los muestra como en `docs/design-hifi/04-sugerencias-macos.png`, con la acción principal habilitada

#### Scenario: Sin selección
- **WHEN** recibe «0 B» y la acción principal deshabilitada
- **THEN** la acción principal está deshabilitada y no avisa al pulsarla

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el resumen con selección, sin selección y ocupado

### Requirement: Lo excluido en la tarjeta de sugerencia
La tarjeta de sugerencia SHALL admitir una línea de lo que no se cuenta, en `text.secondary` con un icono de aviso decorativo, y una acción opcional con aspecto de enlace al final de esa línea, operable con el teclado. La línea SHALL formar parte de la descripción accesible de la casilla. Recibe los textos ya formateados y avisa de la acción con un callback.

#### Scenario: Con carpetas sin permiso
- **WHEN** recibe «Sin contar 12 carpetas sin permiso» y la acción «Ver los avisos del análisis»
- **THEN** muestra la línea bajo la explicación con el enlace, y activar el enlace avisa de la acción sin cambiar la casilla

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra una tarjeta con exclusiones y acción, una con exclusiones sin acción y una sin casilla

### Requirement: Tarjeta de sugerencia sin casilla
La tarjeta de sugerencia SHALL tener una variante sin casilla para una regla que no se puede sugerir: sin casilla ni tamaño, con el título y el badge atenuados, la razón en la línea de lo excluido y su acción opcional. Su título SHALL ser un texto normal (no el nombre de un control) y la variante SHALL NOT poder seleccionarse con el ratón ni con el teclado.

#### Scenario: Sin casilla
- **WHEN** se muestra «Cachés de usuario» sin casilla con «No se ha podido leer: 1 carpeta sin permiso»
- **THEN** no hay casilla ni tamaño, el texto se lee en orden y solo el enlace recibe el foco

### Requirement: Selector de vista
La UI SHALL ofrecer un selector presentacional de dos o más opciones, cada una con icono y texto, que se anuncia como grupo de opciones con su nombre y una opción elegida. Recibe las opciones, la elegida y los textos, avisa al elegir otra y no guarda nada. Sus colores, tamaños y radios MUST salir de los tokens.

#### Scenario: Estados
- **WHEN** el selector muestra una opción elegida, otra en reposo, otra con el puntero encima y otra con el foco del teclado
- **THEN** la elegida se distingue por su fondo y su texto, la del puntero cambia de fondo y la del foco lleva el anillo de `focus.ring`

#### Scenario: Teclado
- **WHEN** el selector tiene el foco en la opción elegida y el usuario pulsa → o ←
- **THEN** la elección pasa a la opción siguiente o anterior, el foco la sigue y el selector es un único punto de Tab

#### Scenario: Semántica accesible
- **WHEN** el lector de pantalla llega al selector
- **THEN** lo anuncia como grupo de opciones con su nombre, y cada opción con su texto y si está elegida

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el selector con las opciones «Icicle» y «Treemap», que se puede elegir con el ratón y con el teclado, y su elección a la vista

### Requirement: Barra de progreso indeterminada
La barra de progreso SHALL ofrecer una variante indeterminada, para un trabajo sin total con el que medir el avance (volver a analizar una carpeta, que puede haber encogido o crecido): un segmento de un tercio de la barra que la recorre en bucle con la duración de `motion.shimmer`, con el rol `progressbar` y su nombre accesible, pero sin `aria-valuenow`, `aria-valuemin` ni `aria-valuemax`. Con «reducir movimiento» el segmento MUST quedarse quieto.

#### Scenario: Volviendo a analizar una carpeta
- **WHEN** el diálogo «Volviendo a analizar «Library»» muestra la barra indeterminada
- **THEN** un segmento recorre la barra y el lector de pantalla la anuncia por su nombre, sin porcentaje

#### Scenario: Reducir movimiento en macOS y Windows 11
- **WHEN** el sistema tiene activa la reducción de movimiento
- **THEN** el segmento se queda quieto a la izquierda de la mitad de la barra, como en la mesa 3.84

### Requirement: Tema según la apariencia
La app SHALL mostrarse con el tema claro o el oscuro según la apariencia elegida en Ajustes; con «Igual que el sistema» (por defecto) MUST seguir la apariencia de macOS o el modo de aplicaciones de Windows 11, también si cambia con la app abierta. Al abrir, la ventana MUST NOT mostrar un destello del otro tema, y los controles nativos (barra de título, barras de desplazamiento, campos) MUST usar la variante del tema activo.

#### Scenario: macOS en claro
- **WHEN** la app se abre en macOS con la apariencia del sistema en «Claro» y la elección «Igual que el sistema»
- **THEN** la ventana se muestra con el `bg.canvas` y el `text.primary` del tema claro, sin destello oscuro al abrir

#### Scenario: Windows 11 en claro
- **WHEN** la app se abre en Windows 11 con el modo de aplicaciones en «Claro» y la elección «Igual que el sistema»
- **THEN** la ventana, incluida su barra de título, se muestra en claro, sin destello oscuro al abrir

#### Scenario: Sistema en oscuro
- **WHEN** la app se abre en macOS o en Windows 11 con el sistema en oscuro y la elección «Igual que el sistema»
- **THEN** la app se ve igual que antes de este cambio, con los valores del tema oscuro

#### Scenario: El sistema cambia con la app abierta
- **WHEN** con «Igual que el sistema», el Explorador abierto, una carpeta seleccionada y dos marcadas, el usuario cambia la apariencia del sistema de oscuro a claro
- **THEN** la app pasa al tema claro sin recargar y conserva el foco, la selección y las dos carpetas marcadas

#### Scenario: Elección fija frente al sistema
- **WHEN** la elección es «Oscuro» y el sistema está en claro (o al revés)
- **THEN** la app usa el tema elegido y no cambia aunque cambie la apariencia del sistema

### Requirement: Valores del tema claro
El tema claro SHALL usar los valores del diseño validado (página «Sistema de diseño» en claro de `docs/design-hifi/` y `docs/04-diseno-ui.md` §2.2). El acento de marca MUST seguir siendo reconocible en los dos temas, y lo marcado para borrar MUST seguir distinguiéndose sin depender solo del color.

#### Scenario: Catálogo frente a la captura de referencia en claro
- **WHEN** se abre el catálogo de tokens en desarrollo con el tema claro
- **THEN** cada color semántico y de barra muestra su nombre y el mismo valor que la página «Sistema de diseño» en claro del diseño validado

#### Scenario: Marcadas en claro
- **WHEN** en el tema claro hay carpetas marcadas para borrar en el icicle
- **THEN** sus bloques muestran el rayado de lo marcado, igual que en el tema oscuro

### Requirement: Mismas claves en los dos temas
Los tokens semánticos del tema claro y del oscuro SHALL tener exactamente las mismas claves, de modo que ningún componente ni pantalla necesite saber qué tema está activo para elegir un token. Los tokens de dominio MUST ser comunes a los dos temas salvo los que el diseño validado defina por tema.

#### Scenario: Clave que falta en un tema
- **WHEN** un token semántico existe en el tema oscuro y no en el claro (o al revés)
- **THEN** las pruebas de la UI fallan y nombran la clave

#### Scenario: Componente sin conocer el tema
- **WHEN** se cambia de tema con el catálogo abierto
- **THEN** todos los componentes base cambian de aspecto sin que ninguno tenga un valor propio para cada tema

### Requirement: Mapa en el tema activo
El icicle y el treemap SHALL dibujarse con los colores del tema activo y MUST redibujarse en cuanto cambia el tema, sin pedir vistas nuevas al backend y sin perder el foco, la selección ni lo marcado.

#### Scenario: Cambiar de tema con el treemap
- **WHEN** con el treemap a la vista, una carpeta seleccionada y otra marcada, se elige «Claro» en Ajustes
- **THEN** el lienzo pasa a los colores del tema claro, la selección conserva su anillo y la marcada su rayado, y no se piden vistas nuevas

#### Scenario: Cambiar de tema con el icicle en Windows 11
- **WHEN** en Windows 11, con el icicle a la vista y «Igual que el sistema», el modo de aplicaciones pasa a «Oscuro»
- **THEN** el icicle se redibuja con los colores del tema oscuro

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
