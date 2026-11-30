## MODIFIED Requirements

### Requirement: Botones de icono con nombre accesible
Los botones que solo muestran un icono SHALL tener siempre un nombre accesible, en variantes con borde, fantasma y en pista. La variante con borde MUST usar el mismo relleno y el mismo borde que el botón secundario neutro. La variante en pista MUST tener el mismo aspecto que la pista del selector de opciones. Un botón de icono MAY ser de dos estados: entonces MUST anunciar si está pulsado (`aria-pressed`) y distinguir los dos estados por su aspecto con colores de los tokens, sin cambiar su nombre accesible.

#### Scenario: Nombre accesible obligatorio
- **WHEN** se usa un botón de icono sin nombre accesible
- **THEN** la comprobación de tipos de la UI falla

#### Scenario: Lector de pantalla
- **WHEN** un lector de pantalla llega a un botón de icono «Cerrar»
- **THEN** lo anuncia como botón «Cerrar» y el icono no se anuncia

#### Scenario: Con borde
- **WHEN** se muestra un botón de icono con borde junto a un botón secundario
- **THEN** los dos tienen el mismo relleno y el mismo borde

#### Scenario: En pista
- **WHEN** se muestra un botón de icono en pista junto al selector de opciones
- **THEN** los dos tienen el mismo alto, el mismo fondo y el mismo borde de pista, y pulsado el botón tiene el fondo de la opción elegida

#### Scenario: Dos estados
- **WHEN** un botón de icono de dos estados pasa de pulsado a no pulsado
- **THEN** el lector de pantalla lo anuncia con el mismo nombre y su nuevo estado, y el icono y su color cambian

#### Scenario: Dos estados en el catálogo
- **WHEN** se abre `/catalog` en desarrollo
- **THEN** la sección «Componentes» muestra el botón de icono de dos estados en pista, pulsado y sin pulsar, y se puede cambiar con el ratón y con el teclado
