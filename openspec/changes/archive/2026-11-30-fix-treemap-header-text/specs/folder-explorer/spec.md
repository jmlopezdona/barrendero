## ADDED Requirements

### Requirement: Texto de la cabecera del treemap centrado
En la franja de cabecera de una carpeta del treemap, el texto («nombre · tamaño», con «↑ » delante en el foco que no es la raíz) SHALL quedar centrado en vertical: el centro de sus mayúsculas MUST coincidir con el centro de la parte visible de la franja, con un margen de un píxel físico. Si el bloque está seleccionado, la parte visible es la franja menos el anillo de seleccionado de arriba. El nombre y el tamaño MUST compartir la misma línea base.

#### Scenario: Cabecera de una carpeta anidada
- **WHEN** el treemap muestra la cabecera de `Library` (sin seleccionar) con «Library 201 GB»
- **THEN** hay el mismo espacio entre la parte de arriba de la franja y las mayúsculas que entre su línea base y la parte de abajo de la franja

#### Scenario: Cabecera del foco seleccionado
- **WHEN** el usuario entra en `Users` y el foco queda seleccionado, con su anillo blanco
- **THEN** «↑ Users 530 GB» queda centrado entre el anillo de arriba y la parte de abajo de la franja, sin tocar el anillo

#### Scenario: En macOS y en Windows
- **WHEN** el treemap se ve en macOS a 2× y en Windows 11 con otra escala (por ejemplo 2,1 con el texto de Windows al 105 %)
- **THEN** el texto de las cabeceras queda centrado igual en los dos, porque se mide con las letras del sistema
