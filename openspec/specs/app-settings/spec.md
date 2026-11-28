# app-settings Specification

## Purpose
Reunir en una pantalla Ajustes las preferencias del usuario sobre la app, decir cómo se abre en macOS y en Windows 11, y guardarlas en el equipo de forma que un fichero ausente, dañado o que no se puede escribir nunca impida usar la app.

## Requirements

### Requirement: Abrir Ajustes
La app SHALL tener una pantalla Ajustes que se abre como diálogo sobre la pantalla actual desde un botón con el icono de engranaje en la cabecera de Unidades y del Explorador, en los dos sistemas. En macOS MUST abrirse también con «Ajustes…» del menú de la app y con ⌘,. Abrir y cerrar Ajustes MUST NOT cambiar el estado de la pantalla de debajo.

#### Scenario: Abrir desde Unidades en Windows 11
- **WHEN** en Windows 11 se pulsa el engranaje de la cabecera de Unidades
- **THEN** se abre Ajustes con el foco en su primer control, y Esc la cierra devolviendo el foco al engranaje

#### Scenario: Abrir con ⌘, en macOS desde el Explorador
- **WHEN** en macOS, con dos carpetas marcadas para borrar y una carpeta seleccionada en el Explorador, se pulsa ⌘,
- **THEN** se abre Ajustes y, al cerrarla, el Explorador sigue con el mismo foco, la misma selección y las dos carpetas marcadas

#### Scenario: Menú de la app en macOS
- **WHEN** en macOS se elige «Ajustes…» en el menú «Barrendero» mientras se analiza una unidad
- **THEN** se abre Ajustes sobre Analizando y el análisis sigue en curso

#### Scenario: Ajustes ya abierta
- **WHEN** Ajustes está abierta y se pulsa ⌘, otra vez
- **THEN** no se abre un segundo diálogo

### Requirement: Estructura de Ajustes
Ajustes SHALL organizar las preferencias en secciones con título, la primera «General». Cada cambio MUST aplicarse en cuanto se elige, sin botón de guardar, y el diálogo se cierra con un botón «Cerrar» o con Esc. Es un diálogo modal accesible: nombre accesible «Ajustes», foco atrapado mientras está abierto y cada control con su etiqueta.

#### Scenario: Sección General con el idioma
- **WHEN** se abre Ajustes
- **THEN** se ve la sección «General» con los ajustes «Idioma» y «Apariencia» y un botón «Cerrar»

#### Scenario: Sin botón de guardar
- **WHEN** se cambia un ajuste y se cierra Ajustes con Esc
- **THEN** el cambio se mantiene

#### Scenario: Lector de pantalla
- **WHEN** VoiceOver o Narrador llegan a Ajustes
- **THEN** anuncian un diálogo «Ajustes» y, en cada control, su etiqueta y su valor

### Requirement: Ajustes guardados en el equipo
Los ajustes SHALL guardarse en un fichero de la carpeta de configuración de la app del usuario (en macOS bajo `~/Library/Application Support`, en Windows 11 bajo `%APPDATA%`) y leerse al arrancar, antes de mostrar la primera pantalla. El fichero MUST NOT salir del equipo (RNF-6) y su escritura MUST ser atómica, para que un cierre a mitad no lo deje a medias.

#### Scenario: Elección recordada
- **WHEN** se elige un ajuste, se cierra la app y se vuelve a abrir
- **THEN** la app arranca con ese ajuste

#### Scenario: Primera vez
- **WHEN** la app arranca sin fichero de ajustes
- **THEN** usa el valor por defecto de cada ajuste y no crea el fichero hasta que el usuario cambia algo

### Requirement: Fichero de ajustes dañado o desconocido
Si el fichero de ajustes no se puede leer, no tiene el formato esperado o un ajuste tiene un valor desconocido, la app SHALL arrancar con el valor por defecto de lo que no pueda leer, conservar los ajustes que sí entienda y no mostrar ningún error. El siguiente cambio del usuario MUST reescribir el fichero con un contenido válido.

#### Scenario: Fichero dañado
- **WHEN** el fichero de ajustes contiene texto que no es del formato esperado
- **THEN** la app arranca con los valores por defecto, sin mensaje de error

#### Scenario: Valor desconocido de un idioma
- **WHEN** el fichero dice que el idioma elegido es `fr`
- **THEN** la app usa «Igual que el sistema»

#### Scenario: Reparar al cambiar
- **WHEN** con el fichero dañado se elige «English» en Ajustes
- **THEN** el fichero queda con un contenido válido que recuerda «English»

### Requirement: Ajuste que no se puede guardar
Si un ajuste no se puede guardar (carpeta sin permiso de escritura, disco lleno), la app SHALL aplicarlo igualmente durante esta sesión y MUST decir en Ajustes, en el idioma activo, que no se recordará al volver a abrir la app, con el detalle técnico del sistema debajo sin traducir.

#### Scenario: Disco lleno al elegir el idioma
- **WHEN** se elige «English» y el sistema no deja escribir el fichero de ajustes
- **THEN** la interfaz pasa al inglés y Ajustes muestra un aviso en inglés de que la elección no se recordará al volver a abrir Barrendero, con el mensaje del sistema debajo

#### Scenario: Aviso que desaparece al guardar
- **WHEN** tras ese aviso se elige otra opción y esta vez se guarda
- **THEN** el aviso desaparece

### Requirement: Elegir la apariencia
La sección «General» de Ajustes SHALL ofrecer «Apariencia» con tres opciones: «Igual que el sistema» (por defecto), «Claro» y «Oscuro». La elección MUST aplicarse a toda la ventana en cuanto se elige, sin recargar ni perder el estado de la pantalla de debajo, y recordarse entre arranques como el resto de ajustes.

#### Scenario: Opción por defecto
- **WHEN** se abre Ajustes por primera vez
- **THEN** «Apariencia» tiene marcada «Igual que el sistema»

#### Scenario: Elegir «Claro» desde el Explorador
- **WHEN** en macOS con el sistema en oscuro, con una carpeta seleccionada y dos marcadas en el Explorador, se elige «Claro» y se cierra Ajustes
- **THEN** la ventana, el mapa y el propio diálogo están en claro, y el Explorador conserva el foco, la selección y las dos marcadas

#### Scenario: Elección recordada en Windows 11
- **WHEN** en Windows 11 con el modo de aplicaciones en claro se elige «Oscuro», se cierra la app y se vuelve a abrir
- **THEN** la app arranca en oscuro, con la barra de título oscura y sin destello claro al abrir

#### Scenario: Volver a seguir al sistema
- **WHEN** con «Claro» elegido y el sistema en oscuro se elige «Igual que el sistema»
- **THEN** la app pasa al tema oscuro y vuelve a seguir los cambios de apariencia del sistema

#### Scenario: Valor desconocido de la apariencia
- **WHEN** el fichero de ajustes dice que la apariencia elegida es `sepia`
- **THEN** la app usa «Igual que el sistema», conserva el idioma elegido y no muestra ningún error

#### Scenario: No se puede guardar la apariencia
- **WHEN** se elige «Claro» y el sistema no deja escribir el fichero de ajustes
- **THEN** la app pasa al tema claro y Ajustes muestra el aviso de que la elección no se recordará al volver a abrir Barrendero, con el mensaje del sistema debajo
