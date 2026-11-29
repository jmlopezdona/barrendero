## MODIFIED Requirements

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

### Requirement: Tamaño declarado de un análisis guardado
Un análisis guardado que declara un tamaño descomprimido mayor que el que puede ocupar su número de nodos MUST tratarse como dañado antes de descomprimirlo, sin reservar esa memoria.

#### Scenario: Tamaño declarado desproporcionado
- **WHEN** un análisis guardado de 10 nodos declara un cuerpo descomprimido de 8 GB
- **THEN** se rechaza como dañado sin descomprimirlo, la unidad pasa a «Sin analizar» y el uso de memoria de la app no crece
