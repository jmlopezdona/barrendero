# Design: add-public-site

## Context

Motivación y alcance en `proposal.md`. Requisitos en `specs/public-site/spec.md`. Lo que ya existe y condiciona el enfoque:

- **Workspace**: `pnpm-workspace.yaml` solo tiene `ui`. `ui/` es SvelteKit 3:
  - la configuración de Kit va en `vite.config.ts`, con `adapter-static` y `fallback: 'index.html'`;
  - imports con `#lib/…` y con extensión;
  - Svelte 5, Vite 8, Vitest 5, Playwright 1.65, prettier, eslint y svelte-check.
- **Tokens**: `ui/src/lib/design/tokens.css` es generado, con variables `--bz-*`. Ya sigue al sistema: tema oscuro en `:root` y claro con `@media (prefers-color-scheme: light)`, salvo que `data-theme` diga otra cosa. Los tamaños tipográficos son de interfaz de escritorio: no hay tamaños de titular para una portada.
- **Logo**: `src-tauri/icons/source.svg` es el icono de la app, un cuadrado ámbar con la escoba en trazo. Los iconos de la app son de `@lucide/svelte`.
- **Datos para capturas**: el árbol `ui/fixtures/trees/demo.json` (`?tree=demo`, usuaria `lucia`, 737 GB) es de datos inventados y es el de las capturas del README (`docs/images/explorer-{dark,light}.png`, hechas a mano en 3.10). Los árboles `macos` y `windows` y los fixtures de IA (`ui/fixtures/ai/*.json`) son sintéticos pero llevan `jomalopez` (se mantienen por decisión del usuario en 3.10, D7), así que no sirven para capturas públicas.
- **Release**: los adjuntos se llaman `Barrendero_<versión>_macos_universal.dmg` y `Barrendero_<versión>_windows_x64-setup.exe`. La 0.9.x se publica con `--prerelease` (3.11). GitHub excluye las *pre-releases* de `/releases/latest`, tanto en la web como en la API.
- **CI**: `.github/workflows/ci.yml` solo con `workflow_dispatch`, *actions* fijadas por SHA con la versión en un comentario (3.10, D6). Dependabot vigila `/` y `/ui` en npm.
- El repo todavía es **privado**: Pages y la API anónima de Releases solo funcionarán cuando el usuario lo haga público.

## Goals / Non-Goals

**Goals:**

- Una web rápida y sin JavaScript de framework, que se construye entera al compilar (todas las páginas prerenderizadas) y se publica sola.
- Que se vea como la app: mismos colores, mismas fuentes y mismos temas, desde la misma fuente de tokens, sin copiar valores.
- Que el estado de las descargas sea exacto y no dependa de que el visitante pueda llamar a la API de GitHub.
- Capturas que se regeneran con un comando, con datos inventados.

**Non-Goals:**

- Compartir componentes Svelte con `ui/`: la web tiene su propia maquetación de portada. Solo comparte tokens y fuentes.
- Un sistema de contenidos (Markdown, CMS): los textos están en dos diccionarios tipados, como en la app.
- La demo en vivo (siguiente change). La estructura no debe impedirla: `/demo/` quedará libre.

## Decisions

### D1 · `site/`, un paquete SvelteKit aparte en el workspace

`site/` entra en `pnpm-workspace.yaml` con su propio `package.json`. Usa las mismas versiones que `ui/`, para que pnpm no duplique dependencias y Dependabot las suba a la vez, y su configuración de Kit va en `site/vite.config.ts`, como en `ui/`.

- **`adapter-static`** con todas las rutas prerenderizadas, `trailingSlash: 'always'` (Pages sirve `/es/index.html` en `/es/`) y `fallback: '404.html'` para una página de error en los dos idiomas.
- **Sin JavaScript de framework**: `export const csr = false` en el layout. Las páginas son HTML y CSS. Lo poco que necesita el navegador va en un script en línea pequeño y sin dependencias:
  - elegir idioma en la raíz y recordar el del selector;
  - marcar el SO del visitante.

  Así no se envía el *runtime* de Svelte, la web carga al instante y no hay JavaScript de terceros que declarar.
