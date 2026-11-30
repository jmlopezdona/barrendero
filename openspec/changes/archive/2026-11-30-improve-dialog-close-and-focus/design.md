# Design

## Context

Ver `proposal.md` (Why). Estado actual en el código:

- `ui/src/lib/components/Dialog.svelte` envuelve un `<dialog>` nativo abierto con `showModal()`. Al abrir llama a `focusInside()`, que enfoca el elemento de `initialFocus` (`[data-cancel]`, `[data-close]`, `[data-initial]`) o el primer enfocable (en Ajustes, el radio marcado de «Idioma»). Lo vuelve a hacer cuando cambia `contentKey`. Atrapa Tab solo en los extremos (del último al primero y al revés) y deja el resto al navegador. El propio `<dialog>` ya tiene `tabindex="-1"` y `:focus { outline: none }` para el modo `locked`.
- El anillo de foco sale de `:focus-visible` en `ui/src/lib/design/global.css`. Al hacer `focus()` desde código, cada motor decide si pinta el anillo: en WebKit (macOS), un clic no enfoca el botón, el elemento activo es el `body` y el anillo sale; al abrir con ⌘, o desde el menú contextual, sale en los dos motores. El usuario lo ve en macOS y en Windows.
- `Button.svelte`: la variante `secondary` (la de por defecto) es transparente, con borde `border.strong` (`gray.700` / `gray.150`), que contrasta 1,6:1 con `bg.surface` en los dos temas. `IconButton` `outline` usa el mismo borde.
- Diálogos de la app: confirmación y resultado del borrado y vaciar la Papelera (`explore/[scanId]/+page.svelte`, también desde Sugerencias), avisos del análisis (Explorador y `scan/[id]/+page.svelte`), relanzar como administrador (los dos), volver a analizar una carpeta, Ajustes (`SettingsDialog.svelte`), «¿Qué es esto?» (`AiReportDialog.svelte`) y «Ver lo que se envió» de Sugerencias (`Suggestions.svelte`).

## Goals / Non-Goals

**Goals:**

- Un único sitio, `Dialog`, decide el foco al abrir y pinta la X, para que todas las pantallas se comporten igual en WebKit y en WebView2.
- Tab dentro del diálogo es determinista en los dos motores, con independencia de los ajustes de teclado de macOS.
- El aspecto nuevo del secundario sale solo de tokens y se aplica en toda la app sin tocar cada pantalla.

**Non-Goals:**

- Cambiar las variantes principal, fantasma o peligro, las secundarias con tono o el aspecto de `RadioGroup` y `Checkbox`.
- Cambiar el ancho, el alto máximo o la posición de los diálogos.
- Detectar si el diálogo se abrió con el ratón o con el teclado (opción B, descartada en la exploración).

## Decisions

### 1. El foco al abrir va siempre al `<dialog>`

`focusInside()` pasa a enfocar el propio `<dialog>` (ya tiene `tabindex="-1"` y no pinta contorno), al abrir y al cambiar `contentKey`. Se elimina la propiedad `initialFocus` y, con ella, los `data-cancel` / `data-close` / `data-initial` que solo servían para eso (si alguna prueba los usa como gancho, pasa a buscar el botón por su rol y su nombre).

- El lector de pantalla anuncia el diálogo por `aria-labelledby` (el título) y `aria-describedby` (la descripción), como ahora.
- Intro no hace nada: el `<dialog>` no es un botón ni tiene acción por defecto. Así se sigue cumpliendo lo que buscaba «foco en Cancelar» (RNF-5: que Intro nunca confirme un borrado).
- *Alternativa descartada*: enfocar «Cancelar» y quitar el anillo solo si se abrió con el ratón (opción B). Exige llevar la cuenta de la última interacción y forzar `:focus-visible` distinto en WebKit; es frágil y el usuario prefirió la A.
- *Alternativa descartada*: `focus({ focusVisible: false })`. No está en todos los motores que usamos y dejaría el botón enfocado, con lo que Intro lo activaría.

### 2. Tab lo gestiona el diálogo entero

