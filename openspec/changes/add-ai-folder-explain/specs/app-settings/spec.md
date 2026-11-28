# Spec Delta

## MODIFIED Requirements

### Requirement: Estructura de Ajustes
Ajustes SHALL organizar las preferencias en secciones con título, la primera «General» y después «Inteligencia Artificial». Cada cambio MUST aplicarse en cuanto se elige, sin botón de guardar, y el diálogo se cierra con un botón «Cerrar» o con Esc. Es un diálogo modal accesible: nombre accesible «Ajustes», foco atrapado mientras está abierto y cada control con su etiqueta.

#### Scenario: Sección General con el idioma
- **WHEN** se abre Ajustes
- **THEN** se ve la sección «General» con los ajustes «Idioma» y «Apariencia», la sección «Inteligencia Artificial» debajo y un botón «Cerrar»

#### Scenario: Sin botón de guardar
- **WHEN** se cambia un ajuste y se cierra Ajustes con Esc
- **THEN** el cambio se mantiene

#### Scenario: Lector de pantalla
- **WHEN** VoiceOver o Narrador llegan a Ajustes
- **THEN** anuncian un diálogo «Ajustes» y, en cada control, su etiqueta y su valor

## ADDED Requirements

### Requirement: Ajustes de la IA
La sección «Inteligencia Artificial» SHALL ofrecer el interruptor «Usar Claude» (desactivado por defecto), una explicación de qué se envía y de que hace falta Claude Code con una suscripción, y, con la IA activada, el estado de Claude Code y el modelo («Fable», «Opus», «Sonnet», «Haiku»; «Opus» por defecto). Todo MUST recordarse como el resto de ajustes.

#### Scenario: IA desactivada
- **WHEN** se abre Ajustes por primera vez
- **THEN** la sección «Inteligencia Artificial» muestra «Usar Claude» desactivado y la explicación, sin estado de Claude Code ni modelo

#### Scenario: Activar con Claude Code listo en macOS
- **WHEN** en macOS, con Claude Code instalado y con sesión, se activa «Usar Claude»
- **THEN** aparecen «Claude Code 2.1.332 · sesión iniciada» y el modelo con «Opus» marcado

#### Scenario: Claude Code sin sesión en Windows 11
- **WHEN** en Windows 11 se activa «Usar Claude» con Claude Code instalado y sin sesión
- **THEN** el estado dice «Sin sesión iniciada» con las instrucciones para iniciarla, y la IA queda activada igualmente

#### Scenario: Claude Code no encontrado
- **WHEN** se activa «Usar Claude» y no se encuentra Claude Code
- **THEN** el estado dice «No se encuentra Claude Code», con cómo instalarlo y «Comprobar de nuevo», y la IA queda activada igualmente

#### Scenario: Comprobar el estado no gasta uso
- **WHEN** se abre Ajustes con la IA activada
- **THEN** el estado se obtiene sin hacer ninguna consulta a un modelo

#### Scenario: Modelo recordado
- **WHEN** se elige «Sonnet», se cierra la app y se vuelve a abrir
- **THEN** Ajustes › Inteligencia Artificial tiene «Sonnet» marcado

#### Scenario: Valor desconocido del modelo
- **WHEN** el fichero de ajustes dice que el modelo es `gpt`
- **THEN** la app usa «Opus», conserva el resto de ajustes y no muestra ningún error

#### Scenario: Sin datos de la cuenta
- **WHEN** Claude Code informa del correo y la organización de la cuenta
- **THEN** Ajustes no los muestra ni los guarda
