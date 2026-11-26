# drive-listing Specification

## Purpose

Mostrar al instante las unidades montadas en el equipo con su espacio total, usado y libre, tal como lo informa el sistema operativo, para que el usuario elija cuál analizar.

## Requirements

### Requirement: Listar las unidades montadas
El sistema SHALL listar las unidades montadas con su nombre, tipo, sistema de ficheros, tamaño total, espacio usado y espacio libre (RF-DRV-1). Cada unidad MUST tener un identificador estable mientras siga montada en el mismo punto de montaje.

#### Scenario: Unidades en macOS
- **WHEN** en macOS están montados el disco de arranque, un SSD externo en exFAT y una carpeta compartida por SMB
- **THEN** la lista contiene tres unidades: «Macintosh HD» (APFS), el SSD externo (exFAT) y la unidad de red (SMB), cada una con su total, usado y libre

#### Scenario: Unidades en Windows 11
- **WHEN** en Windows 11 están montadas `C:` (NTFS), `D:` (NTFS) y una memoria USB `E:` (FAT32)
- **THEN** la lista contiene las tres unidades con su etiqueta y su letra, p. ej. «Windows (C:)», con su sistema de ficheros, total, usado y libre

#### Scenario: Unidad sin etiqueta en Windows
- **WHEN** una unidad de Windows no tiene etiqueta de volumen
- **THEN** se muestra con el nombre genérico del idioma activo y su letra: «Disco local (D:)» en español y «Local Disk (D:)» en inglés

### Requirement: Ocultar los volúmenes internos del sistema
El sistema SHALL mostrar cada disco físico de arranque una sola vez y MUST omitir los volúmenes que el usuario no puede elegir: los volúmenes internos de APFS en macOS y las unidades sin medio insertado en Windows.

#### Scenario: Volúmenes de APFS en macOS
- **WHEN** en macOS están montados `/`, `/System/Volumes/Data`, `/System/Volumes/VM`, `/System/Volumes/Preboot` y `/System/Volumes/Update`
- **THEN** la lista contiene una sola unidad «Macintosh HD» y ninguna de las rutas `/System/Volumes/*`

#### Scenario: Lector sin tarjeta en Windows
- **WHEN** en Windows hay un lector de tarjetas o una unidad óptica sin medio insertado
- **THEN** esa unidad no aparece en la lista

### Requirement: Clasificar el tipo de unidad
El sistema SHALL clasificar cada unidad como interna, externa, de red o extraíble e indicar, cuando el sistema lo informe, si es SSD o disco duro. La tarjeta MUST mostrar esa clasificación junto al sistema de ficheros, p. ej. «SSD interno · APFS».

#### Scenario: Subtítulos de las tarjetas
- **WHEN** se listan un SSD interno con APFS, un disco duro interno con NTFS, un SSD externo con exFAT, una memoria USB con FAT32 y una carpeta compartida por SMB
- **THEN** sus subtítulos son «SSD interno · APFS», «Disco duro · NTFS», «SSD externo · exFAT», «Extraíble · FAT32» y «Unidad de red · SMB»

#### Scenario: Tipo de medio desconocido
- **WHEN** el sistema no informa si una unidad interna es SSD o disco duro
- **THEN** su subtítulo es «Unidad interna · <sistema de ficheros>»

### Requirement: Espacio del sistema sin analizar
El espacio total, usado y libre SHALL venir del sistema operativo, sin recorrer las carpetas de la unidad, y mostrarse al abrir la pantalla (RF-DRV-2). El espacio usado MUST ser el total menos el disponible, para coincidir con Finder y con el Explorador de archivos.

#### Scenario: Abrir la pantalla Unidades
- **WHEN** el usuario abre la app con solo unidades locales montadas
- **THEN** las tarjetas muestran el espacio de cada unidad en menos de 1 s, sin que se haya analizado ninguna carpeta

#### Scenario: Usado coherente con el sistema
- **WHEN** una unidad tiene 994,7 GB en total y el sistema informa de 212,4 GB disponibles
- **THEN** la tarjeta muestra «782 GB / 995 GB» y «212 GB libres»

### Requirement: Unidad que no responde
Una unidad cuyo espacio no se obtiene en 2 s SHALL aparecer en la lista sin bloquear las demás, marcada como «No responde» y sin poder analizarse hasta que responda.

