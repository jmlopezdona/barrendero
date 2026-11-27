import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';

// add-suggestions-screen (D5): the backend sends the id of a rule and the UI has its title and its
// explanation in both languages. This test reads the ids of rules/suggestions.toml (the file the
// app embeds) and fails if one has no texts, or if a dictionary has texts for an id that is gone.

const RULES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'rules');

function ruleIds(): string[] {
	const toml = readFileSync(join(RULES, 'suggestions.toml'), 'utf8');
	return [...toml.matchAll(/^id\s*=\s*"([^"]+)"/gm)].map((m) => m[1]);
}

describe('texts of the suggestion rules', () => {
	it('reads the ids of the rules file', () => {
		const ids = ruleIds();
		expect(ids.length).toBeGreaterThanOrEqual(15);
		expect(ids).toContain('node-modules');
	});

	for (const [language, messages] of [
		['es', es],
		['en', en]
	] as const) {
		it(`every rule has a title and an explanation in ${language}, and no more`, () => {
			const rules = messages.suggest.rules as Record<
				string,
				{
					title: (n: number, count: string) => string;
					text: (n: number, days: string | null) => string;
				}
			>;
			const ids = ruleIds();
			expect(Object.keys(rules).sort()).toEqual([...ids].sort());
			for (const id of ids) {
				expect(rules[id].title(1, '1'), id).not.toBe('');
				expect(rules[id].title(23, '23'), id).not.toBe('');
				expect(rules[id].text(1, null), id).not.toBe('');
				expect(rules[id].text(23, '60'), id).not.toBe('');
			}
		});
	}

	it('says how many folders and the days when the rule has them', () => {
		const rule = es.suggest.rules['node-modules'];
		expect(rule.title(23, '23')).toBe('node_modules (23 carpetas)');
		expect(rule.title(1, '1')).toBe('node_modules');
		expect(rule.text(23, '60')).toBe(
			'Se reinstalan con npm install. Ninguna se ha modificado en los últimos 60 días.'
		);
		expect(en.suggest.rules['node-modules'].title(1_234, '1,234')).toBe(
			'node_modules (1,234 folders)'
		);
	});
});
