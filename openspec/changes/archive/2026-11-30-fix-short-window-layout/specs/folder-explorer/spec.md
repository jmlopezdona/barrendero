# Spec Delta

## ADDED Requirements

### Requirement: Ventana baja o estrecha
Cuando el mapa (con su ruta, su selector, la leyenda y la ayuda de uso) o el panel bajo el mapa no caben en la ventana, la página SHALL desplazarse y la barra «Para borrar» MUST quedar debajo de ellos, sin tapar el mapa ni el panel.

#### Scenario: Ventana baja con el icicle
- **WHEN** la ventana mide 1280 × 600 y la vista es el icicle
- **THEN** el icicle se ve entero con su leyenda y su ayuda de uso, la barra «Para borrar» empieza por debajo de ellos y la página se desplaza hasta la barra

#### Scenario: Ventana estrecha con el panel bajo el mapa
- **WHEN** la ventana mide 900 × 900, el panel está bajo el mapa y el foco tiene más hijos de los que caben en la lista
- **THEN** la barra «Para borrar» empieza por debajo del panel, la página se desplaza hasta ella, el panel no pasa del alto de la ventana y la lista se desplaza dentro del panel

## MODIFIED Requirements

### Requirement: Alto del treemap
El treemap SHALL ocupar el alto que queda en la columna del mapa con la ventana a su tamaño, sin crear scroll de página, y nunca menos de su alto mínimo. Al cambiar el tamaño de la ventana o el ancho del panel, MUST redibujarse con el nuevo tamaño sin pedir otra vista.

#### Scenario: Ventana maximizada
- **WHEN** la ventana mide 1440 × 900 y la vista es el treemap
- **THEN** el treemap llega hasta la leyenda y la página no tiene scroll vertical

#### Scenario: Ventana baja
- **WHEN** la ventana mide 1280 × 600 y la vista es el treemap
- **THEN** el treemap mide su alto mínimo, la leyenda y la ayuda de uso quedan debajo, la barra «Para borrar» empieza por debajo de ellas y la página se desplaza hasta la barra

#### Scenario: Arrastrar el divisor del panel
- **WHEN** el usuario arrastra el divisor del panel con el treemap a la vista
- **THEN** el treemap se redibuja con su nuevo ancho, sin pedir otra vista al backend
