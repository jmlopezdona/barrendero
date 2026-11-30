# Diseño de alta fidelidad (nivel 2) · v0.1

Instantánea del [canvas «Barrendero — UI/UX»](https://claude.ai/artifact/X3ppyBxynjZQefJi9DgsVQ) **validada el 2026-11-24**. Incorpora las decisiones de producto de [01-funcional.md §7](../01-funcional.md) y sustituye al concepto inicial (disponible en el historial de versiones del canvas) como referencia para implementar.

## Flujo principal

| # | Pantalla | Captura |
|---|---|---|
| 1 | Unidades (macOS) | ![](01-unidades-macos.png) |
| 1 | Unidades (Windows) | ![](01-unidades-windows.png) |
| 2 | Analizando | ![](02-analizando.png) |
| 3 | Explorador · estado inicial | ![](03-explorador.png) |
| 4 | Sugerencias (macOS) | ![](04-sugerencias-macos.png) |
| 4 | Sugerencias (Windows) | ![](04-sugerencias-windows.png) |

## Unidades · estados

Añadidos en `add-drive-listing` (canvas versión 11), con los componentes del sistema de diseño y sin el aviso de permisos (caso con permisos concedidos). La mesa `Main` tiene el ajuste «escenario» que los genera; cada estado es un envoltorio `Unidades*.dc.html` con `<dc-import name="Main" scenario="…">`.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 1.1 | Cargando (tarjetas esqueleto) | RF-DRV-2 · RNF-7 | ![](01.1-cargando.png) |
| 1.2 | Error al listar, con «Reintentar» | RF-DRV-1 | ![](01.2-error.png) |
| 1.3 | Solo una unidad | RF-DRV-1 | ![](01.3-una-unidad.png) |
| 1.4 | Unidad desconectada (aviso breve) | RF-DRV-4 | ![](01.4-desconectada.png) |
| 1.5 | Unidad de red que no responde | RF-DRV-1, 2 | ![](01.5-no-responde.png) |
| — | Unidad casi llena (> 85 %) | RF-DRV-3 | `C:` en ![](01-unidades-windows.png) |
| 1.6 | Abriendo el último análisis | RF-DRV-5 · RF-CCH-1 | ![](01.6-abriendo.png) |
| 1.7 | No se pudo abrir el último análisis (dañado) | RF-DRV-5 | ![](01.7-no-se-abre.png) |
| 1.8 | Análisis guardados, uno parcial | RF-DRV-5 · RF-CCH-2 | ![](01.8-guardados.png) |
| 1.9 | Windows 11 · análisis guardados | RF-DRV-5 · RNF-8 | ![](01.9-guardados-windows.png) |
| 1.10 | macOS sin «Acceso total al disco» (primer arranque, sin análisis guardados) | RF-PER-1 | ![](01.10-sin-permiso.png) |
| 1.11 | Reabrir para aplicar el permiso | RF-PER-1 | ![](01.11-reabrir.png) |
| 1.12 | Engranaje de Ajustes en la cabecera (3.5) | RF-SET-1 | ![](01.12-engranaje.png) |

Las mesas 1.6–1.9 se añadieron en `add-scan-cache` (canvas versión 31): `Main.dc.html` gana los escenarios `saved` (Macintosh HD analizado hace 2 días y Samsung T7 hace 3 h, parcial; en Windows, `C:` hace 5 días y `E:` hace 1 h, parcial), `opening` («Ver último análisis» de Macintosh HD ocupado, con solo el indicador de carga, y el de Samsung T7 deshabilitado) y `open-failed` (Macintosh HD vuelve a «Sin analizar» sin el botón, con el aviso de error «No se pudo abrir el último análisis de «Macintosh HD»»). Cada estado es un envoltorio `Unidades*.dc.html`. Como las mesas 1.1–1.5, sin el aviso de permisos. Los botones «Ver último análisis» llevan `aria-label` con la unidad. La mesa de control (`01.3-una-unidad.png`) salió idéntica píxel a píxel.

En la versión 11, `Main` deja de mostrar la etiqueta de plataforma de la cabecera (era una anotación del canvas) y `C:` pasa de «NVMe interno» a «SSD interno», que es lo que la app puede detectar. `01-unidades-macos.png` y `01-unidades-windows.png` se reexportaron.

## Analizando · estados

Añadidos en `add-scan-progress` (canvas versiones 12 y 13; en la 13, el «Cancelar» de la mesa 2.4 muestra solo el indicador de carga, como el `Button` en estado cargando del sistema de diseño). `Scan.dc.html` tiene los ajustes «plataforma» y «escenario» que los generan; cada estado es un envoltorio `Analizando*.dc.html` con `<dc-import name="Scan" scenario="…">`. Como las de Unidades, se dibujan con los permisos concedidos salvo donde el estado trata de ellos.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 2 | En curso | RF-SCN-2, 3 | ![](02-analizando.png) |
| 2.1 | Inicio (0 %) | RF-SCN-2 | ![](02.1-inicio.png) |
| 2.2 | Con avisos de permisos | RF-SCN-7 | ![](02.2-avisos.png) |
| 2.3 | Lista de carpetas sin permiso | RF-SCN-7 · RNF-7 | ![](02.3-lista-sin-permiso.png) |
| 2.4 | Cancelando | RF-SCN-4 | ![](02.4-cancelando.png) |
| 2.5 | Error: unidad desmontada | RF-SCN-4 | ![](02.5-desmontada.png) |
| 2.6 | Windows 11 | RNF-8 | ![](02.6-windows.png) |
| 2.7 | macOS sin «Acceso total al disco» | RF-SCN-7 · RF-PER-1 | ![](02.7-sin-permiso.png) |
| 2.8 | Lista por motivo, sin el permiso | RF-SCN-7 · RF-PER-1 · RNF-7 | ![](02.8-lista-por-motivo.png) |
| 2.9 | Windows 11 sin elevar | RF-SCN-7 · RF-PER-2 | ![](02.9-windows-sin-elevar.png) |
| 2.10 | Abrir como administrador (Windows 11) | RF-PER-2 | ![](02.10-relanzar.png) |

Las mesas 1.10, 1.11 y 2.7–2.10 se añadieron en `add-permissions-onboarding` (canvas versiones 34 y 35). `Main.dc.html` gana los escenarios `permission` (las tres unidades sin analizar, con el banner «Concede «Acceso total al disco» a Barrendero», «Abrir Ajustes del Sistema» y «Ahora no») y `permission-reopen` (el banner dice «Si ya lo has concedido, reabre Barrendero para que surta efecto» con «Reabrir Barrendero», «Abrir Ajustes del Sistema» y «Ahora no»); el banner ya no sale en Windows (decisión del usuario) y gana «Ahora no» también en el escenario `normal`, así que se reexportaron `01-unidades-macos.png` y `01-unidades-windows.png`. `Scan.dc.html` reparte las carpetas sin permiso por motivo en todos sus escenarios: en macOS, «N carpetas protegidas por macOS» (`EPERM`; con el permiso, las de SIP) y «N carpetas sin permiso de lectura»; en Windows, solo la segunda. Con el permiso concedido (el caso de las mesas anteriores) son 6 + 31 en macOS y 12 en Windows; sin él (escenarios `no-access`, `no-access-list` y `relaunch`), 193 + 4 en macOS, con «Abrir Ajustes del Sistema» en el aviso de las protegidas y en la lista, y en Windows «Ejecutar como administrador» con su confirmación. La lista se agrupa por motivo, con el grupo del aviso de origen primero. Se reexportaron `02.2-avisos.png`, `02.3-lista-sin-permiso.png` y `02.6-windows.png`; las mesas de control (`02.1-inicio.png`, `01.3-una-unidad.png`) salieron idénticas píxel a píxel. En la versión 35 el icono del diálogo de relanzar pasa a `accent.icon-surface`, el mismo token que el diálogo de vaciar la Papelera sin acceso.

En la versión 12, la mesa 2 (`02-analizando.png`, reexportada) cambia en tres cosas: las barras de «Lo más grande encontrado hasta ahora» eran de un solo color (`usage.used`) hasta que existiera la clasificación por tipo; el aviso de carpetas sin permiso pasa a la mesa 2.2; y `/System` pasa a `/System/Library`, porque la lista muestra la subcarpeta en lugar de su carpeta cuando las dos están entre las más grandes (spec `disk-scan`).

En la versión 14 (`add-folder-views`), las barras de «Lo más grande encontrado hasta ahora» usan el color del tipo de cada carpeta (`kind.*`, según las reglas de clasificación del núcleo: `~/Library/Developer` Desarrollo, `~/Movies/Final Cut Library` Multimedia, `/System/Library` Sistema, `~/Library/Application Support` y `~/Library/Caches` Cachés…; en Windows, `AppData\Local` Cachés, `steamapps\common` Aplicaciones, `WinSxS` Sistema, `Videos` Multimedia). Se reexportaron `02-analizando.png`, `02.2-avisos.png`, `02.4-cancelando.png` y `02.6-windows.png`.

## Explorador · estados

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.1 | Carpetas marcadas | RF-DEL-1, 2 · RF-EXP-5 | ![](03.1-marcadas.png) |
| 3.2 | Menú contextual (con IA activada) | RF-EXP-9 · RF-AI-1 | ![](03.2-menu-contextual.png) |
| 3.3 | Confirmar borrado | RF-DEL-3 | ![](03.3-confirmar.png) |
| 3.4 | Tras mover a la Papelera: segmento «En Papelera», Deshacer y Vaciar | RF-DEL-4, 6, 9, 10 | ![](03.4-tras-papelera.png) |
| 3.5 | Vaciar Papelera | RF-DEL-10 | ![](03.5-vaciar-papelera.png) |
| 3.6 | Tras eliminar definitivamente | RF-DEL-4 | ![](03.6-tras-definitivo.png) |
| 3.7 | Ficheros grandes (≥ 1 GB) | RF-SCN-9 · RF-EXP-10 | ![](03.7-ficheros-grandes.png) |
| 3.8 | Windows · Papelera de reciclaje | RNF-8 · 04-diseno-ui §2.8 | ![](03.8-windows-papelera.png) |

Las mesas 3.1–3.8 son la referencia del panel (1.5) y del borrado (hito 2). En la versión 15 (`add-icicle-explorer`) sus tipos se alinearon con las reglas de clasificación del núcleo (`~/Library/Developer` Desarrollo, `Application Support/Docker` Cachés, el `.iso` de Windows Aplicaciones) y se reexportaron `03.1`–`03.6`, las que muestran esas carpetas.

### Explorador de 1.4b

Añadidas en `add-icicle-explorer` (canvas versiones 15 a 17; en la 16 y la 17, el árbol de casos extremos se alineó con el fixture: 2.000 carpetas de 5 MB y 7.659 ficheros). `Explorer.dc.html` gana el ajuste «alcance» (`completo` | `1.4b`): con `1.4b` oculta lo que llega después (desplegable de unidad, «Sugerencias», lista de hijos, «Para borrar», segmentos «En Papelera» y «Marcado», «Vaciar Papelera…») y cambia la ayuda de uso. Los escenarios nuevos son envoltorios `Explorer*.dc.html` con `alcance="1.4b"`. Las mesas de casos extremos usan el árbol de `ui/fixtures/trees/edge-cases.json` en una unidad externa de 500 GB (`seedEdge`).

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.9 | Normal: cabecera mínima, barra En uso / Libre, icicle, leyenda y tarjeta de selección | RF-EXP-1..5, 7 | ![](03.9-explorador-1.4b.png) |
| 3.10 | Nombres muy largos, tildes, eñes y emoji, carpeta sin permiso | RF-EXP-1, 10 · RNF-7 | ![](03.10-nombres-largos.png) |
| 3.11 | Foco profundo (12 niveles, migas en dos líneas) | RF-EXP-2 | ![](03.11-foco-profundo.png) |
| 3.12 | Carpeta con un solo hijo | RF-EXP-1 | ![](03.12-un-hijo.png) |
| 3.13 | Carpeta con 2.000 hijos pequeños | RF-EXP-1 | ![](03.13-miles-de-hijos.png) |
| 3.14 | Tooltip de un bloque sin etiqueta (debajo del bloque, reflejado junto al borde) | RF-EXP-1 · RNF-7 | ![](03.14-tooltip.png) |
| 3.15 | Cargando | RNF-7 | ![](03.15-cargando.png) |
| 3.16 | Análisis parcial | RF-SCN-4 | ![](03.16-parcial.png) |
| 3.17 | Sin análisis abierto | RF-SCN-4 | ![](03.17-sin-analisis.png) |
| 3.18 | Windows 11 | RNF-8 | ![](03.18-windows.png) |

### Explorador de 1.5

Añadidas en `add-folder-panel` (canvas versiones 18 y 19). El ajuste «alcance» de `Explorer.dc.html` gana el valor `1.5`: como `1.4b`, pero con el panel «Dentro de …» bajo la tarjeta de selección (sin casillas ni candados, que llegan con 2.2 y 2.1) y el menú contextual sin «Marcar para borrar», sin «¿Qué es esto?» y sin atajos. La ayuda de uso pasa a «Clic: entrar · clic derecho: acciones · Retroceso: subir». La lista tiene scroll propio (en la app se ajusta al alto de la ventana; en las mesas, de 1060 px, llega al borde) y, si la carpeta tiene más de 200 hijos, un pie fijo con los que quedan («y 1.800 más · 9,0 GB»). Una carpeta vacía dice «No hay nada dentro», sin contador. Cuando el foco no es la raíz, la cabecera del panel tiene el botón «Subir a …» (versión 19, tras el feedback del usuario; también en el alcance `completo`, así que se reexportaron las mesas 3.1–3.8, 3.20–3.22 y 3.24–3.26). El árbol de casos extremos gana `Carpeta vacía`, como el fixture.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.19 | Normal: panel «Dentro de Macintosh HD · 5 elementos» bajo la tarjeta | RF-EXP-4 | ![](03.19-panel.png) |
| 3.20 | Menú contextual de un bloque del icicle | RF-EXP-6, 9 | ![](03.20-menu-bloque.png) |
| 3.21 | Windows: menú de una fila abierto con el teclado (foco visible en la fila y en el primer elemento) | RF-EXP-6, 7, 9 · RNF-7, 8 | ![](03.21-menu-fila.png) |
| 3.22 | Carpeta con 2.000 hijos: lista con scroll, pie con el resto y fila seleccionada sin bloque en el icicle | RF-EXP-4 | ![](03.22-miles-panel.png) |
| 3.23 | Nombres muy largos en la lista | RF-EXP-4 · RNF-7 | ![](03.23-nombres-panel.png) |
| 3.24 | Aviso «Ruta copiada» | RF-EXP-9 | ![](03.24-ruta-copiada.png) |
| 3.25 | Aviso de error «Ya no está en el disco» | RF-EXP-6 | ![](03.25-ya-no-esta.png) |
| 3.26 | Carpeta vacía | RF-EXP-4 | ![](03.26-vacia.png) |
| 3.27 | Windows 11 | RNF-8 | ![](03.27-windows.png) |

### Explorador de 2.1

Añadidas en `add-protected-paths` (canvas versión 20). El ajuste «alcance» de `Explorer.dc.html` gana el valor `2.1`: como `1.5`, con el candado tras el nombre de las filas protegidas y la línea «Protegida: no se puede borrar desde Barrendero» en la tarjeta, sin casillas. Las semillas distinguen la protección de la carpeta en sí (`pe`: raíz, `Users` y cada carpeta suya, la carpeta personal y sus carpetas estándar, `Applications`, `AppData` con `Local` y `Roaming`, `pagefile.sys`, `hiberfil.sys`) de la que incluye todo lo que contiene (`p`: `System`, `Library`, `private`, `Program Files*`, `Windows`, `ProgramData`), como las reglas del núcleo. Escenarios nuevos `protegida` (selección de `System` / `Windows`) y `personal` (foco en la carpeta personal). Como `Users`, `Applications`, la raíz y `~/Library` pasan a estar protegidas también en el alcance `completo`, la tarjeta muestra la línea de protegida y se reexportaron `03-explorador.png`, `03.1`, `03.3`–`03.6` y `03.8`; el resto salió idéntico píxel a píxel.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.28 | Candados en la lista de `Macintosh HD` y tarjeta de la raíz protegida | RF-PRT-1 · RF-DEL-8 | ![](03.28-protegidas.png) |
| 3.29 | Carpeta protegida seleccionada (`System`) | RF-DEL-8 | ![](03.29-protegida.png) |
| 3.30 | Carpeta personal: carpetas estándar protegidas en sí, `Development` no | RF-PRT-1 | ![](03.30-personal.png) |
| 3.31 | Windows 11: `C:` con `Users`, `Program Files*`, `Windows`, `ProgramData`, `pagefile.sys` y `hiberfil.sys` protegidos | RF-PRT-1 · RNF-8 | ![](03.31-windows.png) |
| 3.32 | Windows 11: carpeta personal con `AppData`, `Videos`, `Downloads` y `Documents` protegidos, `source` y `.nuget` no | RF-PRT-1 · RNF-8 | ![](03.32-personal-windows.png) |

### Navegación del panel (2.1b)

En `update-panel-navigation` (canvas versión 21), `Explorer.dc.html` cambia en todos los alcances con panel (`1.5`, `2.1` y `completo`). No hay alcance nuevo, porque el diseño anterior deja de ser la referencia:

- El clic en una fila de carpeta con algo dentro entra en ella, como en su bloque. En el alcance `completo`, la fila ya no marca la casilla al hacer clic: solo la casilla marca.
- Las filas pierden el botón chevron de entrar. Toda carpeta lleva el icono `folder` (16 px, `#9AA0A6`, decorativo), igual que el de fichero.
- «Otros ficheros» no lleva icono, pero reserva su hueco, para que el tamaño y la barra queden alineados con las demás filas.
- El botón «Subir a …» pasa a ser un botón fantasma denso «↑ <carpeta de arriba>» en una línea propia encima del título, que así no se desplaza. Se anuncia como «Subir a …».

Se reexportaron `03-explorador.png`, `03.1`–`03.8` y `03.19`–`03.32`. Las mesas de 1.4b (`03.9`–`03.18`), que no tienen panel, y la de control (`02.1-inicio.png`) salieron idénticas píxel a píxel.

### Explorador de 2.2: marcar para borrar

Añadidas en `add-deletion-cart` (canvas versiones 22 a 24). El ajuste «alcance» de `Explorer.dc.html` gana el valor `2.2`: como `completo`, sin lo que llega después (desplegable de unidad, «Sugerencias», segmento y leyenda «En Papelera», «Vaciar Papelera…» y «¿Qué es esto?»), con «Revisar y borrar…» siempre deshabilitado y la línea «→ hasta N GB libres al borrar lo marcado» sin la Papelera. Los escenarios nuevos son `menu-protegida` (menú de `System` / `Windows`), `dentro` (foco en una carpeta marcada) y `muchas` / `muchas-abierta` (diecisiete marcadas).

- **Versión 22**: «Otros ficheros» no lleva casilla (conserva su hueco), porque no se marca (decisión del usuario); las protegidas tienen la casilla deshabilitada; el elemento accesible de un bloque marcado termina en «, marcada».
- **Versión 23** (decisión del usuario al revisar las mesas): «Para borrar» deja de ser un panel bajo la lista, que le quitaba alto, y pasa a ser una **barra al pie** de la pantalla, a todo el ancho y solo con algo marcado: título, total, los chips en una línea (los que no caben, tras «+N», que la despliega en varias líneas con scroll; «Ver menos» la recoge) y «Revisar y borrar…». Desaparece el texto de ayuda del panel vacío. Los avisos suben por encima de la barra. El cambio vale también para el alcance `completo`, así que se reexportaron `03-explorador.png` y `03.1`–`03.8`; `03.27` salió distinta solo por el suavizado del texto (sin cambio visible) y se reexportó también. El resto y la mesa de control salieron idénticos píxel a píxel. En el canvas, cuántos chips caben se estima por el número de caracteres; la app los mide.
- **Versión 24** (decisión del usuario durante la implementación): la barra se ve **siempre**, para que la lista no cambie de tamaño al marcar: sin marcadas dice «0 GB», muestra la ayuda «Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio)…» en el sitio de los chips y «Revisar y borrar…» deshabilitado. También en el alcance `completo`: se reexportaron `03-explorador.png`, `03.4`–`03.8`, `03.33`, `03.36` y `03.39`; `03.35` salió distinta solo por el suavizado y se dejó como estaba.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.33 | Sin marcadas: barra «Para borrar» vacía con la ayuda, casillas de las protegidas deshabilitadas, «Marcado 0 GB» | RF-DEL-8 · RF-EXP-5 | ![](03.33-carrito-vacio.png) |
| 3.34 | `Developer` y `Caches` marcadas: rayado, tachado, barra de la unidad y barra «Para borrar» | RF-DEL-1, 2 · RF-EXP-5 | ![](03.34-carrito.png) |
| 3.35 | Menú de un bloque con «Marcar para borrar» y «Espacio» | RF-DEL-1 · RF-EXP-9 | ![](03.35-carrito-menu.png) |
| 3.36 | Menú de `System`: «Marcar para borrar» deshabilitado con «Protegida: no se puede borrar» | RF-DEL-8 | ![](03.36-carrito-protegida.png) |
| 3.37 | Dentro de `Developer` marcada: casillas marcadas y deshabilitadas, todo rayado | RF-DEL-1 | ![](03.37-carrito-dentro.png) |
| 3.38 | Windows 11 con `Docker` y `Temp` marcadas | RNF-8 | ![](03.38-carrito-windows.png) |
| 3.39 | Windows 11: menú de `AppData` con el teclado; el foco salta al primer elemento habilitado | RF-DEL-8 · RF-EXP-9 · RNF-7, 8 | ![](03.39-carrito-menu-fila.png) |
| 3.40 | Diecisiete marcadas: chips en una línea y «+12» | RF-DEL-2 | ![](03.40-carrito-muchas.png) |
| 3.41 | Diecisiete marcadas: barra desplegada con «Ver menos» | RF-DEL-2 | ![](03.41-carrito-abierta.png) |

