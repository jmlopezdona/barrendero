## MODIFIED Requirements

### Requirement: Sugerencias del análisis abierto
El sistema SHALL ofrecer las sugerencias del análisis abierto evaluando las reglas sobre su árbol en memoria, sin volver a analizar el disco. Cada sugerencia SHALL dar el código de su regla, su grupo, su seguridad, los nodos que se borrarían, sus bytes en total, lo que la regla ha dejado fuera (ver «Lo que una regla deja fuera») y la generación del árbol con la que se calculó.

#### Scenario: Carpeta de una ruta concreta
- **GIVEN** un análisis de «Macintosh HD» en el que `~/Library/Developer/Xcode/DerivedData` ocupa 41,2 GB
- **WHEN** la UI pide las sugerencias
- **THEN** hay una sugerencia `xcode-derived-data` del grupo `dev`, segura, con los 41,2 GB, los nodos que se borrarían y nada excluido

#### Scenario: Análisis cerrado o sustituido
- **WHEN** se piden las sugerencias de un análisis que se cerró, sigue en curso o fue sustituido
- **THEN** la petición se rechaza con el código `scanNotOpen`

#### Scenario: Ninguna sugerencia
- **WHEN** ninguna regla encuentra nada en el análisis (p. ej. un disco externo solo con fotos)
- **THEN** la lista de sugerencias está vacía, sin error

### Requirement: Nunca sugerir lo protegido
El sistema SHALL NOT incluir entre los nodos de una sugerencia una carpeta protegida (RF-PRT-1), ni una que esté dentro de una protegida, ni una carpeta sin permiso. Lo que deja fuera por esos motivos SHALL contarse en la sugerencia de su regla. Si al quitarlas una regla se queda sin nodos, su sugerencia SHALL aparecer sin nodos solo para decir lo excluido (ver «Regla sin nada que borrar»), y SHALL NOT aparecer si tampoco ha excluido nada.

#### Scenario: Regla sobre una ruta protegida
- **GIVEN** `C:\Windows\SoftwareDistribution\Download`, de la regla `windows-update`, dentro de `C:\Windows`, protegida con todo lo que contiene, de 7,2 GB
- **WHEN** se piden las sugerencias en Windows 11
- **THEN** la sugerencia `windows-update` no tiene nodos ni bytes, y dice que excluye 1 carpeta protegida de 7,2 GB

#### Scenario: Contenido con una carpeta protegida
- **GIVEN** una regla que propone el contenido de una carpeta, una de cuyas subcarpetas está protegida
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia incluye las demás entradas y no la protegida, sus bytes no la cuentan y dice que excluye 1 carpeta protegida con su tamaño

#### Scenario: Borrar sigue pasando por la guarda
- **WHEN** la UI pide borrar los nodos de una sugerencia
- **THEN** el borrado pasa por las mismas comprobaciones que cualquier otro, incluida la guarda de rutas protegidas en el backend (RF-PRT-2)

## ADDED Requirements

### Requirement: Lo que una regla deja fuera
Cada sugerencia SHALL decir cuántas carpetas ha dejado fuera su regla por no poder leerlas y cuántas por estar protegidas, con los bytes de estas, tanto la carpeta que encuentra como, con una regla de contenido, cada entrada. Lo que ya excluyó otra regla SHALL NOT contarse dos veces. Una carpeta protegida y sin permiso SHALL contarse como protegida. Lo que no se ve dentro de una carpeta sin permiso, lo que no pasa una condición en el disco y los nombres con pérdida SHALL NOT contarse.

