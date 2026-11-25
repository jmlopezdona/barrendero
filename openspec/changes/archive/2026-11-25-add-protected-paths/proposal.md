# Proposal

## Why

El hito 2 va a permitir marcar (2.2) y borrar (2.3) carpetas de verdad, y Barrendero ve todo el disco: `/System`, `C:\Windows`, la carpeta personal… Antes de que exista un solo botón de marcar, la app tiene que saber **qué no se puede tocar nunca**, enseñarlo con un candado y tener en el núcleo una guarda que el borrado no pueda saltarse aunque la UI falle. Es la base de la seguridad del borrado (RNF-5) y por eso va primero.

**Hito 2 · change 2.1** de `docs/03-planificacion.md`. Depende de 1.5 `add-folder-panel` (archivado), que dejó el hueco del candado en `FolderRow`. Desbloquea 2.2 `add-deletion-cart` (las protegidas no se pueden marcar, RF-DEL-8) y 2.3 `add-folder-deletion` (que llama a la guarda antes de cada borrado).

Requisitos que cubre (`docs/01-funcional.md`):

- **RF-PRT-1**: lista de rutas protegidas por sistema operativo.
- **RF-PRT-2**: comprobación en el backend, independiente de la UI. En este change se crea la guarda y se prueba; 2.3 la usa en `delete_nodes`.
- **RF-DEL-8** (en parte): el candado visible. Impedir marcar llega con 2.2, que es quien crea el marcado.
- **RNF-5** (seguridad), **RNF-7** (el candado se anuncia al lector de pantalla), **RNF-8** (reglas de macOS y de Windows 11), **RNF-9** (textos nuevos en español y en inglés).

## What Changes

