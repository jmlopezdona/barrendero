// The theme of the interface (add-light-theme, design D3). The CSS tokens already follow the
// system (`prefers-color-scheme`); this module puts `data-theme` on <html> when Settings chose
// «Claro» or «Oscuro» (or when the simulated backend plays the system's appearance), and tells the
// Canvas of the map which palette to draw with. It is the only place that knows the theme.

import type { AppearanceChoice } from '#lib/ipc/types.ts';
import { palettes, type Palette, type Theme } from './tokens.ts';

/** The theme for a choice and the system's appearance. */
export function effectiveTheme(choice: AppearanceChoice, system: Theme): Theme {
	return choice === 'system' ? system : choice;
}

/**
 * What `data-theme` must say: the choice when it is fixed, the simulated system when there is
 * one, or nothing (the CSS follows `prefers-color-scheme` by itself).
 */
export function themeAttribute(choice: AppearanceChoice, simulated: Theme | null): Theme | null {
	return choice === 'system' ? simulated : choice;
}

const query =
	typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : undefined;

let choice = $state<AppearanceChoice>('system');
let systemLight = $state(query?.matches ?? false);
/** The system's appearance played by the simulated backend (`?theme=`), if any. */
let simulated = $state<Theme | null>(null);

query?.addEventListener('change', (event) => {
	systemLight = event.matches;
});

function sync(): void {
	if (typeof document === 'undefined') return;
	const value = themeAttribute(choice, simulated);
	if (value) document.documentElement.dataset.theme = value;
	else delete document.documentElement.dataset.theme;
}

export const theme = {
	/** The theme on screen now. */
	get current(): Theme {
		return effectiveTheme(choice, simulated ?? (systemLight ? 'light' : 'dark'));
	},
	/** The appearance chosen in Settings. */
	get choice(): AppearanceChoice {
		return choice;
	},
	/** Applies a choice at once (before the backend answers). */
	setChoice(next: AppearanceChoice): void {
		choice = next;
		sync();
	},
	/** The system's appearance as the simulated backend plays it; `null` to use the real one. */
	simulateSystem(next: Theme | null): void {
		simulated = next;
		sync();
	}
};

/** The colours of the theme on screen, for the Canvas (which cannot read CSS variables). */
export function palette(): Palette {
	return palettes[theme.current];
}
