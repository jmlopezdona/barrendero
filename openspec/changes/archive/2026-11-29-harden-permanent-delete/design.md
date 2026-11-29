# Design

## Context

Lo que ya existe y condiciona el enfoque (motivación en `proposal.md`):

- **Borrado** (`crates/barrendero-core/src/delete/`, 2.3a): `plan` → `execute` → `apply`. `delete_item` pasa la guarda (`Protector::guard`, que comprueba la ruta tal cual, la de su carpeta con los enlaces resueltos y, si no es un enlace, su ruta real entera), hace un `symlink_metadata` del elemento (enlace o tipo distinto → `changed`) y llama a la Papelera (`TrashBin::trash(path)`) o a `remove_permanently(source, path, is_file)`.
- **Recorrido definitivo** (`delete/permanent.rs`): post-orden sin recursión sobre `PathBuf`. Lista cada carpeta con `DirSource::read_dir(path)` del escáner y borra cada entrada con `fs::remove_file(dir.join(name))` / `remove_dir`. El tipo de cada entrada se decide al listar su padre, pero la carpeta se abre **más tarde y por ruta**: `std::fs::read_dir` en macOS y `CreateFileW(FILE_FLAG_BACKUP_SEMANTICS)` sin `FILE_FLAG_OPEN_REPARSE_POINT` en Windows, que siguen enlaces y *junctions*. Ese es el hueco.
- **Vaciado en macOS** (`delete/trash_bin.rs`, `empty_folder`): `remove_permanently` sobre cada entrada de primer nivel, tras `check_folder` (carpeta real, mismo volumen, del usuario).
- **Deshacer** (`delete/undo.rs`, `restore_item`): comprueba en el disco que el elemento sigue en la Papelera, que `path.parent()` es una carpeta (`is_dir`, que sigue enlaces) y que el sitio está libre; luego `TrashBin::restore`, que nunca sobrescribe.
- **Escáner en Windows** (`scanner/sys/windows.rs`): `open_dir(path)` + lectura por lotes con `GetFileInformationByHandleEx`, en una sola función `read_dir`; `dir_volume` usa `fs::metadata` (sigue *junctions*).
- `unsafe` solo en los `sys/` (AGENTS.md); `rustix` ya está en `Cargo.lock` (por `tempfile`); el crate `windows` 0.62 trae `Wdk::Storage::FileSystem::NtCreateFile`.
- `std::fs::remove_dir_all` ya está corregido contra el CVE-2022-21658, pero se para en el primer error y no dice qué quedó (D4 de 2.3a), así que no sirve tal cual.

## Goals / Non-Goals

**Goals:**
- Ningún borrado definitivo sale del elemento confirmado, aunque el árbol de carpetas cambie mientras se borra: cada operación se hace **relativa a un handle** de carpeta abierto sin seguir enlaces.
- El objeto que se borra (o se mueve a la Papelera) es el que se comprobó: misma ubicación real.
- La lógica del recorrido sigue en código puro, probada con un sistema de ficheros falso que puede provocar la carrera en el momento exacto; `sys/` solo traduce llamadas del SO.
- Mismo informe que hoy: errores contados, los 20 primeros con su ruta y su código, sin parar en el primero (RF-DEL-7).

**Non-Goals:**
- Cerrar la carrera del modo Papelera por completo (las APIs del sistema solo aceptan rutas; ver Riesgos).
- Cambiar la UI, los comandos IPC o los textos.
- Proteger contra un atacante con los mismos privilegios que la app: ese ya puede borrar lo mismo sin Barrendero.

## Decisions

### D1 · Un trait de carpetas abiertas sin seguir enlaces: `NoFollowFs`

En `delete/` (código puro) se define el contrato, y `delete/sys/` lo implementa por SO:

```rust
trait NoFollowFs {
    type Dir;                                     // handle de carpeta abierta
    fn open_parent(&self, path: &Path) -> io::Result<Self::Dir>;           // por ruta (la carpeta que contiene el elemento)
    fn open_dir_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<Opened<Self::Dir>>; // relativo, sin seguir enlaces
    fn list(&self, dir: &Self::Dir, out: &mut Vec<AtEntry>) -> io::Result<()>;              // nombre + tipo sin seguir enlaces
    fn remove_file_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()>;
    fn remove_dir_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()>;              // carpeta ya vacía
    fn remove_link_at(&self, dir: &Self::Dir, name: &OsStr) -> io::Result<()>;             // el enlace, nunca su destino
    fn volume(&self, dir: &Self::Dir) -> io::Result<u64>;
    fn real_path(&self, dir: &Self::Dir) -> io::Result<PathBuf>;                           // según el handle
}
enum Opened<D> { Dir(D), Link, NotADir }
```

`open_dir_at` es la clave: si al abrir lo que hay es un enlace o una *junction* (aunque al listar fuera una carpeta), devuelve `Link` y el recorrido lo borra como enlace con `remove_link_at` (en Windows, un volumen montado sigue informándose como `otherVolume`). Así el tipo se decide **en el mismo momento** en que se abre, no al listar.

