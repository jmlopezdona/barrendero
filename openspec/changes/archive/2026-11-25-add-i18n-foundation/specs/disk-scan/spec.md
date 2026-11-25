## MODIFIED Requirements

### Requirement: Un análisis a la vez
La app SHALL ejecutar como mucho un análisis a la vez y conservar en memoria el árbol del último análisis terminado, completo o parcial, hasta que se cierre o empiece otro.

#### Scenario: Segundo análisis mientras hay uno en curso
- **WHEN** se pide iniciar un análisis mientras otro está en curso
- **THEN** la petición se rechaza con el motivo «análisis en curso», la pantalla lo explica en el idioma activo («Ya hay un análisis en curso» en español, «A scan is already running» en inglés) y el que estaba en curso sigue

#### Scenario: Cerrar un análisis
- **WHEN** la UI cierra un análisis terminado
- **THEN** la app libera su árbol y ese identificador deja de ser válido
