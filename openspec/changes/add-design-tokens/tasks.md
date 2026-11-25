# Tasks

## 1. Fuente de tokens y generador

- [ ] 1.1 Crear `ui/src/lib/design/tokens.json` en formato DTCG con las capas de D1: primitivos, `theme.dark`, `domain` (`kind.*`, `usage.*`) y escalas de tamaño. Debe incluir los valores de `docs/04-diseno-ui.md` §2.2–2.4 y los colores, sombras y escalas añadidos en D3 y D4. Verificar que es JSON válido y que todos los alias resuelven
- [ ] 1.2 Crear `ui/scripts/build-tokens.js` (D2), que genera `tokens.css` (variables `--bz-*`, bloque de reducir movimiento y clases `.bz-type-*` con `tabular-nums` en la mono) y `tokens.ts` (objeto `as const` y `resizeDuration()`), ambos con la cabecera «GENERADO». Añadir los scripts `tokens` en `ui/package.json` y en la raíz. Verificar que `pnpm tokens` genera los dos ficheros y que es idempotente (una segunda ejecución no cambia nada)
- [ ] 1.3 Añadir `tokens.test.ts` (vitest): los ficheros generados coinciden con los regenerados en memoria, no hay alias rotos ni circulares y no hay primitivos en el CSS. Verificar que pasa, y que falla al editar `tokens.css` a mano con un mensaje que indica `pnpm tokens`
- [ ] 1.4 Añadir `design-coverage.test.ts` (vitest): todo color hexadecimal, `rgba(…)` y `box-shadow` de `docs/design-hifi/sources/*.dc.html` coincide con algún token (D3); las exclusiones, si las hay, se listan con su motivo. Verificar que pasa y que falla si se quita un token usado por el canvas
- [ ] 1.5 Añadir `contrast.test.ts` (vitest) con la lista de pares texto/fondo del sistema de diseño (textos sobre `bg.*`, `text.on-kind` sobre cada `kind.*`, textos de acento y de peligro sobre sus superficies…). Verificar que todos dan ≥ 4,5:1; si algún par del canvas validado no llega, pausar y consultar antes de cambiar un color
- [ ] 1.6 Añadir `motion.test.ts` (vitest): `resizeDuration()` devuelve 0 con `prefers-reduced-motion: reduce` simulado y 450 sin él; el CSS generado contiene el bloque `@media (prefers-reduced-motion: reduce)` que pone la duración de tamaño a `0ms`

## 2. Tipografías, estilos globales y tema

- [ ] 2.1 Añadir `@fontsource-variable/inter` y `@fontsource-variable/jetbrains-mono` (D5) e importarlos en `ui/src/routes/+layout.svelte`, junto a `tokens.css` y el nuevo `ui/src/lib/design/global.css` (D6: fondo, texto, tipografía por defecto, `color-scheme: dark`, `:focus-visible` con `focus.ring`, `.bz-mono` con cifras tabulares). Verificar que `pnpm --filter ui build` copia los `.woff2` a `ui/build/` y que no hay referencias a `fonts.googleapis.com` ni a otros orígenes
- [ ] 2.2 Migrar la pantalla provisional `ui/src/routes/+page.svelte` a los tokens: quitar el CSS escrito a mano y el `color-scheme` local, y usar `.bz-type-*` / `.bz-mono` y las variables `--bz-*`. Verificar que la prueba de humo de Playwright sigue pasando
- [ ] 2.3 Añadir `tauri-config.test.ts` (vitest), que comprueba que `backgroundColor` de `src-tauri/tauri.conf.json` coincide con `bg.canvas` (D6). Verificar que pasa y que falla si se cambia uno de los dos

## 3. Catálogo `/catalog`

