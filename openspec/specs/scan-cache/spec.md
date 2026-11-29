# scan-cache Specification

## Purpose
Guardar en el equipo el último análisis de cada unidad para abrirlo al instante sin volver a recorrer el disco, mostrar su antigüedad y mantenerlo al día con lo que se borra desde Barrendero (RF-CCH-1, RF-CCH-2, RF-DRV-5).

## Requirements

### Requirement: Guardar el análisis al terminar
Al terminar un análisis, completo o parado con «Explorar resultados parciales», el sistema SHALL guardarlo como el último análisis de su unidad, sustituyendo al anterior, con la fecha en que terminó y si es completo o parcial (RF-CCH-1). Un análisis que falla, se descarta al cerrarlo mientras corre o pierde su unidad MUST NOT sustituir al guardado.

#### Scenario: Análisis completo
- **WHEN** termina el análisis de «Macintosh HD»
- **THEN** queda guardado como el último análisis de «Macintosh HD», completo, con la hora en que terminó

#### Scenario: Análisis parcial
- **WHEN** el usuario cancela el análisis de `C:` y pulsa «Explorar resultados parciales»
- **THEN** el análisis parcial sustituye al guardado de `C:` y queda marcado como parcial

#### Scenario: Unidad desmontada a mitad
- **WHEN** «Samsung T7» tiene un análisis guardado y se desmonta durante un nuevo análisis
- **THEN** el análisis guardado de «Samsung T7» sigue siendo el anterior

### Requirement: Mantener el análisis guardado al día tras borrar
Cada vez que el árbol del análisis abierto cambia por un borrado, un deshacer, un vaciado de la Papelera o el reanálisis de una carpeta, el sistema SHALL volver a guardarlo en segundo plano, sin reanalizar el resto del disco, conservando la fecha del análisis y con el espacio usado esperado al día. Varios cambios seguidos MAY guardarse una sola vez con el estado final.

#### Scenario: Reabrir tras borrar
- **WHEN** el usuario mueve a la Papelera `~/Library/Developer/Xcode/DerivedData` (41,2 GB), cierra la app y abre el último análisis de «Macintosh HD»
- **THEN** `DerivedData` no aparece y `Developer`, `Library` y la raíz tienen 41,2 GB menos

#### Scenario: Deshacer
- **WHEN** el usuario deshace ese borrado y después reabre el último análisis
- **THEN** `DerivedData` vuelve a aparecer con 41,2 GB

#### Scenario: La fecha no cambia
- **WHEN** se borra desde un análisis que terminó hace 2 días
- **THEN** el análisis guardado sigue indicando que se hizo hace 2 días

#### Scenario: Reabrir tras volver a analizar una carpeta
- **WHEN** el usuario vuelve a analizar `~/proyectos/web`, que pasa de 2,1 GB a 300 MB, cierra la app y abre el último análisis
- **THEN** `web` tiene 300 MB, sus antepasados tienen 1,8 GB menos, el análisis sigue indicando su fecha original y el usado esperado guardado es 1,8 GB menor

### Requirement: Guardar sin bloquear ni perder el anterior
Guardar un análisis SHALL hacerse sin bloquear la navegación del Explorador más de 1 s con un árbol de 5 millones de nodos. Si guardar falla (disco lleno, sin permiso, la app se cierra a mitad), el análisis guardado anterior MUST quedar intacto y la app MUST seguir funcionando sin avisar de error.

#### Scenario: Disco de datos lleno
- **WHEN** no queda espacio para escribir el análisis nuevo de `C:`
- **THEN** el análisis guardado anterior de `C:` se puede seguir abriendo y el Explorador del análisis nuevo funciona igual

#### Scenario: La app se cierra mientras guarda
- **WHEN** la app se cierra a mitad de guardar un análisis
- **THEN** al volver a abrirla, la unidad ofrece el análisis guardado anterior o el nuevo completo, nunca uno a medias

### Requirement: Identificar la unidad por su volumen
Cada análisis guardado SHALL asociarse al identificador del volumen que da el sistema operativo (el UUID del volumen en macOS, el GUID del volumen en Windows 11), de modo que la misma unidad montada en otro sitio encuentre su análisis y otra unidad montada en el mismo sitio no lo reciba. Una unidad sin identificador de volumen (de red) MUST asociarse a su punto de montaje.

#### Scenario: Disco externo con otra letra en Windows
- **WHEN** un USB analizado como `E:` se conecta otro día como `F:`
- **THEN** la tarjeta de `F:` ofrece el último análisis de ese USB

#### Scenario: Otro disco con el mismo nombre en macOS
- **WHEN** se analizó un disco montado en `/Volumes/Untitled` y después se conecta otro disco distinto que también se monta en `/Volumes/Untitled`
- **THEN** la tarjeta del segundo disco no ofrece «Ver último análisis»

#### Scenario: Unidad de red
- **WHEN** se analizó la unidad SMB montada en `/Volumes/Backups`, que no informa de UUID
- **THEN** su análisis se ofrece mientras haya una unidad montada en `/Volumes/Backups`

### Requirement: Listar los análisis guardados
El sistema SHALL devolver, para cada unidad montada que tenga un análisis guardado, su identificador de unidad, cuándo terminó el análisis y si es completo o parcial, sin leer el árbol entero ni tocar la unidad. Los análisis de unidades no montadas MUST NOT aparecer.

#### Scenario: Una unidad analizada
- **WHEN** solo «Macintosh HD» tiene un análisis guardado, de hace 2 días y completo
- **THEN** la lista contiene una entrada para «Macintosh HD» con esa fecha y completo

#### Scenario: Unidad desconectada
- **WHEN** «Samsung T7» tiene un análisis guardado pero no está conectado
- **THEN** la lista no contiene «Samsung T7»