- **Rutas**:
  - `src/routes/+page.svelte`: la raíz, que redirige según el idioma (D4);
  - `src/routes/es/+page.svelte` y `src/routes/en/+page.svelte`: la portada, el mismo componente `src/lib/Landing.svelte` con su `lang`. Al implementar se vio que en SvelteKit 3 los *matchers* de parámetros son esquemas (`StandardSchemaV1`). Dos rutas fijas son más simples que `[lang=lang]` con `entries` y dan las mismas páginas.

  `/demo/` queda libre para el siguiente change.

*Alternativas:*
- **Astro o HTML a mano**: añaden otra herramienta o renuncian a `svelte-check` y a los diccionarios tipados. SvelteKit ya está en el repo y el usuario lo eligió.
- **Páginas dentro de `ui/`**: mezclarían la web con lo que se empaqueta en la app. Afectaría a `THIRD-PARTY-NOTICES` (el plugin `bundledPackages` lee la compilación de `ui/`) y a las pruebas de `no-literal-text` y `no-hardcoded-values`.

### D2 · Tokens de la app, más valores propios de la web en un solo sitio

- **Tokens de la app**: `site/src/app.css` importa `../../ui/src/lib/design/tokens.css` por ruta relativa, así que la web cambia de color en cuanto cambian los tokens, sin copiarlos. `server.fs.allow` incluye `../ui/src/lib/design`. Los dos temas funcionan sin más, porque `tokens.css` ya sigue `prefers-color-scheme`.
- **Fuentes**: `@fontsource-variable/inter` y `jetbrains-mono` como dependencias de `site/` (las mismas de la app), servidas desde la propia web (RF-WEB-5).
- **Valores propios de la portada**: `site/src/lib/site.css` define variables `--site-*` en un único sitio. Son los tamaños de titular con `clamp()`, el ancho máximo del contenido, el espaciado entre secciones y la sombra de las capturas. Cada una se apoya en `--bz-*` cuando puede, por ejemplo `--site-section-gap: calc(var(--bz-space-48) * 2)`.
- **Sin colores escritos a mano**: una prueba de Vitest (`site/src/lib/no-hardcoded-colors.test.ts`) recorre `site/src` y falla con cualquier `#rrggbb`, `rgb(`, `hsl(` u `oklch(` fuera de `site.css`. En `site.css`, los colores tienen que ser `var(--bz-*)` o `color-mix()` sobre ellos.

*Alternativa:* añadir un grupo `site.*` a `tokens.json`. Se descarta porque metería en el catálogo y en `design-coverage.test.ts` de la app valores que la app no usa.

### D3 · Textos en dos diccionarios tipados

- `site/src/lib/i18n/es.ts` define el tipo `Messages`, y `en.ts` lo cumple: si falta una clave, `svelte-check` falla, como en la app (RNF-9).
- Las páginas leen los textos del diccionario de su `lang`, nunca escritos a mano. Se incluyen el `alt` de las capturas, los `aria-label` y los textos de `<title>`, `description` y Open Graph.
- **Tono y glosario**: los de `docs/04-diseno-ui.md` §2.9. Tú en español, imperativo en inglés, mayúscula solo en la primera palabra y «…» / “…”. Los nombres de pantallas y botones de la app («Revisar y borrar…», «Vaciar Papelera…») se escriben exactamente como en la app.
- **Base del contenido**: «Qué hace», «Privacidad» e «Instalar» del README, reescritos para una portada (frases más cortas, un titular por sección).
- Una prueba de Vitest comprueba que `es` y `en` tienen las mismas claves y que ningún texto está vacío.

### D4 · Idioma: raíz que redirige y selector que se recuerda

La raíz `/` es un HTML mínimo con:
- un script en línea que lee `localStorage['barrendero.site.language']`; si no hay nada, recorre `navigator.languages` y se queda con el primero que empiece por `es` o `en` (inglés si no hay ninguno). Después hace `location.replace` a `es/` o `en/`;
- `<noscript>` con enlaces a los dos idiomas;
- `<link rel="alternate" hreflang>` a los dos idiomas y `x-default` a la raíz.

El selector ES | EN de cada página es un enlace normal a la misma sección del otro idioma (mismo `#ancla`) con `data-lang`. El script en línea guarda la elección al hacer clic, y sin JavaScript el enlace funciona igual, solo que sin recordarla. La regla para elegir el idioma (`pickLanguage(languages, saved)`) es una función pura en `site/src/lib/language.ts`, probada con Vitest. El script en línea es esa misma función serializada en la compilación (`pickLanguage.toString()`), para que no haya dos copias.