### Explorador de 2.3b: confirmar y borrar

Añadidas en `add-deletion-dialog` (canvas versión 25). El ajuste «alcance» de `Explorer.dc.html` gana el valor `2.3b`: como `2.2`, con «Revisar y borrar…» habilitado con algo marcado, el diálogo de confirmación, el segmento y la leyenda «En Papelera» (lo que Barrendero ha movido en la sesión: empieza en 0 B, y lo que ya había en la Papelera sigue dentro de «En uso» hasta 2.5) y la línea «… y vaciar la Papelera» solo con algo en ella. Sin «Deshacer» ni «Vaciar Papelera…» en el aviso ni en la barra (2.4, 2.5). La opción de la Papelera dice «Se puede recuperar desde la Papelera…» en lugar de «Se puede deshacer». Escenarios nuevos: `confirmar-definitivo`, `borrando`, `borrado-parcial`, `sin-papelera`, `oferta`, `rechazada` y `foco-borrado`; los fallos usan los nodos de `ui/fixtures/trees/edge-cases.json` que ya los simulan en el mock (`Una sola carpeta` borrada en parte, `Sin permiso`, la carpeta de nombre larguísimo sin Papelera). Las mesas del alcance `completo` y la de control salieron idénticas píxel a píxel, así que no se reexportó ninguna.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.42 | Confirmar con la Papelera: rutas, «Cómo borrar» y foco en «Cancelar» | RF-DEL-3 | ![](03.42-borrar-confirmar.png) |
| 3.43 | Confirmar eliminando definitivamente (opción y botón en `danger`) | RF-DEL-3 | ![](03.43-borrar-definitivo.png) |
| 3.44 | Borrando: «Borrando 1 de 2…», barra de avance, sin botones | RF-DEL-3 · RNF-7 | ![](03.44-borrando.png) |
| 3.45 | Borrado con fallos: en parte (con el error y su ruta), no borrado (sigue marcado) y borrado | RF-DEL-7 | ![](03.45-borrado-parcial.png) |
| 3.46 | Sin Papelera: «Eliminar definitivamente…» en el resultado | RF-DEL-3 | ![](03.46-sin-papelera.png) |
| 3.47 | La oferta vuelve a la confirmación solo con eso y el definitivo elegido | RF-DEL-3 | ![](03.47-oferta-definitivo.png) |
| 3.48 | Petición rechazada por el backend (protegida): «No se ha borrado nada» | RF-PRT-2 | ![](03.48-rechazada.png) |
| 3.49 | Tras mover a la Papelera: «En Papelera 108 GB», aviso sin Deshacer ni Vaciar | RF-DEL-4, 9 | ![](03.49-tras-papelera.png) |
| 3.50 | Tras eliminar definitivamente: «Ahora tienes 321 GB libres» | RF-DEL-4 | ![](03.50-tras-definitivo.png) |
| 3.51 | Se borra el foco (`Developer` con el foco dentro): salto a `Library` | RF-DEL-5 | ![](03.51-foco-borrado.png) |
| 3.52 | Windows 11: confirmar con la Papelera de reciclaje | RNF-8 | ![](03.52-borrar-windows.png) |
| 3.53 | Windows 11: tras la Papelera de reciclaje | RNF-8 | ![](03.53-papelera-windows.png) |

