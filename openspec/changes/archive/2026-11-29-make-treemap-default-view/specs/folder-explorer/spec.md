# Spec Delta

## MODIFIED Requirements

### Requirement: Selector Icicle / Treemap
El Explorador SHALL ofrecer, junto a la ruta de navegación, un selector «Treemap» / «Icicle», con el treemap como primera opción, que cambia el mapa dibujado sin cambiar nada más (RF-EXP-8): foco, selección, marcadas, tarjeta, lista, «Para borrar» y leyenda MUST quedar igual. Al cambiar, MUST pedir al backend solo la vista del mismo foco con la profundidad del mapa elegido (4 niveles el icicle, 5 el treemap).

#### Scenario: Pasar al treemap con una selección y marcadas
- **WHEN** el foco es `Users`, la selección es `Library` y `Caches` está marcada, y el usuario elige «Treemap»
- **THEN** el treemap muestra `Users` como foco, `Library` con el anillo de seleccionado y `Caches` rayada, y la tarjeta, la lista y «Para borrar» no cambian

#### Scenario: Volver al icicle
- **WHEN** el usuario está en el treemap con el foco en `Downloads` y elige «Icicle»
- **THEN** el icicle muestra `Downloads` como foco con la misma selección

#### Scenario: Volver al icicle con un bloque que solo tiene el treemap
- **WHEN** el foco es `Macintosh HD` en el treemap, la selección es `DerivedData` (quinto nivel) y el usuario elige «Icicle»
- **THEN** el icicle muestra `Macintosh HD` como foco y la selección pasa a `Library`, su carpeta más cercana con bloque en el icicle

#### Scenario: Selector en inglés
- **WHEN** el idioma activo es el inglés
- **THEN** el selector se anuncia como «Map view» con las opciones «Treemap» e «Icicle», en ese orden

#### Scenario: Orden de las opciones
- **WHEN** el usuario mira el selector o lo recorre con el lector de pantalla
- **THEN** «Treemap» es la primera opción, a la izquierda, e «Icicle» la segunda

#### Scenario: Inicio y Fin en el selector
- **WHEN** el foco de teclado está en el selector y el usuario pulsa Inicio y después Fin
- **THEN** Inicio elige el treemap y Fin el icicle, y el foco sigue a la opción elegida

### Requirement: Vista del mapa recordada
La vista elegida en el selector SHALL recordarse entre arranques de la app y aplicarse a cualquier análisis que se abra después. Sin preferencia guardada, o con una ilegible, el Explorador MUST abrir con el treemap.

#### Scenario: Reabrir la app
- **WHEN** el usuario elige «Icicle», cierra la app y vuelve a abrir un análisis
- **THEN** el Explorador abre con el icicle

#### Scenario: Primera vez
- **WHEN** el usuario abre el Explorador sin haber elegido nunca una vista
- **THEN** el Explorador abre con el treemap

#### Scenario: Preferencia ilegible
- **WHEN** la vista guardada no es ni el icicle ni el treemap, o no se puede leer
- **THEN** el Explorador abre con el treemap y la app no falla

#### Scenario: Quien ya eligió el icicle
- **WHEN** el usuario eligió «Icicle» antes de este cambio y abre un análisis con la nueva versión
- **THEN** el Explorador abre con el icicle
