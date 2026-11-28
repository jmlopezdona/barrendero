import { describe, expect, it } from 'vitest';
import { es } from '#lib/i18n/messages/es.ts';
import { appearanceOptions, osOf, saveNotice } from './appearance.ts';
import type { LanguageModel } from './language.ts';

// add-light-theme, D6.
describe('appearance setting', () => {
	it('offers «Igual que el sistema», «Claro» and «Oscuro», in that order', () => {
		expect(appearanceOptions(es)).toEqual([
			{ value: 'system', label: 'Igual que el sistema' },
			{ value: 'light', label: 'Claro' },
			{ value: 'dark', label: 'Oscuro' }
		]);
	});

	it('names Windows only when the app runs on it', () => {
		expect(osOf({ os: 'windows' })).toBe('windows');
		expect(osOf({ os: 'macos' })).toBe('macos');
		expect(osOf({ os: 'mock' })).toBe('macos');
	});
});

describe('the warning of Settings', () => {
	const language: LanguageModel = {
		choice: 'en',
		system: 'es',
		saved: 'system',
		failure: 'disk full'
	};

	it('shows nothing without a failure', () => {
		expect(saveNotice(es, { ...language, failure: null }, null, null)).toBeNull();
	});

	it('after the language fails, says which language Barrendero will open in', () => {
		expect(saveNotice(es, language, null, 'language')).toEqual({
			text: 'Barrendero seguirá en inglés hasta que lo cierres y volverá a abrirse en español.',
			detail: 'disk full'
		});
	});

	it('after the appearance fails, says it will not be remembered', () => {
		expect(saveNotice(es, null, 'read-only', 'appearance')).toEqual({
			text: 'Se aplica ahora, pero no se recordará al volver a abrir Barrendero.',
			detail: 'read-only'
		});
	});

	it('only the last failure counts', () => {
		expect(saveNotice(es, language, 'read-only', 'appearance')?.detail).toBe('read-only');
		expect(saveNotice(es, language, 'read-only', 'language')?.detail).toBe('disk full');
	});
});