### Explorador de 2.4: deshacer

Añadidas en `add-undo-delete` (canvas versión 26). El ajuste «alcance» de `Explorer.dc.html` gana el valor `2.4`: como `2.3b`, con «Deshacer» en el aviso tras mover a la Papelera (sin «Vaciar Papelera…», que llega con 2.5) y la opción de la Papelera con «Se puede deshacer…». «Deshacer» devuelve el árbol y «En Papelera» a como estaban y el aviso pasa a «Restaurado desde la Papelera: <bytes>». Escenarios nuevos: `deshacer`, `deshaciendo` (el botón ocupado conserva su ancho), `restaurado` y `deshacer-fallos` (la carpeta movida sigue en la Papelera porque otra con el mismo nombre ocupa su sitio). Las mesas de control (3.45 y 3.49) salieron idénticas píxel a píxel, así que no se reexportó ninguna.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.54 | Tras mover a la Papelera: aviso con «Deshacer» | RF-DEL-6, 9 | ![](03.54-deshacer.png) |
| 3.55 | Deshaciendo: «Deshacer» ocupado | RF-DEL-6 · RNF-7 | ![](03.55-deshaciendo.png) |
| 3.56 | Restaurado: árbol y «En Papelera» de vuelta, «Restaurado desde la Papelera: 108 GB» | RF-DEL-4, 6, 9 | ![](03.56-restaurado.png) |
| 3.57 | Deshacer con fallos: `Caches` con el sitio ocupado sigue en la Papelera | RF-DEL-6 | ![](03.57-deshacer-fallos.png) |
| 3.58 | Windows 11: aviso con «Deshacer» | RNF-8 | ![](03.58-deshacer-windows.png) |

### Explorador de 2.5: vaciar la Papelera

Añadidas en `add-empty-trash` (canvas versiones 27 y 28). El ajuste «alcance» de `Explorer.dc.html` gana el valor `2.5`: como `2.4`, con «Vaciar Papelera…» en el aviso tras mover a la Papelera y en la barra de la unidad, y con «En Papelera» igual al total de la Papelera de la unidad (lo que ya había, 6,8 GB en macOS y 4,1 GB en Windows, más lo movido), como el alcance `completo`. El diálogo de vaciar (mesa 3.5) gana el estado «vaciando» (sin botones, con «Vaciando la Papelera… · <total>») y una variante sin acceso para macOS sin «Acceso total al disco»: candado en lugar de la papelera, «Vacía la Papelera desde Finder», solo «Movido ahora con Barrendero» y «Abrir la Papelera» en lugar de «Vaciar Papelera»; en ese caso «En Papelera» es solo lo movido por Barrendero y lo que ya había sigue en «En uso». Escenarios nuevos: `vaciando`, `vaciada` («Papelera vaciada: 115 GB liberados · Ahora tienes 327 GB libres», sin «Vaciar Papelera…» en la barra), `vaciar-fallos` (quedan 2,0 GB en uso por otra app) y `vaciar-sin-acceso`; la mesa de Windows usa `vaciar` con `platform="Windows"`. La versión 28 cambia el fondo del candado a `sand.900` (`#3A3326`), que ya tenía token. Las mesas de control (3.4, 3.8, 3.49 y 3.54) salieron idénticas píxel a píxel y 3.5 solo distinta por el suavizado del texto (sin cambio visible), así que no se reexportó ninguna.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.59 | Vaciando: «Vaciando la Papelera… · 115 GB», sin botones | RF-DEL-10 · RNF-7 | ![](03.59-vaciando.png) |
| 3.60 | Papelera vaciada: «En Papelera 0 GB» y «Ahora tienes 327 GB libres» | RF-DEL-9, 10 | ![](03.60-vaciada.png) |
| 3.61 | Vaciado con fallos: quedan 2,0 GB en uso por otra app | RF-DEL-10 | ![](03.61-vaciar-fallos.png) |
| 3.62 | macOS sin «Acceso total al disco»: abrir la Papelera en Finder | RF-DEL-10 · RF-PER-1 | ![](03.62-vaciar-sin-acceso.png) |
| 3.63 | Windows 11: vaciar la Papelera de reciclaje | RNF-8 | ![](03.63-vaciar-windows.png) |

### Explorador de 3.3b: avisos del análisis

Añadidas en `add-explorer-scan-notices` (canvas versiones 37 y 38). El ajuste «alcance» de `Explorer.dc.html` gana el valor `3.3b`, que es como `2.5`. Con un análisis que tiene carpetas sin permiso, la cabecera muestra tras «Analizado hace…» el acceso «214 carpetas sin acceso» (botón fantasma denso con el icono `circle-alert` en `accent`), que abre el diálogo «Avisos del análisis». El diálogo tiene:

- los mismos avisos por motivo que Analizando, con la acción del permiso que falta;
- la lista de rutas agrupada por motivo, con «Y N más.», en una caja con desplazamiento propio;
- el aviso de lo que no se recorre;
- «Cerrar».

Sin carpetas sin permiso, la cabecera no muestra nada. En macOS son 193 carpetas protegidas por macOS y 21 sin permiso, de un análisis hecho sin «Acceso total al disco». En Windows son 12 sin permiso, de un análisis sin elevar.

Con el permiso ya concedido (escenario `avisos-concedido`), el aviso no ofrece «Abrir Ajustes del Sistema» y explica que reanalizar leerá las carpetas que el permiso abre y que las que protege SIP no se abren con ningún permiso. La confirmación de relanzar como administrador desde el Explorador cambia el texto: avisa de que el análisis se podrá volver a abrir desde Unidades.

