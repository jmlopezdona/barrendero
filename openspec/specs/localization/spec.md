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
Al arrancar, la app SHALL usar el primer idioma de la lista de idiomas preferidos del sistema operativo que sea español o inglés, sea cual sea su variante regional. Si ninguno de los idiomas preferidos es español ni inglés, MUST usar el inglés (decisión del usuario).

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
Para desarrollar y probar, SHALL poder forzarse el idioma sin cambiar el del sistema: con el parámetro `?lang=es|en` en el backend simulado y con la variable de entorno `BARRENDERO_LANG=es|en` en las compilaciones de depuración de la app. Las compilaciones de distribución MUST ignorar esa variable.

#### Scenario: Backend simulado en inglés
- **WHEN** se abre la UI con el backend simulado y `?lang=en` en un navegador configurado en español
- **THEN** la interfaz se muestra en inglés

#### Scenario: Variable en una compilación de distribución
- **WHEN** se arranca una compilación de distribución con `BARRENDERO_LANG=en` en un sistema en español
- **THEN** la app se muestra en español