- [ ] 3.1 Crear `ui/src/routes/catalog/` (D7) con la página de tokens generada recorriendo `tokens.ts`: semánticos, `kind.*`, `usage.*` (con los rayados), tipografía, espaciado, radios, movimiento y elevación. Debe dar 404 cuando `dev` es falso. Verificar con `pnpm dev` que se ve en `http://localhost:5173/catalog` y compararla a ojo con la mitad superior de `docs/design-hifi/05-sistema-de-diseno.png`
- [ ] 3.2 Añadir pruebas de Playwright para el catálogo contra `vite dev`:
  - muestra los nombres y valores de los tokens;
  - guarda una captura de regresión por plataforma;
  - ninguna petición va a otro origen;
  - `document.fonts.check` es verdadero para Inter y JetBrains Mono.

  Añadir también una prueba contra `vite preview` que compruebe que `/catalog` no muestra el catálogo. Verificar con `pnpm test:e2e`

## 4. Documentación

- [ ] 4.1 Actualizar `docs/04-diseno-ui.md`:
  - §2.1: estructura de `tokens.json`, generador, `pnpm tokens` y prueba de sincronía.
  - §2.2: tabla con los colores añadidos y su token; el párrafo «Tema claro» pasa a «aplazado a `add-light-theme`; la app usa siempre el tema oscuro».
  - §2.4: escalas completas de espaciado, radios, sombras y movimiento.

  Verificar que cada valor citado existe en `tokens.json`
- [ ] 4.2 Actualizar `docs/03-planificacion.md`: añadir `add-light-theme` (capacidad `design-system`; cubre el tema claro y seguir la preferencia del sistema; depende de 0.3 y del diseño del tema claro en el canvas) a la tabla del hito 3 y al grafo de dependencias. Verificar que el grafo mermaid sigue siendo válido
- [ ] 4.3 Actualizar `docs/02-arquitectura.md` §3 con `ui/src/lib/design/` (fuente y ficheros generados) y `ui/scripts/`. Verificar que las rutas citadas existen
- [ ] 4.4 Actualizar `docs/design-hifi/`: en el canvas, corregir el rótulo del radio del chip (32 → 999) en la página «Sistema de diseño» y volver a exportar `05-sistema-de-diseno.png`; en `README.md`, anotar que los tokens cubren todos los colores de `sources/`. Si no se puede editar el canvas desde aquí, pausar y pedir al usuario que lo haga. Verificar que la captura nueva solo cambia en ese rótulo
- [ ] 4.5 Actualizar `README.md` y `AGENTS.md` con `pnpm tokens` y el flujo «valor nuevo → `tokens.json` → `pnpm tokens` → aparece en `/catalog`». Verificar que el comando documentado se ejecuta tal como está escrito

## 5. Verificación final

- [ ] 5.1 Ejecutar `pnpm lint`, `pnpm test` y `pnpm test:e2e` en macOS y verificar que pasan
- [ ] 5.2 Revisar `docs/` frente a lo implementado (`01-funcional`, `02-arquitectura`, `03-planificacion`, `04-diseno-ui`, `design-hifi/`) y confirmar que solo cambia lo previsto en «Impacto en docs/» del design, o actualizar lo que se haya desviado (p. ej. nombres definitivos de tokens)
- [ ] 5.3 Comprobación manual en macOS:
  - con la apariencia del sistema en «Claro», `pnpm tauri dev` abre la ventana en oscuro y sin destello blanco, con Inter y JetBrains Mono;
  - `/catalog` en `pnpm dev` coincide con la captura de referencia;
  - con «Reducir movimiento» activo, la duración de tamaño mostrada en el catálogo es 0 ms.
- [ ] 5.4 Comprobación manual en Windows 11 (pc-juegos):
  - con el modo de aplicaciones en «Claro», `pnpm tauri dev` abre la ventana en oscuro y sin destello blanco, con las tipografías incluidas;
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e` pasan y se generan las capturas de referencia `-win32`;
  - con «Efectos de animación» desactivado, la duración de tamaño es 0 ms.
- [ ] 5.5 Ejecutar `openspec validate add-design-tokens --strict` y verificar que pasa

## Workflow follow-up

- Archivar con `/openspec-archive-change add-design-tokens` cuando se cumpla la definición de terminado (`docs/03-planificacion.md` §1.3). Al hacerlo, se sincroniza la spec `design-system` y se marca 0.2 como hecho en la tabla del hito 0.