Escenarios nuevos: `avisos`, `avisos-lista`, `avisos-concedido` y `avisos-relanzar`; las mesas de Windows usan `platform="Windows"`. Al ancho mínimo de la ventana (960 px) el acceso cabe en la misma línea de la cabecera. La versión 38 ajusta el canvas a los tokens que usa el código: el acceso pasa a 14 px semibold con un icono de 14, como un `Button` fantasma denso; el diálogo mide 560 px (`dialog.md`) y la lista llega a 300 px (`dialog.list-max`). Las mesas de control (`03-explorador.png` y `03.63-vaciar-windows.png`) salieron idénticas píxel a píxel.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.64 | Cabecera con «214 carpetas sin acceso» | RF-SCN-7 | ![](03.64-avisos.png) |
| 3.65 | Avisos del análisis: macOS sin «Acceso total al disco» | RF-SCN-7 · RF-PER-1 · RNF-7 | ![](03.65-avisos-sin-permiso.png) |
| 3.66 | Avisos del análisis: permiso ya concedido (sugiere reanalizar) | RF-SCN-7 · RF-PER-1 | ![](03.66-avisos-concedido.png) |
| 3.67 | Windows 11 sin elevar: «Ejecutar como administrador» | RF-SCN-7 · RF-PER-2 · RNF-8 | ![](03.67-avisos-windows.png) |
| 3.68 | Windows 11: abrir como administrador desde el Explorador | RF-PER-2 | ![](03.68-avisos-relanzar.png) |

### Explorador de 3.3c: ancho del panel

Añadidas en `add-resizable-panel` (canvas versión 39). El ajuste «alcance» de `Explorer.dc.html` gana el valor `3.3c`, que es como `3.3b`, y hay un ajuste nuevo, «divisor» (`reposo`, `encima`, `arrastrando`, `foco`). El panel derecho ocupa el 25 % del ancho del Explorador, entre 360 y 720 px (`explorer.panel-min`, `explorer.panel-max`, `ratio.panel`). A 1440 px sigue en 360 px, como hasta ahora; a 2560 px mide unos 624 px.

El divisor ocupa el hueco de 20 px entre el icicle y el panel y en reposo no se ve (decisión del usuario). Con el puntero encima, arrastrando o con el foco, pinta en el centro una línea `accent` de 2 px (`splitter.line`). Con el foco, también el anillo blanco de `focus.ring`. Arrastrando (escenario de la mesa 3.71), el panel mide 560 px. El cursor de redimensionar no sale en las capturas.

Las mesas de control (`03-explorador.png`, `03.27-windows.png` y `03.64-avisos.png`) salieron idénticas píxel a píxel: el ancho automático y el divisor invisible no cambian nada a 1440 px.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.69 | Panel ancho en un monitor grande (2560 × 1440) | RF-EXP-4 | ![](03.69-panel-ancho.png) |
| 3.70 | Puntero sobre el divisor del panel | RF-EXP-4 | ![](03.70-divisor-encima.png) |
| 3.71 | Arrastrando el divisor: panel a 560 px | RF-EXP-4 | ![](03.71-divisor-arrastrando.png) |
| 3.72 | Divisor con el foco del teclado | RF-EXP-4 · RNF-7 | ![](03.72-divisor-foco.png) |
| 3.73 | Windows 11: panel ancho a 2560 px | RF-EXP-4 · RNF-8 | ![](03.73-panel-ancho-windows.png) |

### Explorador de 4.2: treemap

Añadidas en `add-treemap-view` (canvas versión 45). El ajuste «alcance» de `Explorer.dc.html` gana el valor `4.2`, que es `4.1b` más el selector «Icicle / Treemap» a la derecha de la ruta de navegación, y hay dos ajustes nuevos: «vista» (`icicle`, `treemap`) y «selector» (`reposo`, `foco`), más los escenarios `usuarios` (selección de `Users` en la raíz) y `ficheros-tip` (`Downloads` con el tooltip del fichero grande). El selector es un grupo de opciones de `target.dense` de alto sobre `bg.sunken` con borde `border.default`; la elegida va en `bg.raised` y `text.primary`, y la otra en `text.secondary`. Iconos de Lucide `rows-3` (icicle) y `layout-dashboard` (treemap), de 14 px (`icon.14`; al implementar se pasaron de 16 a 14 px porque no hay token de 16 y se reexportaron las siete mesas).

El treemap dibuja una vista como la del icicle pero con 5 niveles (el foco y 4 por debajo) como rectángulos *squarified*, de mayor a menor. Cada carpeta con sus hijos dentro lleva una cabecera de 20 px (`treemap.header`) con «nombre · tamaño» y un interior oscurecido con `overlay.scrim`, con 3 px de margen (`treemap.pad`) y 3 px entre hermanos (`treemap.gap`); lo recortado por pequeño deja su hueco oscuro al final. Desde la versión 53 (`fix-crisp-map-edges`), los hijos quedan a 3 px de hueco oscuro del margen de su carpeta por los cuatro lados, como entre hermanos (antes solo abajo y a la derecha, que se leía como una sombra), y el borde interior de 1 px de las carpetas desaparece: solo lo llevan los ficheros (2 px) y el seleccionado (el anillo), como en el icicle. Cada nivel por debajo del foco se aclara una vez más con `overlay.depth` (blanco al 10 %), y todos los bloques llevaban un borde interior de 1 px con `overlay.block-edge` (2 px los ficheros), para que una carpeta y sus hijos se distinguieran aunque fueran del mismo tipo; desde la versión 53, solo los ficheros, y lo hace el hueco oscuro alrededor de los hijos (se añadió al implementar, tras ver el treemap «plano» en una carpeta toda de Desarrollo; se reexportaron 3.75–3.77, 3.79 y 3.80, y 3.74, 3.78 y la de control `03-explorador` salieron idénticas). Una carpeta cuyo interior no llega a 48 × 48 px (`treemap.nest-min`), o que no llega a 64 px de ancho para el nombre de su cabecera (`treemap.label-min`), se pinta lisa, sin sus hijos (los 5 niveles y esta regla se añadieron al implementar, tras la segunda revisión del usuario; se reexportaron 3.75, 3.79 y 3.80). Las hojas llevan nombre y tamaño desde 44 px de alto, solo el nombre desde 28 px y nada por debajo (`treemap.label-lines`, `treemap.label-line`; 64 px de ancho, `treemap.label-min`). La cabecera del foco lleva «↑ » fuera de la raíz. El resto es como en el icicle: color del tipo, rayado de lo marcado, anillo blanco del seleccionado, borde e icono de fichero, «Otros ficheros» atenuado, tooltip (reflejado a la izquierda si no cabe) y menú. Radio de 4 px (`treemap.radius`). En el canvas el treemap mide 580 px de alto; en la app ocupa el alto que queda en la columna del mapa (mínimo `treemap.min-height`).

Las mesas de control (`03-explorador.png`, `03.69-panel-ancho.png` y `04.6-explorador-acceso.png`) salieron idénticas byte a byte: el selector solo existe en el alcance `4.2`.

En la versión 53 (`fix-crisp-map-edges`, decisión del usuario del 2026-11-30 al ver el treemap con su disco), dos cambios en `Explorer.dc.html` para que las cajas se vean nítidas. `treemapLayout` deja un hueco (`GAP`, 3 px) oscuro alrededor de los hijos de cada carpeta por los cuatro lados: antes solo quedaba abajo y a la derecha, tras el último hijo, y parecía una sombra. Y los bloques de carpeta pierden el borde interior de 1 px con `overlay.block-edge`: era un tono intermedio entre el color del bloque y el fondo oscuro, que el ojo lee como desenfoque; ahora cada borde es un salto entre el color y el oscuro, como en el icicle, y el hueco oscuro basta para separar una carpeta de sus hijos del mismo tipo. Se probó también oscurecer todo el interior de la carpeta, dejándole el color solo en la cabecera, y se descartó porque se perdían las agrupaciones. Se reexportaron 3.75–3.77, 3.79, 3.80 y 7.5. La mesa de control 3.74 (con el icicle) y la 3.78 (solo la cabecera del foco) salieron idénticas byte a byte. Publicada también en el canvas de claude.ai, que pasa de la versión 51 a la 53 (la 52 no se había publicado allí).

En la versión 54 (`improve-dialog-close-and-focus`, 4.2e, decisiones del usuario del 2026-11-30), tres cambios en las cinco fuentes (`Main`, `Scan`, `Explorer`, `Sugerencias` y `DesignSystem`). **La X**: cada diálogo lleva arriba a la derecha un botón de icono `x` («Cerrar»; 36 px, fantasma, a 18 px de los bordes) que hace lo mismo que Esc, y su cabecera deja 36 px a la derecha para no pisarla; el diálogo de borrando no la tiene y el de vaciar la Papelera solo antes de vaciar. **Nada resaltado al abrir**: «Cancelar» ya no se pinta enfocado (antes, con `bg.menu-hover` en «Preguntando a Claude» y al volver a analizar). **Botón secundario con relleno**: los secundarios neutros (y el engranaje y los enlaces con borde) usan `button.secondary-surface` y `button.secondary-border` (variables `--c-button-secondary-*`, en `PALETTES.oscuro` y `PALETTES.claro`), validados por el usuario; los de tono (`accent`) no cambian. Además, «Cerrar» es el botón principal en Ajustes, en la lista de carpetas sin permiso de Analizando, en los avisos del Explorador, en el resultado y el rechazo del borrado, y «Volver al informe» en lo enviado a Claude. La página «Sistema de diseño» lista los dos tokens nuevos. Se reexportaron 149 mesas (todas las que muestran un diálogo, un botón secundario o el engranaje), también `01-unidades-windows.png` con su envoltorio local; las de control (`01.1`, `01.3`–`01.5`, `01.11`, `03.15` y `04.1`, sin ninguno de los tres) salieron idénticas byte a byte, y antes de editar, `02.1-inicio.png` y `01-unidades-windows.png` se reprodujeron byte a byte con las fuentes de la versión 53.

