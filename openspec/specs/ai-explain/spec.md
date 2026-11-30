# ai-explain Specification

## Purpose
Explicar con Claude qué es una carpeta del análisis abierto y cómo ahorrar espacio en ella, a través del Claude Code que el usuario ya tiene instalado y con su propia suscripción, sin que Barrendero toque nunca sus credenciales, sin enviar el contenido de los ficheros y sin marcar ni borrar nada por sí mismo.

## Requirements

### Requirement: IA desactivada por defecto
La IA SHALL estar desactivada hasta que el usuario la active en Ajustes. Desactivada, la app MUST NOT lanzar Claude Code, ni siquiera para consultar su estado, y MUST NOT ofrecer «¿Qué es esto?» (RNF-6).

#### Scenario: Primera vez
- **WHEN** la app arranca sin ajustes guardados y el usuario abre el menú contextual de una carpeta
- **THEN** el menú no ofrece «¿Qué es esto?» y no se ha lanzado ningún proceso de Claude Code

#### Scenario: Desactivarla
- **WHEN** con la IA activada el usuario la desactiva en Ajustes
- **THEN** «¿Qué es esto?» desaparece del menú y los informes guardados se siguen pudiendo ver desde la tarjeta de selección, sin lanzar Claude Code

### Requirement: Claude Code del usuario como única vía
La app SHALL consultar a Claude solo lanzando el Claude Code instalado en el equipo del usuario, en modo no interactivo, con la sesión que el usuario haya iniciado en él. La app MUST NOT pedir, leer, guardar ni enviar tokens, claves ni credenciales de Claude.

#### Scenario: Sin campo de token
- **WHEN** el usuario abre Ajustes › Inteligencia Artificial
- **THEN** no hay ningún campo para escribir un token ni una clave

#### Scenario: Sesión del usuario
- **WHEN** el usuario tiene Claude Code con la sesión iniciada con su suscripción y pide «¿Qué es esto?»
- **THEN** la consulta la hace ese Claude Code con esa sesión, y Barrendero no lee el fichero ni el llavero donde Claude Code guarda sus credenciales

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

### Requirement: Modelo elegido
Cada consulta SHALL usar el modelo elegido en Ajustes › Inteligencia Artificial: «Fable», «Opus», «Sonnet» o «Haiku», con «Opus» si el usuario no ha elegido otro. El informe MUST decir con qué modelo concreto se hizo, tal como lo indica Claude Code.

#### Scenario: Por defecto
- **WHEN** el usuario activa la IA sin tocar el modelo y pide «¿Qué es esto?»
- **THEN** la consulta se hace con Opus y el informe lo indica

#### Scenario: Haiku elegido
- **WHEN** el usuario elige «Haiku» y pide «¿Qué es esto?»
- **THEN** la consulta se hace con Haiku y el informe nombra el modelo concreto de Haiku que contestó

### Requirement: Resumen acotado de una carpeta
Para una carpeta, la app SHALL enviar solo un resumen del análisis: nombres, tamaños, número de ficheros y carpetas, tipo, si es protegida o sin permiso, los ficheros más grandes y los bytes por extensión. El resumen MUST tener un tope de profundidad, de hijos por carpeta y de entradas, con el resto sumado, y MUST NOT incluir el contenido de ningún fichero.

#### Scenario: Carpeta enorme
- **WHEN** se pide «¿Qué es esto?» de una carpeta con 300 000 subcarpetas
- **THEN** el resumen enviado no supera el tope de entradas, y cada carpeta recortada dice cuántas subcarpetas y cuántos bytes quedan fuera

#### Scenario: Nada de contenido
- **WHEN** se pide «¿Qué es esto?» de una carpeta con ficheros de texto
- **THEN** el resumen enviado contiene nombres y tamaños, pero ningún byte del contenido de esos ficheros

