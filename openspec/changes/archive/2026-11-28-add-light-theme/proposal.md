# Proposal

## Why

Barrendero se muestra siempre en oscuro, sea cual sea la apariencia del sistema (requisito «Tema oscuro siempre activo» de `design-system`, decisión de 0.2 `add-design-tokens`). Quien usa macOS o Windows 11 en claro ve una ventana que no encaja con el resto de su escritorio y no tiene forma de cambiarla. Los tokens se organizaron desde el principio bajo `theme.dark` para que el tema claro solo añada las mismas claves, y desde 3.5 existe Ajustes, donde ya se elige el idioma de la misma manera («Igual que el sistema» o una elección fija). Es el siguiente change del orden del punto 26 de `docs/03-planificacion.md` §5.

## What Changes

- **Diseño del tema claro en el canvas** (aún no existe; `docs/04-diseno-ui.md` §4 lo tiene pendiente): página «Sistema de diseño» en claro y una mesa clara de cada pantalla principal (Unidades en macOS y Windows, Analizando con avisos, Explorador con el icicle y con el treemap, con selección, marcadas y menú, la confirmación de borrado con el aviso de «Deshacer», Sugerencias y Ajustes), exportadas a `docs/design-hifi/` y **validadas por el usuario antes de tocar la UI** (decisión del usuario, 2026-11-27: las pantallas principales, no las ~130 mesas; el resto lo garantizan los tokens y las capturas de Playwright).
- **Tokens del tema claro**: `theme.light` con exactamente las mismas claves que `theme.dark`; valores con contraste AA en todos los pares de texto y fondo. Los tokens de dominio que son una superficie (p. ej. `usage.free`) pasan a depender del tema si el diseño lo pide; los colores por tipo (`kind.*`) se mantienen comunes salvo que el diseño diga lo contrario.
- **La app sigue la apariencia del sistema** por defecto, en macOS y en Windows 11, también en caliente si el usuario la cambia con la app abierta, y sin destello de otro color al abrir. Los controles nativos (barra de título en Windows, barras de desplazamiento, campos) usan la variante del tema activo.
- **Elección en Ajustes** (decisión del usuario, 2026-11-27): «General › Apariencia» con «Igual que el sistema» (por defecto), «Claro» y «Oscuro», aplicada al elegirla, recordada en `settings.json` como el idioma y con el mismo aviso si no se puede guardar.
- **Mapa en el tema activo**: el icicle y el treemap (Canvas 2D, que leen los colores ya resueltos de `tokens.ts`) se redibujan con los colores del tema al cambiarlo, sin perder foco, selección ni marcadas.
- **Catálogo `/catalog`** con un selector de tema para revisar tokens y componentes en los dos.
- **IPC**: `get_appearance_setting` y `set_appearance_choice` (como los del idioma), con el tema de la ventana aplicado por el backend.
- **Núcleo**: el ajuste `appearance` en el módulo `settings` (lectura tolerante, escritura atómica ya existentes).
- **Desarrollo**: en el mock, `?theme=light|dark` simula la apariencia del sistema y la elección se recuerda en `localStorage`; Playwright gana capturas en claro de las pantallas principales.
- **BREAKING (de comportamiento)**: con el sistema en claro, la app deja de abrirse en oscuro salvo que el usuario elija «Oscuro».

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `design-system`: se sustituye «Tema oscuro siempre activo» por «Tema según la apariencia»; requisitos nuevos «Valores del tema claro», «Mismas claves en los dos temas» y «Mapa en el tema activo»; se modifican «Capas de tokens» (semánticos por tema), «Contraste de texto» (en los dos temas) y «Catálogo solo en desarrollo» (los dos temas).
- `app-settings`: requisito nuevo «Elegir la apariencia»; se modifica «Estructura de Ajustes» (la sección General gana «Apariencia»).

## Impact

- **Requisitos**: RNF-7 (contraste AA en los dos temas, foco visible), RNF-8 (mismo comportamiento en macOS y Windows 11), RF-SET-1..3 (Ajustes) y un RF nuevo, RF-SET-4 (apariencia). Cierra «Tema claro» del §6 de `docs/04-diseno-ui.md`.
- **Hito y dependencias**: hito 3, change 3.6. Depende de 0.2 `add-design-tokens` y 0.3 `add-base-components` (archivados), de 3.5 `add-language-setting` (Ajustes y `settings.json`, archivado) y del diseño del tema claro, que se hace aquí. Tamaño: la planificación decía S; con la elección en Ajustes y el diseño en el canvas pasa a **M** (unas tres sesiones: canvas y validación, tokens y núcleo, UI y capturas).
- **Código**:
  - `ui/src/lib/design/tokens.json` (`theme.light`), `ui/scripts/build-tokens.js` (genera los dos temas), `tokens.css` y `tokens.ts` (generados), `global.css` (`color-scheme`), pruebas de tokens (contraste y mismas claves).
  - `ui/src/lib/viz/icicle/` y `ui/src/lib/viz/treemap/` (colores del tema activo y redibujo).
  - `crates/barrendero-core/src/settings.rs` (`AppearanceChoice`).
  - `src-tauri/src/settings.rs` (comandos, tema de la ventana), `lib.rs` (tema y fondo al arrancar), `tauri.conf.json` (sin `"theme": "Dark"` fijo).
  - `ui/src/routes/SettingsDialog.svelte`, `ui/src/lib/settings/`, `es.ts` / `en.ts`, `ui/src/lib/ipc/mock` y `bindings.ts` (generado), `/catalog`.
- **Dependencias nuevas**: ninguna.
- **Capturas**: las de Ajustes (06–06.4) cambian por la opción nueva; capturas nuevas en claro (`-darwin` y `-win32`). Las del tema oscuro no deben cambiar.
- **Docs**: `01-funcional.md` (RF-SET-4, decisión 24 de §7), `02-arquitectura.md` (comandos, `settings.json`, tokens por tema), `03-planificacion.md` (fila 3.6, tamaño), `04-diseno-ui.md` (§2.1, §2.2 con el tema claro, estados de Ajustes, §4 y §6), `design-hifi/`, `AGENTS.md` y `README.md` (`?theme=`).

## Fuera de alcance

- Versión clara de todas las mesas del canvas: solo las pantallas principales y el sistema de diseño.
- Un tema de alto contraste o colores de acento elegibles.
- Seguir el color de acento del sistema (macOS / Windows).
- Cambiar el icono de la app o del instalador según el tema.
- Tema del instalador (NSIS) o del `.dmg`.
- Programar el cambio de tema por hora: se sigue al sistema, que ya lo hace.
