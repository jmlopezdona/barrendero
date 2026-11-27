// The width of the Explorer's right panel (add-resizable-panel, D1–D3). Pure, apart from the
// remembered share, which lives in the webview's `localStorage` like the Full Disk Access banner's
// «Ahora no»: it is a preference of the UI, not of the scan.

import { tokens } from '#lib/design/tokens.ts';

/** The sizes the layout depends on, in px (the share is a fraction of the body). */
export interface PanelLimits {
	/** Narrowest panel. */
	panelMin: number;
	/** Widest automatic panel (dragging may go further). */
	panelMax: number;
	/** Narrowest icicle next to the panel. */
	mapMin: number;
	/** Gap between the icicle and the panel, where the splitter lives. */
	gap: number;
	/** Share of the body the automatic panel takes. */
	share: number;
}

export const PANEL_LIMITS: PanelLimits = {
	panelMin: tokens.explorer['panel-min'],
	panelMax: tokens.explorer['panel-max'],
	mapMin: tokens.explorer['map-min'],
	gap: tokens.space['20'],
	share: tokens.ratio.panel
};

/**
 * `row`: the icicle and the panel side by side, with the splitter between them; `column`: the
 * panel below the icicle, full width, without a splitter.
 */
export interface PanelLayout {
	mode: 'row' | 'column';
	/** Width of the panel in `row` mode (px). */
	panel: number;
	/** Range the splitter can move the panel in (px). */
	min: number;
	max: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Whether the icicle and the panel fit side by side in a body this wide. */
export function fitsSideBySide(bodyWidth: number, limits: PanelLimits = PANEL_LIMITS): boolean {
	return bodyWidth >= limits.mapMin + limits.gap + limits.panelMin;
}

/** The automatic width: a share of the body, between the panel's minimum and its maximum. */
export function autoWidth(bodyWidth: number, limits: PanelLimits = PANEL_LIMITS): number {
	return Math.round(clamp(bodyWidth * limits.share, limits.panelMin, limits.panelMax));
}

/**
 * How the body is shared out. `saved` is the share the user chose with the splitter (`null`: the
 * automatic width); out of the range of this body, it is clamped without changing what is saved.
 */
export function layout(
	bodyWidth: number,
	saved: number | null,
	limits: PanelLimits = PANEL_LIMITS
): PanelLayout {
	const min = limits.panelMin;
	const max = Math.max(min, Math.floor(bodyWidth - limits.gap - limits.mapMin));
	const mode = fitsSideBySide(bodyWidth, limits) ? 'row' : 'column';
	const wanted = saved === null ? autoWidth(bodyWidth, limits) : Math.round(bodyWidth * saved);
	return { mode, panel: clamp(wanted, min, max), min, max };
}

/** The panel after moving the splitter by `delta` px (positive: wider panel), within the range. */
export function step(current: PanelLayout, delta: number): number {
	return clamp(current.panel + delta, current.min, current.max);
}

/** The share to remember for a panel `panel` px wide in a body `bodyWidth` px wide. */
export function shareOf(panel: number, bodyWidth: number): number | null {
	return bodyWidth > 0 ? panel / bodyWidth : null;
}

/** Key of the remembered share. */
export const SHARE_KEY = 'barrendero.explorer.panelShare';

/** The share the user chose, or `null` (automatic) if there is none or it does not make sense. */
export function savedShare(
	storage: Pick<Storage, 'getItem'> | null = safeStorage()
): number | null {
	const raw = storage?.getItem(SHARE_KEY);
	if (raw === null || raw === undefined || raw.trim() === '') return null;
	const share = Number(raw);
	return Number.isFinite(share) && share > 0 && share < 1 ? share : null;
}

/** Remembers the share the user chose. */
export function saveShare(
	share: number,
	storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
	if (!Number.isFinite(share) || share <= 0 || share >= 1) return;
	try {
		storage?.setItem(SHARE_KEY, String(share));
	} catch {
		// A full or blocked storage only means the width is not remembered.
	}
}

/** Back to the automatic width: forgets the share. */
export function forgetShare(storage: Pick<Storage, 'removeItem'> | null = safeStorage()): void {
	try {
		storage?.removeItem(SHARE_KEY);
	} catch {
		// Nothing to forget.
	}
}

function safeStorage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}
