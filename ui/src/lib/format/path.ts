// Path helpers shared by the screens (add-scan-progress, D6; moved here in add-icicle-explorer,
// D3, when the Explorer's tooltip and selection card started using them too). Pure.

const ELLIPSIS = '…';

/** A Windows path: `C:\…`, `C:/…` or a UNC path `\\server\share`. */
export function isWindowsPath(path: string): boolean {
	return /^[A-Za-z]:[\\/]/.test(path) || path.startsWith('\\\\');
}

/**
 * Shortens a path to at most `maxChars` characters by cutting its middle, keeping the start and
 * the last folder (and the one before it, if they fit in half the room):
 * `/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C…/data/Containers`.
 */
export function truncateMiddle(path: string, maxChars: number): string {
	const chars = [...path];
	if (chars.length <= maxChars) return path;
	const sep = isWindowsPath(path) ? '\\' : '/';
	const parts = path.split(sep);
	let tail = sep + parts[parts.length - 1];
	if ([...tail].length + 1 >= maxChars) {
		return ELLIPSIS + [...tail].slice(-(maxChars - 1)).join('');
	}
	for (let i = parts.length - 2; i > 0; i -= 1) {
		const longer = sep + parts[i] + tail;
		if ([...longer].length > maxChars / 2) break;
		tail = longer;
	}
	const room = maxChars - [...tail].length - 1;
	return chars.slice(0, room).join('') + ELLIPSIS + tail;
}
