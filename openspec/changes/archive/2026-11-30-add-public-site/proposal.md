# Proposal: add-public-site

Hito 3 · Robustez y distribución, change **3.13** de `docs/03-planificacion.md`, decidido por el usuario el 2026-11-29. Depende de 3.10 `prepare-public-release` (licencia GPL-3.0-only, README de repo público, árbol de demostración `?tree=demo`) y de 3.11 `add-third-party-notices` (versión 0.9.0 y nombres de los adjuntos de la Release), los dos archivados. Va **en paralelo** con 3.12 `prepare-v1`: la web tiene sentido desde la 0.9.0 y no depende de los criterios de la 1.0. Cubre en parte lo que 3.7 `add-signed-updates` daba por pendiente («un sitio público donde publicar»).

## Why

El repo va a hacerse público (decisión del usuario) y la primera Release, la 0.9.0, saldrá como *pre-release*. Hoy la única presentación de Barrendero es el README, que se lee como documentación y no destaca la app. Falta una página pública y moderna que explique en segundos qué es Barrendero, enseñe cómo se ve, lleve a la descarga e informe con honestidad de lo importante: que borra ficheros, que no está firmado y qué hace con tus datos.

Además, el enlace «Descargar» del README (`/releases/latest`) dará 404 mientras solo haya *pre-releases*, porque GitHub no las cuenta como «latest».

## What Changes

- **Nuevo `site/`**: una app SvelteKit estática aparte de `ui/`, como paquete del workspace de pnpm, que se publica en GitHub Pages (`https://jmlopezdona.github.io/barrendero/`):
  - **en español y en inglés**: `/es/` y `/en/`, con `/` eligiendo según el idioma del navegador (inglés si no es ninguno de los dos) y un selector ES | EN que se recuerda;
  - **contenido**:
    - portada con el lema, los botones de descarga y la captura del Explorador (treemap);
    - funciones;
    - secciones con capturas: treemap e icicle, borrado seguro, sugerencias y Claude;
    - el aviso de que borra ficheros;
    - instalación sin firmar (Gatekeeper y SmartScreen), requisitos y sumas SHA-256;
    - privacidad;
    - pie con la licencia GPL-3.0, el código en GitHub, `SECURITY.md`, los avisos de terceros e «Invitar a un café»;
    - «Invitar a un café» (Ko-fi) bien visible: un enlace discreto bajo las descargas del inicio y un bloque propio tras las descargas del final (petición del usuario al revisar la web);
  - **identidad visual de la app**: colores, tipografía, radios y movimiento salen de `ui/src/lib/design/tokens.json` (los dos temas, siguiendo la apariencia del sistema), con el logo de `src-tauri/icons/source.svg` y los iconos de Lucide.
- **Descargas**:
  - un botón por SO que lleva al instalador de la Release más reciente publicada en GitHub, contando las *pre-releases* (con la versión y «beta» si lo es);
  - **desactivado** («Próximamente») mientras no haya ninguna Release con ese instalador;
  - se decide **al compilar la web**, consultando la API de GitHub, así que el navegador del visitante no llama a GitHub.
- **Privacidad de la web**: sin analítica, cookies ni peticiones a terceros, con las fuentes alojadas en la propia web. Solo se guarda en el navegador el idioma elegido.
- **Capturas repetibles**: `pnpm site:shots` las genera desde el backend simulado con el árbol de datos inventados (`?tree=demo`), en tema oscuro y claro, y se versionan en `site/static/shots/`.
- **Publicación con un workflow** (decisión del usuario): `.github/workflows/site.yml` compila la web y la despliega en Pages. Se lanza:
  - al hacer push a `main` de lo que la afecta;
  - al publicar, cambiar o borrar una Release;
  - a mano.

  Es el **primer workflow activo** del repo. Solo ejecuta las pruebas unitarias de la web y despliega; la CI de la app sigue desactivada.
- **Comandos**: `pnpm site:dev`, `site:build` y `site:shots`. `pnpm lint`, `pnpm test` y `pnpm test:e2e` incluyen la web.
- **README**: el enlace a la web, y «Descargar» e «Instalar» apuntando a `/releases` en lugar de a `/releases/latest`.

## Capabilities

### New Capabilities

- `public-site`: la web pública de Barrendero, lo que ve y puede hacer quien la visita:
  - idiomas;
  - contenido obligatorio y avisos honestos;
  - estado de las descargas según las Releases;
  - privacidad;
  - accesibilidad y temas.

  Es una capacidad nueva, fuera de la lista del contexto, porque no es comportamiento de la app de escritorio. Tiene sus propios usuarios (quien todavía no la ha instalado) y requisitos que se pueden comprobar.

### Modified Capabilities

Ninguna. La app no cambia.

## Fuera de alcance

- **Demo en vivo** de la app con el backend simulado (`/demo/`): será otro change, después de este (decisión del usuario).
- **Cambiar la visibilidad del repo a público**, elegir «GitHub Actions» como origen de Pages y poner la web como *homepage* del repo: lo hace el usuario en GitHub y queda como lista de comprobación en `tasks.md`.
- **Publicar la Release 0.9.0**: sigue el proceso de «Publicar una versión» de `docs/05-desarrollo.md`. La web la detecta sola cuando se publica.
- **Dominio propio**, analítica de visitas, blog, notas de versión en la web y buscador.
- **Comprobar actualizaciones desde la app** y firma: 3.7 `add-signed-updates`.
- Reactivar la CI de la app.

## Impact

- **Código nuevo**:
  - `site/`: app SvelteKit con `adapter-static`, textos en `site/src/lib/i18n/{es,en}.ts`, lógica pura de las descargas con sus pruebas y pruebas Playwright propias;
  - `site/scripts/`: consulta de las Releases y capturas;
  - `.github/workflows/site.yml`.
- **Ficheros modificados**:
  - `pnpm-workspace.yaml`, `package.json` (scripts) y `pnpm-lock.yaml`;
  - `README.md`, `AGENTS.md`;
  - `openspec/config.yaml` (la capacidad `public-site` en el contexto);
  - `ui/fixtures/ai/demo.json` y su selección en `ui/src/lib/ipc/mock-ai.ts`: el informe de «¿Qué es esto?» del árbol `demo`, solo para las capturas (sin cambios en la app).
- **Dependencias** (solo de `site/`, no entran en la app):
  - las mismas versiones de Svelte, SvelteKit, Vite, Vitest, Playwright, prettier, eslint y svelte-check que `ui/`;
  - `@fontsource-variable/inter` y `jetbrains-mono`;
  - `@lucide/svelte`.
- **GitHub**: Pages con origen «GitHub Actions» y permisos `pages: write` e `id-token: write` solo en ese workflow.
- **Docs**:
  - `01-funcional.md`: §4.12 `public-site` con `RF-WEB-*` y una decisión nueva en §7; además, se corrige la decisión 14, que decía que el repo es privado;
  - `02-arquitectura.md`: §3 y §8;
  - `03-planificacion.md`: la fila 3.13, el grafo y el registro;
  - `04-diseno-ui.md`: los tokens en la web;
  - `05-desarrollo.md`: comandos y publicación de la web.
