## MODIFIED Requirements

### Requirement: Avance del análisis
Mientras analiza, el motor SHALL informar periódicamente, como máximo 10 veces por segundo, de los bytes en disco contados, los ficheros y carpetas recorridos, la ruta que está leyendo, el tiempo transcurrido, las carpetas más grandes encontradas hasta el momento y las carpetas sin permiso nuevas desde el aviso anterior, y una última vez al terminar (RF-SCN-2, RF-SCN-3, RF-SCN-7).

#### Scenario: Análisis largo
- **WHEN** un análisis dura 3 s
- **THEN** se reciben como mucho 31 avisos de avance, con bytes, contadores y tiempo que nunca disminuyen
- **AND** el último aviso coincide con los totales del árbol resultante

#### Scenario: Carpetas sin permiso en el avance
- **WHEN** el análisis encuentra 3 carpetas sin permiso de lectura
- **THEN** cada una aparece en un único aviso de avance, el primero posterior a encontrarla, y el recuento acumulado de los avisos es 3

## ADDED Requirements

### Requirement: Carpetas más grandes en vivo
Durante el análisis, el motor SHALL calcular las 6 carpetas más grandes encontradas hasta el momento entre las de los 4 primeros niveles bajo la raíz analizada, con su tamaño parcial, sin incluir una carpeta junto con alguna de sus subcarpetas: si ambas están entre las más grandes, solo se incluye la subcarpeta (RF-SCN-3).

#### Scenario: Subcarpeta en lugar de su carpeta
- **WHEN** a mitad del análisis `~/Library` suma 200 GB, `~/Library/Developer` 78,7 GB y `~/Library/Caches` 29,4 GB, y ambas subcarpetas están entre las más grandes
- **THEN** la lista incluye `~/Library/Developer` y `~/Library/Caches`, pero no `~/Library`

#### Scenario: Tamaños que solo crecen
- **WHEN** se comparan dos avisos de avance consecutivos
- **THEN** el tamaño parcial de una carpeta que aparece en ambos nunca disminuye, y la lista está ordenada de mayor a menor

#### Scenario: Al terminar
- **WHEN** el análisis termina
- **THEN** el tamaño de cada carpeta de la última lista coincide con su total en el árbol resultante

#### Scenario: Sin pérdida de rendimiento
- **WHEN** se ejecuta el benchmark de 1 M de ficheros en el MacBook y en el PC con Windows
- **THEN** el análisis sigue por debajo de 30 s (RNF-1) y no tarda más de un 10 % más que sin calcular las carpetas más grandes

### Requirement: Iniciar el análisis de una unidad desde la app
La app SHALL permitir iniciar el análisis de una unidad listada a partir de su punto de montaje y devolver de inmediato un identificador de análisis; el avance y el resultado MUST llegar por un canal propio de ese análisis, empezando por un aviso de inicio con la ruta y el usado que informa el sistema.

#### Scenario: Iniciar en macOS
- **WHEN** el usuario analiza «Macintosh HD»
- **THEN** se analiza `/`, el primer mensaje del canal lleva la ruta `/` y el usado de la unidad, y le siguen avisos de avance

