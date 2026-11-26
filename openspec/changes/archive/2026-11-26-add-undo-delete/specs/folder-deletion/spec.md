# Spec Delta

## ADDED Requirements

### Requirement: Registro para deshacer el último borrado a la Papelera
Tras un borrado en modo Papelera, el sistema SHALL guardar, para el análisis abierto, dónde quedó en la Papelera cada elemento movido entero, e indicar en el informe un identificador para deshacerlo (RF-DEL-6). Si algún elemento movido no tiene ubicación conocida en la Papelera, o el borrado fue definitivo, el informe MUST indicar que no se puede deshacer. Solo se guarda el último borrado.

#### Scenario: Borrado a la Papelera que se puede deshacer
- **WHEN** se mueven a la Papelera `Developer` y `Caches` sin fallos
- **THEN** el informe trae un identificador para deshacer

#### Scenario: Borrado definitivo
- **WHEN** se eliminan definitivamente 20 GB
- **THEN** el informe indica que no se puede deshacer

#### Scenario: Ubicación desconocida
- **WHEN** el sistema no dice dónde quedó en la Papelera uno de los elementos movidos
- **THEN** el informe indica que no se puede deshacer y nada se restaura después

#### Scenario: Petición rechazada por una ruta protegida
- **WHEN** se pide mover a la Papelera un nodo protegido y el backend rechaza la petición entera
- **THEN** no se mueve nada, no se crea ningún registro para deshacer y el registro anterior, si lo había, sigue igual

### Requirement: Deshacer solo lo que el backend movió
El sistema SHALL deshacer a partir del identificador del análisis y del identificador del borrado, nunca a partir de rutas enviadas por la interfaz, y MUST restaurar únicamente los elementos que ese borrado movió, desde la ubicación de la Papelera que guardó. Deshacer MUST NOT borrar nada.

#### Scenario: Identificador que no es el último
- **WHEN** se pide deshacer con un identificador que no corresponde al último borrado a la Papelera del análisis abierto
- **THEN** la petición se rechaza con el código «nada que deshacer» y no se toca el disco

#### Scenario: Análisis cerrado o sustituido
- **WHEN** se pide deshacer tras cerrar el análisis o abrir otro
- **THEN** la petición se rechaza con el código «análisis no abierto» y no se toca el disco

#### Scenario: Una sola vez
- **WHEN** se deshace un borrado y se vuelve a pedir deshacer con el mismo identificador
- **THEN** la segunda petición se rechaza con «nada que deshacer»

### Requirement: Restaurar sin sobrescribir
Al deshacer, el sistema SHALL devolver cada elemento desde la Papelera a su ruta original y MUST NOT sobrescribir ni mezclar nada que exista ya en esa ruta. Un elemento que no se puede restaurar SHALL quedarse en la Papelera, intacto, con su motivo en el informe: el sitio está ocupado, ya no está en la Papelera, su carpeta ya no existe u otro fallo con el mensaje del sistema. Los demás elementos siguen su curso.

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

### Requirement: Volver a sumar sin reanalizar
Tras restaurar un elemento, el sistema SHALL volver a ponerlo en el árbol con el contenido que tenía al borrarlo y sumar su tamaño, sus ficheros y sus carpetas a todos sus antepasados sin volver a analizar el disco (RF-DEL-4), manteniendo los hijos de cada carpeta ordenados de mayor a menor. La versión del árbol MUST subir, y el informe indica la nueva. Lo que no se restaura MUST NOT volver al árbol.

#### Scenario: Restaurar dos carpetas
- **WHEN** se deshace el borrado de `Developer` (78,7 GB) y `Caches` (29,4 GB) de `~/Library`
- **THEN** `~/Library` y todos sus antepasados vuelven a sumar 108 GB, las dos carpetas vuelven a su posición por tamaño y la versión del árbol sube

#### Scenario: Otro cambio del árbol invalida el registro
- **WHEN** tras mover algo a la Papelera se hace otro borrado en el mismo análisis
- **THEN** el registro anterior se descarta y pedir deshacerlo se rechaza con «nada que deshacer»

### Requirement: Deshacer resta de los bytes en Papelera
Lo restaurado SHALL restarse de los bytes que Barrendero ha movido a la Papelera de esa unidad (RF-DEL-9), y el informe de deshacer MUST indicar el total que queda.

#### Scenario: Restaurar todo
- **WHEN** había 114,8 GB en Papelera para la unidad y se deshace el último borrado, de 6,8 GB
- **THEN** el informe y el resumen del análisis indican 108 GB en Papelera

#### Scenario: Restaurar en parte
- **WHEN** se deshace un borrado de 108 GB y solo se restauran 78,7 GB
- **THEN** los bytes en Papelera de la unidad bajan 78,7 GB

