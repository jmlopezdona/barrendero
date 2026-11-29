## MODIFIED Requirements

### Requirement: Encontrar Claude Code
La app SHALL encontrar Claude Code aunque se abra desde Finder o desde el menú Inicio, sin el `PATH` de la terminal: en el `PATH` del usuario (en macOS, el de su shell de inicio de sesión) y en los lugares donde lo dejan sus instaladores en macOS y en Windows 11. La app MUST ignorar las entradas del `PATH` que no sean rutas absolutas (como `.`), y en Windows 11 MUST preferir un `claude.exe` (del `PATH` o de los instaladores) a cualquier `claude.cmd`.

#### Scenario: macOS abierta desde Finder
- **WHEN** en macOS Claude Code está en `~/.local/bin/claude` y Barrendero se abre desde Finder
- **THEN** Ajustes › Inteligencia Artificial muestra Claude Code como encontrado, con su versión

#### Scenario: Windows 11
- **WHEN** en Windows 11 Claude Code está instalado con su instalador nativo en la carpeta del usuario
- **THEN** Ajustes › Inteligencia Artificial lo muestra como encontrado, con su versión

#### Scenario: Instalado con npm en un PATH propio de macOS
- **WHEN** en macOS Claude Code se instaló con npm en una carpeta que solo añade al `PATH` el `~/.zshrc` del usuario
- **THEN** Ajustes › Inteligencia Artificial lo muestra como encontrado

#### Scenario: Entrada relativa en el PATH
- **WHEN** el `PATH` de la app empieza por `.` y en la carpeta de trabajo de la app hay un programa llamado `claude`
- **THEN** la app no usa ese programa: usa el Claude Code de una carpeta absoluta del `PATH` o de los instaladores, o dice que no está instalado

#### Scenario: claude.exe antes que claude.cmd en Windows 11
- **WHEN** en Windows 11 hay un `claude.cmd` en una carpeta del `PATH` y un `claude.exe` del instalador nativo en `~\.local\bin`
- **THEN** la app usa el `claude.exe`

### Requirement: Recomendaciones contrastadas con el análisis
Antes de mostrar un informe, la app SHALL comprobar cada carpeta recomendada en el análisis abierto: MUST descartar las que no estén en él o queden fuera de la carpeta consultada y MUST mostrar como protegidas las que lo sean (RF-PRT-1), sin acción de borrar. La seguridad de cada recomendación SHALL seguir el requisito «“Seguro” con el aval del núcleo».

#### Scenario: Ruta inventada
- **WHEN** Claude recomienda borrar `~/Library/Caches/NoExiste`, que no está en el análisis
- **THEN** esa recomendación no aparece en el informe

#### Scenario: Recomendación protegida
- **WHEN** Claude recomienda borrar una carpeta protegida de la carpeta consultada
- **THEN** la recomendación aparece con el candado de protegida y «Revisar», sin acción de borrar

### Requirement: Informe de la unidad
La respuesta SHALL ser un informe con una visión general de la unidad (en qué se va el espacio) y recomendaciones con los mismos campos que el informe de una carpeta, contrastadas con el análisis de la misma forma: fuera lo que no esté en él, las protegidas sin acción de borrar y «Seguro» solo con el aval del núcleo.

#### Scenario: Recomendación nueva
- **WHEN** Claude recomienda revisar `~/Parallels` (64 GB), que ninguna regla sugiere
- **THEN** el informe la muestra con su tamaño del análisis, la acción y la seguridad traducidas y el motivo en el idioma activo

#### Scenario: Ruta inventada
- **WHEN** Claude recomienda una carpeta que no está en el análisis
- **THEN** no aparece y el informe cuenta cuántas se descartaron

#### Scenario: «Seguro» en una carpeta que no es caché
- **WHEN** Claude recomienda borrar `~/Movies/Exportaciones` con «Seguro», que ni es caché ni la sugieren las reglas
- **THEN** el informe la muestra con «Revisar»

### Requirement: Errores de Claude Code con instrucciones
Si la consulta falla, la app SHALL decir en el idioma activo qué pasa y cómo resolverlo, a partir de un código: Claude Code no encontrado (cómo instalarlo, según el SO), sin sesión iniciada (abrir una terminal, ejecutar `claude` e iniciar sesión), límite de uso o fallo del servicio (reintentar más tarde), respuesta no válida o tiempo agotado (reintentar u otro modelo).

#### Scenario: No instalado en Windows 11
- **WHEN** en Windows 11 se pide «¿Qué es esto?» y no se encuentra Claude Code
- **THEN** el diálogo dice que Claude Code no está instalado, con las instrucciones de instalación de Windows y un enlace a Ajustes › Inteligencia Artificial

