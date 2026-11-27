# Barrendero — Documento funcional

> Estado: borrador v0.1 · 2026-11-24
> Concepto visual validado: [canvas «Barrendero — UI/UX»](https://claude.ai/artifact/X3ppyBxynjZQefJi9DgsVQ)

## 1. Visión

Barrendero es una app de escritorio para **macOS y Windows 11** que muestra, de arriba abajo y de forma muy visual, **qué carpetas ocupan el espacio de cada unidad**, y permite **borrarlas desde la propia vista**, recalculando al instante el tamaño del resto de carpetas y el espacio libre, sin volver a analizar el disco.

### Objetivos

1. Responder en segundos a «¿qué se está comiendo mi disco?».
2. Llevar de la respuesta a la acción (borrar) sin cambiar de herramienta.
3. Que borrar sea **seguro**: revisión previa, Papelera por defecto, carpetas del sistema protegidas.
4. Una sola app con el mismo comportamiento en Mac y en Windows.

### Fuera de alcance (por ahora)

- Búsqueda de ficheros duplicados.
- Limpieza automática o programada sin intervención del usuario.
- Unidades en la nube (iCloud Drive, OneDrive) más allá de lo que ya ocupe en local.
- Linux (la arquitectura no lo impide, pero no se prueba).

## 2. Usuarios

| Perfil | Necesidad |
|---|---|
| Desarrollador con Mac y PC (usuario principal) | Recuperar espacio ocupado por cachés de Xcode, Docker, `node_modules`, simuladores, proyectos viejos |
| Usuario avanzado general | Encontrar vídeos, descargas e instaladores olvidados |

## 3. Glosario

| Término | Significado |
|---|---|
| **Unidad** | Volumen montado: `Macintosh HD`, disco externo, `C:`, `D:`… |
| **Análisis** | Recorrido completo de una unidad que construye el árbol de carpetas con sus tamaños |
| **Nodo** | Una carpeta del árbol analizado |
| **Fichero grande** | Fichero cuyo tamaño supera el umbral (1 GB por defecto, configurable). Tiene bloque propio y se puede marcar y borrar |
| **Otros ficheros** | Pseudo-nodo que agrupa los ficheros sueltos de una carpeta que no llegan al umbral (no se puede marcar) |
| **En Papelera** | Espacio movido a la Papelera por Barrendero que el disco todavía no ha liberado |
| **Icicle** | Gráfico de bloques apilados de arriba abajo: cada fila es un nivel y el ancho de cada bloque es proporcional a su tamaño |
| **Foco** | Carpeta que ocupa la fila superior del icicle en un momento dado |
| **Marcar** | Añadir una carpeta a la lista «Para borrar» sin borrarla todavía |
| **Protegida** | Carpeta que la app nunca permite borrar (sistema, raíz de unidad, carpeta personal…) |
| **Tamaño en disco** | Bloques realmente ocupados (no el tamaño lógico). Es el que se usa siempre |

## 4. Capacidades y requisitos

Cada capacidad corresponde a una **spec de OpenSpec** (`openspec/specs/<capacidad>/spec.md`). Los identificadores `RF-*` se usan para trazar requisitos en los changes.

### 4.1 `drive-listing` — Unidades

- **RF-DRV-1** Listar las unidades montadas con nombre, tipo (interno, externo, red, extraíble), sistema de ficheros, tamaño total, usado y libre.
- **RF-DRV-2** Los datos de espacio vienen del sistema operativo y se muestran al instante, sin analizar. El libre es el mismo que muestran Finder (incluye el espacio purgable) y el Explorador de archivos, y el usado es el total menos el libre. En APFS incluye lo que ocupan los demás volúmenes del contenedor (`VM`, `Preboot`…), así que puede ser mayor que el «Usado» de «Obtener información» de Finder, que solo cuenta ese volumen. Una unidad que no informa de su espacio en 2 s (p. ej. una unidad de red caída) aparece como «No responde», sin bloquear las demás, y no se puede analizar hasta que responda.
- **RF-DRV-3** Resaltar las unidades con más de un 85 % de uso.
- **RF-DRV-4** Actualizar la lista al conectar o desconectar una unidad, en 5 s como máximo, con un aviso breve que también se anuncia a los lectores de pantalla.
- **RF-DRV-5** Si existe un análisis previo guardado, ofrecer «Ver último análisis» con su fecha: la tarjeta dice «Analizado hace 2 días» (con «(parcial)» si el análisis se paró) en lugar de «Sin analizar». Si no se puede abrir (fichero dañado), se avisa y la unidad vuelve a «Sin analizar».

### 4.2 `disk-scan` — Análisis

- **RF-SCN-1** Analizar una unidad completa construyendo el árbol de carpetas con tamaño en disco agregado, nº de ficheros y nº de carpetas.
- **RF-SCN-2** Mostrar progreso real calculado sobre el espacio usado que reporta el sistema al empezar, más ficheros/s, tiempo, ruta actual y una estimación orientativa del tiempo restante («Quedan unos 15 s»; «Calculando…» mientras no es fiable). El porcentaje se queda en 99 % como máximo hasta que el análisis termina, porque el usado incluye lo que no se analiza (RF-SCN-5).
- **RF-SCN-3** Mostrar en vivo las carpetas más grandes encontradas: las 6 mayores de los 4 primeros niveles bajo la raíz analizada. Si una carpeta y una de sus subcarpetas están entre las mayores, solo se muestra la subcarpeta (`~/Library/Developer` en lugar de `~/Library`). Cada barra se pinta con el color del tipo de contenido de su carpeta (RF-EXP-3), el mismo que tendrá en el Explorador.
- **RF-SCN-4** Permitir cancelar (descarta lo analizado y vuelve a Unidades) y permitir abrir el explorador con resultados parciales. Si la unidad se desconecta durante el análisis, se informa y no se conservan resultados. Los resultados (completos o parciales) se abren en el Explorador, que indica «Análisis parcial» cuando el análisis se paró (desde 1.4b `add-icicle-explorer`).
- **RF-SCN-5** No cruzar a otros volúmenes montados ni seguir enlaces simbólicos, uniones (*junctions*) ni puntos de montaje; en macOS, no contar dos veces los firmlinks de APFS. Los demás volúmenes del contenedor APFS (`VM`, `Preboot`…) no se analizan, así que el total analizado puede quedar algo por debajo del usado que informa el sistema.
- **RF-SCN-6** Contar una sola vez los ficheros con varios enlaces duros (hardlinks).
- **RF-SCN-7** Registrar las carpetas sin permiso de lectura, mostrarlas como aviso y no abortar el análisis. Desde 3.2 `add-permissions-onboarding`, cada una lleva su motivo: **protegida por macOS** (`EPERM`: la privacidad de macOS, que se resuelve con «Acceso total al disco», o SIP, que no se resuelve con nada), **sin permiso** (`EACCES` en macOS, acceso denegado en Windows) u **otro error**. En macOS las protegidas tienen su propio aviso; el análisis guardado conserva el motivo. Desde 3.3b `add-explorer-scan-notices`, los avisos y la lista se pueden volver a ver desde el Explorador, también en un análisis reabierto, con el acceso «N carpetas sin acceso» de la cabecera.
- **RF-SCN-8** (Windows, opcional) Análisis rápido leyendo la MFT de NTFS cuando la app tiene permisos de administrador.
- **RF-SCN-9** Los ficheros cuyo tamaño en disco es igual o mayor que el umbral (1 GB = 10⁹ bytes por defecto, configurable en Ajustes) se registran como nodos propios; el resto se suma en «Otros ficheros» de su carpeta.

### 4.3 `folder-explorer` — Explorador

- **RF-EXP-1** Mostrar el árbol como icicle de arriba abajo con N niveles (por defecto 4, configurable de 2 a 5). El núcleo acepta de 2 a 5 niveles; la UI usa 4 hasta que exista una pantalla de Ajustes para elegirlo.
- **RF-EXP-2** Clic en un bloque con subcarpetas → pasa a ser el foco. Clic en la fila superior → sube un nivel. Ruta de navegación (breadcrumbs) siempre visible. En la lista de hijos, el clic se comporta igual: en una carpeta con algo dentro, entra; en un fichero, en «Otros ficheros» o en una carpeta vacía o sin permiso, solo selecciona (desde 2.1b `update-panel-navigation`, que quitó el botón de entrar de cada fila).
- **RF-EXP-3** Color por tipo de contenido: Sistema, Documentos, Cachés, Desarrollo, Multimedia, Aplicaciones (con leyenda). El tipo sale de reglas fijas por SO sobre la ruta, el nombre y la extensión de los ficheros grandes (`~/Library/Caches` → Cachés, `node_modules` → Desarrollo, `.mov` → Multimedia…), y una carpeta sin regla propia hereda el de la suya; la raíz de la unidad de arranque es Sistema y la de cualquier otra unidad, Documentos. Las reglas no son editables (ver 02-arquitectura §4.2).
- **RF-EXP-4** Panel lateral con la carpeta seleccionada (ruta, tamaño, % del disco, tipo) y la lista de hijos del foco ordenada por tamaño, con «Otros ficheros» entre ellos por tamaño. La lista muestra como mucho los 200 mayores y un pie con cuántos quedan y cuánto suman (desde 1.5). El icicle y la lista comparten la selección: un hijo demasiado pequeño para tener bloque se selecciona desde la lista. Fuera de la raíz, el panel tiene encima de su título un botón que dice adónde lleva («↑ Users», anunciado como «Subir a Users»; desde 2.1b). El Explorador ocupa el alto de la ventana y la lista se desplaza dentro del panel: con la ventana maximizada no hay scroll de página. Desde 3.3c `add-resizable-panel`, el panel ocupa el 25 % del ancho del Explorador, entre 360 y 720 px, y el divisor entre el icicle y el panel cambia su ancho (de 360 px hasta dejar al icicle 640 px; también con el teclado). El ancho elegido se recuerda entre arranques, y el doble clic en el divisor vuelve al automático. Si no caben los dos lado a lado, el panel va bajo el icicle.
- **RF-EXP-5** Barra de la unidad con usado / en Papelera / marcado / libre y el espacio libre resultante tras borrar lo marcado. Desde 1.4b muestra «En uso» y «Libre» con los datos de la unidad; desde 2.2 `add-deletion-cart`, «Marcado» (lo marcado sale de «En uso») y, con algo marcado, «→ hasta N GB libres al borrar lo marcado» (libre + marcado, sin contar la Papelera). Desde 2.3b `add-deletion-dialog`, «En Papelera», y con algo en la Papelera la línea pasa a «… y vaciar la Papelera», sumándola. Desde 2.5 `add-empty-trash`, «En Papelera» es el total de la Papelera de la unidad (lo que ya estaba más lo movido por Barrendero), o solo lo movido si Barrendero no la puede leer (macOS sin «Acceso total al disco»), y la barra ofrece «Vaciar Papelera…» con algo dentro o sin poder leerla.
- **RF-EXP-6** «Mostrar en Finder» / «Mostrar en el Explorador de archivos».
- **RF-EXP-7** Navegación completa con teclado (flechas por el icicle, Intro para entrar, Retroceso para subir, Espacio para marcar). El icicle es un único punto de tabulación: ←/→ hermanos de la misma fila, ↓ primer hijo, ↑ bloque de arriba (desde 1.4b, adelantado de 1.5 por decisión del usuario). La lista de hijos es otro único punto de tabulación: ↑/↓, Inicio y Fin seleccionan sin entrar, Intro entra y Retroceso sube (1.5); con el ratón, el clic en una carpeta entra (RF-EXP-2). Espacio marca o desmarca la selección en el icicle y en la lista (2.2); si no se puede marcar, se anuncia por qué.
- **RF-EXP-8** (Hito 4) Vista alternativa treemap, con un selector Icicle / Treemap que conserva foco, selección y marcadas.
- **RF-EXP-9** Menú contextual en cada bloque (y en cada fila de la lista): *Marcar para borrar*, *Mostrar en Finder / Explorador*, *Copiar ruta* y, si la IA está activada, *¿Qué es esto?*. **El menú no borra**: solo marca. Se abre con clic derecho, Mayús+F10 o la tecla de menú. Desde 1.5 tiene *Mostrar en…* y *Copiar ruta* (en «Otros ficheros» actúan sobre su carpeta; la ruta la construye el backend y, si ya no existe, se avisa); *Marcar para borrar* (o *Quitar de «Para borrar»*, con el atajo Espacio; deshabilitado con el motivo cuando no se puede marcar) desde 2.2, y *¿Qué es esto?* con 4.4.
- **RF-EXP-10** Los ficheros grandes (RF-SCN-9) se distinguen visualmente de las carpetas (icono de fichero, sin hijos). En la lista de hijos, cada carpeta lleva el icono de carpeta y cada fichero el de fichero; «Otros ficheros», ninguno (desde 2.1b).

### 4.4 `folder-deletion` — Borrado

- **RF-DEL-1** Marcar y desmarcar carpetas y ficheros grandes desde la casilla de su fila en la lista (marca sin entrar en la carpeta), desde el menú contextual del icicle y de la lista («Marcar para borrar» / «Quitar de «Para borrar»») o con Espacio. Marcar una carpeta desmarca a sus descendientes (no se cuentan dos veces); lo que está dentro de una carpeta marcada se ve marcado y no se marca ni se desmarca por separado. «Otros ficheros» no se marca: no es un elemento del disco sino la suma de los ficheros sueltos de su carpeta. Las marcadas viven en la UI mientras el análisis está abierto. El borrado **siempre** pasa por la confirmación de RF-DEL-3; no hay borrado directo desde el gráfico (desde 2.2 `add-deletion-cart`).
- **RF-DEL-2** Barra «Para borrar» al pie del Explorador, siempre visible para que la lista no cambie de tamaño (sin marcadas, «0 B» y una ayuda para marcar): el total, un chip por marcada (quitables una a una) en una línea, con «+N» para desplegar los que no caben, y «Revisar y borrar…», habilitado con algo marcado desde 2.3b `add-deletion-dialog` (abre la confirmación; ⌘⌫ en macOS y Supr en Windows hacen lo mismo). Sustituye al panel bajo la lista del diseño inicial (decisión 8 de §7).
- **RF-DEL-3** Diálogo de confirmación con la lista de rutas y la elección *Mover a la Papelera* (por defecto) o *Eliminar definitivamente*. El borrado en los dos modos existe en el backend desde 2.3a `add-folder-deletion` (`delete_nodes`, sin modo por defecto: la Papelera es la opción preseleccionada del diálogo); el diálogo, desde 2.3b `add-deletion-dialog`: título «Borrar N elementos · <total>», la ruta completa y el tamaño de cada marcada, el modo (Papelera preseleccionada) y el foco en «Cancelar»; mientras se borra muestra el avance y no se puede cerrar ni cancelar. **El modo Papelera nunca borra definitivamente**: si la unidad no tiene Papelera (o está desactivada, o el elemento no cabe), ese elemento falla sin tocarlo y el resultado ofrece «Eliminar definitivamente…», que vuelve a la confirmación solo con esos elementos y el modo definitivo elegido.
- **RF-DEL-4** Tras borrar, **restar los tamaños a todos los antepasados sin reanalizar** y animar el cambio en la vista. El árbol se actualiza en el backend desde 2.3a (la vista lleva una `generation` nueva); desde 2.3b la UI pide las vistas nuevas, anima el icicle y las barras hacia los nuevos tamaños y vuelve a leer el espacio de la unidad del sistema. Un borrado sin fallos termina con un aviso («Movido a la Papelera: 108 GB» / «Eliminado definitivamente: 108 GB · Ahora tienes 321 GB libres»). Desde 2.4 el de la Papelera ofrece *Deshacer* (RF-DEL-6) y no se cierra solo; desde 2.5, también *Vaciar Papelera…* (RF-DEL-10).
- **RF-DEL-5** Si el foco o la selección se borran, saltar al antepasado más cercano que siga existiendo (desde 2.3b; un foco dentro de un elemento borrado en parte pasa a ese elemento, cuyo contenido se ha reanalizado).
- **RF-DEL-6** Deshacer un borrado a la Papelera desde el aviso posterior. Desde 2.4 `add-undo-delete`: solo el **último** borrado a la Papelera del análisis abierto, sin fallos, desde su aviso («Deshacer»), una vez y mientras el árbol no cambie (otro borrado, cerrar el análisis o reanalizar lo impiden). Cada elemento vuelve a su ruta original y al árbol con su tamaño, sin reanalizar, y se resta de «En Papelera»; lo restaurado no vuelve a marcarse. **Nunca sobrescribe**: si algo ocupa su sitio, si ya no está en la Papelera o si su carpeta ya no existe, ese elemento se queda en la Papelera (o donde esté), intacto, y un aviso de error dice cuál y por qué; los demás vuelven igualmente. El borrado definitivo no se puede deshacer.
- **RF-DEL-7** Fallos parciales (fichero en uso, sin permiso, otro volumen montado dentro): informar de qué no se borró y recalcular solo con lo realmente borrado. Desde 2.3a, el backend da por cada elemento si se borró entero, ya no estaba, se borró en parte (con lo liberado, lo que queda, el número de errores y los 20 primeros con su ruta y su código) o no se borró, y tras un fallo **reanaliza solo lo que queda de ese elemento** para sustituirlo en el árbol. Desde 2.3b el diálogo pasa a «Borrado con fallos»: lo liberado y, por elemento, si se borró, se borró en parte (con lo que queda y los primeros errores con su ruta y su motivo, y «y N más») o no se borró (con su motivo). Lo que no se borró entero sigue marcado; lo demás sale de «Para borrar». Si el backend rechaza la petición entera, el diálogo dice «No se ha borrado nada» y por qué, y las marcas no cambian.
- **RF-DEL-8** Las carpetas protegidas no se pueden marcar (candado visible): su casilla está deshabilitada, «Marcar para borrar» aparece deshabilitado con el motivo «Protegida: no se puede borrar» y Espacio no hace nada. La UI usa la marca `protected` del backend, sin reglas propias. El candado llegó con 2.1 y el bloqueo con 2.2; la guarda del backend se llama al borrar (desde 2.3a `add-folder-deletion`).
- **RF-DEL-9** Lo movido a la Papelera se muestra como segmento **«En Papelera»** en la barra de la unidad, separado del espacio libre real, porque el sistema no lo libera hasta vaciarla. Desde 2.3a el backend lleva la cuenta por unidad mientras la app está abierta (`trashedBytes` en el informe del borrado y en el resumen del análisis, también en un análisis nuevo de la misma unidad); el segmento, desde 2.3b. Desde 2.5 el segmento es el total de la Papelera de la unidad; lo movido por Barrendero baja al deshacer, al vaciarla y si el usuario la vacía por fuera.
- **RF-DEL-10** El aviso posterior a mover a la Papelera ofrece *Deshacer* (desde 2.4, RF-DEL-6) y *Vaciar Papelera…*; la barra de la unidad también ofrece *Vaciar Papelera…* (desde 2.5 `add-empty-trash`, con algo en la Papelera o sin poder leerla). Vaciar pide confirmación («¿Vaciar la Papelera de <unidad>?», con «Movido ahora con Barrendero», «Ya estaba en la Papelera» y «Se liberarán», el tamaño total de la Papelera de esa unidad), muestra «Vaciando…» sin poder cerrarse, termina con «Papelera vaciada: <bytes> liberados · Ahora tienes <libre> libres» o con un aviso de lo que queda y por qué, y no se puede deshacer (tampoco el borrado cuyo contenido se vació). Solo se vacía la Papelera de esa unidad, nunca nada fuera de ella. Sin «Acceso total al disco» en macOS, Barrendero no la puede leer: el diálogo lo explica y ofrece *Abrir la Papelera* en Finder para vaciarla allí. Desde 4.1b, la pantalla Sugerencias muestra la Papelera de la unidad como tarjeta propia (no es una sugerencia ni se selecciona) con su tamaño y *Vaciar Papelera…*, o, sin poder leerla, con la explicación.

### 4.5 `protected-paths` — Protección

- **RF-PRT-1** Lista fija de rutas protegidas por sistema operativo, con tres formas de protección:
  - **Con todo lo que contienen**: en macOS `/System`, `/Library`, `/private`, `/usr`, `/bin`, `/sbin` y `/dev`; en Windows 11 `Windows`, `Program Files`, `Program Files (x86)` y `ProgramData` de la unidad del sistema; en cualquier unidad, las carpetas que el SO guarda en cada volumen (`.Spotlight-V100`, `.fseventsd`, `.DocumentRevisions-V100`, `.Trashes`; `System Volume Information`, `$Recycle.Bin`); y la carpeta desde la que se ejecuta Barrendero.
  - **Solo la carpeta en sí** (lo que contiene se puede borrar): la raíz de cada unidad; en macOS `/Applications`, `/Volumes`, `/Users` y cada carpeta directa de `/Users`; en Windows `Users` y cada carpeta directa suya; la carpeta personal y sus carpetas estándar (Escritorio, Documentos, Descargas, Imágenes, Música, Películas / Vídeos, Público en macOS, `~/Library` en macOS y `AppData` con `Local`, `LocalLow` y `Roaming` en Windows), también donde estén de verdad (p. ej. movidas a OneDrive); y en Windows `pagefile.sys`, `hiberfil.sys` y `swapfile.sys` de la raíz de cada unidad.
  - **Las que contienen una protegida**, porque borrarlas la borraría.

  Una ruta se reconoce aunque se escriba de otra forma: mayúsculas, separadores, `.` y `..`, tildes en NFC o NFD, el prefijo `\\?\` de Windows, el firmlink `/System/Volumes/Data` y los alias `/etc`, `/var` y `/tmp` de macOS.
- **RF-PRT-2** La comprobación se hace **en el backend** antes de cada borrado, aunque la UI ya lo impida: con la ruta tal cual, con la ruta real de su carpeta en el disco (enlaces resueltos) y, si la ruta no es un enlace, con su ruta real entera (así `C:\PROGRA~1`, el nombre corto de `Program Files`, también se rechaza). Un enlace que se va a borrar nunca se sigue: borrarlo no toca su destino. La guarda existe desde 2.1; el borrado (2.3a) la llama dos veces: al comprobar toda la petición antes de tocar nada (una protegida la rechaza entera) y otra vez justo antes de cada elemento.

### 4.6 `fs-sync` — Cambios externos

- **RF-SYN-1** Volver a analizar **a petición** una carpeta concreta del análisis abierto (desde el menú contextual y la tarjeta de selección) y ajustar sus antepasados, sin reanalizar el resto del disco. Sirve para lo que se ha cambiado fuera de la app (p. ej. `rm -rf node_modules` en la terminal). Sin vigilancia en vivo del sistema de ficheros (decisión 18 de §7).
- **RF-SYN-2** Indicar cuándo el análisis está desfasado y ofrecer reanalizar: al guardar un análisis se apunta el espacio usado que da el SO, y si al abrirlo (también un análisis guardado tras cerrar la app) el usado actual difiere más de un umbral, el Explorador avisa de cuánto ha cambiado el disco desde el análisis con «Reanalizar». Se compara el cambio del espacio usado, no el total del análisis con el del SO (instantáneas de APFS, purgable y lo que no se puede leer los separan siempre).

### 4.7 `scan-cache` — Análisis guardados

- **RF-CCH-1** Guardar el último análisis de cada unidad para abrirlo al instante, sin recorrer el disco (5 M de nodos en menos de 3 s). Se guarda al terminar cada análisis, también el parcial, y se vuelve a guardar tras cada borrado, deshacer o vaciado de la Papelera, así que al reabrirlo no aparecen carpetas ya borradas. El análisis se asocia al volumen (su UUID; el punto de montaje en las unidades de red), no al nombre ni a la letra: un disco externo montado en otro sitio encuentra su análisis. Solo en el directorio de datos de la app; nunca sale del equipo.
- **RF-CCH-2** Mostrar su antigüedad (cuándo terminó el análisis, también tras cerrar la app; borrar no la cambia) y permitir reanalizar.

### 4.8 `cleanup-suggestions` — Sugerencias

- **RF-SUG-1** Detectar con **reglas fijas** (sin IA) sitios que acumulan basura: cachés de desarrollo, `node_modules`, `DerivedData`, cachés y logs de usuario, temporales. Solo carpetas del análisis abierto que se borran con el flujo normal (decisión 19 de §7): nunca una ruta protegida (RF-PRT-1) ni una carpeta sin permiso; una regla puede exigir un fichero al lado (p. ej. `package.json`) o que no haya cambiado en N días, y eso se comprueba en el disco solo para los candidatos. Docker, simuladores, instaladores y descargas sueltas de menos de 1 GB quedan fuera por ahora. Desde 4.1c `add-suggestion-exclusions` (decisión 21): cada sugerencia dice cuántas carpetas dejó fuera su regla por no poder leerlas y cuántas por estar protegidas (con su tamaño), sin contar dos veces una carpeta que encuentran dos reglas ni contar nada en las reglas con condiciones en el disco; una regla que solo encuentra carpetas excluidas sigue apareciendo, sin nada que borrar, para decir por qué. La caché de Windows Update (`C:\Windows\SoftwareDistribution\Download`, protegida) es una regla solo informativa.
- **RF-SUG-2** Clasificar cada sugerencia como *Seguro* (se regenera solo) o *Revisar*, con explicación breve. El backend da el código de la regla; el título y la explicación están en la UI, en los dos idiomas (RNF-9). Desde 4.1b `add-suggestions-screen`: cada `id` de `rules/suggestions.toml` tiene su título y su explicación en `es` y en `en` (lo comprueba una prueba), con el número de carpetas («node_modules (23 carpetas)») y los días de antigüedad de la regla; una regla que la UI no conozca se muestra con su `id`. Desde 4.1c: la tarjeta dice lo que la regla dejó fuera («Sin contar 12 carpetas sin permiso», «Sin contar 1 carpeta protegida · 2,1 GB») y, si es por permiso, ofrece «Ver los avisos del análisis» (RF-PER-1, RF-PER-2); la de una regla sin nada que borrar no tiene casilla, no se puede seleccionar ni cuenta en el resumen.
- **RF-SUG-3** Seleccionar sugerencias y borrarlas con el mismo flujo de confirmación de RF-DEL-3. Desde 4.1b `add-suggestions-screen`, en la pantalla Sugerencias (acceso «Sugerencias · <total>» en la cabecera del Explorador): grupos «Desarrollo», «Cachés», «Sistema y apps» y «Descargas» con su total; una selección propia, independiente de «Para borrar», con las «Seguro» seleccionadas al abrir, «Solo las seguras» y «Ninguna»; un resumen con lo seleccionado y el espacio libre que habría (como la barra de la unidad) y «Revisar y borrar…» (también ⌘⌫ / Supr), que abre la confirmación con una fila por sugerencia («Borrar N sugerencias · <total>»). El resto del flujo es el de RF-DEL-3 a RF-DEL-7; el resultado con fallos lista los elementos con problemas y resume en una fila lo borrado entero. Tras borrar se vuelven a pedir las sugerencias y la selección se conserva por regla; lo marcado en «Para borrar» que estuviera dentro de lo borrado sale de la barra y lo que lo contenía se queda con su tamaño nuevo.
- **RF-SUG-4** Las reglas viven en un fichero de datos versionado, no en el código.

### 4.9 `ai-explain` — «¿Qué es esto?» (opcional)

- **RF-AI-1** Desactivado por defecto. Al activarlo se elige proveedor: API de Claude (clave del usuario) o modelo local (Ollama).
- **RF-AI-2** Para una carpeta concreta, enviar solo ruta, tamaño y una muestra de nombres y extensiones; nunca contenido de ficheros.
- **RF-AI-3** Mostrar una explicación y una recomendación. **Nunca marca ni borra nada por sí mismo.**

### 4.10 `permissions` — Permisos

- **RF-PER-1** macOS: detectar si falta «Acceso total al disco» y abrir el panel de Ajustes correspondiente. Desde 3.2 `add-permissions-onboarding`: banner en Unidades («Concede «Acceso total al disco» a Barrendero», con «Abrir Ajustes del Sistema» y «Ahora no», que lo oculta y se recuerda); al volver a la ventana se comprueba otra vez y, si sigue faltando tras abrir Ajustes, ofrece «Reabrir Barrendero» (el permiso se aplica al arrancar). En Analizando, el aviso de las carpetas protegidas por macOS ofrece «Abrir Ajustes del Sistema» mientras falte el permiso. Se comprueba leyendo carpetas que macOS oculta sin el permiso (`~/Library/Mail`, `~/Library/Safari`…); si no hay ninguna que leer, no se muestra nada.
- **RF-PER-2** Windows: ofrecer relanzar como administrador para el análisis rápido y para carpetas restringidas. Desde 3.2, solo para las carpetas restringidas (el análisis rápido llega con 4.3 `add-ntfs-fast-scan`): sin elevar, el aviso de carpetas sin permiso de Analizando y su lista ofrecen «Ejecutar como administrador», con una confirmación que avisa de que se detiene el análisis en curso y de que las unidades de red conectadas pueden no aparecer. Si se rechaza la UAC, nada cambia y se avisa. Sin banner en Unidades.

## 5. Flujos principales

```
Unidades ──Analizar──▶ Analizando ──(fin o "parciales")──▶ Explorador ⇄ Sugerencias
   │                                                        │
   └──Ver último análisis───────────────────────────────────┘
```

**Flujo de Sugerencias** (desde 4.1b): Explorador → «Sugerencias · <total>» → revisar la selección (las «Seguro» ya marcadas) → *Revisar y borrar…* → la misma confirmación, una fila por sugerencia → el resto como el flujo de borrado → «Volver al explorador».

**Flujo de borrado**: Explorador → marcar 1..n carpetas o ficheros grandes (lista, menú contextual o Espacio) → ver «libre tras borrar» → *Revisar y borrar…* → elegir Papelera / definitivo → confirmar → animación de recálculo → aviso con *Deshacer* y *Vaciar Papelera…* → (opcional) confirmar vaciado → el segmento «En Papelera» pasa a libre.

## 6. Requisitos no funcionales

| Id | Requisito |
|---|---|
| RNF-1 Rendimiento de análisis | 1 M de ficheros en SSD en < 30 s (macOS y Windows sin MFT); < 5 s con MFT |
| RNF-2 Fluidez | Navegación y animaciones del icicle a 60 fps con 2 M de nodos cargados |
| RNF-3 Memoria | < 600 MB con 5 M de nodos |
| RNF-4 Recalcular tras borrar | < 50 ms en la UI, independiente del tamaño del árbol |
| RNF-5 Seguridad | Ningún borrado sin confirmación explícita; comprobación de rutas protegidas en backend |
| RNF-6 Privacidad | Sin telemetría. Nada sale del equipo salvo con `ai-explain` activado por el usuario |
| RNF-7 Accesibilidad | Contraste AA, foco visible, todo operable por teclado, alternativa en lista al gráfico, respeta «reducir movimiento» |
| RNF-8 Plataformas | macOS 13+ (Apple Silicon e Intel), Windows 11 x64 y ARM64 |
| RNF-9 Idioma | Interfaz en español y en inglés. Al arrancar se usa el primer idioma preferido del sistema que sea español o inglés (cualquier variante regional); si no hay ninguno, inglés. Elección manual en Ajustes (3.5 `add-language-setting`) |
| RNF-10 Distribución | Instaladores construidos en local con `pnpm release` (3.1 `add-release-pipeline`): `.dmg` universal (Apple Silicon + Intel) para macOS; `.exe` (NSIS) para Windows x64, que instala para el usuario sin pedir administrador (sin `.msi` ni ARM64, decisión 14). **Sin firmar por ahora** (firma *ad hoc* en macOS): la firma con Developer ID, la notarización y la firma de Windows llegarán cuando haya cuenta de Apple Developer y certificado (decisión 14) |

## 7. Decisiones de producto (cerradas el 2026-11-24)

| # | Pregunta | Decisión | Requisitos |
|---|---|---|---|
| 1 | ¿Icicle, treemap o ambos? | Icicle en el MVP; treemap en el hito 4 como alternativa con el mismo estado | RF-EXP-1, RF-EXP-8 |
| 2 | ¿Borrar directamente desde el icicle? | Menú contextual que **marca** (más Espacio); el borrado siempre pasa por la confirmación | RF-EXP-9, RF-DEL-1 |
| 3 | ¿Cómo tratar la Papelera? | Papelera por defecto; segmento «En Papelera» en la barra y opción *Vaciar Papelera…* en el aviso | RF-DEL-9, RF-DEL-10 |
| 4 | ¿Ficheros grandes? | Ficheros ≥ 1 GB (configurable) como bloques propios marcables; el resto en «Otros ficheros» | RF-SCN-9, RF-EXP-10 |
| 5 | ¿En qué idioma arranca la app? (2026-11-25) | En el del sistema si es español o inglés; si no, en inglés. El usuario podrá cambiarlo en Ajustes | RNF-9 |
| 6 | ¿Se protegen las carpetas estándar de la carpeta personal? (2026-11-25) | Sí, pero solo la carpeta en sí: `~/Library` o `AppData\Local` no se pueden borrar enteras, su contenido (`~/Library/Caches`, `AppData\Local\Temp`) sí | RF-PRT-1 |
| 7 | ¿Se puede marcar «Otros ficheros»? (2026-11-25) | No: no es un nodo del árbol, sino la suma de los ficheros sueltos de una carpeta. Su fila no tiene casilla y el menú explica por qué | RF-DEL-1 |
| 8 | ¿Dónde va «Para borrar»? (2026-11-25) | En una barra al pie del Explorador, a todo el ancho y siempre visible (vacía, con una ayuda para marcar), en lugar del panel bajo la lista, que le quitaba alto a la lista; así la lista no cambia de tamaño al marcar | RF-DEL-2 |
| 9 | ¿Dónde se ve un borrado con fallos? (2026-11-26) | En el mismo diálogo, que pasa a mostrar el resultado; un borrado sin fallos se cierra con un aviso. Sustituye al toast de error con «Ver detalles» del diseño inicial | RF-DEL-7 |
| 10 | ¿Qué queda marcado tras borrar? (2026-11-26) | Solo lo que no se borró entero, para reintentarlo; lo borrado, lo borrado en parte y lo que ya no estaba sale de «Para borrar» | RF-DEL-2, RF-DEL-7 |
| 11 | ¿Qué hacer con lo que no cabe en la Papelera? (2026-11-26) | El resultado ofrece «Eliminar definitivamente…», que vuelve a la confirmación solo con eso y el modo definitivo elegido; nunca se elimina sin esa segunda confirmación | RF-DEL-3 |
| 12 | ¿Cómo vaciar la Papelera en macOS sin «Acceso total al disco»? (2026-11-26) | No se vacía desde Barrendero: el diálogo lo explica y ofrece «Abrir la Papelera» en Finder. Se descartó AppleScript a Finder (`empty trash`): vacía las papeleras de todas las unidades y pide permiso de Automatización | RF-DEL-10 |
| 13 | ¿Qué se guarda de cada unidad? (2026-11-26) | El último análisis, también el parcial (marcado como parcial); se vuelve a guardar tras cada borrado, deshacer o vaciado para que reabrirlo no muestre lo ya borrado; y se reconoce la unidad por el UUID de su volumen, no por el punto de montaje | RF-CCH-1, RF-DRV-5 |
| 14 | ¿Cómo se distribuye la app? (2026-11-26) | Instaladores construidos **en local** en cada máquina con `pnpm release` (no en GitHub Actions: el repositorio es privado y los minutos de macOS cuestan 10×), **sin firmar** (no hay cuenta de Apple Developer ni certificado de Windows) y **sin actualizaciones automáticas**: comprobarlas sería una llamada de red que RNF-6 no permite, y las Releases de un repositorio privado no se descargan sin token. En Windows, solo el `.exe` x64: no se necesitan el `.msi` (instalación para todo el equipo, con administrador) ni ARM64, aunque RNF-8 lo nombre (decisiones del usuario). Firma, notarización y actualizaciones quedan para un change posterior | RNF-6, RNF-8, RNF-10 |
| 15 | ¿Dónde se piden los permisos? (2026-11-26) | En macOS, un banner en Unidades que se puede cerrar con «Ahora no» y se recuerda entre arranques, y la acción en el aviso de Analizando. En Windows, sin banner: «Ejecutar como administrador» solo aparece cuando hay carpetas sin permiso. La pantalla «Primer arranque» queda fuera por ahora | RF-PER-1, RF-PER-2 |
| 16 | ¿Cómo se vuelven a ver los avisos del análisis? (2026-11-26) | Desde el Explorador: si el análisis tiene carpetas sin permiso, la cabecera muestra «N carpetas sin acceso», que abre los avisos por motivo, la lista y lo que no se recorre. Sin carpetas sin permiso no se muestra nada. No se recupera la pantalla Analizando entera (cifras, velocidad, tiempo, «Lo más grande»), ni se guarda la duración del análisis | RF-SCN-7, RF-PER-1, RF-PER-2 |
| 17 | ¿Cómo se amplía el panel derecho del Explorador en una pantalla grande? (2026-11-27) | Las dos cosas: crece solo (25 % del ancho, entre 360 y 720 px; a 1440 px sigue en 360) y se puede arrastrar el divisor entre el icicle y el panel cuando caben lado a lado. Se recuerda la **proporción** del ancho elegido (no los px), para que un cambio de monitor conserve el reparto. El doble clic o Inicio en el divisor vuelven al automático. El divisor no se ve en reposo: solo el cursor y una línea `accent` con el puntero encima, arrastrando o con el foco | RF-EXP-4, RNF-7 |
| 18 | ¿Se vigilan los cambios externos en vivo? (2026-11-27) | No. Barrendero se usa por sesiones (analizar, limpiar, cerrar), así que vigilar solo con la app abierta no cubre el desfase que importa (el de los días entre un análisis guardado y el siguiente uso), y borrar con datos viejos ya es seguro (`changed`, `gone`, guarda de protegidas). A cambio de un watcher por SO, con el ruido de la unidad de arranque, la batería y volver a guardar el análisis, se ofrece **volver a analizar una carpeta a petición** y **avisar del desfase comparando el espacio usado** al guardar y al abrir. La vigilancia en vivo queda descartada; 3.4 pasa de `add-fs-sync` a `add-folder-rescan` y va detrás de 4.1 `add-cleanup-suggestions`, que aporta más | RF-SYN-1, RF-SYN-2 |
| 19 | ¿Qué sugieren las sugerencias de limpieza? (2026-11-27) | Solo carpetas del análisis que se borran con el flujo de borrado normal (`delete_nodes`, con su confirmación y su guarda). Docker y los simuladores de iOS necesitan sus herramientas (`docker image prune`, `xcrun simctl delete`) y quedan para un change posterior; la caché de Windows Update está en `C:\Windows`, protegida (desde 4.1c se informa de ella sin poder borrarla, decisión 21); la Papelera se muestra con su propio flujo, «Vaciar Papelera…»; los instaladores y descargas sueltas de menos de 1 GB no son nodos del árbol. Las condiciones que el árbol no sabe (un fichero al lado, la antigüedad) se comprueban en el disco solo para los candidatos, con un tiempo límite, y lo que no se puede comprobar no se sugiere. 4.1 se divide en el motor (4.1a) y la pantalla (4.1b) | RF-SUG-1, RF-SUG-2, RF-SUG-3 |
| 20 | ¿Cómo se borra desde Sugerencias? (2026-11-27) | Con una selección propia, independiente de «Para borrar»; las «Seguro» vienen seleccionadas y las «Revisar», no. El botón es «Revisar y borrar…» (no «Mover a la Papelera»): abre la misma confirmación, con una fila por sugerencia y no por nodo, porque una sugerencia puede tener miles; el resultado con fallos sigue siendo por elemento | RF-SUG-3, RF-DEL-3 |
| 21 | ¿Qué dicen las sugerencias de lo que no pueden sugerir? (2026-11-27) | Cada sugerencia dice lo que su regla dejó fuera por estar protegido o sin permiso (no lo que no pasa una condición en el disco, ni lo que no se ve dentro de una carpeta sin permiso), en vez de un aviso general en la pantalla. Una regla que solo encuentra carpetas excluidas aparece como tarjeta sin casilla que dice por qué; no se puede seleccionar ni cuenta en el resumen. Para los permisos, «Ver los avisos del análisis» abre el diálogo de avisos del Explorador, con «Abrir Ajustes del Sistema» o «Ejecutar como administrador». Una carpeta protegida y sin permiso cuenta como protegida. La caché de Windows Update vuelve como regla solo informativa (matiza la decisión 19): siempre sin casilla, con su tamaño y la explicación de que Windows la vacía solo. 4.1c `add-suggestion-exclusions` | RF-SUG-1, RF-SUG-2, RF-PRT-1, RF-PER-1, RF-PER-2 |

No quedan preguntas abiertas.
