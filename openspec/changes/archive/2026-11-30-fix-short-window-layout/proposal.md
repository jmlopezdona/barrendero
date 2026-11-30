# Proposal

## Why

En una ventana baja (menos de unos 770 px de alto con el icicle o 825 px con el treemap, a 1280 px de ancho), la barra «Para borrar» se pinta encima del mapa. Algo así se ve en un portátil de 13″ con el Dock o en uno de Windows de 1366 × 768. En una ventana estrecha, con el panel bajo el mapa, tapa el panel incluso a 900 px de alto. Los specs ya lo prohíben (RF-DEL-2: la barra «MUST NOT … tapar la lista o el icicle»; «Explorador ajustado a la ventana»: «solo una ventana demasiado baja para el icicle [tiene scroll]»), pero la maquetación lo permite: la pantalla mide exactamente el alto de la ventana y el cuerpo del Explorador puede encogerse por debajo del alto del mapa, que se sale por debajo.

Decisión del usuario del 2026-11-30, tras explorar el fallo (opción A frente a una barra fija con el centro desplazable): cuando el contenido no cabe, **la página se desplaza** y la barra queda al final, sin tapar nada.

## What Changes

- El cuerpo del Explorador nunca es más bajo que el alto natural del mapa (cabecera con la ruta y el selector, icicle o treemap a su alto mínimo, leyenda y ayuda de uso). Si la ventana no da para tanto, la pantalla crece y la página se desplaza. La barra «Para borrar» queda debajo, a todo el ancho, sin tapar el mapa ni el panel.
- Con el panel bajo el mapa (ventana estrecha), la pantalla tampoco se queda en el alto de la ventana: crece con el mapa y el panel, la página se desplaza y la barra queda al final. El panel no pasa del alto de la ventana y su lista sigue desplazándose dentro.
- Con la ventana a su tamaño (p. ej. 1440 × 900, el panel al lado), nada cambia: sin scroll de página, la lista se desplaza dentro del panel y el treemap llena el alto que queda.
- El aviso flotante (`Toast`) sigue colocándose sobre la barra cuando la barra está al pie de la ventana, y nunca se sale de la ventana.
- Sin cambios en Rust, IPC, tokens, textos ni en el diseño de la ventana a su tamaño.

Cubre RF-EXP-4 (el Explorador ocupa el alto de la ventana y la lista se desplaza dentro del panel), RF-EXP-8 (el treemap ocupa el alto que queda, nunca menos de su mínimo) y RF-DEL-2 (la barra «Para borrar» al pie, sin cambiar de tamaño ni tapar).

**Planificación**: arreglo intercalado por decisión del usuario, **4.2c `fix-short-window-layout`** en el Hito 4 de `docs/03-planificacion.md`. Depende de 2.2 `add-deletion-cart`, 3.3c `add-resizable-panel` y 4.2 `add-treemap-view`, todos archivados. Tamaño S (una sesión).

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: el requisito nuevo «Ventana baja o estrecha» dice qué pasa cuando el mapa o el panel no caben: la página se desplaza y ni la barra «Para borrar» ni nada más los tapa. Al archivar se separó de «Explorador ajustado a la ventana», que pasaba de 500 caracteres y queda como estaba. «Alto del treemap» gana el escenario de una ventana baja, en la que el treemap se queda en su alto mínimo y la página se desplaza.

`folder-deletion` no cambia: su requisito «Barra «Para borrar»» ya exige que la barra no tape la lista ni el icicle, y este change lo cumple sin tocar el texto.

## Fuera de alcance

- Una barra «Para borrar» fija al pie de la ventana con el centro desplazable (opción B de la exploración, descartada por el usuario).
- Cambiar el alto del icicle, el alto mínimo del treemap o reducir el tamaño de la cabecera o del panel de espacio en ventanas bajas.
- Un tamaño mínimo de ventana en `tauri.conf.json`.
- La pantalla de Sugerencias, que ya se desplaza como página.

## Impact

- `ui/src/routes/explore/[scanId]/+page.svelte`: la maquetación de `.screen`, `.body` y `.side`, y la colocación de `.notice`.
- `ui/e2e/`: pruebas nuevas con una ventana baja (icicle y treemap) y una estrecha. Las capturas existentes a 1440 × 900 no deben cambiar.
- `openspec/specs/folder-explorer/spec.md` (al archivar).
- `docs/01-funcional.md` (RF-EXP-4), `docs/03-planificacion.md` (fila 4.2c y punto del §5) y `docs/04-diseno-ui.md` (estado «ventana baja» del Explorador).
