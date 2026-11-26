# Proposal

## Why

Barrendero ya cumple el MVP de solo lectura (hito 1) y el borrado seguro (hito 2), pero solo se puede usar compilándolo con `pnpm tauri dev`. Hace falta poder generar instaladores que cualquiera (empezando por el propio usuario en sus dos máquinas) instale y abra sin herramientas de desarrollo, de forma repetible y con una versión identificable (RNF-8, RNF-10).

**Hito 3 · change 3.1** de `docs/03-planificacion.md`. Depende de 0.1 `setup-project-skeleton` (archivado); en la práctica empaqueta todo lo hecho hasta 3.3 `add-scan-cache`. No bloquea a ningún otro change.

## What Changes

Decisiones del usuario (2026-11-26) que acotan el change: **sin firma** en macOS ni en Windows (no hay cuenta de Apple Developer ni certificado), **construcción en local** en cada máquina (no en GitHub Actions) y **sin actualizaciones automáticas**.

- **Versión única**: la del workspace de Cargo (`[workspace.package] version`) es la de la app, la CLI, el instalador y `ui/package.json`; una prueba falla si no coinciden. La primera versión publicable pasa a ser **0.1.0** (hoy 0.0.1).
- **Metadatos del paquete** en `src-tauri/tauri.conf.json`: editor, copyright, categoría, descripciones, versión mínima de macOS (13.0), objetivos de empaquetado explícitos en lugar de `"all"`, e instalador de Windows en español y en inglés.
- **Script `pnpm release`** (Node, multiplataforma) que, desde un árbol limpio:
  - comprueba los requisitos (árbol de git limpio, versión válida, targets de Rust instalados, sin `VITE_BACKEND` en el entorno para que la app instalada no use el backend simulado);
  - en macOS construye el `.app` y el `.dmg` **universales** (Apple Silicon + Intel) con firma *ad hoc*;
  - en Windows construye el `.exe` (NSIS) para **x64**, que instala para el usuario sin pedir administrador. Sin `.msi` ni ARM64: no se necesitan (decisiones del usuario durante la implementación, 2026-11-26);
  - deja los instaladores con nombre normalizado (`Barrendero_<versión>_<so>_<arquitectura>.<ext>`) y un `SHA256SUMS.txt` en `dist/release/<versión>/` (ignorada por git).
- **Lógica del script probada**: el plan de compilación por SO y arquitectura, los nombres y las sumas son funciones puras con pruebas (`node --test`), dentro de `pnpm test`.
- **Documentación de instalación** para el usuario: cómo abrir la app sin firmar en macOS (Gatekeeper: «Abrir igualmente» en Ajustes del Sistema) y en Windows (SmartScreen: «Más información → Ejecutar de todas formas»), y cómo publicar a mano una versión en GitHub Releases con `gh`.
- **RNF-10 se ajusta**: instaladores sin firmar mientras no haya cuenta de Apple Developer ni certificado de Windows; firma y notarización quedan como trabajo futuro.

## Capabilities

### New Capabilities

Ninguna. Es un change de infraestructura sin comportamiento de producto observable dentro de la app, así que declara `skip_specs: true` (como 0.1 `setup-project-skeleton`), y se archiva con `--skip-specs`.

### Modified Capabilities

Ninguna.

## Fuera de alcance

- **Firma y notarización** (Developer ID, `notarytool`, Authenticode / Azure Trusted Signing): sin cuenta ni certificado. El diseño deja indicado dónde se activarían.
- **Actualizaciones automáticas** (`tauri-plugin-updater`): chocan con RNF-6 (nada sale del equipo) y el repositorio es privado, así que GitHub Releases no se puede descargar sin token. Necesitan una decisión de producto, un sitio en Ajustes y un lugar público de publicación; queda para un change posterior.
- **Workflow de release en GitHub Actions**: la construcción es local por decisión del usuario; `ci.yml` sigue desactivada y sin cambios.
- **Publicar automáticamente** en GitHub Releases: se documenta el comando `gh release create`, pero el script no publica nada.
- Mac App Store, Microsoft Store, `.pkg`, `.msix`, Homebrew o winget.
- `.msi` (WiX, instalación para todo el equipo con administrador) e instalador para Windows ARM64: no se necesitan (decisiones del usuario durante la implementación).
- Probar en un Mac Intel: no hay máquina; el `.dmg` universal se construye y se comprueba que contiene las dos arquitecturas.

## Impact

- **Código**: `scripts/release/` (script y su lógica pura con pruebas), `package.json` (scripts `release` y pruebas del script dentro de `pnpm test`), `src-tauri/tauri.conf.json` (metadatos y objetivos del paquete), `Cargo.toml` y `ui/package.json` (versión 0.1.0), prueba de coherencia de versiones, `.gitignore` (`dist/`).
- **Dependencias**: ninguna nueva de Rust ni de npm (el script usa solo la biblioteca estándar de Node). Herramientas: targets `aarch64-apple-darwin` y `x86_64-apple-darwin` en el Mac; en Windows, nada nuevo (NSIS lo descarga la CLI de Tauri).
- **Documentos**: `docs/01-funcional.md` (RNF-10 y una decisión en §7), `docs/02-arquitectura.md` (§8), `docs/03-planificacion.md` (fila 3.1 y un change futuro para firma y actualizaciones), `README.md` y `AGENTS.md` (comando `pnpm release` e instalación).
