## MODIFIED Requirements

### Requirement: Cabecera del Explorador
La cabecera SHALL mostrar el botón de la app, que vuelve a Unidades y cierra el análisis; el nombre de la unidad; cuánto hace que terminó el análisis (también tras reabrir la app) y cuántos ficheros contó; «Análisis parcial» cuando lo es; el acceso «N carpetas sin acceso» a los avisos del análisis, solo si hay carpetas sin permiso; «Sugerencias», que abre la pantalla Sugerencias del mismo análisis y muestra el total de las sugerencias cuando se conoce; y «Reanalizar», que cierra el análisis y vuelve a analizar la misma unidad.

#### Scenario: Volver a Unidades
- **WHEN** el usuario pulsa el botón de la app
- **THEN** se cierra el análisis, se libera su árbol y se muestra Unidades

#### Scenario: Reanalizar
- **WHEN** el usuario pulsa «Reanalizar»
- **THEN** se cierra el análisis y se abre la pantalla Analizando de la misma unidad

#### Scenario: Análisis reabierto otro día
- **WHEN** el usuario abre con «Ver último análisis» un análisis de «Macintosh HD» que terminó hace 2 días
- **THEN** la cabecera muestra «Analizado hace 2 días» y el número de ficheros de ese análisis

#### Scenario: Análisis con carpetas sin permiso
- **WHEN** se abre el Explorador de un análisis con 214 carpetas sin permiso, recién hecho o reabierto
- **THEN** la cabecera muestra «214 carpetas sin acceso», que se puede activar con el ratón y con el teclado y abre los avisos del análisis

#### Scenario: Análisis sin carpetas sin permiso
- **WHEN** se abre el Explorador de un análisis sin carpetas sin permiso
- **THEN** la cabecera no muestra el acceso a los avisos

#### Scenario: Se borran todas las carpetas sin permiso
- **WHEN** se mueve a la Papelera la única carpeta que contenía las carpetas sin permiso
- **THEN** el acceso desaparece de la cabecera

#### Scenario: Acceso a Sugerencias
- **GIVEN** un análisis de «Macintosh HD» cuyas sugerencias suman 128 GB
- **WHEN** se abre el Explorador
- **THEN** la cabecera muestra «Sugerencias · 128 GB» en cuanto llegan (solo «Sugerencias» mientras tanto, sin hacer esperar al Explorador) y, al activarlo con el ratón o el teclado, se abre la pantalla Sugerencias de ese análisis

#### Scenario: Sin sugerencias
- **WHEN** el análisis no tiene sugerencias o no se han podido calcular
- **THEN** la cabecera muestra «Sugerencias» sin tamaño, y abrirlo lleva a la pantalla con su estado vacío o de error

#### Scenario: Total tras borrar
- **WHEN** se borra desde el Explorador una carpeta que formaba parte de una sugerencia
- **THEN** las sugerencias se vuelven a pedir y el total de «Sugerencias» se actualiza
