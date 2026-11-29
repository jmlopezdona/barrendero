# Design: add-suggestion-exclusions

## Context

- `suggest::plan` (`crates/barrendero-core/src/suggest/mod.rs`) recorre las reglas y descarta en dos sitios: `eligible` (no `UNREADABLE`, no `LOSSY_NAME`, no protegido) para la carpeta de una regla `self` y para cada entrada de una regla `contents`, y el salto entero de una carpeta `contents` ilegible o dentro de una protegida. `name_matches` no baja dentro de un subárbol protegido. Nada de eso se cuenta.
- `suggest::finish` monta las sugerencias del plan y de las comprobaciones en el disco, con `MAX_NODES` y el mínimo de la regla; una regla sin nodos no sale.
- `src-tauri/src/suggest.rs` hace el plan con el cerrojo, las comprobaciones sin él y `finish` con el cerrojo; convierte a `Suggestion` con `specta`.
- Del árbol se sabe si una carpeta es ilegible y por qué (`Flags::UNREADABLE` y su motivo), pero no su tamaño real; de una protegida, sus bytes (`total_bytes`).
- La pantalla de 4.1b pinta `SuggestionCard` con casilla; la selección y el resumen están en `ui/src/lib/suggest/suggest.ts`. El diálogo «Avisos del análisis» (3.3b) vive en `+page.svelte` (`noticesOpen`) y ofrece las acciones de permisos por SO.
- En el mock, las carpetas sin permiso de `?scan=no-access` se «informan» pero no se marcan en el árbol, y ninguna cae bajo las carpetas de las reglas.

## Goals / Non-Goals

**Goals:**

- Contar lo excluido en los mismos recorridos, sin coste apreciable.
- Que nada excluido pueda llegar a `nodes` (ni, por tanto, a `delete_nodes`).
- Reutilizar los avisos del análisis para los permisos, sin acciones nuevas.

**Non-Goals:**

- Ver dentro de una carpeta ilegible, ni estimar su tamaño.
- Exclusiones en reglas con condiciones en el disco (D2).

## Decisions

### D1 · Tipo `Excluded` en cada sugerencia

```rust
pub struct Excluded {
    /// Folders the rule found, or entries of a `contents` rule, that could not be read.
    pub unreadable: u32,
    /// Protected ones (or inside a protected folder), and their bytes.
    pub protected: u32,
    pub protected_bytes: u64,
}
```

En IPC, `excluded: { unreadable, protected, protectedBytes }` (camelCase, como el resto). Siempre presente (todo a 0 si no hay nada), para que la UI no distinga entre «sin campo» y «nada excluido». No se separa por motivo de permiso (`restricted` / `denied` / `other`): los avisos del análisis ya los agrupan y la tarjeta solo necesita el número.

Alternativa descartada: la lista de rutas excluidas por regla. Puede ser larga, duplica `get_unreadable_folders` y la tarjeta no la enseña.

### D2 · Dónde se cuenta

En `plan`, junto a cada descarte:

- regla `self`: la carpeta encontrada es ilegible → `unreadable += 1`; protegida o dentro de una protegida → `protected += 1`, `protected_bytes += total_bytes`;
- regla `contents`: la carpeta entera ilegible → `unreadable += 1`; dentro de una protegida → `protected += 1` con sus bytes; si no, cada entrada que no pasa `eligible` por esos dos motivos.

Una carpeta protegida que además no se puede leer cuenta como protegida (con los bytes que se leyeron de ella): ni con permiso se podría borrar, así que ofrecer los permisos no ayudaría. Un conjunto `excluded_seen` (como `Claims`) evita contar dos veces una misma carpeta en dos reglas: gana la primera, como con los nodos. Lo reservado por `Claims` (ya sugerido por otra regla) no es una exclusión. `LOSSY_NAME` se descarta sin contar.

**Las reglas con condiciones en el disco** (`sibling`, `older_than_days`: hoy `node-modules` y `rust-target`) **no cuentan exclusiones**: no se puede saber si una carpeta ilegible o protegida habría pasado la condición, y decir «sin contar 2 `node_modules`» podría ser falso. Además, en una unidad de red esas reglas no dan nada, así que tampoco darían una tarjeta sin casilla engañosa.

### D3 · Sugerencias sin nodos

`finish` sigue sacando las reglas con nodos que llegan a su mínimo, ahora con su `excluded`. Además saca una sugerencia **sin nodos** (`nodes: []`, `bytes: 0`) para una regla sin nada que borrar (o que no llega a su mínimo) si su exclusión tiene alguna carpeta ilegible o bytes protegidos que lleguen a su mínimo. Su `folders` es el número de carpetas que encontró la regla (todas excluidas) y su `commonPath`, la carpeta común de ellas. El orden pone las que tienen nodos primero, de mayor a menor, y después las que no, por regla. `Plan` guarda para eso las carpetas excluidas de cada regla.

### D4 · UI

- `ui/src/lib/suggest/suggest.ts`: `selectable(s) = s.nodes.length > 0`. `isSelected`, `onlySafe`, `selectNone`, `selectedOf` y el recuento «N de M» ignoran las que no son seleccionables. `CardView` gana `blocked`, `excludedText` y `action: 'notices' | undefined` (solo si hay ilegibles). Textos: «Sin contar 12 carpetas sin permiso», «Sin contar 1 carpeta protegida · 2,1 GB», unidos con «y»; sin nodos, «No se ha podido leer: 1 carpeta sin permiso» o «Protegida: no se puede borrar · 7,2 GB».
- `SuggestionCard`: `excluded?: string`, `actionLabel?` + `onaction?` (enlace, como el de `Notice`) y `blocked` (sin casilla ni tamaño, título y badge atenuados con `text.secondary`). La línea entra en la descripción accesible de la casilla.
- `Suggestions.svelte` recibe `onnotices` de la página, que pone `noticesOpen = true`. Hay que comprobar que el diálogo de avisos no está dentro de la rama del Explorador que Sugerencias sustituye; si lo está, se saca fuera, como los demás diálogos.
- La cabecera «Sugerencias · total» no cambia: las sin nodos suman 0.

