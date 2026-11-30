# Tasks

## 1. Paquete `site/`

- [x] 1.1 Crear `site/` como paquete del workspace (D1):
  - `pnpm-workspace.yaml`;
  - `site/package.json` con `license: GPL-3.0-only` y las mismas versiones que `ui/` de Svelte, SvelteKit, `adapter-static`, Vite, Vitest, Playwright, prettier, eslint y svelte-check, más las dos fuentes `@fontsource-variable/*` y `@lucide/svelte`;
  - `site/vite.config.ts` con `adapter-static` (todo prerenderizado, `trailingSlash: 'always'`, `fallback: '404.html'`), `paths.base` desde `BASE_PATH` y `server.fs.allow` para `../ui/src/lib/design`;
  - `csr = false` en el layout;
  - `.gitignore` con `build/`, `.svelte-kit/` y `src/lib/generated/`;
  - prettier y eslint como en `ui/`.

  Verificar con `pnpm install` y `pnpm --filter site build`, que genera `site/build/index.html` sin ningún `.js` de framework.
- [x] 1.2 Scripts en el `package.json` raíz:
  - `site:dev`, `site:build` y `site:shots`;
  - `lint:site` (prettier, eslint y svelte-check de `site/`), dentro de `lint`;
  - `test:site` (Vitest), dentro de `test`;
  - `pnpm --filter site test:e2e` dentro de `test:e2e`.

  Añadir `/site` a los `directories` de npm en `.github/dependabot.yml`. Verificar con `pnpm lint` y `pnpm test` en verde, con la web vacía.

## 2. Diseño e idioma

- [x] 2.1 `site/src/app.css`: importa `tokens.css` de `ui/` por ruta relativa y las fuentes. `site/src/lib/site.css`: las variables `--site-*` apoyadas en `--bz-*` y los estilos base (foco visible, `prefers-reduced-motion`) (D2). Añadir `no-hardcoded-colors.test.ts`. Verificar con `pnpm --filter site test`: pasa, y falla si se añade un `#fff` a un `.svelte`.
- [x] 2.2 Diccionarios `site/src/lib/i18n/es.ts` (tipo `Messages`) y `en.ts`, con el tono y el glosario de `docs/04-diseno-ui.md` §2.9 (D3), y la prueba de claves iguales y sin textos vacíos. Verificar con `svelte-check` (falla si se quita una clave de `en.ts`) y `pnpm --filter site test`.
- [x] 2.3 `site/src/lib/language.ts` con `pickLanguage(languages, saved)` y sus pruebas: `es-MX`, `es-419`, `de-DE` y luego `es`, solo `de-DE`, elección guardada y valor guardado desconocido (D4). Después:
  - raíz `/` con el script en línea generado desde `pickLanguage`, `<noscript>` con los dos enlaces y `hreflang`;
  - `es/` y `en/`, con el mismo componente `Landing.svelte` (design D1);
  - selector ES | EN que lleva a la misma sección y guarda la elección.

  Verificar con `pnpm --filter site test` y abriendo `pnpm site:dev` con el navegador en los dos idiomas.

## 3. Descargas

- [x] 3.1 `site/src/lib/downloads.ts` con `pickDownloads(releases)` y respuestas de la API guardadas en `site/fixtures/releases/`: `none.json`, `beta.json` (0.9.0 *pre-release* con los dos adjuntos), `draft-newer.json`, `mac-only.json` y `other-assets.json` (D5). Verificar con `pnpm --filter site test` cubriendo cada escenario de «Descarga de la última versión publicada» y «Descarga no disponible».
- [x] 3.2 `site/scripts/releases.mjs`, que se ejecuta antes de `vite build`:
  - API de GitHub con `GITHUB_TOKEN` opcional;
  - `SITE_RELEASES=<fichero>` para usar una respuesta guardada;
  - en local, si la API falla, aviso por consola y botones desactivados;
  - con `SITE_RELEASES_STRICT=1`, cualquier fallo rompe la compilación;
  - escribe `src/lib/generated/releases.json`.

  Verificar con:
  - `SITE_RELEASES=fixtures/releases/beta.json pnpm site:build`: botones activos;
  - lo mismo con `none.json`: desactivados;
  - con el repo todavía privado y sin `SITE_RELEASES`: aviso y desactivados;
  - con `SITE_RELEASES_STRICT=1` y una URL que falle: error.
- [x] 3.3 Componente de descargas:
  - botón activo con versión e insignia «beta»;
  - `<span aria-disabled="true">` con «Próximamente» fuera del tabulador;
  - «Todas las versiones»;
  - `data-os` desde el script en línea, con `order` y variante principal en CSS (D6).

  Verificar en `pnpm site:dev` con las dos respuestas guardadas y cambiando el `userAgent` en las herramientas del navegador.

## 4. Capturas

