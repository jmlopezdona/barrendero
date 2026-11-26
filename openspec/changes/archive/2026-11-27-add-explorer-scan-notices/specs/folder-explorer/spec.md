## ADDED Requirements

### Requirement: Carpetas sin permiso de un análisis abierto
Para un análisis abierto, el sistema SHALL devolver hasta un límite de 1 a 1 000 de sus carpetas sin permiso, cada una con su ruta completa y su motivo, y el total (RF-SCN-7). La respuesta MUST ser la misma en un análisis reabierto desde el guardado (RF-CCH-1) y MUST dejar fuera las carpetas ya borradas. Un límite fuera de rango MUST rechazarse con un código.

#### Scenario: Análisis recién hecho
- **WHEN** se piden, con límite 200, las carpetas sin permiso de un análisis que encontró 193 `restricted` y 4 `denied`
- **THEN** la respuesta trae 197 carpetas con su ruta y su motivo, y un total de 197

#### Scenario: Más carpetas que el límite
- **WHEN** se piden con límite 200 las carpetas sin permiso de un análisis que tiene 450
- **THEN** la respuesta trae 200 carpetas y un total de 450

#### Scenario: Análisis reabierto
- **WHEN** se piden las carpetas sin permiso de un análisis reabierto desde el guardado
- **THEN** la respuesta trae las mismas rutas y motivos que al terminar ese análisis

#### Scenario: Tras borrar una carpeta que las contenía
- **WHEN** se mueve a la Papelera una carpeta que contenía 3 de las carpetas sin permiso
- **THEN** la respuesta ya no trae esas 3, y el total y el recuento por motivo del resumen bajan en 3

#### Scenario: Límite fuera de rango
- **WHEN** se piden las carpetas sin permiso con límite 0 o 1 001
- **THEN** la petición se rechaza con el código de límite no válido

