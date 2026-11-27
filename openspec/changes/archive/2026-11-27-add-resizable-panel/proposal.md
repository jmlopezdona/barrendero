# Proposal

## Why

En el Explorador, el panel de la derecha (tarjeta de selección y «Dentro de …») se queda en unos 360 px tenga la ventana el ancho que tenga. El espacio que sobra se reparte 999 a 1 a favor del icicle (`flex: 999 1 640px` frente a `flex: 1 1 360px`). En un monitor grande, el icicle pasa de 2.000 px mientras la lista recorta con «…» nombres que cabrían de sobra, y el usuario no tiene forma de dar más sitio al panel. Este change lo resuelve, por decisión del usuario tras explorar el problema: el panel crece solo con la ventana y, además, el usuario puede arrastrar su borde.

## What Changes

- **Ancho automático**: con el icicle y el panel lado a lado, el panel ocupa el 25 % del ancho del Explorador, entre 360 px y 720 px. Con 1440 px de ventana (el tamaño de las capturas) sigue en 360 px, como hoy, y crece a partir de unos 1500 px.
- **Divisor arrastrable**: en el hueco entre el icicle y el panel hay un divisor vertical. Al arrastrarlo, el panel pasa de 360 px como mínimo hasta dejar al icicle 640 px. En reposo no se ve. Al pasar el puntero, enfocarlo o arrastrarlo, se resalta con `accent` y muestra el cursor de redimensionar.
- **Teclado y lector de pantalla** (RNF-7): el divisor es un punto de Tab propio, entre el icicle y el panel, con `role="separator"`, orientación vertical, nombre «Ancho del panel» / «Panel width» y valor actual. Las teclas:
  - ←/→ mueven el borde 16 px, y 64 px con Mayús;
  - Fin lleva al máximo;
  - Inicio vuelve al ancho automático.
- **Volver al automático**: doble clic en el divisor (o Inicio).
- **Se recuerda**: el ancho elegido se guarda en la UI entre arranques como **proporción** del ancho del Explorador, no en px, para que un cambio de monitor o de ventana mantenga el reparto. Si la proporción guardada no respeta los mínimos con el ancho actual, se ajusta a ellos sin borrar lo guardado.
- **Ventana estrecha**: si no caben los dos mínimos lado a lado (640 + 360 px más el hueco), el panel baja bajo el icicle, como hoy, y el divisor desaparece. Al ensanchar la ventana, vuelve la proporción guardada.
- **Componente base nuevo** `Splitter`, presentacional, en `/catalog`, con tokens nuevos para el ancho del panel, el mínimo del icicle, el grosor de la línea y los pasos del teclado.
- **Canvas**: mesas nuevas del Explorador (panel ancho en monitor grande, divisor con el puntero encima y arrastrando, foco de teclado), exportadas a `docs/design-hifi/`. Las capturas actuales a 1440 px no cambian.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: requisitos nuevos «Reparto del ancho entre el icicle y el panel» (ancho automático y ventana estrecha), «Ancho del panel arrastrable» (divisor, límites y doble clic), «Teclado del divisor del panel» y «Ancho del panel recordado». «Explorador ajustado a la ventana» (el alto) no cambia.
- `design-system`: requisito nuevo «Divisor redimensionable», el componente base con sus estados, su semántica accesible y su entrada en el catálogo.

## Impact

- **Requisitos**: RF-EXP-4 (el panel lateral gana el ancho ajustable), RNF-7 (el divisor se maneja con teclado y con lector de pantalla), RNF-2 (arrastrar redibuja el icicle sin perder fluidez), RNF-9 (textos en los dos idiomas).
- **Hito y dependencias**: hito 3, change 3.3c, intercalado tras 3.3b por decisión del usuario. Depende de 1.5 `add-folder-panel` (panel) y de 2.2 `add-deletion-cart` (disposición actual con la barra «Para borrar» al pie), ambos archivados.
- **Código**:
  - `ui/src/lib/components/`: `Splitter.svelte`, exportado en `index.ts`.
  - `ui/src/lib/explore/`: lógica pura del reparto del ancho (límites, proporción y modo lado a lado o en columna) y su persistencia en `localStorage`, como `lib/permissions/banner.ts`.
  - `ui/src/routes/explore/[scanId]/+page.svelte`: disposición del cuerpo del Explorador con el divisor.
  - `tokens.json` (y los generados), `/catalog`, diccionarios `es.ts` / `en.ts`.
- **Rust, IPC y formato del análisis guardado**: no cambian. El ancho es una preferencia local de la UI.
- **Dependencias nuevas**: ninguna.
- **Docs**:
  - `01-funcional.md`: RF-EXP-4 y la decisión 17 de §7;
  - `03-planificacion.md`: fila 3.3c y paso en §5;
  - `04-diseno-ui.md`: tokens, `Splitter`, accesibilidad, estados del Explorador y glosario;
  - `design-hifi/`.

## Fuera de alcance

- Redimensionar otras zonas: el alto de la barra «Para borrar», las filas del icicle o el ancho de los diálogos.
- Plegar u ocultar el panel por completo, o cambiarlo de lado.
- Elegir el ancho en una pantalla de Ajustes: no existe todavía, y el doble clic ya vuelve al automático.
- Recordar un ancho distinto por unidad o por análisis: hay uno solo para toda la app.
- Un divisor horizontal cuando el panel está bajo el icicle (ventana estrecha).
