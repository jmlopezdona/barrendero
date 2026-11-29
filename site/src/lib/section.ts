/**
 * The section the visitor is looking at, for the language selector to keep it (RF-WEB-1, D4):
 * the last section whose top has gone above `line` (a point in the upper part of the window), or
 * `null` at the top of the page. Not the `#hash` of the address, which goes stale as soon as the
 * visitor scrolls after following a link of the menu.
 *
 * It must stay self-contained: the inline script of each page is this very function, serialized
 * with `toString()`.
 */
export function sectionInView(
	sections: readonly { id: string; top: number }[],
	line: number
): string | null {
	let current: string | null = null;
	for (const section of sections) {
		if (section.top <= line) current = section.id;
	}
	return current;
}