### D5 · Descargas decididas al compilar

**Datos**: `site/scripts/releases.mjs` se ejecuta antes de `vite build`:
- pide `GET /repos/jmlopezdona/barrendero/releases?per_page=20`, con `GITHUB_TOKEN` si está definido (en el workflow) y anónimo si no;
- escribe `site/src/lib/generated/releases.json`, que está en `.gitignore`.

**Lógica pura** (`site/src/lib/downloads.ts`, `pickDownloads(releases)`, probada con Vitest a partir de respuestas de la API guardadas en `site/fixtures/releases/`):
- descarta los borradores;
- se queda con la Release de `published_at` más reciente, sea o no *pre-release*;
- de sus adjuntos, toma el que termina en `_macos_universal.dmg` y el que termina en `_windows_x64-setup.exe`;
- devuelve la versión (el `tag_name` sin la `v`), si es *pre-release*, la URL de la Release y, por SO, el `browser_download_url` o `null`.

**Botones**:
- con URL: un enlace normal, con «Descargar para macOS», la versión y la insignia «beta» si es *pre-release*;
- sin URL: un `<span>` con `aria-disabled="true"` y «Próximamente», fuera del orden de tabulación;
- debajo, siempre, «Todas las versiones» a `/releases`.

**Errores**:
- En **local**, si la API falla (sin red o con el repo todavía privado), se avisa por consola y se generan los dos botones desactivados.
- En el **workflow**, con `SITE_RELEASES_STRICT=1`, cualquier fallo de la API rompe la compilación. Así nunca se despliega una web con los botones desactivados por un fallo pasajero, y queda la versión anterior publicada.
- **Pruebas**: `SITE_RELEASES=<fichero>` usa una respuesta guardada en lugar de la API.

**Estar al día**: el workflow se lanza con los eventos de Release (D7).

*Alternativa:* pedir las Releases desde el navegador del visitante. Se descarta porque cada visita haría una petición a `api.github.com` (contra RF-WEB-5) y la API anónima tiene un límite de 60 peticiones por hora e IP.

### D6 · Destacar el SO del visitante sin JavaScript de framework

El script en línea pone `data-os="mac"` o `data-os="windows"` en `<html>`, a partir de `navigator.userAgentData?.platform` o, si no lo hay, de `navigator.userAgent`. El CSS usa `order` y la variante principal o secundaria del botón según `data-os`. Sin el atributo, los dos botones tienen el mismo peso. Un iPad que se anuncia como Mac recibe el botón de macOS destacado: se acepta, porque el de Windows sigue visible.

### D7 · Workflow de Pages

`.github/workflows/site.yml`:

