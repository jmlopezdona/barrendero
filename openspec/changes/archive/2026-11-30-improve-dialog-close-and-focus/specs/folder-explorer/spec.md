## MODIFIED Requirements

### Requirement: Avisos del análisis en el Explorador
El acceso a los avisos de la cabecera SHALL abrir el diálogo «Avisos del análisis» (RF-SCN-7) con los avisos de carpetas sin permiso por motivo, como en Analizando, sus rutas agrupadas por motivo y el aviso de lo que no se recorre según el SO. Si hay más carpetas que las listadas, la lista MUST terminar con cuántas más hay. El diálogo MUST cerrarse con Esc, con la X o con «Cerrar» (su botón principal), devolviendo el foco al acceso, y sus textos MUST existir en español y en inglés (RNF-9).

#### Scenario: Aviso de lo que no se recorre
- **WHEN** se abre el diálogo en macOS o en Windows 11
- **THEN** incluye el mismo aviso de otros volúmenes que la pantalla Analizando de ese SO

#### Scenario: Muchas carpetas
- **WHEN** se abre el diálogo de un análisis con 450 carpetas sin permiso de un solo motivo
- **THEN** la lista muestra 200 rutas y termina con «Y 250 más.»

#### Scenario: Cerrar con el teclado
- **WHEN** el diálogo está abierto y el usuario pulsa Esc
- **THEN** se cierra y el foco vuelve al acceso de la cabecera

#### Scenario: Abrir sin nada resaltado
- **WHEN** el usuario abre el diálogo con un clic en el acceso de la cabecera
- **THEN** el foco está en el diálogo, ni «Cerrar» ni las acciones de los avisos salen resaltados, y «Cerrar» se ve como botón principal

### Requirement: Avance del reanálisis de una carpeta en el Explorador
Al volver a analizar una carpeta, el Explorador SHALL mostrar un diálogo modal con el nombre de la carpeta, el avance (ficheros y tamaño contados), la X y «Cancelar»; mientras está abierto no se puede marcar, borrar ni navegar. Cancelar, con «Cancelar», con la X o con Esc, MUST cerrar el diálogo sin cambiar nada de lo que se ve.

#### Scenario: Reanálisis en curso
- **WHEN** el usuario elige «Volver a analizar esta carpeta» en `~/Library`
- **THEN** aparece el diálogo «Volviendo a analizar «Library»» con los ficheros y el tamaño contados hasta ese momento, la X y «Cancelar», y el foco va al diálogo, sin ningún botón resaltado

#### Scenario: Cancelar con Esc
- **WHEN** el usuario pulsa Esc, la X o «Cancelar» durante el reanálisis
- **THEN** se cancela, el diálogo se cierra, el icicle y la lista siguen como estaban y el foco vuelve a donde estaba
