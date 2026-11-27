## Why

Hoy, para liberar espacio con Barrendero hay que recorrer el icicle buscando a mano las carpetas que se pueden borrar sin riesgo. Las que acumulan más basura son casi siempre las mismas: `DerivedData`, cachés, temporales, `node_modules` olvidados. Unas reglas fijas pueden encontrarlas en el análisis abierto y decir si se regeneran solas. Es el change que más aporta al usuario de los que quedan (orden acordado el 2026-11-27, `docs/03-planificacion.md` §5, punto 26).

Hito 4, change **4.1a** de `docs/03-planificacion.md`. Por decisión del usuario, el 4.1 `add-cleanup-suggestions` (tamaño L) se divide como 1.4a / 1.4b y 2.3a / 2.3b:

- **4.1a** (este change): el motor de reglas, el comando IPC, el backend simulado y la CLI, sin cambios visibles.
- **4.1b** (`add-suggestions-screen`): las mesas de Sugerencias en el canvas y la pantalla.

Depende de 1.4a `add-folder-views` (árbol y clasificación), 2.1 `add-protected-paths` (`ProtectedNodes`) y 2.3a `add-folder-deletion` (las sugerencias se borran con `delete_nodes`). Los tres están archivados.

Requisitos que cubre (parte del backend):

- **RF-SUG-1**: detectar con reglas fijas, sin IA, los sitios que acumulan basura.
- **RF-SUG-2**: clasificar cada sugerencia como *Seguro* o *Revisar*. El backend envía el código de la regla y la UI pone la explicación en los dos idiomas.
- **RF-SUG-4**: las reglas viven en un fichero de datos versionado, no en el código.
- **RF-SUG-3**: queda preparado. Las sugerencias dan los nodos que borrará `delete_nodes`, con la misma confirmación de RF-DEL-3, que llegará con la pantalla en 4.1b.

Respeta RF-PRT-1 y RF-PRT-2 (nunca se sugiere una ruta protegida, y borrar sigue pasando por la guarda), RNF-6 (todo en local, sin red) y RNF-8 (macOS y Windows 11).

Decisiones del usuario (2026-11-27) que acotan el alcance:

1. **Solo carpetas borrables** con el flujo de borrado actual: nodos del árbol que no estén protegidos. Quedan fuera:
   - Docker y los simuladores de iOS: hay que limpiarlos con sus herramientas, y borrar sus carpetas los rompe.
   - La caché de Windows Update: está dentro de `C:\Windows`, que está protegida.
   - La Papelera: ya tiene su flujo, «Vaciar Papelera…» (RF-DEL-10), y 4.1b la mostrará con él.
2. **Consultar el disco solo de los candidatos.** Las reglas filtran en el árbol y después se lee en el disco solo lo necesario de cada candidato: la fecha de modificación y si existe un fichero vecino como `package.json`. Son decenas de `stat`, sin reanalizar nada. Los instaladores y descargas sueltas de menos de 1 GB quedan fuera, porque no son nodos del árbol y `delete_nodes` no puede borrarlos.

## What Changes

- **Fichero de reglas** `rules/suggestions.toml`, versionado e incluido en el binario. Cada regla tiene:
  - un `id`, el SO al que se aplica, el grupo (`dev`, `caches`, `system`, `downloads`) y la seguridad (`safe` o `review`);
  - qué busca: una ruta concreta (con `~` para la carpeta personal) o un nombre de carpeta en cualquier sitio, opcionalmente solo dentro de una carpeta;
  - qué propone borrar: la carpeta o su contenido;
  - condiciones que se comprueban en el disco: un fichero vecino o la antigüedad mínima;
  - un tamaño mínimo para salir.

  Ningún texto para el usuario: los títulos y las explicaciones van en los diccionarios de la UI (4.1b), por `id`. Hay un conjunto inicial de reglas para macOS y Windows; entre otras, `DerivedData`, cachés de usuario, logs, temporales, cachés de npm, NuGet, Gradle y Cargo, `node_modules` con `package.json` y sin tocar en 60 días, y `target` de Rust con `Cargo.toml`.
- **Módulo `suggest`** nuevo en `barrendero-core`, en Rust puro:
  - lee y valida las reglas: un fichero mal formado es un error de compilación de las pruebas, nunca un fallo en tiempo de ejecución;
  - las evalúa sobre el árbol en memoria y no baja dentro de una coincidencia, para que un `node_modules` dentro de otro no salga dos veces;
  - se salta lo protegido, lo que está dentro de algo protegido y las carpetas sin permiso;
  - después comprueba en el disco solo los candidatos, con un tiempo límite: lo que no se pueda comprobar no se sugiere;
  - agrupa por regla: `node_modules (23 carpetas)` es una sola sugerencia con todos sus nodos.
