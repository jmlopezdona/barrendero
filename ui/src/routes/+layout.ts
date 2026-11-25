import { setLanguage } from '#lib/i18n/index.svelte.ts';
import { getBackend } from '#lib/ipc/index.ts';

// SPA mode (design D1): no server-side rendering, so `window` is always available.
export const ssr = false;
export const prerender = false;

let languageSet = false;

/**
 * The language is settled before the first screen is painted, so it never flashes in the wrong
 * one (add-i18n-foundation, D2). Only once per session.
 */
export async function load() {
	if (languageSet) return;
	languageSet = true;
	const backend = await getBackend();
	setLanguage(await backend.getLanguage().catch(() => 'en' as const));
}