### Requirement: Abrir el último análisis
Para una unidad montada con análisis guardado, el sistema SHALL abrirlo como el análisis abierto, sustituyendo al que hubiera, sin recorrer el disco, con el tipo de cada carpeta y las rutas protegidas calculadas con las reglas actuales. Se MUST rechazar sin cambiar el análisis abierto, con un código que la interfaz traduce, si no hay análisis guardado, la unidad no está montada o hay un análisis en curso.

#### Scenario: Abrir
- **WHEN** se abre el último análisis de «Macintosh HD»
- **THEN** el resumen, las vistas y los hijos son los del análisis guardado, y `/System` aparece protegida

#### Scenario: Con un análisis en curso
- **WHEN** se pide abrir el último análisis de `D:` mientras se analiza `C:`
- **THEN** se rechaza con «análisis en curso» y el análisis de `C:` sigue

#### Scenario: Sin análisis guardado
- **WHEN** se pide abrir el último análisis de una unidad que no tiene ninguno
- **THEN** se rechaza con «sin análisis guardado»

### Requirement: Fichero dañado o de otra versión
Antes de usar un análisis guardado, el sistema SHALL comprobar que su formato es la versión actual o la anterior (que se abre sin usado esperado) y que el árbol es coherente. Un fichero de otra versión MUST tratarse como si no hubiera análisis guardado; uno dañado MUST rechazarse con el código «dañado», borrarse y dejar la unidad como sin analizar, sin cerrar ni bloquear la app.

#### Scenario: Fichero truncado
- **WHEN** el análisis guardado de `C:` está truncado y el usuario pulsa «Ver último análisis»
- **THEN** la app muestra un aviso de que no se pudo abrir, la tarjeta de `C:` pasa a «Sin analizar» y el resto de la app sigue funcionando

#### Scenario: Formato antiguo
- **WHEN** Barrendero encuentra un análisis guardado con una versión del formato que no entiende
- **THEN** la unidad aparece como «Sin analizar» y analizarla de nuevo sustituye ese fichero

#### Scenario: Análisis guardado antes de apuntar el usado esperado
- **WHEN** el usuario abre un análisis de «Macintosh HD» guardado con la versión anterior del formato
- **THEN** se abre con su árbol y su fecha, sin aviso de desfase, y el siguiente guardado lo escribe con la versión actual

### Requirement: Tamaño declarado de un análisis guardado
Un análisis guardado que declara un tamaño descomprimido mayor que el que puede ocupar su número de nodos MUST tratarse como dañado antes de descomprimirlo, sin reservar esa memoria.

#### Scenario: Tamaño declarado desproporcionado
- **WHEN** un análisis guardado de 10 nodos declara un cuerpo descomprimido de 8 GB
- **THEN** se rechaza como dañado sin descomprimirlo, la unidad pasa a «Sin analizar» y el uso de memoria de la app no crece

### Requirement: Abrir al instante
Abrir un análisis guardado de 5 millones de nodos SHALL tardar menos de 3 s en el MacBook y en el PC con Windows 11 de referencia, mucho menos que volver a analizar la unidad (RF-CCH-1).

#### Scenario: Árbol enorme
- **WHEN** se abre un análisis guardado de 5 millones de nodos en cualquiera de las dos máquinas de referencia
- **THEN** su resumen y su primera vista están disponibles en menos de 3 s

### Requirement: Análisis guardados solo en el equipo
Los análisis guardados SHALL escribirse solo en el directorio de datos de la app del usuario (`~/Library/Application Support/com.barrendero.desktop` en macOS, `%APPDATA%\com.barrendero.desktop` en Windows 11) y MUST NOT enviarse fuera del equipo (RNF-6). Guardar o abrir un análisis MUST NOT modificar nada en la unidad analizada.

#### Scenario: Sin red
- **WHEN** se guarda o se abre un análisis
- **THEN** no se hace ninguna conexión de red y solo cambia el directorio de datos de la app

### Requirement: Borrar desde un análisis guardado
Un borrado desde un análisis reabierto SHALL pasar por las mismas comprobaciones que desde uno recién hecho: confirmación explícita, guarda de rutas protegidas en el backend y detección de lo que cambió o ya no está en el disco.

#### Scenario: Ruta protegida en un análisis reabierto
- **WHEN** desde un análisis reabierto llega al backend una petición de borrar `/System/Library`
- **THEN** el backend la rechaza entera como protegida sin tocar nada

#### Scenario: Carpeta borrada fuera de la app
- **WHEN** una carpeta del análisis guardado se borró con Finder antes de reabrirlo y el usuario la borra desde Barrendero
- **THEN** el resultado la indica como «ya no estaba» y se resta del árbol sin reanalizar

### Requirement: Espacio usado esperado en el análisis guardado
El análisis guardado SHALL llevar el espacio usado esperado de la unidad (RF-SYN-2), legible sin reconstruir el árbol, y abrirlo MUST devolverlo para comparar con el usado actual. Un análisis abierto desde un fichero de la versión anterior MUST quedarse sin usado esperado también en los guardados siguientes, salvo que se vuelva a analizar la unidad.

#### Scenario: Ida y vuelta
- **WHEN** se guarda un análisis de `C:` con un usado esperado de 300 GB y se vuelve a abrir
- **THEN** el análisis abierto tiene un usado esperado de 300 GB

#### Scenario: Formato anterior reescrito
- **WHEN** se borra desde un análisis abierto de la versión anterior del formato y se vuelve a guardar
- **THEN** el fichero nuevo es de la versión actual y sigue sin usado esperado, así que reabrirlo no avisa de desfase
