/**
 * Input modality (improve-dialog-close-and-focus, D7): which kind of input the user touched last,
 * kept on <html> as `data-input="pointer"` or `"keyboard"`. With the pointer, global.css hides the
 * focus ring of `:focus-visible`, so that the focus the app moves by itself (back from a screen,
 * after a dialog, after removing a chip) is not painted after a click: WebKit would paint it. Any
 * key brings the ring back. Without the attribute (on start) it behaves as the keyboard.
 */

export type InputModality = 'pointer' | 'keyboard';

/** The attribute on the root element, read by global.css and by the components. */
export const MODALITY_ATTRIBUTE = 'data-input';

/** Modifier keys alone (⌘ to take a screenshot, Shift before a click) do not count. */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Fn']);

/** The modality an event stands for, or `null` if it does not change it. */
export function modalityOf(event: Event): InputModality | null {
	if (event.type === 'pointerdown') return 'pointer';
	if (event.type === 'keydown') {
		const key = (event as KeyboardEvent).key;
		return MODIFIERS.has(key) ? null : 'keyboard';
	}
	return null;
}

type Root = { setAttribute(name: string, value: string): void };

/**
 * Listens (in the capture phase, so no handler can stop it) on `target` and writes the modality on
 * `root`. Returns the function that stops listening.
 */
export function trackInputModality(target: EventTarget, root: Root): () => void {
	const listener = (event: Event) => {
		const modality = modalityOf(event);
		if (modality) root.setAttribute(MODALITY_ATTRIBUTE, modality);
	};
	const types = ['pointerdown', 'keydown'];
	for (const type of types) target.addEventListener(type, listener, { capture: true });
	return () => {
		for (const type of types) target.removeEventListener(type, listener, { capture: true });
	};
}
