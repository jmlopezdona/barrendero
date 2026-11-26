# Spec Delta

## ADDED Requirements

### Requirement: Papelera de una unidad
El sistema SHALL dar, para una unidad de la lista del sistema, el tamaño total en disco de su Papelera y su número de elementos, incluido lo que ya estaba antes de abrir Barrendero (RF-DEL-10), junto con lo que Barrendero ha movido a ella en la sesión. En macOS es la Papelera del usuario en esa unidad (la de su carpeta personal en el disco de arranque); en Windows, la Papelera de reciclaje de esa unidad.

#### Scenario: Macintosh HD con algo que ya estaba
- **WHEN** la Papelera de `Macintosh HD` tenía 6,8 GB y Barrendero mueve a ella 108 GB
- **THEN** la Papelera de la unidad indica 115 GB en total, de los que 108 GB los movió Barrendero

#### Scenario: Disco externo en macOS
- **WHEN** se pregunta por la Papelera de un disco externo montado en `/Volumes/T7` en el que el usuario no ha tirado nada
- **THEN** indica 0 B y ningún elemento

#### Scenario: Windows 11
- **WHEN** la Papelera de reciclaje de `C:` tiene 32,2 GB en 140 elementos
- **THEN** la Papelera de la unidad indica 32,2 GB y 140 elementos

#### Scenario: Lo movido ya no está
- **WHEN** Barrendero movió 108 GB a la Papelera y el usuario la vació después desde Finder o el Explorador de archivos
- **THEN** la Papelera de la unidad indica 0 B en total y 0 B movidos por Barrendero

### Requirement: Papelera que no se puede leer
Si el sistema no deja a Barrendero leer la Papelera de la unidad, el backend SHALL indicarlo con un código propio, sin tamaño total, en lugar de dar un tamaño parcial o cero, y MUST seguir dando lo movido por Barrendero en la sesión. En macOS es el caso de la Papelera del disco de arranque sin «Acceso total al disco».

#### Scenario: macOS sin Acceso total al disco
- **WHEN** Barrendero no tiene «Acceso total al disco» y se pregunta por la Papelera de `Macintosh HD` tras mover a ella 108 GB
- **THEN** la respuesta es «sin acceso», sin tamaño total, con 108 GB movidos por Barrendero

### Requirement: Unidad sin Papelera
Si la unidad no tiene Papelera (o la tiene desactivada), el backend SHALL indicarlo con un código propio y vaciarla MUST rechazarse sin tocar nada.

#### Scenario: Unidad sin Papelera de reciclaje en Windows
- **WHEN** se pregunta por la Papelera de una unidad `subst` de Windows 11
- **THEN** la respuesta es «sin Papelera» y pedir vaciarla se rechaza con ese código

### Requirement: Vaciar solo dentro de la Papelera de la unidad
El sistema SHALL vaciar a partir del identificador de la unidad, nunca de una ruta enviada por la interfaz, y MUST borrar solo lo que hay dentro de la Papelera de esa unidad, sin borrar la propia Papelera, sin seguir enlaces y sin cruzar a otro volumen. Si la ubicación de la Papelera no es una carpeta real de esa unidad, la petición MUST rechazarse sin tocar nada. Lo vaciado no se puede deshacer.

#### Scenario: Vaciar la Papelera de un disco externo en macOS
- **WHEN** se vacía la Papelera de `/Volumes/T7`, que contiene una carpeta y un fichero
- **THEN** los dos desaparecen, la Papelera sigue existiendo vacía y no se toca nada fuera de ella

#### Scenario: Ubicación que apunta a una ruta protegida
- **WHEN** la Papelera de la unidad es un enlace simbólico a `/System` y se pide vaciarla
- **THEN** el backend rechaza la petición con el código «no es una Papelera» y no se borra nada

#### Scenario: Enlace dentro de la Papelera
- **WHEN** la Papelera contiene un enlace simbólico a una carpeta del usuario y se vacía
- **THEN** se borra el enlace y la carpeta a la que apuntaba sigue intacta

