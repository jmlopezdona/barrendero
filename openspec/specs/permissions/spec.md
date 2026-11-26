# permissions Specification

## Purpose
Saber con qué permisos se ejecuta Barrendero y guiar al usuario para concederlos cuando hacen falta: «Acceso total al disco» en macOS, con un banner en Unidades, y relanzar como administrador en Windows para leer las carpetas restringidas, sin cambiar nada ni hacer llamadas de red (RF-PER-1, RF-PER-2).

## Requirements

### Requirement: Estado de los permisos del proceso
La app SHALL informar a la UI del estado de los permisos con los que se está ejecutando, sin modificar nada ni hacer llamadas de red (RF-PER-1, RF-PER-2, RNF-6): en macOS, si tiene «Acceso total al disco» (`granted`, `missing` o `unknown` cuando no hay ninguna ruta protegida por la privacidad que permita comprobarlo); en Windows, si se ejecuta como administrador (elevada) o no. La comprobación MUST tardar menos de 1 s y MUST poder repetirse en cualquier momento con el resultado actual.

#### Scenario: macOS sin «Acceso total al disco»
- **WHEN** en macOS Barrendero no tiene «Acceso total al disco» y la carpeta personal contiene rutas protegidas por la privacidad (`~/Library/Mail`, `~/Library/Safari`…)
- **THEN** el estado es `missing`

#### Scenario: macOS con «Acceso total al disco»
- **WHEN** en macOS Barrendero tiene «Acceso total al disco»
- **THEN** el estado es `granted`

#### Scenario: macOS sin nada que comprobar
- **WHEN** ninguna de las rutas que se usan para comprobarlo existe
- **THEN** el estado es `unknown` y la app se comporta como con el permiso concedido: no muestra el banner

#### Scenario: Windows sin elevar
- **WHEN** en Windows 11 Barrendero se ejecuta como el usuario, sin elevar
- **THEN** el estado indica que no está elevada y que se puede relanzar como administrador

#### Scenario: Windows elevada
- **WHEN** en Windows 11 Barrendero se ejecuta como administrador
- **THEN** el estado indica que está elevada y la app no ofrece «Ejecutar como administrador» en ningún sitio

### Requirement: Banner de «Acceso total al disco» en Unidades
En macOS, cuando falta «Acceso total al disco», la pantalla Unidades SHALL mostrar sobre la lista un banner «Concede «Acceso total al disco» a Barrendero» con el motivo y las acciones «Abrir Ajustes del Sistema» y «Ahora no» (RF-PER-1). «Ahora no» MUST ocultarlo y recordarlo entre arranques. En Windows 11, Unidades MUST NOT mostrar ningún banner de permisos.

#### Scenario: Primer arranque sin el permiso
- **WHEN** en macOS se abre Unidades sin «Acceso total al disco» y el banner no se ha cerrado nunca
- **THEN** el banner aparece sobre la lista de unidades con el texto «Sin este permiso macOS oculta parte de ~/Library, Mail y Mensajes, y el análisis se queda corto en el espacio usado», «Abrir Ajustes del Sistema» y «Ahora no»

#### Scenario: Con el permiso
- **WHEN** en macOS se abre Unidades con el permiso concedido o con el estado `unknown`
- **THEN** no aparece el banner

#### Scenario: Cerrar el banner
- **WHEN** el usuario pulsa «Ahora no», cierra la app y la vuelve a abrir sin haber concedido el permiso
- **THEN** el banner no vuelve a aparecer y el foco pasa al título de la pantalla al cerrarlo

#### Scenario: Windows 11
- **WHEN** se abre Unidades en Windows 11, elevada o no
- **THEN** no aparece ningún banner de permisos

### Requirement: Abrir Ajustes del Sistema y reabrir la app
En macOS, «Abrir Ajustes del Sistema» SHALL abrir Ajustes del Sistema en Privacidad y seguridad › «Acceso total al disco» (RF-PER-1). Al volver a la ventana de Barrendero, la app SHALL comprobar otra vez el permiso y, si sigue faltando tras abrir Ajustes, MUST ofrecer «Reabrir Barrendero». Si Ajustes no se puede abrir, la app MUST avisarlo sin cerrar el banner.

