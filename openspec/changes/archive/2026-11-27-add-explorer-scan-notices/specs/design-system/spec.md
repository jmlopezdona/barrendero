## ADDED Requirements

### Requirement: Lista de carpetas sin permiso
La UI SHALL ofrecer una lista de carpetas sin permiso agrupada por motivo, sobre `bg.code`: cada grupo con su título (solo si hay varios grupos), las rutas en monoespaciada recortadas con «…» (completas en el `title`) y, si se han dejado rutas fuera, una línea con cuántas más hay. La lista MUST tener alto máximo (`dialog.list-max`), desplazamiento propio y foco de teclado para desplazarla. Es presentacional: recibe los textos ya escritos y la usan Analizando y el Explorador.

#### Scenario: Dos motivos
- **WHEN** recibe 193 carpetas protegidas por macOS (4 listadas) y 21 sin permiso de lectura (3 listadas)
- **THEN** muestra los dos grupos con su título, `~/Library/Mail` con su ruta completa en el `title`, «Y 189 más.» y «Y 18 más.»

#### Scenario: Un solo motivo
- **WHEN** recibe solo las carpetas sin permiso de lectura de Windows, todas listadas
- **THEN** no muestra título de grupo ni línea de «más»

#### Scenario: Con el teclado
- **WHEN** el usuario llega a la lista con Tab
- **THEN** la lista recibe el foco y se puede desplazar con las flechas

#### Scenario: En el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra la lista con dos motivos y con uno solo

## MODIFIED Requirements

### Requirement: Botones
La UI SHALL ofrecer botones de acción en las variantes principal, secundaria, fantasma y peligro, con estados hover, foco, deshabilitado y cargando, un área de clic mínima de `target.min` (o `target.dense` en listas densas) y, opcionalmente, un icono decorativo antes del texto, del color del texto o, si se pide, en `accent`. Un botón cargando o deshabilitado MUST NOT ejecutar su acción.

#### Scenario: Botón deshabilitado
- **WHEN** el usuario hace clic o pulsa Intro sobre un botón deshabilitado
- **THEN** no se ejecuta la acción y el botón se muestra con `accent.disabled-surface` y `accent.disabled-text` (principal) o con `text.disabled`

#### Scenario: Botón cargando
- **WHEN** un botón está en estado cargando
- **THEN** muestra un indicador de actividad, mantiene su ancho, se anuncia como ocupado (`aria-busy`) y no ejecuta la acción al pulsarlo

#### Scenario: Activar con teclado
- **WHEN** un botón habilitado tiene el foco y el usuario pulsa Intro o Espacio
- **THEN** se ejecuta su acción, igual que con un clic

#### Scenario: Botón con icono
- **WHEN** se muestra un botón fantasma denso con el icono `arrow-up` y el texto «Users»
- **THEN** el icono va antes del texto con el tamaño y el color del texto del botón, no se anuncia al lector de pantalla y el texto se recorta con puntos suspensivos si no cabe

#### Scenario: Icono en acento
- **WHEN** se muestra un botón fantasma denso con el icono `circle-alert` en acento y el texto «214 carpetas sin acceso»
- **THEN** el icono se pinta en `accent` y el texto conserva el color del botón
