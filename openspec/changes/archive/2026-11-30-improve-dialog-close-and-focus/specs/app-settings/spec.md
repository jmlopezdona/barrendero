## MODIFIED Requirements

### Requirement: Abrir Ajustes
La app SHALL tener una pantalla Ajustes que se abre como diálogo sobre la pantalla actual desde un botón con el icono de engranaje en la cabecera de Unidades y del Explorador, en los dos sistemas. En macOS MUST abrirse también con «Ajustes…» del menú de la app y con ⌘,. Al abrirse, el foco MUST ir al propio diálogo, sin ninguna opción ni botón enfocados ni resaltados. Abrir y cerrar Ajustes MUST NOT cambiar el estado de la pantalla de debajo.

#### Scenario: Abrir desde Unidades en Windows 11
- **WHEN** en Windows 11 se pulsa el engranaje de la cabecera de Unidades
- **THEN** se abre Ajustes con el foco en el diálogo, sin ninguna opción resaltada; el primer Tab lleva a la X, y Esc la cierra devolviendo el foco al engranaje

#### Scenario: Abrir con ⌘, en macOS desde el Explorador
- **WHEN** en macOS, con dos carpetas marcadas para borrar y una carpeta seleccionada en el Explorador, se pulsa ⌘,
- **THEN** se abre Ajustes sin ninguna opción resaltada y, al cerrarla, el Explorador sigue con el mismo foco, la misma selección y las dos carpetas marcadas

#### Scenario: Menú de la app en macOS
- **WHEN** en macOS se elige «Ajustes…» en el menú «Barrendero» mientras se analiza una unidad
- **THEN** se abre Ajustes sobre Analizando y el análisis sigue en curso

#### Scenario: Ajustes ya abierta
- **WHEN** Ajustes está abierta y se pulsa ⌘, otra vez
- **THEN** no se abre un segundo diálogo

### Requirement: Estructura de Ajustes
Ajustes SHALL organizar las preferencias en secciones con título, la primera «General» y después «Inteligencia Artificial». Cada cambio MUST aplicarse en cuanto se elige, sin botón de guardar, y el diálogo se cierra con la X de arriba a la derecha, con el botón «Cerrar» de abajo, que es su botón principal, o con Esc. Es un diálogo modal accesible: nombre accesible «Ajustes», foco atrapado mientras está abierto y cada control con su etiqueta.

#### Scenario: Sección General con el idioma
- **WHEN** se abre Ajustes
- **THEN** se ve la X arriba a la derecha, la sección «General» con los ajustes «Idioma» y «Apariencia», la sección «Inteligencia Artificial» debajo y un botón «Cerrar» principal

#### Scenario: Sin botón de guardar
- **WHEN** se cambia un ajuste y se cierra Ajustes con Esc
- **THEN** el cambio se mantiene

#### Scenario: Cerrar con la X
- **WHEN** se cambia un ajuste y se cierra Ajustes con la X
- **THEN** el cambio se mantiene y el foco vuelve a quien abrió Ajustes

#### Scenario: Lector de pantalla
- **WHEN** VoiceOver o Narrador llegan a Ajustes
- **THEN** anuncian un diálogo «Ajustes» y, en cada control, su etiqueta y su valor