#### Scenario: Iniciar en Windows 11
- **WHEN** el usuario analiza «Disco local (C:)»
- **THEN** se analiza `C:\`, el primer mensaje del canal lleva la ruta `C:\` y el usado de la unidad, y le siguen avisos de avance

#### Scenario: Unidad que ya no está o no responde
- **WHEN** se pide analizar una unidad que ya no está montada o cuyo espacio no responde
- **THEN** la petición se rechaza con un mensaje y no empieza ningún análisis

### Requirement: Un análisis a la vez
La app SHALL ejecutar como mucho un análisis a la vez y conservar en memoria el árbol del último análisis terminado, completo o parcial, hasta que se cierre o empiece otro.

#### Scenario: Segundo análisis mientras hay uno en curso
- **WHEN** se pide iniciar un análisis mientras otro está en curso
- **THEN** la petición se rechaza con el mensaje «Ya hay un análisis en curso» y el que estaba en curso sigue

#### Scenario: Cerrar un análisis
- **WHEN** la UI cierra un análisis terminado
- **THEN** la app libera su árbol y ese identificador deja de ser válido

### Requirement: Fin del análisis
Al terminar, el canal SHALL recibir un único mensaje final con los totales (bytes, ficheros, carpetas, nº de carpetas sin permiso, tiempo) y si el árbol está completo, y después ningún mensaje más.

#### Scenario: Análisis completo
- **WHEN** el análisis recorre toda la unidad
- **THEN** el mensaje final indica que está completo, con los mismos totales que el último aviso de avance

#### Scenario: Error al empezar
- **WHEN** la raíz de la unidad no se puede leer
- **THEN** el canal recibe un único mensaje de error con el motivo y no se conserva ningún árbol

### Requirement: Cancelar desde la app
La app SHALL permitir parar un análisis en curso por su identificador; el canal MUST recibir el mensaje final de árbol parcial en menos de 1 s y el árbol parcial se conserva (RF-SCN-4).

#### Scenario: Parar a mitad
- **WHEN** se para el análisis de `/` (macOS) o de `C:\` (Windows 11) a los 5 s
- **THEN** en menos de 1 s el canal recibe el mensaje final con el árbol marcado como incompleto
- **AND** ese árbol queda disponible con su identificador

#### Scenario: Parar un análisis que ya terminó
- **WHEN** se pide parar un análisis que ya había terminado
- **THEN** no ocurre nada y no se envía ningún mensaje más

### Requirement: Unidad desmontada durante el análisis
Si la unidad analizada deja de estar montada durante el análisis, la app SHALL pararlo, descartar el árbol parcial y enviar por el canal un mensaje de error «unidad desmontada», en menos de 7 s desde que se desmonta.

#### Scenario: Expulsar un disco externo en macOS
- **WHEN** se expulsa un disco externo mientras se analiza
- **THEN** en menos de 7 s el canal recibe el error de unidad desmontada y no se conserva ningún árbol

#### Scenario: Quitar un USB en Windows 11
- **WHEN** se quita una unidad USB mientras se analiza
- **THEN** en menos de 7 s el canal recibe el error de unidad desmontada y no se conserva ningún árbol

### Requirement: Progreso sobre el usado del sistema
La pantalla Analizando SHALL mostrar el porcentaje entero de los bytes recorridos sobre el usado que informó el sistema al empezar, el texto «<recorrido> recorridos de los <usado> que el sistema reporta como usados» y la barra de progreso con ese valor; MUST quedarse en 99 % como máximo hasta recibir el mensaje final (RF-SCN-2).

#### Scenario: A mitad
- **WHEN** se han recorrido 485 GB de los 782 GB usados
- **THEN** la pantalla muestra «62 %» y «485 GB recorridos de los 782 GB que el sistema reporta como usados»

#### Scenario: Más recorrido que usado
- **WHEN** lo recorrido alcanza o supera el usado antes de terminar (p. ej. por volúmenes del contenedor APFS que no se analizan)
- **THEN** el porcentaje se queda en 99 % hasta el mensaje final

#### Scenario: Inicio
- **WHEN** el análisis acaba de empezar y aún no ha llegado ningún aviso de avance
- **THEN** la pantalla muestra «0 %», las cifras a cero y «Calculando…» en lugar del tiempo restante

### Requirement: Tiempo restante estimado
La pantalla SHALL estimar el tiempo restante a partir de la velocidad reciente en bytes y lo que falta hasta el usado, como «Quedan unos <n> s», «Quedan unos <n> min» o «Quedan unos <h> h <m> min», y MUST mostrar «Calculando…» durante los 3 primeros segundos, cuando la estimación no es fiable y en el 99 %.

#### Scenario: Estimación en segundos
- **WHEN** faltan 300 GB y la velocidad reciente es de 20 GB/s
- **THEN** la pantalla muestra «Quedan unos 15 s»

#### Scenario: Primeros segundos
- **WHEN** han pasado 2 s desde el inicio
- **THEN** la pantalla muestra «Calculando…»

### Requirement: Cifras del análisis
La pantalla SHALL mostrar los ficheros y carpetas recorridos con separador de miles, la velocidad en ficheros por segundo de los últimos segundos y el tiempo transcurrido en `mm:ss` (o `h:mm:ss` desde una hora), además de la ruta que se está leyendo, recortada por el centro si no cabe y completa para el lector de pantalla (RF-SCN-2).

#### Scenario: Cifras en español
- **WHEN** se han recorrido 1 284 311 ficheros y 212 904 carpetas a 61 000 ficheros/s durante 21 s
- **THEN** la pantalla muestra «1.284.311», «212.904», «61 k/s» y «00:21»

#### Scenario: Ruta larga
- **WHEN** la ruta actual es más larga que el espacio disponible
- **THEN** se recorta por el centro con «…», conservando el principio y la última carpeta

### Requirement: Lo más grande encontrado en la pantalla
La pantalla SHALL mostrar la lista «Lo más grande encontrado hasta ahora» con la ruta (en macOS, la carpeta personal abreviada como `~`), el tamaño y una barra proporcional a la primera carpeta de la lista, de un solo color hasta que exista la clasificación por tipo (RF-SCN-3).

#### Scenario: Lista en macOS
- **WHEN** la carpeta más grande encontrada es `/Users/jomalopez/Library/Developer` con 78,7 GB
- **THEN** la primera fila muestra `~/Library/Developer`, «78,7 GB» y la barra llena, y las demás barras son proporcionales a ella

#### Scenario: Lista en Windows 11
- **WHEN** la carpeta más grande encontrada es `C:\Users\jomalopez\AppData\Local`
- **THEN** la fila muestra la ruta completa `C:\Users\jomalopez\AppData\Local`

#### Scenario: Aún sin carpetas
- **WHEN** todavía no se ha encontrado ninguna carpeta
- **THEN** la lista muestra un texto de espera en lugar de filas

### Requirement: Avisos del análisis
La pantalla SHALL mostrar una sección «Avisos» con la explicación de lo que no se recorre según el SO y, si hay carpetas sin permiso, el aviso «<n> carpetas sin permiso de lectura» con la acción «Ver lista», que abre un diálogo con sus rutas (RF-SCN-7).

#### Scenario: Aviso de otros volúmenes en macOS
- **WHEN** se analiza una unidad en macOS
- **THEN** los avisos explican que no se recorren otros volúmenes (`/Volumes`) ni dos veces los firmlinks de APFS

#### Scenario: Aviso de otros volúmenes en Windows 11
- **WHEN** se analiza una unidad en Windows 11
- **THEN** los avisos explican que no se siguen las unidades montadas en carpetas, los enlaces simbólicos ni las uniones

#### Scenario: Carpetas sin permiso
- **WHEN** el análisis ha encontrado 37 carpetas sin permiso
- **THEN** se muestra «37 carpetas sin permiso de lectura» con «Ver lista»
- **AND** «Ver lista» abre un diálogo con las rutas, que se cierra con Esc y devuelve el foco a «Ver lista»

#### Scenario: Sin carpetas sin permiso
- **WHEN** no hay carpetas sin permiso
- **THEN** no aparece ese aviso

### Requirement: Cancelar o explorar parciales desde la pantalla
La pantalla SHALL ofrecer «Cancelar», que para el análisis, descarta el árbol y vuelve a Unidades, y «Explorar resultados parciales», que lo para y abre los resultados con el árbol parcial; mientras se para, MUST mostrar el estado «Cancelando…» con ambos botones deshabilitados (RF-SCN-4).

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar» a mitad del análisis
- **THEN** la pantalla pasa a «Cancelando…» y, al recibir el mensaje final, vuelve a Unidades y el árbol se libera

#### Scenario: Explorar resultados parciales
- **WHEN** el usuario pulsa «Explorar resultados parciales»
- **THEN** al recibir el mensaje final se abren los resultados indicando que son parciales

#### Scenario: Volver a Unidades desde la ruta de navegación
- **WHEN** el usuario activa «Unidades» en la ruta de navegación durante el análisis
- **THEN** se comporta como «Cancelar»

### Requirement: Fin del análisis en la pantalla
Cuando el análisis termina completo, la pantalla SHALL abrir los resultados; si termina con error, MUST mostrar el estado de error con el motivo y «Volver a Unidades».

#### Scenario: Análisis completo
- **WHEN** llega el mensaje final de un análisis completo
- **THEN** la pantalla muestra brevemente «100 %» y abre los resultados

#### Scenario: Unidad desmontada
- **WHEN** llega el error de unidad desmontada
- **THEN** la pantalla muestra «Se ha desconectado <unidad>» con el texto de que el análisis no se puede completar y «Volver a Unidades»

### Requirement: Resultados provisionales
Hasta que exista el Explorador, los resultados SHALL mostrarse en una pantalla provisional con el nombre de la unidad, si el análisis es completo o parcial, el tamaño total, los ficheros, las carpetas, las carpetas sin permiso y «Volver a Unidades», que cierra el análisis.

#### Scenario: Resultados parciales
- **WHEN** se abren los resultados de un análisis parado a mitad
- **THEN** la pantalla indica «Resultados parciales» junto a los totales de lo recorrido

#### Scenario: Sin análisis abierto
- **WHEN** se abre la pantalla de resultados de un análisis que ya no existe (p. ej. tras recargar)
- **THEN** muestra «No hay ningún análisis abierto» y «Volver a Unidades»

### Requirement: Accesibilidad de la pantalla Analizando
La pantalla SHALL ser operable con teclado y MUST anunciar el avance al lector de pantalla de forma moderada: el porcentaje en una región educada como mucho cada 10 puntos, y el inicio, la cancelación, el fin y los errores al producirse; la lista en vivo y la ruta actual no se anuncian (RNF-7).

#### Scenario: Recorrido con teclado
- **WHEN** el usuario recorre la pantalla con Tab
- **THEN** pasa por las migas («Unidades» y la unidad), «Cancelar», «Explorar resultados parciales» y, si existe, «Ver lista», con el anillo de foco visible

#### Scenario: Anuncios moderados
- **WHEN** el progreso avanza del 0 % al 35 %
- **THEN** el lector de pantalla anuncia como mucho «10 %», «20 %» y «30 %»