#### Scenario: Unidad que no está en la lista
- **WHEN** se pide vaciar la Papelera de un identificador que no es una unidad de la lista del sistema
- **THEN** la petición se rechaza con el código «no es una unidad» y no se toca nada

#### Scenario: Windows 11
- **WHEN** se vacía la Papelera de reciclaje de `D:`
- **THEN** queda vacía la de `D:` y la de `C:` no cambia, sin que el sistema muestre su propia confirmación ni su avance

### Requirement: Vaciar no se solapa con un borrado
Vaciar SHALL contar como un borrado: mientras se borra, se deshace o se vacía, una petición de vaciar MUST rechazarse con el código «ya hay un borrado en curso», y un borrado o deshacer pedidos mientras se vacía, también.

#### Scenario: Vaciar mientras se borra
- **WHEN** se pide vaciar la Papelera mientras se mueven elementos a ella
- **THEN** la petición de vaciar se rechaza con «ya hay un borrado en curso» y no se toca nada

### Requirement: Vaciar pone a cero lo movido y deshacer
Al vaciar la Papelera de una unidad, el sistema SHALL poner a cero lo movido por Barrendero en esa unidad (o dejar solo lo que siga en ella si no se vació entera) y MUST invalidar el registro para deshacer de un borrado desde esa unidad.

#### Scenario: Deshacer tras vaciar
- **WHEN** se mueven 108 GB a la Papelera, se vacía la Papelera de esa unidad y se pide deshacer el borrado
- **THEN** deshacer se rechaza con «nada que deshacer» y lo movido por Barrendero en la unidad es 0 B

### Requirement: Vaciar actualiza el árbol sin reanalizar
Si el análisis abierto contiene la carpeta de la Papelera de la unidad, el sistema SHALL actualizar sus tamaños y los de sus antepasados tras vaciar, volviendo a leer solo esa carpeta y nunca el resto del disco, y la vista MUST llevar una `generation` nueva.

#### Scenario: Papelera de un disco externo analizado
- **WHEN** el análisis abierto de `/Volumes/T7` incluye `.Trashes/501` con 3,2 GB y se vacía su Papelera
- **THEN** esa carpeta pasa a 0 B, la raíz baja 3,2 GB y no se analiza ninguna otra carpeta

### Requirement: Vaciado con fallos
Si algo de la Papelera no se pudo borrar (en uso, sin permiso), el sistema SHALL seguir con lo demás e informar de lo liberado, lo que queda en la Papelera, el número de errores y los primeros con su ruta y su motivo como códigos.

#### Scenario: Un fichero en uso
- **WHEN** se vacía una Papelera de 115 GB y un fichero de 2 GB está abierto por otra app
- **THEN** el informe indica 113 GB liberados, 2 GB que quedan y un error con la ruta del fichero y el motivo «en uso»

### Requirement: «Vaciar Papelera…» en el Explorador
La UI SHALL ofrecer «Vaciar Papelera…» en el aviso tras mover a la Papelera, junto a «Deshacer», y en la barra de la unidad, siempre que su Papelera tenga algo o no se pueda leer. Con la Papelera vacía o en una unidad sin Papelera, MUST NOT ofrecerse. Activarlo nunca vacía: abre la confirmación.

#### Scenario: Aviso tras mover a la Papelera
- **WHEN** se mueven 108 GB a la Papelera sin fallos
- **THEN** el aviso ofrece «Deshacer» y «Vaciar Papelera…», y la barra de la unidad, «Vaciar Papelera…»

#### Scenario: Papelera vacía
- **WHEN** se abre el Explorador de una unidad cuya Papelera está vacía y no se ha movido nada
- **THEN** no se ofrece «Vaciar Papelera…»

#### Scenario: Windows 11
- **WHEN** se abre el Explorador de `C:` con 32,2 GB en la Papelera de reciclaje
- **THEN** la barra de la unidad ofrece «Vaciar Papelera de reciclaje…»

