import { describe, expect, it } from 'vitest';
import { effectiveTheme, themeAttribute } from './theme.svelte.ts';

// add-light-theme, D3: which theme is on screen and what `data-theme` says.
describe('effectiveTheme', () => {
	it('follows the system with «Igual que el sistema»', () => {
		expect(effectiveTheme('system', 'light')).toBe('light');
		expect(effectiveTheme('system', 'dark')).toBe('dark');
	});

	it('keeps a fixed choice whatever the system says', () => {
		for (const system of ['light', 'dark'] as const) {
			expect(effectiveTheme('light', system)).toBe('light');
			expect(effectiveTheme('dark', system)).toBe('dark');
		}
	});
});

describe('themeAttribute', () => {
	it('is empty with «Igual que el sistema», so the CSS follows prefers-color-scheme', () => {
		expect(themeAttribute('system', null)).toBeNull();
	});

	it('says the fixed choice, even when the simulated system says otherwise', () => {
		expect(themeAttribute('light', null)).toBe('light');
		expect(themeAttribute('dark', 'light')).toBe('dark');
	});

	it('says the simulated system (`?theme=`) with «Igual que el sistema»', () => {
		expect(themeAttribute('system', 'light')).toBe('light');
		expect(themeAttribute('system', 'dark')).toBe('dark');
	});
});
