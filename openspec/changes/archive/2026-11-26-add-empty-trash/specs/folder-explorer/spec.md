# Spec Delta

## MODIFIED Requirements

### Requirement: Barra de espacio de la unidad
El Explorador SHALL mostrar el espacio libre de la unidad sobre su total y una barra con «En uso», «En Papelera», «Marcado» y «Libre» con sus tamaños, y la línea de «libre tras borrar» con algo marcado (RF-EXP-5). «En Papelera» MUST ser el total de la Papelera de la unidad o, sin acceso a ella, lo movido por Barrendero en la sesión, rayado y aparte del espacio libre (RF-DEL-9); «En uso» MUST excluirlo. Los datos MUST ser los del sistema al abrir y tras cada borrado, deshacer o vaciado.

#### Scenario: Macintosh HD
- **WHEN** se abre el Explorador de `Macintosh HD` con 212 GB libres de 995 GB, nada marcado y nada en la Papelera
- **THEN** se lee «212 GB libres de 995 GB», la leyenda muestra «En uso», «En Papelera 0 B», «Marcado 0 B» y «Libre 212 GB» y no se ofrece «Vaciar Papelera…»

#### Scenario: Con marcadas
- **WHEN** hay 108,1 GB marcados en `Macintosh HD`, con 212,4 GB libres y nada en la Papelera
- **THEN** la barra muestra «En uso» sin esos 108 GB, «Marcado 108 GB» rayado tras él, «Libre 212 GB» y «→ hasta 321 GB libres al borrar lo marcado»

#### Scenario: Lo que ya estaba en la Papelera
- **WHEN** se abre el Explorador de `Macintosh HD` y su Papelera ya tenía 6,8 GB
- **THEN** la leyenda dice «En Papelera 6,8 GB», «En uso» los excluye y la barra ofrece «Vaciar Papelera…»

#### Scenario: Tras mover a la Papelera
- **WHEN** había 6,8 GB en la Papelera y se mueven a ella otros 108 GB, con 212 GB libres
- **THEN** la leyenda dice «En Papelera 115 GB», la barra los pinta rayados tras «En uso», que encoge en la misma medida, y «Libre» sigue en 212 GB

#### Scenario: Sin acceso a la Papelera
- **WHEN** el backend no puede leer la Papelera de `Macintosh HD` y Barrendero ha movido a ella 108 GB
- **THEN** la leyenda dice «En Papelera 108 GB» y la barra ofrece «Vaciar Papelera…»

#### Scenario: Windows 11
- **WHEN** se abre el Explorador de `C:` con 32,2 GB en la Papelera de reciclaje
- **THEN** la leyenda dice «En Papelera de reciclaje 32,2 GB» y la barra ofrece «Vaciar Papelera de reciclaje…»

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema al abrir el Explorador
- **THEN** el Explorador funciona con el árbol, nombra la unidad por su ruta y no muestra la barra de espacio