- **Núcleo** (`barrendero-core`, módulo nuevo `protected`): tabla fija de reglas por SO y una única fuente de verdad con dos usos:
  - **Por ruta** (`Protector::check`): normaliza la ruta (separadores, `..`, mayúsculas, Unicode, prefijo `\\?\`, firmlink `/System/Volumes/Data`, alias `/etc` `/var` `/tmp`) y, si su carpeta existe, también la ruta real de esa carpeta; rechaza con el motivo si la ruta está protegida. Es la guarda que usará el borrado.
  - **Por nodo** (`ProtectedNodes`): las reglas se resuelven una vez contra el árbol al terminar el análisis, de modo que saber si un nodo está protegido cuesta O(profundidad) y no frena `get_view` (RNF-2).
  - Tres formas de protección: **la carpeta en sí** (raíz de la unidad, carpeta personal y sus carpetas estándar, `/Applications`, `/Users` y cada carpeta de usuario, `pagefile.sys`…), **la carpeta y todo lo que contiene** (`/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin`, `C:\Windows`, `C:\Program Files*`, `C:\ProgramData`, `System Volume Information`…) y **todo antepasado de una protegida**, porque borrarlo la borraría a ella.
- **CLI**: `barrendero-cli protected <ruta>…` dice si cada ruta está protegida y por qué regla, para comprobar las reglas a mano en las dos máquinas.
- **IPC**: `protected: boolean` en `ViewNode`, `ChildEntry` y `NodeDetail`. Las carpetas estándar de la carpeta personal y la carpeta de la propia app las resuelve `src-tauri` con el API de rutas de Tauri (siguen a OneDrive y a las carpetas movidas en Windows) y las pasa al núcleo. Bindings regenerados; el mock marca las protegidas desde los fixtures.
- **Diseño (canvas)**: valor `2.1` del ajuste «alcance» de `Explorer.dc.html` (como `1.5`, con candados y sin casillas) y mesas nuevas: lista con candados en macOS, tarjeta de una carpeta protegida, carpeta personal con sus carpetas estándar y Windows 11 (`Program Files`, `Windows`, `pagefile.sys`…). `Users` gana el candado por ser antepasada de la carpeta personal, también en el alcance `completo`; se reexportan las mesas afectadas. El usuario valida las mesas antes de maquetar.
- **Pantalla Explorador**: candado (`Icon` `lock`, con nombre accesible) en el hueco `trailing` de cada fila protegida; línea «Protegida: no se puede borrar desde Barrendero» en la tarjeta de selección; el elemento accesible de cada bloque protegido lo anuncia.
- **Textos** nuevos en `es.ts` y `en.ts`, con «Protegida» al glosario de 04-diseno-ui §2.9.

## Capabilities

### New Capabilities

- `protected-paths`: reglas de rutas protegidas por SO, normalización, guarda en el backend y marca por nodo del árbol.

### Modified Capabilities

- `folder-explorer`: «Datos de cada bloque», «Detalle de un nodo» e «Hijos de una carpeta por tamaño» ganan la marca de protegida; «Tarjeta de selección», «Filas del panel» y «Alternativa accesible al Canvas» muestran o anuncian el candado.
- `design-system`: «Variantes de la fila de carpeta» gana la variante protegida (candado en el hueco `trailing`).

## Fuera de alcance

- **Impedir marcar** una protegida (casilla deshabilitada, «Marcar para borrar» deshabilitado con el motivo en el menú, Espacio sin efecto): 2.2 `add-deletion-cart`, que crea el marcado y usará la marca `protected` de este change.
- **Llamar a la guarda al borrar** (`delete_nodes`) y su prueba de extremo a extremo: 2.3 `add-folder-deletion`. Aquí la guarda se prueba sola.
- Reglas editables por el usuario o en `rules/protected.toml` (02-arquitectura §4.4 lo preveía): la tabla es fija en el código; se actualiza el documento.
- Desproteger algo dentro de una carpeta protegida (p. ej. `/Library/Caches` o `/private/var/folders`): si hace falta, lo decidirán las sugerencias (4.1).
- Candado dibujado sobre los bloques del icicle: el canvas no lo tiene; el bloque lo anuncia al lector de pantalla y la tarjeta lo dice al seleccionarlo.

## Tamaño

**S-M** (≈ 1–2 sesiones): mesas del canvas; módulo del núcleo con sus pruebas y la CLI; tres campos IPC; candado en la fila y la tarjeta.

## Impact

- **Código**:
  - `crates/barrendero-core/src/protected/` (nuevo: reglas, normalización, `Protector`, `ProtectedNodes`), `view.rs` y `children.rs` (campo `protected`), `lib.rs`; dependencia `unicode-normalization` (comparar nombres con tildes en NFC).
  - `crates/barrendero-cli` (subcomando `protected`; `bench view` mide la vista con la marca).
  - `src-tauri/src/scan.rs` y `lib.rs` (construir el `Protector` con las rutas de Tauri, resolver `ProtectedNodes` al terminar el análisis, `NodeDetail.protected`).
  - `ui/src/lib/ipc/` (`bindings.ts` regenerado, `mock-tree.ts`, `types.ts`), `ui/fixtures/trees/*.json` (campo `protected`), `ui/src/lib/components/FolderRow.svelte` y su entrada en `/catalog`, `ui/src/lib/explore/`, `ui/src/lib/viz/icicle/` (etiqueta accesible), `ui/src/routes/explore/[scanId]/+page.svelte`, `ui/src/lib/i18n/messages/{es,en}.ts`.
- **IPC**: campo `protected` en tres tipos existentes; ningún comando nuevo.
- **Dependencias**: `unicode-normalization` (Rust, sin red).
- **Pruebas**: `cargo test` (reglas de los dos SO en cualquier máquina, normalización, antepasados, guarda con `tempfile` y enlaces simbólicos, misma respuesta por nodo y por ruta), vitest (mock, textos), Playwright (capturas con candados, lector de pantalla, inglés).
- **Docs**: `01-funcional` (RF-PRT-1 con la lista concreta y las tres formas), `02-arquitectura` §4.4 y §5.1, `03-planificacion` (fila 2.1, §5), `04-diseno-ui` §2.6, §2.9 y §4, `design-hifi/` (mesas de 2.1 y reexportadas), `ui/fixtures/README.md`, `README.md` (comando de la CLI).
