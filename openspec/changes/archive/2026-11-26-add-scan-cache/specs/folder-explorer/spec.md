## MODIFIED Requirements

### Requirement: Resumen del árbol analizado
Para un análisis abierto, el sistema SHALL devolver el identificador de la raíz, la ruta analizada, si el análisis es completo o parcial, el tamaño total, los ficheros, las carpetas, las carpetas sin permiso, la versión actual del árbol, los bytes que Barrendero ha movido a la Papelera desde esa unidad mientras la app está abierta (RF-DEL-9) y cuándo terminó el análisis, también si se ha reabierto desde el análisis guardado (RF-CCH-2).

#### Scenario: Análisis parcial
- **WHEN** se pide el resumen de un análisis que se paró a mitad
- **THEN** indica que es parcial y sus totales son los de lo recorrido

#### Scenario: Sin nada movido a la Papelera
- **WHEN** se pide el resumen de un análisis de una unidad desde la que no se ha movido nada a la Papelera
- **THEN** indica 0 bytes en Papelera

#### Scenario: Tras un borrado
- **WHEN** se han movido a la Papelera 29,4 GB del análisis abierto
- **THEN** el resumen indica 29,4 GB en Papelera, un tamaño total 29,4 GB menor y una versión del árbol mayor que la anterior

#### Scenario: Análisis reabierto
- **WHEN** se pide el resumen de un análisis que terminó hace 2 días y se ha reabierto desde el análisis guardado
- **THEN** indica que terminó hace 2 días, no cuando se reabrió

### Requirement: Cabecera del Explorador
La cabecera SHALL mostrar el botón de la app, que vuelve a Unidades y cierra el análisis; el nombre de la unidad; cuánto hace que terminó el análisis, según el resumen y también tras cerrar y volver a abrir la app, y cuántos ficheros contó; la indicación «Análisis parcial» cuando lo es; y «Reanalizar», que cierra el análisis y vuelve a analizar la misma unidad.

#### Scenario: Volver a Unidades
- **WHEN** el usuario pulsa el botón de la app
- **THEN** se cierra el análisis, se libera su árbol y se muestra Unidades

#### Scenario: Reanalizar
- **WHEN** el usuario pulsa «Reanalizar»
- **THEN** se cierra el análisis y se abre la pantalla Analizando de la misma unidad

#### Scenario: Análisis reabierto otro día
- **WHEN** el usuario abre con «Ver último análisis» un análisis de «Macintosh HD» que terminó hace 2 días
- **THEN** la cabecera muestra «Analizado hace 2 días» y el número de ficheros de ese análisis
