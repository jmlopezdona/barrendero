# cleanup-suggestions Specification

## Purpose
Encontrar en el análisis abierto, con reglas fijas guardadas como datos y sin IA, las carpetas que suelen acumular basura (cachés, temporales, artefactos de compilación), decir si se regeneran solas o conviene revisarlas, y dar los nodos que se borrarían con el flujo de borrado normal, sin sugerir nunca nada protegido.

## Requirements

### Requirement: Reglas como datos versionados
El sistema SHALL definir las reglas de sugerencias en un fichero de datos versionado e incluido en la app, no en el código. Cada regla SHALL tener un identificador único, el SO al que se aplica, un grupo (`dev`, `caches`, `system` o `downloads`) y una seguridad (`safe` o `review`), y SHALL NOT contener textos para el usuario.

#### Scenario: Reglas incluidas válidas
- **WHEN** se construye la app
- **THEN** las pruebas leen el fichero de reglas incluido y fallan si alguna regla está mal formada, repite un identificador, usa un grupo o una seguridad desconocidos o no tiene criterio de búsqueda

#### Scenario: Regla de otro sistema
- **WHEN** se evalúan las reglas en Windows 11
- **THEN** las reglas marcadas solo para macOS no se aplican, y al revés en macOS

### Requirement: Sugerencias del análisis abierto
El sistema SHALL ofrecer las sugerencias del análisis abierto evaluando las reglas sobre su árbol en memoria, sin volver a analizar el disco. Cada sugerencia SHALL dar el código de su regla, su grupo, su seguridad, los nodos que se borrarían, sus bytes en total y la generación del árbol con la que se calculó.

#### Scenario: Carpeta de una ruta concreta
- **GIVEN** un análisis de «Macintosh HD» en el que `~/Library/Developer/Xcode/DerivedData` ocupa 41,2 GB
- **WHEN** la UI pide las sugerencias
- **THEN** hay una sugerencia `xcode-derived-data` del grupo `dev`, segura, con los 41,2 GB y los nodos que se borrarían

#### Scenario: Análisis cerrado o sustituido
- **WHEN** se piden las sugerencias de un análisis que se cerró, sigue en curso o fue sustituido
- **THEN** la petición se rechaza con el código `scanNotOpen`

#### Scenario: Ninguna sugerencia
- **WHEN** ninguna regla encuentra nada en el análisis (p. ej. un disco externo solo con fotos)
- **THEN** la lista de sugerencias está vacía, sin error

### Requirement: Carpeta o su contenido
Una regla SHALL poder proponer borrar la carpeta encontrada o solo lo que contiene. Al proponer el contenido, los nodos de la sugerencia SHALL ser los hijos de esa carpeta, y la carpeta en sí SHALL NOT borrarse.

#### Scenario: Cachés de usuario
- **GIVEN** `~/Library/Caches` con 29,4 GB en macOS
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-caches` propone borrar las entradas de dentro de `~/Library/Caches`, no la carpeta

#### Scenario: Temporales de Windows
- **GIVEN** `%LOCALAPPDATA%\Temp` (`~\AppData\Local\Temp`) con 9,8 GB en Windows 11
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-temp` propone borrar su contenido, no la carpeta `Temp`

### Requirement: Coincidencias por nombre agrupadas
Una regla SHALL poder buscar carpetas con un nombre en cualquier lugar del análisis, o solo dentro de una carpeta. Todas sus coincidencias SHALL formar una sola sugerencia con el número de carpetas y su carpeta común más profunda, y SHALL NOT buscarse más coincidencias dentro de una carpeta que ya coincide.

#### Scenario: Varios node_modules
- **GIVEN** 23 carpetas `node_modules` que cumplen la regla en distintos proyectos bajo `~/Development`
- **WHEN** se piden las sugerencias
- **THEN** hay una sola sugerencia `node-modules` con las 23 carpetas, la suma de sus bytes y `~/Development` como carpeta común

#### Scenario: node_modules anidado
- **GIVEN** un `node_modules` que contiene otro `node_modules` dentro de un paquete
- **WHEN** se piden las sugerencias
- **THEN** solo cuenta el exterior, y sus bytes no se suman dos veces

