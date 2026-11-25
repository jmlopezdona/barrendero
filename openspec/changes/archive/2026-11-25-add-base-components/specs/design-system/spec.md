## ADDED Requirements

### Requirement: Componentes base solo con tokens
Los componentes base (botones, casillas, radios, barras, badges, chips, tarjetas, avisos, toasts, diálogo y ruta) SHALL tomar todos sus colores, tamaños, radios, sombras y duraciones de los tokens. Un valor que el diseño validado necesite y no tenga token MUST añadirse antes a la fuente de tokens.

#### Scenario: Valor escrito a mano
- **WHEN** el estilo de un componente base contiene un color hexadecimal, `rgb(…)`, `rgba(…)` o una longitud en px que no sale de una variable de token
- **THEN** las pruebas de la UI fallan y nombran el componente y el valor

#### Scenario: Catálogo frente a la captura de referencia
- **WHEN** se abre la sección de componentes del catálogo en desarrollo
- **THEN** cada componente muestra las variantes de la sección «Componentes» de `05-sistema-de-diseno.png` con los mismos colores, radios y tamaños

### Requirement: Botones
La UI SHALL ofrecer botones de acción en las variantes principal, secundaria, fantasma y peligro, con estados hover, foco, deshabilitado y cargando, y un área de clic mínima de `target.min` (o `target.dense` en listas densas). Un botón cargando o deshabilitado MUST NOT ejecutar su acción.

#### Scenario: Botón deshabilitado
- **WHEN** el usuario hace clic o pulsa Intro sobre un botón deshabilitado
- **THEN** no se ejecuta la acción y el botón se muestra con `accent.disabled-surface` y `accent.disabled-text` (principal) o con `text.disabled`

#### Scenario: Botón cargando
- **WHEN** un botón está en estado cargando
- **THEN** muestra un indicador de actividad, mantiene su ancho, se anuncia como ocupado (`aria-busy`) y no ejecuta la acción al pulsarlo

#### Scenario: Activar con teclado
- **WHEN** un botón habilitado tiene el foco y el usuario pulsa Intro o Espacio
- **THEN** se ejecuta su acción, igual que con un clic

### Requirement: Botones de icono con nombre accesible
Los botones que solo muestran un icono SHALL tener siempre un nombre accesible, en variantes con borde y fantasma.

#### Scenario: Nombre accesible obligatorio
- **WHEN** se usa un botón de icono sin nombre accesible
- **THEN** la comprobación de tipos de la UI falla

#### Scenario: Lector de pantalla
- **WHEN** un lector de pantalla llega a un botón de icono «Cerrar»
- **THEN** lo anuncia como botón «Cerrar» y el icono no se anuncia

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
La UI SHALL ofrecer un diálogo modal con velo `overlay.scrim`, título como nombre accesible y sombra `shadow.dialog`. Mientras está abierto, el foco MUST quedar atrapado dentro y el resto de la página MUST NOT ser operable.

#### Scenario: Abrir el diálogo
- **WHEN** se abre un diálogo
- **THEN** el foco pasa a su primer elemento enfocable (o al que se indique) y un lector de pantalla anuncia su título

#### Scenario: Foco atrapado
- **WHEN** el foco está en el último elemento del diálogo y el usuario pulsa Tab
- **THEN** el foco vuelve al primer elemento del diálogo y nunca llega a la página de detrás

#### Scenario: Cerrar con Esc
- **WHEN** el diálogo está abierto y el usuario pulsa Esc
- **THEN** el diálogo se cierra como si se hubiera cancelado y el foco vuelve al elemento que lo abrió

#### Scenario: Clic fuera
- **WHEN** el usuario hace clic en el velo, fuera del diálogo
- **THEN** el diálogo no se cierra, para que una confirmación de borrado no se pierda por accidente

### Requirement: Ruta de navegación
La ruta de navegación SHALL mostrar cada nivel como un botón con separadores, marcar el nivel actual con `aria-current="page"` y estar dentro de una región de navegación con nombre accesible.

#### Scenario: Subir a un antepasado
- **WHEN** el usuario activa el nivel «Users» en la ruta «Macintosh HD › Users › Library»
- **THEN** la ruta notifica que se ha elegido «Users»

#### Scenario: Nivel actual
- **WHEN** se muestra la ruta
- **THEN** el último nivel se pinta con `bg.raised` y `text.primary`, se anuncia como página actual y los separadores no se anuncian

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

## MODIFIED Requirements

### Requirement: Catálogo solo en desarrollo
El catálogo del sistema de diseño (`/catalog`) SHALL estar disponible en desarrollo para revisar los tokens y los componentes base con todas sus variantes y estados, y MUST NOT estar accesible en la app distribuida.

#### Scenario: Desarrollo
- **WHEN** se abre `/catalog` con la UI en modo desarrollo
- **THEN** se muestran los tokens de color, tipografía, espaciado, radios, elevación y movimiento

#### Scenario: Componentes en el catálogo
- **WHEN** se abre `/catalog` con la UI en modo desarrollo
- **THEN** se muestra una sección «Componentes» con cada componente base en todas sus variantes y estados, y los interactivos (diálogo, chip, casillas, radios) funcionan

#### Scenario: Compilación de producción
- **WHEN** se navega a `/catalog` en la app compilada para distribuir
- **THEN** el catálogo no se muestra
