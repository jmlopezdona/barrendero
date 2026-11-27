# Spec Delta

## ADDED Requirements

### Requirement: Reparto del ancho entre el icicle y el panel
Cuando el icicle (640 px como mínimo) y el panel derecho (360 px como mínimo) caben lado a lado, el Explorador SHALL darle al panel, mientras el usuario no haya elegido otro ancho, el 25 % del ancho del Explorador, entre 360 px y 720 px, y el resto al icicle (RF-EXP-4). Si no caben, el panel MUST ir bajo el icicle, a todo el ancho y sin divisor.

#### Scenario: Ventana de 1440 px
- **WHEN** la ventana mide 1440 × 900 y el usuario no ha elegido un ancho
- **THEN** el panel mide 360 px, como hasta ahora

#### Scenario: Monitor grande
- **WHEN** la ventana mide 2560 × 1440 y el usuario no ha elegido un ancho
- **THEN** el panel mide el 25 % del ancho del Explorador (unos 620 px) y el icicle ocupa el resto

#### Scenario: Ventana muy ancha
- **WHEN** el Explorador mide más de 2880 px de ancho
- **THEN** el panel se queda en 720 px

#### Scenario: Ventana estrecha
- **WHEN** la ventana mide 960 px de ancho, el mínimo de la app
- **THEN** el panel va bajo el icicle a todo el ancho y no hay divisor

### Requirement: Ancho del panel arrastrable
Con el icicle y el panel lado a lado, el Explorador SHALL mostrar entre ambos un divisor vertical que cambia el ancho del panel al arrastrarlo: entre 360 px y el ancho que deja al icicle 640 px. El icicle MUST redibujarse con su nuevo ancho mientras se arrastra, sin animación. Un doble clic en el divisor MUST devolver el panel a su ancho automático.

#### Scenario: Ensanchar el panel
- **WHEN** la ventana mide 1440 px y el usuario arrastra el divisor 200 px hacia la izquierda
- **THEN** el panel mide 560 px y el icicle se estrecha en la misma medida

#### Scenario: Más allá de los límites
- **WHEN** el usuario arrastra el divisor más allá del mínimo del panel o del mínimo del icicle
- **THEN** el panel se queda en 360 px o en el ancho que deja al icicle 640 px, sin pasar de ahí

#### Scenario: Doble clic
- **WHEN** el usuario ha ensanchado el panel y hace doble clic en el divisor
- **THEN** el panel vuelve a su ancho automático

#### Scenario: Puntero sobre el divisor
- **WHEN** el puntero pasa sobre el hueco entre el icicle y el panel
- **THEN** el cursor indica redimensionar en horizontal y el divisor se resalta

#### Scenario: Igual en Windows 11
- **WHEN** el Explorador se abre en Windows 11 con la ventana a 1440 px
- **THEN** el divisor, sus límites y el doble clic se comportan como en macOS

### Requirement: Teclado del divisor del panel
El divisor SHALL ser un punto de tabulación propio entre el icicle y el panel, anunciado como separador vertical con el nombre «Ancho del panel» y el valor actual (RNF-7): ←/→ mueven el borde 16 px (64 px con Mayús), Fin lleva el panel al máximo e Inicio lo devuelve al ancho automático. Al tener el foco, MUST mostrarse resaltado con el foco visible.

#### Scenario: Ensanchar con el teclado
- **WHEN** el divisor tiene el foco con el panel en 360 px y el usuario pulsa ← tres veces
- **THEN** el panel mide 408 px y el lector de pantalla anuncia el nuevo valor

#### Scenario: Paso grande y extremos
- **WHEN** el usuario pulsa Mayús+→ con el panel en 400 px, y después Fin
- **THEN** el panel pasa a 360 px (el mínimo) y después al máximo

#### Scenario: Volver al automático con el teclado
- **WHEN** el panel tiene un ancho elegido y el usuario pulsa Inicio con el divisor enfocado
- **THEN** el panel vuelve a su ancho automático

#### Scenario: En inglés
- **WHEN** el idioma activo es el inglés
- **THEN** el divisor se anuncia como «Panel width»

### Requirement: Ancho del panel recordado
El ancho elegido con el divisor SHALL guardarse en la UI como proporción del ancho del Explorador y aplicarse en los siguientes Explorador y arranques. Con otro ancho de ventana, la proporción guardada MUST ajustarse a los mínimos sin cambiar lo guardado. Volver al ancho automático MUST borrar lo guardado.

#### Scenario: Al reabrir la app
- **WHEN** el usuario ensancha el panel, cierra la app y vuelve a abrir un análisis con la ventana del mismo tamaño
- **THEN** el panel tiene el ancho que eligió

#### Scenario: Otra ventana
- **WHEN** el panel se dejó en el 40 % con una ventana de 2560 px y ahora la ventana mide 1440 px
- **THEN** el panel mide el 40 % del Explorador si deja al icicle 640 px, o el ancho que se los deja si no

#### Scenario: Ventana estrecha y de nuevo ancha
- **WHEN** el usuario estrecha la ventana hasta que el panel baja bajo el icicle y luego la vuelve a ensanchar
- **THEN** el panel vuelve al lado del icicle con la proporción guardada

#### Scenario: Volver al automático
- **WHEN** el usuario vuelve al ancho automático y reabre la app en un monitor grande
- **THEN** el panel tiene el 25 % del ancho, entre 360 px y 720 px
