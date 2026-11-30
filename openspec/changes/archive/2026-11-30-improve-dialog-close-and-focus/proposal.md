# Proposal

## Why

Los diálogos se cierran solo con Esc o con el botón de abajo. No tienen la «X» arriba a la derecha que el usuario busca en macOS y en Windows. Además, al abrirse ponen el foco en un botón («Cancelar», «Cerrar») o en la primera opción, y ese elemento sale con el anillo de foco aunque el diálogo se haya abierto con el ratón: el usuario lo ve en los dos sistemas y no queda bien. Por otro lado, el botón secundario («Cancelar», «Cerrar», «Reanalizar»…) no tiene relleno y su borde contrasta 1,6:1 con el fondo en los dos temas, así que apenas se distingue como botón. Y «Cerrar» es secundario incluso en diálogos donde cerrar es lo único que se puede hacer, mientras que en el informe de Claude ya es el principal.

Decisiones del usuario del 2026-11-30, tras explorarlo: la opción A para el foco (el foco va al propio diálogo), la X en todos los diálogos, relleno para todos los botones secundarios de la app y «Cerrar» como botón principal cuando cerrar es la salida natural.

## What Changes

- **X para cerrar en todos los diálogos**: un botón de icono arriba a la derecha, con nombre accesible «Cerrar» / «Close». Hace exactamente lo mismo que Esc: cierra, o cancela lo que está en curso cuando Esc lo cancela (volver a analizar una carpeta, preguntar a Claude). No aparece mientras el diálogo está bloqueado (borrando, vaciando la Papelera, relanzando).
- **Nada enfocado al abrir** (**BREAKING** para los requisitos que pedían el foco en «Cancelar» o en el primer control): al abrirse, el foco va al propio diálogo, que el lector de pantalla anuncia por su título, y ningún botón ni opción sale resaltado. El primer Tab lleva a la X; el foco sigue atrapado dentro y vuelve a quien abrió el diálogo al cerrarse. Intro no hace nada hasta que el usuario elige un botón, así que una confirmación de borrado sigue sin poder aceptarse por accidente. Lo mismo al cambiar de paso dentro del diálogo (de la confirmación al resultado del borrado).
- **Botón secundario con relleno**: la variante secundaria neutra de `Button` (y el `IconButton` con borde, que es su equivalente de solo icono) pasa a tener un relleno suave y un borde más marcado, con tokens nuevos en el tema oscuro y en el claro. Afecta a toda la app. Las variantes secundarias con tono (`accent`, `danger`, `inverse`), que van sobre superficies de color, no cambian.
- **«Cerrar» como botón principal cuando cerrar es la salida natural**: Ajustes, «Avisos del análisis» (en Analizando y en el Explorador), «Ver lo que se envió» y el resultado del borrado con fallos o rechazado (donde «Eliminar definitivamente…» y «Volver a Unidades» quedan como secundarios). El informe de Claude ya lo cumple. En las confirmaciones, «Cancelar» sigue siendo secundario.

Cubre RNF-7 (foco visible y contraste en los dos temas, todo operable por teclado), RNF-5 (ningún borrado sin confirmación explícita: Intro no confirma al abrir), RNF-9 (el nombre de la X en español y en inglés), RF-DEL-3 y RF-DEL-7 (confirmación y resultado del borrado), RF-SCN-7 (avisos del análisis) y RF-SET-1 (Ajustes).

**Planificación**: arreglo intercalado por decisión del usuario, **4.2e `improve-dialog-close-and-focus`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 0.3 `add-base-components`, 2.3b `add-deletion-dialog`, 2.5 `add-empty-trash`, 3.5 `add-language-setting`, 3.6 `add-light-theme` y 4.4a `add-ai-folder-explain`, todos archivados. Tamaño M (unas dos sesiones, sobre todo por las capturas).

## Fuera de alcance

- El tamaño y el alto máximo de los diálogos: Ajustes con la IA tiene algo de scroll en una ventana de 800 px de alto, pero no con la ventana a pantalla completa; el usuario decidió dejarlo como está.
- Cerrar un diálogo con un clic en el velo: sigue sin cerrarlo.
- Las variantes principal, fantasma y peligro, y las secundarias con tono.
- Quitar el botón «Cerrar» de abajo en Ajustes: se queda junto a la X.
- Rust, IPC y backend: solo cambia la UI.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `design-system`: «Diálogo modal» (la X, el foco en el propio diálogo al abrir y al cambiar de paso), «Botones» (relleno y borde del secundario), «Botones de icono con nombre accesible» (el `IconButton` con borde como el secundario) y un requisito nuevo, «Botones de un diálogo», con la regla de «Cerrar» como principal.
- `folder-deletion`: «Diálogo de confirmación del borrado» y «Confirmación de vaciar la Papelera» (el foco ya no empieza en «Cancelar»), «Resultado de un borrado con fallos» y «Petición rechazada por el backend» («Cerrar» principal y la X).
- `cleanup-suggestions`: «Borrar sugerencias con la confirmación» (el foco ya no empieza en «Cancelar»).
- `app-settings`: «Abrir Ajustes» (el foco en el diálogo, no en su primer control) y «Estructura de Ajustes» (la X y «Cerrar» principal).
- `folder-explorer`: «Avisos del análisis en el Explorador» («Cerrar» principal y la X) y «Avance del reanálisis de una carpeta en el Explorador» (el foco no empieza en «Cancelar»; la X cancela).
- `disk-scan`: «Avisos del análisis» (el diálogo de la lista con «Cerrar» principal y la X).
- `ai-explain`: «Ver lo que se envió» («Cerrar» principal) y «Consulta en curso y cancelación» (la X cancela, como «Cancelar»).

## Impact

- **UI**: `ui/src/lib/components/Dialog.svelte` (la X, el foco inicial y la nueva propiedad con el nombre de la X), `Button.svelte` e `IconButton.svelte` (secundario), los diálogos de `ui/src/routes/` (`SettingsDialog.svelte`, `scan/[id]/+page.svelte`, `explore/[scanId]/+page.svelte`, `Suggestions.svelte`, `AiReportDialog.svelte`) y `/catalog`.
- **Tokens**: nuevos en `ui/src/lib/design/tokens.json` (`theme.dark` y `theme.light`), con `tokens.css` y `tokens.ts` regenerados.
- **Textos**: el nombre de la X en `ui/src/lib/i18n/messages/es.ts` y `en.ts` (si no basta con el «Cerrar» que ya existe).
- **Pruebas**: las comprobaciones de foco al abrir de `ui/e2e` (unas 11), las de componentes y muchas capturas de Playwright (`-darwin` y `-win32`) por el botón secundario y la X.
- **Diseño y docs**: `docs/04-diseno-ui.md`, el canvas y `docs/design-hifi/`, `docs/03-planificacion.md`, y las capturas de la web (`site/`) y de `docs/images/` si muestran un botón secundario.
- Sin cambios en Rust, IPC, dependencias ni en el backend simulado.