### Requirement: Confirmación de vaciar la Papelera
La confirmación SHALL titularse «¿Vaciar la Papelera de <unidad>?», decir que se eliminará todo lo que contiene, no solo lo movido con Barrendero, y que no se puede deshacer, y mostrar «Movido ahora con Barrendero», «Ya estaba en la Papelera» y «Se liberarán» con el total leído al abrirla. El foco MUST empezar en «Cancelar» y «Vaciar Papelera» MUST verse como acción peligrosa.

#### Scenario: Macintosh HD
- **WHEN** la Papelera de `Macintosh HD` tiene 115 GB, de los que Barrendero movió 108 GB, y el usuario activa «Vaciar Papelera…»
- **THEN** el diálogo muestra «Movido ahora con Barrendero 108 GB», «Ya estaba en la Papelera 6,8 GB» y «Se liberarán 115 GB», con el foco en «Cancelar»

#### Scenario: Cancelar
- **WHEN** el usuario pulsa «Cancelar» o Esc en la confirmación
- **THEN** el diálogo se cierra sin pedir nada al backend y el aviso previo, si lo había, sigue igual

#### Scenario: Windows 11
- **WHEN** se abre la confirmación en `C:`
- **THEN** el título dice «¿Vaciar la Papelera de reciclaje de Windows (C:)?»

### Requirement: Vaciar sin acceso a la Papelera
Si el backend dice que no puede leer la Papelera de la unidad, la confirmación SHALL explicarlo, mostrar solo lo movido con Barrendero y ofrecer «Abrir la Papelera», que la abre en el gestor de archivos del sistema para vaciarla allí, en lugar de «Vaciar Papelera». Barrendero MUST NOT vaciarla por otra vía.

#### Scenario: macOS sin Acceso total al disco
- **WHEN** Barrendero no tiene «Acceso total al disco», movió 108 GB a la Papelera y el usuario activa «Vaciar Papelera…»
- **THEN** el diálogo dice que Barrendero no puede ver ni vaciar la Papelera de este disco sin «Acceso total al disco», muestra «Movido ahora con Barrendero 108 GB» y ofrece «Abrir la Papelera», que abre la Papelera en Finder y cierra el diálogo

### Requirement: Vaciando
Mientras se vacía, el diálogo SHALL mostrar «Vaciando la Papelera…» con un indicador de actividad, sin botones, y MUST NOT poder cerrarse ni cancelarse; «Revisar y borrar…», su atajo, «Deshacer» y «Vaciar Papelera…» MUST NOT actuar.

#### Scenario: Esc mientras se vacía
- **WHEN** el usuario pulsa Esc mientras se vacía la Papelera
- **THEN** el diálogo sigue abierto hasta que el backend responde

### Requirement: Tras vaciar la Papelera
Si se vació entera, el diálogo SHALL cerrarse con el aviso «Papelera vaciada: <liberado> liberados» y «Ahora tienes <libre> libres», que sustituye al aviso anterior y se cierra solo; la UI MUST volver a leer el espacio de la unidad y su Papelera, «En Papelera» pasa a 0 B y, si el árbol cambió, se muestra sin reanalizar.

#### Scenario: Macintosh HD
- **WHEN** se vacían los 115 GB de la Papelera de `Macintosh HD`, que tenía 212 GB libres
- **THEN** el aviso dice «Papelera vaciada: 115 GB liberados» y «Ahora tienes 327 GB libres», «En Papelera» marca 0 B y ya no se ofrece «Vaciar Papelera…» ni «Deshacer»

### Requirement: Vaciado con fallos o rechazado en la UI
Si algo no se pudo vaciar, la UI SHALL mostrar un aviso de error con lo liberado, lo que queda en la Papelera y los primeros elementos con su motivo traducido; si el backend rechaza la petición, un aviso de error con el motivo y nada cambia. Ninguno de los dos se cierra solo.