#### Scenario: Cachés sin «Acceso total al disco» en macOS
- **GIVEN** `~/Library/Caches` con 12 carpetas que el análisis no pudo leer y el resto legible, sin «Acceso total al disco»
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-caches` propone las entradas legibles y dice que excluye 12 carpetas sin permiso, sin bytes

#### Scenario: Sin permiso en Windows sin elevar
- **GIVEN** `%LOCALAPPDATA%\Temp` con 3 carpetas sin permiso de lectura en Windows 11 sin elevar
- **WHEN** se piden las sugerencias
- **THEN** la sugerencia `user-temp` dice que excluye 3 carpetas sin permiso

#### Scenario: La misma carpeta en dos reglas
- **GIVEN** `~/Library/Caches/Homebrew` sin permiso, que nombra `homebrew-cache` y que también es una entrada del contenido de `user-caches`
- **WHEN** se piden las sugerencias
- **THEN** solo `homebrew-cache` cuenta esa carpeta como excluida

#### Scenario: Un proyecto activo no es una exclusión
- **WHEN** un `node_modules` legible no se sugiere porque se modificó hace 3 días
- **THEN** no cuenta como excluido

#### Scenario: Reglas con condiciones en el disco
- **GIVEN** un `node_modules` sin permiso de lectura, de la regla `node-modules`, que exige `package.json` al lado y 60 días sin cambios
- **WHEN** se piden las sugerencias
- **THEN** no cuenta como excluido, porque no se puede saber si habría cumplido las condiciones

### Requirement: Regla sin nada que borrar
Una regla que solo encuentra carpetas excluidas SHALL dar una sugerencia sin nodos y sin bytes, con lo excluido y la carpeta común de lo que encontró, si ha excluido alguna carpeta sin permiso o carpetas protegidas que lleguen a su tamaño mínimo. Esa sugerencia SHALL ir detrás de las que tienen algo que borrar.

#### Scenario: Cachés enteras sin leer
- **GIVEN** `~/Library/Caches` entera sin permiso de lectura
- **WHEN** se piden las sugerencias
- **THEN** hay una sugerencia `user-caches` sin nodos, con 0 bytes, `~/Library/Caches` como carpeta y 1 carpeta sin permiso excluida

#### Scenario: Protegida pequeña
- **WHEN** una regla solo encuentra una carpeta protegida de 3 MB, por debajo de su mínimo de 50 MB
- **THEN** no hay sugerencia de esa regla

### Requirement: Lo excluido en la pantalla Sugerencias
La pantalla Sugerencias SHALL mostrar en cada tarjeta lo que su regla ha dejado fuera y, si es por falta de permiso, «Ver los avisos del análisis», que abre el diálogo de avisos del Explorador (RF-PER-1, RF-PER-2). Una sugerencia sin nodos SHALL mostrarse en su grupo como tarjeta sin casilla que dice por qué no se puede sugerir; no se puede seleccionar ni cuenta en el total ni en «N de M sugerencias».

#### Scenario: Tarjeta con carpetas sin permiso en macOS
- **GIVEN** la sugerencia `user-caches` con 29,4 GB y 12 carpetas sin permiso excluidas, sin «Acceso total al disco»
- **WHEN** se abre Sugerencias
- **THEN** la tarjeta dice «Sin contar 12 carpetas sin permiso» y «Ver los avisos del análisis» abre el diálogo de avisos con «Abrir Ajustes del Sistema»

#### Scenario: Windows 11 sin elevar
- **GIVEN** `user-temp` con 3 carpetas sin permiso excluidas en Windows 11 sin elevar
- **WHEN** el usuario pulsa «Ver los avisos del análisis»
- **THEN** se abre el diálogo de avisos con «Ejecutar como administrador»

#### Scenario: Tarjeta de una regla sin nada que borrar
- **GIVEN** una sugerencia `user-caches` sin nodos y con 1 carpeta sin permiso excluida
- **WHEN** se abre Sugerencias
- **THEN** su tarjeta aparece en «Cachés» sin casilla, dice que no se ha podido leer y ofrece «Ver los avisos del análisis»; «Solo las seguras» no la selecciona y el resumen no la cuenta

#### Scenario: Lo protegido no ofrece permisos
- **WHEN** una tarjeta solo tiene carpetas protegidas excluidas
- **THEN** dice cuántas y su tamaño, sin «Ver los avisos del análisis»

#### Scenario: Windows Update en Windows 11
- **GIVEN** la sugerencia `windows-update` sin nodos, con 1 carpeta protegida de 7,2 GB
- **WHEN** se abre Sugerencias
- **THEN** su tarjeta aparece en «Sistema y apps» sin casilla, dice «Protegida: no se puede borrar · 7,2 GB», explica que Windows la vacía solo y dónde probar a limpiarla, y no ofrece «Ver los avisos del análisis»

#### Scenario: Nada excluido no se puede borrar
- **GIVEN** una sugerencia con carpetas excluidas
- **WHEN** el usuario la selecciona y confirma el borrado
- **THEN** solo se piden borrar sus nodos; ninguna carpeta excluida llega a `delete_nodes`