`handleKeydown` pasa a mover el foco en todos los casos (no solo en los extremos): calcula la lista de enfocables con la regla actual (un solo punto de Tab por grupo de radios) y va al siguiente o al anterior, dando la vuelta; desde el propio `<dialog>`, Tab va al primero (la X) y Mayús+Tab al último. Las teclas de flecha dentro de un grupo de radios siguen siendo del navegador.

- *Por qué*: en WebKit, Tab salta los botones si en macOS no está activada la navegación con teclado (ajuste del sistema), y además desde el `<dialog>` enfocado el navegador podría salir hacia la barra de la ventana. Gestionarlo en JS da el mismo recorrido en los dos sistemas, que es lo que piden los escenarios («el primer Tab lleva a la X»).
- *Riesgo*: un control con tabulación interna propia (p. ej. `UnreadableList`, con scroll y foco de teclado) debe seguir en la lista; se conserva el selector `FOCUSABLE` actual, que ya lo incluye por `tabindex="0"`.

### 3. La X es parte de `Dialog`

- Un `IconButton` `ghost` `dense` con el icono `X` de Lucide, al final de la cabecera (`.header`, alineado arriba a la derecha con `margin-inline-start: auto`). En el DOM va antes del contenido, así que es el primer enfocable.
- Nueva propiedad obligatoria `closeLabel: string` (los componentes base reciben sus textos como propiedades; si falta, no compila). Las pantallas pasan `t.common.close` («Cerrar» / «Close»), que ya existe en los dos diccionarios: no hacen falta textos nuevos.
- Su clic hace lo mismo que Esc: el mismo camino que `handleCancel` (`open = false` y `onclose?.()`). Así cancela lo que Esc ya cancela: volver a analizar (`cancelRescan`), preguntar a Claude (`close` de `AiReportDialog`).
- Con `locked`, la X no se pinta (no basta con deshabilitarla: un botón deshabilitado que no hace nada confunde, y el diálogo bloqueado ya no tiene botones).
- *Alternativa descartada*: que cada pantalla ponga su X. Repetiría la misma lógica en ocho sitios.

### 4. Tokens del botón secundario

Grupo nuevo `button` en `theme.dark` y `theme.light` de `tokens.json`, con las mismas claves (lo exige `tokens.test.ts`). Valores de partida, a validar con el usuario en `/catalog` y en el canvas:

| Token | Oscuro | Claro | Contraste con `bg.surface` |
|---|---|---|---|
| `button.secondary-surface` | `gray.750` `#2E333C` | `gray.80` `#DFE2E7` | 1,33:1 · 1,3:1 (relleno) |
| `button.secondary-border` | `gray.560` `#5A606B` | `gray.250` `#ADB3BB` | 2,67:1 · 2,11:1 (antes 1,6:1) |
| `button.secondary-border-hover` | `gray.600` `#6B717A` | `gray.500` `#8A919C` | 3,43:1 · 3,18:1 |

El texto sobre el relleno contrasta 10,5:1 (oscuro) y 15:1 (claro). Todos son primitivos que ya existen. `Button` `secondary` sin tono e `IconButton` `outline` usan estos tokens; los secundarios con tono (`accent`, `danger`, `inverse`) no cambian, porque van sobre superficies de color (barra «Para borrar», toasts). El estado deshabilitado del secundario se queda sin relleno, con `border` y `text.disabled`, para que se distinga de uno habilitado.

- *Alternativa descartada*: reutilizar `bg.raised`. En el tema claro es blanco, igual que `bg.surface`, y en el oscuro no se distinguiría sobre una tarjeta `bg.raised`.

### 5. «Cerrar» principal: cambio en cada pantalla

La regla (spec `design-system`, «Botones de un diálogo») se aplica en las pantallas, porque `Dialog` no sabe qué botón es «Cerrar»:

