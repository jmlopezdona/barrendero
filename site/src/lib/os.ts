/**
 * The visitor's operating system, to put its download button first (RF-WEB-4, D6): `mac`,
 * `windows`, or `null` for any other (Linux, Android, iOS…). It must stay self-contained: the
 * inline script of each page is this very function, serialized with `toString()`.
 */
export function detectOs(platform: string, userAgent: string): 'mac' | 'windows' | null {
	const text = `${platform} ${userAgent}`.toLowerCase();
	if (/iphone|ipad|ipod|android/.test(text)) return null;
	if (/windows|win32|win64/.test(text)) return 'windows';
	if (/macos|macintosh|mac os x|macintel|\bmac\b/.test(text)) return 'mac';
	return null;
}