**Disparadores**:
- `push` a `main` con `paths`: `site/**`, `ui/src/lib/design/tokens.css`, `src-tauri/icons/source.svg`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` y el propio workflow;
- `release` con `types: [published, edited, deleted, unpublished]` (`published` también salta con las *pre-releases*, y `edited` cubre pasar de *pre-release* a estable);
- `workflow_dispatch`.

**Configuración**:
- `concurrency: { group: pages, cancel-in-progress: false }`;
- permisos `contents: read` en el workflow y `pages: write` e `id-token: write` solo en el trabajo de despliegue.

**Trabajo `build`** (`ubuntu-latest`, gratis en un repo público):
1. `checkout`, `pnpm/action-setup` y `setup-node` 22 con caché;
2. `pnpm install --frozen-lockfile --filter ./site...`;
3. `actions/configure-pages`, cuyo `base_path` va en `BASE_PATH`;
4. `pnpm --filter site test` (Vitest: descargas, idioma, diccionarios y colores);
5. `pnpm site:build` con `GITHUB_TOKEN` y `SITE_RELEASES_STRICT=1`;
6. `actions/upload-pages-artifact` con `site/build`.

**Trabajo `deploy`**: `actions/deploy-pages` en el entorno `github-pages`.

Todas las *actions* van fijadas por SHA con la versión en un comentario, como en `ci.yml`, resueltas al implementar con `gh api`. Dependabot ya vigila `github-actions` y se le añade `/site` en npm.

**Base de las rutas**: `paths.base` sale de `process.env.BASE_PATH` (vacío en local, `/barrendero` en Pages), y los enlaces internos usan `base`.

*Al publicar la 0.9.0* se vio que el entorno `github-pages` rechaza desplegar desde la etiqueta del evento `release` («Tag "v0.9.0" is not allowed to deploy»): solo acepta `main`. Por eso, con un evento de Release, un trabajo `release` relanza el mismo workflow sobre `main` (`gh workflow run site.yml --ref main`, con `actions: write`; un `workflow_dispatch` iniciado con `GITHUB_TOKEN` sí se ejecuta), y `build` y `deploy` solo corren en los demás eventos. Ojo: un evento de Release usa el `site.yml` de su etiqueta, así que esto vale desde la primera etiqueta posterior al arreglo (la `v0.9.0` es anterior: su web se desplegó a mano). Se descarta permitir etiquetas en el entorno: desplegaría la web tal como estaba en la etiqueta, no la de `main`.

Es el **primer workflow activo** del repo, y no contradice la decisión de la CI. No prueba la app ni construye instaladores: compila una web estática en Linux. Se registra como decisión nueva en `docs/01-funcional.md` §7, y la decisión 14 se corrige (ya no es cierto que «el repositorio es privado»).

*Alternativa:* un script local que publique en `gh-pages`. Se descarta porque no se actualizaría solo al publicar una Release (RF-WEB-4).

### D8 · Capturas con `pnpm site:shots`

`site/scripts/shots.mjs` usa Playwright (dependencia de desarrollo de `site/`, la misma versión que `ui/`):
1. compila y sirve `ui/` con `vite preview` en un puerto libre;
2. captura cada estado a 1440 × 900 con `deviceScaleFactor: 2`, en `colorScheme` `dark` y `light` y con `?lang=es` y `?lang=en`;
3. guarda PNG en `site/static/shots/<nombre>-<tema>-<idioma>.png`, versionados.

**Estados**, todos sobre `?tree=demo` y `&aiDelay=0` donde haga falta:
- `explorer`: treemap, con una carpeta seleccionada;
- `icicle`;
- `delete`: con varias marcadas y el diálogo «Revisar y borrar…» abierto;
- `suggestions`;
- `ai`: informe de «¿Qué es esto?» de una carpeta del árbol `demo`;
- `drives`: Unidades.

**Datos de demostración para la IA**: los fixtures de IA de `macos` llevan `jomalopez` y rutas de ese árbol. Si no casan con `demo`, se añaden fixtures de IA de demostración que el mock usa con `?tree=demo`, con la misma forma y datos inventados. Solo se cambian los fixtures y su selección en el mock, no el comportamiento de la app, y una prueba de Vitest del mock lo cubre.

**Imagen para redes**: `og-es.png` y `og-en.png` de 1200 × 630, del Explorador en oscuro, una por idioma (al implementar: la captura lleva textos de la app, así que va en el idioma de la página).

**Marco**: las capturas son solo el contenido de la ventana. La web les pone un marco de ventana en CSS: barra con los tres círculos de macOS en la portada y, en la captura de Unidades en Windows (`?drives=windows`), la barra de Windows. Solo si su fixture de unidades no lleva datos personales; si los lleva, solo se usa la de macOS.

En la web se usan con `<picture>`: `media="(prefers-color-scheme: light)"` para la clara, la oscura por defecto, y `width`/`height` para que no salte la maquetación.

Las capturas no se regeneran en el workflow: dependen de las fuentes del equipo y se revisan a ojo antes de confirmarlas, como las de `docs/design-hifi/`.

### D9 · Pruebas

- **Vitest** (`pnpm --filter site test`, dentro de `pnpm test`):
  - `pickDownloads` con los casos de la spec: beta publicada, borrador más reciente, sin Releases, solo `.dmg` y adjuntos con otros nombres;
  - `pickLanguage`: `es-MX`, `es-419`, `de-DE` y luego `es`, solo `de-DE` y elección guardada;
  - las mismas claves en `es` y `en`;
  - colores (D2).
- **Playwright** (`site/playwright.config.ts`, dentro de `pnpm test:e2e`): dos compilaciones servidas como en GitHub Pages, bajo `/barrendero` y con `404.html` para lo demás, por un servidor estático mínimo (`site/e2e/serve.mjs`), cada una con su `SITE_RELEASES`: `none.json` (sin Releases) y `beta.json` (0.9.0 *pre-release* con los dos adjuntos). Se comprueba:
  - la raíz con `locale` `es-MX`, `de-DE` y una elección guardada;
  - `lang` del documento y textos en inglés;
  - el selector;
  - los botones activos con versión y «beta», o desactivados sin enlace y fuera del tabulador;
  - `data-os` con un `userAgent` de Windows y otro de Linux;
  - que no hay peticiones a otros dominios ni cookies (`page.on('request')`, `context.cookies()`);
  - `reducedMotion: 'reduce'` sin animaciones;
  - el recorrido con Tab.

  Más dos capturas de referencia de la portada, en oscuro y en claro, por plataforma (`-darwin`, `-win32`), como en `ui/`.
- **Lint**: `pnpm lint:site` (prettier, eslint y svelte-check de `site/`) dentro de `pnpm lint`. Al implementar, la regla `svelte/no-navigation-without-resolve` se aplica sin los enlaces (`ignoreLinks`): sin enrutador en el cliente, los enlaces internos se construyen con `resolve()` o `asset()` y los demás van a GitHub.

*Al implementar*: `vite preview` de SvelteKit sirve la última compilación desde `.svelte-kit/output`, así que no puede servir dos compilaciones a la vez; de ahí `serve.mjs`. Las etiquetas `<script>` en línea se componen en `inline.ts` (`rootScriptTag`, `pageScriptTag`), no en los `.svelte`.

### D10 · Animación moderna sin JavaScript

La entrada de cada sección y de las capturas usa animaciones CSS ligadas al desplazamiento (`animation-timeline: view()`), dentro de `@supports (animation-timeline: view())` y `@media (prefers-reduced-motion: no-preference)`. Las duraciones y curvas salen de `--bz-motion-*`. Donde no hay soporte, o con «reducir movimiento», todo aparece sin animar (RF-WEB-6).

La portada:
- fondo con un degradado suave a partir de los colores por tipo de la leyenda (`--bz-kind-*`), que recuerda al treemap;
- titular grande y los botones de descarga;
- la captura del Explorador con el marco de ventana y una ligera inclinación en perspectiva, que desaparece con «reducir movimiento».

### D11 · Interruptor de tema (añadido al revisar la web publicada)

El usuario pidió poder cambiar de tema sin tocar el sistema ni el navegador. Un botón junto al selector de idioma (sol en oscuro, luna en claro) pasa al otro tema:
- pone `data-theme` en `<html>`, que `tokens.css` ya entiende (la app lo usa para «Ajustes › Apariencia»);
- se recuerda en `localStorage['barrendero.site.theme']`, y el script en línea lo aplica en el `<head>` antes de pintar, así que no hay destello;
- si el tema elegido es el del sistema, se olvida la elección y la web vuelve a seguir al sistema (`toggleTheme`, función pura probada y serializada como las demás);
- su nombre accesible dice lo que hará («Cambiar al tema claro»), y sin JavaScript no se muestra (`data-js`).

Las capturas dejan de ser un `<picture>` con `prefers-color-scheme`, que no puede seguir a `data-theme`: son dos `<img>` diferidas por estado, y el CSS muestra la del tema en pantalla (la oculta no se descarga). Se descarta un selector de tres estados (sistema, claro, oscuro), como el de la app: para una web basta con dos, y volver al del sistema ya devuelve el control al sistema.

Al revisar la web también se vio que el selector de idioma reutilizaba el `#ancla` de la dirección, que se queda viejo en cuanto se desplaza la página (llevaba siempre a «Privacidad» tras pulsarla en el menú): ahora lleva a la sección visible (`sectionInView`, la del tercio superior de la ventana).

