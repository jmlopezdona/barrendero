## Why

Las reglas de sugerencias dejan fuera, sin decir nada, lo que está protegido (RF-PRT-1) y lo que el análisis no pudo leer. En macOS sin «Acceso total al disco» parte de `~/Library/Caches` no se puede leer: esas carpetas no se suman ni se sugieren, y el usuario ve un total más pequeño, o ninguna sugerencia, sin saber por qué ni cómo arreglarlo. Lo detectó el usuario al validar 4.1b (2026-11-27) y eligió la opción de dar el detalle por sugerencia frente a un aviso general en la pantalla.

Hito 4, change **4.1c** (nuevo en `docs/03-planificacion.md`). Depende de 4.1a `add-suggestion-rules` (motor y `get_suggestions`) y de 4.1b `add-suggestions-screen` (pantalla), y usa los avisos del análisis de 3.3b `add-explorer-scan-notices`. 4.1b tiene todas sus tareas hechas y validadas en los dos sistemas y debe archivarse antes de empezar este.

Requisitos que cubre:

- **RF-SUG-1**: detectar con reglas fijas; ahora también decir qué no se ha podido sugerir.
- **RF-SUG-2**: explicar cada sugerencia; ahora también por qué le falta algo.
- **RF-PRT-1**: nada protegido se sugiere ni se puede borrar; solo se informa de ello.
- **RF-PER-1 / RF-PER-2** (indirecto): el acceso a los permisos es el de los avisos del análisis (3.3b).

Decisiones del usuario (2026-11-27):

1. **Detalle por sugerencia** (opción 2), con cambio en el contrato de `get_suggestions`, frente a un aviso general sin backend (opción 1).
2. **Una regla que solo encuentra cosas excluidas sigue apareciendo**, como tarjeta sin casilla que dice por qué no se puede sugerir.
3. **La acción es abrir «Avisos del análisis»** (3.3b), que ya ofrece «Abrir Ajustes del Sistema» en macOS o «Ejecutar como administrador» en Windows y explica que hay que volver a analizar.
4. **Solo protegidas y sin permiso.** Lo que no pasa una condición en el disco (proyecto activo, sin `package.json`) no es una exclusión, y lo que no se pudo comprobar queda fuera de este change.
5. **La caché de Windows Update vuelve como regla informativa** (2026-11-27, durante la implementación): `windows-update` sobre `C:\Windows\SoftwareDistribution\Download`, que está protegida, siempre da una tarjeta sin casilla con su tamaño, porque informa al usuario aunque no se pueda borrar; su explicación dice que Windows la vacía solo y, si ocupa mucho, que se pruebe Configuración › Sistema › Almacenamiento › Archivos temporales. Matiza la decisión 19 de `docs/01-funcional.md` §7 (decisión 21).

## What Changes

- **Reglas**: `windows-update` en `rules/suggestions.toml`, con sus textos en `es.ts` y `en.ts`.
- **Núcleo (`suggest`)**: al evaluar las reglas, se cuenta por regla lo que se deja fuera:
  - carpetas sin permiso (cuántas; su tamaño no se conoce);
  - carpetas protegidas o dentro de una protegida (cuántas y sus bytes).

  Cuenta tanto la carpeta que encuentra una regla como, en una regla de contenido, cada entrada de dentro. Lo que una regla ya excluyó no se vuelve a contar en otra.
- **Contrato IPC** (`get_suggestions`, **cambio compatible**): cada `Suggestion` gana `excluded` con esos recuentos. Puede llegar una sugerencia **sin nodos** (`nodes` vacío, `bytes` 0) cuando todo lo que encontró su regla está excluido: la regla no se puede sugerir, pero se dice por qué. Bindings regenerados.
- **CLI**: `barrendero-cli suggest` muestra lo excluido de cada regla y las reglas que solo tienen exclusiones.
- **UI**:
  - `SuggestionCard` gana una línea de lo que no se cuenta («Sin contar 3 carpetas sin permiso», «Sin contar 1 carpeta protegida · 2,1 GB») con una acción opcional en forma de enlace, y una variante sin casilla para una regla que no se puede sugerir. Al catálogo antes que a la pantalla.
  - Sugerencias: la línea en las tarjetas con exclusiones; las reglas sin nada que borrar como tarjeta sin casilla en su grupo, que no cuenta en la selección ni en «N de M sugerencias»; «Ver los avisos del análisis» abre el diálogo de 3.3b cuando lo excluido es por permiso.
  - Textos en `es.ts` y `en.ts`.
- **Mock**: un fixture de sugerencias con exclusiones (`?suggest=excluded`) para las mesas y las pruebas.
- **Canvas**: mesas nuevas de Sugerencias con exclusiones (macOS sin «Acceso total al disco» y Windows sin elevar).
- **Docs**: planificación (4.1c), funcional (RF-SUG-1, RF-SUG-2), arquitectura (§4.7, §5.1, §6, §7), diseño de UI (inventario, estados, glosario) y `design-hifi/`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `cleanup-suggestions`: las sugerencias dicen lo que han dejado fuera por estar protegido o sin permiso, y puede haber sugerencias sin nada que borrar; la pantalla lo muestra con el acceso a los avisos del análisis.
- `design-system`: la tarjeta de sugerencia muestra lo excluido y tiene una variante sin casilla.

## Impact

- **Código**:
  - `crates/barrendero-core/src/suggest/` (evaluación y resultado) y sus pruebas;
  - `src-tauri/src/suggest.rs` y los tipos con `specta`; `ui/src/lib/ipc/bindings.ts` (generado);
  - `crates/barrendero-cli` (`suggest`);
  - `ui/src/lib/components/SuggestionCard.svelte` y `/catalog`;
  - `ui/src/lib/suggest/` (vistas, selección, resumen), `ui/src/routes/explore/[scanId]/` (pantalla y diálogo de avisos);
  - `ui/src/lib/ipc/mock*.ts` y `ui/fixtures/suggestions/`.
- **IPC**: campo nuevo `excluded` en `Suggestion` y sugerencias con `nodes` vacío. Las dos cosas son compatibles hacia atrás en el sentido del contrato (nada desaparece), pero la UI de 4.1b no sabría pintarlas: se cambian a la vez.
- **Seguridad**: no hay borrado nuevo. Lo excluido nunca entra en `nodes`, así que no se puede seleccionar ni borrar desde Sugerencias; una prueba lo comprueba. La guarda de `delete_nodes` no cambia.
- **Rendimiento**: contar lo excluido no añade recorridos (se cuenta en los mismos); `bench suggest` debe seguir por debajo de 1 s con 5 M de nodos.

## Fuera de alcance

- Candidatos que no se pudieron comprobar en el disco (fichero vecino o antigüedad ilegibles, tiempo límite agotado), y los que tienen un nombre con pérdida (`LOSSY_NAME`).
- Lo que no se ve por estar dentro de una carpeta sin permiso: un `node_modules` dentro de una carpeta que no se pudo leer no se puede contar.
- El tamaño de las carpetas sin permiso: el análisis no lo conoce.
- Acciones de permisos en la propia tarjeta (se usan las de los avisos del análisis) y volver a analizar desde Sugerencias.
- Cambiar la protección de una ruta para poder borrarla.
