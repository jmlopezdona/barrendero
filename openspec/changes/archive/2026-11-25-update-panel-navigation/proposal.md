# Proposal

## Why

En la lista de hijos del Explorador, hacer clic en una fila solo selecciona. Para entrar en una carpeta hay que acertar con un botón chevron pequeño a la derecha. En el icicle, en cambio, hacer clic en un bloque ya entra (RF-EXP-2), así que las dos vistas del mismo Explorador responden distinto al mismo gesto. Además, el botón «Subir a …» de la cabecera del panel es una flecha sin texto: solo dice adónde lleva en el tooltip, y al aparecer y desaparecer desplaza el título.

Conviene hacerlo **antes de 2.2 `add-deletion-cart`**, que añade la casilla de marcar a esa misma fila: así 2.2 parte de la interacción definitiva.

**Change 2.1b** del hito 2 de `docs/03-planificacion.md`, intercalado por decisión del usuario (como 1.3b). Depende de 1.5 `add-folder-panel` y 2.1 `add-protected-paths` (archivados). No bloquea nada nuevo, pero 2.2 se apoya en la fila resultante.

Requisitos que toca (`docs/01-funcional.md`):

- **RF-EXP-2**: el clic en una fila entra en la carpeta, como en el icicle.
- **RF-EXP-4**: el botón «Subir a …» del panel dice adónde lleva.
- **RF-EXP-7**: el teclado de la lista no cambia (↑/↓ seleccionan, Intro entra, Retroceso sube). Se deja escrito que el clic y el teclado difieren a propósito.
- **RF-EXP-10**: las carpetas llevan un icono de carpeta y los ficheros el de fichero.
- **RNF-7** (accesibilidad) y **RNF-9** (textos en español y en inglés).

## What Changes

- **Clic en una fila de la lista**:
  - En una carpeta con algo dentro, la convierte en el foco y la selecciona, igual que un clic en su bloque del icicle.
  - En un fichero grande, en «Otros ficheros» o en una carpeta vacía o sin permiso, solo la selecciona.
  - El clic derecho sigue seleccionando y abriendo el menú.
  - El teclado no cambia.
- **Sin botón de entrar en la fila**:
  - `FolderRow` pierde el `IconButton` chevron y su nombre accesible («Entrar en Users» / «Open Users»).
  - Todas las carpetas, incluidas las vacías y las protegidas, llevan un icono `folder` decorativo en el sitio donde los ficheros llevan el suyo.
  - «Otros ficheros» no lleva icono.
- **Botón «Subir a …»**:
  - Pasa a ser un `Button` fantasma denso con la flecha y el nombre de la carpeta de arriba («↑ Users»), recortado con puntos suspensivos si no cabe.
  - Va en su propia línea encima del título «Dentro de …», así que el título ya no salta.
  - Su nombre accesible sigue siendo «Subir a Users» / «Up to Users».
  - En la raíz no aparece.
- **`Button`** gana una propiedad `icon` opcional: un icono decorativo antes del texto. Entra en `/catalog` antes de usarse.
- **Diseño (canvas)**: `Explorer.dc.html` dibuja la fila con el icono de carpeta y el botón de subir con texto en todos los alcances. Hay que volver a exportar las mesas cuyos píxeles cambian (3.19–3.32 y las del alcance `completo` que tengan el panel). El usuario las valida antes de maquetar.
- **Textos**: se borra la clave `explore.panel.open` de `es.ts` y `en.ts`, y «Entrar en Users» sale del glosario. No hay textos nuevos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `folder-explorer`: cambian estos requisitos:
  - «Panel con la lista de hijos»: entrar desde la lista con un clic en la fila.
  - «Subir desde el panel»: el botón muestra el destino y va en su propia línea.
  - «Filas del panel»: icono de carpeta y sin botón de entrar.
  - «Selección compartida entre icicle y lista»: el clic en una carpeta con algo dentro entra en vez de solo seleccionar.
  - «Teclado en la lista de hijos»: el teclado sigue seleccionando sin entrar.
- `design-system`:
  - «Botones» gana el icono opcional.
  - «Fila de carpeta» y «Variantes de la fila de carpeta» cambian el botón de abrir por un clic de apertura y un icono de carpeta.

## Fuera de alcance

- **Casilla de marcar y Espacio**: llegan con 2.2 `add-deletion-cart`, que debe comprobar que un clic en la casilla no entra en la carpeta.
- **Cambiar el icicle, las migas de pan o Retroceso**: ya entran y suben como se quiere.
- **Doble clic para entrar** (estilo Finder): se descartó para mantener la coherencia con el icicle.
- **Fila «..» en la lista para subir**: se descartó porque complica el `listbox` (contador, ↑/↓, Inicio/Fin, casilla y menú).
- **Distinguir visualmente las carpetas en las que no se puede entrar** (vacías o sin permiso): llevan el mismo icono que las demás.
- **Reservar la línea del botón de subir en la raíz**: en la raíz la lista sube una línea.

## Tamaño

**S** (≈ 1 sesión): mesas del canvas, `Button` con icono, `FolderRow` y la pantalla del Explorador, pruebas y capturas.

## Impact

- **Código**:
  - `ui/src/lib/components/Button.svelte`: propiedad `icon`.
  - `ui/src/lib/components/FolderRow.svelte`: fuera `openLabel` y el `IconButton`; dentro `folder` y una acción de apertura.
  - Su entrada en `ui/src/routes/catalog/Components.svelte`.
  - `ui/src/routes/explore/[scanId]/+page.svelte`: clic en la fila y cabecera del panel.
  - `ui/src/lib/i18n/messages/{es,en}.ts`: se borra `panel.open`.
- **Backend e IPC**: sin cambios. `ChildEntry` ya dice si se puede entrar (`row.enter`).
- **Pruebas**:
  - `ui/e2e/components.dev.test.ts`: variantes de `Button` y de `FolderRow`.
  - `ui/e2e/panel.test.ts` y `ui/e2e/protected.test.ts`: entrar con clic en la fila, botón de subir con texto y capturas.
  - `ui/e2e/i18n.test.ts`.
  - Capturas `-darwin` y `-win32` regeneradas.
- **Docs**:
  - `01-funcional`: RF-EXP-2, 4, 7 y 10.
  - `03-planificacion`: fila 2.1b y §5.
  - `04-diseno-ui`: §2.6 `Button` y `FolderRow`, nota «Explorador en 2.1b», accesibilidad de la lista y §2.9 sin «Entrar en Users».
  - `design-hifi/`: mesas reexportadas, `sources/` y versión del canvas.
  - `README.md`: estado del proyecto.
