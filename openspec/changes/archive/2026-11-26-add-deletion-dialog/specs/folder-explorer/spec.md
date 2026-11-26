## MODIFIED Requirements

### Requirement: Barra de espacio de la unidad
El Explorador SHALL mostrar el espacio libre de la unidad sobre su total y una barra con «En uso», «En Papelera», «Marcado» y «Libre» con sus tamaños, y la línea de «libre tras borrar» cuando hay algo marcado (RF-EXP-5). «En Papelera» MUST ser lo que Barrendero ha movido a la Papelera desde esa unidad en esta sesión, rayado y separado del espacio libre (RF-DEL-9), y «En uso» MUST excluirlo. Los datos de la unidad MUST ser los que da el sistema al abrir el Explorador y tras cada borrado.

#### Scenario: Macintosh HD
- **WHEN** se abre el Explorador de `Macintosh HD` con 212 GB libres de 995 GB, nada marcado y nada en la Papelera
- **THEN** se lee «212 GB libres de 995 GB» y la leyenda muestra «En uso», «En Papelera 0 B», «Marcado 0 B» y «Libre 212 GB»

#### Scenario: Con marcadas
- **WHEN** hay 108,1 GB marcados en `Macintosh HD`, con 212,4 GB libres y nada en la Papelera
- **THEN** la barra muestra «En uso» sin esos 108 GB, «Marcado 108 GB» rayado tras él, «Libre 212 GB» y «→ hasta 321 GB libres al borrar lo marcado»

#### Scenario: Tras mover a la Papelera
- **WHEN** había 6,8 GB en la Papelera y se mueven a ella otros 108 GB, con 212 GB libres
- **THEN** la leyenda dice «En Papelera 115 GB», la barra los pinta rayados tras «En uso», que encoge en la misma medida, y «Libre» sigue en 212 GB

#### Scenario: Windows 11
- **WHEN** se abre el Explorador de `C:` con 32,2 GB movidos a la Papelera de reciclaje
- **THEN** la leyenda dice «En Papelera de reciclaje 32,2 GB»

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema al abrir el Explorador
- **THEN** el Explorador funciona con el árbol, nombra la unidad por su ruta y no muestra la barra de espacio
