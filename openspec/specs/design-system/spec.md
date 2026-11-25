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
Los tokens SHALL organizarse en tres capas: primitivos, semánticos y de dominio (`kind.*`, `usage.*`). Los componentes y pantallas MUST usar solo tokens semánticos y de dominio; los primitivos solo se referencian desde otros tokens.

#### Scenario: Los primitivos no se exponen a los componentes
- **WHEN** se generan las variables CSS
- **THEN** existen variables para los tokens semánticos y de dominio (p. ej. `bg.canvas`, `kind.dev`, `usage.trash`) y no existe ninguna para los primitivos (p. ej. `gray.900`)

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

### Requirement: Tema oscuro siempre activo
Hasta que exista un tema claro validado, la app SHALL mostrarse siempre con el tema oscuro, sea cual sea la preferencia de apariencia del sistema. Los controles nativos del webview (barras de desplazamiento, campos) MUST usar también su variante oscura.

#### Scenario: macOS en modo claro
- **WHEN** la app se abre en macOS con la apariencia del sistema en «Claro»
- **THEN** la ventana se muestra con fondo `bg.canvas` y texto `text.primary`, sin destello blanco al abrir

#### Scenario: Windows 11 en modo claro
- **WHEN** la app se abre en Windows 11 con el modo de aplicaciones en «Claro»
- **THEN** la ventana se muestra con fondo `bg.canvas` y texto `text.primary`, sin destello blanco al abrir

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
Cada combinación de token de texto y fondo prevista por el sistema de diseño SHALL cumplir contraste AA (≥ 4,5:1), incluido el texto oscuro sobre los colores `kind.*`.

#### Scenario: Comprobación de pares
- **WHEN** se calcula el contraste de cada par texto/fondo declarado en los tokens
- **THEN** todos alcanzan al menos 4,5:1, y un par por debajo hace fallar las pruebas

### Requirement: Foco visible
Todo elemento interactivo que recibe el foco desde el teclado SHALL mostrar un anillo de foco de 2 px con el token `focus.ring`.

#### Scenario: Navegar con Tab
- **WHEN** el usuario mueve el foco con Tab a un elemento interactivo
- **THEN** el elemento muestra el anillo de foco de 2 px con el color de `focus.ring`

### Requirement: Catálogo solo en desarrollo
El catálogo del sistema de diseño (`/catalog`) SHALL estar disponible en desarrollo para revisar los tokens y MUST NOT estar accesible en la app distribuida.

#### Scenario: Desarrollo
- **WHEN** se abre `/catalog` con la UI en modo desarrollo
- **THEN** se muestran los tokens de color, tipografía, espaciado, radios, elevación y movimiento

#### Scenario: Compilación de producción
- **WHEN** se navega a `/catalog` en la app compilada para distribuir
- **THEN** el catálogo no se muestra
