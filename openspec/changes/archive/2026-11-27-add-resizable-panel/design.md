# Design

## Context

Hoy el cuerpo del Explorador (`ui/src/routes/explore/[scanId]/+page.svelte`, `.body`) es un `flex` con `flex-wrap`:

- `.map` (icicle, ruta y leyenda): `flex: 999 1 calc(var(--bz-space-40) * 16)`, 640 px;
- `.side` (tarjeta y panel «Dentro de …»): `flex: 1 1 calc(var(--bz-space-40) * 9)`, 360 px;
- un hueco de `space.20` entre ambos.

El sobrante va casi entero al icicle, y por debajo de 1020 px útiles el panel baja (ver proposal.md, «Why»). La ventana mínima de la app es de 960 px (`tauri.conf.json`), así que con el ancho mínimo el panel ya va debajo. Todas las capturas del Explorador, del canvas y de Playwright, son de 1440 px: unos 1376 px útiles, tras el `padding` de `space.32` a cada lado.

El icicle mide su ancho con `bind:clientWidth` y redibuja el Canvas en un `$effect`, sin animación. La animación (`motion.resize`) solo existe entre vistas. Así, cambiar el ancho del `.map` ya redibuja bien el icicle.

El banner de permisos (`lib/permissions/banner.ts`) ya recuerda una preferencia en `localStorage` con funciones puras que reciben el `Storage`. Es el patrón a seguir.

## Goals / Non-Goals

**Goals:**

- Que el ancho del panel se calcule en lógica pura probada con vitest, no en reglas de `flex` difíciles de razonar.
- Que las capturas actuales a 1440 px salgan idénticas píxel a píxel: ni el ancho automático ni el divisor en reposo cambian nada a ese tamaño.
- Un `Splitter` genérico y presentacional, reutilizable si algún día hay otro divisor.

**Non-Goals:**

- Divisor horizontal o redimensionar en columna (ventana estrecha).
- Animar el cambio de ancho: el arrastre sigue al puntero sin transición. Inicio y el doble clic tampoco animan.

## Decisions

### D1. El reparto se calcula en TypeScript, no con `flex`

Un módulo puro, `ui/src/lib/explore/panel-width.ts`, recibe el ancho del cuerpo, los mínimos y la proporción guardada (o `null`), y devuelve:

```
layout(bodyWidth, saved, limits) -> { mode: 'row' | 'column', panel, min, max }

  row     si bodyWidth >= mapMin + gap + panelMin   (640 + 20 + 360 = 1020)
  min     = panelMin                                (360)
  max     = bodyWidth - gap - mapMin                (nunca < min)
  auto    = clamp(bodyWidth * share, panelMin, panelMax)   (share 0,25; panelMax 720)
  panel   = clamp(saved != null ? bodyWidth * saved : auto, min, max)
```

La página mide `.body` con `bind:clientWidth` y pasa el ancho como base del `flex` del panel (`flex: 1 1 var(--panel-width)`). El icicle conserva `flex: 999 1 640px` y el cuerpo, su `flex-wrap`: como la base nunca pasa del máximo, lado a lado no hay salto de línea, y por debajo de 1020 px el panel baja y crece a todo el ancho, como antes. En modo `column` el divisor no se pinta. *(Al implementar: el plan era `flex: 0 0` sin `flex-wrap`, pero conservar el `flex` de antes deja el reparto a 1440 px idéntico, con la misma fracción de píxel, y ninguna captura cambia.)* Las funciones de paso (`step(panel, ±16)`), extremo (`max`) y vuelta al automático (`saved = null`) también viven en el módulo.

- *Alternativa descartada*: `grid-template-columns: 1fr minmax(360px, clamp(...))` con una variable CSS para el valor arrastrado. Es menos código, pero los límites quedarían repartidos entre CSS y TS (el arrastre necesita conocer el máximo), el cambio a columna dependería de una `@container` sin tokens y no se probaría con vitest.

### D2. El 25 % en vez del 30 % que se habló al explorar

Con un 25 %, el ancho automático da 360 px hasta 1440 px útiles (unos 1500 px de ventana). Todas las capturas actuales (1376 px útiles → 344 px → 360 px) salen idénticas y no hay que reexportar 70 mesas. Con un 30 %, el panel pasaría a 413 px en las capturas y las cambiaría todas. En un monitor de 2560 px, el 25 % da 624 px, de sobra para nombres largos. El tope de 720 px se alcanza con 2880 px útiles. Es un detalle menor dentro de lo acordado con el usuario («entre 360 y 720 px, en torno al 30 %»), que se puede afinar con la validación del canvas.

