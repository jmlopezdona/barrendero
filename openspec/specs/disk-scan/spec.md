# disk-scan Specification

## Purpose

Recorrer una unidad o una carpeta y construir en memoria el árbol de carpetas con su tamaño en disco agregado, para saber qué ocupa el espacio sin duplicar volúmenes ni enlaces y sin modificar nada.

## Requirements

### Requirement: Árbol de carpetas con tamaños agregados
El análisis de una ruta SHALL construir el árbol de sus carpetas en el que cada carpeta tiene su tamaño en disco total, su nº de ficheros y su nº de subcarpetas, contando todo su contenido a cualquier profundidad (RF-SCN-1). El total de cada carpeta MUST ser igual a sus ficheros sueltos más la suma de sus hijos.

#### Scenario: Carpeta con subcarpetas
- **WHEN** se analiza una carpeta `proyecto` que contiene `a.txt`, `src/main.rs`, `src/lib.rs` y `build/out/app.bin`
- **THEN** el árbol tiene los nodos `proyecto`, `src`, `build` y `out`
- **AND** `proyecto` cuenta 4 ficheros y 3 subcarpetas, y su total es la suma del tamaño en disco de los 4 ficheros
- **AND** `build` cuenta 1 fichero y 1 subcarpeta

#### Scenario: Invariante de totales
- **WHEN** termina el análisis de cualquier árbol
- **THEN** para cada carpeta, total = ficheros sueltos + Σ total de sus hijos, y nº de ficheros y de carpetas cumplen la misma suma

#### Scenario: Carpeta vacía
- **WHEN** se analiza una carpeta que contiene solo una subcarpeta vacía
- **THEN** la subcarpeta aparece como nodo con 0 ficheros y total 0, y el padre cuenta 1 subcarpeta

#### Scenario: Ruta que no existe
- **WHEN** se pide analizar una ruta que no existe o que no es una carpeta
- **THEN** el análisis falla con un error que nombra la ruta y no devuelve árbol

### Requirement: Tamaño en disco
El tamaño de cada fichero SHALL ser el espacio que ocupa realmente en disco (bloques asignados), no su tamaño lógico.

#### Scenario: Fichero pequeño en macOS
- **WHEN** en macOS (APFS) se analiza una carpeta con un fichero de 1 byte
- **THEN** ese fichero cuenta el tamaño de un bloque asignado (p. ej. 4.096 bytes), no 1 byte

#### Scenario: Fichero disperso en macOS
- **WHEN** en macOS se analiza un fichero disperso de 1 GB lógico con 4 KB escritos
- **THEN** cuenta unos pocos KB, no 1 GB

#### Scenario: Fichero comprimido en Windows
- **WHEN** en Windows 11 (NTFS) se analiza un fichero de 100 MB lógicos con la compresión NTFS activada que ocupa 20 MB en disco
- **THEN** cuenta 20 MB

#### Scenario: Fichero solo en la nube
- **WHEN** se analiza un fichero de iCloud Drive (macOS) u OneDrive (Windows) que no está descargado
- **THEN** cuenta solo lo que ocupa en local (0 o casi 0), no su tamaño en la nube

### Requirement: No cruzar a otros volúmenes
El análisis MUST quedarse en el volumen de la ruta inicial: no SHALL entrar en otro volumen montado dentro de ella ni seguir enlaces simbólicos, uniones (*junctions*) ni puntos de montaje de carpeta (RF-SCN-5).

#### Scenario: Disco externo montado en macOS
- **WHEN** en macOS se analiza `/` con un disco externo montado en `/Volumes/Samsung T7`
- **THEN** el contenido de `/Volumes/Samsung T7` no se cuenta en el análisis de `/`

