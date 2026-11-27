# fs-sync Specification

## Purpose
Mantener el análisis abierto al día con los cambios hechos fuera de Barrendero sin vigilar el sistema de ficheros en vivo: volver a analizar una carpeta a petición (RF-SYN-1) y avisar cuando el análisis está desfasado comparando el espacio usado de la unidad (RF-SYN-2).

## Requirements

### Requirement: Volver a analizar una carpeta
El sistema SHALL poder volver a analizar una carpeta del análisis abierto, solo esa carpeta, con las mismas opciones del análisis (sin cruzar volúmenes, cada hardlink una vez), y sustituir su contenido en el árbol. El tamaño, los ficheros y las carpetas de todos sus antepasados MUST ajustarse a la diferencia sin analizar nada fuera de esa carpeta (RF-SYN-1).

#### Scenario: Carpeta vaciada desde la terminal en macOS
- **GIVEN** un análisis de «Macintosh HD» en el que `~/proyectos/web/node_modules` ocupa 1,8 GB
- **WHEN** el usuario borra `node_modules` con `rm -rf` en la terminal, deja una carpeta `node_modules` vacía y vuelve a analizar `~/proyectos/web`
- **THEN** `web`, `proyectos`, la carpeta personal, `Users` y la raíz tienen 1,8 GB menos, y ninguna carpeta fuera de `web` se ha vuelto a leer

#### Scenario: Carpeta que ha crecido en Windows 11
- **GIVEN** un análisis de `C:` en el que `C:\Users\ana\Downloads` ocupa 3 GB
- **WHEN** el usuario descarga 2 GB más y vuelve a analizar `Downloads`
- **THEN** `Downloads` ocupa 5 GB y `ana`, `Users` y `C:` tienen 2 GB más

#### Scenario: Solo carpetas
- **WHEN** se pide volver a analizar un fichero grande o un nodo que no existe en el árbol
- **THEN** la petición se rechaza con un código (`notAFolder` o `noSuchNode`) y el árbol no cambia

### Requirement: Avance y cancelación del reanálisis de una carpeta
Mientras se vuelve a analizar una carpeta, el sistema SHALL informar del avance (ficheros, carpetas y bytes contados hasta ese momento) y MUST permitir cancelarlo. Un reanálisis cancelado MUST dejar el árbol exactamente como estaba.

#### Scenario: Avance
- **WHEN** se vuelve a analizar una carpeta con 200 000 ficheros
- **THEN** llegan actualizaciones del avance con los ficheros y bytes contados, al menos cada 500 ms

#### Scenario: Cancelar
- **WHEN** el usuario cancela el reanálisis de `~/Library` a mitad
- **THEN** el reanálisis termina con el código `cancelled`, el árbol, su versión y el análisis guardado no cambian

### Requirement: Carpeta que ya no existe
Si la carpeta que se vuelve a analizar ya no existe en el disco, el sistema SHALL quitarla del árbol y restar su tamaño a los antepasados, como un elemento desaparecido de un borrado, e informar de que ya no estaba.

#### Scenario: Carpeta borrada en Finder
- **WHEN** el usuario borra `~/Downloads/viejo` en Finder y después la vuelve a analizar desde Barrendero
- **THEN** el resultado indica que la carpeta ya no existe, `viejo` desaparece del árbol y `Downloads` tiene su tamaño menos

#### Scenario: Una ruta que ahora es un fichero
- **WHEN** donde estaba la carpeta `~/datos` ahora hay un fichero `datos`
- **THEN** el reanálisis se rechaza con el código `notAFolder` y el árbol no cambia

### Requirement: Carpeta sin permiso que ahora se puede leer
Si la carpeta que se vuelve a analizar estaba marcada como sin permiso y ahora se puede leer, el sistema SHALL dejar de contarla como sin permiso, con su motivo; las carpetas sin permiso que hubiera dentro MUST sustituirse por las que encuentre el nuevo análisis.

#### Scenario: Tras conceder «Acceso total al disco» en macOS
- **GIVEN** un análisis hecho sin «Acceso total al disco» en el que `~/Library/Mail` quedó sin permiso (`restricted`)
- **WHEN** el usuario concede el permiso, reabre la app y vuelve a analizar `~/Library/Mail`
- **THEN** `Mail` tiene su tamaño real, ya no está entre las carpetas sin permiso y el recuento `restricted` del análisis baja en 1

#### Scenario: Sigue sin poder leerse en Windows 11
- **WHEN** sin elevar se vuelve a analizar `C:\System Volume Information`
- **THEN** sigue marcada como sin permiso con el motivo `denied` y el recuento no cambia

### Requirement: Protegidas tras volver a analizar
Tras volver a analizar una carpeta, las rutas protegidas que haya dentro (RF-PRT-1) SHALL seguir marcadas como protegidas en las vistas y el detalle, y el backend MUST seguir rechazando su borrado.

#### Scenario: Carpeta estándar dentro de la carpeta personal en macOS
- **WHEN** se vuelve a analizar `~` y después se piden los hijos de `~`
- **THEN** `Documents`, `Library` y las demás carpetas estándar siguen marcadas como protegidas

#### Scenario: Borrado de una protegida rechazado tras el reanálisis en Windows 11
- **WHEN** se vuelve a analizar `C:\Users\ana` y después se pide borrar su `AppData` saltándose la UI
- **THEN** el backend rechaza la petición por ruta protegida y nada se mueve ni se borra

### Requirement: Un cambio del árbol a la vez
Volver a analizar una carpeta SHALL ser excluyente con un borrado, un deshacer, un vaciado de la Papelera y otro reanálisis de carpeta del mismo análisis: mientras uno está en curso, los demás MUST rechazarse con un código sin tocar nada. Volver a analizar una carpeta MUST anular el «Deshacer» pendiente, porque cambia la versión del árbol.

