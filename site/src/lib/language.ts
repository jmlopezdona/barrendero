/** Where the website remembers the language chosen with the ES | EN selector (D4). */
export const LANGUAGE_KEY = 'barrendero.site.language';

/**
 * The language of the website for a visitor (RF-WEB-1, D4): the one chosen before with the
 * selector, if it is a known one; otherwise the first preferred language of the browser that is
 * Spanish or English, whatever its regional variant; English if there is none.
 *
 * It must stay self-contained (no imports, no closures): the inline script of the root page is
 * this very function, serialized at build time with `toString()`.
 */
export function pickLanguage(languages: readonly string[], saved: string | null): 'es' | 'en' {
	if (saved === 'es' || saved === 'en') return saved;
	for (const language of languages) {
		const primary = String(language).toLowerCase().split(/[-_]/)[0];
		if (primary === 'es' || primary === 'en') return primary;
	}
	return 'en';
}