### D3. Se guarda la proporción, en `localStorage`

`barrendero.explorer.panelShare` guarda un número entre 0 y 1 con el ancho del panel dividido entre el ancho del cuerpo, escrito al soltar el arrastre o tras cada tecla. No se escribe en cada `pointermove`. Volver al automático borra la clave. Un valor ilegible o fuera de (0, 1) se trata como ausente. Es una preferencia de la UI, como el banner: no pasa por Rust ni por IPC, y el mock y la app reales la comparten.

- *Alternativa descartada*: guardar px. Con otro monitor, un panel de 700 px en una ventana de 1440 dejaría al icicle en el mínimo. La proporción conserva la intención.

### D4. `Splitter`: componente presentacional y genérico

`ui/src/lib/components/Splitter.svelte`, con estas propiedades:

- `value`, `min` y `max`, en px de la zona que redimensiona;
- `edge: 'start' | 'end'`, el lado en el que está esa zona respecto al divisor. Con `'end'` (el panel, a la derecha), mover a la izquierda aumenta el valor y ← también;
- `label`;
- `step` y `largeStep`, que por defecto salen de los tokens;
- `onchange(value)`, `oncommit(value)` (al soltar o tras una tecla) y `onreset()` (doble clic o Inicio).

No sabe nada de proporciones ni de `localStorage`. El arrastre usa Pointer Events con `setPointerCapture`, para seguir al puntero fuera del divisor y para que el cursor no cambie sobre el icicle. El valor durante el arrastre se calcula como valor inicial ± desplazamiento y se limita a `[min, max]`.

Accesibilidad: `role="separator"`, `aria-orientation="vertical"`, `aria-valuenow`, `aria-valuemin` y `aria-valuemax` en px redondeados, `aria-label` y `tabindex="0"`. Un `separator` enfocable es el patrón «window splitter» de WAI-ARIA. Fin lleva a `max`, Inicio llama a `onreset` (el patrón dice «mínimo», pero aquí el automático es más útil y lo acordó el usuario) y ←/→ dan un paso, `largeStep` con Mayús.

El divisor ocupa todo el hueco entre las dos zonas (`space.20`), que es el área de arrastre. En el centro pinta una línea de `splitter.line` px, transparente en reposo y `accent` con el puntero encima, arrastrando o con el foco, más el anillo de `focus.ring` en el foco. Como en reposo no se ve y ocupa el hueco que ya existía, las capturas a 1440 px no cambian. `cursor: col-resize` en las dos plataformas.

- *Alternativa descartada*: una línea siempre visible. Se descubre mejor, pero cambia todas las capturas y añade una raya que el diseño validado no tiene. El cursor y el resalte al pasar bastan en una app de escritorio. **Decisión del usuario (2026-11-27): invisible en reposo.**

### D5. Rendimiento del arrastre (RNF-2)

Cada `onchange` actualiza un `$state` del ancho, y el icicle redibuja por su `bind:clientWidth`, sin pedir una vista nueva al backend: la geometría es proporcional y se recalcula en `toPx`. Si el redibujo en el arrastre bajara de 60 fps con el árbol de 2 M, `onchange` se agrupa con `requestAnimationFrame`. La prueba e2e de fluidez existente (`recordFrame`) se reutiliza para medirlo.

### D6. Tokens nuevos

| Token | Valor | Uso |
|---|---|---|
| `explorer.panel-min` | 360px | Mínimo del panel (sustituye a `calc(space.40 * 9)`) |
| `explorer.panel-max` | 720px | Tope del ancho automático (no del arrastre) |
| `explorer.map-min` | 640px | Mínimo del icicle (sustituye a `calc(space.40 * 16)`) |
| `ratio.panel` | 0.25 (number) | Proporción del ancho automático |
| `splitter.line` | alias de `stroke.2` | Grosor de la línea del divisor |
| `splitter.step` / `splitter.step-large` | 16px / 64px | Pasos del teclado |

El hueco sigue siendo `space.20`. Para que la lógica pura no lea CSS, los valores numéricos salen de `tokens.ts`.

### D7. Estados del canvas

Nuevo alcance `3.3c` en `Explorer.dc.html`, con un ajuste de ancho de la mesa y un estado del divisor. Mesas:

- 3.69: monitor grande (2560 × 1440) con el ancho automático (624 px) y nombres largos que ahora caben;
- 3.70: 1440 px con el puntero sobre el divisor (línea `accent`);
- 3.71: arrastrando, con el panel ensanchado a 560 px;
- 3.72: foco de teclado en el divisor (línea y anillo);
- 3.73: Windows 11 a 2560 px.

