# Spec Delta

## MODIFIED Requirements

### Requirement: Mantener el análisis guardado al día tras borrar
Cada vez que el árbol del análisis abierto cambia por un borrado, un deshacer, un vaciado de la Papelera o el reanálisis de una carpeta, el sistema SHALL volver a guardarlo en segundo plano, sin reanalizar el resto del disco, conservando la fecha del análisis y con el espacio usado esperado al día. Varios cambios seguidos MAY guardarse una sola vez con el estado final.

#### Scenario: Reabrir tras borrar
- **WHEN** el usuario mueve a la Papelera `~/Library/Developer/Xcode/DerivedData` (41,2 GB), cierra la app y abre el último análisis de «Macintosh HD»
- **THEN** `DerivedData` no aparece y `Developer`, `Library` y la raíz tienen 41,2 GB menos

#### Scenario: Deshacer
- **WHEN** el usuario deshace ese borrado y después reabre el último análisis
- **THEN** `DerivedData` vuelve a aparecer con 41,2 GB

#### Scenario: La fecha no cambia
- **WHEN** se borra desde un análisis que terminó hace 2 días
- **THEN** el análisis guardado sigue indicando que se hizo hace 2 días

#### Scenario: Reabrir tras volver a analizar una carpeta
- **WHEN** el usuario vuelve a analizar `~/proyectos/web`, que pasa de 2,1 GB a 300 MB, cierra la app y abre el último análisis
- **THEN** `web` tiene 300 MB, sus antepasados tienen 1,8 GB menos, el análisis sigue indicando su fecha original y el usado esperado guardado es 1,8 GB menor

### Requirement: Fichero dañado o de otra versión
Antes de usar un análisis guardado, el sistema SHALL comprobar que su formato es la versión actual o la anterior (que se abre sin usado esperado) y que el árbol es coherente. Un fichero de otra versión MUST tratarse como si no hubiera análisis guardado; uno dañado MUST rechazarse con el código «dañado», borrarse y dejar la unidad como sin analizar, sin cerrar ni bloquear la app.

#### Scenario: Fichero truncado
- **WHEN** el análisis guardado de `C:` está truncado y el usuario pulsa «Ver último análisis»
- **THEN** la app muestra un aviso de que no se pudo abrir, la tarjeta de `C:` pasa a «Sin analizar» y el resto de la app sigue funcionando

#### Scenario: Formato antiguo
- **WHEN** Barrendero encuentra un análisis guardado con una versión del formato que no entiende
- **THEN** la unidad aparece como «Sin analizar» y analizarla de nuevo sustituye ese fichero

#### Scenario: Análisis guardado antes de apuntar el usado esperado
- **WHEN** el usuario abre un análisis de «Macintosh HD» guardado con la versión anterior del formato
- **THEN** se abre con su árbol y su fecha, sin aviso de desfase, y el siguiente guardado lo escribe con la versión actual

## ADDED Requirements

### Requirement: Espacio usado esperado en el análisis guardado
El análisis guardado SHALL llevar el espacio usado esperado de la unidad (RF-SYN-2), legible sin reconstruir el árbol, y abrirlo MUST devolverlo para comparar con el usado actual. Un análisis abierto desde un fichero de la versión anterior MUST quedarse sin usado esperado también en los guardados siguientes, salvo que se vuelva a analizar la unidad.

#### Scenario: Ida y vuelta
- **WHEN** se guarda un análisis de `C:` con un usado esperado de 300 GB y se vuelve a abrir
- **THEN** el análisis abierto tiene un usado esperado de 300 GB

#### Scenario: Formato anterior reescrito
- **WHEN** se borra desde un análisis abierto de la versión anterior del formato y se vuelve a guardar
- **THEN** el fichero nuevo es de la versión actual y sigue sin usado esperado, así que reabrirlo no avisa de desfase