#### Scenario: Carpeta personal abreviada en macOS
- **WHEN** en macOS se pide «¿Qué es esto?» de `/Users/ana/Library/Caches`
- **THEN** el resumen enviado nombra la carpeta como `~/Library/Caches`

#### Scenario: Carpeta personal abreviada en Windows 11
- **WHEN** en Windows 11 se pide «¿Qué es esto?» de `C:\Users\ana\AppData\Local`
- **THEN** el resumen enviado nombra la carpeta como `~\AppData\Local`

### Requirement: Informe de una carpeta
La respuesta SHALL ser un informe con qué es la carpeta y una lista de recomendaciones para ahorrar espacio, cada una con su carpeta, su tamaño, una acción (borrar, revisar, conservar o mover), su seguridad («Seguro» o «Revisar») y el motivo. Los textos de Claude MUST venir en el idioma activo; la acción y la seguridad, como códigos que la UI traduce.

#### Scenario: Informe en español
- **WHEN** con la app en español se pide «¿Qué es esto?» de `~/Library/Developer`
- **THEN** el informe explica en español qué es la carpeta y lista recomendaciones con la acción y la badge «Seguro» o «Revisar» traducidas

#### Scenario: Informe en inglés
- **WHEN** con la app en inglés se pide «¿Qué es esto?» de la misma carpeta
- **THEN** la explicación y los motivos vienen en inglés

#### Scenario: Sin nada que recomendar
- **WHEN** Claude no ve nada que se pueda liberar en la carpeta
- **THEN** el informe muestra la explicación y dice que no hay recomendaciones

### Requirement: Recomendaciones contrastadas con el análisis
Antes de mostrar un informe, la app SHALL comprobar cada carpeta recomendada en el análisis abierto: MUST descartar las que no estén en él o queden fuera de la carpeta consultada y MUST mostrar como protegidas las que lo sean (RF-PRT-1), sin acción de borrar. La seguridad de cada recomendación SHALL seguir el requisito «“Seguro” con el aval del núcleo».

#### Scenario: Ruta inventada
- **WHEN** Claude recomienda borrar `~/Library/Caches/NoExiste`, que no está en el análisis
- **THEN** esa recomendación no aparece en el informe

#### Scenario: Recomendación protegida
- **WHEN** Claude recomienda borrar una carpeta protegida de la carpeta consultada
- **THEN** la recomendación aparece con el candado de protegida y «Revisar», sin acción de borrar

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

### Requirement: La IA nunca marca ni borra
Ni la consulta ni el informe SHALL marcar, seleccionar, mover ni borrar nada (RF-AI-3). Marcar una carpeta recomendada MUST seguir haciéndose con las acciones de siempre del Explorador.

#### Scenario: Informe con recomendaciones seguras
- **WHEN** el informe recomienda borrar tres carpetas con «Seguro» y el usuario lo cierra
- **THEN** «Para borrar» no ha cambiado y ningún fichero se ha movido ni borrado

### Requirement: Consulta en curso y cancelación
Mientras Claude responde, la app SHALL mostrar «Preguntando a Claude…» con la carpeta, el modelo y el tiempo transcurrido, y un botón «Cancelar» que MUST terminar el proceso de Claude Code sin guardar nada; la X del diálogo y Esc MUST hacer lo mismo que «Cancelar». Solo MUST haber una consulta en curso a la vez.

#### Scenario: Cancelar
- **WHEN** durante una consulta el usuario pulsa «Cancelar»
- **THEN** el proceso de Claude Code termina, el diálogo se cierra y el informe guardado anterior de esa carpeta, si lo había, sigue igual

#### Scenario: Cancelar con la X
- **WHEN** durante una consulta el usuario activa la X del diálogo
- **THEN** pasa lo mismo que con «Cancelar»: el proceso de Claude Code termina sin guardar nada y el diálogo se cierra

