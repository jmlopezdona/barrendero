## MODIFIED Requirements

### Requirement: La Papelera nunca borra definitivamente
En el modo «mover a la Papelera», el sistema MUST NOT borrar definitivamente ningún fichero. Si el volumen de un elemento no tiene Papelera (o la tiene desactivada), ese elemento SHALL fallar con el motivo «sin Papelera» sin tocarlo, y los demás elementos de la petición siguen su curso. En Windows 11, un elemento cuyo nombre termina en punto o en espacio SHALL fallar también con el motivo «sin Papelera» sin tocar nada.

#### Scenario: Unidad sin Papelera
- **WHEN** se pide mover a la Papelera un elemento de una unidad que no tiene Papelera (por ejemplo, un USB en Windows 11)
- **THEN** el elemento sigue en el disco y el informe lo da como fallido con el motivo «sin Papelera»

#### Scenario: El resto sigue
- **WHEN** en la misma petición hay un elemento sin Papelera y otro que sí la tiene
- **THEN** el segundo se mueve a la Papelera y el primero queda intacto

#### Scenario: Nombre acabado en punto en Windows 11
- **WHEN** en una carpeta temporal hay `cache.` y `cache` y se pide mover a la Papelera `cache.`
- **THEN** las dos siguen en el disco sin cambios y el informe da `cache.` como fallido con el motivo «sin Papelera»

### Requirement: Guarda justo antes de cada elemento
Además de la comprobación previa, el sistema SHALL volver a pasar la guarda de rutas protegidas sobre cada elemento justo antes de borrarlo y MUST NOT borrar uno que la guarda rechace. El sistema MUST comprobar, abriéndolo sin seguir enlaces, que el objeto está en la ubicación real que se comprobó en el plan; si no (una carpeta de encima es ahora un enlace o una *junction*), MUST NOT tocarlo y SHALL fallar con «ha cambiado». En el modo Papelera SHALL pasar a la Papelera esa ubicación real.

#### Scenario: Ruta convertida en enlace tras comprobar
- **WHEN** entre la comprobación previa y el borrado, la carpeta de un elemento se sustituye por un enlace a una carpeta protegida (simulado en una prueba)
- **THEN** ese elemento no se borra y el informe lo da como fallido por protegido

#### Scenario: Carpeta de encima convertida en enlace tras comprobar
- **WHEN** entre la comprobación previa y el borrado definitivo de `a/b/cache`, la carpeta `a/b` se sustituye por un enlace a otra carpeta temporal que también contiene `cache` (simulado en una prueba)
- **THEN** no se borra nada en ninguna de las dos carpetas y el informe da el elemento como fallido con el motivo «ha cambiado»

#### Scenario: Lo mismo en modo Papelera
- **WHEN** entre la comprobación previa y el movimiento a la Papelera, una carpeta de encima del elemento se sustituye por un enlace a otra carpeta temporal (simulado en una prueba)
- **THEN** nada se mueve a la Papelera y el informe da el elemento como fallido con el motivo «ha cambiado»

#### Scenario: Ruta protegida rechazada por el backend
- **WHEN** se pide borrar definitivamente un nodo cuya ruta real, una vez abierto, es una carpeta que las reglas de prueba protegen
- **THEN** el elemento no se borra y el informe lo da como fallido por protegido

### Requirement: Borrado definitivo sin salirse del elemento
Al eliminar definitivamente una carpeta, el sistema MUST NOT seguir enlaces simbólicos ni *junctions* (borra el enlace, no su destino), tampoco los que aparezcan mientras borra, y MUST NOT entrar en otro volumen montado dentro: lo deja intacto y lo informa como no borrado. En Windows 11, un fichero de solo lectura dentro de lo confirmado SHALL borrarse igualmente, y un nombre acabado en punto o en espacio SHALL borrarse sin confundirlo con otro parecido.

#### Scenario: Enlace a una carpeta de fuera
- **WHEN** se elimina definitivamente una carpeta temporal que contiene un enlace simbólico a otra carpeta temporal con ficheros
- **THEN** desaparecen la carpeta y el enlace, y la carpeta de destino conserva todos sus ficheros

#### Scenario: Junction en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal que contiene una *junction* a otra carpeta temporal
- **THEN** desaparece la *junction* y el destino queda intacto

#### Scenario: Subcarpeta convertida en enlace durante el borrado en macOS
- **WHEN** se elimina definitivamente una carpeta temporal y, después de listarla y antes de entrar en su subcarpeta `pkg`, `pkg` se sustituye por un enlace simbólico a otra carpeta temporal con ficheros (simulado en una prueba)
- **THEN** la carpeta de destino conserva todos sus ficheros, y el enlace se borra o queda informado como no borrado

#### Scenario: Subcarpeta convertida en junction durante el borrado en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal y, después de listarla y antes de entrar en su subcarpeta `pkg`, `pkg` se sustituye por una *junction* a otra carpeta temporal con ficheros (simulado en una prueba)
- **THEN** la carpeta de destino conserva todos sus ficheros, y la *junction* se borra o queda informada como no borrada

