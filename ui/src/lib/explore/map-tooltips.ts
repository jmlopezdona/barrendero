// Tooltip toggle of the Explorer's map (add-tooltip-toggle, D2; RF-EXP-11). Pure, with the storage
// injected, like the map view (`map-view.ts`): whether the blocks show their tooltip is remembered
// between launches in the webview's `localStorage`. It is a preference of the UI, not in Settings:
// it does not go through Rust or IPC. Without a preference, or with an unreadable one, the
// tooltip is on, as it was before the toggle.

/** Key of the remembered state. */
export const TOOLTIPS_KEY = 'barrendero.explorer.tooltips';

type Stored = 'on' | 'off';

const parse = (value: unknown): boolean | undefined =>
	value === 'on' ? true : value === 'off' ? false : undefined;

/** Whether the user left the tooltip on: on without a preference or with one that makes no sense. */
export function savedTooltips(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
	try {
		return parse(storage?.getItem(TOOLTIPS_KEY)) ?? true;
	} catch {
		return true;
	}
}

/** Remembers whether the tooltip is on. */
export function saveTooltips(
	on: boolean,
	storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
	try {
		storage?.setItem(TOOLTIPS_KEY, (on ? 'on' : 'off') satisfies Stored);
	} catch {
		// A full or blocked storage only means the choice is not remembered.
	}
}

/**
 * Whether the Explorer opens with the tooltip on. With the simulated backend, `?tips=off|on` in
 * the URL wins over what is remembered (and is not saved), like `?viz=`.
 */
export function initialTooltips(
	search: string,
	mock: boolean,
	storage: Pick<Storage, 'getItem'> | null = safeStorage()
): boolean {
	if (mock) {
		const forced = parse(new URLSearchParams(search).get('tips'));
		if (forced !== undefined) return forced;
	}
	return savedTooltips(storage);
}

function safeStorage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}
