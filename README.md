# Barrendero 🧹

App de escritorio para **macOS** y **Windows 11** que muestra, de arriba abajo, **qué carpetas ocupan el espacio de cada unidad** y permite borrarlas desde la propia vista. Al borrar, los tamaños del resto de carpetas y el espacio libre se recalculan al instante, sin volver a analizar el disco.

![Explorador de Barrendero](docs/design-hifi/03-explorador.png)

## Qué hace

- **Unidades**: espacio usado y libre de cada disco al momento, con aviso cuando queda poco.
- **Análisis rápido**: recorre la unidad en paralelo con progreso real, cuenta el tamaño en disco y no duplica hardlinks ni volúmenes.
- **Explorador en icicle**: cada fila es un nivel de carpetas y el ancho de cada bloque es su tamaño. Clic para entrar, clic arriba para subir. Los ficheros de 1 GB o más tienen bloque propio.
- **Borrado seguro**: marcas lo que quieres borrar (lista, clic derecho o Espacio), ves cuánto liberarías y confirmas. Por defecto va a la Papelera, con *Deshacer* y *Vaciar Papelera…*. Las carpetas del sistema están protegidas.
- **Sugerencias de limpieza**: detecta con reglas fijas los sitios que suelen acumular basura (`DerivedData`, `node_modules`, Docker, cachés, instaladores…).
- **Sin telemetría.** Nada sale del equipo. La explicación de carpetas con IA será opcional y estará desactivada por defecto.

## Estado

🚧 **En diseño, sin código todavía.**

| Fase | Estado |
|---|---|
| Requisitos, arquitectura y planificación | ✅ [docs/](docs/README.md) |
| Diseño de alta fidelidad del flujo principal y sistema de diseño | ✅ [docs/design-hifi/](docs/design-hifi/README.md) |
| OpenSpec configurado | ✅ [openspec/](openspec/config.yaml) |
| Hito 0 · Esqueleto del proyecto | ⏳ Siguiente |
| Hito 1 · MVP de solo lectura | — |
| Hito 2 · Borrado seguro (v0.1) | — |

Plan completo en [docs/03-planificacion.md](docs/03-planificacion.md).

## Stack

- [Tauri 2](https://tauri.app): un solo código para macOS y Windows, binario de ~10 MB.
- **Rust** para el núcleo (análisis del disco, árbol en memoria, borrado, reglas).
- **Svelte 5 + TypeScript + Vite** para la interfaz. El icicle se dibuja en Canvas 2D.

Detalles en [docs/02-arquitectura.md](docs/02-arquitectura.md).

## Estructura del repositorio

```
barrendero/
├── crates/
│   ├── barrendero-core/   # lógica en Rust puro (sin Tauri)
│   └── barrendero-cli/    # CLI de depuración y benchmarks
├── src-tauri/             # app Tauri: comandos, permisos, empaquetado
├── ui/                    # interfaz Svelte
├── rules/                 # reglas de sugerencias (TOML)
├── docs/                  # requisitos, arquitectura, planificación, diseño
└── openspec/              # specs y changes (desarrollo guiado por specs)
```

> Hoy solo existen `docs/` y `openspec/`; el resto lo crea el primer change (`setup-project-skeleton`).

## Desarrollo

### Requisitos previos

- [Rust](https://rustup.rs) estable
- [Node.js](https://nodejs.org) 22+ y pnpm
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) (`openspec` CLI)
- macOS: Xcode Command Line Tools · Windows: [requisitos de Tauri](https://tauri.app/start/prerequisites/) (WebView2, Build Tools de Visual Studio)

### Cómo se trabaja

Cada funcionalidad es un **change de OpenSpec**: propuesta → specs → diseño → tareas → implementación → archivo. Los changes están ordenados en [docs/03-planificacion.md](docs/03-planificacion.md) y cada uno deja la app funcionando y la documentación de `docs/` al día.

```bash
openspec list            # changes en curso
openspec view            # panel interactivo
```

Los comandos para arrancar la app, ejecutar las pruebas y generar instaladores se añadirán aquí con el change `setup-project-skeleton`.

### Para agentes de IA

Las instrucciones para agentes que desarrollan el proyecto están en [AGENTS.md](AGENTS.md).

## Documentación

| Documento | Contenido |
|---|---|
| [01-funcional.md](docs/01-funcional.md) | Qué hace la app: requisitos y decisiones de producto |
| [02-arquitectura.md](docs/02-arquitectura.md) | Cómo está construida |
| [03-planificacion.md](docs/03-planificacion.md) | En qué orden se construye |
| [04-diseno-ui.md](docs/04-diseno-ui.md) | Sistema de diseño y estrategia de maquetación |
| [design-hifi/](docs/design-hifi/README.md) | Diseño validado, pantalla a pantalla |
