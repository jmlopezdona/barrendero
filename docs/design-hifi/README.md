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

## Sistema de diseño

Tokens (color, tipografía, espaciado, radios, movimiento) y catálogo de componentes con sus variantes: [05-sistema-de-diseno.png](05-sistema-de-diseno.png). Es la referencia visual de los changes `add-design-tokens` y `add-base-components` ([03-planificacion.md](../03-planificacion.md)).

Los tokens de `ui/src/lib/design/tokens.json` cubren **todos** los colores y sombras de `sources/`, también los que no aparecen en la página «Sistema de diseño» (texto de cuerpo, hovers, toast de error, badges…). La prueba `design-coverage.test.ts` falla y nombra el color si una versión nueva del canvas introduce uno sin token. El radio del chip es `999px` (`radius.full`), como en las fuentes.

## Pendiente para cerrar el nivel 2

Según [04-diseno-ui.md §3](../04-diseno-ui.md), faltan:

- Estados de Sugerencias (vacía, herramienta externa no disponible).
- Primer arranque y Ajustes.
- Tema claro.

## Ficheros fuente

`sources/` contiene los `.dc.html` y el `canvas.json` exactos del canvas (versión 17: desde `add-icicle-explorer`, el ajuste «alcance» de `Explorer` y las mesas 3.9–3.18; versión 14: desde `add-folder-views`, `Scan` con los colores por tipo; versión 13: desde `add-scan-progress`, la página «Analizando · estados»; versión 11: desde `add-drive-listing`, la página «Unidades · estados»; versión 10: desde `add-base-components`, `DesignSystem`, `Explorer` y `Sugerencias` fijan `color-scheme: dark`, así que las casillas y los radios sin marcar se ven en su variante oscura, como en la app).

**Cómo se regeneran las capturas** sin el editor del canvas (así se hizo en `add-base-components` con `03-explorador.png`, `03.1`–`03.8`, `04-sugerencias-*.png` y `05-sistema-de-diseno.png`, en `add-drive-listing` con `01-unidades-*.png` y `01.1`–`01.5`, en `add-scan-progress` con `02-analizando.png` y `02.1`–`02.6`, en `add-folder-views` con `02-analizando.png`, `02.2`, `02.4` y `02.6`, y en `add-icicle-explorer` con `03.1`–`03.6` y `03.9`–`03.18`; para `01-unidades-windows.png`, un envoltorio local `<dc-import name="Main" platform="Windows">`):
1. Servir en local los `.dc.html` de `sources/` junto con el runtime del canvas (`artifact-type/dc-runtime.js` del artefacto) guardado como `support.js`.
2. Abrir cada artboard con Playwright (Chromium) al tamaño de su entrada en `canvas.json`, con `deviceScaleFactor: 2`, y esperar a `document.fonts.ready`. Una mesa sin cambios (p. ej. `02.1-inicio.png`) sirve de control: debe salir idéntica píxel a píxel.
3. Para las variantes por propiedades (p. ej. Sugerencias en Windows), crear en local un envoltorio `<dc-import name="Sugerencias" platform="Windows">`, como los `Explorer*.dc.html`. Los datos de ejemplo cuadran entre pantallas: en macOS, 776 GB en uso + 6,8 GB en la Papelera = 212 GB libres; en Windows, 44,5 GB libres. Sirven como base para los fixtures del backend simulado ([04-diseno-ui.md §4, nivel 3](../04-diseno-ui.md)).