En la versión 55 (`adapt-icicle-depth`, 4.2f, decisión del usuario del 2026-11-30), el icicle de `Explorer.dc.html` ocupa el mismo espacio que el treemap (un mapa de 990 × 580 px) y muestra los niveles que tienen sentido: recorre hasta 8 niveles y deja las filas hasta la más profunda con algún bloque de al menos 64 px dibujados (`icicle.label-min`) o la del seleccionado, sin bajar ninguna de 44 px (`icicle.row-min`); la del foco mide 48 px y las demás se reparten el resto por los pesos 76 : 66 : 58 : 52 (52 desde la quinta). El ajuste «depth» de la mesa desaparece. Los menús de bloque de los escenarios se colocan sobre su bloque, como en el treemap, porque los bloques cambian de sitio con el alto de las filas. Se reexportaron 92 mesas: todas las del Explorador con el icicle (`03-explorador.png`, `03.1`–`03.14`, `03.16`, `03.18`–`03.74`, `03.81`–`03.88`, `04.6`, `07.4`, `07.6`, `07.7` y `08`–`08.6`); «Cargando» (3.15) y «Sin análisis» (3.17) salieron idénticas, y el renderizado de las fuentes anteriores coincidía byte a byte con 87 de las 94 capturas del repo.

En la versión 56 (`fix-treemap-header-text`, 4.2g, decisión del usuario del 2026-11-30), el texto de la cabecera del treemap se centra en la parte de la franja que se ve. La línea de 14 px de la cabecera lleva `(20 − 14) / 2 = 3 px` de margen arriba, como antes, y `3 + 3 / 2 = 4,5 px` cuando el bloque está seleccionado, para centrarla entre el anillo de 3 px y el borde de abajo de la franja (antes se pegaba al anillo). En la app, el texto se centra por la altura de las mayúsculas medida con la fuente del sistema. Solo cambia `pad` en `treemapVals` de `Explorer.dc.html`. Se reexportaron 3.75, 3.78, 3.79 y 3.80, las que tienen una carpeta con cabecera seleccionada. La mesa de control 3.74 y las 3.76 y 3.77, en las que lo seleccionado es una hoja, salieron idénticas byte a byte. La 7.5 tampoco cambia, pero la del repo difería ya del renderizado de las fuentes de la versión 55 solo en el suavizado, así que se dejó como estaba. Publicada también en el canvas de claude.ai.

En la versión 57 (`fix-tooltip-tall-blocks`, 4.2h, decisión del usuario del 2026-11-30), el tooltip del treemap de `Explorer.dc.html` se coloca como en la app: debajo del bloque, encima si no cabe y, si el bloque no le deja sitio ni debajo ni encima, justo debajo o encima del puntero (que en el canvas es el centro del bloque), con 6 px de hueco (`space.6`) y siempre dentro del mapa. Antes se dibujaba siempre bajo el bloque, y en la mesa 3.76, donde el fichero llena el alto de `Downloads`, quedaba por debajo del mapa, fuera de él. Se reexportó 3.76; las mesas de control 3.74 y 3.75 salieron idénticas byte a byte. Publicada también en el canvas de claude.ai.

En la versión 52 (`make-treemap-default-view`, decisión del usuario del 2026-11-29), el selector pasa a ser «Treemap / Icicle»: el treemap es la primera opción, porque es la vista con la que se abre el Explorador sin preferencia guardada (decisión 22 de 01-funcional, reabierta). Solo cambia el orden de las opciones en `Explorer.dc.html` (`viewToggleVals` y la plantilla del selector). El ajuste «vista» del canvas sigue valiendo `icicle` por defecto, porque cada mesa es un estado explícito y no el primer arranque. Se reexportaron las mesas que muestran el selector: 3.74–3.88, 7.4, 7.5, 7.7 y 8. La mesa de control `03-explorador.png` (alcance `completo`, sin selector) salió idéntica byte a byte, igual que 7.6, 8.1, 8.2, 8.4 y 8.6, donde un diálogo tapa el selector. En 8.3 y 8.5 el selector también queda tapado y solo cambiaba el suavizado del texto, así que se dejaron como estaban.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.74 | Selector Treemap / Icicle, con el icicle | RF-EXP-8 | ![](03.74-selector.png) |
| 3.75 | Treemap en la raíz con `Users` seleccionado | RF-EXP-8 · RF-EXP-3 | ![](03.75-treemap.png) |
| 3.76 | Treemap: fichero grande, «Otros ficheros» y tooltip | RF-EXP-8 · RF-EXP-10 | ![](03.76-treemap-ficheros.png) |
| 3.77 | Treemap: marcadas y menú contextual | RF-EXP-8 · RF-EXP-9 · RF-DEL-1 | ![](03.77-treemap-menu.png) |
| 3.78 | Treemap: carpeta con 2.000 hijos pequeños | RF-EXP-8 | ![](03.78-treemap-miles.png) |
| 3.79 | Selector con el foco del teclado | RF-EXP-8 · RNF-7 | ![](03.79-selector-foco.png) |
| 3.80 | Treemap en Windows 11 | RF-EXP-8 · RNF-8 | ![](03.80-treemap-windows.png) |

### Explorador de 4.2i: interruptor del tooltip

Añadidas en `add-tooltip-toggle` (canvas versión 58, decisión del usuario del 2026-11-30). El ajuste «alcance» de `Explorer.dc.html` gana el valor `4.2i`: el de `4.4a` más un interruptor del tooltip a la derecha del selector «Treemap / Icicle», separado 8 px (`space.8`). Es un botón de icono de dos estados en pista, de la misma familia que el selector: una pista hundida (`bg.sunken`, borde `border.default`, radio 10 y relleno de 3 px) con un botón de 36 × 36 px sin borde, radio 8 e icono de 14 px. Activado, el icono es `message-square-text` de Lucide en `text.primary` sobre `bg.raised`, como la opción elegida del selector. Desactivado, es `message-square-off` (tachado) en `text.secondary` sobre fondo transparente. El nombre accesible y el `title` son siempre «Detalles al pasar el puntero», y el estado va en `aria-pressed`. Mide 44 px de alto, igual que el selector. Gana también el ajuste «detalles» (`activado`, `desactivado`): desactivado, ningún bloque muestra tooltip, pero el bloque bajo el puntero se sigue resaltando. El ajuste «selector» gana el valor `foco-detalles`, que muestra el anillo de foco por dentro del interruptor, como en las opciones del selector. Antes se probó un botón con borde de 44 px y un icono de 20 px, que el usuario descartó porque pesaba más que el propio selector.

Ninguna mesa anterior usa `4.2i`, así que no se reexportó ninguna. Las mesas de control 3.74, 3.75, 3.76, 3.79, 3.81 y 3.87 salieron idénticas byte a byte. Cada estado es un envoltorio `ExplorerDetalles*.dc.html`.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.89 | Interruptor del tooltip activado, junto al selector, con el tooltip de un fichero | RF-EXP-11 · RF-EXP-8 | ![](03.89-detalles.png) |
| 3.90 | Interruptor desactivado: el fichero bajo el puntero, resaltado y sin tooltip | RF-EXP-11 | ![](03.90-detalles-desactivado.png) |
| 3.91 | Interruptor con el foco del teclado | RF-EXP-11 · RNF-7 | ![](03.91-detalles-foco.png) |

### Explorador de 3.5: engranaje de Ajustes

Añadida en `add-language-setting` (canvas versión 46). El ajuste «alcance» de `Explorer.dc.html` gana el valor `3.5`: el de `4.2` más un botón con el engranaje (`settings` de Lucide, 20 px) a la derecha de «Reanalizar», de 44 × 44 px con borde `border.strong`, radio 10 e icono en `text.body`; con el puntero encima, `bg.row-hover`, `border.hover` y `text.primary`. Abre Ajustes.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.81 | Explorador con el engranaje de Ajustes | RF-SET-1 | ![](03.81-engranaje.png) |

### Explorador de 3.4: volver a analizar una carpeta y desfase

Añadidas en `add-folder-rescan` (canvas versión 48). El ajuste «alcance» de `Explorer.dc.html` gana el valor `3.4`, que es el de `3.5` más:
- «Volver a analizar esta carpeta» (`refresh-cw` de Lucide) al final del menú contextual y al pie de la tarjeta de selección (botón fantasma denso), solo en carpetas que no son la raíz: no en ficheros grandes ni en «Otros ficheros»;
- el diálogo modal «Volviendo a analizar «…»» (520 px, `dialog.sm`) con la ruta en mono, una barra de avance indeterminada, «12.480 ficheros · 3,1 GB» en vivo, la línea «Solo se vuelve a leer esta carpeta; el resto del análisis no cambia.» y «Cancelar» con el foco;
- el aviso claro de siempre al terminar, con la marca de éxito («Carpeta actualizada: «web-portfolio»», «Antes 12,6 GB · ahora 1,9 GB») o con una «i» si la carpeta ya no estaba («Ya no estaba: «archivo-2022»», «Se ha quitado del análisis.»);
- el aviso de desfase entre la cabecera y la barra de la unidad, con el mismo aspecto que el de permisos de Unidades (superficie de acento, icono `circle-alert`): «El disco ha cambiado desde el análisis», «Hay 12,4 GB más en uso que cuando se analizó. Reanaliza la unidad para verlo al día.», «Reanalizar» y «Cerrar».

Escenarios nuevos: `reanalizar-tarjeta`, `reanalizando`, `reanalizada`, `reanalizada-ya-no` y `desfase`. La mesa 3.82 es el escenario `menu` con el alcance `3.4`. Cada estado es un envoltorio `ExplorerReanaliz*.dc.html` o `ExplorerDesfase*.dc.html`. Con dos botones en su acción, el aviso de desfase no necesita un `Banner` con cierre propio (pregunta abierta del design de `add-folder-rescan`). Las mesas de control (`03-explorador.png`, `03.74-selector.png` y `03.81-engranaje.png`) salieron idénticas byte a byte.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 3.82 | Menú de una carpeta con «Volver a analizar esta carpeta» | RF-SYN-1 · RF-EXP-9 | ![](03.82-reanalizar-menu.png) |
| 3.83 | La acción en la tarjeta de selección | RF-SYN-1 | ![](03.83-reanalizar-tarjeta.png) |
| 3.84 | Volviendo a analizar una carpeta, con «Cancelar» | RF-SYN-1 · RNF-7 | ![](03.84-reanalizando.png) |
| 3.85 | Carpeta actualizada: antes y ahora | RF-SYN-1 | ![](03.85-reanalizada.png) |
| 3.86 | La carpeta ya no estaba: se quita del análisis | RF-SYN-1 | ![](03.86-ya-no-estaba.png) |
| 3.87 | Aviso de desfase (macOS, 12,4 GB más en uso) | RF-SYN-2 | ![](03.87-desfase.png) |
| 3.88 | Aviso de desfase en Windows 11 (8,0 GB menos en uso) | RF-SYN-2 · RNF-8 | ![](03.88-desfase-windows.png) |

