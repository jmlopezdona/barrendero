import { dev } from '$app/env';
import { error } from '@sveltejs/kit';

// The design system catalog is a development tool: unreachable in the distributed app (D7).
export function load() {
	if (!dev) error(404, 'Not found');
}
