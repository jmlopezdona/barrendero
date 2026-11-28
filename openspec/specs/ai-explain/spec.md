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
La app SHALL encontrar Claude Code aunque se abra desde Finder o desde el menú Inicio, sin el `PATH` de la terminal: en el `PATH` del usuario (en macOS, el de su shell de inicio de sesión) y en los lugares donde lo dejan sus instaladores en macOS y en Windows 11.

#### Scenario: macOS abierta desde Finder
- **WHEN** en macOS Claude Code está en `~/.local/bin/claude` y Barrendero se abre desde Finder
- **THEN** Ajustes › Inteligencia Artificial muestra Claude Code como encontrado, con su versión

#### Scenario: Windows 11
- **WHEN** en Windows 11 Claude Code está instalado con su instalador nativo en la carpeta del usuario
- **THEN** Ajustes › Inteligencia Artificial lo muestra como encontrado, con su versión

#### Scenario: Instalado con npm en un PATH propio de macOS
- **WHEN** en macOS Claude Code se instaló con npm en una carpeta que solo añade al `PATH` el `~/.zshrc` del usuario
- **THEN** Ajustes › Inteligencia Artificial lo muestra como encontrado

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
Antes de mostrar un informe, la app SHALL comprobar cada carpeta recomendada en el análisis abierto: MUST descartar las que no estén en él o queden fuera de la carpeta consultada y MUST mostrar como protegidas las que lo sean (RF-PRT-1), sin acción de borrar.

#### Scenario: Ruta inventada
- **WHEN** Claude recomienda borrar `~/Library/Caches/NoExiste`, que no está en el análisis
- **THEN** esa recomendación no aparece en el informe

#### Scenario: Recomendación protegida
- **WHEN** Claude recomienda borrar una carpeta protegida de la carpeta consultada
- **THEN** la recomendación aparece con el candado de protegida y «Revisar», sin acción de borrar

### Requirement: La IA nunca marca ni borra
Ni la consulta ni el informe SHALL marcar, seleccionar, mover ni borrar nada (RF-AI-3). Marcar una carpeta recomendada MUST seguir haciéndose con las acciones de siempre del Explorador.

#### Scenario: Informe con recomendaciones seguras
- **WHEN** el informe recomienda borrar tres carpetas con «Seguro» y el usuario lo cierra
- **THEN** «Para borrar» no ha cambiado y ningún fichero se ha movido ni borrado

### Requirement: Consulta en curso y cancelación
Mientras Claude responde, la app SHALL mostrar «Preguntando a Claude…» con la carpeta, el modelo y el tiempo transcurrido, y un botón «Cancelar» que MUST terminar el proceso de Claude Code sin guardar nada. Solo MUST haber una consulta en curso a la vez.

#### Scenario: Cancelar
- **WHEN** durante una consulta el usuario pulsa «Cancelar»
- **THEN** el proceso de Claude Code termina, el diálogo se cierra y el informe guardado anterior de esa carpeta, si lo había, sigue igual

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
Cada informe SHALL ofrecer «Ver lo que se envió», que muestra el resumen exacto que recibió Claude, en solo lectura.

#### Scenario: Revisar el envío
- **WHEN** el usuario pulsa «Ver lo que se envió» en un informe
- **THEN** ve el resumen enviado, con las carpetas, ficheros y tamaños, y sin contenido de ficheros

### Requirement: Consulta aislada y sin rastro
Claude Code SHALL lanzarse sin herramientas (no puede leer ni cambiar ficheros, ni ejecutar órdenes ni acceder a la red por su cuenta), sin las personalizaciones del usuario (CLAUDE.md, hooks, plugins, MCP) y sin guardar la conversación en su historial.

#### Scenario: Sin herramientas
- **WHEN** el nombre de una carpeta del resumen contiene una instrucción para que Claude borre ficheros
- **THEN** Claude Code no tiene herramientas con las que hacerlo y el informe pasa por la misma comprobación contra el análisis

#### Scenario: Sin historial
- **WHEN** tras una consulta el usuario abre `claude --resume`
- **THEN** la consulta de Barrendero no aparece entre sus conversaciones

### Requirement: Resumen desde la CLI
La CLI de depuración SHALL mostrar, sin red, el resumen que se enviaría para una carpeta analizada, con el mismo código que la app.

#### Scenario: Resumen sin red
- **WHEN** se ejecuta `barrendero-cli ai-digest ~/Library/Developer`
- **THEN** imprime el resumen con sus topes y no lanza Claude Code