#### Scenario: Un fichero en uso
- **WHEN** al vaciar 115 GB queda un fichero de 2 GB en uso
- **THEN** el aviso de error dice que se liberaron 113 GB, que quedan 2 GB en la Papelera y el nombre del fichero con «En uso por otra app»

#### Scenario: Rechazado
- **WHEN** el backend rechaza vaciar con «ya hay un borrado en curso»
- **THEN** el aviso de error lo explica y la barra de la unidad sigue igual

## MODIFIED Requirements

### Requirement: Bytes movidos a la Papelera por unidad
El sistema SHALL acumular, por unidad y mientras la app esté abierta, el tamaño de lo que Barrendero ha movido a su Papelera, para que la barra de la unidad pueda mostrarlo como «En Papelera», separado del espacio libre (RF-DEL-9). Lo eliminado definitivamente MUST NOT sumarse, lo restaurado al deshacer MUST restarse y vaciar la Papelera de la unidad MUST ponerlo a cero, o dejar solo lo que siga en ella si no se vació entera.

#### Scenario: Dos borrados a la Papelera
- **WHEN** en la misma unidad se mueven a la Papelera 108 GB y después 6,8 GB
- **THEN** el informe del segundo borrado y el resumen del análisis indican 114,8 GB en Papelera para esa unidad

#### Scenario: Definitivo no cuenta
- **WHEN** se eliminan definitivamente 20 GB
- **THEN** los bytes en Papelera de la unidad no cambian

#### Scenario: Un análisis nuevo de la misma unidad
- **WHEN** tras mover 108 GB a la Papelera el usuario vuelve a analizar la unidad
- **THEN** el resumen del análisis nuevo sigue indicando 108 GB en Papelera

#### Scenario: Deshacer resta
- **WHEN** tras mover 108 GB a la Papelera el usuario lo deshace entero
- **THEN** el resumen del análisis indica 0 B en Papelera para esa unidad

#### Scenario: Vaciar pone a cero
- **WHEN** tras mover 108 GB a la Papelera el usuario vacía la Papelera de esa unidad sin fallos
- **THEN** el resumen del análisis indica 0 B en Papelera para esa unidad

### Requirement: Aviso tras borrar sin fallos
Si todos los elementos se borraron (o ya no estaban), el diálogo SHALL cerrarse y un toast de éxito MUST indicar el modo y lo liberado: «Movido a la Papelera: <bytes>» con «Seguirá ocupando espacio hasta que vacíes la Papelera», o «Eliminado definitivamente: <bytes>» con «Ahora tienes <libre> libres». El foco MUST volver a un elemento de la pantalla que siga existiendo. El de la Papelera ofrece «Deshacer» y «Vaciar Papelera…» según sus requisitos; el definitivo se cierra solo.

#### Scenario: Papelera en macOS
- **WHEN** se mueven a la Papelera `Developer` y `Caches` (108 GB) sin fallos
- **THEN** el diálogo se cierra y el toast dice «Movido a la Papelera: 108 GB» y «Seguirá ocupando espacio hasta que vacíes la Papelera», con «Deshacer» y «Vaciar Papelera…»

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB y la unidad pasa a tener 321 GB libres
- **THEN** el toast dice «Eliminado definitivamente: 108 GB» y «Ahora tienes 321 GB libres»

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera en `C:`
- **THEN** el toast dice «Movido a la Papelera de reciclaje: 28,1 GB»

### Requirement: «Deshacer» en el aviso
El aviso de un borrado a la Papelera sin fallos SHALL ofrecer el botón «Deshacer» cuando el backend dio un identificador para deshacer. Un aviso con «Deshacer» o con «Vaciar Papelera…» MUST NOT cerrarse solo: se cierra con su botón de cerrar, al mostrarse otro aviso, al empezar otro borrado o al vaciar la Papelera, y «Deshacer» deja de ofrecerse. El resultado con fallos del diálogo y el aviso del borrado definitivo MUST NOT ofrecerlo.

