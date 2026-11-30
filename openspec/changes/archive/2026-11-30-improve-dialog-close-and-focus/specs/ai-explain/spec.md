## MODIFIED Requirements

### Requirement: Consulta en curso y cancelación
Mientras Claude responde, la app SHALL mostrar «Preguntando a Claude…» con la carpeta, el modelo y el tiempo transcurrido, y un botón «Cancelar» que MUST terminar el proceso de Claude Code sin guardar nada; la X del diálogo y Esc MUST hacer lo mismo que «Cancelar». Solo MUST haber una consulta en curso a la vez.

#### Scenario: Cancelar
- **WHEN** durante una consulta el usuario pulsa «Cancelar»
- **THEN** el proceso de Claude Code termina, el diálogo se cierra y el informe guardado anterior de esa carpeta, si lo había, sigue igual

#### Scenario: Cancelar con la X
- **WHEN** durante una consulta el usuario activa la X del diálogo
- **THEN** pasa lo mismo que con «Cancelar»: el proceso de Claude Code termina sin guardar nada y el diálogo se cierra

#### Scenario: Segunda consulta
- **WHEN** hay una consulta en curso y el usuario abre el menú de otra carpeta
- **THEN** «¿Qué es esto?» aparece deshabilitado con el motivo «Ya hay una consulta en curso»

#### Scenario: Tiempo agotado
- **WHEN** Claude Code no termina dentro del tiempo máximo de la consulta
- **THEN** la app termina el proceso y muestra el error de tiempo agotado con «Reintentar»

### Requirement: Ver lo que se envió
Cada informe SHALL ofrecer «Ver lo que se envió», que muestra el resumen exacto que recibió Claude, en solo lectura, en un diálogo que se cierra con la X, con Esc o con «Cerrar», que es su botón principal.

#### Scenario: Revisar el envío
- **WHEN** el usuario pulsa «Ver lo que se envió» en un informe
- **THEN** ve el resumen enviado, con las carpetas, ficheros y tamaños, y sin contenido de ficheros, con «Cerrar» como botón principal y sin ningún botón resaltado al abrir
