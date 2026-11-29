# Security policy · Política de seguridad

[English](#english) · [Español](#español)

## English

Barrendero deletes files on the user's disk, so security reports are taken seriously.

### Supported versions

Only the latest release published in [Releases](https://github.com/jmlopezdona/barrendero/releases) gets fixes.

### Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting instead: go to the [Security tab](https://github.com/jmlopezdona/barrendero/security) and click **Report a vulnerability**. Include the version, the operating system (macOS or Windows 11), the steps to reproduce it and what you expected to happen.

Issues that are especially relevant for this app:

- Deleting a protected path (system folders, the drive's root, the home folder and its standard folders…) or getting past the backend check that refuses them.
- Deleting anything outside what the user confirmed: through symbolic links, junctions, mount points, another volume, or by swapping folders while a deletion runs.
- Permanently deleting something when the user chose the Trash.
- The optional AI feature («What is this?», «Analyze the drive with Claude») doing anything other than reading the summary it is given, or a folder name managing to change what the app does.
- Anything leaving the computer without the user turning on the AI feature (Barrendero has no telemetry).

### What to expect

Barrendero is a personal project maintained in spare time. Reports are answered as soon as possible, and fixes are released as a new version with a note in its release.

## Español

Barrendero borra ficheros del disco del usuario, así que los avisos de seguridad se toman en serio.

### Versiones atendidas

Solo recibe correcciones la última versión publicada en [Releases](https://github.com/jmlopezdona/barrendero/releases).

### Avisar de una vulnerabilidad

Por favor, **no abras un *issue* público**. Usa el aviso privado de GitHub: ve a la [pestaña Security](https://github.com/jmlopezdona/barrendero/security) y pulsa **Report a vulnerability**. Indica la versión, el sistema (macOS o Windows 11), los pasos para reproducirlo y qué esperabas que pasara.

Lo especialmente relevante en esta app:

- Borrar una ruta protegida (carpetas del sistema, la raíz de la unidad, la carpeta personal y sus carpetas estándar…) o saltarse la comprobación del backend que las rechaza.
- Borrar algo fuera de lo que el usuario confirmó: a través de enlaces simbólicos, *junctions*, puntos de montaje, otro volumen o cambiando carpetas mientras se borra.
- Borrar definitivamente algo cuando el usuario eligió la Papelera.
- Que la IA opcional («¿Qué es esto?», «Analizar la unidad con Claude») haga algo más que leer el resumen que se le da, o que el nombre de una carpeta consiga cambiar lo que hace la app.
- Que algo salga del equipo sin que el usuario active la IA (Barrendero no tiene telemetría).

### Qué esperar

Barrendero es un proyecto personal que se mantiene en el tiempo libre. Los avisos se contestan lo antes posible y las correcciones salen en una versión nueva, con una nota en su *release*.
