import { describe, expect, it } from 'vitest';

import { toggleTheme } from './theme.ts';

describe('toggleTheme', () => {
	it('goes to the other theme and remembers it while it differs from the system', () => {
		expect(toggleTheme(null, 'dark')).toEqual({ theme: 'light', chosen: 'light' });
		expect(toggleTheme(null, 'light')).toEqual({ theme: 'dark', chosen: 'dark' });
	});

	it('forgets the choice when it goes back to the system theme', () => {
		expect(toggleTheme('light', 'dark')).toEqual({ theme: 'dark', chosen: null });
		expect(toggleTheme('dark', 'light')).toEqual({ theme: 'light', chosen: null });
	});

	it('reads an unknown saved value as following the system', () => {
		expect(toggleTheme('blue', 'dark')).toEqual({ theme: 'light', chosen: 'light' });
	});

	it('works once serialized, as the inline script uses it', () => {
		const revived = new Function(`return (${toggleTheme.toString()})`)() as typeof toggleTheme;
		expect(revived('light', 'dark')).toEqual({ theme: 'dark', chosen: null });
	});
});
