# Spec Delta

## MODIFIED Requirements

### Requirement: Lo más grande encontrado en la pantalla
La pantalla SHALL mostrar la lista «Lo más grande encontrado hasta ahora» con la ruta (en macOS, la carpeta personal abreviada como `~`), el tamaño y una barra proporcional a la primera carpeta de la lista, pintada con el color del tipo de contenido de esa carpeta (RF-SCN-3, RF-EXP-3).

#### Scenario: Lista en macOS
- **WHEN** la carpeta más grande encontrada es `/Users/jomalopez/Library/Developer` con 78,7 GB
- **THEN** la primera fila muestra `~/Library/Developer`, «78,7 GB» y la barra llena, y las demás barras son proporcionales a ella

#### Scenario: Lista en Windows 11
- **WHEN** la carpeta más grande encontrada es `C:\Users\jomalopez\AppData\Local`
- **THEN** la fila muestra la ruta completa `C:\Users\jomalopez\AppData\Local`

#### Scenario: Aún sin carpetas
- **WHEN** todavía no se ha encontrado ninguna carpeta
- **THEN** la lista muestra un texto de espera en lugar de filas

#### Scenario: Color por tipo
- **WHEN** la lista muestra `~/Library/Developer`, `~/Movies/Final Cut Library` y `/System/Library`
- **THEN** sus barras usan los colores de Desarrollo, Multimedia y Sistema, los mismos que esas carpetas tendrán en el Explorador