Mesas de control, que deben salir idénticas píxel a píxel: `03-explorador.png` y `03.27` (2.000 hijos).

## Risks / Trade-offs

- [El divisor invisible en reposo no se descubre] → cursor y resalte al pasar por el hueco. La ayuda «Clic: entrar · …» no se toca. Se revisa con el usuario en la validación del canvas (D4).
- [Un punto de Tab más entre el icicle y el panel] → es el orden natural de lectura y el patrón ARIA lo pide. Las pruebas e2e de teclado que recorren el Explorador con Tab se actualizan.
- [Doble clic en el divisor confundido con un clic del icicle] → el divisor captura sus propios eventos y no los propaga, y los clics del icicle salen de su Canvas.
- [`localStorage` del webview borrado al reinstalar o con otro perfil] → se vuelve al automático, que es el comportamiento por defecto. No hay pérdida de datos.
- [Arrastre a menos de 60 fps con árboles grandes] → D5.
- [Windows: escalado de pantalla (125 %, 150 %)] → todo va en px CSS y Pointer Events. Se comprueba a mano en el PC con Windows.

## Cambios al implementar

- **D1**: el ancho se aplica como base del `flex` y se conserva el `flex-wrap` (ver D1). Por el reparto del sobrante 999 a 1, el panel puede medir hasta 1 px más que el valor calculado (625 px en vez de 624 a 2560 px); el divisor anuncia el calculado.
- **D6**: la proporción se llama `ratio.panel` (un grupo `number` propio, como `opacity`), no `explorer.panel-share`, porque un grupo de tokens tiene un único `$type`. Los pasos son dimensiones (`16px`, `64px`).
- **Catálogo**: los 7 tokens nuevos alargan la lista de tamaños y desplazan medio píxel lo que va debajo. Se regeneraron las capturas de `/catalog` que cambiaban por el suavizado del texto (`catalog`, `components`, `icon-buttons`, `scan-parts`, `delete-lists`, `unreadable-lists`; solo las `-darwin`; las `-win32`, en el PC con Windows).
- **D5**: no hace falta agrupar con `requestAnimationFrame`. Con el árbol de 2 M de carpetas, arrastrar da una mediana de 0,8 ms por fotograma (`e2e/perf.test.ts`).
- **Pruebas e2e**: «reabrir la app» se simula abriendo otro análisis en la misma página. El backend simulado pierde el análisis al recargar, y el `localStorage` del contexto se conserva.
- **Docs**: además de lo previsto, `02-arquitectura.md` §7 cita `e2e/panel-width.test.ts` y la medida del arrastre, y `04-diseno-ui.md` §2.6 añade la nota «Explorador en 3.3c».

## Migration Plan

No hay migración: sin preferencia guardada, el panel toma el ancho automático, que a 1440 px es el de hoy. Para volver atrás basta con revertir el change. La clave de `localStorage` que quede no molesta.

## Impacto en docs/

- `docs/01-funcional.md`:
  - RF-EXP-4 añade el ancho del panel: automático entre 360 y 720 px, arrastrable con el divisor, recordado y con vuelta al automático;
  - §7 añade la decisión 17 (2026-11-27): ancho automático y divisor arrastrable, en vez de solo uno de los dos; se guarda la proporción y el doble clic o Inicio vuelven al automático.
- `docs/02-arquitectura.md`: no cambian Rust, IPC ni el modelo de datos, pero la descripción de la UI sí:
  - el árbol de carpetas añade `panel-width.ts` a `src/lib/explore/`;
  - la lista de módulos de la UI gana una entrada «Ancho del panel» (3.3c): `panel-width.ts` puro, la proporción en `localStorage` y el `Splitter` en el cuerpo del Explorador, que deja de usar `flex-wrap`.
- `docs/03-planificacion.md`: fila 3.3c `add-resizable-panel` en el hito 3 (depende de 1.5 y 2.2), su arista en el grafo y el paso en §5.
- `docs/04-diseno-ui.md`:
  - §2.4: los tokens de D6;
  - §2.6: `Splitter`;
  - §2.7: el divisor con teclado;
  - §2.9: «Ancho del panel» / «Panel width»;
  - §3: estados del Explorador «panel ensanchado» y «divisor con el puntero encima, arrastrando o con el foco»;
  - §4: estado del canvas.
- `docs/design-hifi/`: las mesas 3.69–3.73 y su sección en el README, con la versión del canvas.
- `README.md` y `AGENTS.md`: no cambian, porque no hay comandos nuevos.
