# Proposal

## Why

Desde 1.3b `add-i18n-foundation` la app arranca en el idioma del sistema (español o inglés; si no, inglés) y no hay forma de cambiarlo: quien tiene el sistema en alemán, o en español pero prefiere las herramientas en inglés, no puede elegir. RNF-9 y la decisión 5 de `docs/01-funcional.md` §7 prometen la elección manual en Ajustes. Además, el menú de la app en macOS es el que crea Tauri, fijo en inglés («Quit Barrendero», «Edit», «Copy»…), y en un Mac en español mezcla idiomas en la misma ventana. La pantalla Ajustes no existe todavía (3.5, 4.4 y 3.7 dependen de ella): **decisión del usuario** (2026-11-27): este change crea una Ajustes mínima con solo el idioma, que los changes siguientes amplían.

## What Changes

- **Ajustes** (nueva): un diálogo modal con la sección «General» y, dentro, «Idioma». Se abre desde un botón con engranaje en la cabecera de Unidades y del Explorador, y en macOS también con «Ajustes…» del menú de la app (⌘,). Como diálogo, abrirlo desde el Explorador no pierde el foco, la selección ni lo marcado para borrar. Queda preparada para que 4.4 (IA), 3.7 (actualizaciones), la profundidad del icicle (RF-EXP-1) y el umbral de ficheros grandes (RF-SCN-9) añadan sus secciones.
- **Selector de idioma** con tres opciones (decisión del usuario): «Igual que el sistema (Español)», «Español» y «English». «Igual que el sistema» es lo que hay hoy y la opción por defecto; dice entre paréntesis qué idioma da el sistema. «Español» y «English» se escriben siempre en su propio idioma.
- **Cambio en caliente**: elegir aplica el idioma al momento en toda la interfaz (y en `lang` del documento) sin recargar ni perder el estado, y rehace el menú de macOS.
- **Elección recordada** entre arranques, en un fichero de ajustes del backend (`settings.json` en la carpeta de configuración de la app), para que el menú nativo nazca ya en el idioma elegido. Un fichero ausente, ilegible o con un valor desconocido equivale a «Igual que el sistema». Si no se puede guardar, el idioma se aplica en esta sesión y la UI avisa de que no se recordará.
- **Menú nativo de macOS propio y traducido**: los mismos elementos que el de Tauri por defecto, con los nombres que macOS usa en cada idioma («Salir de Barrendero», «Edición», «Ventana»…), más «Ajustes…» con ⌘,. En Windows 11 no hay menú de la app (como hoy).
- **IPC**: `get_language` pasa a dar el idioma activo teniendo en cuenta la elección; nuevos `get_language_setting` (elección, idioma activo e idioma del sistema) y `set_language_choice` (guarda, rehace el menú y devuelve el idioma activo; rechaza con un código si no puede guardar); evento `OpenSettings` del menú de macOS.
- **Núcleo**: módulo puro `settings` (forma del fichero, lectura tolerante, escritura atómica) y la regla de qué idioma resulta de la elección y del sistema, probados con `cargo test`.
- **Desarrollo**: `BARRENDERO_LANG` (depuración) y `?lang=` (mock) pasan a simular el idioma **del sistema**: una elección explícita en Ajustes manda sobre ellos. El mock recuerda la elección en `localStorage` y acepta `&langSaveFail` para el error al guardar.
- **Canvas**: mesas nuevas de Ajustes (macOS en español, en inglés, Windows, el aviso de que no se pudo guardar) y la cabecera de Unidades y del Explorador con el botón del engranaje, exportadas a `docs/design-hifi/`.

## Capabilities

### New Capabilities

- `app-settings`: la pantalla Ajustes (cómo se abre en cada SO, su estructura por secciones, accesibilidad), dónde y cómo se guardan los ajustes y qué pasa si el fichero falta, está dañado o no se puede escribir. Es nueva porque Ajustes la compartirán el idioma, la IA (4.4), las actualizaciones (3.7), la profundidad del icicle y el umbral de ficheros grandes: no encaja en `localization` ni en `design-system`. Se añade a la lista de capacidades de `openspec/config.yaml`.

### Modified Capabilities

- `localization`: requisitos nuevos «Elegir el idioma», «Cambio de idioma en caliente» y «Menú de la app en macOS en el idioma activo»; se modifican «Idioma inicial según el sistema» (solo cuando la elección es «Igual que el sistema») y «Forzar el idioma en desarrollo» (simula el idioma del sistema).

## Impact

- **Requisitos**: RNF-9 (elección manual), decisión 5 de §7. Mantiene RNF-7 (teclado y lector de pantalla en Ajustes) y RNF-6 (el fichero de ajustes no sale del equipo).
- **Hito y dependencias**: hito 3, change 3.5. Depende de 1.3b `add-i18n-foundation` (archivado) y del diseño de Ajustes, que se hace aquí. Se adelanta a 3.4 `add-folder-rescan` y 3.6 `add-light-theme` por decisión del usuario (el orden del punto 26 de `docs/03-planificacion.md` §5 cambia). Usa `Dialog`, `RadioGroup`, `IconButton` y `Notice` (0.3, 1.3), archivados.
- **Código**:
  - `crates/barrendero-core/src/settings.rs` (nuevo) y `language.rs` (la elección).
  - `src-tauri/src/settings.rs` y `menu.rs` (nuevos), `lib.rs` (comandos, evento, menú al arrancar).
  - `ui/src/lib/i18n/` (aplicar la elección), `ui/src/lib/settings/` (estado del diálogo), `ui/src/routes/+layout.svelte` (diálogo global, evento del menú), cabeceras de Unidades y del Explorador, `es.ts` / `en.ts`, `ui/src/lib/ipc/mock` y `bindings.ts` (generado).
- **Dependencias nuevas**: ninguna (`serde_json` ya está; el menú usa la API de Tauri).
- **Capturas**: cambian las de Playwright de Unidades y del Explorador por el engranaje de la cabecera (`-darwin` y `-win32`).
- **Docs**: `01-funcional.md` (RNF-9 y RF nuevo de Ajustes), `02-arquitectura.md` (módulo `settings`, comandos, evento, menú, §6 idioma), `03-planificacion.md` (fila 3.5, orden del punto 26), `04-diseno-ui.md` (Ajustes en la tabla de estados, glosario del menú, inventario), `design-hifi/`, `AGENTS.md` y `README.md` (`BARRENDERO_LANG` / `?lang=` como idioma del sistema, `&langSaveFail`), `openspec/config.yaml` (capacidad `app-settings`).

## Fuera de alcance

- Otras secciones de Ajustes (IA, actualizaciones, profundidad del icicle, umbral de ficheros grandes, tema): llegan con sus changes. Tampoco se añade aquí la elección de tema (3.6).
- Idiomas distintos del español y del inglés.
- Traducir los instaladores (ya en los dos idiomas desde 3.1) o el nombre de la app.
- Un atajo de teclado para Ajustes en Windows 11 (no hay uno estándar): se abre con el botón del engranaje.
- Abrir Ajustes desde Analizando con un botón (en macOS sí con ⌘, o el menú).
- Seguir en vivo un cambio del idioma del sistema con la app abierta: se aplica al volver a abrirla.
- Una ventana nativa aparte para Ajustes (es un diálogo dentro de la ventana principal).