- **Capa de app** (`src-tauri`): comando `get_suggestions(scan_id)` → `SuggestionList`.
  - Lleva la `generation` del árbol y, para cada sugerencia, la regla, el grupo, la seguridad, los nodos, los bytes, el número de carpetas, la carpeta común y los días de antigüedad de la regla.
  - Errores como códigos (`TreeError`).
  - Se leen los candidatos con el cerrojo del análisis y se comprueba el disco sin él.
- **Backend simulado y tipos** (`ui/src/lib/ipc`): `getSuggestions` en `Backend`, en el mock y en `tauri.ts`; bindings regenerados.
  - Las sugerencias del mock salen de fixtures (`ui/fixtures/suggestions/`) que nombran rutas de los árboles `macos` y `windows`. El mock no duplica las reglas, como ya pasa con las protegidas.
  - Se amplían esos árboles con las carpetas que hagan falta, como varios `node_modules` y `~/Library/Logs`.
  - **Sin cambios visibles en la UI.**
- **CLI**:
  - `barrendero-cli suggest <ruta>` analiza y muestra las sugerencias con sus tamaños, en solo lectura.
  - `barrendero-cli bench suggest` mide la evaluación sobre el árbol sintético de 5 M de nodos.
- **Docs**:
  - planificación dividida en 4.1a / 4.1b;
  - arquitectura: §4.7 con el formato real y `get_suggestions` con `scan_id`;
  - funcional: RF-SUG-1 y RF-SUG-2 acotados por las decisiones de arriba;
  - `AGENTS.md` y `README.md`: comandos nuevos.

## Capabilities

### New Capabilities

- `cleanup-suggestions`: detectar con reglas de datos las carpetas que suelen acumular basura en el análisis abierto, clasificarlas como seguras o para revisar y dar los nodos que se borrarían, sin sugerir nunca nada protegido.

### Modified Capabilities

Ninguna. Borrar una sugerencia usa `delete_nodes` sin cambios (`folder-deletion`).

## Impact

- **Código**:
  - nuevo `crates/barrendero-core/src/suggest/` y `rules/suggestions.toml`;
  - `src-tauri/src/lib.rs` y un módulo nuevo `src-tauri/src/suggest.rs`;
  - `crates/barrendero-cli` (`suggest`, `bench suggest`);
  - `ui/src/lib/ipc/` (`types.ts`, `mock.ts`, `tauri.ts` y `bindings.ts`, que es generado);
  - `ui/fixtures/suggestions/` y `ui/fixtures/trees/`.
- **Dependencias**: el crate `toml` en el núcleo, para leer las reglas. No hace falta `unsafe`: las comprobaciones en el disco usan `std::fs`.
- **IPC**: comando nuevo `get_suggestions` (el `get_suggestions()` sin argumentos de la tabla de `docs/02-arquitectura.md` pasa a recibir `scan_id`).
- **Seguridad**: este change no borra nada. Una prueba demuestra que una regla que nombra una ruta protegida no produce ninguna sugerencia.
- **Rendimiento**: evaluar las reglas es un recorrido del árbol. El objetivo es < 1 s con 5 M de nodos, medido con `bench suggest` en las dos máquinas.

## Fuera de alcance

- Toda la UI de Sugerencias → **4.1b `add-suggestions-screen`**:
  - las mesas del canvas;
  - la pantalla con sus grupos, «Solo las seguras», «Ninguna» y el resumen de lo seleccionado;
  - los títulos y explicaciones de cada regla en los dos idiomas;
  - el acceso desde el Explorador;
  - borrar con la confirmación de 2.3b;
  - la tarjeta de la Papelera con «Vaciar Papelera…».
- Ejecutar herramientas externas (`docker system df` / `prune`, `xcrun simctl`) para Docker y simuladores. Será un change posterior, si se decide.
- Ficheros sueltos de menos de 1 GB (instaladores `.dmg` / `.pkg` / `.exe` / `.msi`, descargas antiguas): no son nodos del árbol.
- Rutas protegidas, como la caché de Windows Update: nunca se sugieren.
- Reglas del usuario que sobrescriban las incluidas (`docs/02-arquitectura.md` §4.7): necesitan Ajustes, que aún no tiene change.
- Sugerencias sin análisis abierto, o de varias unidades a la vez.