#### Scenario: Aviso con Deshacer en macOS
- **WHEN** se mueven a la Papelera 108 GB sin fallos
- **THEN** el aviso dice «Movido a la Papelera: 108 GB» con «Seguirá ocupando espacio hasta que vacíes la Papelera» y el botón «Deshacer», y sigue visible pasados unos segundos

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera de reciclaje en `C:` sin fallos
- **THEN** el aviso dice «Movido a la Papelera de reciclaje: 28,1 GB» con el botón «Deshacer»

#### Scenario: Sin identificador
- **WHEN** el informe de un borrado a la Papelera sin fallos indica que no se puede deshacer
- **THEN** el aviso se muestra sin «Deshacer», con «Vaciar Papelera…», y no se cierra solo

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB
- **THEN** el aviso no ofrece «Deshacer»

### Requirement: Espacio libre tras borrar
Con algo marcado y la unidad en la lista del sistema, la barra de la unidad SHALL mostrar el segmento «Marcado» con el total marcado, el segmento «En uso» sin lo marcado ni lo que hay en la Papelera y la línea «→ hasta <libre + marcado> libres al borrar lo marcado» (RF-EXP-5). Si hay bytes en la Papelera (los de «En Papelera»), la línea MUST sumarlos y terminar en «… y vaciar la Papelera». Sin marcadas, el segmento «Marcado» MUST medir cero y la línea no se muestra.

#### Scenario: Macintosh HD con dos marcadas
- **WHEN** la unidad tiene 212,4 GB libres de 994,7 GB, nada en la Papelera y están marcadas `Developer` (78,7 GB) y `Caches` (29,4 GB)
- **THEN** la leyenda dice «Marcado 108 GB», la barra pinta 108 GB rayados tras «En uso» y se lee «→ hasta 321 GB libres al borrar lo marcado» (212,4 + 108,1 GB)

#### Scenario: Con bytes en la Papelera
- **WHEN** la unidad tiene 212,4 GB libres, su Papelera tiene 6,8 GB (ya estaban antes de abrir Barrendero) y están marcados 108,1 GB
- **THEN** se lee «→ hasta 327 GB libres al borrar lo marcado y vaciar la Papelera»

#### Scenario: Quitar la última marcada
- **WHEN** el usuario quita la única marcada
- **THEN** el segmento «Marcado» se encoge hasta cero con la animación de cambio de tamaño y la línea de «libre tras borrar» desaparece

#### Scenario: Unidad que ya no está
- **WHEN** la unidad analizada ya no aparece en la lista del sistema
- **THEN** se puede marcar igual y la barra «Para borrar» muestra el total, aunque no haya barra de la unidad

### Requirement: Textos del borrado en los dos idiomas
Todos los textos del diálogo, del avance, del resultado, del aviso, de deshacer y de vaciar la Papelera SHALL existir en español y en inglés, con «Papelera» / «Papelera de reciclaje» según el SO, y los motivos de fallo, también los de deshacer y vaciar, MUST traducirse desde los códigos del backend.

#### Scenario: Confirmación en inglés
- **WHEN** el idioma es el inglés en macOS y se abre la confirmación con dos marcadas de 108 GB
- **THEN** el título dice «Delete 2 items · 108 GB» y las opciones «Move to Trash» y «Delete permanently»

#### Scenario: Motivo en inglés
- **WHEN** el idioma es el inglés y un elemento falla con el código «en uso»
- **THEN** el resultado dice «In use by another app»

#### Scenario: Deshacer en inglés
- **WHEN** el idioma es el inglés y se deshace un borrado de 108 GB sin fallos
- **THEN** el aviso ofrecía «Undo» y pasa a «Restored from the Trash: 108 GB»

#### Scenario: Vaciar en inglés
- **WHEN** el idioma es el inglés en macOS y se abre la confirmación de vaciar la Papelera de `Macintosh HD`
- **THEN** el título dice «Empty the Trash on Macintosh HD?» y el botón «Empty Trash»