## Risks / Trade-offs

- **[El repo sigue privado al terminar]** → la web se compila y se prueba en local con `SITE_RELEASES`. El workflow fallará en `configure-pages` o en la API hasta que el usuario lo haga público y elija «GitHub Actions» en Pages. Queda en la lista de comprobación de `tasks.md`.
- **[El workflow falla por la API de GitHub y la web no se actualiza]** → con `SITE_RELEASES_STRICT=1` se queda la versión anterior publicada, nunca una con botones desactivados por error, y se puede relanzar a mano.
- **[Las capturas se quedan viejas cuando cambia la app]** → `pnpm site:shots` las regenera, y `AGENTS.md` añade la regla: un change que cambie lo que la web enseña o cuenta (funciones, instalación, privacidad) actualiza los textos de `site/` y vuelve a ejecutar las capturas afectadas.
- **[Peso del repo con 24 PNG a 2×]** → unos 5–8 MB. Si molesta, se pasa a WebP en `shots.mjs` sin cambiar nada más.
- **[`animation-timeline` no está en todos los navegadores]** → es mejora progresiva: sin soporte, la web se ve igual, pero sin animación.
- **[Importar `tokens.css` de `ui/` por ruta relativa acopla los dos paquetes]** → es justo lo que se busca, una sola fuente. El workflow se lanza también cuando cambia `tokens.css`.
- **[Licencias de lo que sirve la web]** → con `csr = false` no se envía JavaScript de terceros. Las fuentes (OFL-1.1) y los iconos de Lucide (ISC), en línea como SVG, se reconocen en «Créditos» del pie, con enlace a sus licencias.

