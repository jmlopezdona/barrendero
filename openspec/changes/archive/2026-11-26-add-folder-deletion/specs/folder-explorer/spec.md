## MODIFIED Requirements

### Requirement: Resumen del árbol analizado
Para un análisis abierto, el sistema SHALL devolver el identificador de la raíz, la ruta analizada, si el análisis es completo o parcial, el tamaño total, los ficheros, las carpetas, las carpetas sin permiso, la versión actual del árbol y los bytes que Barrendero ha movido a la Papelera desde esa unidad mientras la app está abierta (RF-DEL-9).

#### Scenario: Análisis parcial
- **WHEN** se pide el resumen de un análisis que se paró a mitad
- **THEN** indica que es parcial y sus totales son los de lo recorrido

#### Scenario: Sin nada movido a la Papelera
- **WHEN** se pide el resumen de un análisis de una unidad desde la que no se ha movido nada a la Papelera
- **THEN** indica 0 bytes en Papelera

#### Scenario: Tras un borrado
- **WHEN** se han movido a la Papelera 29,4 GB del análisis abierto
- **THEN** el resumen indica 29,4 GB en Papelera, un tamaño total 29,4 GB menor y una versión del árbol mayor que la anterior
