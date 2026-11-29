# Proposal: harden-ai-explain

Hito 3 · Robustez y distribución, change **3.9** de `docs/03-planificacion.md`, intercalado por decisión del usuario el 2026-11-29 tras la revisión de seguridad previa a publicar el repo. Depende de 4.4a `add-ai-folder-explain`, 4.4b `add-ai-drive-analysis`, 3.3 `add-scan-cache` y 3.8 `harden-permanent-delete`, todos archivados.

## Why

La revisión de seguridad del 2026-11-29 no encontró fallos graves en la IA: Claude Code se lanza sin herramientas, los nombres van por stdin y cada ruta recomendada se cruza con el análisis. Pero dejó varios huecos menores que conviene cerrar antes de publicar el repo:

- **«Seguro» lo decide el modelo.** Un nombre de carpeta con instrucciones para Claude (inyección de instrucciones) puede hacer que `~/Documents/Impuestos` salga como «Seguro». La IA no puede borrar nada sola (RF-AI-3), pero el usuario podría fiarse de la etiqueta.
- **Se acepta una entrada relativa del `PATH`** (como `.`) al buscar `claude`, y en Windows se prefiere un `claude.cmd` de cualquier carpeta del `PATH` a los `claude.exe` de los instaladores.
- **La carpeta temporal de cada consulta** tiene un nombre predecible y se reutiliza si ya existe.
- **Sin topes:** la respuesta de Claude no tiene límite de tamaño, ni el número de recomendaciones ni la longitud de los textos se vuelven a comprobar en Rust.
- **Programas por nombre:** `taskkill` y `explorer.exe` se lanzan por nombre, no por ruta absoluta.
- **Análisis guardado manipulado:** el tamaño descomprimido que declara un análisis guardado no tiene tope, así que uno manipulado puede hacer reservar mucha memoria.

Cubre RF-AI-1, RF-AI-3, RF-AI-4, RF-AI-5, RF-CCH-1 y RNF-6.

## What Changes

- **«Seguro» con el aval del núcleo**: una recomendación de Claude solo conserva «Seguro» si su carpeta es de tipo caché según el clasificador del núcleo, o si es (o está dentro de) una sugerencia de las reglas marcada como segura. Si no, baja a «Revisar» sin cambiar la acción. Vale para el informe de una carpeta, el de la unidad y los informes guardados al abrirlos. El backend simulado hace lo mismo.
- **Buscar Claude Code**: se ignoran las entradas no absolutas del `PATH`, y en Windows se prueban primero todos los `claude.exe` (del `PATH` y de los instaladores) y solo después `claude.cmd`.
- **Carpeta temporal de cada consulta**: con nombre impredecible y creada de nuevo; si existe, no se usa.
- **Topes a la respuesta**: se lee como mucho un tamaño fijo de la salida de Claude Code (una salida mayor es «respuesta no válida»). Tras leerla se recorta a lo que permite el esquema el número de recomendaciones, y se acortan el resumen, la visión general y cada motivo a una longitud máxima. Lo mismo al leer `claude --version` y `claude auth status`.
- **Programas del sistema por ruta absoluta**: `taskkill.exe` y `explorer.exe` desde `%SystemRoot%` en Windows.
- **Análisis guardado**: el tamaño descomprimido que declara el fichero no puede superar un tope proporcional a su número de nodos. Si lo supera, se rechaza como «dañado» antes de descomprimir.
- **`ANTHROPIC_BASE_URL` y los proxies** se siguen pasando a Claude Code: son configuración del propio usuario, como cuando lanza `claude` desde su terminal. Se documenta.

No cambian los comandos IPC ni los textos de la UI.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `ai-explain`: se modifican
  - «Recomendaciones contrastadas con el análisis»: «Seguro» solo con el aval del núcleo;
  - «Informe de la unidad»: la misma regla de «Seguro»;
  - «Encontrar Claude Code»: sin entradas relativas del `PATH` y con el `.exe` antes que el `.cmd`;
  - «Errores de Claude Code con instrucciones»: una respuesta demasiado grande es una respuesta no válida;
  - «Consulta aislada y sin rastro»: carpeta temporal propia e impredecible.
- `scan-cache`: se modifica «Fichero dañado o de otra versión», para rechazar un tamaño declarado desproporcionado sin reservar la memoria.

Al archivar (2026-11-29), para no pasar de 500 caracteres por requisito, lo nuevo se separó en requisitos propios: «“Seguro” con el aval del núcleo» y «Respuesta de Claude Code acotada» en `ai-explain`, y «Tamaño declarado de un análisis guardado» en `scan-cache`.

## Fuera de alcance

- Quitar `ANTHROPIC_BASE_URL` o las variables de proxy del entorno de Claude Code (decisión: se respetan, y se documenta).
- Cambiar el modelo de amenazas: quien escribe en la carpeta de datos de la app, o define variables de entorno, ya actúa como el usuario. Estos topes evitan un fallo o un uso de memoria absurdo, no un atacante con esos permisos.
- La publicación del repo (licencia, `SECURITY.md`, anonimización, CI): 3.10 `prepare-public-release`.
- Nuevos tipos en el clasificador del núcleo, o cambios en las reglas de sugerencias.

## Impact

- **Código** (`crates/barrendero-core/src/ai/`):
  - `reconcile.rs`: la regla de «Seguro», que necesita el tipo de cada nodo y las sugerencias seguras de las reglas;
  - `locate.rs`: el `PATH` y el orden de búsqueda;
  - `process.rs`: la carpeta temporal, el tope de lectura y `taskkill`;
  - `outcome.rs` / `report.rs`: recorte de recomendaciones y textos;
  - `store.rs`: los informes guardados pasan por la regla al abrirlos.
- **Más código**:
  - `crates/barrendero-core/src/cache/format.rs`: tope del tamaño declarado;
  - `src-tauri/src/ai.rs` y `src-tauri/src/lib.rs`: pasar las sugerencias seguras a la comprobación, y `explorer.exe` por ruta;
  - `ui/src/lib/ipc/mock-ai.ts`: la misma regla en el backend simulado.
- **Dependencias**: `tempfile` pasa de dependencia de pruebas a dependencia normal de `barrendero-core` (ya está en `Cargo.lock`).
- **Docs**:
  - `docs/02-arquitectura.md` §4 (IA y caché);
  - `docs/01-funcional.md`, RF-AI-3 y RF-AI-5;
  - `docs/03-planificacion.md`, fila 3.9;
  - `AGENTS.md`, si cambia algo de lo que se describe del backend simulado.
- **UI**: sin componentes ni textos nuevos. Puede cambiar la badge de alguna recomendación de los fixtures, así que se revisan las capturas de `ai.test.ts` y `ai-drive.test.ts`.