### D5 · Mock

Un fixture más por sistema, elegido con `?suggest=excluded`: `ui/fixtures/suggestions/{macos,windows}-excluded.json`. Las entradas ganan `excluded` (los tres números, tal cual) y, para una sin nodos, `folder` en lugar de `paths`. El mock no recalcula las exclusiones desde el árbol: las carpetas sin permiso del mock no están en el árbol (D4 de 3.3b), y marcar algunas cambiaría muchas capturas. Para que «Ver los avisos del análisis» tenga algo que mostrar, las mesas y las pruebas lo combinan con `?scan=no-access&instant&perm=missing` (macOS) o `?scan=instant&drives=windows&perm=missing` (Windows).

Datos de las mesas:
- macOS: `user-caches` con 12 carpetas sin permiso excluidas, y `user-logs` sin nodos con 1 carpeta sin permiso.
- Windows: `user-temp` con 3 carpetas sin permiso excluidas, y `windows-update` sin nodos con 1 carpeta protegida de 7,2 GB.

### D7 · Regla `windows-update` (decisión del usuario durante la implementación)

`windows-update` (Windows, `system`, `safe`, `path = "C:/Windows/SoftwareDistribution/Download"`, la carpeta) va al final de `rules/suggestions.toml`. Como `C:\Windows` está protegida con todo lo que contiene, nunca tiene nodos: siempre es una sugerencia sin nodos con 1 protegida y sus bytes, si llegan a 50 MB. Su explicación dice que Windows la vacía solo cuando ya no la necesita y, si ocupa mucho, dónde probar a limpiarla («Configuración › Sistema › Almacenamiento › Archivos temporales»). El grupo Usuarios puede leer la carpeta (`icacls` en el PC con Windows: `BUILTIN\Usuarios:(RX)`), así que su tamaño se conoce también sin elevar. Matiza la decisión 19 de `docs/01-funcional.md` §7: Windows Update sigue sin poder borrarse, pero se informa de él.

### D6 · CLI y pruebas

`barrendero-cli suggest` añade a cada línea «sin contar: N sin permiso, N protegidas (bytes)» y lista las reglas sin nodos con su motivo. En `cargo test`: árboles sintéticos de macOS y Windows con carpetas `UNREADABLE` y protegidas (los escenarios de la spec), la regla sobre `C:\Windows\SoftwareDistribution\Download` (que ya existe en las pruebas de 4.1a) dando ahora una sugerencia sin nodos con su exclusión, la deduplicación entre `homebrew-cache` y `user-caches`, `node-modules` sin exclusiones, el mínimo de las protegidas y que ningún nodo excluido está en `nodes`. `bench suggest` con el árbol de `bench tree` sigue por debajo de 1 s.

## Risks / Trade-offs

- [Una carpeta ilegible pequeña da una tarjeta sin casilla que no aporta] → solo cuando la regla no tiene nada que borrar; el usuario puede pedir permisos y reanalizar. Se revisa con los datos reales de `barrendero-cli suggest ~` sin «Acceso total al disco».
- [Las mesas del mock no cuadran con los avisos (12 frente a 197 carpetas)] → el mock es para la UI; el recuento real se prueba en Rust y a mano en macOS sin el permiso.
- [El contrato cambia: una UI vieja pintaría tarjetas sin nodos con casilla] → backend y UI van en el mismo change y en el mismo binario.
- [Sin separar por motivo, «Ver los avisos» puede llevar a una lista donde las de esta regla se mezclan con otras] → el diálogo ya agrupa por motivo y explica qué hacer; filtrar por regla queda fuera.

## Migration Plan

Sin migración: los análisis guardados no cambian; las sugerencias se calculan al pedirlas.

## Impacto en docs/

- `docs/01-funcional.md`: RF-SUG-1 y RF-SUG-2 (lo excluido y las reglas sin nada que borrar); decisión nueva en §7 (21) con las cinco decisiones del usuario, incluida la regla informativa de Windows Update, y una nota en la 19.
- `rules/suggestions.toml`: regla `windows-update` (D7), con sus textos.
- `docs/02-arquitectura.md`: §4.7 (recuento, D2 y D3, protegida antes que sin permiso, `windows-update`), §5.1 (`Suggestion.excluded` y sugerencias sin nodos), §6 (pantalla) y §7 (pruebas).
- `docs/03-planificacion.md`: change 4.1c `add-suggestion-exclusions` nuevo en la tabla, el grafo y el orden de §5; al archivar, hecho.
- `docs/04-diseno-ui.md`: §2.6 (`SuggestionCard` con lo excluido y sin casilla), §2.9 (glosario: «Sin contar», «No se ha podido leer», «Ver los avisos del análisis»), §3 (estados de Sugerencias con exclusiones) y el estado del canvas.
- `docs/design-hifi/`: mesas nuevas y `README.md`.
- `README.md`, `AGENTS.md` y `ui/fixtures/README.md`: `?suggest=excluded`, los fixtures `*-excluded.json` y lo que muestra `barrendero-cli suggest`.
