# Proposal

## Why

La UI todavía no tiene sistema de diseño. La pantalla provisional usa CSS mínimo escrito a mano, y la regla del proyecto («ningún color, tamaño ni duración escritos a mano») no se puede cumplir mientras no existan los tokens. Este change crea la fuente única de tokens a partir del diseño validado (`docs/design-hifi/`). Así, 0.3 `add-base-components` y las pantallas del hito 1 se construyen sobre valores compartidos y no sobre copias de los colores del canvas.

**Hito 0 · change 0.2** de `docs/03-planificacion.md`. Depende de 0.1 `setup-project-skeleton` (archivado). Desbloquea 0.3 `add-base-components`.

Requisitos que cubre o prepara:

- **RF-EXP-3**: colores por tipo de contenido (`kind.*`), con texto oscuro encima.
- **RF-DEL-9**: colores del segmento «En Papelera» y del resto de la barra de la unidad (`usage.*`).
- **RNF-6**: tipografías incluidas en la app, sin peticiones a Google Fonts ni a ningún otro servidor.
- **RNF-7**: contraste AA de los textos, foco visible y respeto a «reducir movimiento».
- **RNF-8**: los mismos tokens y tipografías en macOS y Windows 11.

## What Changes

- **`ui/src/lib/design/tokens.json`** (formato W3C Design Tokens) como fuente única. Tiene tres capas: primitivos, semánticos y de dominio (`docs/04-diseno-ui.md` §2.1).
  - Color, tipografía, espaciado, radios, elevación y movimiento del tema oscuro validado.
  - **Todos** los colores que usa el diseño de alta fidelidad, incluidos los que hoy no figuran en las tablas de `04-diseno-ui.md` §2.2: texto de cuerpo, estados hover, panel de error, badges, chip, toast claro…
- **Generador** que produce desde `tokens.json`:
  - `tokens.css`: variables `--bz-*` para los componentes.
  - `tokens.ts`: constantes para el Canvas del icicle.
  - Una prueba falla si los ficheros generados no coinciden con `tokens.json`.
- **Estilos globales** de la app: fondo, texto, tipografía por defecto, foco visible, cifras tabulares en la monoespaciada, y duraciones de tamaño a 0 ms con «reducir movimiento».
- **Tipografías incluidas**: Inter y JetBrains Mono empaquetadas en la app (licencia OFL), servidas desde la propia app.
- **Catálogo `/catalog`** (solo en desarrollo) con una primera página de tokens que reproduce la parte de tokens de `05-sistema-de-diseno.png`. En 0.3 se añaden los componentes.
- **Pantalla provisional** pasa a usar los tokens. En `tauri.conf.json`, `backgroundColor` queda alineado con `bg.canvas`.
- **Tema claro aplazado** a un change propio (`add-light-theme`) cuando esté diseñado en el canvas. Los tokens quedan organizados por tema para añadirlo sin tocar los componentes. Mientras tanto, la app usa siempre el tema oscuro.

## Capabilities

### New Capabilities

- `design-system`: fuente única de tokens visuales de la UI, cómo se consumen (CSS y Canvas), tipografías incluidas, tema y accesibilidad base (contraste, foco, reducir movimiento). En 0.3 se ampliará con los componentes base.

### Modified Capabilities

Ninguna. No hay specs previas en `openspec/specs/`.

## Fuera de alcance

- **Tema claro y cambio automático según el sistema** → nuevo change `add-light-theme`, cuando el canvas lo tenga diseñado.
- **Componentes** (`Button`, `UsageBar`, `Toast`…) y su página en `/catalog` → 0.3 `add-base-components`.
- **Iconos** (`lucide-svelte`) → 0.3, con los componentes que los usan.
- **Formato de números y tamaños** (`41,2 GB` / `41.2 GB`) → con la primera pantalla que muestra tamaños (1.1) y con i18n (3.5).
- Barra de título superpuesta en macOS y Mica en Windows → con las pantallas reales.
- Pantallas de producto: la pantalla provisional solo cambia de estilos.

## Impact

- **Código nuevo**:
  - `ui/src/lib/design/`: `tokens.json`, `tokens.css` y `tokens.ts` (generados), y estilos globales.
  - El script generador.
  - `ui/src/routes/catalog/`.
  - Pruebas de vitest y Playwright.
- **Código modificado**: `ui/src/routes/+layout`, `ui/src/routes/+page.svelte`, `src-tauri/tauri.conf.json` (`backgroundColor`), scripts de `package.json`.
- **Dependencias nuevas**: `@fontsource-variable/inter` y `@fontsource-variable/jetbrains-mono`, ambas con licencia OFL-1.1.
- **Documentación**:
  - `docs/04-diseno-ui.md`: §2.1, colores añadidos en §2.2, escalas de §2.4 y tema claro.
  - `docs/03-planificacion.md`: nuevo change `add-light-theme`.
  - `docs/02-arquitectura.md` §3: `ui/src/lib/design/`.
  - `AGENTS.md` y `README.md`: comando para regenerar los tokens.
- **Tamaño**: M, unas 2 sesiones.
