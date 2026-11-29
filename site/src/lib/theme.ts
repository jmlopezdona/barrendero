/** Where the website remembers the theme chosen with its switch (RF-WEB-6, D11). */
export const THEME_KEY = 'barrendero.site.theme';

export type Theme = 'light' | 'dark';

/**
 * What the switch does (RF-WEB-6, D11): it goes to the other theme of the one on screen, and
 * remembers it only while it differs from the system's; choosing the system's one again forgets
 * the choice, so the site follows the system once more. `chosen` is `null` when following it.
 *
 * It must stay self-contained: the inline script of each page is this very function, serialized
 * with `toString()`.
 */
export function toggleTheme(
	chosen: string | null,
	system: Theme
): { theme: Theme; chosen: Theme | null } {
	const current = chosen === 'light' || chosen === 'dark' ? chosen : system;
	const theme: Theme = current === 'dark' ? 'light' : 'dark';
	return { theme, chosen: theme === system ? null : theme };
}
