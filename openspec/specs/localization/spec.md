# localization Specification

## Purpose

Mostrar la interfaz en español o en inglés según el idioma del sistema, con los formatos numéricos, los nombres de las cosas del sistema operativo y los mensajes de error de ese idioma, para que cada usuario use la app en su lengua.

## Requirements

### Requirement: Idiomas de la interfaz
La interfaz SHALL estar disponible en español y en inglés (RNF-9). Todo el texto visible y todo nombre accesible (etiquetas, avisos para el lector de pantalla, títulos de botones) MUST mostrarse en el idioma activo, sin mezclar idiomas en una misma pantalla. Los nombres que vienen del sistema (nombres de volumen, rutas, sistemas de ficheros) se muestran tal cual.

#### Scenario: Pantalla Unidades en inglés
- **WHEN** el idioma activo es el inglés y se abre la pantalla Unidades con «Macintosh HD» sin analizar
- **THEN** el título, el subtítulo de la tarjeta, el estado «Not scanned», el botón «Scan» y el espacio libre están en inglés, y «Macintosh HD» y «APFS» se muestran sin cambios

#### Scenario: Pantalla Analizando en español
- **WHEN** el idioma activo es el español y hay un análisis en curso
- **THEN** todos los textos de la pantalla, incluidos los avisos y lo que se anuncia al lector de pantalla, están en español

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

### Requirement: Formatos numéricos del idioma activo
Los tamaños, porcentajes, contadores y velocidades SHALL usar el formato del idioma activo: coma decimal y punto de miles en español, punto decimal y coma de miles en inglés, siempre con GB decimales.

#### Scenario: Tamaño y contador en español
- **WHEN** el idioma activo es el español y se muestran 41,2 GB y 1 284 311 ficheros
- **THEN** se ven como «41,2 GB» y «1.284.311»

#### Scenario: Tamaño y contador en inglés
- **WHEN** el idioma activo es el inglés y se muestran 41,2 GB y 1 284 311 ficheros
- **THEN** se ven como «41.2 GB» y «1,284,311»

### Requirement: Textos que dependen del sistema operativo
Los textos que nombran elementos del sistema operativo SHALL usar el nombre que ese sistema les da en el idioma activo, según el glosario de `docs/04-diseno-ui.md`.

#### Scenario: Aviso de lo que no se recorre en macOS, en inglés
- **WHEN** el idioma activo es el inglés y la pantalla Analizando muestra el aviso de lo que no se recorre en macOS
- **THEN** el aviso habla de «volumes» y «APFS firmlinks» en inglés

#### Scenario: Aviso de lo que no se recorre en Windows 11, en español
- **WHEN** el idioma activo es el español y la pantalla Analizando muestra el aviso de lo que no se recorre en Windows 11
- **THEN** el aviso habla de «unidades montadas en carpetas, enlaces simbólicos y uniones» en español

#### Scenario: Papelera según el sistema
- **WHEN** un texto nombra la papelera del sistema
- **THEN** en macOS dice «Papelera» en español y «Trash» en inglés, y en Windows 11 dice «Papelera de reciclaje» en español y «Recycle Bin» en inglés

### Requirement: Errores del backend en el idioma activo
Cuando el backend rechaza una petición o un análisis falla, la UI SHALL explicar el motivo en el idioma activo. El backend MUST comunicar el motivo como un código, no como un texto en un idioma concreto. Los detalles técnicos que da el sistema operativo se pueden mostrar como los da, siempre bajo un título y un texto en el idioma activo.

#### Scenario: Análisis rechazado en inglés
- **WHEN** el idioma activo es el inglés y se pide analizar una unidad mientras otro análisis está en curso
- **THEN** la pantalla muestra en inglés que ya hay un análisis en curso

#### Scenario: Unidad que ya no está, en español
- **WHEN** el idioma activo es el español y se pide analizar una unidad que ya no está montada
- **THEN** la pantalla explica en español que la unidad ya no está conectada

#### Scenario: Fallo al leer las unidades
- **WHEN** el sistema no deja leer la lista de unidades y da un detalle técnico en su propio idioma
- **THEN** el título y la explicación del error están en el idioma activo y el detalle técnico aparece debajo sin traducir

### Requirement: Idioma declarado para la accesibilidad
El documento de la interfaz SHALL declarar el idioma activo (`es` o `en`), para que los lectores de pantalla (VoiceOver, Narrador) lo lean con la pronunciación correcta (RNF-7).

#### Scenario: Idioma declarado en inglés
- **WHEN** la app arranca en inglés
- **THEN** el documento declara el idioma `en` antes de mostrar la primera pantalla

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