#### Scenario: Segunda consulta
- **WHEN** hay una consulta en curso y el usuario abre el menú de otra carpeta
- **THEN** «¿Qué es esto?» aparece deshabilitado con el motivo «Ya hay una consulta en curso»

#### Scenario: Tiempo agotado
- **WHEN** Claude Code no termina dentro del tiempo máximo de la consulta
- **THEN** la app termina el proceso y muestra el error de tiempo agotado con «Reintentar»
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

### Requirement: Respuesta de Claude Code acotada
Una salida de Claude Code mayor que el tope fijado MUST tratarse como respuesta no válida, sin leer el resto y sin guardar nada. Un informe con más recomendaciones de las que permite el esquema, o con textos más largos que el tope, SHALL mostrarse recortado, en el orden de Claude.

#### Scenario: Salida enorme
- **WHEN** Claude Code escribe en su salida más que el tope fijado
- **THEN** la app deja de leerla, el diálogo dice que la respuesta no es válida y no se guarda nada

#### Scenario: Demasiadas recomendaciones o textos muy largos
- **WHEN** el informe de una carpeta trae 40 recomendaciones y un motivo de 20 000 caracteres
- **THEN** el informe muestra como mucho las que permite el esquema, en el orden de Claude, y el motivo recortado

### Requirement: Informes guardados
La app SHALL guardar en el equipo el último informe de cada carpeta, por volumen, con la fecha, el modelo, el idioma y el resumen enviado, y MUST poder abrirlo sin lanzar Claude Code, también tras cerrar la app. Un informe nuevo de la misma carpeta sustituye al anterior. Un fichero dañado se ignora sin error.

#### Scenario: Volver a verlo tras reiniciar
- **WHEN** se pidió «¿Qué es esto?» de `~/Library/Developer`, se cierra la app, se abre el análisis guardado y se selecciona esa carpeta
- **THEN** la tarjeta ofrece «Informe de Claude · hace 2 días» y lo abre sin lanzar Claude Code

#### Scenario: Volver a preguntar
- **WHEN** con un informe guardado el usuario pulsa «Volver a preguntar» y la consulta termina bien
- **THEN** el informe nuevo sustituye al guardado

#### Scenario: Fichero dañado
- **WHEN** el fichero del informe guardado de una carpeta está dañado
- **THEN** la tarjeta no ofrece informe, «¿Qué es esto?» pregunta de nuevo y no se muestra ningún error

#### Scenario: Otra unidad montada en el mismo sitio
- **WHEN** un disco externo distinto se monta donde estaba otro con informes guardados
- **THEN** sus carpetas no muestran los informes del otro disco

### Requirement: Informe desfasado
Al abrir un informe guardado, la app SHALL decir cuándo se hizo y, si el tamaño de la carpeta en el análisis abierto difiere del que tenía al preguntar, cuánto ha cambiado, y recordar que las recomendaciones pueden no estar al día.

#### Scenario: Carpeta que ha encogido
- **WHEN** se abre el informe de una carpeta que medía 41,2 GB al preguntar y ahora mide 12,0 GB
- **THEN** el informe dice que la carpeta ha cambiado («ahora 12,0 GB, antes 41,2 GB») y ofrece «Volver a preguntar»

### Requirement: Ver lo que se envió
Cada informe SHALL ofrecer «Ver lo que se envió», que muestra el resumen exacto que recibió Claude, en solo lectura, en un diálogo que se cierra con la X, con Esc o con «Cerrar», que es su botón principal.

#### Scenario: Revisar el envío
- **WHEN** el usuario pulsa «Ver lo que se envió» en un informe
- **THEN** ve el resumen enviado, con las carpetas, ficheros y tamaños, y sin contenido de ficheros, con «Cerrar» como botón principal y sin ningún botón resaltado al abrir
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

### Requirement: Resumen desde la CLI
La CLI de depuración SHALL mostrar, sin red, el resumen que se enviaría para una carpeta analizada, con el mismo código que la app.

