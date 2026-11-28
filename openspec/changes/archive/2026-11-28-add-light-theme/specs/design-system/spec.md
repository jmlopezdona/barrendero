## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Capas de tokens
Los tokens SHALL organizarse en tres capas: primitivos, semánticos y de dominio (`kind.*`, `usage.*`). Los semánticos se definen una vez por tema (claro y oscuro) con las mismas claves. Los componentes y pantallas MUST usar solo tokens semánticos y de dominio; los primitivos solo se referencian desde otros tokens.

#### Scenario: Los primitivos no se exponen a los componentes
- **WHEN** se generan las variables CSS
- **THEN** existen variables para los tokens semánticos y de dominio (p. ej. `bg.canvas`, `kind.dev`, `usage.trash`) y no existe ninguna para los primitivos (p. ej. `gray.900`)

#### Scenario: Una variable por token, con el valor del tema activo
- **WHEN** se generan las variables CSS
- **THEN** cada token semántico tiene una sola variable (p. ej. `--bz-bg-canvas`), cuyo valor es el del tema activo

### Requirement: Contraste de texto
Cada combinación de token de texto y fondo prevista por el sistema de diseño SHALL cumplir contraste AA (≥ 4,5:1) en los dos temas, incluido el texto oscuro sobre los colores `kind.*`.

#### Scenario: Comprobación de pares
- **WHEN** se calcula el contraste de cada par texto/fondo declarado en los tokens, con los valores del tema claro y con los del oscuro
- **THEN** todos alcanzan al menos 4,5:1, y un par por debajo en cualquiera de los dos temas hace fallar las pruebas y dice en cuál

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

## REMOVED Requirements

### Requirement: Tema oscuro siempre activo
**Reason**: existe ya un tema claro validado; la app sigue la apariencia del sistema o la elegida en Ajustes.
**Migration**: lo sustituye «Tema según la apariencia». Quien quiera el comportamiento anterior elige «Oscuro» en «Ajustes › General › Apariencia».