### Logo: escoba mágica (versiones 29 y 30)

El logo de la cabecera de `Main`, de `Explorer` y de `DesignSystem` era un trazo dibujado a mano que, en la app, se había sustituido por el `brush` de Lucide, que parece un pincel. Pasa a ser una escoba mágica dibujada a medida (escoba de bruja con las cerdas abiertas, una estrella de cuatro puntas y un destello), el mismo dibujo que `ui/src/lib/icons/MagicBroom.svelte` y que el icono de la app. La versión 30 acorta las cerdas interiores para que no toquen el contorno. Se reexportaron todas las mesas de Unidades (`01-unidades-*.png`, `01.1`–`01.5`), todas las del Explorador (`03-explorador.png`, `03.1`–`03.63`) y `05-sistema-de-diseno.png`; la mesa de control (`02.1-inicio.png`) salió idéntica píxel a píxel.

## Sugerencias · estados

Añadidas en `add-suggestions-screen` (canvas versión 40, página «Sugerencias»). `Sugerencias.dc.html` se rehízo con lo que existe tras 4.1a (`add-suggestion-rules`): solo reglas de `rules/suggestions.toml`, sin Docker, simuladores, Windows Update ni instaladores (decisión 19 de [01-funcional.md §7](../01-funcional.md)); la Papelera es una tarjeta propia al final, sin casilla y con «Vaciar Papelera…»; el resumen lleva «Revisar y borrar…», que abre la confirmación, y el espacio libre se cuenta como en la barra de la unidad del Explorador (con la Papelera si se puede leer). Gana el ajuste «escenario» (`normal`, `cargando`, `vacia`, `ninguna`, `sin-acceso`, `confirmar`); cada estado es un envoltorio `Sugerencias*.dc.html`. Los datos son los del backend simulado (`ui/fixtures/suggestions/`) sobre los árboles del canvas: en macOS, cinco sugerencias (una «Revisar») que suman 98,3 GB, con 212 GB libres y 6,8 GB en la Papelera; en Windows, tres que suman 30,3 GB, con 44,5 GB libres y 4,1 GB en la Papelera de reciclaje. `Explorer.dc.html` gana el alcance `4.1b`: el de `3.3c` más «Sugerencias · <total>» en la cabecera.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 4 | Normal (macOS): las seguras seleccionadas | RF-SUG-1..3 | ![](04-sugerencias-macos.png) |
| 4 | Windows 11 | RF-SUG-1..3 | ![](04-sugerencias-windows.png) |
| 4.1 | Cargando | RF-SUG-1 | ![](04.1-cargando.png) |
| 4.2 | Sin sugerencias (con la Papelera) | RF-SUG-1, RF-DEL-10 | ![](04.2-sin-sugerencias.png) |
| 4.3 | Todas desmarcadas | RF-SUG-3 | ![](04.3-ninguna.png) |
| 4.4 | Papelera sin «Acceso total al disco» (macOS) | RF-DEL-10 | ![](04.4-papelera-sin-acceso.png) |
| 4.5 | Confirmar: una fila por sugerencia | RF-SUG-3, RF-DEL-3 | ![](04.5-confirmar.png) |
| 4.6 | Explorador con «Sugerencias · 98,3 GB» | RF-SUG-1 | ![](04.6-explorador-acceso.png) |
| 4.7 | Exclusiones sin «Acceso total al disco» (macOS): lo no contado y una regla sin nada que borrar | RF-SUG-1, 2 · RF-PER-1 | ![](04.7-excluidas.png) |
| 4.8 | Exclusiones en Windows 11 sin elevar | RF-SUG-1, 2 · RF-PER-2 | ![](04.8-excluidas-windows.png) |

Las mesas 4.7 y 4.8 se añadieron en `add-suggestion-exclusions` (canvas versiones 41 a 44, validadas por el usuario el 2026-11-27; en la 42 la mesa 4.7 pasa a 1240 px de alto para que se vea la Papelera, en la 43 la mesa 4.8 gana la tarjeta de Windows Update y en la 44 cambia su explicación). `Sugerencias.dc.html` gana el escenario `excluidas`: es el análisis sin «Acceso total al disco» (macOS) o sin elevar (Windows), con los datos de `ui/fixtures/suggestions/{macos,windows}-excluded.json`. Una tarjeta con exclusiones lleva bajo la explicación una línea en `text.secondary` con un triángulo de aviso decorativo («Sin contar 12 carpetas sin permiso») y, si es por permiso, el enlace «Ver los avisos del análisis», que abre el diálogo de avisos del Explorador. Una regla que solo ha encontrado carpetas excluidas (en macOS, `user-logs` en «Sistema y apps») es una tarjeta sin casilla ni tamaño, con un icono de prohibido decorativo, el título y el badge atenuados y la razón en esa misma línea («No se ha podido leer: 1 carpeta sin permiso»); no cuenta en «N de M sugerencias» ni en el total de su grupo, que no se muestra si solo tiene tarjetas así. En Windows, la regla `windows-update` sobre `C:\Windows\SoftwareDistribution\Download` (protegida) es siempre una tarjeta sin casilla: «Protegida: no se puede borrar · 7,2 GB», sin enlace, con la explicación de que Windows la vacía solo y de dónde probar a limpiarla (decisión 21 de [01-funcional.md §7](../01-funcional.md)). En macOS, sin el permiso, la Papelera tampoco se puede leer (como en 4.4). Los envoltorios son `SugerenciasExcluidas.dc.html` y `SugerenciasExcluidasWindows.dc.html`. Las mesas de control (`04.4-papelera-sin-acceso.png` y `04-sugerencias-windows.png`) salieron idénticas byte a byte.

## Ajustes · estados

Añadidas en `add-language-setting` (canvas versión 46, página «Ajustes · estados»). `Main.dc.html` gana los ajustes «gear» (el engranaje en la cabecera, como en el Explorador), «ajustes» (`cerrado`, `abierto`, `sin-guardar`, `foco`), «idioma» (`es`, `en`: la pantalla y el diálogo en inglés; solo los textos de los escenarios `normal` y `saved` de macOS), «eleccion» (`sistema`, `es`, `en`) y «sistema» (`es`, `en`: el idioma que da el sistema). Ajustes es un diálogo modal sobre la pantalla actual (`Dialog` de 520 px, `dialog.sm`, sobre `overlay.scrim`): título «Ajustes», la sección «General» (encabezado como «Unidades»), el ajuste «Idioma» con «Se aplica al momento en toda la app.» y un grupo de opciones vertical (`RadioGroup` sin marco): «Igual que el sistema (Español)», «Español» y «English». Los nombres de idioma se escriben siempre en su propio idioma. Si no se pudo guardar la elección, un `Notice` de aviso («No se ha podido guardar la elección», a qué idioma volverá a abrirse y el mensaje del sistema en mono). Pie con «Cerrar»; sin botón de guardar. Cada estado es un envoltorio `Ajustes*.dc.html`. Las mesas de control (`01-unidades-macos.png`, `01-unidades-windows.png`, `01.3-una-unidad.png`, `01.8-guardados.png`, `03-explorador.png`, `03.74-selector.png` y `04.6-explorador-acceso.png`) salieron idénticas byte a byte.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 6 | Ajustes en macOS, «Igual que el sistema (Español)» | RF-SET-1 · RNF-9 | ![](06-ajustes-macos.png) |
| 6.1 | En inglés, «English» elegido con el sistema en español | RNF-9 | ![](06.1-ajustes-ingles.png) |
| 6.2 | Windows 11 | RF-SET-1 · RNF-8 | ![](06.2-ajustes-windows.png) |
| 6.3 | No se pudo guardar la elección | RF-SET-1 | ![](06.3-sin-guardar.png) |
| 6.4 | Foco del teclado en «Español», elegida con las flechas | RNF-7 | ![](06.4-foco.png) |
| 6.5 | Sección «IA» con «Usar Claude» desactivado (`add-ai-folder-explain`) | RF-SET-5 · RF-AI-1 | ![](06.5-ia-desactivada.png) |
| 6.6 | IA activada: «Claude Code 2.1.332 · sesión iniciada (Max)» y el modelo, «Opus» por defecto | RF-SET-5 · RF-AI-1 | ![](06.6-ia-lista.png) |
| 6.7 | IA activada sin Claude Code, en Windows 11, con cómo instalarlo (mesa de 900 px de alto: en la ventana de 800 px el diálogo se desplaza por dentro) | RF-SET-5 · RF-AI-1 | ![](06.7-ia-no-encontrado.png) |

En la versión 47, la mesa 6.4 pasa a mostrar «Español» marcada además de enfocada: al implementarla, las flechas de un grupo de radios nativo mueven la selección con el foco (`AjustesFoco.dc.html` gana `eleccion="es"`). Se reexportó `06.4-foco.png`; la de control `06-ajustes-macos.png` salió idéntica byte a byte. Las versiones 46 y 47 se publicaron también en el canvas de claude.ai.

En la versión 49 (`add-light-theme`), Ajustes gana en «General», bajo «Idioma», el ajuste «Apariencia» con «“Igual que el sistema” sigue el modo claro u oscuro de macOS.» (o de Windows) y el grupo «Igual que el sistema», «Claro» y «Oscuro» (ajuste «apariencia» de `Main`: `sistema`, `claro`, `oscuro`). Al validar (decisión del usuario, 2026-11-27), los dos grupos de opciones, «Idioma» y «Apariencia», pasan de vertical a horizontal para que el diálogo sea más compacto (`RadioGroup` con `orientation="horizontal"`: en fila, con `space.8` / `space.18` de hueco y salto de línea si no caben; caben en una línea en español y en inglés). Se reexportaron 6–6.4 y 7.9.

