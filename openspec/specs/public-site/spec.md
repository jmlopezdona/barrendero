# public-site Specification

## Purpose

Presentar Barrendero a quien todavía no lo tiene, en una web pública, en español o en inglés: qué es, cómo se ve, qué hace y cómo se instala. Debe llevar a la descarga de la última versión publicada y avisar con honestidad de los riesgos y de la privacidad, sin rastrear a quien la visita.

## Requirements

### Requirement: Idiomas de la web
La web SHALL estar en español y en inglés (RF-WEB-1), con una dirección propia por idioma, y cada página MUST mostrarse entera en un solo idioma, incluidos los textos alternativos de las imágenes y los nombres accesibles. Cada página MUST tener un selector para cambiar al otro idioma, que lleve a la misma sección en ese idioma.

#### Scenario: Página en inglés
- **WHEN** se abre la dirección de la web en inglés
- **THEN** todos los textos, los textos alternativos y los nombres accesibles están en inglés, y el documento declara el idioma `en`

#### Scenario: Cambiar de idioma
- **WHEN** en la página en español se elige «EN» en el selector
- **THEN** se abre la página en inglés

### Requirement: Idioma al entrar en la raíz
Al abrir la dirección raíz de la web, la web SHALL llevar a la página del idioma que el visitante eligió antes con el selector, si lo hizo (RF-WEB-1). Si no eligió ninguno, MUST llevar al primer idioma preferido del navegador que sea español o inglés, sea cual sea su variante regional, y MUST llevar al inglés si no hay ninguno de los dos. Sin JavaScript, la raíz MUST ofrecer enlaces a los dos idiomas.

#### Scenario: Navegador en español de México
- **WHEN** un visitante sin idioma elegido y con `es-MX` como idioma preferido abre la raíz
- **THEN** llega a la página en español

#### Scenario: Navegador en alemán
- **WHEN** un visitante sin idioma elegido y con solo `de-DE` como idioma preferido abre la raíz
- **THEN** llega a la página en inglés

#### Scenario: Elección recordada
- **WHEN** un visitante con el navegador en español eligió «EN» en una visita anterior y vuelve a abrir la raíz
- **THEN** llega a la página en inglés

### Requirement: Contenido de la web
La página de cada idioma SHALL explicar qué es Barrendero y en qué sistemas funciona (macOS 13 o posterior y Windows 11 x64), y presentar sus funciones principales: el Explorador con treemap e icicle, el borrado seguro con Papelera y Deshacer, las carpetas protegidas, las sugerencias de limpieza y la IA opcional. MUST incluir las instrucciones de instalación de cada SO y enlazar al código, a la licencia GPL-3.0, a `SECURITY.md` y a los avisos de terceros (RF-WEB-2).

#### Scenario: Funciones en la página
- **WHEN** se abre la página en español
- **THEN** aparecen secciones para el Explorador, el borrado seguro, las sugerencias, la IA opcional, la instalación y la privacidad, y el pie enlaza al repositorio, a la licencia, a `SECURITY.md` y a `THIRD-PARTY-NOTICES.md`

### Requirement: Capturas de la app
La web SHALL mostrar capturas de la app en el tema claro u oscuro del visitante y en el idioma de la página (RF-WEB-2). Las capturas MUST hacerse con datos inventados, nunca con los de un análisis de un disco real.

#### Scenario: Captura en el idioma de la página
- **WHEN** se abre la página en inglés con el sistema en modo oscuro
- **THEN** la captura del Explorador muestra la app en inglés y en el tema oscuro

#### Scenario: Capturas sin datos reales
- **WHEN** se muestra cualquier captura de la app en la web
- **THEN** sus nombres, rutas y tamaños son datos inventados y no los de un análisis de un disco real

### Requirement: Avisos honestos
La web SHALL decir de forma visible que Barrendero borra ficheros: por defecto los manda a la Papelera, pide confirmación y protege las carpetas del sistema, pero el borrado definitivo no se puede deshacer y se distribuye sin garantía (RF-WEB-3). MUST decir que los instaladores no están firmados, con los pasos para abrirlos en cada SO. Mientras la versión publicada sea una *pre-release*, MUST decir que es una beta.

#### Scenario: Aviso de borrado
- **WHEN** se lee la página antes de llegar a la sección de instalación
- **THEN** hay un aviso de que la app borra ficheros, con la Papelera por defecto, la confirmación, las carpetas protegidas y que el borrado definitivo no se puede deshacer

#### Scenario: Instalación en macOS
- **WHEN** se lee la sección de instalación en la parte de macOS
- **THEN** explica que macOS avisa de que no puede comprobar la app y cómo abrirla con «Abrir igualmente» en Ajustes del Sistema › Privacidad y seguridad, y que hace falta «Acceso total al disco» para analizar todo el disco

#### Scenario: Instalación en Windows
- **WHEN** se lee la sección de instalación en la parte de Windows
- **THEN** explica que el instalador es para el usuario, sin administrador, y cómo seguir si SmartScreen dice «Windows protegió su PC» («Más información › Ejecutar de todas formas»)

### Requirement: IA descrita con exactitud
La web SHALL presentar la IA como opcional y desactivada por defecto (RF-WEB-3). MUST explicar que usa el Claude Code del propio usuario con su suscripción, que solo envía nombres y tamaños de carpetas y nunca el contenido de los ficheros, y que nunca marca ni borra nada por su cuenta. MUST NOT usar logotipos ni marcas gráficas de terceros, solo el nombre del producto con su enlace.

#### Scenario: Sección de la IA
- **WHEN** se lee la sección de la IA
- **THEN** dice que hay que activarla en Ajustes, que usa tu Claude Code, qué envía y qué no, y que las sugerencias de Claude nunca vienen seleccionadas

