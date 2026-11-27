# Spec Delta

## ADDED Requirements

### Requirement: Elegir el idioma
Ajustes SHALL ofrecer, en «Idioma», tres opciones exclusivas: «Igual que el sistema», «Español» y «English». «Igual que el sistema» MUST ser la opción por defecto y decir entre paréntesis el idioma que da el sistema según la regla del idioma inicial. «Español» y «English» se escriben siempre en su propio idioma, sea cual sea el activo. La elección se recuerda entre arranques (ver `app-settings`).

#### Scenario: Opciones en un sistema en español
- **WHEN** el sistema está en español, no se ha elegido nada y se abre Ajustes
- **THEN** «Idioma» ofrece «Igual que el sistema (Español)», marcada, «Español» y «English»

#### Scenario: Opciones en inglés con el sistema en alemán
- **WHEN** el sistema está en alemán, se ha elegido «English» y se abre Ajustes
- **THEN** «Language» ofrece «Same as system (English)», «Español» y «English», marcada

#### Scenario: Elección que manda sobre el sistema
- **WHEN** el sistema está en inglés, se elige «Español» y se vuelve a abrir la app
- **THEN** la app arranca en español

#### Scenario: Volver a seguir al sistema
- **WHEN** se había elegido «English» en un sistema en español y se elige «Igual que el sistema»
- **THEN** la interfaz pasa al español y, en los arranques siguientes, sigue al idioma del sistema

### Requirement: Cambio de idioma en caliente
Al elegir un idioma en Ajustes, la interfaz SHALL pasar a ese idioma en el momento, sin recargar la ventana ni perder el estado (pantalla, análisis en curso, foco, selección, marcadas, vista del mapa). Todo texto visible, incluidos los dibujados en el mapa, los nombres accesibles, los formatos numéricos y el idioma declarado del documento, MUST cambiar a la vez.

#### Scenario: Cambiar en el Explorador
- **WHEN** en el Explorador en español, con una carpeta seleccionada y «Otros ficheros» visible en el mapa, se elige «English» en Ajustes
- **THEN** los textos de la pantalla y del mapa («Other files»), los tamaños («41.2 GB») y el documento (`en`) pasan al inglés, y la selección y el foco siguen igual

#### Scenario: Anuncio al lector de pantalla
- **WHEN** se cambia el idioma con VoiceOver o Narrador activo
- **THEN** a partir de ese momento leen la interfaz con la pronunciación del idioma nuevo

#### Scenario: Elegir el mismo idioma que ya está activo
- **WHEN** el sistema está en español y se pasa de «Igual que el sistema (Español)» a «Español»
- **THEN** la interfaz no cambia y la elección «Español» queda recordada

### Requirement: Menú de la app en macOS en el idioma activo
En macOS, el menú de la app SHALL estar en el idioma activo desde el arranque, con los nombres que macOS usa en ese idioma, e incluir «Ajustes…» (⌘,) en el menú «Barrendero». Al cambiar el idioma en Ajustes, el menú MUST cambiar a la vez. En Windows 11 la ventana no tiene menú de la app.

#### Scenario: Menú en español
- **WHEN** la app arranca en español en macOS
- **THEN** el menú «Barrendero» tiene «Acerca de Barrendero», «Ajustes…», «Ocultar Barrendero» y «Salir de Barrendero», y le siguen «Edición» y «Ventana»

#### Scenario: Menú tras cambiar a inglés
- **WHEN** en macOS se elige «English» en Ajustes
- **THEN** el menú pasa a «About Barrendero», «Settings…», «Hide Barrendero», «Quit Barrendero», «Edit» y «Window», sin reiniciar la app

#### Scenario: Atajos estándar del menú
- **WHEN** en macOS se pulsa ⌘Q o ⌘C en un campo de texto, en cualquiera de los dos idiomas
- **THEN** la app se cierra o el texto se copia, como con el menú de Tauri por defecto

#### Scenario: Windows 11 sin menú
- **WHEN** la app se abre en Windows 11
- **THEN** la ventana no muestra barra de menú y Ajustes se abre con el engranaje

## MODIFIED Requirements

### Requirement: Idioma inicial según el sistema
Al arrancar, si la elección de idioma es «Igual que el sistema» (o no hay elección guardada), la app SHALL usar el primer idioma de la lista de idiomas preferidos del sistema operativo que sea español o inglés, sea cual sea su variante regional. Si ninguno de los idiomas preferidos es español ni inglés, MUST usar el inglés (decisión del usuario). Si hay un idioma elegido en Ajustes, la app MUST arrancar en ese idioma.

#### Scenario: macOS en español
- **WHEN** macOS tiene como idiomas preferidos «Español (España)» e «English»
- **THEN** la app se muestra en español

#### Scenario: Windows 11 en inglés
- **WHEN** Windows 11 tiene como idioma de visualización «English (United Kingdom)»
- **THEN** la app se muestra en inglés

#### Scenario: Variante regional
- **WHEN** el idioma preferido es «Español (México)» (`es-MX`) o «Español (Latinoamérica)» (`es-419`)
- **THEN** la app se muestra en español

#### Scenario: Idioma no disponible antes que uno disponible
- **WHEN** los idiomas preferidos son catalán y después español
- **THEN** la app se muestra en español

#### Scenario: Ningún idioma disponible
- **WHEN** el único idioma preferido es el alemán
- **THEN** la app se muestra en inglés

#### Scenario: El sistema no informa del idioma
- **WHEN** no se puede leer la lista de idiomas del sistema
- **THEN** la app se muestra en inglés

#### Scenario: Idioma elegido en Ajustes
- **WHEN** macOS tiene como idioma preferido «Español (España)» y en Ajustes está elegido «English»
- **THEN** la app arranca en inglés, también el menú de la app

### Requirement: Forzar el idioma en desarrollo
Para desarrollar y probar, SHALL poder simularse el idioma del sistema sin cambiar el del equipo: con el parámetro `?lang=es|en` en el backend simulado y con la variable de entorno `BARRENDERO_LANG=es|en` en las compilaciones de depuración de la app. El valor simulado ocupa el lugar del idioma del sistema, así que un idioma elegido en Ajustes manda sobre él. Las compilaciones de distribución MUST ignorar esa variable.

#### Scenario: Backend simulado en inglés
- **WHEN** se abre la UI con el backend simulado y `?lang=en` en un navegador configurado en español, sin idioma elegido en Ajustes
- **THEN** la interfaz se muestra en inglés y Ajustes ofrece «Same as system (English)»

#### Scenario: Variable en una compilación de distribución
- **WHEN** se arranca una compilación de distribución con `BARRENDERO_LANG=en` en un sistema en español
- **THEN** la app se muestra en español

#### Scenario: Elección en Ajustes con la variable puesta
- **WHEN** se arranca una compilación de depuración con `BARRENDERO_LANG=en` y en Ajustes está elegido «Español»
- **THEN** la app se muestra en español
