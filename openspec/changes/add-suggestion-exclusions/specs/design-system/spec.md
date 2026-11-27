## ADDED Requirements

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
