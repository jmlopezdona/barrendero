// Paths as the Analizando screen shows them (add-scan-progress, D6). Pure.

import { isWindowsPath } from '#lib/format/path.ts';

/**
 * On macOS, paths under the home folder start with `~` (`~/Library/Developer`). Windows paths
 * are shown as they are (`C:\Users\…`).
 */
export function displayPath(path: string, home: string | null | undefined): string {
	if (!home || isWindowsPath(path)) return path;
	const base = home.endsWith('/') ? home.slice(0, -1) : home;
	if (path === base) return '~';
	if (path.startsWith(`${base}/`)) return `~${path.slice(base.length)}`;
	return path;
}
