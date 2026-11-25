# Spec Delta

## ADDED Requirements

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