En la versión 50 (`add-ai-folder-explain`), Ajustes gana la sección «Inteligencia Artificial» tras «General» (ajustes «ia» de `Main`: `desactivada`, `lista`, `sin-sesion`, `no-encontrado`; «modelo»: `fable`, `opus`, `sonnet`, `haiku`; y «alto», para exportar mesas más altas que la ventana de 800 px: en la app el diálogo se desplaza por dentro). La casilla «Usar Claude» con lo que se envía; activada, el estado de Claude Code (obtenido sin gastar uso) o un aviso con la orden que lo resuelve y «Comprobar de nuevo», y el grupo «Modelo» en horizontal. **Al validar** (decisión del usuario, 2026-11-28): la sección se titula «Inteligencia Artificial» (no «IA») y el diálogo de Ajustes pasa de 520 a **720 px** de ancho para aprovechar la pantalla (token nuevo `size.dialog.lg`), con lo que, con la IA activada y Claude Code listo, cabe en 800 px. **No hay campo de token**: Barrendero usa el Claude Code del usuario. Se reexportaron 6–6.4 y 7.9 (todas muestran la sección «Inteligencia Artificial» desactivada); las de control `01-unidades-macos.png`, `01.8-guardados.png` y `03.87-desfase.png` salieron idénticas byte a byte.

## IA

Añadidas en `add-ai-folder-explain` (canvas versión 50, página «IA»). `Explorer.dc.html` gana el alcance `4.4a` (3.4 más la IA) y los escenarios `ia-menu`, `ia-preguntando`, `ia-informe`, `ia-guardado`, `ia-enviado`, `ia-sin-sesion` e `ia-no-instalado`. «¿Qué es esto?» va al final del menú contextual de una carpeta, tras un separador, con el icono de ayuda y la badge «IA» del concepto original. El diálogo (720 px, `size.dialog.lg`, desplazable por dentro) se titula «¿Qué es «<carpeta>»?» con su tamaño y su ruta con `~`, y tiene cuatro vistas: preguntando (barra indeterminada, «Preguntando a Claude (Opus)… 0:24», qué se envía y «Cancelar» con el foco), informe (modelo y fecha, aviso si la carpeta cambió, la explicación y «Para ahorrar espacio» con una tarjeta por recomendación: ruta, tamaño, acción —sin repetirla cuando es «Revisar»—, badge «Seguro» / «Revisar», candado si es protegida y el motivo; recordatorio de que Barrendero no marca ni borra nada; «Ver lo que se envió», «Volver a preguntar» y «Cerrar»), lo enviado (el JSON exacto) y error (aviso con la orden que lo resuelve y el detalle de Claude Code). La tarjeta de selección gana «Informe de Claude · hace 2 días» si la carpeta tiene un informe guardado. Todo con los tokens existentes, también en claro. Al implementarlo (7.5), la cabecera del diálogo pasa a la de `Dialog`: el título y debajo la ruta completa y el tamaño («/Users/jomalopez · 526 GB»), en vez del tamaño a la derecha del título y la ruta con `~`; se reexportaron 8.1–8.6 (la de control 3.87 y la 8, sin diálogo, idénticas).

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 8 | Menú de `Developer` con «¿Qué es esto?» | RF-EXP-9 · RF-AI-1 | ![](08-ia-menu.png) |
| 8.1 | Preguntando a Claude por la carpeta personal | RF-AI-2 | ![](08.1-preguntando.png) |
| 8.2 | Informe: dos «Seguro», tres «Revisar» (una protegida) y un «Mover» | RF-AI-3 · RF-PRT-1 | ![](08.2-informe.png) |
| 8.3 | Informe guardado hace 2 días, reabierto desde la tarjeta tras borrar DerivedData: aviso de cambio y una recomendación descartada | RF-AI-4 | ![](08.3-guardado.png) |
| 8.4 | «Ver lo que se envió» | RF-AI-2 · RNF-6 | ![](08.4-enviado.png) |
| 8.5 | Error: Claude Code sin sesión (macOS) | RF-AI-1 | ![](08.5-sin-sesion.png) |
| 8.6 | Error: Claude Code no instalado (Windows 11), con «Abrir Ajustes» | RF-AI-1 · RNF-8 | ![](08.6-no-instalado.png) |

### Sugerencias de Claude (4.4b)

Añadidas en `add-ai-drive-analysis` (canvas versión 51, página «IA»; validadas por el usuario el 2026-11-28 y publicadas también en el canvas de claude.ai, que pasa de la versión 47 a la 51). `Sugerencias.dc.html` gana los escenarios `ia-sin-informe`, `ia-analizando`, `ia-informe`, `ia-desfasado`, `ia-confirmar` e `ia-sin-sesion`: la sección «Sugerencias de Claude» (encabezado como los grupos, con el icono `sparkles` en acento y, a la derecha, el total de lo que se puede borrar) va tras los grupos de las reglas y antes de la Papelera. Sin informe, una tarjeta con lo que se envía y «Analizar la unidad con Claude»; analizando, «Analizando la unidad con Claude (Opus)… 1:12», una barra indeterminada y «Cancelar», con el resto de la pantalla usable; con informe, la visión general, «Claude Opus 5.5 · hace 3 horas · Ver lo que se envió · Volver a analizar con Claude», el aviso de desfase si toca (como el del informe de una carpeta), una tarjeta por recomendación, la línea de descartados y el recordatorio de que Barrendero no selecciona ninguna; el error es un `Notice` de aviso con la orden que lo resuelve, el detalle de Claude Code y «Reintentar». Las tarjetas de Claude son `SuggestionCard` con `source: "claude"`: título con el nombre corto, la ruta con `~` debajo y la acción en negrita delante del motivo (sin acción cuando es «Revisar»). Las que se pueden borrar tienen casilla, **nunca preseleccionada**; las protegidas (candado, «Protegida: no se puede borrar») y los consejos de «Conservar» / «Mover a otro disco» (icono de información) no tienen casilla, con el título y el tamaño atenuados. El resumen gana «Incluye 1 sugerencia de Claude» y cuenta las de Claude en «N de M sugerencias»; «Solo las seguras» y «Ninguna» las deseleccionan. En la confirmación, la fila de Claude lleva el icono `sparkles` delante del nombre. Todo con los tokens existentes, también en claro. Las mesas de control (`04-sugerencias-macos.png`, `04.5-confirmar.png` y `04.8-excluidas-windows.png`) salieron idénticas byte a byte. Al implementar (5.5) el canvas se ajustó a la app y se reexportaron 4.9–4.14:
- «hace 3 h» y «80,0 GB», como los formatea la app;
- la línea de descartados, con la redacción del diccionario («…y 1 no está en el análisis»);
- el aviso de error con el título y el texto del `Notice` y «Reintentar» como un `Button` denso secundario;
- el icono del botón «Analizar la unidad con Claude» en el color del texto;
- el tiempo de «Analizando…» sin fuente monoespaciada.

La de control `04-sugerencias-macos.png` volvió a salir idéntica. Los datos del backend simulado (`ui/fixtures/ai/drive-*.json`) usan las carpetas del árbol simulado, así que las capturas de la app (`ui/e2e/ai-drive.test.ts`) tienen otros tamaños y en macOS la protegida es `/private`.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 4.9 | Sección sin informe, con «Analizar la unidad con Claude» | RF-AI-5 · RF-SUG-1 | ![](04.9-claude-sin-informe.png) |
| 4.10 | Analizando la unidad con Claude, con «Archivos de Xcode» seleccionada a mano | RF-AI-5 · RNF-7 | ![](04.10-claude-analizando.png) |
| 4.11 | Informe: cuatro tarjetas (una seleccionada a mano, una protegida y un «Mover») y el resumen con «Incluye 1 sugerencia de Claude» | RF-AI-3, 5 · RF-SUG-3 · RF-PRT-1 | ![](04.11-claude-informe.png) |
| 4.12 | Informe de hace 5 días, desfasado (80 GB menos en uso), con 3 descartadas | RF-AI-4, 5 | ![](04.12-claude-desfasado.png) |
| 4.13 | Confirmar con una sugerencia de Claude | RF-SUG-3 · RF-DEL-3 | ![](04.13-claude-confirmar.png) |
| 4.14 | Error: Claude Code sin sesión (Windows 11) | RF-AI-1 · RNF-8 | ![](04.14-claude-sin-sesion-windows.png) |

## Tema claro

Añadidas en `add-light-theme` (canvas versión 49, página «Tema claro»; validadas por el usuario el 2026-11-27, con las opciones de Ajustes en horizontal). Las cinco fuentes que no son envoltorios (`Main`, `Scan`, `Explorer`, `Sugerencias` y `DesignSystem`) ganan el ajuste «tema» (`oscuro`, `claro`) y toman cada color de una paleta por nombre de token (`PALETTES.oscuro` / `PALETTES.claro` en su script): la raíz define una variable `--c-<token>` por color (`--c-bg-canvas` es `--bz-bg-canvas` de la app), más `color-scheme` y las sombras `--c-shadow-float`, `--c-shadow-menu` y `--c-shadow-dialog`; los estilos usan `var(--c-…)` y los atributos SVG y los textos `{{pal.…}}`. Con «tema» en oscuro, las mesas de control (`01-unidades-macos`, `01.8`, `02.1`, `03-explorador`, `03.34`, `03.35`, `03.42`, `03.54`, `03.74`, `04-sugerencias-macos`, `04.5`, `04.6` y `06-ajustes-macos` antes de añadir «Apariencia») salieron idénticas byte a byte; `05-sistema-de-diseno` solo cambia en el suavizado de una línea de texto y no se reexportó. Cada mesa clara es un envoltorio `Tema*.dc.html` con `tema="claro"`.

Decisiones del tema claro: el acento pasa a un ámbar oscuro (`#9E5A00`) con texto blanco encima, porque el ámbar del oscuro no llega a 4,5:1 como texto sobre fondo claro; el rayado de lo marcado en el mapa y la muestra «Marcado» de la leyenda usan `usage.marked` (el ámbar de siempre, igual en los dos temas, como el rayado de la barra de la unidad); los colores por tipo (`kind.*`), el texto oscuro sobre ellos y los rayados de la barra no cambian; el toast de éxito, claro en el tema oscuro, es oscuro en el claro (mismos tokens `bg.inverse` y `text.inverse`); el anillo de foco y el del bloque seleccionado son casi negros (`focus.ring`); el espacio libre de la barra (`usage.free`) y su aviso por encima del 85 % (`usage.warning`) dependen del tema; las sombras son más suaves.