#### Scenario: Fichero de solo lectura en Windows 11
- **WHEN** se elimina definitivamente una carpeta temporal que contiene un fichero con el atributo de solo lectura (como los de `.git/objects`)
- **THEN** la carpeta desaparece entera

#### Scenario: Nombre acabado en punto en Windows 11
- **WHEN** en una carpeta temporal hay `cache.` y `cache` y se elimina definitivamente `cache.`
- **THEN** desaparece `cache.` y `cache` sigue intacta

### Requirement: Restaurar sin sobrescribir
Al deshacer, el sistema SHALL devolver cada elemento desde la Papelera a su ruta original y MUST NOT sobrescribir ni mezclar nada que exista ya en ella, ni restaurar a través de un enlace (si la ruta lleva ahora a otro sitio, su carpeta cuenta como inexistente). Un elemento que no se puede restaurar SHALL quedarse en la Papelera, intacto, con su motivo: sitio ocupado, ya no está en la Papelera, su carpeta ya no existe u otro fallo con el mensaje del sistema. Los demás siguen su curso.

#### Scenario: Restaurar en macOS
- **WHEN** se deshace un borrado que movió `~/Library/Developer` a la Papelera
- **THEN** `~/Library/Developer` vuelve a estar en su sitio con el mismo contenido y ya no está en `~/.Trash`

#### Scenario: Restaurar en Windows 11
- **WHEN** se deshace un borrado que movió `C:\Users\<usuario>\AppData\Local\Temp` a la Papelera de reciclaje
- **THEN** la carpeta vuelve a su sitio con el mismo contenido y la Papelera de reciclaje ya no la muestra

#### Scenario: Sitio ocupado
- **WHEN** tras mover `Caches` a la Papelera se crea otra `Caches` en la misma carpeta y se deshace
- **THEN** la `Caches` nueva no cambia, la movida sigue en la Papelera y el informe dice «sitio ocupado» para ese elemento

#### Scenario: Papelera vaciada
- **WHEN** el usuario vacía la Papelera desde el sistema y después deshace
- **THEN** el informe dice «ya no está en la Papelera» para cada elemento y no se toca nada

#### Scenario: Restauración parcial
- **WHEN** de dos elementos movidos uno se puede restaurar y el otro tiene el sitio ocupado
- **THEN** el primero se restaura y el informe indica el resultado de cada uno

#### Scenario: Carpeta de destino convertida en enlace
- **WHEN** tras mover `a/Caches` a la Papelera, la carpeta `a` se sustituye por un enlace a otra carpeta temporal y se deshace
- **THEN** no se escribe nada en la carpeta a la que apunta el enlace, `Caches` sigue en la Papelera y el informe dice «su carpeta ya no existe» para ese elemento

### Requirement: Vaciar solo dentro de la Papelera de la unidad
El sistema SHALL vaciar a partir del identificador de la unidad, nunca de una ruta enviada por la interfaz, y MUST borrar solo lo que hay dentro de la Papelera de esa unidad, sin borrar la propia Papelera, sin seguir enlaces (tampoco los que aparezcan mientras se vacía) y sin cruzar a otro volumen. Si la ubicación de la Papelera no es una carpeta real de esa unidad, la petición MUST rechazarse sin tocar nada. Lo vaciado no se puede deshacer.

#### Scenario: Vaciar la Papelera de un disco externo en macOS
- **WHEN** se vacía la Papelera de `/Volumes/T7`, que contiene una carpeta y un fichero
- **THEN** los dos desaparecen, la Papelera sigue existiendo vacía y no se toca nada fuera de ella

#### Scenario: Ubicación que apunta a una ruta protegida
- **WHEN** la Papelera de la unidad es un enlace simbólico a `/System` y se pide vaciarla
- **THEN** el backend rechaza la petición con el código «no es una Papelera» y no se borra nada

#### Scenario: Enlace dentro de la Papelera
- **WHEN** la Papelera contiene un enlace simbólico a una carpeta del usuario y se vacía
- **THEN** se borra el enlace y la carpeta a la que apuntaba sigue intacta

#### Scenario: Carpeta de la Papelera convertida en enlace mientras se vacía
- **WHEN** mientras se vacía una Papelera de prueba, una carpeta de dentro se sustituye por un enlace a una carpeta temporal con ficheros (simulado en una prueba)
- **THEN** la carpeta temporal conserva todos sus ficheros

#### Scenario: Unidad que no está en la lista
- **WHEN** se pide vaciar la Papelera de un identificador que no es una unidad de la lista del sistema
- **THEN** la petición se rechaza con el código «no es una unidad» y no se toca nada

#### Scenario: Windows 11
- **WHEN** se vacía la Papelera de reciclaje de `D:`
- **THEN** queda vacía la de `D:` y la de `C:` no cambia, sin que el sistema muestre su propia confirmación ni su avance
