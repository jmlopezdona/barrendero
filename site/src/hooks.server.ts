import type { Handle } from '@sveltejs/kit/hooks';

/**
 * `<html lang>` of each prerendered page: the language segment of its path (`/es/…`, `/en/…`),
 * English at the root and elsewhere (D3). The base path (`/barrendero`) has no such segment.
 */
export const handle: Handle = async ({ event, resolve }) => {
	const lang = event.url.pathname.split('/').includes('es') ? 'es' : 'en';
	return resolve(event, { transformPageChunk: ({ html }) => html.replace('%lang%', lang) });
};
