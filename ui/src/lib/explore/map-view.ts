// Map view of the Explorer, icicle or treemap (add-treemap-view, D9; RF-EXP-8). Pure, with the
// storage injected: the view chosen with the selector is remembered between launches in the
// webview's `localStorage`, like the panel's width (`panel-width.ts`). It is a preference of the
// UI: it does not go through Rust or IPC. Without a preference, the treemap (make-treemap-default-view).

export type MapView = 'icicle' | 'treemap';

/** Key of the remembered view. */
export const MAP_VIEW_KEY = 'barrendero.explorer.mapView';

/** The view the Explorer opens with when the user never chose one. */
export const DEFAULT_MAP_VIEW: MapView = 'treemap';

const isMapView = (value: unknown): value is MapView => value === 'icicle' || value === 'treemap';

/** The view the user chose, or the treemap if there is none or it does not make sense. */
export function savedMapView(storage: Pick<Storage, 'getItem'> | null = safeStorage()): MapView {
	try {
		const raw = storage?.getItem(MAP_VIEW_KEY);
		return isMapView(raw) ? raw : DEFAULT_MAP_VIEW;
	} catch {
		return DEFAULT_MAP_VIEW;
	}
}

/** Remembers the view the user chose. */
export function saveMapView(
	view: MapView,
	storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
	try {
		storage?.setItem(MAP_VIEW_KEY, view);
	} catch {
		// A full or blocked storage only means the view is not remembered.
	}
}

/**
 * The view the Explorer opens with. With the simulated backend, `?viz=icicle|treemap` in the URL
 * wins over what is remembered (and is not saved), so the tests do not depend on each other.
 */
export function initialMapView(
	search: string,
	mock: boolean,
	storage: Pick<Storage, 'getItem'> | null = safeStorage()
): MapView {
	if (mock) {
		const forced = new URLSearchParams(search).get('viz');
		if (isMapView(forced)) return forced;
	}
	return savedMapView(storage);
}

function safeStorage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}
