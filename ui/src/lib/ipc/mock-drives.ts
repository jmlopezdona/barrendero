// The simulated drives of `ui/fixtures/drives/` (`?drives=<name>`), apart from mock.ts so that
// the end-to-end tests can import them in Node without the Svelte state the mock uses.
import edgeCases from '../../../fixtures/drives/edge-cases.json' with { type: 'json' };
import longNames from '../../../fixtures/drives/long-names.json' with { type: 'json' };
import macos from '../../../fixtures/drives/macos.json' with { type: 'json' };
import single from '../../../fixtures/drives/single.json' with { type: 'json' };
import unresponsive from '../../../fixtures/drives/unresponsive.json' with { type: 'json' };
import windows from '../../../fixtures/drives/windows.json' with { type: 'json' };
import type { Drive } from './types.ts';

export const DRIVE_FIXTURES = {
	macos,
	windows,
	single,
	unresponsive,
	'long-names': longNames,
	'edge-cases': edgeCases,
	empty: []
} as Record<string, Drive[]>;
