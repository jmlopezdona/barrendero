import { describe, expect, it } from 'vitest';
import { i18n, messagesFor, setLanguage } from './index.svelte.ts';
import { en } from './messages/en.ts';
import { es } from './messages/es.ts';
import { effectiveLanguage, languageFromTag, pickLanguage } from './pick.ts';

describe('pickLanguage (same cases as barrendero_core::language)', () => {
	it('takes Spanish in any regional variant', () => {
		expect(pickLanguage(['es-ES'])).toBe('es');
		expect(pickLanguage(['es_419'])).toBe('es');
		expect(pickLanguage(['es-MX'])).toBe('es');
		expect(pickLanguage(['es'])).toBe('es');
	});

	it('takes English in any case', () => {
		expect(pickLanguage(['EN-gb'])).toBe('en');
		expect(pickLanguage(['en_US.UTF-8'])).toBe('en');
	});

	it('takes the first available language', () => {
		expect(pickLanguage(['ca-ES', 'es-ES'])).toBe('es');
		expect(pickLanguage(['de-DE', 'en-US'])).toBe('en');
		expect(pickLanguage(['en-US', 'es-ES'])).toBe('en');
	});

	it('falls back to English', () => {
		expect(pickLanguage(['de-DE'])).toBe('en');
		expect(pickLanguage([])).toBe('en');
		expect(pickLanguage([''])).toBe('en');
	});

	it('does not mistake similar tags', () => {
		expect(languageFromTag('est-EE')).toBeNull();
		expect(languageFromTag('eu-ES')).toBeNull();
	});
});

/** Every key path of a dictionary, with `fn` for functions. */
function shape(value: unknown, path = ''): string[] {
	if (typeof value === 'function') return [`${path}:fn${value.length}`];
	if (typeof value === 'string') return [path];
	return Object.entries(value as object).flatMap(([key, child]) =>
		shape(child, path ? `${path}.${key}` : key)
	);
}

describe('dictionaries', () => {
	it('have the same keys and arities', () => {
		expect(shape(en)).toEqual(shape(es));
	});

	it('have no empty texts', () => {
		const empty = (dictionary: object) =>
			shape(dictionary).filter((path) => {
				if (path.includes(':fn')) return false;
				const text = path.split('.').reduce<unknown>((v, k) => (v as never)[k], dictionary);
				return typeof text !== 'string' || text.trim() === '';
			});
		expect(empty(es)).toEqual([]);
		expect(empty(en)).toEqual([]);
	});

	it('name the trash as each OS does', () => {
		expect(es.os.trash).toEqual({ macos: 'Papelera', windows: 'Papelera de reciclaje' });
		expect(en.os.trash).toEqual({ macos: 'Trash', windows: 'Recycle Bin' });
	});
});

describe('active language', () => {
	it('starts in Spanish and switches dictionaries reactively', () => {
		expect(i18n.language).toBe('es');
		expect(i18n.t.drives.analyze).toBe('Analizar');
		setLanguage('en');
		expect(i18n.language).toBe('en');
		expect(i18n.t.drives.analyze).toBe('Scan');
		expect(messagesFor('es')).toBe(es);
		setLanguage('es');
	});

	it('declares the language on the document', () => {
		const element = { lang: 'es' };
		const previous = globalThis.document;
		globalThis.document = { documentElement: element } as unknown as Document;
		try {
			setLanguage('en');
			expect(element.lang).toBe('en');
		} finally {
			setLanguage('es');
			globalThis.document = previous;
		}
	});
});

describe('effectiveLanguage (same cases as barrendero_core::settings)', () => {
	it('follows the system with «system» and the choice otherwise', () => {
		for (const system of ['es', 'en'] as const) {
			expect(effectiveLanguage('system', system)).toBe(system);
			expect(effectiveLanguage('es', system)).toBe('es');
			expect(effectiveLanguage('en', system)).toBe('en');
		}
	});
});
