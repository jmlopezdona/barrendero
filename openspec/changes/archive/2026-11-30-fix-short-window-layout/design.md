# Design

## Context

En `ui/src/routes/explore/[scanId]/+page.svelte`, `.screen` es una columna flex con `height: 100dvh`. Dentro van la cabecera, el panel de espacio, `.body` (`flex: 1 1 auto; min-height: 0`; fila flex con `flex-wrap`, el mapa `.map` y el panel `.side`) y `.cart` (`flex: none`) con la barra «Para borrar».

El `min-height: 0` de `.body` existe para que el panel, con `max-height: 100%`, no estire la fila y su lista se desplace dentro (1.5 `add-folder-panel`). Pero también deja que `.body` se encoja por debajo del mapa. El icicle tiene su propio alto y el treemap tiene `treemap.min-height` (320 px). Con `overflow` visible, el mapa se sale de `.body`, y `.cart`, que va justo detrás en el flujo, se pinta encima.

Medido con el backend simulado y el árbol `demo`:

| Ventana | `.body` | Mapa | Panel | Barra |
|---|---|---|---|---|
| 1280 × 600, icicle | 258–470 | 258–638 | 258–470 | 490–560 (tapa el mapa) |
| 1280 × 600, treemap | 258–470 | 258–695 | 258–470 | 490–560 (tapa el mapa) |
| 900 × 900, icicle (panel debajo) | 314–770 | 314–694 | 714–1170 | 790–860 (tapa el panel) |
| 1280 × 900, icicle | 258–770 | 258–638 | 258–770 | 790–860 (bien) |

El panel baja bajo el mapa cuando `fitsSideBySide(bodyWidth)` de `#lib/explore/panel-width.ts` es falso; la pantalla ya lo calcula para el divisor.

`.notice` (el `Toast`) es `position: fixed` y, fuera de Sugerencias, se coloca a `cartHeight + space-40 + space-12` del pie, para quedar encima de la barra cuando la barra está al pie de la ventana.

## Goals / Non-Goals

**Goals:**
- Que la barra nunca tape el mapa ni el panel, con el icicle o con el treemap, con el panel al lado o debajo.
- Que con la ventana a su tamaño todo quede como ahora, y que las capturas de 1440 × 900 no cambien.

**Non-Goals:**
- Fijar la barra al pie de la ventana (opción B, descartada por el usuario).
- Cambiar alturas, tokens o el diseño visual.

## Decisions

### D1. Con el panel al lado, `.body` no baja del alto natural del mapa

`.body` recibe un `min-height` igual al alto natural del mapa, en una variable CSS (`--map-min`) que la pantalla calcula. Así `.body` crece, `.screen` crece con él (pasa de `height: 100dvh` a `min-height: 100dvh` con `height: auto` cuando hace falta) y la página se desplaza. La barra queda detrás, en el flujo, sin tapar nada. El panel conserva `max-height: 100%` y su lista sigue desplazándose dentro.

Alto natural del mapa:
- **icicle**: el alto de `.map`, que no se estira (`align-items: flex-start`). Se mide con `bind:clientHeight`. No hay bucle, porque el `min-height` de `.body` no cambia el alto del icicle.
- **treemap**: `.map.fill` se estira hasta el alto de la fila, así que medirlo crearía un bucle (crece y nunca vuelve a bajar). Se calcula sin la parte que se estira: el alto de `.map-head`, el de `.foot`, los dos huecos de `.map` y `--bz-treemap-min-height`. Por ejemplo, `calc(<head>px + <foot>px + 2 * var(--bz-space-12) + var(--bz-treemap-min-height))`, con los altos medidos con `bind:clientHeight`.

Alternativas descartadas:
- `min-height: auto` en `.body`: el alto mínimo incluiría el contenido entero del panel (hasta 200 filas), porque su `max-height: 100%` no se resuelve al calcular el mínimo intrínseco. La lista dejaría de desplazarse dentro.
- `contain: size` o `height: 0; min-height: 100%` en el panel para que no aporte alto: rompe el caso del panel debajo, donde el panel sí debe tener su alto.
- `overflow: auto` en `.body`: es la opción B con otro nombre.

### D2. Con el panel debajo, la pantalla crece con su contenido

Si `fitsSideBySide` es falso, `.screen` toma el mismo modo que en Sugerencias (`height: auto; min-height: 100dvh`) y `.body` toma el alto de su contenido. Para que la lista no crezca sin límite, el panel pasa a tener `max-height: 100dvh`: no pasa del alto de la ventana y su lista se sigue desplazando dentro, con las tres filas mínimas de siempre. `100dvh` es una unidad de la ventana, no un valor de diseño (`.screen` ya la usa), así que no necesita token.

