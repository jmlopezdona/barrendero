# Design

## Context

Ver `proposal.md` (Why). Estado de partida:

- El árbol vive en `barrendero-core` (`Tree`, arena con `NodeId` `u32`, `parent`, `path(id)`). Las vistas (`view.rs`), los hijos (`children.rs`) y el detalle (`src-tauri/src/scan.rs`, `NodeDetail`) se calculan desde él; `get_view` cumple RNF-2 con microsegundos en 5 M de nodos (`bench view`).
- `kind/` ya resuelve reglas por ruta con un trie de componentes en minúsculas (`Classifier`, `components(os, path)`), construido por SO con la carpeta personal y la unidad del sistema, y probado con las reglas de los dos SO en cualquier máquina. Es el patrón a seguir.
- `FolderRow` tiene el hueco `trailing` reservado para el candado desde 1.5. El canvas (`Explorer.dc.html`, versión 19) ya dibuja el candado en el alcance `completo` (`p:true` en `System`, `Library`, `private`; en Windows `Program Files*`, `Windows`, `ProgramData`, `pagefile.sys`, `hiberfil.sys`), hereda la protección a los descendientes y pone en la tarjeta «Protegida: no se puede borrar desde Barrendero».
- Todavía no existe ningún borrado: la guarda se crea y se prueba aquí y la llama 2.3.

## Goals / Non-Goals

**Goals:**

- Una sola tabla de reglas por SO en el núcleo, con dos consultas que nunca discrepan: por ruta (la guarda) y por nodo (la marca que ve la UI).
- Normalización conservadora: ante la duda, una ruta se considera protegida.
- La marca por nodo sin coste apreciable en `get_view` ni en `get_children`.

**Non-Goals:**

- Reglas configurables por el usuario o en TOML.
- Comprobar permisos del SO o si un fichero está en uso: eso son fallos de borrado (RF-DEL-7, 2.3), no protección.

## Decisions

### D1 · Tres formas de regla y la regla de antepasados

Cada regla es una ruta con una forma:

| Forma | Protege | Ejemplos |
|---|---|---|
| `Exact` | La ruta en sí | raíz analizada, `/Applications`, `/Volumes`, `/Users`, carpeta personal, carpetas estándar, `~/Library`, `AppData\{Local,LocalLow,Roaming}`, `pagefile.sys` |
| `Subtree` | La ruta y todo lo que contiene | `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin`, `/dev`, `C:\Windows`, `C:\Program Files*`, `C:\ProgramData`, carpetas de sistema de cada volumen, carpeta de la app |
| `Children` | Cada hijo directo, en sí | `/Users/*`, `C:\Users\*` (otros usuarios, `Shared`, `Public`, `Default`) |

Además, **toda ruta que sea antepasada de una regla está protegida** (borrar `/Users` borraría la carpeta personal). Esto protege `/Users` y la raíz sin listarlas, y hace que el resultado no dependa de olvidar un padre en la tabla.