#### Scenario: Ruta en Windows 11
- **WHEN** en Windows 11 se piden las carpetas sin permiso de `C:\`
- **THEN** cada ruta usa `\` como separador, como `C:\System Volume Information`

### Requirement: Avisos del análisis en el Explorador
El acceso a los avisos de la cabecera SHALL abrir el diálogo «Avisos del análisis» (RF-SCN-7) con los avisos de carpetas sin permiso por motivo, como en la pantalla Analizando, la lista de sus rutas agrupada por motivo y el aviso de lo que no se recorre según el SO. Si hay más carpetas que las listadas, la lista MUST terminar con cuántas más hay. El diálogo MUST cerrarse con Esc o con «Cerrar», devolviendo el foco al acceso, y sus textos MUST existir en español y en inglés (RNF-9).

#### Scenario: Aviso de lo que no se recorre
- **WHEN** se abre el diálogo en macOS o en Windows 11
- **THEN** incluye el mismo aviso de otros volúmenes que la pantalla Analizando de ese SO

#### Scenario: Muchas carpetas
- **WHEN** se abre el diálogo de un análisis con 450 carpetas sin permiso de un solo motivo
- **THEN** la lista muestra 200 rutas y termina con «Y 250 más.»

#### Scenario: Cerrar con el teclado
- **WHEN** el diálogo está abierto y el usuario pulsa Esc
- **THEN** se cierra y el foco vuelve al acceso de la cabecera

### Requirement: Permisos desde los avisos del Explorador
Cada aviso de carpetas sin permiso del Explorador SHALL ofrecer el permiso que puede abrirlas mientras falte (RF-PER-1, RF-PER-2). Si el permiso ya está concedido, el aviso MUST sugerir reanalizar en lugar de ofrecer la acción del permiso.

#### Scenario: macOS sin «Acceso total al disco»
- **WHEN** en macOS sin «Acceso total al disco» se abre el diálogo de un análisis con 193 carpetas `restricted` y 4 `denied`
- **THEN** muestra «193 carpetas protegidas por macOS» con «Abrir Ajustes del Sistema» y «4 carpetas sin permiso de lectura», y las rutas en dos grupos, primero el de las protegidas por macOS
- **AND** «Abrir Ajustes del Sistema» abre el panel «Acceso total al disco» sin cerrar el análisis

#### Scenario: macOS con el permiso ya concedido
- **WHEN** en macOS con «Acceso total al disco» se abre el diálogo de un análisis con carpetas `restricted`
- **THEN** su aviso no ofrece «Abrir Ajustes del Sistema» y explica que, si el análisis se hizo sin el permiso, reanalizar leerá las que el permiso abre, y que las que protege SIP no se abren con ningún permiso

#### Scenario: Windows 11 sin elevar
- **WHEN** en Windows 11, sin elevar, se abre el diálogo de un análisis con 12 carpetas sin permiso
- **THEN** muestra «12 carpetas sin permiso de lectura» con «Ejecutar como administrador», que abre una confirmación que avisa de que la app se cerrará y de que el análisis se podrá volver a abrir desde Unidades

#### Scenario: Windows 11 elevada
- **WHEN** en Windows 11, elevada, se abre el diálogo de un análisis con carpetas sin permiso
- **THEN** su aviso no ofrece «Ejecutar como administrador» y sugiere reanalizar

## MODIFIED Requirements

### Requirement: Resumen del árbol analizado
Para un análisis abierto, el sistema SHALL devolver el identificador de la raíz, la ruta analizada, si el análisis es completo o parcial, el tamaño total, los ficheros, las carpetas, las carpetas sin permiso en total y por motivo (`restricted`, `denied`, `other`), la versión actual del árbol, los bytes que Barrendero ha movido a la Papelera desde esa unidad mientras la app está abierta (RF-DEL-9) y cuándo terminó el análisis, también si se ha reabierto desde el análisis guardado (RF-CCH-2).

#### Scenario: Análisis parcial
- **WHEN** se pide el resumen de un análisis que se paró a mitad
- **THEN** indica que es parcial y sus totales son los de lo recorrido

#### Scenario: Sin nada movido a la Papelera
- **WHEN** se pide el resumen de un análisis de una unidad desde la que no se ha movido nada a la Papelera
- **THEN** indica 0 bytes en Papelera

#### Scenario: Tras un borrado
- **WHEN** se han movido a la Papelera 29,4 GB del análisis abierto
- **THEN** el resumen indica 29,4 GB en Papelera, un tamaño total 29,4 GB menor y una versión del árbol mayor que la anterior

#### Scenario: Análisis reabierto
- **WHEN** se pide el resumen de un análisis que terminó hace 2 días y se ha reabierto desde el análisis guardado
- **THEN** indica que terminó hace 2 días, no cuando se reabrió

#### Scenario: Carpetas sin permiso por motivo
- **WHEN** se pide el resumen de un análisis con 193 carpetas `restricted`, 4 `denied` y 1 `other`
- **THEN** indica 198 carpetas sin permiso y ese recuento por motivo, también si se ha reabierto desde el análisis guardado

### Requirement: Cabecera del Explorador
La cabecera SHALL mostrar el botón de la app, que vuelve a Unidades y cierra el análisis; el nombre de la unidad; cuánto hace que terminó el análisis, según el resumen y también tras cerrar y volver a abrir la app, y cuántos ficheros contó; la indicación «Análisis parcial» cuando lo es; si el análisis tiene carpetas sin permiso, un acceso «N carpetas sin acceso» con un icono de aviso, que abre los avisos del análisis; y «Reanalizar», que cierra el análisis y vuelve a analizar la misma unidad. Sin carpetas sin permiso, la cabecera MUST NOT mostrar ese acceso ni ningún otro aviso del análisis.

#### Scenario: Volver a Unidades
- **WHEN** el usuario pulsa el botón de la app
- **THEN** se cierra el análisis, se libera su árbol y se muestra Unidades

#### Scenario: Reanalizar
- **WHEN** el usuario pulsa «Reanalizar»
- **THEN** se cierra el análisis y se abre la pantalla Analizando de la misma unidad

#### Scenario: Análisis reabierto otro día
- **WHEN** el usuario abre con «Ver último análisis» un análisis de «Macintosh HD» que terminó hace 2 días
- **THEN** la cabecera muestra «Analizado hace 2 días» y el número de ficheros de ese análisis

#### Scenario: Análisis con carpetas sin permiso
- **WHEN** se abre el Explorador de un análisis con 214 carpetas sin permiso, recién hecho o reabierto
- **THEN** la cabecera muestra «214 carpetas sin acceso», que se puede activar con el ratón y con el teclado y abre los avisos del análisis

#### Scenario: Análisis sin carpetas sin permiso
- **WHEN** se abre el Explorador de un análisis sin carpetas sin permiso
- **THEN** la cabecera no muestra el acceso a los avisos

#### Scenario: Se borran todas las carpetas sin permiso
- **WHEN** se mueve a la Papelera la única carpeta que contenía las carpetas sin permiso
- **THEN** el acceso desaparece de la cabecera

### Requirement: Análisis cerrado o nodo inexistente
Las peticiones de resumen, vista, detalle, hijos, carpetas sin permiso, mostrar en el gestor de archivos y copiar la ruta SHALL rechazarse si el análisis ya no está abierto (cerrado, sustituido por otro o todavía en curso) o si el nodo no existe en su árbol. El motivo MUST comunicarse como un código, no como un texto en un idioma concreto, para que la interfaz lo explique en el idioma activo.

#### Scenario: Análisis cerrado
- **WHEN** se pide una vista de un análisis después de cerrarlo
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

#### Scenario: Análisis en curso
- **WHEN** se pide el resumen de un análisis que todavía no ha terminado
- **THEN** la petición se rechaza con el motivo «análisis no abierto»

#### Scenario: Nodo inexistente
- **WHEN** se pide el detalle de un identificador mayor que el número de nodos del árbol
- **THEN** la petición se rechaza con el motivo «nodo inexistente»

#### Scenario: Copiar la ruta de un análisis cerrado
- **WHEN** se pide copiar la ruta de un nodo después de cerrar su análisis
- **THEN** la petición se rechaza con el motivo «análisis no abierto» y el portapapeles no cambia

#### Scenario: Carpetas sin permiso de un análisis cerrado
- **WHEN** se piden las carpetas sin permiso de un análisis después de cerrarlo
- **THEN** la petición se rechaza con el motivo «análisis no abierto»