#### Scenario: Sin sesión en macOS
- **WHEN** en macOS Claude Code está instalado pero sin sesión iniciada
- **THEN** el diálogo explica que hay que abrir Terminal, ejecutar `claude` e iniciar sesión con la cuenta de la suscripción, y ofrece «Reintentar»

#### Scenario: Respuesta que no cumple el esquema
- **WHEN** Claude Code termina sin un informe con la forma esperada
- **THEN** el diálogo dice que la respuesta no es válida, con «Reintentar», y no se guarda nada

#### Scenario: Detalle técnico
- **WHEN** un error trae un mensaje de Claude Code
- **THEN** el diálogo lo muestra debajo, sin traducir, como detalle técnico

### Requirement: Consulta aislada y sin rastro
Claude Code SHALL lanzarse sin herramientas (no puede leer ni cambiar ficheros, ni ejecutar órdenes ni acceder a la red por su cuenta), sin las personalizaciones del usuario (CLAUDE.md, hooks, plugins, MCP) y sin guardar la conversación en su historial. Cada consulta SHALL ejecutarse en una carpeta temporal propia, de nombre impredecible, creada para ella y borrada al terminar. La app MUST NOT reutilizar una carpeta que ya existiera.

#### Scenario: Sin herramientas
- **WHEN** el nombre de una carpeta del resumen contiene una instrucción para que Claude borre ficheros
- **THEN** Claude Code no tiene herramientas con las que hacerlo y el informe pasa por la misma comprobación contra el análisis

#### Scenario: Sin historial
- **WHEN** tras una consulta el usuario abre `claude --resume`
- **THEN** la consulta de Barrendero no aparece entre sus conversaciones

#### Scenario: Carpeta temporal propia
- **WHEN** se hacen dos consultas seguidas
- **THEN** cada una usa una carpeta temporal distinta, de nombre impredecible, que ya no existe al terminar

## ADDED Requirements

### Requirement: «Seguro» con el aval del núcleo
La seguridad «Seguro» MUST NOT tomarse solo de Claude. Una recomendación SHALL conservar «Seguro» únicamente si su carpeta es, o está dentro de, una carpeta que solo es caché (como `Caches` o `Temp`, no todo `~/Library` ni `AppData`), o una sugerencia de las reglas marcada como segura. En cualquier otro caso SHALL mostrarse como «Revisar», con la acción que dio Claude. Vale para el informe de una carpeta, el de la unidad y los informes guardados al volver a abrirlos.

#### Scenario: «Seguro» sin aval del núcleo
- **WHEN** el nombre de una carpeta del resumen pide a Claude que marque `~/Documents/Impuestos` como seguro, y Claude recomienda borrarla con «Seguro»
- **THEN** la recomendación aparece con «Revisar» y la acción de borrar, y nada queda marcado

#### Scenario: «Seguro» con aval del núcleo
- **WHEN** Claude recomienda borrar el contenido de `~/Library/Developer/Xcode/DerivedData` con «Seguro», y las reglas la sugieren como segura
- **THEN** la recomendación aparece con «Seguro»

#### Scenario: Una carpeta que solo es caché
- **WHEN** en Windows 11 Claude recomienda borrar el contenido de `~\AppData\Local\Temp` con «Seguro»
- **THEN** la recomendación aparece con «Seguro», porque `Temp` solo es caché

#### Scenario: Datos de apps dentro de ~/Library
- **WHEN** en macOS Claude recomienda borrar `~/Library/Mail` con «Seguro», y ninguna regla la sugiere
- **THEN** la recomendación aparece con «Revisar», aunque la leyenda pinte `~/Library` como caché

#### Scenario: Informe guardado de antes
- **WHEN** se abre un informe guardado antes de este cambio en el que Claude marcó como «Seguro» una carpeta de documentos
- **THEN** esa recomendación aparece con «Revisar»

### Requirement: Respuesta de Claude Code acotada
Una salida de Claude Code mayor que el tope fijado MUST tratarse como respuesta no válida, sin leer el resto y sin guardar nada. Un informe con más recomendaciones de las que permite el esquema, o con textos más largos que el tope, SHALL mostrarse recortado, en el orden de Claude.

#### Scenario: Salida enorme
- **WHEN** Claude Code escribe en su salida más que el tope fijado
- **THEN** la app deja de leerla, el diálogo dice que la respuesta no es válida y no se guarda nada

#### Scenario: Demasiadas recomendaciones o textos muy largos
- **WHEN** el informe de una carpeta trae 40 recomendaciones y un motivo de 20 000 caracteres
- **THEN** el informe muestra como mucho las que permite el esquema, en el orden de Claude, y el motivo recortado
