# Proposal

## Why

En macOS, sin «Acceso total al disco», el sistema oculta parte de `~/Library`, Mail, Mensajes o Safari (193 carpetas en el MacBook) y el análisis se queda corto sin que el usuario sepa por qué ni cómo arreglarlo; en Windows, las carpetas restringidas solo se leen como administrador. Hoy el aviso de Analizando mezcla las carpetas que un permiso resolvería (la privacidad de macOS, que da `EPERM`) con las que ningún permiso arregla (de otros usuarios o del sistema, `EACCES`), y la app no ofrece ningún camino para conceder el permiso. Es el change 3.2 del hito 3 (`docs/03-planificacion.md`), pendiente desde 1.2.

## What Changes

- **Núcleo**: cada carpeta sin permiso guarda el motivo: `restricted` (macOS, `EPERM`: la privacidad de macOS, que resuelve «Acceso total al disco», o SIP, que no lo resuelve nada), `denied` (`EACCES` en macOS, `ERROR_ACCESS_DENIED` en Windows) u `other`. La clasificación es código puro probado con errores sintéticos. El análisis guardado conserva el motivo (bandera nueva, compatible con los ficheros ya guardados).
- **Núcleo**: detección de «Acceso total al disco» en macOS sondeando rutas protegidas por TCC (`granted`, `missing` o `unknown` si no hay ninguna que sondear), y del token elevado en Windows. La decisión vive en código puro; `sys/` solo traduce lo que dice el SO.
- **App**: comandos `check_permissions` (estado de permisos del proceso), `open_permission_settings` (macOS: panel «Acceso total al disco» de Ajustes del Sistema), `restart_app` (macOS: reabrir Barrendero para que el permiso surta efecto) y `relaunch_elevated` (Windows: `runas`; si el usuario cancela la UAC, la app sigue como estaba). El avance y el final del análisis informan del motivo de cada carpeta sin permiso y del recuento por motivo.
- **Unidades (macOS)**: banner «Concede «Acceso total al disco» a Barrendero» con «Abrir Ajustes del Sistema» y «Ahora no» (decisión del usuario: se puede cerrar y se recuerda). Al volver a la ventana se comprueba otra vez; si sigue faltando tras abrir Ajustes, ofrece «Reabrir Barrendero». Sin banner en Windows (decisión del usuario).
- **Analizando**: el aviso de carpetas sin permiso se separa por motivo. En macOS, «N carpetas protegidas por macOS» con «Abrir Ajustes del Sistema» (solo si falta el permiso; con él, explica que las protege SIP); en Windows, el aviso de carpetas sin permiso ofrece «Ejecutar como administrador» si la app no está elevada, con una confirmación que avisa de que se detiene el análisis y de que las unidades de red mapeadas pueden no verse. El diálogo «Ver lista» distingue los dos grupos y ofrece la misma acción.
- **Canvas**: mesas nuevas de Unidades (banner, y «Reabrir Barrendero») y de Analizando (aviso de carpetas protegidas por macOS, lista con motivos, aviso y confirmación de Windows), exportadas a `docs/design-hifi/`.
- **Mock**: `?perm=missing|granted|unknown|elevated` y carpetas sin permiso con motivo en los escenarios de análisis.

## Capabilities

### New Capabilities

- `permissions`: estado de los permisos del proceso en cada SO (RF-PER-1, RF-PER-2), banner de Unidades en macOS, abrir Ajustes, reabrir la app y relanzar elevado en Windows, con sus confirmaciones y errores.

### Modified Capabilities

- `design-system`: «Aviso de lista» admite una acción propia (un botón denso) antes del enlace, para «Abrir Ajustes del Sistema» y «Ejecutar como administrador» en los avisos de Analizando (añadido al implementar).
- `disk-scan`: «Carpetas sin permiso» gana el motivo de cada carpeta (RF-SCN-7); «Avance del análisis» y «Fin del análisis» informan del motivo y del recuento por motivo; «Avisos del análisis» separa las carpetas protegidas por macOS y ofrece la acción del permiso que las resuelve.

## Impact

- **Requisitos**: RF-PER-1, RF-PER-2 (sin el análisis rápido, que no existe hasta 4.3 `add-ntfs-fast-scan`), RF-SCN-7, RNF-7, RNF-9.
- **Hito y dependencias**: hito 3, change 3.2. Depende de 1.2 `add-scan-engine`, 1.3 `add-scan-progress`, 1.3b `add-i18n-foundation` y 3.3 `add-scan-cache` (formato del análisis guardado), todos archivados.
- **Código**: `crates/barrendero-core` (`scanner` con el motivo, `tree::Flags`, `cache`, módulo nuevo `permissions` con `sys/` por SO), `crates/barrendero-cli` (`permissions` y el motivo en `scan`), `src-tauri` (comandos nuevos, `ScanProgress` / `ScanFinished` con motivos), `ui/` (pantallas Unidades y Analizando, `lib/permissions/`, `lib/scan/texts.ts`, diccionarios `es.ts` / `en.ts`, mock y fixtures), `ui/src/lib/ipc/bindings.ts` regenerado.
- **Dependencias nuevas**: ninguna prevista (`windows` ya está; en macOS basta con `std` y `open`/`NSWorkspace` ya usados).
- **Docs**: `01-funcional.md` (RF-PER-1, 2 y decisiones del usuario en §7), `02-arquitectura.md` (§4.3, §5.1, §5.2, §7, §9), `03-planificacion.md`, `04-diseno-ui.md` (§2.9, §3, §4) y `design-hifi/`.

## Fuera de alcance

- La pantalla «Primer arranque» (bienvenida + permisos) de `04-diseno-ui.md` §3 (decisión del usuario).
- El análisis rápido NTFS que motiva RF-PER-2 (4.3 `add-ntfs-fast-scan`): este change solo relanza elevado por las carpetas restringidas.
- Banner en Unidades en Windows (decisión del usuario).
- Ajustes de la app y un sitio para volver a mostrar el banner cerrado: llega con el diseño de Ajustes (3.5).
- Reanudar automáticamente en la app elevada el análisis que se estaba haciendo: la app elevada abre en Unidades.
- Avisos de permisos en el Explorador (las carpetas sin permiso ya se marcan en el icicle y la lista).
- La Papelera sin acceso de macOS (2.5) no cambia: su diálogo ya ofrece «Abrir la Papelera».
