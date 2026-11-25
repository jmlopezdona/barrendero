// How many chips of the «Para borrar» bar fit on one line (add-deletion-cart, D10). Pure, so it
// is tested without a DOM: the bar measures its chips and asks this.

/**
 * The number of chips, from the first, that fit in `available` px with `gap` px between them.
 * If not all fit, room is kept for the «+N» chip (`moreWidth`), so at least the chips before it
 * fit with it; it can be 0.
 */
export function fitCount(
	widths: readonly number[],
	gap: number,
	available: number,
	moreWidth: number
): number {
	const all = widths.reduce((sum, w, i) => sum + w + (i > 0 ? gap : 0), 0);
	if (all <= available) return widths.length;
	const room = available - moreWidth - gap;
	let used = 0;
	for (let i = 0; i < widths.length; i++) {
		const next = used + (i > 0 ? gap : 0) + widths[i];
		if (next > room) return i;
		used = next;
	}
	return widths.length;
}
