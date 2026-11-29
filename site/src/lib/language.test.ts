import { describe, expect, it } from 'vitest';

import { pickLanguage } from './language.ts';

describe('pickLanguage', () => {
	it('takes Spanish whatever its regional variant', () => {
		expect(pickLanguage(['es-MX'], null)).toBe('es');
		expect(pickLanguage(['es-419', 'en'], null)).toBe('es');
		expect(pickLanguage(['ES_es'], null)).toBe('es');
	});

	it('skips languages it does not have', () => {
		expect(pickLanguage(['de-DE', 'es'], null)).toBe('es');
		expect(pickLanguage(['ca', 'en-GB', 'es'], null)).toBe('en');
	});

	it('falls back to English', () => {
		expect(pickLanguage(['de-DE'], null)).toBe('en');
		expect(pickLanguage([], null)).toBe('en');
	});

	it('prefers the language chosen before', () => {
		expect(pickLanguage(['es-ES'], 'en')).toBe('en');
		expect(pickLanguage(['en-US'], 'es')).toBe('es');
	});

	it('ignores an unknown saved value', () => {
		expect(pickLanguage(['es-ES'], 'fr')).toBe('es');
		expect(pickLanguage(['de'], '')).toBe('en');
	});

	it('still works once serialized, as the inline script uses it', () => {
		const revived = new Function(`return (${pickLanguage.toString()})`)() as typeof pickLanguage;
		expect(revived(['es-MX'], null)).toBe('es');
		expect(revived(['de-DE'], null)).toBe('en');
		expect(revived(['es'], 'en')).toBe('en');
	});
});