| # | Estado | Requisitos | Captura |
|---|---|---|---|
| 7 | Sistema de diseño en claro | RNF-7 | ![](07-sistema-de-diseno.png) |
| 7.1 | Unidades (macOS), con análisis guardados | RF-SET-4 · RF-DRV-1 | ![](07.1-unidades-macos.png) |
| 7.2 | Unidades (Windows 11) | RF-SET-4 · RNF-8 | ![](07.2-unidades-windows.png) |
| 7.3 | Analizando con avisos de permisos | RF-SET-4 · RF-SCN-2 | ![](07.3-analizando.png) |
| 7.4 | Explorador: icicle con selección, marcadas y «Para borrar» | RF-SET-4 · RF-EXP-3 | ![](07.4-explorador.png) |
| 7.5 | Explorador: treemap con el menú contextual | RF-SET-4 | ![](07.5-treemap-menu.png) |
| 7.6 | Confirmar el borrado (Papelera) | RF-SET-4 · RF-DEL-3 | ![](07.6-confirmar.png) |
| 7.7 | Tras la Papelera: aviso con «Deshacer» | RF-SET-4 · RF-DEL-4 | ![](07.7-deshacer.png) |
| 7.8 | Sugerencias | RF-SET-4 · RF-SUG-3 | ![](07.8-sugerencias.png) |
| 7.9 | Ajustes con «Apariencia» en «Claro» | RF-SET-4 | ![](07.9-ajustes.png) |

El resto de estados no tiene mesa clara: sale de los mismos tokens (mismas claves en los dos temas y contraste comprobado en los dos).

## Sistema de diseño

Tokens (color, tipografía, espaciado, radios, movimiento) y catálogo de componentes con sus variantes: [05-sistema-de-diseno.png](05-sistema-de-diseno.png). Es la referencia visual de los changes `add-design-tokens` y `add-base-components` ([03-planificacion.md](../03-planificacion.md)).

Los tokens de `ui/src/lib/design/tokens.json` cubren **todos** los colores y sombras de `sources/`, también los que no aparecen en la página «Sistema de diseño» (texto de cuerpo, hovers, toast de error, badges…). La prueba `design-coverage.test.ts` falla y nombra el color si una versión nueva del canvas introduce uno sin token. El radio del chip es `999px` (`radius.full`), como en las fuentes.

## Pendiente para cerrar el nivel 2

Según [04-diseno-ui.md §3](../04-diseno-ui.md), faltan:

- Primer arranque.

## Ficheros fuente

`sources/` contiene los `.dc.html` y el `canvas.json` exactos del canvas (versión 58: desde `add-tooltip-toggle`, el alcance `4.2i`, los ajustes «detalles» y «selector» (`foco-detalles`) de `Explorer` y las mesas 3.89–3.91; versión 57: desde `fix-tooltip-tall-blocks`, el tooltip del treemap junto al puntero cuando el bloque no le deja sitio en `Explorer`; versión 56: desde `fix-treemap-header-text`, el texto de la cabecera del treemap centrado bajo el anillo del seleccionado en `Explorer`; versión 55: desde `adapt-icicle-depth`, el icicle de `Explorer` con los niveles que tienen sentido y el alto del treemap; versión 54: desde `improve-dialog-close-and-focus`, la X de los diálogos, nada resaltado al abrir, el botón secundario con relleno (`button.secondary-*`) y «Cerrar» principal en las cinco fuentes; versión 53: desde `fix-crisp-map-edges`, el margen interior del treemap igual por los cuatro lados en `Explorer`; versión 52: desde `make-treemap-default-view`, el selector «Treemap / Icicle» de `Explorer`, con el treemap primero; versión 51: desde `add-ai-drive-analysis`, los escenarios `ia-*` de `Sugerencias` y las mesas 4.9–4.14 en la página «IA»; versión 50: desde `add-ai-folder-explain`, la sección «Inteligencia Artificial» de Ajustes en `Main` (ajustes «ia», «modelo» y «alto»), el alcance `4.4a` y los escenarios `ia-*` de `Explorer`, la página «IA» y las mesas 6.5–6.7 y 8–8.6; versión 49: desde `add-light-theme`, el ajuste «tema» y la paleta por token de `Main`, `Scan`, `Explorer`, `Sugerencias` y `DesignSystem`, «Apariencia» en Ajustes, la página «Tema claro» y las mesas 7–7.9; versión 48: desde `add-folder-rescan`, el alcance `3.4` y los escenarios de volver a analizar una carpeta y de desfase de `Explorer`, y las mesas 3.82–3.88; versión 47: la mesa 6.4 con «Español» elegida; versión 46: desde `add-language-setting`, los ajustes «gear», «ajustes», «idioma», «eleccion» y «sistema» de `Main`, el alcance `3.5` de `Explorer`, la página «Ajustes · estados» y las mesas 1.12, 3.81 y 6–6.4; versión 45: desde `add-treemap-view`, el alcance `4.2`, los ajustes «vista» y «selector» de `Explorer` y las mesas 3.74–3.80; versión 44: desde `add-suggestion-exclusions`, el escenario `excluidas` de `Sugerencias`, con Windows Update en Windows, y las mesas 4.7 y 4.8; versión 40: desde `add-suggestions-screen`, `Sugerencias` rehecho con su ajuste «escenario», el alcance `4.1b` de `Explorer`, la página «Sugerencias» y las mesas 4.1–4.6; versión 39: desde `add-resizable-panel`, el alcance `3.3c` y el ajuste «divisor» de `Explorer`, el ancho automático del panel y las mesas 3.69–3.73; versión 38: desde `add-explorer-scan-notices`, el alcance `3.3b` de `Explorer`, sus escenarios de avisos y las mesas 3.64–3.68; versión 35: desde `add-permissions-onboarding`, los escenarios de permisos de `Main` y `Scan` y las mesas 1.10, 1.11 y 2.7–2.10; versión 31: desde `add-scan-cache`, los escenarios de análisis guardados de `Main` y las mesas 1.6–1.9; versión 30: el logo de escoba mágica; versión 28: desde `add-empty-trash`, el alcance `2.5` y las mesas 3.59–3.63; versión 26: desde `add-undo-delete`, el alcance `2.4` y las mesas 3.54–3.58; versión 25: desde `add-deletion-dialog`, el alcance `2.3b` y las mesas 3.42–3.53; versión 24: desde `add-deletion-cart`, la barra «Para borrar» siempre visible; versión 23: desde `add-deletion-cart`, la barra «Para borrar» al pie y las mesas 3.40–3.41; versión 22: desde `add-deletion-cart`, el alcance `2.2`, «Otros ficheros» sin casilla y las mesas 3.33–3.39; versión 21: desde `update-panel-navigation`, el clic en la fila, el icono de carpeta y el botón «↑ …» del panel de `Explorer`; versión 20: desde `add-protected-paths`, el alcance `2.1`, la protección en sí (`pe`) frente a la heredada (`p`) en las semillas y las mesas 3.28–3.32; versión 19: desde `add-folder-panel`, el alcance `1.5` de `Explorer`, las mesas 3.19–3.27 y el botón «Subir a …» del panel; versión 17: desde `add-icicle-explorer`, el ajuste «alcance» de `Explorer` y las mesas 3.9–3.18; versión 14: desde `add-folder-views`, `Scan` con los colores por tipo; versión 13: desde `add-scan-progress`, la página «Analizando · estados»; versión 11: desde `add-drive-listing`, la página «Unidades · estados»; versión 10: desde `add-base-components`, `DesignSystem`, `Explorer` y `Sugerencias` fijan `color-scheme: dark`, así que las casillas y los radios sin marcar se ven en su variante oscura, como en la app).

**Cómo se regeneran las capturas** sin el editor del canvas (así se hizo en `add-base-components` con `03-explorador.png`, `03.1`–`03.8`, `04-sugerencias-*.png` y `05-sistema-de-diseno.png`, en `add-drive-listing` con `01-unidades-*.png` y `01.1`–`01.5`, en `add-scan-progress` con `02-analizando.png` y `02.1`–`02.6`, en `add-folder-views` con `02-analizando.png`, `02.2`, `02.4` y `02.6`, en `add-icicle-explorer` con `03.1`–`03.6` y `03.9`–`03.18`, en `add-folder-panel` con `03.19`–`03.27`, en `add-protected-paths` con `03-explorador.png`, `03.1`, `03.3`–`03.6`, `03.8` y `03.28`–`03.32`, en `update-panel-navigation` con `03-explorador.png`, `03.1`–`03.8` y `03.19`–`03.32`, en `add-deletion-cart` con `03-explorador.png`, `03.1`–`03.8`, `03.27` y `03.33`–`03.41`, en `add-deletion-dialog` con `03.42`–`03.53`, en `add-undo-delete` con `03.54`–`03.58`, en `add-empty-trash` con `03.59`–`03.63`, en `add-scan-cache` con `01.6`–`01.9`, en `add-permissions-onboarding` con `01-unidades-*.png`, `01.10`, `01.11`, `02.2`, `02.3` y `02.6`–`02.10`, en `add-explorer-scan-notices` con `03.64`–`03.68`, en `add-resizable-panel` con `03.69`–`03.73` (las de 2560 px, con la ventana de Playwright a 2560 × 1440), en `add-suggestions-screen` con `04-sugerencias-*.png` y `04.1`–`04.6` (controles idénticos: `03.62` y `03.69`), en `add-suggestion-exclusions` con `04.7` y `04.8` (controles idénticos: `04.4` y `04-sugerencias-windows`), y en `add-treemap-view` con `03.74`–`03.80` (controles idénticos: `03-explorador`, `03.69` y `04.6`); para `01-unidades-windows.png`, un envoltorio local `<dc-import name="Main" platform="Windows">`):
1. Servir en local los `.dc.html` de `sources/` junto con el runtime del canvas (`artifact-type/dc-runtime.js` del artefacto) guardado como `support.js`.
2. Abrir cada artboard con Playwright (Chromium) al tamaño de su entrada en `canvas.json`, con `deviceScaleFactor: 2`, y esperar a `document.fonts.ready`. Una mesa sin cambios (p. ej. `02.1-inicio.png`) sirve de control: debe salir idéntica píxel a píxel.
3. Para las variantes por propiedades (p. ej. Sugerencias en Windows), crear en local un envoltorio `<dc-import name="Sugerencias" platform="Windows">`, como los `Explorer*.dc.html`. Los datos de ejemplo cuadran entre pantallas: en macOS, 776 GB en uso + 6,8 GB en la Papelera = 212 GB libres; en Windows, 44,5 GB libres. Sirven como base para los fixtures del backend simulado ([04-diseno-ui.md §4, nivel 3](../04-diseno-ui.md)).
