# protected-paths Specification

## Purpose

Define qué rutas no se pueden borrar nunca desde Barrendero en macOS y en Windows 11, cómo se reconocen aunque se escriban de otra forma y la guarda del backend que lo comprueba antes de cualquier borrado, para que la interfaz pueda mostrar el candado y el borrado no pueda saltárselo.

## Requirements

### Requirement: Rutas protegidas en macOS
En macOS, el sistema SHALL proteger, con todo lo que contienen, `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin` y `/dev`; y solo la carpeta en sí, `/Applications`, `/Volumes`, `/Users` y cada carpeta directa de `/Users`, la carpeta personal y sus carpetas estándar (Escritorio, Documentos, Descargas, Imágenes, Música, Películas, Público y `~/Library`) (RF-PRT-1).

#### Scenario: Carpeta del sistema y su contenido
- **WHEN** se comprueban `/System` y `/System/Library/Caches`
- **THEN** las dos están protegidas

#### Scenario: Carpeta estándar en sí
- **WHEN** se comprueban `/Users/ana/Library` y `/Users/ana/Library/Caches`, con `/Users/ana` como carpeta personal
- **THEN** la primera está protegida y la segunda no

#### Scenario: Aplicación instalada
- **WHEN** se comprueban `/Applications` y `/Applications/Xcode.app`
- **THEN** la primera está protegida y la segunda no

### Requirement: Rutas protegidas en Windows 11
En Windows 11, el sistema SHALL proteger, con todo lo que contienen, la carpeta de Windows, `Program Files`, `Program Files (x86)` y `ProgramData` de la unidad del sistema; y solo la carpeta en sí, `Users` y cada carpeta directa suya, la carpeta personal, sus carpetas estándar (Escritorio, Documentos, Descargas, Imágenes, Música, Vídeos) y `AppData` con `Local`, `LocalLow` y `Roaming` (RF-PRT-1).

#### Scenario: Carpeta de Windows y su contenido
- **WHEN** se comprueban `C:\Windows` y `C:\Windows\WinSxS`
- **THEN** las dos están protegidas

#### Scenario: Caché dentro de AppData
- **WHEN** se comprueban `C:\Users\ana\AppData\Local` y `C:\Users\ana\AppData\Local\Temp`, con `C:\Users\ana` como carpeta personal
- **THEN** la primera está protegida y la segunda no

#### Scenario: Carpetas estándar movidas a OneDrive
- **WHEN** el Escritorio del usuario está en `C:\Users\ana\OneDrive\Escritorio`
- **THEN** esa carpeta está protegida, igual que `C:\Users\ana\Desktop`

### Requirement: Raíz y carpetas de sistema de cada unidad
En cualquier unidad, el sistema SHALL proteger su raíz y, con todo lo que contienen, las carpetas que el SO guarda en cada volumen (en macOS `.Spotlight-V100`, `.fseventsd`, `.DocumentRevisions-V100` y `.Trashes`; en Windows `System Volume Information` y `$Recycle.Bin`), y en Windows los ficheros `pagefile.sys`, `hiberfil.sys` y `swapfile.sys` de la raíz (RF-PRT-1).

#### Scenario: Raíz de una unidad externa
- **WHEN** se comprueba `/Volumes/T7`, la raíz analizada
- **THEN** está protegida

#### Scenario: Fichero de paginación
- **WHEN** se comprueba `C:\pagefile.sys`
- **THEN** está protegido

#### Scenario: Papelera de reciclaje de otra unidad
- **WHEN** se comprueba `D:\$Recycle.Bin\S-1-5-21`
- **THEN** está protegida

### Requirement: La carpeta de la app
El sistema SHALL proteger, con todo lo que contiene, la carpeta desde la que se ejecuta Barrendero (el paquete `.app` en macOS, la carpeta del ejecutable en Windows).

#### Scenario: App instalada en macOS
- **WHEN** Barrendero se ejecuta desde `/Applications/Barrendero.app` y se comprueba `/Applications/Barrendero.app/Contents`
- **THEN** está protegida

### Requirement: Antepasados de una ruta protegida
Toda carpeta que contenga una ruta protegida SHALL estar protegida también, porque borrarla borraría la protegida.

#### Scenario: Carpeta de usuarios
- **WHEN** se comprueba `/Users`, que contiene la carpeta personal `/Users/ana`
- **THEN** está protegida

#### Scenario: Carpeta sin nada protegido dentro
- **WHEN** se comprueba `/Users/ana/Developer`, que no contiene ninguna ruta protegida
- **THEN** no está protegida