Para que el tipo asociado no impida usarlo detrás de `&dyn`, `Context` guarda una referencia a un objeto que expone una función genérica de borrado (`fn remove(&self, parent: &Path, name: &OsStr, is_file: bool) -> Removal`), implementada una vez de forma genérica sobre `NoFollowFs`. `Context.source` (`DirSource`) se mantiene para volver a analizar lo que queda tras un borrado parcial.

*Alternativas:* `remove_dir_all` (corregido, pero se para en el primer error y no informa); seguir por rutas comprobando con `symlink_metadata` justo antes de abrir (sigue habiendo ventana entre la comprobación y la apertura); abrir carpetas sin permitir que se renombren (`FILE_SHARE_DELETE` ausente) solo existe en Windows.

### D2 · macOS: `rustix`, sin `unsafe`

`openat(dir, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)`; `ELOOP` o `ENOTDIR` con `fstatat(AT_SYMLINK_NOFOLLOW)` que dice enlace → `Opened::Link`. `Dir::read_from(fd)` para listar con `fstatat(AT_SYMLINK_NOFOLLOW)` por entrada (tipo y `st_dev`). `unlinkat(dir, name, 0)` para ficheros y enlaces, `unlinkat(AT_REMOVEDIR)` para carpetas vacías. `fstat(fd).st_dev` para el volumen y `fcntl(F_GETPATH)` (`rustix::fs::getpath`) para la ruta real. `rustix` da una API segura, así que el fichero no necesita `#![allow(unsafe_code)]`.

*Alternativa:* `libc` (ya es dependencia) con `unsafe` en cada llamada; `rustix` es más corto y no añade bloques `unsafe`.

### D3 · Windows: `NtCreateFile` relativo y borrado por handle