- [x] 4.1 Comprobar si los fixtures de IA del mock casan con `?tree=demo`. Si no, añadir fixtures de IA de demostración con datos inventados que el mock use con ese árbol, con su prueba de Vitest en `ui/`. Comprobar también que el fixture `?drives=windows` no lleva datos personales (D8). Verificar con `pnpm test:ui` y abriendo `pnpm dev` en `/scan/%2F?scan=instant&tree=demo&aiOn&aiDelay=0` → «¿Qué es esto?» sobre una carpeta del árbol `demo`.
- [x] 4.2 `site/scripts/shots.mjs` (`pnpm site:shots`):
  - compila y sirve `ui/` en un puerto libre;
  - captura `explorer`, `icicle`, `delete`, `suggestions`, `ai` y `drives` en oscuro y en claro, en `es` y en `en`, a 1440 × 900 y 2×;
  - genera `og-es.png` y `og-en.png` (1200 × 630) en `site/static/shots/`.

  Verificar ejecutándolo dos veces (la segunda no cambia nada que no deba), revisando a ojo que todas usan el árbol `demo` y que no aparece ningún dato real, y versionar las capturas.

## 5. Página

- [x] 5.1 Portada (`Landing.svelte`):
  - cabecera con logo (`src-tauri/icons/source.svg`), navegación, selector de idioma y GitHub;
  - *hero* con el lema, las descargas y la captura del Explorador en un marco de ventana en CSS (`<picture>` claro u oscuro, con `width`/`height`);
  - funciones con iconos de Lucide.

  Verificar en `pnpm site:dev`, en los dos temas y a 375, 768 y 1440 px de ancho.
- [x] 5.2 Secciones:
  - Explorador (treemap e icicle), borrado seguro (con el aviso de que borra ficheros), sugerencias e IA opcional, todas con su captura;
  - instalación por SO (Gatekeeper, SmartScreen, requisitos, sumas SHA-256);
  - privacidad (de la app y de la propia web);
  - pie con GPL-3.0, código, `SECURITY.md`, `THIRD-PARTY-NOTICES.md`, Ko-fi y «Créditos» (Inter y JetBrains Mono con OFL-1.1, Lucide con ISC).

  Textos fieles a la app y al README (RF-WEB-2, RF-WEB-3). Verificar leyendo la página entera en los dos idiomas frente a `specs/public-site/spec.md`.
- [x] 5.3 Metadatos:
  - `<title>`, `description`, `canonical`, `hreflang`;
  - Open Graph y Twitter con `og-<idioma>.png`;
  - favicon desde el logo;
  - página `404` en los dos idiomas.

  Animaciones de entrada con `animation-timeline: view()` dentro de `@supports` y `prefers-reduced-motion: no-preference` (D10). Verificar con `pnpm site:build` y `vite preview` con `BASE_PATH=/barrendero`: los enlaces, las imágenes y la 404 funcionan bajo esa base.

## 6. Pruebas de extremo a extremo

- [x] 6.1 `site/playwright.config.ts` con dos compilaciones (`SITE_RELEASES` `none.json` y `beta.json`) servidas en puertos fijos, y `site/e2e/site.test.ts` con:
  - raíz con `locale` `es-MX`, `de-DE` y elección guardada;
  - `lang` y textos en inglés;
  - el selector a la misma sección;
  - botones activos con «0.9.0» y «beta», y desactivados sin `href` ni foco;
  - `data-os` con `userAgent` de Windows y de Linux;
  - sin peticiones a otros dominios ni cookies;
  - `reducedMotion: 'reduce'`;
  - recorrido con Tab (D9).

  Verificar con `pnpm --filter site test:e2e`.
- [x] 6.2 Capturas de referencia de la portada en oscuro y en claro (`-darwin`), con `toHaveScreenshot`. Verificar con `pnpm test:e2e` en verde dos veces seguidas.

## 7. Publicación

- [x] 7.1 `.github/workflows/site.yml` (D7):
  - disparadores `push` (con `paths`), `release` (`published`, `edited`, `deleted`, `unpublished`) y `workflow_dispatch`;
  - `concurrency` `pages`;
  - trabajos `build` (instalar, `configure-pages` con `BASE_PATH`, `pnpm --filter site test`, `site:build` con `GITHUB_TOKEN` y `SITE_RELEASES_STRICT=1`, `upload-pages-artifact`) y `deploy` (`deploy-pages`, entorno `github-pages`, `pages: write` e `id-token: write`);
  - *actions* fijadas por SHA resueltos con `gh api`, con la versión en un comentario.

  Verificar con el prettier de `ui/` sobre `.github/` y con `actionlint`, si está disponible.
- [x] 7.2 `README.md`: enlace a la web arriba; «Descargar» e «Instalar» apuntan a `/releases` y ya no a `/releases/latest`. Verificar que no queda ningún `releases/latest` (`git grep`).

## 8. Documentación