#### Scenario: Unidad de red lenta
- **WHEN** una unidad de red montada tarda más de 2 s en informar de su espacio
- **THEN** el resto de tarjetas se muestran con su espacio sin esperar, la tarjeta de esa unidad indica «No responde» en lugar del porcentaje y su botón «Analizar» está deshabilitado

#### Scenario: La unidad vuelve a responder
- **WHEN** una unidad marcada como «No responde» informa de su espacio en una actualización posterior
- **THEN** su tarjeta muestra el porcentaje, el usado, el libre y el botón «Analizar» habilitado

### Requirement: Aviso de poco espacio
Las unidades con un uso estrictamente superior al 85 % SHALL resaltarse con el color de aviso en la barra y en el texto del espacio libre (RF-DRV-3).

#### Scenario: Unidad casi llena
- **WHEN** una unidad tiene un uso del 91 %
- **THEN** su barra se rellena con el color de aviso y «44,5 GB libres» se muestra con `usage.warning`

#### Scenario: Uso del 85 % justo
- **WHEN** una unidad tiene un uso del 85 %
- **THEN** su barra y su texto de espacio libre usan los colores normales

### Requirement: Actualizar al conectar o desconectar
La lista SHALL actualizarse sola en 5 s como máximo cuando se monta o desmonta una unidad, sin que el usuario recargue la pantalla, y mostrar un aviso breve que también se anuncia a los lectores de pantalla (RF-DRV-4).

#### Scenario: Conectar una unidad
- **WHEN** el usuario conecta una memoria USB con la pantalla Unidades abierta
- **THEN** en 5 s como máximo aparece su tarjeta y se muestra y anuncia el aviso «Se ha conectado <nombre>»

#### Scenario: Desconectar una unidad
- **WHEN** el usuario expulsa un disco externo con la pantalla Unidades abierta
- **THEN** en 5 s como máximo desaparece su tarjeta, las demás conservan su orden y se muestra y anuncia el aviso «Se ha desconectado <nombre>»

#### Scenario: Cambio del espacio libre
- **WHEN** el espacio libre de una unidad cambia mientras la pantalla está abierta
- **THEN** su tarjeta muestra los valores nuevos en la siguiente actualización, sin anuncio

### Requirement: Orden de las unidades
La lista SHALL mostrar primero la unidad de arranque y después las internas, externas, extraíbles y de red, y dentro de cada grupo por nombre.

#### Scenario: Orden en Windows
- **WHEN** están montadas una unidad de red `Z:`, una memoria USB `E:`, `D:` interna y `C:` de arranque
- **THEN** el orden de las tarjetas es `C:`, `D:`, `E:`, `Z:`

### Requirement: Tarjeta de unidad
Cada unidad SHALL mostrarse en una tarjeta con su nombre, el subtítulo de tipo, el porcentaje de uso redondeado, usado / total, el espacio libre, el estado del análisis y la acción «Analizar». El estado MUST ser «Sin analizar» si la unidad no tiene análisis guardado y, si lo tiene, su antigüedad («Analizado hace 2 días»), con «(parcial)» al final si el análisis guardado es parcial (RF-DRV-5, RF-CCH-2).

#### Scenario: Tarjeta de Macintosh HD
- **WHEN** «Macintosh HD» tiene 994,7 GB en total y 782,3 GB usados y ningún análisis guardado
- **THEN** su tarjeta muestra «79 %», «782 GB / 995 GB», una barra al 79 %, «212 GB libres», «Sin analizar» y el botón «Analizar»

#### Scenario: Unidad con análisis guardado
- **WHEN** «Macintosh HD» tiene un análisis completo guardado que terminó hace 2 días
- **THEN** su tarjeta muestra «Analizado hace 2 días», el botón «Analizar» y el botón secundario «Ver último análisis»

#### Scenario: Análisis guardado parcial
- **WHEN** el análisis guardado de `C:` es parcial y terminó hace 3 h
- **THEN** su tarjeta muestra «Analizado hace 3 h (parcial)» y «Ver último análisis»

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés y «Macintosh HD» tiene un análisis guardado de hace 2 días
- **THEN** su tarjeta muestra «Scanned 2 days ago» y «View last scan»

### Requirement: Formato de tamaños
Los tamaños SHALL mostrarse en unidades decimales (1 GB = 10⁹ bytes) con un decimal por debajo de 100 y sin decimales desde 100, pasando a TB desde 1.000 GB, con el formato numérico del idioma de la interfaz.

