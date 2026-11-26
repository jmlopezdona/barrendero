## MODIFIED Requirements

### Requirement: Tarjeta de unidad
Cada unidad SHALL mostrarse en una tarjeta con su nombre, el subtítulo de tipo, el porcentaje de uso redondeado, usado / total, el espacio libre, el estado del análisis y la acción «Analizar». El estado MUST ser «Sin analizar» si la unidad no tiene análisis guardado y, si lo tiene, su antigüedad («Analizado hace 2 días»), con «(parcial)» al final si el análisis guardado es parcial (RF-DRV-5, RF-CCH-2).

#### Scenario: Tarjeta de Macintosh HD
- **WHEN** «Macintosh HD» tiene 994,7 GB en total y 782,3 GB usados y ningún análisis guardado
- **THEN** su tarjeta muestra «79 %», «782 GB / 995 GB», una barra al 79 %, «212 GB libres», «Sin analizar» y el botón «Analizar»

#### Scenario: Unidad con análisis guardado
- **WHEN** «Macintosh HD» tiene un análisis completo guardado que terminó hace 2 días
- **THEN** su tarjeta muestra «Analizado hace 2 días», el botón «Analizar» y el botón secundario «Ver último análisis»

#### Scenario: Análisis guardado parcial
- **WHEN** el análisis guardado de `C:` es parcial y terminó hace 3 h
- **THEN** su tarjeta muestra «Analizado hace 3 h (parcial)» y «Ver último análisis»

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y «Macintosh HD» tiene un análisis guardado de hace 2 días
- **THEN** su tarjeta muestra «Scanned 2 days ago» y «View last scan»

## ADDED Requirements

### Requirement: Ver último análisis
El botón «Ver último análisis» SHALL abrir el análisis guardado de esa unidad en el Explorador, sin pasar por la pantalla Analizando. Mientras se abre, el botón MUST mostrarse ocupado y los botones de las demás tarjetas MUST NOT abrir otro. Si no se puede abrir, la pantalla MUST quedarse en Unidades con un aviso de error en el idioma activo y actualizar el estado de la tarjeta.

#### Scenario: Abrir el último análisis
- **WHEN** el usuario pulsa «Ver último análisis» en la tarjeta de «Macintosh HD»
- **THEN** la app abre el Explorador de ese análisis con el foco en la raíz y la cabecera «Analizado hace 2 días»

#### Scenario: Análisis dañado
- **WHEN** el análisis guardado de `C:` está dañado y el usuario pulsa «Ver último análisis»
- **THEN** se queda en Unidades, aparece un aviso de que no se pudo abrir el último análisis y la tarjeta de `C:` pasa a «Sin analizar» sin el botón

#### Scenario: Con teclado
- **WHEN** el usuario llega con Tab a «Ver último análisis» y pulsa Intro
- **THEN** se abre el análisis igual que con el ratón, y el lector de pantalla anuncia el botón con el nombre de la unidad