#### Scenario: Abrir el panel del permiso
- **WHEN** el usuario pulsa «Abrir Ajustes del Sistema»
- **THEN** se abre Ajustes del Sistema en el panel «Acceso total al disco» y Barrendero no cambia de pantalla

#### Scenario: Permiso concedido sin reabrir
- **WHEN** el usuario concede el permiso en Ajustes, vuelve a Barrendero y la comprobación da `granted`
- **THEN** el banner desaparece

#### Scenario: Permiso que necesita reabrir la app
- **WHEN** el usuario vuelve a Barrendero tras abrir Ajustes y la comprobación sigue dando `missing`
- **THEN** el banner dice «Si ya lo has concedido, reabre Barrendero para que surta efecto» y muestra «Reabrir Barrendero» además de «Abrir Ajustes del Sistema»
- **AND** «Reabrir Barrendero» cierra la app y la abre de nuevo en Unidades

#### Scenario: No se pudo abrir Ajustes
- **WHEN** el sistema rechaza abrir Ajustes del Sistema
- **THEN** aparece un aviso «No se pudo abrir Ajustes del Sistema» y el banner sigue visible

### Requirement: Relanzar como administrador en Windows
En Windows 11, sin elevar, «Ejecutar como administrador» SHALL pedir confirmación antes de nada (RF-PER-2). Al confirmar, la app MUST pedir la elevación al sistema (UAC) y cerrarse solo si se concede; la app elevada abre en Unidades. Si la UAC se rechaza o falla, la app MUST seguir como estaba y avisarlo.

#### Scenario: Confirmación
- **WHEN** el usuario pulsa «Ejecutar como administrador»
- **THEN** un diálogo explica que Barrendero se cerrará y se abrirá como administrador, que se detendrá el análisis en curso si lo hay y que las unidades de red conectadas pueden no aparecer, con «Abrir como administrador» y «Cancelar»

#### Scenario: Relanzar con éxito
- **WHEN** el usuario confirma «Ejecutar como administrador» y acepta la UAC
- **THEN** se abre una nueva Barrendero elevada en Unidades y la anterior se cierra

#### Scenario: Cancelar la confirmación
- **WHEN** el usuario pulsa «Cancelar» o Esc en el diálogo de confirmación
- **THEN** el diálogo se cierra, nada cambia y el foco vuelve a la acción que lo abrió

#### Scenario: UAC rechazada
- **WHEN** el usuario confirma pero rechaza la UAC
- **THEN** Barrendero sigue abierta sin elevar, el análisis en curso continúa y aparece el aviso «No se ha concedido el permiso de administrador»

#### Scenario: Elevada
- **WHEN** la app ya está elevada
- **THEN** «Ejecutar como administrador» no aparece en ninguna pantalla

### Requirement: Textos y accesibilidad de los permisos
Los textos de los permisos SHALL existir en español y en inglés con el glosario de `docs/04-diseno-ui.md` §2.9 (RNF-9). El banner y la confirmación MUST ser operables con teclado, el banner MUST ser una región con nombre y los cambios de estado MUST anunciarse al lector de pantalla (RNF-7).

#### Scenario: App en inglés
- **WHEN** la app está en inglés en macOS sin el permiso
- **THEN** el banner dice «Give Barrendero Full Disk Access» con «Open System Settings» y «Not now»

#### Scenario: Windows en inglés
- **WHEN** la app está en inglés en Windows 11 sin elevar y hay carpetas sin permiso
- **THEN** la acción dice «Run as administrator»

#### Scenario: Anuncios
- **WHEN** el permiso pasa a concedido, Ajustes no se puede abrir o se rechaza la UAC
- **THEN** el lector de pantalla anuncia el cambio sin mover el foco

#### Scenario: Teclado
- **WHEN** el usuario recorre Unidades con Tab
- **THEN** llega a «Abrir Ajustes del Sistema» y «Ahora no» antes que a las tarjetas de las unidades, y ambos se activan con Intro o Espacio