#### Scenario: Tamaños en español
- **WHEN** se formatean 44,5 · 476,3 · 1.000,2 y 3.998 GB en español
- **THEN** se muestran como «44,5 GB», «476 GB», «1,0 TB» y «4,0 TB»

#### Scenario: Tamaños en inglés
- **WHEN** se formatea 44,5 GB en inglés
- **THEN** se muestra como «44.5 GB»

#### Scenario: Unidades pequeñas
- **WHEN** se formatea una unidad de 512 MB
- **THEN** se muestra como «512 MB»

### Requirement: Estado de carga
Mientras se obtiene la lista por primera vez, la pantalla SHALL mostrar tarjetas esqueleto con la forma de las tarjetas reales y anunciar que está cargando.

#### Scenario: Primera carga
- **WHEN** el usuario abre la app y la lista de unidades aún no ha llegado
- **THEN** se muestran tarjetas esqueleto, la región de unidades está marcada como ocupada (`aria-busy`) y no hay botones «Analizar»

### Requirement: Error al listar
Si no se puede obtener la lista de unidades, o el sistema no informa de ninguna, la pantalla SHALL mostrar un mensaje de error con el motivo y una acción «Reintentar».

#### Scenario: Fallo al enumerar
- **WHEN** la consulta de unidades falla
- **THEN** la pantalla muestra «No se pudieron leer las unidades» con el motivo y el botón «Reintentar», y el error se anuncia como alerta

#### Scenario: Reintentar con éxito
- **WHEN** el usuario pulsa «Reintentar» y la consulta tiene éxito
- **THEN** se muestran las tarjetas de las unidades

### Requirement: Analizar una unidad
El botón «Analizar» de una tarjeta SHALL llevar a la pantalla de análisis de esa unidad, desde la que se puede volver a Unidades.

#### Scenario: Pulsar «Analizar»
- **WHEN** el usuario pulsa «Analizar» en la tarjeta de «Samsung T7»
- **THEN** la app navega a la pantalla de análisis de «Samsung T7» y desde ella «Volver a Unidades» regresa a la lista

### Requirement: Pantalla Unidades accesible
La pantalla SHALL poder usarse solo con el teclado y con lector de pantalla: las tarjetas forman una lista, cada barra tiene un resumen textual y el orden de Tab sigue el orden visual.

#### Scenario: Recorrer con Tab
- **WHEN** el usuario recorre la pantalla con Tab
- **THEN** el foco pasa por los botones «Analizar» en el orden de las tarjetas, con el anillo de foco visible

#### Scenario: Resumen de la barra
- **WHEN** un lector de pantalla llega a la barra de «Macintosh HD»
- **THEN** anuncia «79 % usado: 782 GB de 995 GB, 212 GB libres»

#### Scenario: Botón con contexto
- **WHEN** un lector de pantalla llega al botón «Analizar» de «Samsung T7»
- **THEN** lo anuncia como «Analizar Samsung T7»

### Requirement: Solo lectura y sin red
Listar unidades MUST NOT modificar nada en las unidades ni enviar datos fuera del equipo (RNF-6).

#### Scenario: Listar unidades de red
- **WHEN** se lista una unidad de red montada
- **THEN** solo se consulta su espacio a través del sistema operativo, sin escribir en ella ni abrir conexiones propias

### Requirement: Ver último análisis
El botón «Ver último análisis» SHALL abrir el análisis guardado de esa unidad en el Explorador, sin pasar por la pantalla Analizando. Mientras se abre, el botón MUST mostrarse ocupado y los botones de las demás tarjetas MUST NOT abrir otro. Si no se puede abrir, la pantalla MUST quedarse en Unidades con un aviso de error en el idioma activo y actualizar el estado de la tarjeta.

#### Scenario: Abrir el último análisis
- **WHEN** el usuario pulsa «Ver último análisis» en la tarjeta de «Macintosh HD»
- **THEN** la app abre el Explorador de ese análisis con el foco en la raíz y la cabecera «Analizado hace 2 días»

#### Scenario: Análisis dañado
- **WHEN** el análisis guardado de `C:` está dañado y el usuario pulsa «Ver último análisis»
- **THEN** se queda en Unidades, aparece un aviso de que no se pudo abrir el último análisis y la tarjeta de `C:` pasa a «Sin analizar» sin el botón

#### Scenario: Con teclado
- **WHEN** el usuario llega con Tab a «Ver último análisis» y pulsa Intro
- **THEN** se abre el análisis igual que con el ratón, y el lector de pantalla anuncia el botón con el nombre de la unidad