## Migration Plan

1. Implementar y probar en local: `pnpm site:dev`, y `pnpm site:build` con `SITE_RELEASES`.
2. El usuario hace público el repo y, en *Settings › Pages*, elige «GitHub Actions» como origen.
3. Lanzar el workflow a mano: primer despliegue con los botones en «Próximamente».
4. Al publicar la 0.9.0 (proceso de `docs/05-desarrollo.md`), el evento `release` vuelve a desplegar con los botones activos.
5. Poner la web como *homepage* del repo (`gh repo edit --homepage`, lo hace el usuario).

**Marcha atrás**: desactivar Pages en GitHub o borrar `site.yml`. La app no se ve afectada.

## Impacto en docs/

- **`docs/01-funcional.md`**:
  - §4.12 `public-site` — Web pública, con RF-WEB-1 (idiomas), RF-WEB-2 (contenido), RF-WEB-3 (avisos honestos e IA), RF-WEB-4 (descargas), RF-WEB-5 (privacidad de la web) y RF-WEB-6 (accesibilidad y tema);
  - §7, decisión 27: la web pública, con el workflow de Pages como única automatización activa y las descargas decididas al compilar;
  - la decisión 14, corregida: el repositorio ya no es privado; los instaladores se siguen construyendo en local.
- **`docs/02-arquitectura.md`**:
  - §3 (estructura del repositorio): `site/`;
  - §8 (construcción y distribución): la web, `site.yml`, cómo se decide el estado de las descargas, la base `/barrendero` y las capturas.
- **`docs/03-planificacion.md`**:
  - la fila 3.13 `add-public-site` en el hito 3, con sus dependencias (3.10, 3.11) y en paralelo con 3.12;
  - el grafo de dependencias;
  - en 3.7, que el sitio público ya existe;
  - al archivar, marcarla y apuntarlo en el registro.
- **`docs/04-diseno-ui.md`**: una nota en §2.1: la web pública importa `tokens.css` y solo añade valores de portada `--site-*` en `site/src/lib/site.css`, sin colores propios. Sin cambios en el canvas ni en `docs/design-hifi/`: la web no es una pantalla de la app y su diseño se valida sobre la propia web, con las capturas de referencia de Playwright.
- **`docs/05-desarrollo.md`**:
  - la estructura del repositorio;
  - los comandos `site:*`;
  - la web en «Publicar una versión», que se actualiza sola al publicar la Release;
  - que `site.yml` es el único workflow activo.
- **`README.md`**: el enlace a la web; «Descargar» e «Instalar» a `/releases`, porque `/releases/latest` da 404 con solo *pre-releases*.
- **`AGENTS.md`**:
  - los comandos `site:*`;
  - el punto de «CI desactivada» con la excepción de `site.yml`;
  - la regla de mantener al día los textos y las capturas de la web;
  - `site/` en la tabla de fuentes de verdad si hace falta.
- **`openspec/config.yaml`**: `public-site` en la lista de capacidades del contexto.
