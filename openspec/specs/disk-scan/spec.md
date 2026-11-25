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
Una carpeta que no se puede leer SHALL quedar en el árbol marcada como sin permiso, con lo que se haya podido contar de ella, y el análisis MUST continuar con el resto (RF-SCN-7). El resultado MUST incluir la lista de rutas sin permiso.

#### Scenario: Carpeta protegida por la privacidad de macOS
- **WHEN** en macOS se analiza la carpeta personal sin «Acceso total al disco» y `~/Library/Mail` no se puede leer
- **THEN** el análisis termina, `Mail` aparece marcada como sin permiso con total 0 y su ruta está en la lista de carpetas sin permiso

#### Scenario: Carpeta del sistema en Windows
- **WHEN** en Windows 11 se analiza `C:\` sin permisos de administrador y `C:\System Volume Information` deniega el acceso
- **THEN** el análisis termina, esa carpeta aparece marcada como sin permiso y su ruta está en la lista

#### Scenario: Fichero que desaparece durante el análisis
- **WHEN** un fichero o una carpeta se borra mientras se está analizando su carpeta
- **THEN** se omite sin error y el análisis continúa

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
Mientras analiza, el motor SHALL informar periódicamente, como máximo 10 veces por segundo, de los bytes en disco contados, los ficheros y carpetas recorridos y la ruta que está leyendo, y una última vez al terminar (base de RF-SCN-2).

#### Scenario: Análisis largo
- **WHEN** un análisis dura 3 s
- **THEN** se reciben como mucho 31 avisos de avance, con bytes y contadores que nunca disminuyen
- **AND** el último aviso coincide con los totales del árbol resultante

### Requirement: Cancelar el análisis
El análisis SHALL poder cancelarse en cualquier momento; al cancelarlo MUST terminar en menos de 1 s y devolver el árbol parcial, marcado como incompleto, con lo contado hasta entonces y con las mismas invariantes de totales (base de RF-SCN-4).

#### Scenario: Cancelar a mitad
- **WHEN** se cancela el análisis de `/` (macOS) o de `C:\` (Windows 11) a los 2 s
- **THEN** el análisis termina en menos de 1 s y devuelve un árbol marcado como incompleto
- **AND** para cada carpeta del árbol parcial se cumple total = ficheros sueltos + Σ total de sus hijos

### Requirement: Rendimiento y memoria
El análisis SHALL recorrer 1 M de ficheros en un SSD en menos de 30 s, tanto en macOS como en Windows 11 sin lectura de la MFT (RNF-1), y el árbol en memoria MUST ocupar menos de 600 MB con 5 M de nodos (RNF-3).

#### Scenario: Árbol sintético de 1 M de ficheros
- **WHEN** se ejecuta el benchmark de análisis sobre un árbol temporal de 1 M de ficheros en el SSD interno del MacBook y de pc-juegos
- **THEN** el análisis tarda menos de 30 s en cada máquina

#### Scenario: Memoria con 5 M de nodos
- **WHEN** se construye en memoria un árbol de 5 M de nodos con nombres de longitud realista
- **THEN** la memoria que ocupa el árbol es menor de 600 MB