### Requirement: Deshacer no se solapa con un borrado
El sistema SHALL tratar deshacer como un borrado más a efectos de exclusión: MUST rechazar deshacer mientras hay un borrado en curso, y un borrado mientras se deshace, con el código «ya hay un borrado en curso».

#### Scenario: Deshacer durante un borrado
- **WHEN** se pide deshacer mientras otro borrado está en curso
- **THEN** la petición se rechaza con «ya hay un borrado en curso» y no se toca el disco

### Requirement: «Deshacer» en el aviso
El aviso de un borrado a la Papelera sin fallos SHALL ofrecer el botón «Deshacer» cuando el backend dio un identificador para deshacer. Ese aviso MUST NOT cerrarse solo: se cierra con su botón de cerrar, al mostrarse otro aviso o al empezar otro borrado, y «Deshacer» deja de ofrecerse. El resultado con fallos del diálogo y el aviso del borrado definitivo MUST NOT ofrecerlo.

#### Scenario: Aviso con Deshacer en macOS
- **WHEN** se mueven a la Papelera 108 GB sin fallos
- **THEN** el aviso dice «Movido a la Papelera: 108 GB» con «Seguirá ocupando espacio hasta que vacíes la Papelera» y el botón «Deshacer», y sigue visible pasados unos segundos

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera de reciclaje en `C:` sin fallos
- **THEN** el aviso dice «Movido a la Papelera de reciclaje: 28,1 GB» con el botón «Deshacer»

#### Scenario: Sin identificador
- **WHEN** el informe de un borrado a la Papelera sin fallos indica que no se puede deshacer
- **THEN** el aviso se muestra sin «Deshacer» y se cierra solo como los demás avisos de éxito

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB
- **THEN** el aviso no ofrece «Deshacer»

### Requirement: Deshaciendo
Al activar «Deshacer», el botón SHALL pasar a ocupado (anunciado como tal, sin cambiar de ancho) y MUST ignorar nuevas activaciones hasta que el backend responda. Mientras tanto, «Revisar y borrar…» y su atajo MUST NOT abrir la confirmación.

#### Scenario: Doble clic
- **WHEN** el usuario activa «Deshacer» dos veces seguidas
- **THEN** solo se pide deshacer una vez al backend

### Requirement: Tras deshacer
Si todo se restauró, el aviso SHALL pasar a «Restaurado desde la Papelera: <bytes>», que se cierra solo; la UI MUST mostrar los tamaños que da el backend sin reanalizar, animando el icicle y las barras (sin animación con «reducir movimiento»), volver a leer el espacio de la unidad y actualizar «En Papelera». El foco de la vista no cambia, lo restaurado no vuelve a marcarse y el foco del teclado pasa a la selección.

#### Scenario: Deshacer el borrado de dos carpetas
- **WHEN** tras mover `Developer` y `Caches` (108 GB) a la Papelera el usuario activa «Deshacer» y todo se restaura
- **THEN** las dos carpetas vuelven al icicle y a la lista con sus tamaños, «En Papelera» baja 108 GB, el aviso dice «Restaurado desde la Papelera: 108 GB» y «Para borrar» sigue vacío

#### Scenario: Reducir movimiento
- **WHEN** «reducir movimiento» está activo y se deshace un borrado
- **THEN** el icicle pasa a los nuevos tamaños sin animación

### Requirement: Deshacer con fallos
Si algún elemento no se pudo restaurar, o el backend rechaza la petición, la UI SHALL sustituir el aviso por uno de error que diga cuántos elementos no se restauraron y, por cada uno, su nombre y su motivo traducido desde el código del backend; lo restaurado MUST volver al árbol igualmente. El aviso de error no se cierra solo y no ofrece «Deshacer».

#### Scenario: Sitio ocupado
- **WHEN** se deshace un borrado de `Developer` y `Caches` y `Caches` tiene el sitio ocupado
- **THEN** `Developer` vuelve al árbol y el aviso de error dice «No se ha restaurado 1 elemento» y «Caches: ya hay algo con ese nombre en su sitio. Sigue en la Papelera.»

#### Scenario: Nada que deshacer
- **WHEN** el backend rechaza deshacer con «nada que deshacer»
- **THEN** el aviso de error lo explica, el árbol mostrado sigue igual y el aviso no ofrece «Deshacer»

## MODIFIED Requirements

