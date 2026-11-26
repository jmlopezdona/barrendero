# Spec Delta

## ADDED Requirements

### Requirement: Icono del diálogo según lo que hace
Un diálogo con icono SHALL mostrarlo en una caja de peligro (`danger.icon-surface` con el icono en `danger`) cuando confirma algo que borra, y en una caja de acento (`accent.icon-surface` con el icono en `accent`) cuando no borra nada, para no alarmar donde no hay riesgo. Los dos colores salen de tokens.

#### Scenario: Vaciar la Papelera
- **WHEN** se abre la confirmación de vaciar la Papelera
- **THEN** su icono de papelera está en la caja de peligro

#### Scenario: Sin acceso a la Papelera
- **WHEN** se abre el diálogo que ofrece abrir la Papelera en Finder porque Barrendero no la puede leer
- **THEN** su icono de candado está en la caja de acento y el diálogo no tiene ningún botón de peligro
