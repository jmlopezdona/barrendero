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

## Sistema de diseño

Tokens (color, tipografía, espaciado, radios, movimiento) y catálogo de componentes con sus variantes: [05-sistema-de-diseno.png](05-sistema-de-diseno.png). Es la referencia visual de los changes `add-design-tokens` y `add-base-components` ([03-planificacion.md](../03-planificacion.md)).

Los tokens de `ui/src/lib/design/tokens.json` cubren **todos** los colores y sombras de `sources/`, también los que no aparecen en la página «Sistema de diseño» (texto de cuerpo, hovers, toast de error, badges…). La prueba `design-coverage.test.ts` falla y nombra el color si una versión nueva del canvas introduce uno sin token. El radio del chip es `999px` (`radius.full`), como en las fuentes.

## Pendiente para cerrar el nivel 2

Según [04-diseno-ui.md §3](../04-diseno-ui.md), faltan:

- Estados de Analizando (cancelando, error) y Sugerencias (vacía, herramienta externa no disponible).
- Primer arranque y Ajustes.
- Tema claro.

## Ficheros fuente

`sources/` contiene los `.dc.html` y el `canvas.json` exactos del canvas (versión 11: desde `add-drive-listing`, la página «Unidades · estados»; versión 10: desde `add-base-components`, `DesignSystem`, `Explorer` y `Sugerencias` fijan `color-scheme: dark`, así que las casillas y los radios sin marcar se ven en su variante oscura, como en la app).

**Cómo se regeneran las capturas** sin el editor del canvas (así se hizo en `add-base-components` con `03-explorador.png`, `03.1`–`03.8`, `04-sugerencias-*.png` y `05-sistema-de-diseno.png`, y en `add-drive-listing` con `01-unidades-*.png` y `01.1`–`01.5`; para `01-unidades-windows.png`, un envoltorio local `<dc-import name="Main" platform="Windows">`):
1. Servir en local los `.dc.html` de `sources/` junto con el runtime del canvas (`artifact-type/dc-runtime.js` del artefacto) guardado como `support.js`.
2. Abrir cada artboard con Playwright (Chromium) al tamaño de su entrada en `canvas.json`, con `deviceScaleFactor: 2`.
3. Para las variantes por propiedades (p. ej. Sugerencias en Windows), crear en local un envoltorio `<dc-import name="Sugerencias" platform="Windows">`, como los `Explorer*.dc.html`. Los datos de ejemplo cuadran entre pantallas: en macOS, 776 GB en uso + 6,8 GB en la Papelera = 212 GB libres; en Windows, 44,5 GB libres. Sirven como base para los fixtures del backend simulado ([04-diseno-ui.md §4, nivel 3](../04-diseno-ui.md)).