Alternativa descartada: medir el panel como el mapa. Es innecesario, porque debajo del mapa no hay ningún alto disponible que repartir.

### D3. El aviso flotante no cambia de reglas

`.notice` sigue fijo y por encima de la barra, a la misma distancia que hoy. Con la página desplazada, la barra puede no estar al pie de la ventana y el aviso queda algo más arriba de lo justo. Es aceptable para un aviso pasajero y no tapa nada que no tape ya hoy. Lo que sí se comprueba es que el aviso nunca se sale por arriba de la ventana con 1280 × 600.

### D1b. El margen inferior cuenta al desplazar (añadido al implementar)

Con el panel al lado, `.screen` sigue midiendo `100dvh` y el contenido se sale de ella, así que su relleno inferior (`space.40`) no contaba en el desplazamiento: la barra quedaba pegada al borde de la ventana. El margen pasa a ser un último elemento, `.screen::after`, de `space.40 − space.20` de alto. Con el hueco de la columna delante suma los mismos 40 px de antes, así que con la ventana a su tamaño nada cambia (las 414 pruebas e2e pasan sin tocar capturas, también las de Sugerencias).

### D3b. El menú contextual se coloca en lo visible (añadido al implementar)

El menú contextual se coloca dentro de `.screen` y se limitaba a su alto (`bind:clientHeight`, que con el panel al lado sigue siendo `100dvh`). Con la página desplazada, eso lo empujaba hacia arriba, fuera de lo visible. Ahora su límite inferior es el borde de abajo de la ventana en las coordenadas de la pantalla (`innerHeight - rect.top`), calculado al abrirlo. Sin desplazamiento, es el mismo valor de antes. Lo comprueba la prueba del aviso de `layout.test.ts`.

### D4. Pruebas

En `ui/e2e/layout.test.ts` (nuevo), con el backend simulado:
- 1280 × 600 con el icicle y con el treemap: la parte de arriba de la barra queda por debajo de la parte de abajo de `.map` (leyenda y ayuda incluidas), la página se puede desplazar y, al bajar hasta el final, la barra se ve entera.
- 900 × 900: el panel está bajo el mapa, la barra empieza por debajo del panel, el panel no pasa de 900 px y la lista se desplaza dentro.
- 1440 × 900: sin scroll de página, como antes. Ya lo comprueban `cart.test.ts`, `panel.test.ts` y `treemap.test.ts`, que deben seguir pasando sin cambiar sus capturas.

No hacen falta capturas nuevas: las comprobaciones son de geometría, que no dependen de la fuente de cada SO.

## Risks / Trade-offs

- [El alto de `.map-head` cambia al envolver la ruta en varias líneas] → Se mide con `bind:clientHeight`, así que `--map-min` sigue al cambio. Hay una prueba con un foco profundo a 1280 × 600.
- [Un salto de un fotograma al abrir, antes de medir] → `--map-min` empieza en `0`, que es el comportamiento de hoy. La medida llega en el primer `ResizeObserver`, antes de que el usuario pueda interactuar.
- [La barra deja de verse sin desplazar en ventanas bajas] → Es la decisión del usuario (opción A). La barra sigue siendo el último elemento de la página y se llega a ella con el teclado (Tab) y con el desplazamiento.
- [Con el treemap, al cambiar a una ventana alta, el `min-height` calculado no debe impedir que el treemap llene el alto] → El `min-height` solo fija un suelo; `flex: 1 1 auto` sigue repartiendo el alto sobrante.

## Capturas y estados

Implementa, en una ventana baja o estrecha, los mismos estados de las capturas validadas `docs/design-hifi/03.33-carrito-vacio.png`, `03.34-carrito.png`, `03.74-selector.png` y `03.75-treemap.png`, sin cambiarlas: el Explorador normal con la barra vacía y con marcadas, con el icicle y con el treemap. Estado nuevo de `docs/04-diseno-ui.md` §3: «ventana baja: la página se desplaza y la barra «Para borrar» queda al final». No hay cambio visual con la ventana a su tamaño, así que no se toca el canvas.

## Impacto en docs/

- `docs/01-funcional.md`: RF-EXP-4 añade que, si el mapa o el panel bajo el mapa no caben, la página se desplaza y «Para borrar» queda al final sin taparlos (desde 4.2c).
- `docs/03-planificacion.md`: fila 4.2c `fix-short-window-layout` en el Hito 4 y, al archivar, su punto en el §5.
- `docs/04-diseno-ui.md`: nota «Explorador en 4.2c» y el estado «ventana baja» en la lista de estados del Explorador (§3).
- `docs/02-arquitectura.md`, `docs/05-desarrollo.md`, `docs/design-hifi/`: ninguno. No cambian módulos, comandos ni el diseño validado.
- `site/`: ninguno. Las capturas de la web son de 1440 × 900 y no cambian.
