import { describe, expect, it } from 'vitest';

import { en } from './en.ts';
import { es } from './es.ts';
import { format } from './index.ts';

/** Every key path of a dictionary, with the length of every list (D3). */
function shape(value: unknown, path = ''): string[] {
	if (Array.isArray(value)) {
		return [
			`${path}[${value.length}]`,
			...value.flatMap((item, i) => shape(item, `${path}[${i}]`))
		];
	}
	if (value && typeof value === 'object') {
		return Object.entries(value).flatMap(([key, item]) =>
			shape(item, path ? `${path}.${key}` : key)
		);
	}
	return [path];
}

function texts(value: unknown): string[] {
	if (typeof value === 'string') return [value];
	if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
	return [];
}

describe('website dictionaries', () => {
	it('have the same keys and list lengths in Spanish and English', () => {
		expect(shape(en)).toEqual(shape(es));
	});

	it('have no empty text', () => {
		for (const text of [...texts(es), ...texts(en)]) expect(text.trim()).not.toBe('');
	});

	it('keep the same placeholders and icons in both languages', () => {
		const placeholders = (t: string) => [...t.matchAll(/\{\w+\}/g)].map((m) => m[0]);
		expect(placeholders(en.ai.text)).toEqual(placeholders(es.ai.text));
		expect(placeholders(en.downloads.version)).toEqual(placeholders(es.downloads.version));
		expect(en.features.items.map((i) => i.icon)).toEqual(es.features.items.map((i) => i.icon));
	});

	it('use typographic quotes: «…» in Spanish and “…” in English', () => {
		expect(texts(es).some((t) => /"/.test(t))).toBe(false);
		expect(texts(en).some((t) => /[«»"]/.test(t))).toBe(false);
		expect(texts(en).some((t) => /'/.test(t))).toBe(false);
	});
});

describe('format', () => {
	it('replaces the placeholders it knows and keeps the rest', () => {
		expect(format('Versión {version}', { version: '0.9.0' })).toBe('Versión 0.9.0');
		expect(format('{a} {b}', { a: 'x' })).toBe('x {b}');
	});
});
