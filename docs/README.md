# Documentación de Barrendero

| Documento | Contenido |
|---|---|
| [01-funcional.md](01-funcional.md) | Visión, capacidades, requisitos `RF-*` / `RNF-*`, flujos y decisiones de producto |
| [02-arquitectura.md](02-arquitectura.md) | Stack (Tauri 2 + Rust + Svelte), módulos, modelo de datos, IPC, pruebas y distribución |
| [03-planificacion.md](03-planificacion.md) | Flujo de trabajo con OpenSpec, hitos y changes ordenados con sus dependencias |
| [04-diseno-ui.md](04-diseno-ui.md) | Sistema de diseño (tokens, componentes, accesibilidad) y estrategia de maquetación |
| [05-desarrollo.md](05-desarrollo.md) | Requisitos de desarrollo, comandos, backend simulado y publicar una versión |
| [design-hifi/](design-hifi/README.md) | **Referencia vigente**: diseño de alta fidelidad validado (pantallas, estados del Explorador, sistema de diseño) |

Canvas: [«Barrendero — UI/UX»](https://claude.ai/artifact/X3ppyBxynjZQefJi9DgsVQ) · instantánea en [design-hifi/](design-hifi/README.md).

Trazabilidad: requisito `RF-*` (01) → change de OpenSpec (03) → spec en `openspec/specs/<capacidad>/` → mesa del canvas (04).
