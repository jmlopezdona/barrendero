import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// add-i18n-foundation (D8): screens and base components never write user-facing text by hand;
// every text comes from the dictionary (`i18n.t`) or arrives as a prop. This test reads the
// markup of each screen (except the development-only /catalog) and component, and fails naming
// the file and the text when it finds a text node or a text attribute with letters.

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Attributes whose value is shown or read to the user. */
const TEXT_ATTRIBUTES = [
	'aria-label',
	'aria-description',
	'title',
	'placeholder',
	'alt',
	'label',
	'actionLabel',
	'description',
	'removeLabel',
	'unresponsiveText',
	'noSpaceText'
];

const LETTERS = /\p{L}{2,}/u;

/** The markup of a Svelte file: no script, style, comments or `{…}` expressions and blocks. */
export function markupText(source: string): string {
	let markup = source
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<script[\s\S]*?<\/script>/g, '')
		.replace(/<style[\s\S]*?<\/style>/g, '');
	// Innermost braces first, so nested expressions and template literals go too.
	let previous;
	do {
		previous = markup;
		markup = markup.replace(/\{[^{}]*\}/g, '');
	} while (markup !== previous);
	return markup;
}

/** Literal user-facing texts found in a Svelte file. */
export function findLiteralTexts(source: string): string[] {
	const markup = markupText(source);
	const nodes = [...markup.matchAll(/>([^<>]*)</g)]
		.map((m) => m[1].replace(/\s+/g, ' ').trim())
		.filter((text) => LETTERS.test(text))
		.map((text) => `text «${text}»`);
	const attributes = [
		...markup.matchAll(new RegExp(`\\s(${TEXT_ATTRIBUTES.join('|')})="([^"]*)"`, 'g'))
	]
		.filter((m) => LETTERS.test(m[2]))
		.map((m) => `${m[1]}="${m[2]}"`);
	return [...nodes, ...attributes];
}

function svelteFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return name === 'catalog' ? [] : svelteFiles(path);
		return name.endsWith('.svelte') ? [path] : [];
	});
}

const FILES = [...svelteFiles(join(SRC, 'routes')), ...svelteFiles(join(SRC, 'lib', 'components'))];

describe('no literal texts in screens and components (add-i18n-foundation, D8)', () => {
	it('finds the files to check', () => {
		expect(FILES.some((f) => f.endsWith(join('routes', '+page.svelte')))).toBe(true);
		expect(FILES.some((f) => f.endsWith('DriveCard.svelte'))).toBe(true);
		expect(FILES.some((f) => f.includes(join('routes', 'catalog')))).toBe(false);
	});

	it.each(FILES.map((f) => [relative(SRC, f), f]))('%s', (_, file) => {
		expect(findLiteralTexts(readFileSync(file, 'utf8'))).toEqual([]);
	});

	it('detects text nodes and text attributes, and ignores expressions and symbols', () => {
		const source = [
			"<script>const a = 'Hola';</script>",
			'<h1>Analizando</h1>',
			'<p>',
			'	Texto en',
			'	dos líneas',
			'</p>',
			'<Button aria-label="Cerrar">{t.close}</Button>',
			'<span>{pct} · {`${a} b`}</span>',
			'<span class="percent bz-mono" data-testid="scan-percent">—</span>',
			'<Icon size="18" />'
		].join('\n');
		expect(findLiteralTexts(source)).toEqual([
			'text «Analizando»',
			'text «Texto en dos líneas»',
			'aria-label="Cerrar"'
		]);
	});
});
