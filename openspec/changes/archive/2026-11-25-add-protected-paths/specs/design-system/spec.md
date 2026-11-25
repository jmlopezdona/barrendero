# Spec Delta

## MODIFIED Requirements

### Requirement: Variantes de la fila de carpeta
La fila de carpeta SHALL admitir las variantes de fichero (icono de fichero), atenuada («Otros ficheros»), seleccionada, con foco visible y protegida (candado de `icon.12` en `text.secondary` tras el nombre, con el nombre accesible recibido), y MUST reservar el sitio de la casilla sin mostrarla mientras no se le pase. El candado no se recorta con el nombre.

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la fila normal, seleccionada, con foco, de fichero, atenuada, protegida, de fichero protegido, sin botón de abrir y con nombre largo protegido

#### Scenario: Nombre largo con candado
- **WHEN** una fila protegida tiene un nombre que no cabe
- **THEN** el nombre se recorta con puntos suspensivos y el candado sigue visible entero tras él