- [x] 8.1 `docs/01-funcional.md`:
  - §4.12 `public-site` — Web pública, con RF-WEB-1..6 coherentes con la spec;
  - §7, decisión 27 (web pública, workflow de Pages como única automatización activa, descargas decididas al compilar);
  - decisión 14 corregida: el repositorio ya no es privado.

  Verificar que cada `Requirement` de la spec cita un RF-WEB que existe.
- [x] 8.2 `docs/02-arquitectura.md`: §3, `site/` en la estructura; §8, la web, `site.yml`, el estado de las descargas, `BASE_PATH` y `pnpm site:shots`.
- [x] 8.3 `docs/03-planificacion.md`: la fila 3.13 `add-public-site` en el hito 3 (depende de 3.10 y 3.11, en paralelo con 3.12); el nodo en el grafo; en 3.7, que el sitio público ya existe.
- [x] 8.4 `docs/04-diseno-ui.md` §2.1: nota sobre la web pública (importa `tokens.css`, valores `--site-*` solo en `site/src/lib/site.css`, sin colores propios). Sin cambios en el canvas ni en `docs/design-hifi/`.
- [x] 8.5 `docs/05-desarrollo.md`: `site/` en la estructura, comandos `site:*`, `SITE_RELEASES`, la web en «Publicar una versión» y `site.yml` como único workflow activo.
- [x] 8.6 `AGENTS.md`:
  - comandos `site:*`;
  - el punto de «CI desactivada» con la excepción de `site.yml`;
  - la regla de actualizar los textos de `site/` y ejecutar `pnpm site:shots` cuando un change cambie lo que la web enseña o cuenta.

  Añadir `public-site` a la lista de capacidades del contexto de `openspec/config.yaml`. Verificar que los comandos documentados funcionan tal como están escritos.

## 8b. Ajustes tras revisar la web publicada

- [x] 8b.1 «Invitar a un café» visible: enlace bajo las descargas del inicio y bloque propio al final, con su prueba e2e.
- [x] 8b.2 Lema en español «Descubre qué se come el espacio de tu disco y límpialo sin miedo.» (web y README) y entradilla sin repetirlo.
- [x] 8b.3 El selector de idioma lleva a la sección visible, no al `#ancla` de la dirección (`sectionInView`, con pruebas unitarias y e2e).
- [x] 8b.4 Interruptor de tema claro/oscuro (design D11): `toggleTheme` con pruebas, script en línea, botón en la cabecera, capturas por tema, spec, RF-WEB-5 y 6 y pruebas e2e.

- [x] 8b.5 Una Release no podía desplegar desde su etiqueta (protección del entorno `github-pages`): `site.yml` relanza el despliegue sobre `main` con un trabajo `release`. No se puede comprobar con la 0.9.0: GitHub ejecuta los eventos de Release con el `site.yml` de la etiqueta, anterior al arreglo (editarla volvió a fallar igual). La web de la 0.9.0 se desplegó lanzando el workflow a mano; queda por comprobar con la próxima Release.

## 9. Integración y comprobación

- [x] 9.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan.
- [x] 9.2 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `05-desarrollo`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizarlo.
- [ ] 9.3 Comprobación manual en macOS (Safari y Chrome), con `pnpm site:build` y `vite preview` con `BASE_PATH=/barrendero` y `SITE_RELEASES` `beta.json`:
  - en claro y en oscuro;
  - raíz con el sistema en español y en inglés;
  - botón de macOS destacado;
  - VoiceOver lee el botón desactivado como no disponible (con `none.json`);
  - «Reducir movimiento» quita las animaciones;
  - a 375 px de ancho.
- [ ] 9.4 Comprobación manual en Windows 11 (el PC con Windows):
  - hecho (2026-11-30, en `5caa224`): `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan (409 pruebas de la app y 23 de la web), con las capturas de referencia `-win32` de la web generadas y revisadas;
  - pendiente: en Edge, botón de Windows destacado, los dos temas según el modo de aplicaciones, y Narrador en los botones de descarga.
- [x] 9.5 Ejecutar `openspec validate add-public-site --strict` y verificar que pasa.

## Workflow follow-up

- El usuario hace público el repo y elige «GitHub Actions» como origen en *Settings › Pages*.
- Lanzar `site.yml` a mano y comprobar `https://jmlopezdona.github.io/barrendero/`: botones en «Próximamente», sin errores en la consola y sin peticiones externas.
- Al publicar la 0.9.0, comprobar que el workflow se lanza solo y que los botones pasan a activos con «0.9.0 beta».
- Poner la web como *homepage* del repo (`gh repo edit --homepage https://jmlopezdona.github.io/barrendero/`), cosa que hace el usuario.
- Archivar con `/openspec-archive-change add-public-site` cuando se cumpla la definición de terminado, y marcar 3.13 en `docs/03-planificacion.md`.
