import { NO_DOWNLOADS, pickDownloads, type ApiRelease, type Downloads } from './downloads.ts';

/**
 * The downloads the site is built with (D5): from src/lib/generated/releases.json, which
 * scripts/releases.mjs writes before `vite dev` and `vite build`. Read with a glob so that lint
 * and type checks still work in a fresh clone where it was never generated.
 */
const generated = import.meta.glob<ApiRelease[]>('./generated/releases.json', {
	eager: true,
	import: 'default'
});

export const downloads: Downloads = (() => {
	const releases = Object.values(generated)[0];
	return releases ? pickDownloads(releases) : NO_DOWNLOADS;
})();