### Requirement: Nunca sugerir lo protegido
El sistema SHALL NOT incluir en una sugerencia una carpeta protegida (RF-PRT-1), ni una que esté dentro de una protegida, ni una carpeta sin permiso. Si al quitarlas una sugerencia se queda sin nodos, SHALL NOT aparecer.

#### Scenario: Regla sobre una ruta protegida
- **GIVEN** una regla que nombra `C:\Windows\SoftwareDistribution\Download`, dentro de `C:\Windows`, protegida con todo lo que contiene
- **WHEN** se piden las sugerencias en Windows 11
- **THEN** no hay ninguna sugerencia de esa regla

#### Scenario: Contenido con una carpeta protegida
- **GIVEN** una regla que propone el contenido de una carpeta, una de cuyas subcarpetas está protegida
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia incluye las demás entradas y no la protegida, y sus bytes no la cuentan

#### Scenario: Borrar sigue pasando por la guarda
- **WHEN** la UI pide borrar los nodos de una sugerencia
- **THEN** el borrado pasa por las mismas comprobaciones que cualquier otro, incluida la guarda de rutas protegidas en el backend (RF-PRT-2)

### Requirement: Condiciones comprobadas en el disco
Una regla SHALL poder exigir que junto a la carpeta exista un fichero (p. ej. `package.json`) o que no se haya modificado en un mínimo de días, contando la carpeta y lo que contiene directamente. Solo los candidatos de esas reglas SHALL comprobarse en el disco, con un tiempo límite, y un candidato que no se pueda comprobar SHALL NOT sugerirse.

#### Scenario: node_modules de un proyecto activo
- **GIVEN** la regla `node-modules` exige `package.json` al lado y 60 días sin cambios
- **WHEN** un `node_modules` se modificó hace 3 días
- **THEN** no forma parte de la sugerencia

#### Scenario: Carpeta con ese nombre que no es de npm
- **WHEN** una carpeta `node_modules` no tiene `package.json` al lado
- **THEN** no forma parte de la sugerencia

#### Scenario: Comprobación imposible
- **WHEN** un candidato ya no existe en el disco, no se puede leer o el tiempo límite se agota antes de comprobarlo
- **THEN** no se sugiere, y el resto de las sugerencias se devuelve igual

#### Scenario: Antigüedad en la sugerencia
- **WHEN** una sugerencia sale de una regla con antigüedad mínima
- **THEN** la sugerencia incluye esos días, para que la UI pueda explicar «ninguno modificado en los últimos 60 días»

### Requirement: Tamaño mínimo
Una sugerencia cuyo total no llegue al tamaño mínimo de su regla (50 MB si la regla no indica otro) SHALL NOT aparecer.

#### Scenario: Caché casi vacía
- **WHEN** la caché de npm ocupa 3 MB
- **THEN** no hay sugerencia de esa regla

### Requirement: Orden de las sugerencias
El sistema SHALL devolver las sugerencias de mayor a menor tamaño.

#### Scenario: Orden por bytes
- **GIVEN** sugerencias de 41,2 GB, 18,4 GB y 29,4 GB
- **WHEN** se piden las sugerencias
- **THEN** llegan en el orden 41,2 GB, 29,4 GB y 18,4 GB

### Requirement: Solo lectura y sin red
Calcular las sugerencias SHALL NOT modificar el disco ni el árbol, ni hacer llamadas de red (RNF-6).

#### Scenario: Pedir sugerencias no cambia nada
- **WHEN** se piden las sugerencias dos veces seguidas
- **THEN** la generación del árbol es la misma, el disco no ha cambiado y las dos respuestas coinciden

### Requirement: Sugerencias desde la CLI
La CLI de depuración SHALL mostrar, en solo lectura, las sugerencias del análisis de una carpeta con el mismo código que la app.

#### Scenario: barrendero-cli suggest
- **WHEN** se ejecuta `barrendero-cli suggest <ruta>`
- **THEN** analiza la ruta y muestra cada sugerencia con su regla, su seguridad, el número de carpetas, la carpeta común y los bytes, sin borrar nada
