## ADDED Requirements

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