| Diálogo | Antes | Después |
|---|---|---|
| Ajustes | Cerrar (secundario) | **Cerrar** (principal) |
| Avisos del análisis, Explorador y Analizando | Cerrar (secundario) | **Cerrar** (principal) |
| «Ver lo que se envió» (Sugerencias) | Cerrar (secundario) | **Cerrar** (principal) |
| Resultado del borrado | [Eliminar definitivamente… (secundario danger)] · Cerrar (secundario) | igual · **Cerrar** (principal) |
| Borrado rechazado | [Volver a Unidades (secundario)] · Cerrar (secundario) | igual · **Cerrar** (principal) |
| Informe de Claude, vista «lo enviado» | Volver al informe (secundario) | **Volver al informe** (principal: es su única salida) |
| Informe de Claude, vista informe y errores | ya cumplen | sin cambio |
| Confirmaciones (borrar, vaciar, relanzar, volver a analizar, preguntando) | Cancelar (secundario) | sin cambio |

### 7. Sin anillo tras usar el ratón (añadido al implementar, a petición del usuario)

Al probar la app, el usuario vio el anillo en «Sugerencias» al volver de esa pantalla con el ratón: el Explorador le devuelve el foco con `focus()`, y WebKit lo pinta. Pasa lo mismo en unas 15 llamadas más (cerrar un diálogo, quitar un chip, la vista del icicle o del treemap, el error de Analizando…).

- `ui/src/lib/focus/modality.ts`, puro y probado: escucha en captura `pointerdown` (ratón, trackpad, tacto) y `keydown` (cualquier tecla salvo los modificadores solos) y deja en `<html>` `data-input="pointer"` o `"keyboard"`. `+layout.svelte` lo arranca una vez. Sin atributo (al arrancar) se comporta como el teclado.
- `global.css`: con `html[data-input='pointer']`, `:focus-visible` no pinta `outline` (con `!important`, para ganar a los estilos propios de cada componente). Los dos resaltados que no son `outline` se anulan en su componente con la misma condición: la sombra de `FolderRow` (`shadow.row-focus`) y el fondo del elemento enfocado de `ContextMenu` (al abrirlo con clic derecho, el primero ya no sale resaltado; el puntero encima sigue resaltando).
- El foco no cambia de sitio: solo deja de verse. Con Tab, flechas o cualquier tecla vuelve el anillo, así que el teclado sigue igual.
- *Alternativa descartada*: arreglar cada `focus()` o usar `focus({ focusVisible: false })`. Son muchas llamadas, se olvidaría alguna nueva, y esa opción no la tienen todos los motores que usamos.
- *Alternativa descartada*: no mover el foco tras usar el ratón. Rompería a quien alterna ratón y teclado, y a los lectores de pantalla.

### 6. Pruebas

- `ui/e2e/components.dev.test.ts`: la X (nombre «Cerrar», hace lo de Esc, no está con `locked`), el foco en el `<dialog>` al abrir y al cambiar `contentKey`, Tab y Mayús+Tab desde el diálogo y dando la vuelta, Intro al abrir sin efecto.
- Las comprobaciones de foco inicial de las pantallas (unas 11, en los ficheros de `ui/e2e` que abren diálogos) pasan a esperar el foco en el `role="dialog"` y que ningún botón esté enfocado; se añade «Intro al abrir no borra» en la confirmación del borrado y en la de vaciar la Papelera, y «la X cancela» en volver a analizar y en preguntar a Claude.
- El escenario de ruta protegida rechazada por el backend (`folder-deletion` y `cleanup-suggestions`) ya tiene prueba e2e; se amplía para comprobar «Cerrar» principal.
- Capturas de Playwright: cambian todas las que muestran un diálogo (por la X) o un botón secundario neutro. Se regeneran en macOS (`-darwin`) y en Windows (`-win32`) y se revisan una a una; las que no tienen ninguno de los dos deben salir idénticas (control).

## Estados y capturas de docs/design-hifi/

Mesas con un diálogo (la X, nada resaltado y, si aplica, «Cerrar» principal): 2.3 (lista sin permiso), 2.10 (relanzar), 3.42–3.53 (borrado), 3.59–3.63 (vaciar la Papelera), 3.64–3.68 (avisos del Explorador), 3.82–3.86 (volver a analizar), 4.5 (confirmación agrupada), 4.13 (confirmación con Claude), 6–6.7 (Ajustes), 7.x del tema claro con diálogo (confirmar el borrado, Ajustes) y 8.1–8.6 (IA). Mesas con un botón secundario neutro fuera de un diálogo (tarjetas de Unidades, cabecera del Explorador, tarjeta de selección, avisos de desfase, Sugerencias): se reexportan las que cambien. La página «Sistema de diseño» (05) gana la X del diálogo y el secundario nuevo. Los estados de `docs/04-diseno-ui.md` §3 no cambian en número; cambia lo que se ve en ellos.