#### Scenario: Resumen sin red
- **WHEN** se ejecuta `barrendero-cli ai-digest ~/Library/Developer`
- **THEN** imprime el resumen con sus topes y no lanza Claude Code

### Requirement: Resumen acotado de la unidad
Para analizar la unidad, la app SHALL enviar un resumen del análisis abierto desde su raíz con los mismos datos que el de una carpeta, más el espacio libre y el tamaño de la Papelera. El resumen MUST tener sus propios topes de profundidad, de hijos por carpeta y de entradas, con el resto sumado, y MUST NOT incluir el contenido de ningún fichero.

#### Scenario: Unidad de arranque de macOS
- **WHEN** se analiza con Claude un análisis de «Macintosh HD» con 4,5 millones de ficheros
- **THEN** el resumen enviado parte de `/`, no supera su tope de entradas y nombra la carpeta personal como `~`

#### Scenario: Unidad de Windows 11
- **WHEN** se analiza con Claude un análisis de `C:\`
- **THEN** el resumen enviado parte de `C:\` y nombra `C:\Users\<usuario>` como `~`

#### Scenario: Papelera sin acceso
- **WHEN** en macOS sin «Acceso total al disco» se analiza la unidad con Claude
- **THEN** el resumen dice que el tamaño de la Papelera es desconocido, en lugar de enviar 0

### Requirement: Lo que ya sugieren las reglas
El mensaje del análisis de la unidad SHALL incluir las sugerencias de las reglas del análisis abierto, con su regla, sus carpetas y su tamaño, y pedir a Claude que no las repita y busque lo que no cubren.

#### Scenario: Reglas incluidas
- **GIVEN** las reglas sugieren `xcode-derived-data` (41,2 GB) y `node-modules` (23 carpetas, 18,4 GB)
- **WHEN** se analiza la unidad con Claude
- **THEN** el mensaje enviado incluye esas dos sugerencias con sus carpetas y tamaños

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

### Requirement: Sin repetir las reglas
La app SHALL descartar del informe de la unidad las recomendaciones cuya carpeta ya está en una sugerencia de las reglas, o dentro de una carpeta de una sugerencia, y MUST contarlas como descartadas.

#### Scenario: Repite una regla
- **GIVEN** las reglas sugieren `~/Library/Developer/Xcode/DerivedData`
- **WHEN** Claude recomienda borrar `~/Library/Developer/Xcode/DerivedData/MiApp-abc`
- **THEN** esa recomendación no aparece y cuenta entre las descartadas

### Requirement: Análisis de la unidad guardado
La app SHALL guardar el último informe de cada unidad, por volumen, con la fecha, el modelo, el idioma, el resumen y las sugerencias de las reglas enviadas, y mostrarlo sin lanzar Claude Code. Al abrirlo MUST contrastarlo de nuevo con el análisis abierto y, si el espacio usado ha cambiado mucho desde entonces, decirlo.

#### Scenario: Volver a verlo
- **WHEN** se analizó la unidad con Claude ayer y hoy se abre su análisis guardado y Sugerencias
- **THEN** la sección de Claude muestra el informe de ayer con su fecha y su modelo, sin lanzar Claude Code

#### Scenario: Ya borrado
- **WHEN** una carpeta recomendada en el informe guardado se borró después desde el Explorador
- **THEN** al volver a Sugerencias esa recomendación ya no aparece

#### Scenario: Unidad muy cambiada
- **WHEN** el espacio usado de la unidad ha bajado 80 GB desde que se hizo el informe
- **THEN** la sección dice que la unidad ha cambiado desde el análisis de Claude y ofrece «Volver a analizar con Claude»

#### Scenario: Otro disco en el mismo sitio
- **WHEN** un disco externo distinto se monta donde estaba otro con un informe de unidad guardado
- **THEN** su pantalla Sugerencias no muestra el informe del otro disco