- Las reglas por volumen (`.Spotlight-V100`, `.fseventsd`, `.DocumentRevisions-V100`, `.Trashes`; `System Volume Information`, `$Recycle.Bin`, `pagefile.sys`, `hiberfil.sys`, `swapfile.sys`) se aplican relativas a la **raíz de cada unidad**: en la guarda, a la raíz del volumen de la ruta (`C:\`, `D:\`, `/Volumes/X` o `/`); en el árbol, a la raíz analizada.
- Las reglas del sistema (`/System`… y `C:\Windows`…) son absolutas: `/Volumes/T7/System` no está protegida. En Windows se construyen sobre la unidad del sistema (`SystemDrive`, como `Classifier`).
- *Alternativa descartada*: heredar siempre (todo `Exact` como `Subtree`), como hace el canvas. Bloquearía `~/Library/Caches` o `AppData\Local\Temp`, que son justo lo que más se limpia, y contradice «la carpeta personal en sí» de RF-PRT-1. La decisión del usuario (2026-11-25) fue proteger las carpetas estándar **solo en sí**.
- *Alternativa descartada*: excepciones dentro de `Subtree` (p. ej. `/Library/Caches`). Se deja para 4.1 si hace falta.

### D2 · Entradas que da la capa de app

El núcleo no conoce Tauri ni lee variables de entorno en su lógica: `Protector::new(os, ProtectedInputs)` recibe la carpeta personal, las carpetas estándar resueltas, la unidad del sistema y la carpeta de la app. `src-tauri` las obtiene con el `PathResolver` de Tauri (`home_dir`, `desktop_dir`, `document_dir`, `download_dir`, `picture_dir`, `audio_dir`, `video_dir`, `public_dir`), que en Windows usa las *Known Folders* y por tanto sigue a OneDrive y a las carpetas movidas. Se protegen **las dos**: la ubicación real y la estándar bajo la carpeta personal (`~\Desktop`), porque proteger de más es inocuo.

- Carpeta de la app: macOS, el `.app` que contiene `current_exe()` (si no hay `.app`, como en `pnpm tauri dev`, la carpeta del ejecutable); Windows, la carpeta del ejecutable. En desarrollo protege `target/debug` y, por D1, sus antepasados (el repo, `~/Development`…): es aceptable y queda anotado en Riesgos.
- La CLI construye las mismas entradas con `std::env::home_dir()` y las rutas estándar bajo ella (sin *Known Folders*), suficiente para comprobar a mano.
- `Protector::for_os(os, home)` con entradas sintéticas sirve para las pruebas de los dos SO en cualquier máquina, como `Classifier::with_system_drive`.

### D3 · Normalización (una función, usada por las dos consultas)

`normalize(os, path) -> Vec<String>` devuelve los componentes comparables:

1. A texto con `to_string_lossy` (un nombre no UTF-8 no puede coincidir con ninguna regla, y las reglas que vienen del SO pasan por la misma función).
2. Windows: quitar `\\?\` y `\\?\UNC\` (→ `\\servidor\recurso`), `/` → `\`, letra de unidad en mayúsculas.
3. Partir en componentes; quitar `.` y vacíos; `..` quita el anterior (sin pasar de la raíz).
4. macOS: si empieza por `System/Volumes/Data`, quitar esos tres componentes (firmlink); si el primero es `etc`, `var` o `tmp`, anteponer `private`.
5. Cada componente en NFC (`unicode-normalization`) y en minúsculas (`to_lowercase`) **en los dos SO**: APFS y NTFS no distinguen mayúsculas por defecto, y en un volumen que sí las distinga solo se protege de más.

El orden importa: el firmlink se quita **antes** de comparar, para que `/System/Volumes/Data/Users/ana/Developer` no quede dentro de `/System` (escenario de la spec).

### D4 · Consulta por ruta y guarda (`Protector::check`)

Las reglas se guardan en un trie de componentes normalizados (como `kind`), con la forma en cada nodo del trie y la marca «tiene reglas debajo». `check(path)` recorre el trie con los componentes de la ruta:

- un `Subtree` en el camino → protegida (`Reason::Inside(regla)`);
- termina en un nodo con `Exact`, o en un hijo de un nodo `Children` → protegida (`Reason::Itself`);
- termina en un nodo del trie con reglas debajo → protegida (`Reason::Contains(regla)`);
- si no, libre.

`guard(path) -> Result<(), ProtectedError>` es lo que llamará el borrado: `check` de la ruta tal cual; si su carpeta existe, `check(canonicalize(carpeta).join(nombre))`; y si la ruta existe y **no es un enlace** (`symlink_metadata`; en Windows las *junctions* también cuentan como enlace), `check(canonicalize(ruta))`. Así se resuelven los enlaces del camino, las *junctions* de los antepasados y los nombres cortos 8.3 en cualquier posición, pero un enlace en sí no se sigue, porque borrarlo no toca su destino (escenarios de la spec). *Cambio al implementar*: al principio solo se canonicalizaba la carpeta, y la comprobación en el PC con Windows con la CLI mostró que `C:\PROGRA~1` (el nombre corto de `Program Files`, en la última posición) pasaba la guarda; se añadió la ruta real completa cuando no es un enlace, con una prueba en Windows. Si `canonicalize` falla (ruta que ya no existe) se usa solo la comprobación léxica; el borrado fallará después por sí mismo. `ProtectedError` es un código tipado (con `specta`) para que 2.3 lo traduzca en la UI.

### D5 · Marca por nodo (`ProtectedNodes`)

Calcular la ruta de cada bloque en cada vista (hasta 1.400 bloques × profundidad) costaría milisegundos. En su lugar, al terminar el análisis (y al abrir resultados parciales) se **resuelve el trie contra el árbol** una sola vez:

- Se baja por el árbol siguiendo solo las ramas del trie (comparando el nombre normalizado de los hijos), así que el coste es proporcional a los hijos de las carpetas que aparecen en las reglas, no al árbol entero (en `C:\Users` o `/Users` son pocas). Las reglas por volumen se resuelven desde la raíz analizada.
- Resultado: `subtree: HashSet<NodeId>` y `itself: HashSet<NodeId>` (los `Exact`, los hijos de `Children`, la raíz y **todos los antepasados** de cualquier nodo resuelto).
- `is_protected(tree, id)`: `itself.contains(id)` o algún antepasado (incluido él) en `subtree`. O(profundidad) con búsquedas en `HashSet`; en `view` y `children_by_size` se hereda bajando (el hijo de un nodo dentro de un `Subtree` lo está), así que la vista hace O(1) por bloque.
- La raíz analizada siempre está en `itself`: en la app es la raíz de una unidad.

**Coherencia** (escenario «Mismo resultado por nodo y por ruta»): una prueba recorre árboles sintéticos de macOS y de Windows y compara `is_protected(id)` con `check(tree.path(id))` en cada nodo. Los dos parten del mismo trie y de la misma `normalize`, que es lo que hace posible la garantía.

`src-tauri` guarda `ProtectedNodes` junto al árbol y el `Classifier` del análisis abierto. `view()` y `children_by_size()` reciben `&ProtectedNodes` además del `Classifier`; `ViewNode`, `ChildEntry` y `NodeDetail` ganan `protected: bool` («Otros ficheros» siempre `false`). Cuando 2.3 quite nodos del árbol, los conjuntos solo pueden tener ids de más (nunca de menos), y un id borrado ya no se consulta.

- *Alternativa descartada*: un bit `PROTECTED` en `Flags` del árbol. Mezcla una política de la app con el resultado del análisis y obligaría a reescribir el árbol para recalcular.

### D6 · CLI

`barrendero-cli protected <ruta>…` imprime por ruta `protegida (en sí | dentro de <regla> | contiene <regla>)` o `libre`, y además el resultado de la guarda con la ruta real. Sirve para la comprobación manual de las dos máquinas (`/System/Library`, `/var/folders`, `/System/Volumes/Data/Users/<yo>`, `C:\Windows\System32`, `c:/program files/`, `%USERPROFILE%\AppData\Local\Temp`). `bench view` añade la marca a la vista medida.

### D7 · Interfaz

- **Mock**: los fixtures (`ui/fixtures/trees/*.json`) ganan `"protected": "self" | "tree"` por entrada, igual que ya llevan `kind`, sin duplicar las reglas en TypeScript. `mock-tree.ts` hereda `tree` a los descendientes y marca la raíz; los antepasados se anotan a mano en el fixture (`Users`), y una prueba de `mock-tree.test.ts` comprueba que todo antepasado de una protegida lo está, para que el mock no contradiga D1.
- **Fila**: `FolderRow` gana la propiedad `lockLabel` (el texto de `i18n` «Protegida» / «Protected»): con ella pinta tras el nombre un `Icon` `lock` de `icon.12` en `text.secondary`, con ese nombre accesible y como `title`, que no se recorta con el nombre. *Cambio al implementar*: se pensó pasarlo por el hueco `trailing` desde la pantalla, pero así el catálogo y el Explorador repetirían el mismo marcado y su estilo; `trailing` queda para otros añadidos. La etiqueta accesible de la fila también termina en «, protegida». Se añaden al catálogo las variantes protegida, fichero protegido y nombre largo protegido.
- **Tarjeta**: línea con `Icon` `lock` de `icon.14` y el texto «Protegida: no se puede borrar desde Barrendero» / «Protected: Barrendero can’t delete this» bajo el tamaño, como la mesa del canvas.
- **Icicle**: la etiqueta accesible de cada bloque añade «, protegida» / «, protected» (y «protegido» para un fichero, que en el canvas es masculino: dos claves de i18n). No se dibuja nada sobre el bloque (Non-Goal del canvas).
- No hace falta ningún token nuevo: `icon.12`, `icon.14` y `text.secondary` existen. Si al maquetar faltara alguno, se añade a `tokens.json` primero.

### D8 · Canvas

Nuevo valor `2.1` del ajuste «alcance» de `Explorer.dc.html` (como `1.5`, con candados en filas y tarjeta y sin casillas) y `Users` con `p` en las semillas de macOS y Windows por la regla de antepasados, con la carpeta personal y sus carpetas estándar en la semilla. Mesas nuevas (numeración siguiente a 3.27):

| # | Estado | Requisitos |
|---|---|---|
| 3.28 | Normal macOS: lista de `Macintosh HD` con candados en `Users`, `Applications`, `System`, `Library`, `private` | RF-PRT-1 · RF-DEL-8 |
| 3.29 | Tarjeta de `System` seleccionada (línea «Protegida…») | RF-DEL-8 |
| 3.30 | Foco en la carpeta personal: `Library`, `Movies`, `Downloads`… con candado; `Development` sin él | RF-PRT-1 |
| 3.31 | Windows 11: `C:` con `Windows`, `Program Files`, `Program Files (x86)`, `ProgramData`, `Users`, `pagefile.sys`, `hiberfil.sys` con candado (todo lo de la raíz de `C:`) | RF-PRT-1 · RNF-8 |
| 3.32 | Windows 11, foco en la carpeta personal: `AppData`, `Documents`, `Downloads`, `Videos` con candado; `source` y `.nuget` sin él | RF-PRT-1 · RNF-8 |

Se reexportan las mesas del alcance `completo` y del `1.5` en las que aparece `Users` (03-explorador, 3.1–3.8, 3.19–3.27 donde se vea la fila o el bloque con su etiqueta) solo si cambian sus píxeles; las de 1.5 no muestran candados (su alcance los oculta) y no deberían cambiar. El usuario valida las mesas nuevas antes de maquetar.

## Estados de UI cubiertos (04-diseno-ui §3)

Explorador: normal con protegidas (3.28), selección protegida (3.29), carpeta personal (3.30), Windows (3.31 y 3.32), nombres largos con candado (catálogo y prueba de componentes). Los estados de carga, vacío y error no cambian.

## Risks / Trade-offs

- [Una regla olvidada deja algo borrable] → la regla de antepasados y los `Subtree` amplios cubren lo crítico; 2.3 añade la confirmación con la lista de rutas y la Papelera por defecto. Comprobación manual de la tabla con la CLI en las dos máquinas.
- [Proteger de más (volúmenes que distinguen mayúsculas, carpeta de la app en desarrollo y sus antepasados)] → inocuo para la seguridad; en desarrollo se anota en el README que `~/Development` sale con candado por D2.
- [Por nodo y por ruta discrepan] → misma `normalize` y mismo trie; prueba de coherencia sobre todos los nodos de los árboles sintéticos de los dos SO.
- [Unicode: carpeta personal con tilde en NFD frente a NFC] → NFC en los dos lados (D3).
- [Nombres cortos 8.3 (`PROGRA~1`) o *junctions* en Windows] → la guarda canonicaliza la carpeta (D4); el árbol solo tiene nombres largos del recorrido.
- [Coste de `ProtectedNodes` al terminar el análisis] → baja solo por las ramas del trie; se mide en `bench view` / `bench tree` con 5 M de nodos y debe quedar en milisegundos.

## Migration Plan

No aplica: campos nuevos en tipos IPC que solo usa la propia UI, regenerados con `pnpm bindings`.

## Impacto en docs/

- `01-funcional.md` §4.5: RF-PRT-1 con la lista concreta por SO, las tres formas (en sí, con su contenido, antepasadas) y las carpetas estándar en sí (decisión del 2026-11-25, también en §7); RF-PRT-2 indica que la guarda canonicaliza la carpeta y no sigue el enlace final; RF-DEL-8 anota que el candado llega en 2.1 y el bloqueo del marcado en 2.2.
- `02-arquitectura.md` §4.4 `protected`: reescrito según D1–D5 (tabla en código, sin `rules/protected.toml`; `Protector`, `ProtectedNodes`, `normalize`, `guard`); §5.1: `protected` en `ViewNode`, `ChildEntry` y `NodeDetail` (quitar «La marca de protegida llega con 2.1»); §6 pruebas: protegidas en el núcleo; dependencia `unicode-normalization`.
- `03-planificacion.md`: fila 2.1 con lo que cubre de verdad y, al archivar, ✅ y la entrada en §5.
- `04-diseno-ui.md` §2.6 (`FolderRow` con candado ✅ 2.1), nota «Explorador en 2.1» tras la de 1.5, §2.9 glosario («Protegida» / «Protected», «Protegida: no se puede borrar desde Barrendero»), §4 si cambia el mock.
- `docs/design-hifi/`: README con el alcance `2.1` y las mesas 3.28–3.32; capturas nuevas y reexportadas; `sources/` con la versión nueva del canvas.
- `ui/fixtures/README.md`: campo `protected` de los árboles.
- `README.md`: comando `barrendero-cli protected`, estado del hito 2 y la nota de que en desarrollo el repo sale protegido (carpeta de la app y sus antepasadas).
- `AGENTS.md` (no estaba previsto): el comando `barrendero-cli protected` en la lista de comandos.

Desviaciones al implementar, ya reflejadas en los documentos de arriba:
- `FolderRow` gana la propiedad `lockLabel` en lugar de recibir el candado por `trailing` (D7); `04-diseno-ui` §2.6 y la spec `design-system` lo dicen así.
- Resolver las protegidas tardaba 309 ms con una carpeta personal de 1 M de hijos; con la comparación de nombres ASCII sin copias, 81 ms en el MacBook y 132 ms en el PC con Windows. `bench view` lo mide con un objetivo de 250 ms para ese peor caso sintético (`02-arquitectura` §4.4 y §7); con un disco real solo se recorren unas decenas de carpetas.
- `02-arquitectura` §5 gana un punto sobre cómo `src-tauri` construye el `Protector` y resuelve las protegidas al terminar el análisis.
- `ui/fixtures/README.md` explica el campo `protected` y qué entradas lo llevan.
