<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Icono de Barrendero">
</p>

<h1 align="center">Barrendero</h1>

<p align="center">
  Descubre qué se come el espacio de tu disco y límpialo sin miedo.<br>
  App de escritorio para <b>macOS</b> y <b>Windows 11</b>.
</p>

<p align="center">
  <a href="https://jmlopezdona.github.io/barrendero/"><b>Web</b></a> ·
  <a href="https://github.com/jmlopezdona/barrendero/releases"><b>Descargar</b></a> ·
  <a href="#instalar">Instalar</a> ·
  <a href="docs/05-desarrollo.md">Desarrollo</a> ·
  <a href="LICENSE">Licencia GPL-3.0</a> ·
  <a href="#invitar-a-un-café">Invitar a un café</a>
</p>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/explorer-light.png">
  <img src="docs/images/explorer-dark.png" alt="El Explorador de Barrendero: el disco como un treemap de carpetas coloreadas por tipo, con la lista de lo que hay dentro y la barra «Para borrar»">
</picture>

Barrendero analiza una unidad y muestra **qué carpetas ocupan el espacio**, como un treemap o un icicle. Marcas lo que sobra, ves cuánto liberarías y lo borras desde la propia vista. Los tamaños y el espacio libre se recalculan al momento, sin volver a analizar el disco.

> [!WARNING]
> Barrendero **borra ficheros de tu disco**. Por defecto los mueve a la Papelera (con *Deshacer*), protege las carpetas del sistema y pide confirmación antes de cada borrado, pero el borrado definitivo no se puede deshacer. Revisa lo que marcas: se distribuye **sin ninguna garantía** (ver [Licencia](#licencia)).

## Qué hace

- **Unidades**: el espacio usado y libre de cada disco, con aviso cuando queda poco. Los análisis se guardan y se abren al instante.
- **Análisis rápido**: recorre la unidad en paralelo, con progreso real y las carpetas más grandes en vivo. Cuenta el tamaño en disco sin duplicar hardlinks ni volúmenes.
- **Explorador**: el disco como un **treemap** o un **icicle**, coloreado por tipo (sistema, documentos, cachés, desarrollo, multimedia, aplicaciones), con la lista de lo que hay dentro de cada carpeta. Se usa con el ratón o con el teclado.
- **Borrado seguro**: marcas carpetas o ficheros grandes y confirmas. Por defecto van a la Papelera, con *Deshacer* y *Vaciar Papelera…*. Las carpetas del sistema y tu carpeta personal están protegidas, y el backend lo vuelve a comprobar antes de cada borrado.
- **Sugerencias de limpieza**: reglas fijas para lo que suele acumular basura, como `DerivedData`, `node_modules`, cachés de desarrollo, cachés de usuario, logs y temporales.
- **IA opcional**: «¿Qué es esto?» explica una carpeta y «Analizar la unidad con Claude» busca lo que las reglas no cubren. Usa tu propio [Claude Code](https://claude.com/claude-code) y solo si lo activas en Ajustes. Nunca marca ni borra nada por su cuenta.
- **Español e inglés**, y **tema claro u oscuro**: sigue al sistema o se elige en Ajustes.

**Privacidad:** sin telemetría ni cuentas. Nada sale del equipo, salvo la consulta a Claude cuando activas la IA, que envía nombres y tamaños de carpetas, nunca el contenido de los ficheros.

## Instalar

Descarga el instalador de la última versión en [Releases](https://github.com/jmlopezdona/barrendero/releases) (la primera de la lista; mientras sea una beta, GitHub la marca como *pre-release*) o desde la [web de Barrendero](https://jmlopezdona.github.io/barrendero/): `Barrendero_<versión>_macos_universal.dmg` o `Barrendero_<versión>_windows_x64-setup.exe`. Las sumas SHA-256 están en `SHA256SUMS-macos.txt` y `SHA256SUMS-windows.txt`. Los instaladores **todavía no están firmados**, así que el sistema avisa la primera vez:

- **macOS 13 o posterior** (Apple Silicon o Intel):
  1. Abre el `.dmg` y arrastra Barrendero a Aplicaciones.
  2. Al abrir la app, macOS dice que no puede comprobar si tiene software malicioso: pulsa *Aceptar*.
  3. Ve a *Ajustes del Sistema › Privacidad y seguridad* y, abajo, pulsa *Abrir igualmente* junto a «Se ha bloqueado Barrendero».

  Para analizar todo el disco, concede «Acceso total al disco» cuando la app te lo proponga.
- **Windows 11** (x64): el `.exe` instala solo para tu usuario, sin pedir administrador. Si SmartScreen dice «Windows protegió su PC», pulsa *Más información › Ejecutar de todas formas*.

Para comprobar la descarga: `shasum -a 256 -c SHA256SUMS-macos.txt` en macOS, o `Get-FileHash <fichero>` en PowerShell comparado con `SHA256SUMS-windows.txt`. La app no se actualiza sola: para una versión nueva, instala el nuevo instalador encima.

## Estado

Versión **0.9** (beta): análisis, Explorador, borrado seguro con Papelera y *Deshacer*, análisis guardados, sugerencias e IA opcional, en macOS y Windows 11. La planificación completa está en [docs/03-planificacion.md](docs/03-planificacion.md).

## Contribuir

- **Fallos e ideas**: en [Issues](https://github.com/jmlopezdona/barrendero/issues).
- **Vulnerabilidades**: nunca en un *issue* público; sigue [SECURITY.md](SECURITY.md).
- **Desarrollo**: Tauri 2, con el núcleo en Rust y la interfaz en Svelte 5. Requisitos, comandos y cómo publicar una versión, en [docs/05-desarrollo.md](docs/05-desarrollo.md). Cada cambio es un change de [OpenSpec](https://github.com/Fission-AI/OpenSpec) y pasa las pruebas en macOS y en Windows 11.
- **Agentes de IA**: sus instrucciones están en [AGENTS.md](AGENTS.md).

```bash
pnpm install && pnpm dev   # la interfaz en el navegador con un backend simulado → http://localhost:5173
pnpm tauri dev             # la app de escritorio
```

## Documentación

| Documento | Contenido |
|---|---|
| [01-funcional.md](docs/01-funcional.md) | Qué hace la app: requisitos y decisiones de producto |
| [02-arquitectura.md](docs/02-arquitectura.md) | Cómo está construida |
| [03-planificacion.md](docs/03-planificacion.md) | En qué orden se construye |
| [04-diseno-ui.md](docs/04-diseno-ui.md) | Sistema de diseño y estrategia de maquetación |
| [05-desarrollo.md](docs/05-desarrollo.md) | Compilar, probar y publicar |
| [design-hifi/](docs/design-hifi/README.md) | Diseño validado, pantalla a pantalla |

## Invitar a un café

Si Barrendero te resulta útil o te gusta el proyecto, puedes [invitarme a un café en Ko-fi](https://ko-fi.com/jmlopezdona). Es un proyecto personal: el café se agradece, pero no compromete soporte ni nuevas funciones.

## Licencia

Copyright © 2026 Jose Manuel Lopez Doña.

Barrendero es software libre: puedes redistribuirlo y modificarlo bajo los términos de la [Licencia Pública General de GNU, versión 3](LICENSE) (`GPL-3.0-only`). Se distribuye con la esperanza de que sea útil, pero **sin ninguna garantía**, ni siquiera la implícita de comerciabilidad o idoneidad para un propósito particular.

Los componentes de terceros que incluye la app, con sus licencias, están en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), que también va dentro de los instaladores.
