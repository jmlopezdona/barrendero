## MODIFIED Requirements

### Requirement: Fin del análisis en la pantalla
Cuando el análisis termina completo, la pantalla SHALL abrir el Explorador de ese análisis; si termina con error, MUST mostrar el estado de error con el motivo y «Volver a Unidades».

#### Scenario: Análisis completo
- **WHEN** llega el mensaje final de un análisis completo
- **THEN** la pantalla muestra brevemente «100 %» y abre el Explorador

#### Scenario: Unidad desmontada
- **WHEN** llega el error de unidad desmontada
- **THEN** la pantalla muestra «Se ha desconectado <unidad>» con el texto de que el análisis no se puede completar y «Volver a Unidades»

## REMOVED Requirements

### Requirement: Resultados provisionales
**Reason**: Era una pantalla de transición hasta que existiera el Explorador (1.4b `add-icicle-explorer`), que la sustituye.
**Migration**: Los resultados completos o parciales se abren en el Explorador (spec `folder-explorer`, «Explorador como destino de los resultados»); el caso «sin análisis abierto» lo cubre «Estados de carga y error del Explorador».