### Requirement: Descarga de la última versión publicada
La web SHALL ofrecer un botón de descarga para macOS y otro para Windows (RF-WEB-4). Cada uno lleva al instalador de ese SO adjunto a la Release más reciente del repositorio que esté publicada, sea o no *pre-release*. Los borradores MUST NOT contar. Cada botón MUST mostrar la versión, y la marca «beta» si la Release es una *pre-release*. Junto a los botones MUST haber un enlace a la lista de Releases.

#### Scenario: Beta publicada
- **WHEN** la Release más reciente publicada es la `v0.9.0`, marcada como *pre-release*, con `Barrendero_0.9.0_macos_universal.dmg` y `Barrendero_0.9.0_windows_x64-setup.exe`
- **THEN** los dos botones están activos, dicen «0.9.0» y «beta», y llevan a esos dos ficheros de la Release

#### Scenario: Borrador más reciente
- **WHEN** hay un borrador `v0.9.1` y la Release publicada más reciente es la `v0.9.0`
- **THEN** los botones llevan a los instaladores de la `v0.9.0`

### Requirement: Descarga no disponible
Si no hay ninguna Release publicada, o si la más reciente no tiene el instalador de un SO, el botón de ese SO SHALL mostrarse desactivado, con el texto «Próximamente» («Coming soon»), sin enlace y anunciado como no disponible (RF-WEB-4). El otro SO MUST NOT verse afectado.

#### Scenario: Sin Releases
- **WHEN** el repositorio no tiene ninguna Release publicada
- **THEN** los dos botones están desactivados con «Próximamente» y no llevan a ninguna parte

#### Scenario: Solo el instalador de macOS
- **WHEN** la Release publicada más reciente solo tiene el `.dmg`
- **THEN** el botón de macOS está activo y el de Windows, desactivado con «Próximamente»

### Requirement: Descargas al día
El estado de los botones SHALL actualizarse cuando se publica, se cambia o se borra una Release, sin que nadie tenga que editar la web (RF-WEB-4). Mientras tanto se ve el estado de la última publicación de la web.

#### Scenario: Se publica la primera Release
- **WHEN** se publica la Release `v0.9.0` con sus dos instaladores y la web tenía los botones desactivados
- **THEN** la web vuelve a publicarse sola y, al terminar, los dos botones están activos con la `0.9.0`

### Requirement: Botón del SO del visitante
La web SHALL destacar el botón de descarga del SO del visitante cuando sea macOS o Windows, sin ocultar el del otro SO (RF-WEB-4). Con otro SO, o sin JavaScript, los dos botones MUST verse igual.

#### Scenario: Visita desde Windows
- **WHEN** se visita la web desde Windows 11
- **THEN** el botón de Windows se muestra como principal y el de macOS sigue visible al lado

#### Scenario: Visita desde Linux
- **WHEN** se visita la web desde Linux
- **THEN** los dos botones se muestran con el mismo peso

### Requirement: Privacidad de la web
La web SHALL funcionar sin analítica, sin cookies y sin peticiones a otros dominios. Las fuentes, las imágenes y los scripts MUST servirse desde la propia web (RF-WEB-5). Lo único que MUST guardar en el navegador es el idioma y el tema elegidos con sus selectores.

#### Scenario: Sin peticiones externas
- **WHEN** se carga cualquier página de la web y se navega por ella
- **THEN** todas las peticiones van al dominio de la web y no se crea ninguna cookie

### Requirement: Accesibilidad y tema de la web
Sin un tema elegido, la web SHALL seguir la apariencia clara u oscura del sistema, con los colores de la app, y MUST cumplir contraste AA en los dos temas (RF-WEB-6). Todo MUST poder usarse con el teclado, con el foco visible. Las imágenes MUST tener texto alternativo y las animaciones MUST desactivarse cuando el sistema pide reducir el movimiento.

#### Scenario: Sistema en claro
- **WHEN** el sistema del visitante está en modo claro
- **THEN** la web se muestra con los colores del tema claro de la app y las capturas en claro

#### Scenario: Reducir movimiento
- **WHEN** el sistema pide reducir el movimiento
- **THEN** la web no anima la entrada de las secciones ni las capturas

#### Scenario: Solo teclado
- **WHEN** se recorre la página con Tab
- **THEN** cada enlace, botón activo y el selector de idioma reciben el foco en orden y con el anillo de foco visible, y los botones desactivados no lo reciben

### Requirement: Interruptor de tema
Cada página SHALL tener, junto al selector de idioma, un interruptor para pasar del tema claro al oscuro y al revés sin cambiar el sistema ni el navegador (RF-WEB-6). La elección MUST recordarse en el navegador y aplicarse antes de pintar la página, también a las capturas. Si el tema elegido coincide con el del sistema, MUST dejar de recordarse y la web vuelve a seguir al sistema. Sin JavaScript, el interruptor MUST NOT mostrarse.

#### Scenario: Pasar a claro
- **WHEN** con el sistema en oscuro se pulsa el interruptor
- **THEN** la web y sus capturas pasan al tema claro, y el interruptor ofrece volver al oscuro

#### Scenario: Elección recordada
- **WHEN** se eligió el tema claro con el sistema en oscuro y se vuelve a abrir la web
- **THEN** la web se muestra en claro desde el primer momento

#### Scenario: Volver al tema del sistema
- **WHEN** con el sistema en oscuro y el tema claro elegido se pulsa el interruptor
- **THEN** la web vuelve al oscuro, deja de recordar una elección y sigue al sistema si este cambia