#### Scenario: Reanálisis durante un borrado
- **WHEN** se pide volver a analizar una carpeta mientras se está borrando
- **THEN** la petición se rechaza con el código `busy` y el borrado sigue

#### Scenario: Borrado durante un reanálisis
- **WHEN** se pide borrar, deshacer o vaciar la Papelera mientras se vuelve a analizar una carpeta
- **THEN** la petición se rechaza con su código de operación en curso (`alreadyDeleting`) sin tocar el disco

#### Scenario: Deshacer tras reanalizar
- **GIVEN** el aviso «Movido a la Papelera» con «Deshacer» de un borrado de `~/Downloads/viejo`
- **WHEN** el usuario vuelve a analizar `~/Downloads` y después pulsa «Deshacer»
- **THEN** deshacer se rechaza con `nothingToUndo` y nada sale de la Papelera

### Requirement: Espacio usado esperado de un análisis
El sistema SHALL apuntar, al terminar un análisis completo o parcial, el espacio usado que da el SO para la unidad, y MUST ajustarlo con los cambios que hace la propia app: restar lo liberado por un borrado definitivo y por vaciar la Papelera, y sumar la diferencia de tamaño de cada carpeta reanalizada. Mover a la Papelera y deshacer MUST NOT cambiarlo, porque no liberan espacio.

#### Scenario: Borrado definitivo
- **GIVEN** un análisis de `C:` cuyo usado esperado es 300 GB
- **WHEN** el usuario elimina definitivamente 10 GB
- **THEN** el usado esperado pasa a 290 GB

#### Scenario: Mover a la Papelera
- **WHEN** el usuario mueve 10 GB a la Papelera de «Macintosh HD»
- **THEN** el usado esperado no cambia; si después vacía la Papelera y se liberan 10 GB, baja 10 GB

#### Scenario: Carpeta reanalizada
- **WHEN** el usuario vuelve a analizar una carpeta que pasa de 1,8 GB a 0 B
- **THEN** el usado esperado baja 1,8 GB

### Requirement: Detectar el desfase del análisis
El sistema SHALL comparar el espacio usado actual de la unidad con el usado esperado del análisis abierto y declararlo desfasado cuando la diferencia, en cualquier sentido, sea igual o mayor que el mayor de 1 GB y el 1 % de la capacidad de la unidad. Sin usado esperado (análisis guardado con un formato anterior) o sin el espacio de la unidad (no responde, desmontada), el desfase MUST ser «desconocido» y no se avisa.

#### Scenario: Disco con más datos
- **GIVEN** un análisis de un disco de 500 GB guardado con un usado esperado de 300 GB
- **WHEN** se abre una semana después y el SO da 312,4 GB usados
- **THEN** el análisis está desfasado, con 12,4 GB más en uso

#### Scenario: Diferencia por debajo del umbral
- **WHEN** en un disco de 500 GB la diferencia es de 3 GB (el umbral es 5 GB)
- **THEN** el análisis no está desfasado

#### Scenario: Disco pequeño en Windows 11
- **WHEN** en una memoria USB de 32 GB la diferencia es de 1,2 GB (el umbral es 1 GB)
- **THEN** el análisis está desfasado, con 1,2 GB menos en uso

#### Scenario: Análisis guardado con el formato anterior
- **WHEN** se abre un análisis guardado antes de este cambio
- **THEN** el desfase es «desconocido» y no se muestra ningún aviso

### Requirement: Aviso de desfase en el Explorador
Cuando el análisis abierto está desfasado, el Explorador SHALL mostrar bajo la cabecera un aviso que diga cuánto ha cambiado el espacio usado desde el análisis, con «Reanalizar» (que analiza de nuevo la unidad, como el botón de la cabecera) y «Cerrar». El desfase MUST comprobarse al abrir el Explorador, cada vez que la ventana vuelve a primer plano y cuando cambia el espacio de las unidades; cerrar el aviso MUST ocultarlo hasta que se vuelva a abrir el análisis.

#### Scenario: Análisis reabierto desfasado en macOS
- **WHEN** el usuario abre con «Ver último análisis» un análisis de «Macintosh HD» que tiene 12,4 GB más en uso
- **THEN** bajo la cabecera aparece «El disco ha cambiado desde el análisis» con «12,4 GB más en uso», «Reanalizar» y «Cerrar», y el lector de pantalla lo anuncia

#### Scenario: Cambios mientras la app está abierta en Windows 11
- **GIVEN** el Explorador de `C:` sin aviso
- **WHEN** el usuario borra 8 GB desde el Explorador de Windows y vuelve a la ventana de Barrendero
- **THEN** aparece el aviso con «8,0 GB menos en uso»

#### Scenario: Cambios con la ventana en primer plano
- **GIVEN** el Explorador de «Macintosh HD» en primer plano y sin aviso
- **WHEN** una descarga de 15 GB termina en segundo plano
- **THEN** el aviso aparece en cuanto la app detecta el cambio de espacio de la unidad (en unos 5 s), sin leer ninguna carpeta

#### Scenario: Reanalizar desde el aviso
- **WHEN** el usuario pulsa «Reanalizar» en el aviso
- **THEN** se cierra el análisis y se abre la pantalla Analizando de la misma unidad

#### Scenario: Cerrar el aviso
- **WHEN** el usuario pulsa «Cerrar» y la ventana vuelve más tarde a primer plano
- **THEN** el aviso no vuelve a aparecer mientras siga abierto ese análisis

#### Scenario: En inglés
- **WHEN** la app está en inglés
- **THEN** el aviso dice «This drive has changed since the scan» y «12.4 GB more in use»