#### Scenario: Volumen montado en una carpeta en Windows
- **WHEN** en Windows 11 se analiza `C:\` y otra unidad está montada como carpeta en `C:\Montajes\Datos`
- **THEN** el contenido de esa unidad no se cuenta en el análisis de `C:\`

#### Scenario: Enlace simbólico a una carpeta
- **WHEN** la carpeta analizada contiene un enlace simbólico (o una unión en Windows) que apunta a otra carpeta del mismo disco
- **THEN** el enlace no se sigue y el contenido de su destino solo se cuenta en su ubicación real

#### Scenario: Carpeta sincronizada con OneDrive en Windows
- **WHEN** en Windows 11 se analiza `C:\` y `C:\Users\<usuario>\OneDrive` es una carpeta gestionada por OneDrive
- **THEN** sí se recorre y cuenta lo que sus ficheros ocupan en local

### Requirement: Firmlinks de APFS una sola vez
En macOS, al analizar el disco de arranque desde `/`, el análisis SHALL contar el volumen de datos de APFS una sola vez: entra en él por los firmlinks (`/Users`, `/Applications`, `/private`…) y MUST omitir `/System/Volumes/Data`.

#### Scenario: Analizar Macintosh HD
- **WHEN** en macOS se analiza `/`
- **THEN** `/Users` y `/Applications` aparecen en el árbol con su contenido
- **AND** `/System/Volumes/Data` no aparece y su contenido no se cuenta dos veces

#### Scenario: Total coherente con el sistema
- **WHEN** en macOS se analiza `/` con «Acceso total al disco» concedido
- **THEN** el total del análisis no supera el usado que informa el sistema para «Macintosh HD»

### Requirement: Enlaces duros una sola vez
Un fichero con varios enlaces duros SHALL contarse una sola vez en todo el análisis, en la primera ubicación en la que se encuentra (RF-SCN-6).

#### Scenario: Dos enlaces al mismo fichero en macOS
- **WHEN** en macOS una carpeta contiene `a/datos.bin` (10 MB) y `b/datos.bin`, enlace duro al mismo fichero
- **THEN** el total de la carpeta suma 10 MB, no 20 MB, y el fichero se cuenta en una sola de las dos subcarpetas

#### Scenario: Enlaces duros en Windows
- **WHEN** en Windows 11 una carpeta contiene dos enlaces duros a un mismo fichero de 10 MB
- **THEN** el total de la carpeta suma 10 MB, no 20 MB

#### Scenario: WinSxS en Windows
- **WHEN** en Windows 11 se analiza `C:\` y `C:\Windows\WinSxS` comparte ficheros por enlace duro con `C:\Windows\System32`
- **THEN** esos ficheros se cuentan una sola vez y el total de `C:\` no supera el usado que informa el sistema

### Requirement: Carpetas sin permiso
Una carpeta que no se puede leer SHALL quedar en el árbol marcada como sin permiso, con lo que se haya podido contar de ella, y el análisis MUST continuar con el resto (RF-SCN-7), con la lista de rutas sin permiso en el resultado. Cada carpeta sin permiso SHALL llevar su motivo: `restricted` (`EPERM` de macOS: privacidad o SIP), `denied` u `other`. El motivo MUST conservarse en el análisis guardado (uno anterior se abre con `other`) y la lista MUST poder consultarse después desde el Explorador.

#### Scenario: Carpeta protegida por la privacidad de macOS
- **WHEN** en macOS se analiza la carpeta personal sin «Acceso total al disco» y `~/Library/Mail` no se puede leer por la privacidad del sistema (`EPERM`)
- **THEN** el análisis termina, `Mail` aparece marcada como sin permiso con total 0, con el motivo `restricted`, y su ruta está en la lista de carpetas sin permiso

#### Scenario: Carpeta de otro usuario en macOS
- **WHEN** en macOS se analiza `/Users` y la carpeta personal de otro usuario deniega el acceso (`EACCES`)
- **THEN** esa carpeta aparece marcada como sin permiso con el motivo `denied`

#### Scenario: Carpeta del sistema en Windows
- **WHEN** en Windows 11 se analiza `C:\` sin permisos de administrador y `C:\System Volume Information` deniega el acceso
- **THEN** el análisis termina, esa carpeta aparece marcada como sin permiso con el motivo `denied` y su ruta está en la lista

#### Scenario: Otro error de lectura
- **WHEN** una carpeta falla al leerse con un error que no es de permisos (p. ej. un error de E/S)
- **THEN** aparece marcada como sin permiso con el motivo `other`

#### Scenario: Motivo en el análisis guardado
- **WHEN** se guarda un análisis con carpetas `restricted` y `denied` y se vuelve a abrir
- **THEN** cada carpeta conserva su motivo

#### Scenario: Análisis guardado por una versión anterior
- **WHEN** se abre un análisis guardado antes de este cambio, con carpetas sin permiso
- **THEN** se abre sin error y esas carpetas tienen el motivo `other`

#### Scenario: Fichero que desaparece durante el análisis
- **WHEN** un fichero o una carpeta se borra mientras se está analizando su carpeta
- **THEN** se omite sin error y el análisis continúa

#### Scenario: Consultarlas después de terminar
- **WHEN** un análisis con carpetas sin permiso termina y la app abre el Explorador, o el usuario lo reabre otro día con «Ver último análisis»
- **THEN** las carpetas sin permiso, con su motivo, y sus avisos se pueden volver a ver desde el Explorador sin reanalizar

### Requirement: Ficheros grandes como nodos propios
Un fichero cuyo tamaño en disco es igual o mayor que el umbral SHALL aparecer como nodo propio del árbol, marcado como fichero y sin hijos (RF-SCN-9). Los ficheros por debajo del umbral MUST sumarse en los ficheros sueltos («Otros ficheros») de su carpeta. El umbral SHALL ser 1 GB (10⁹ bytes) por defecto y configurable al pedir el análisis.

#### Scenario: Umbral por defecto
- **WHEN** se analiza una carpeta con `video.mov` de 4,2 GB y `notas.txt` de 12 KB
- **THEN** `video.mov` es un nodo de tipo fichero con 4,2 GB
- **AND** los 12 KB de `notas.txt` se suman a los ficheros sueltos de la carpeta
- **AND** la carpeta cuenta 2 ficheros

#### Scenario: Justo en el umbral
- **WHEN** un fichero ocupa exactamente 10⁹ bytes en disco con el umbral por defecto
- **THEN** es un nodo propio

#### Scenario: Umbral configurado
- **WHEN** se analiza con un umbral de 100 MB una carpeta con un fichero de 250 MB
- **THEN** ese fichero es un nodo propio

### Requirement: Solo lectura y sin red
El análisis MUST ser de solo lectura: no SHALL crear, modificar, mover ni borrar ningún fichero ni carpeta de la ruta analizada, ni hacer llamadas de red (RNF-6).

#### Scenario: Contenido intacto tras analizar
- **WHEN** se analiza una carpeta temporal con ficheros y subcarpetas
- **THEN** después del análisis la carpeta contiene exactamente los mismos ficheros, con el mismo contenido y la misma fecha de modificación

### Requirement: Avance del análisis
Mientras analiza, el motor SHALL informar periódicamente, como máximo 10 veces por segundo, de los bytes en disco contados, los ficheros y carpetas recorridos, la ruta que está leyendo, el tiempo transcurrido, las carpetas más grandes encontradas hasta el momento y las carpetas sin permiso nuevas desde el aviso anterior, cada una con su motivo, y una última vez al terminar (RF-SCN-2, RF-SCN-3, RF-SCN-7). El recuento acumulado de carpetas sin permiso MUST darse también por motivo.

#### Scenario: Análisis largo
- **WHEN** un análisis dura 3 s
- **THEN** se reciben como mucho 31 avisos de avance, con bytes, contadores y tiempo que nunca disminuyen
- **AND** el último aviso coincide con los totales del árbol resultante

#### Scenario: Carpetas sin permiso en el avance
- **WHEN** el análisis encuentra 3 carpetas sin permiso de lectura, 2 protegidas por macOS y 1 denegada
- **THEN** cada una aparece con su motivo en un único aviso de avance, el primero posterior a encontrarla, y el recuento acumulado de los avisos es 3, con 2 `restricted` y 1 `denied`

### Requirement: Cancelar el análisis
El análisis SHALL poder cancelarse en cualquier momento; al cancelarlo MUST terminar en menos de 1 s y devolver el árbol parcial, marcado como incompleto, con lo contado hasta entonces y con las mismas invariantes de totales (base de RF-SCN-4).

#### Scenario: Cancelar a mitad
- **WHEN** se cancela el análisis de `/` (macOS) o de `C:\` (Windows 11) a los 2 s
- **THEN** el análisis termina en menos de 1 s y devuelve un árbol marcado como incompleto
- **AND** para cada carpeta del árbol parcial se cumple total = ficheros sueltos + Σ total de sus hijos

### Requirement: Rendimiento y memoria
El análisis SHALL recorrer 1 M de ficheros en un SSD en menos de 30 s, tanto en macOS como en Windows 11 sin lectura de la MFT (RNF-1), y el árbol en memoria MUST ocupar menos de 600 MB con 5 M de nodos (RNF-3).

#### Scenario: Árbol sintético de 1 M de ficheros
- **WHEN** se ejecuta el benchmark de análisis sobre un árbol temporal de 1 M de ficheros en el SSD interno del MacBook y del PC con Windows
- **THEN** el análisis tarda menos de 30 s en cada máquina

#### Scenario: Memoria con 5 M de nodos
- **WHEN** se construye en memoria un árbol de 5 M de nodos con nombres de longitud realista
- **THEN** la memoria que ocupa el árbol es menor de 600 MB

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
- **THEN** la petición se rechaza con el motivo «análisis en curso», la pantalla lo explica en el idioma activo («Ya hay un análisis en curso» en español, «A scan is already running» en inglés) y el que estaba en curso sigue

#### Scenario: Cerrar un análisis
- **WHEN** la UI cierra un análisis terminado
- **THEN** la app libera su árbol y ese identificador deja de ser válido

### Requirement: Fin del análisis
Al terminar, el canal SHALL recibir un único mensaje final con los totales (bytes, ficheros, carpetas, nº de carpetas sin permiso en total y por motivo, tiempo) y si el árbol está completo, y después ningún mensaje más.

#### Scenario: Análisis completo
- **WHEN** el análisis recorre toda la unidad
- **THEN** el mensaje final indica que está completo, con los mismos totales que el último aviso de avance, también por motivo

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
La pantalla SHALL mostrar la lista «Lo más grande encontrado hasta ahora» con la ruta (en macOS, la carpeta personal abreviada como `~`), el tamaño y una barra proporcional a la primera carpeta de la lista, pintada con el color del tipo de contenido de esa carpeta (RF-SCN-3, RF-EXP-3).

#### Scenario: Lista en macOS
- **WHEN** la carpeta más grande encontrada es `/Users/jomalopez/Library/Developer` con 78,7 GB
- **THEN** la primera fila muestra `~/Library/Developer`, «78,7 GB» y la barra llena, y las demás barras son proporcionales a ella

#### Scenario: Lista en Windows 11
- **WHEN** la carpeta más grande encontrada es `C:\Users\jomalopez\AppData\Local`
- **THEN** la fila muestra la ruta completa `C:\Users\jomalopez\AppData\Local`

#### Scenario: Aún sin carpetas
- **WHEN** todavía no se ha encontrado ninguna carpeta
- **THEN** la lista muestra un texto de espera en lugar de filas

#### Scenario: Color por tipo
- **WHEN** la lista muestra `~/Library/Developer`, `~/Movies/Final Cut Library` y `/System/Library`
- **THEN** sus barras usan los colores de Desarrollo, Multimedia y Sistema, los mismos que esas carpetas tendrán en el Explorador

### Requirement: Avisos del análisis
La pantalla SHALL mostrar una sección «Avisos» con lo que no se recorre según el SO y, si hay carpetas sin permiso, sus avisos con «Ver lista», que abre un diálogo con las rutas agrupadas por motivo (RF-SCN-7). Ese diálogo MUST cerrarse con Esc, con la X o con «Cerrar» (su botón principal). Las carpetas `restricted` de macOS MUST tener su propio aviso. Cada aviso MUST ofrecer el permiso que puede abrir sus carpetas mientras falte (RF-PER-1, RF-PER-2).

#### Scenario: Aviso de otros volúmenes en macOS
- **WHEN** se analiza una unidad en macOS
- **THEN** los avisos explican que no se recorren otros volúmenes (`/Volumes`) ni dos veces los firmlinks de APFS

#### Scenario: Aviso de otros volúmenes en Windows 11
- **WHEN** se analiza una unidad en Windows 11
- **THEN** los avisos explican que no se siguen las unidades montadas en carpetas, los enlaces simbólicos ni las uniones

#### Scenario: Carpetas sin permiso
- **WHEN** el análisis ha encontrado 37 carpetas sin permiso, ninguna por privacidad
- **THEN** se muestra «37 carpetas sin permiso de lectura» con «Ver lista»
- **AND** «Ver lista» abre un diálogo con las rutas, sin ningún botón resaltado, que se cierra con Esc, con la X o con «Cerrar» y devuelve el foco a «Ver lista»

#### Scenario: Carpetas protegidas por macOS sin el permiso
- **WHEN** en macOS sin «Acceso total al disco» el análisis ha encontrado 193 carpetas `restricted` y 4 `denied`
- **THEN** se muestran «193 carpetas protegidas por macOS», con «Abrir Ajustes del Sistema» y «Ver lista», y «4 carpetas sin permiso de lectura» con «Ver lista»
- **AND** «Abrir Ajustes del Sistema» abre el panel «Acceso total al disco» sin parar el análisis

#### Scenario: Carpetas protegidas por macOS con el permiso
- **WHEN** en macOS con «Acceso total al disco» aparecen carpetas `restricted` (las que protege SIP)
- **THEN** su aviso explica que las protege SIP y aparece sin «Abrir Ajustes del Sistema»

#### Scenario: Windows sin elevar
- **WHEN** en Windows 11, sin elevar, el análisis encuentra carpetas sin permiso
- **THEN** su aviso ofrece «Ejecutar como administrador», que abre la confirmación de relanzar

#### Scenario: Windows elevada
- **WHEN** en Windows 11, elevada, el análisis encuentra carpetas sin permiso
- **THEN** su aviso solo ofrece «Ver lista»

#### Scenario: Lista con dos motivos
- **WHEN** se abre la lista desde cualquiera de los dos avisos de macOS con carpetas de los dos motivos
- **THEN** el diálogo muestra las rutas en dos grupos con su título, primero el del aviso desde el que se abrió

#### Scenario: Sin carpetas sin permiso
- **WHEN** no hay carpetas sin permiso
- **THEN** no aparece ningún aviso de carpetas sin permiso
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
Cuando el análisis termina completo, la pantalla SHALL abrir el Explorador de ese análisis; si termina con error, MUST mostrar el estado de error con el motivo y «Volver a Unidades».

#### Scenario: Análisis completo
- **WHEN** llega el mensaje final de un análisis completo
- **THEN** la pantalla muestra brevemente «100 %» y abre el Explorador

#### Scenario: Unidad desmontada
- **WHEN** llega el error de unidad desmontada
- **THEN** la pantalla muestra «Se ha desconectado <unidad>» con el texto de que el análisis no se puede completar y «Volver a Unidades»

### Requirement: Accesibilidad de la pantalla Analizando
La pantalla SHALL ser operable con teclado y MUST anunciar el avance al lector de pantalla de forma moderada: el porcentaje en una región educada como mucho cada 10 puntos, y el inicio, la cancelación, el fin y los errores al producirse; la lista en vivo y la ruta actual no se anuncian (RNF-7).

#### Scenario: Recorrido con teclado
- **WHEN** el usuario recorre la pantalla con Tab
- **THEN** pasa por las migas («Unidades» y la unidad), «Cancelar», «Explorar resultados parciales» y, si existe, «Ver lista», con el anillo de foco visible

#### Scenario: Anuncios moderados
- **WHEN** el progreso avanza del 0 % al 35 %
- **THEN** el lector de pantalla anuncia como mucho «10 %», «20 %» y «30 %»