### Requirement: Rutas escritas de otra forma
La comprobación SHALL dar el mismo resultado para todas las formas de escribir una misma ruta: mayúsculas y minúsculas, separadores `/` o `\` en Windows, separador final, `.` y `..`, nombres con tildes en composición NFC o NFD, el prefijo `\\?\` de Windows, el firmlink `/System/Volumes/Data` y los alias `/etc`, `/var` y `/tmp` de macOS.

#### Scenario: Mayúsculas y separadores en Windows
- **WHEN** se comprueba `c:/WINDOWS/system32/`
- **THEN** está protegida, como `C:\Windows\System32`

#### Scenario: Volver atrás con «..»
- **WHEN** se comprueba `/Users/ana/Developer/../../ana`
- **THEN** está protegida, como `/Users/ana`

#### Scenario: Volumen de datos de macOS
- **WHEN** se comprueban `/System/Volumes/Data/Users/ana/Developer` y `/System/Volumes/Data/Users/ana`
- **THEN** la primera no está protegida y la segunda sí, igual que `/Users/ana/Developer` y `/Users/ana`

#### Scenario: Alias de macOS
- **WHEN** se comprueba `/var/folders`
- **THEN** está protegida, como `/private/var/folders`

### Requirement: Guarda del backend antes de borrar
Antes de borrar cualquier ruta, el backend SHALL comprobarla con estas reglas, sin fiarse de la interfaz, y rechazar el borrado de una ruta protegida con un código que indique el motivo (RF-PRT-2). MUST comprobar también la ruta real en el disco (la de su carpeta y, si la ruta no es un enlace, la suya entera) y rechazar si cualquiera está protegida, sin seguir nunca un enlace que se vaya a borrar.

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** se pide borrar `C:\Program Files\Steam` aunque la interfaz no lo hubiera permitido
- **THEN** el backend lo rechaza indicando que está protegida y no toca el disco

#### Scenario: Ruta protegida a través de un enlace
- **WHEN** una carpeta del usuario es un enlace simbólico a una carpeta protegida y se pide borrar algo dentro a través del enlace
- **THEN** el backend lo rechaza, porque la ruta real está protegida

#### Scenario: Nombre corto 8.3 en Windows
- **WHEN** se pide borrar `C:\PROGRA~1`, el nombre corto de `C:\Program Files`
- **THEN** el backend lo rechaza, porque su ruta real está protegida

#### Scenario: El enlace en sí
- **WHEN** se pide borrar un enlace simbólico del usuario que apunta a una carpeta protegida
- **THEN** el backend no lo rechaza por la protección, porque borrar el enlace no toca su destino

#### Scenario: Ruta no protegida
- **WHEN** se pide comprobar `/Users/ana/Library/Developer/Xcode/DerivedData`
- **THEN** el backend la acepta

### Requirement: Marca de protegida en el árbol analizado
Cada nodo del árbol analizado SHALL saber si está protegido con el mismo resultado que la comprobación de su ruta completa, y consultarlo MUST NOT frenar las vistas del Explorador por debajo de su objetivo (RNF-2).

#### Scenario: Mismo resultado por nodo y por ruta
- **WHEN** se compara, en árboles de prueba de macOS y de Windows, la marca de cada nodo con la comprobación de su ruta
- **THEN** coinciden en todos los nodos

#### Scenario: Vista de un árbol enorme
- **WHEN** se pide una vista de un árbol de 5 M de nodos con la marca de protegida
- **THEN** la vista sigue calculándose en menos de 16 ms

### Requirement: Reglas de los dos sistemas en cualquier máquina
Las reglas de macOS y de Windows SHALL poder comprobarse en cualquiera de las dos máquinas, de modo que las pruebas cubran los dos sistemas sin depender del SO en que se ejecutan.

#### Scenario: Reglas de Windows en el Mac
- **WHEN** las pruebas se ejecutan en el MacBook con las reglas de Windows
- **THEN** `C:\Windows` está protegida y `C:\Users\ana\Downloads\juego.iso` no

### Requirement: Comprobación desde la CLI
La CLI de depuración SHALL decir, para cada ruta que se le pase, si está protegida y por qué regla (carpeta en sí, carpeta con su contenido, antepasada de una protegida), con las reglas del SO en que se ejecuta.

#### Scenario: Comprobar a mano
- **WHEN** se ejecuta la comprobación de la CLI con `/System/Library` y `~/Downloads/foo`
- **THEN** indica que la primera está protegida por estar dentro de `/System` y que la segunda no está protegida