### Requirement: Aviso tras borrar sin fallos
Si todos los elementos se borraron (o ya no estaban), el diálogo SHALL cerrarse y un toast de éxito MUST indicar el modo y lo liberado: «Movido a la Papelera: <bytes>» con «Seguirá ocupando espacio hasta que vacíes la Papelera», o «Eliminado definitivamente: <bytes>» con «Ahora tienes <libre> libres». El foco MUST volver a un elemento de la pantalla que siga existiendo. El de la Papelera ofrece «Deshacer» según «"Deshacer" en el aviso»; el definitivo se cierra solo.

#### Scenario: Papelera en macOS
- **WHEN** se mueven a la Papelera `Developer` y `Caches` (108 GB) sin fallos
- **THEN** el diálogo se cierra y el toast dice «Movido a la Papelera: 108 GB» y «Seguirá ocupando espacio hasta que vacíes la Papelera», con «Deshacer»

#### Scenario: Definitivo
- **WHEN** se eliminan definitivamente 108 GB y la unidad pasa a tener 321 GB libres
- **THEN** el toast dice «Eliminado definitivamente: 108 GB» y «Ahora tienes 321 GB libres»

#### Scenario: Windows 11
- **WHEN** se mueven 28,1 GB a la Papelera en `C:`
- **THEN** el toast dice «Movido a la Papelera de reciclaje: 28,1 GB»

### Requirement: Bytes movidos a la Papelera por unidad
El sistema SHALL acumular, por unidad y mientras la app esté abierta, el tamaño de lo que Barrendero ha movido a su Papelera, para que la barra de la unidad pueda mostrarlo como «En Papelera», separado del espacio libre (RF-DEL-9). Lo eliminado definitivamente MUST NOT sumarse, y lo restaurado al deshacer MUST restarse.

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

### Requirement: Diálogo de confirmación del borrado
«Revisar y borrar…» SHALL abrir un diálogo modal «Borrar N elementos · <total>» con la ruta completa y el tamaño de cada marcada y la elección del modo: «Mover a la Papelera» (preseleccionado) o «Eliminar definitivamente» (con aspecto de peligro) (RF-DEL-3). El botón principal MUST decir la acción del modo elegido, y el foco inicial MUST ir a «Cancelar».

#### Scenario: Abrir la confirmación en macOS
- **WHEN** están marcadas `Developer` y `Caches` de `~/Library` y el usuario activa «Revisar y borrar…»
- **THEN** el diálogo dice «Borrar 2 elementos · 108 GB», lista `/Users/<usuario>/Library/Developer` (78,7 GB) y `/Users/<usuario>/Library/Caches` (29,4 GB), «Mover a la Papelera» está elegido, el botón principal dice «Mover a la Papelera» y el foco está en «Cancelar»

#### Scenario: Elegir el borrado definitivo
- **WHEN** el usuario elige «Eliminar definitivamente»
- **THEN** la opción y el botón principal se pintan como peligro y el botón dice «Eliminar definitivamente»

#### Scenario: Windows 11
- **WHEN** en `C:` el usuario abre la confirmación con `Temp` de `AppData\Local` marcada
- **THEN** la ruta se lee `C:\Users\<usuario>\AppData\Local\Temp` y la opción dice «Mover a la Papelera de reciclaje»

#### Scenario: Muchas marcadas
- **WHEN** hay 17 marcadas
- **THEN** la lista de rutas tiene alto máximo y desplazamiento propio, y el título y los botones siguen visibles

#### Scenario: Confirmar
- **WHEN** el usuario confirma con la Papelera elegida
- **THEN** se pide al backend borrar exactamente los nodos marcados, en modo Papelera

#### Scenario: Descripción de las opciones
- **WHEN** se abre la confirmación en macOS
- **THEN** la opción de la Papelera dice «Se puede deshacer. Sigue ocupando espacio hasta que vacíes la Papelera.» y la definitiva «Libera el espacio al momento. No se puede deshacer.»

### Requirement: Textos del borrado en los dos idiomas
Todos los textos del diálogo, del avance, del resultado, del aviso y de deshacer SHALL existir en español y en inglés, con «Papelera» / «Papelera de reciclaje» según el SO, y los motivos de fallo, también los de deshacer, MUST traducirse desde los códigos del backend.

#### Scenario: Confirmación en inglés
- **WHEN** el idioma es el inglés en macOS y se abre la confirmación con dos marcadas de 108 GB
- **THEN** el título dice «Delete 2 items · 108 GB» y las opciones «Move to Trash» y «Delete permanently»

#### Scenario: Motivo en inglés
- **WHEN** el idioma es el inglés y un elemento falla con el código «en uso»
- **THEN** el resultado dice «In use by another app»

#### Scenario: Deshacer en inglés
- **WHEN** el idioma es el inglés y se deshace un borrado de 108 GB sin fallos
- **THEN** el aviso ofrecía «Undo» y pasa a «Restored from the Trash: 108 GB»
