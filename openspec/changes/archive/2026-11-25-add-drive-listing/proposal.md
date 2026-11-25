# Proposal

## Why

La app arranca en una pantalla provisional que solo muestra la versión: no hay forma de elegir qué disco analizar ni de ver al momento cuánto ocupa cada uno. La pantalla Unidades es la puerta de entrada de todo el flujo (Unidades → Analizando → Explorador) y responde ya, sin analizar nada, a la primera pregunta: «¿qué disco se está llenando?».

**Hito 1 · change 1.1** de `docs/03-planificacion.md`. Depende de 0.1 `setup-project-skeleton` y 0.3 `add-base-components` (archivados). Desbloquea 1.3 `add-scan-progress` (el botón «Analizar» lleva a la pantalla Analizando) y prepara 3.2 `add-permissions-onboarding` y 3.3 `add-scan-cache`, que añaden el aviso de permisos y «Ver último análisis» sobre esta pantalla.

Requisitos que cubre (`docs/01-funcional.md` §4.1):

- **RF-DRV-1**: listar las unidades montadas con nombre, tipo (interno, externo, red, extraíble), sistema de ficheros, tamaño total, usado y libre.
- **RF-DRV-2**: el espacio viene del sistema operativo y se muestra al instante, sin analizar.
- **RF-DRV-3**: resaltar las unidades con más de un 85 % de uso.
- **RF-DRV-4**: actualizar la lista al conectar o desconectar una unidad.
- **RNF-7** (foco, teclado, lector de pantalla), **RNF-8** (mismo comportamiento en macOS 13+ y Windows 11) y **RNF-6** (nada sale del equipo).

## What Changes

- **Diseño primero**: el canvas solo tiene el estado normal de Unidades. Antes de maquetar se diseñan en el canvas las mesas que faltan (cargando, error al listar, solo una unidad, unidad desconectada, unidad de red que no responde) con los componentes existentes y se exportan a `docs/design-hifi/`, como pide `docs/04-diseno-ui.md` §5.
- **Núcleo** (`barrendero-core`): módulo `drives` que enumera los volúmenes montados en macOS y Windows, filtra los volúmenes internos de APFS, clasifica cada unidad (interna, externa, red, extraíble · SSD / disco duro) y lee el espacio total, usado y libre del sistema. Una unidad de red que no responde no bloquea la lista.
- **CLI**: `barrendero-cli drives` imprime la lista para depurar en ambas máquinas.
- **IPC**: comando `list_drives` y evento `drives://changed` (sondeo cada 5 s en `src-tauri`), con tipos generados por `tauri-specta`.
- **UI**:
  - Pantalla **Unidades** en `/` (sustituye a la pantalla provisional) según `01-unidades-macos.png` y `01-unidades-windows.png`, con todos sus estados.
  - Componentes nuevos `DriveCard` y `Skeleton`, primero en `/catalog`.
  - Formato de tamaños y porcentajes (`41,2 GB`, `1,3 TB`, `79 %`) en una utilidad pura con pruebas.
  - «Analizar» navega a una ruta provisional `/scan/<id>` con «Volver a Unidades», que 1.3 sustituye por la pantalla Analizando.
  - El backend simulado devuelve unidades de fixtures (macOS, Windows, una sola, red lenta, error) y permite simular una desconexión.
- **Tokens nuevos** que pidan la pantalla y las mesas nuevas (p. ej. el esqueleto de carga y el ancho mínimo de la tarjeta), añadidos primero a `tokens.json`.

## Capabilities

### New Capabilities

- `drive-listing`: enumeración de unidades con su espacio, clasificación por tipo, aviso de poco espacio, actualización al conectar o desconectar y pantalla Unidades con sus estados.

### Modified Capabilities

- `design-system`: se añaden los requisitos de los componentes `DriveCard` y `Skeleton`.

## Fuera de alcance

- **Aviso de permisos** («Acceso total al disco» / «Reiniciar como administrador»): aparece en las capturas, pero es RF-PER-1/2 y llega en 3.2 `add-permissions-onboarding`.
- **«Ver último análisis» y «Analizado hace N días»** (RF-DRV-5): llegan en 3.3 `add-scan-cache`. Hasta entonces todas las tarjetas muestran «Sin analizar». `DriveCard` admite ya la variante analizada en `/catalog`.
- **Análisis**: «Analizar» solo navega a la ruta provisional; el motor es 1.2 y la pantalla Analizando, 1.3.
- **Segmento «En Papelera»** en la barra de la tarjeta: la tarjeta usa la barra simple; la Papelera llega con el hito 2.
- **Suscripción nativa a montajes** (`DiskArbitration`, `WM_DEVICECHANGE`): la primera versión sondea cada 5 s, como prevé `docs/02-arquitectura.md` §4.1.
- **Inglés** (RNF-9): la utilidad de formato acepta el idioma, pero los textos son solo en español hasta 3.5.
- **Tema claro** (3.6).

## Tamaño

`docs/03-planificacion.md` lo estimaba en **S**. Con el diseño de los estados que faltan y el sondeo de cambios pasa a **M** (2–3 sesiones). No se divide: las mesas, el núcleo y la pantalla se validan juntos y por separado no dejan nada utilizable. Si el núcleo multiplataforma (D2 del design) se complica, se separa en un change previo `add-drive-enumeration`.

## Impact

- **Código**: `crates/barrendero-core` (módulo `drives`, dependencia `sysinfo` y, si hace falta, API nativa por SO), `crates/barrendero-cli` (subcomando `drives`), `src-tauri` (comando, evento y sondeo), `ui/src/lib/ipc` (interfaz `Backend`, mock, Tauri), `ui/src/lib/components` (`DriveCard`, `Skeleton`), `ui/src/lib/format`, `ui/src/routes` (`/`, `/scan/[id]`, `/catalog`), `ui/fixtures/`.
- **IPC**: `list_drives`, `drives://changed`; `bindings.ts` regenerado.
- **Dependencias**: `sysinfo` en el núcleo; posiblemente `windows` / `objc2` acotadas a un módulo por SO (D2).
- **Pruebas**: `cargo test` del filtrado y la clasificación, vitest del formato y del estado de la pantalla, Playwright de la pantalla por estado y de los componentes en `/catalog`, capturas `-darwin` y `-win32`.
- **Docs**: `01-funcional` (aclaraciones de RF-DRV), `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/` y `README.md` (ver «Impacto en docs/» del design).
