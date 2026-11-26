## MODIFIED Requirements

### Requirement: Aviso de lista
La UI SHALL ofrecer un aviso de lista presentacional, sin superficie propia, con icono de aviso (en `accent`) o de información (en `text.secondary`), título, texto y una acción opcional con aspecto de enlace operable con teclado. El aviso MAY llevar además una acción propia (un botón denso), que va en la misma fila que el enlace y antes de él (add-permissions-onboarding).

#### Scenario: Aviso con acción
- **WHEN** se muestra el aviso «37 carpetas sin permiso de lectura» con la acción «Ver lista»
- **THEN** lleva el icono de aviso en `accent` y «Ver lista» se activa con clic, Intro o Espacio y avisa con un callback

#### Scenario: Aviso con una acción propia
- **WHEN** se muestra el aviso «193 carpetas protegidas por macOS» con «Abrir Ajustes del Sistema» y «Ver lista»
- **THEN** «Abrir Ajustes del Sistema» es un botón denso de 36 px de alto a la izquierda de «Ver lista», en la misma fila, y cada uno avisa con su callback

#### Scenario: Aviso informativo
- **WHEN** se muestra el aviso informativo «Se omiten otros volúmenes»
- **THEN** lleva el icono de información en `text.secondary` y ninguna acción

#### Scenario: Avisos en el catálogo
- **WHEN** se abre la sección de componentes de `/catalog` en desarrollo
- **THEN** el aviso de lista aparece en sus variantes de aviso con acción, con acción propia e informativo
