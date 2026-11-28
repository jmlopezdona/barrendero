# Spec Delta

## ADDED Requirements

### Requirement: Sugerencias de Claude en la pantalla
Con la IA activada, o con un informe de unidad guardado, la pantalla Sugerencias SHALL mostrar la sección «Sugerencias de Claude» tras los grupos de las reglas y antes de la tarjeta de la Papelera, con «Analizar la unidad con Claude» si no hay informe, o con la visión general, una tarjeta por recomendación, la fecha, el modelo y «Volver a analizar con Claude» si lo hay.

#### Scenario: Sin informe
- **WHEN** con la IA activada se abre Sugerencias de una unidad que nunca se ha analizado con Claude
- **THEN** tras los grupos de las reglas aparece «Sugerencias de Claude» con una explicación breve y «Analizar la unidad con Claude»

#### Scenario: Con informe en macOS
- **WHEN** se abre Sugerencias de «Macintosh HD» con un informe de Claude guardado
- **THEN** la sección muestra la visión general, las tarjetas con carpeta (con `~`), tamaño, acción, «Seguro» o «Revisar» y motivo, y «Claude Opus 5.5 · hace 3 horas»

#### Scenario: Con informe en Windows 11
- **WHEN** se abre Sugerencias de `C:\` con un informe guardado
- **THEN** las carpetas de las tarjetas se muestran completas con `\`

#### Scenario: IA desactivada y sin informe
- **WHEN** con la IA desactivada se abre Sugerencias de una unidad sin informe
- **THEN** la sección no aparece y la pantalla es como sin este change

#### Scenario: IA desactivada con informe
- **WHEN** con la IA desactivada se abre Sugerencias de una unidad con informe guardado
- **THEN** la sección muestra el informe sin «Volver a analizar con Claude»

### Requirement: Seleccionar sugerencias de Claude
Cada sugerencia de Claude que se puede borrar SHALL tener casilla y MUST NOT venir seleccionada: ni al abrir la pantalla, ni con «Solo las seguras». Seleccionada por el usuario, SHALL contar en el resumen y borrarse con la misma confirmación (RF-DEL-3) que las de las reglas. Las protegidas y las de acción «conservar» o «mover» no tienen casilla.

#### Scenario: Nada preseleccionado
- **GIVEN** un informe de Claude con dos recomendaciones «Seguro»
- **WHEN** el usuario abre Sugerencias
- **THEN** esas dos tarjetas aparecen sin seleccionar y el resumen cuenta solo las seguras de las reglas

#### Scenario: Solo las seguras
- **WHEN** el usuario pulsa «Solo las seguras»
- **THEN** se seleccionan las seguras de las reglas y ninguna sugerencia de Claude

#### Scenario: Seleccionar una y borrar
- **WHEN** el usuario selecciona la sugerencia de Claude `~/Downloads/Instaladores` (12 GB) y pulsa «Revisar y borrar…»
- **THEN** la confirmación la incluye como una fila más, con su carpeta y su tamaño, y nada se borra hasta confirmar

#### Scenario: Ruta protegida rechazada por el backend
- **GIVEN** una sugerencia de Claude que, por un fallo, incluye un nodo protegido y está seleccionada
- **WHEN** el usuario confirma el borrado
- **THEN** el backend rechaza la petición entera con el código `protected`, la confirmación dice «No se ha borrado nada» y por qué, y no se ha movido nada

#### Scenario: Protegida sin casilla
- **WHEN** el informe muestra una recomendación protegida
- **THEN** su tarjeta no tiene casilla y lleva el candado de protegida

### Requirement: Análisis de la unidad en curso y errores
Mientras Claude analiza la unidad, la sección SHALL mostrar «Analizando la unidad con Claude…» con el modelo, el tiempo transcurrido y «Cancelar», sin bloquear el resto de la pantalla. Si falla, la sección MUST mostrar el error de Claude Code con sus instrucciones (los mismos códigos que «¿Qué es esto?») y «Reintentar», conservando el informe guardado anterior.

#### Scenario: Seguir usando la pantalla
- **WHEN** durante el análisis de Claude el usuario selecciona una sugerencia de las reglas
- **THEN** la selección y el resumen cambian con normalidad

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar» durante el análisis de Claude
- **THEN** el proceso de Claude Code termina y la sección vuelve a como estaba antes, con el informe anterior si lo había

#### Scenario: Sin sesión en Windows 11
- **WHEN** en Windows 11 el análisis falla porque Claude Code no tiene sesión
- **THEN** la sección explica que hay que abrir PowerShell, ejecutar `claude` e iniciar sesión, con «Reintentar»

#### Scenario: Salir de la pantalla durante el análisis
- **WHEN** durante el análisis de Claude el usuario vuelve al Explorador
- **THEN** el análisis sigue y, al volver a Sugerencias, se ve en curso o ya terminado
