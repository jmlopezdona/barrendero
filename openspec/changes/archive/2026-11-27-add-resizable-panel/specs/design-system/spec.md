# Spec Delta

## ADDED Requirements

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
