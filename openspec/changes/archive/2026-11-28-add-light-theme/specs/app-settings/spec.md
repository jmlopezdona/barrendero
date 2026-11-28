## ADDED Requirements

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

## MODIFIED Requirements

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