## Impacto en docs/

- `docs/04-diseno-ui.md` (hecho): tokens nuevos `button.secondary-*` en las tablas de color del tema oscuro y del claro; filas de `Button` (secundario con relleno), `IconButton` (con borde como el secundario) y `Dialog` (la X, `closeLabel`, foco en el diálogo, sin `initialFocus`) en la tabla de componentes; la regla de «Cerrar» principal en el apartado de diálogos; §Accesibilidad: los puntos que dicen «el foco en «Cancelar»» (borrado, vaciar, volver a analizar, Ajustes, avisos) y el de «Los diálogos (`Dialog`…)» pasan a «el foco va al diálogo, sin nada resaltado; el primer Tab lleva a la X»; notas de las pantallas que mencionan «Cancelar con el foco».
- `docs/design-hifi/` y el canvas (hecho, versión 54, publicada): versión nueva con la X en `Dialog` de las fuentes (`Main`, `Scan`, `Explorer`, `Sugerencias`, `DesignSystem`), el secundario con los tokens nuevos en `PALETTES.oscuro` y `PALETTES.claro`, «Cerrar» principal, y las mesas de arriba reexportadas; nota de la versión en `docs/design-hifi/README.md`.
- `docs/03-planificacion.md`: fila **4.2e** `improve-dialog-close-and-focus` en el Hito 4 y su nota numerada al archivar.
- `docs/01-funcional.md` (encontrado al implementar): RF-DEL-3 decía «el foco en «Cancelar»» y RF-SET-2 que Ajustes se cierra «con «Cerrar» o Esc»; los dos anotan lo de 4.2e (el foco en el diálogo y la X). RNF-7 (foco visible, contraste) se sigue cumpliendo.
- `docs/02-arquitectura.md` (encontrado al revisar): dos notas de la UI, `contentKey` (el foco vuelve al propio diálogo) y las pruebas del catálogo (la X y el foco en el diálogo). Ni Rust ni IPC ni el backend simulado cambian.
- `docs/05-desarrollo.md`: `pnpm test:e2e` funciona con `pnpm dev` o `pnpm tauri dev` abiertos, porque su `vite dev` (5174) lleva `--bypass-lock` en `ui/playwright.config.ts` (a petición del usuario, al encontrar el bloqueo de Vite 8 durante este change). `README.md`: sin cambios de texto; `docs/images/explorer-{dark,light}.png` se regeneraron (la cabecera tiene botones secundarios), iguales a `site/static/shots/explorer-*-es.png`.
- `site/`: las 22 capturas de `pnpm site:shots` cambian (todas muestran el engranaje o «Reanalizar», y la del borrado el diálogo con la X); los textos no cambian.

## Risks / Trade-offs

- [Un usuario de teclado que esperaba Intro = Cancelar al abrir ahora necesita un Tab] → Esc sigue cancelando al momento, y lo que se pierde es una pulsación en el caso raro de querer cancelar con Intro. A cambio, Intro nunca confirma un borrado.
- [Tab gestionado en JS difiere del orden del navegador si alguien pone `tabindex` positivos] → la app no los usa; la lista sigue el orden del DOM.
- [Muchas capturas cambian a la vez y un cambio no deseado se cuela] → regenerar por pantalla, revisar una a una y comprobar que las mesas de control salen idénticas.
- [Los valores del secundario no convencen al verlos] → son tokens: se ajustan en `tokens.json` y el catálogo antes de reexportar; se validan con el usuario en el canvas.
- [VoiceOver o Narrador no leen el contenido al enfocar el `<dialog>`] → anuncian el título y la descripción; se comprueba a mano en los dos sistemas (tarea final).