Como la corrección de `std` para el CVE-2022-21658: `NtCreateFile` con `OBJECT_ATTRIBUTES.RootDirectory` = handle del padre, el nombre tal cual (sin `\\?\` ni normalización de Win32, por eso `cache.` y `cache` no se confunden), `FILE_OPEN_REPARSE_POINT | FILE_SYNCHRONOUS_IO_NONALERT`, acceso `DELETE | FILE_LIST_DIRECTORY | FILE_READ_ATTRIBUTES | SYNCHRONIZE`. Tras abrir, `GetFileInformationByHandleEx(FileAttributeTagInfo)`: si es un *reparse point* → `Opened::Link` (si apunta a un volumen, `otherVolume` como hoy). Listado: la lectura por lotes del escáner se separa de `open_dir` (`read_handle(handle, out)`) y se reutiliza. Borrado: se abre la entrada relativa al padre (también con `FILE_OPEN_REPARSE_POINT`) y `SetFileInformationByHandle(FileDispositionInfoEx, FILE_DISPOSITION_FLAG_DELETE | POSIX_SEMANTICS | IGNORE_READONLY_ATTRIBUTE)`; si el sistema de ficheros no lo admite (FAT32, exFAT), `FileDispositionInfo` con el reintento de solo lectura de hoy. Volumen: `GetFileInformationByHandle` (`dwVolumeSerialNumber`). Ruta real: `GetFinalPathNameByHandleW`. Todo en `delete/sys/windows.rs` con `// SAFETY:` en cada bloque.

`scanner/sys/windows.rs`: `dir_volume` pasa a `symlink_metadata` (una *junction* no es una carpeta para el escáner, como ya hace `fs_sync`).

### D4 · Comprobar la ubicación real antes de cada elemento

- `plan` añade a `PlanItem` su **ubicación real esperada**: `canonicalize(parent).join(name)` (la guarda ya la calcula; si falla, la ruta del árbol).
- `delete_item`, tras la guarda: abre el padre (`open_parent`), compara `real_path(padre).join(name)` con la esperada, normalizadas como en `protected` (mayúsculas, NFC, prefijo `\\?\`). Si difieren → `changed`, sin tocar nada. Si coinciden, abre el elemento relativo al padre: enlace → `changed` (como hoy); otro tipo que en el árbol → `changed`.
- Se vuelve a pasar la guarda sobre la ruta real del handle (cubre el escenario «ruta protegida rechazada» con la ubicación ya abierta).
- **Definitivo**: el recorrido empieza en ese handle del padre, así que no hay ventana.
- **Papelera**: se pasa a `TrashBin::trash` la ruta real comprobada, no la del árbol. Queda la ventana de la llamada al sistema (ver Riesgos).
- **Windows, nombre acabado en punto o espacio** en modo Papelera: `noTrash` sin llamar al sistema (`IFileOperation` normaliza la ruta y podría actuar sobre el vecino). La UI ya ofrece «Eliminar definitivamente lo que no cabe en la Papelera», que va por D3.

### D5 · Deshacer no pasa por enlaces

`UndoItem` guarda también la ruta real de la carpeta de destino en el momento del borrado (la de D4). `restore_item` comprueba con `symlink_metadata` que la carpeta de destino no es un enlace y que `canonicalize(carpeta)` coincide (normalizada) con la guardada; si no, `parentGone`. Reutilizar `parentGone` evita un código y textos nuevos: para el usuario, la carpeta a la que volvía ya no está ahí.

### D6 · Pruebas de la carrera

- **Puras** (`delete/tests.rs`): un `FakeFs` en memoria que implementa `NoFollowFs` y acepta un gancho «después de listar X, sustituye Y por un enlace a Z». Casos: subcarpeta cambiada a enlace a mitad del recorrido; padre cambiado entre plan y borrado (`changed`); Papelera con padre cambiado; vaciado con carpeta cambiada; errores contados igual que antes.
- **Reales** (`tempfile`, `#[cfg(unix)]` y `#[cfg(windows)]`): el recorrido real recibe en las pruebas un gancho `before_open` que hace la sustitución en el disco (symlink en macOS, `mklink /J` en Windows) y se comprueba que el destino conserva sus ficheros. Nombre acabado en punto en Windows: se crea con la ruta `\\?\` y se borra uno sin tocar el otro.
- La prueba obligatoria de ruta protegida rechazada: el elemento cuya ubicación real, una vez abierta, está protegida por las reglas de prueba.
- Las pruebas existentes de `delete/tests.rs` y `trash_bin.rs` siguen pasando sin cambiar lo que comprueban.

## Risks / Trade-offs

- **[Ventana en modo Papelera]** entre la comprobación del handle y `trashItemAtURL` / `IFileOperation` → microsegundos frente a todo el borrado de hoy; lo movido es recuperable; documentado en `docs/02-arquitectura.md`.
- **[`NtCreateFile` es una API interna de NT]** → es la que usa `std` desde 1.58.1 y está en el crate `windows`; se encapsula en `delete/sys/windows.rs`.
- **[Rendimiento]** abrir un handle por carpeta y por entrada en Windows → `std` hace lo mismo; se mide en el PC con Windows con `delete-demo --mode permanent` sobre una carpeta de 100.000 ficheros y se apunta en `docs/02-arquitectura.md`.
- **[Diferencias de formato entre `canonicalize` y la ruta del handle]** (mayúsculas, prefijos, firmlinks) → se comparan normalizadas con la misma función que `protected`; si aun así difieren sin un enlace de por medio, el elemento falla con `changed` (seguro) y una prueba real en cada SO lo cubre.
- **[FAT32 / exFAT sin `FileDispositionInfoEx`]** → reserva con `FileDispositionInfo`; prueba a mano en un USB.

## Impacto en docs/

- `docs/02-arquitectura.md` §4.5: el recorrido definitivo por handles relativos sin seguir enlaces (`NoFollowFs`, `rustix` en macOS, `NtCreateFile` y `FileDispositionInfoEx` en Windows), la comprobación de la ubicación real antes de cada elemento, la ventana que queda en modo Papelera, deshacer sin pasar por enlaces; §4 (dependencias): `rustix` y las features nuevas de `windows`; tabla de pruebas: las pruebas de la carrera; rendimiento del borrado definitivo en Windows.
  - *Al implementar*: el documento no tiene una lista de dependencias aparte, así que `rustix` y las features `Wdk_Foundation` y `Wdk_Storage_FileSystem` (no hizo falta `Win32_System_Kernel`) se cuentan dentro de §4.5, junto con la medida de 2.5 en los dos sistemas. §4.3 (escáner) cuenta también `read_handle`, `kind_of` y `dir_volume` con `symlink_metadata`. Las implementaciones van en ficheros nuevos, `delete/sys/macos_fs.rs` (sin `#![allow(unsafe_code)]`, que `macos.rs` sí necesita por `getuid`) y `delete/sys/windows_fs.rs`, en vez de en `macos.rs` y `windows.rs`.
- *Al comprobar a mano en Windows (4.2)*: en un VHD FAT32 el borrado definitivo fallaba entero con «El parámetro no es correcto» (error 87), porque FAT32 y exFAT no tienen `FileAttributeTagInfo`. Se corrigió leyendo entonces los atributos con `GetFileInformationByHandle` (sin *reparse points* en esos sistemas de ficheros), con una prueba `#[ignore]` nueva (`BARRENDERO_FAT_DIR`) que se cuenta en `docs/02-arquitectura.md` §7, en `README.md` y en `AGENTS.md`.
- `README.md` y `AGENTS.md`: `barrendero-cli delete-demo --files <n>` (*al implementar*: 2.5 pedía medir con 100.000 ficheros y la demostración no permitía elegirlo; crea esa carpeta y dice cuánto tardó el borrado) y 3.8 en curso en el estado del hito 3.
- `docs/01-funcional.md`: RF-DEL-7 (tampoco con enlaces que aparecen durante el borrado) y RF-PRT-2 (se comprueba la ubicación real del objeto abierto).
- `docs/03-planificacion.md`: fila 3.8 `harden-permanent-delete` en el hito 3 y su dependencia; marcarla al archivar. También las filas previstas 3.9 `harden-ai-explain` y 3.10 `prepare-public-release`, 3.8 en el grafo y el punto 37 de §5.
- `docs/04-diseno-ui.md` y `docs/design-hifi/`: ninguno; no cambia la UI ni sus textos (los códigos `changed`, `noTrash` y `parentGone` ya existen).
