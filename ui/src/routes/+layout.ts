import { theme } from '#lib/design/theme.svelte.ts';
import { setLanguage } from '#lib/i18n/index.svelte.ts';
import { getBackend } from '#lib/ipc/index.ts';

// SPA mode (design D1): no server-side rendering, so `window` is always available.
export const ssr = false;
export const prerender = false;

let languageSet = false;

/**
 * The language is settled before the first screen is painted, so it never flashes in the wrong
 * one (add-i18n-foundation, D2), and so is the appearance chosen in Settings (add-light-theme, D6;
 * with «Igual que el sistema» the CSS already follows the system). Only once per session.
 */
export async function load() {
	if (languageSet) return;
	languageSet = true;
	const backend = await getBackend();
	const [language, appearance] = await Promise.all([
		backend.getLanguage().catch(() => 'en' as const),
		backend.getAppearanceSetting().catch(() => 'system' as const)
	]);
	setLanguage(language);
	theme.setChoice(appearance);
}
