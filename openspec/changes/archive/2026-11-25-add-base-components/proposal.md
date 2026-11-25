# Proposal

## Why

Los tokens del tema oscuro ya existen (0.2), pero la UI no tiene ningún componente: cada pantalla del hito 1 tendría que maquetar a mano sus botones, barras, avisos y diálogos, y acabarían divergiendo del diseño validado y entre sí. Este change construye los componentes base de `docs/design-hifi/05-sistema-de-diseno.png` sobre los tokens, con su accesibilidad resuelta una sola vez, y los expone en `/catalog` para revisarlos antes de usarlos en una pantalla (`docs/04-diseno-ui.md` §5, regla 4).

**Hito 0 · change 0.3** de `docs/03-planificacion.md`. Depende de 0.2 `add-design-tokens` (archivado). Desbloquea las pantallas del hito 1 (1.1 `add-drive-listing`, 1.3 `add-scan-progress`, 1.4 `add-icicle-explorer`, 1.5 `add-folder-panel`) y los flujos de borrado del hito 2.

Requisitos que cubre o prepara (los componentes; la lógica de cada flujo llega con su pantalla):

- **RF-DEL-9**: `UsageBar` apilada con el segmento «En Papelera» separado del espacio libre.
- **RF-DEL-3**, **RF-DEL-6**, **RF-DEL-10**: `Dialog` de confirmación, `Radio` Papelera / Definitivo y `Toast` con acciones (*Deshacer*, *Vaciar Papelera…*).
- **RF-SCN-2**: `ProgressBar` determinada y `StatTile` de la pantalla Analizando.
- **RF-EXP-2**: `Breadcrumbs` con el elemento actual.
- **RF-PER-1**, **RF-PER-2** (aviso de permisos): `Banner` de aviso con acción.
- **RNF-7**: foco visible, operable por teclado, diálogo que atrapa el foco y se cierra con Esc, `aria-*` correctos y «reducir movimiento» en barras y brillo.
- **RNF-8**: mismos componentes y comportamiento en macOS (WebKit) y Windows 11 (WebView2).

## What Changes

- **Componentes Svelte 5** en `ui/src/lib/components/`, todos con tokens `--bz-*` y sin valores a mano:
  - `Button` (primary, secondary, ghost, danger · hover, foco, deshabilitado, cargando) e `IconButton` (outline, ghost · `aria-label` obligatorio).
  - `Checkbox` (normal, marcado, indeterminado, deshabilitado) y `Radio` / `RadioGroup` (incluida la variante de peligro para «Definitivo»).
  - `UsageBar` (simple, aviso > 85 %, apilada usado → en Papelera → marcado → libre, con rayados) y `ProgressBar` (determinada con brillo animado).
  - `Badge` (seguro, revisar, neutral: protegida / fichero / IA) y `Chip` eliminable.
  - `Card` (surface, accent), `Banner` (aviso, info, con acción opcional) y `StatTile`.
  - `Toast` (éxito con acciones, éxito simple, error con acción).
  - `Dialog` modal (velo, foco atrapado, Esc, devuelve el foco al cerrar).
  - `Breadcrumbs` con elemento actual (`aria-current`).
- **Iconos** con `@lucide/svelte` (trazo 2 px, `docs/04-diseno-ui.md` §2.5), envueltos en un componente `Icon` con tamaños de token.
- **Tokens nuevos** que los componentes necesitan y aún no existen (tamaños de icono, de casilla y de anchura de diálogo, relleno de la barra en aviso), añadidos primero a `tokens.json` y visibles en `/catalog`.
- **Página de componentes en `/catalog`** (solo en desarrollo) que reproduce la sección «Componentes» de `05-sistema-de-diseno.png` con todas las variantes y estados, con interacciones reales (abrir el diálogo, quitar un chip, marcar casillas).
- **Pruebas**: vitest para la lógica pura (segmentos y umbral de `UsageBar`, porcentajes acotados) y Playwright contra `/catalog` para teclado, foco, `aria-*`, «reducir movimiento» y capturas de regresión por plataforma.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `design-system`: se añaden los requisitos de los componentes base (variantes, estados, accesibilidad y teclado) y el catálogo pasa a mostrar también los componentes.

## Fuera de alcance

- **Componentes de pantalla**, que se construyen con la pantalla que los usa:
  - `DriveCard` y `Skeleton` → 1.1 `add-drive-listing`.
  - `Icicle`, `Tooltip` y `Legend` → 1.4 `add-icicle-explorer`.
  - `FolderRow` y `ContextMenu` → 1.5 `add-folder-panel`.
- **Gestión de toasts** (cola, posición en pantalla, cierre automático) y el contenido de cada diálogo → con los flujos que los usan (2.3 `add-folder-deletion`, 2.4).
- **Formato de números y tamaños** (`41,2 GB` / `41.2 GB`): los componentes reciben el texto ya formateado → 1.1 y 3.5 (i18n).
- **Textos por SO** («Papelera» / «Papelera de reciclaje», «Finder» / «Explorador»): los pone cada pantalla; los componentes no conocen el SO.
- Tema claro → 3.6 `add-light-theme`.
- Atajos de teclado globales (⌘⌫, Supr, ⌘R) → con las pantallas.

## Impact

- **Código nuevo**: `ui/src/lib/components/` (componentes, `Icon`, lógica pura con sus `*.test.ts`), sección de componentes en `ui/src/routes/catalog/`, pruebas `ui/e2e/components.dev.test.ts` y capturas `-darwin` / `-win32`.
- **Código modificado**: `ui/src/lib/design/tokens.json` y sus generados (tokens nuevos), `ui/src/routes/catalog/+page.svelte`, posiblemente `contrast.test.ts` (pares nuevos).
- **Dependencias nuevas**: `@lucide/svelte` (ISC).
- **Sin cambios** en Rust, IPC ni `src-tauri`.
- **Documentación**: `docs/04-diseno-ui.md` (§2.4 tokens nuevos, §2.5 paquete de iconos, §2.6 inventario con el estado real y API), `docs/02-arquitectura.md` §3 (`ui/src/lib/components/`), `docs/03-planificacion.md` (reparto de los componentes de pantalla en 1.1, 1.4 y 1.5; al archivar, 0.3 hecho), `docs/design-hifi/` solo si el código obliga a cambiar el diseño.
- **Tamaño**: M, unas 2–3 sesiones. Si se alarga, se puede dividir en dos: controles y barras (Button, Checkbox, Radio, barras, Badge, Chip, Card, StatTile) y superposiciones (Banner, Toast, Dialog, Breadcrumbs).
