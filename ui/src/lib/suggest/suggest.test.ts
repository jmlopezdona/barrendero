import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import type { Recommendation, Suggestion } from '#lib/ipc/types.ts';
import {
	claudeCardsOf,
	claudeConfirmRows,
	claudeKey,
	claudePathOf,
	isClaudeSelected,
	pruneClaude,
	selectedClaudeOf,
	confirmRows,
	groupsOf,
	inScreenOrder,
	isSelected,
	onlySafe,
	select,
	selectable,
	selectedOf,
	selectNone,
	summaryOf
} from './suggest.ts';

const HOME = '/Users/jomalopez';

/** `formatBytes` joins number and unit with a no-break space; the expectations use a plain one. */
function plain<T>(value: T): T {
	return JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' ')) as T;
}
const GB = 1_000_000_000;

function suggestion(over: Partial<Suggestion> & Pick<Suggestion, 'rule'>): Suggestion {
	return {
		group: 'dev',
		safety: 'safe',
		nodes: [1],
		bytes: GB,
		folders: 1,
		commonPath: `${HOME}/Library/Caches`,
		olderThanDays: null,
		excluded: { unreadable: 0, protected: 0, protectedBytes: 0 },
		...over
	};
}

const derived = suggestion({
	rule: 'xcode-derived-data',
	bytes: 41.2 * GB,
	nodes: [10, 11, 12],
	commonPath: `${HOME}/Library/Developer/DerivedData`
});
const nodeModules = suggestion({
	rule: 'node-modules',
	bytes: 18.4 * GB,
	nodes: Array.from({ length: 23 }, (_, i) => 100 + i),
	folders: 23,
	commonPath: `${HOME}/Development`,
	olderThanDays: 60
});
const archives = suggestion({
	rule: 'xcode-archives',
	safety: 'review',
	bytes: 3.2 * GB,
	commonPath: `${HOME}/Library/Developer/Archives`
});
const caches = suggestion({
	rule: 'user-caches',
	group: 'caches',
	bytes: 29.4 * GB,
	nodes: Array.from({ length: 312 }, (_, i) => 1000 + i)
});
const items = [derived, caches, nodeModules, archives];

describe('selection', () => {
	it('selects the safe ones and not «Revisar» until the user decides', () => {
		expect(isSelected({}, derived)).toBe(true);
		expect(isSelected({}, archives)).toBe(false);
		const chosen = select(select({}, 'xcode-archives', true), 'xcode-derived-data', false);
		expect(selectedOf(items, chosen).map((s) => s.rule)).toEqual([
			'user-caches',
			'node-modules',
			'xcode-archives'
		]);
	});

	it('«Solo las seguras» and «Ninguna»', () => {
		const mixed = { 'xcode-archives': true, 'user-caches': false };
		expect(selectedOf(items, onlySafe(items, mixed)).map((s) => s.rule)).toEqual([
			'xcode-derived-data',
			'user-caches',
			'node-modules'
		]);
		expect(selectedOf(items, selectNone(items, mixed))).toEqual([]);
	});

	it('keeps the choice of a rule that is gone for when it comes back', () => {
		const chosen = select({}, 'node-modules', false);
		expect(selectedOf([derived], chosen)).toEqual([derived]);
		expect(isSelected(chosen, nodeModules)).toBe(false);
	});
});

describe('groups', () => {
	it('in their order, without empty ones, each by size with its total', () => {
		const groups = plain(groupsOf(items, {}, es.suggest, 'es', HOME));
		expect(groups.map((g) => [g.name, g.total])).toEqual([
			['Desarrollo', '62,8 GB'],
			['Cachés', '29,4 GB']
		]);
		expect(groups[0].cards.map((c) => c.rule)).toEqual([
			'xcode-derived-data',
			'node-modules',
			'xcode-archives'
		]);
	});

	it('a card with its title, badge, folder with ~, explanation and size', () => {
		const [dev] = plain(groupsOf(items, {}, es.suggest, 'es', HOME));
		expect(dev.cards[1]).toEqual({
			rule: 'node-modules',
			title: 'node_modules (23 carpetas)',
			safety: 'safe',
			badge: 'Seguro',
			path: '~/Development',
			pathText: '~/Development',
			explanation:
				'Se reinstalan con npm install. Ninguna se ha modificado en los últimos 60 días.',
			size: '18,4 GB',
			checked: true,
			blocked: false,
			excludedText: undefined,
			action: undefined
		});
		expect(dev.cards[2]).toMatchObject({ badge: 'Revisar', checked: false });
	});

	it('in English, with English numbers', () => {
		const [dev] = plain(groupsOf(items, {}, en.suggest, 'en', HOME));
		expect(dev.name).toBe('Development');
		expect(dev.total).toBe('62.8 GB');
		expect(dev.cards[1]).toMatchObject({
			title: 'node_modules (23 folders)',
			badge: 'Safe',
			size: '18.4 GB'
		});
	});

	it('Windows folders are shown whole, long ones cut in the middle', () => {
		const temp = suggestion({
			rule: 'user-temp',
			group: 'system',
			commonPath: 'C:\\Users\\jomalopez\\AppData\\Local\\Temp'
		});
		const deep = suggestion({
			rule: 'user-logs',
			group: 'system',
			bytes: 0.5 * GB,
			commonPath: `${HOME}/${'carpeta-muy-larga/'.repeat(8)}Logs`
		});
		const [system] = groupsOf([temp, deep], {}, es.suggest, 'es', 'C:\\Users\\jomalopez');
		expect(system.name).toBe('Sistema y apps');
		expect(system.cards[0].path).toBe('C:\\Users\\jomalopez\\AppData\\Local\\Temp');
		expect(system.cards[1].pathText).toContain('…');
		expect(system.cards[1].pathText.endsWith('/Logs')).toBe(true);
	});

	it('a rule the UI does not know shows its id and no explanation', () => {
		const [dev] = groupsOf([suggestion({ rule: 'docker-images' })], {}, es.suggest, 'es', HOME);
		expect(dev.cards[0]).toMatchObject({ title: 'docker-images', explanation: undefined });
	});
});

describe('summary', () => {
	const space = { available: 212.4 * GB, trash: 6.8 * GB, trashName: 'Papelera' };

	it('counts the Trash like the drive bar of the Explorer', () => {
		const summary = plain(summaryOf(items, {}, space, es.suggest, 'es'));
		expect(summary.total).toBe('89,0 GB');
		expect(summary.detail).toBe(
			'3 de 4 sugerencias · hasta 308 GB libres al borrarlas y vaciar la Papelera'
		);
		expect(summary.empty).toBe(false);
		expect(summary.announce).toBe('Seleccionado: 89,0 GB, 3 de 4 sugerencias');
	});

	it('without anything in the Trash, or without a drive', () => {
		expect(plain(summaryOf(items, {}, { ...space, trash: 0 }, es.suggest, 'es')).detail).toBe(
			'3 de 4 sugerencias · hasta 301 GB libres al borrarlas'
		);
		expect(summaryOf(items, {}, undefined, es.suggest, 'es').detail).toBe('3 de 4 sugerencias');
	});

	it('nothing selected', () => {
		const summary = plain(summaryOf(items, selectNone(items, {}), space, es.suggest, 'es'));
		expect(summary).toMatchObject({
			total: '0 B',
			empty: true,
			detail: '0 de 4 sugerencias · marca las que quieras borrar'
		});
	});

	it('in English', () => {
		const summary = plain(summaryOf(items, {}, { ...space, trashName: 'Trash' }, en.suggest, 'en'));
		expect(summary.detail).toBe(
			'3 of 4 suggestions · up to 308 GB free after deleting them and emptying the Trash'
		);
	});
});

describe('screen order', () => {
	it('by group, then the largest first', () => {
		expect(inScreenOrder(items).map((s) => s.rule)).toEqual([
			'xcode-derived-data',
			'node-modules',
			'xcode-archives',
			'user-caches'
		]);
	});
});

describe('confirmation rows', () => {
	it('one row per suggestion, with how many folders or items', () => {
		const rows = confirmRows([derived, nodeModules, caches], es.suggest, 'es', HOME);
		expect(rows).toEqual([
			{
				title: 'Xcode DerivedData',
				path: '~/Library/Developer/DerivedData',
				text: '~/Library/Developer/DerivedData',
				detail: '3 elementos',
				bytes: 41.2 * GB
			},
			{
				title: 'node_modules',
				path: '~/Development',
				text: '~/Development',
				detail: '23 carpetas',
				bytes: 18.4 * GB
			},
			{
				title: 'Cachés de usuario',
				path: '~/Library/Caches',
				text: '~/Library/Caches',
				detail: '312 elementos',
				bytes: 29.4 * GB
			}
		]);
	});

	it('a single folder has no detail; in English, «folders»', () => {
		expect(confirmRows([archives], es.suggest, 'es', HOME)[0].detail).toBeUndefined();
		expect(confirmRows([nodeModules], en.suggest, 'en', HOME)[0].detail).toBe('23 folders');
	});
});

describe('what the rules left out (add-suggestion-exclusions)', () => {
	const none = { unreadable: 0, protected: 0, protectedBytes: 0 };
	const cachesLocked = suggestion({
		...caches,
		excluded: { unreadable: 12, protected: 0, protectedBytes: 0 }
	});
	const homeProtected = suggestion({
		rule: 'user-temp',
		group: 'system',
		bytes: 9.8 * GB,
		excluded: { unreadable: 0, protected: 1, protectedBytes: 2.1 * GB }
	});
	const both = suggestion({
		rule: 'user-temp',
		group: 'system',
		excluded: { unreadable: 3, protected: 2, protectedBytes: 2.1 * GB }
	});
	const logsBlocked = suggestion({
		rule: 'user-logs',
		group: 'system',
		nodes: [],
		bytes: 0,
		commonPath: `${HOME}/Library/Logs`,
		excluded: { unreadable: 1, protected: 0, protectedBytes: 0 }
	});
	const updateBlocked = suggestion({
		rule: 'windows-update',
		group: 'system',
		nodes: [],
		bytes: 0,
		commonPath: 'C:\\Windows\\SoftwareDistribution\\Download',
		excluded: { unreadable: 0, protected: 1, protectedBytes: 7.2 * GB }
	});
	const card = (s: typeof derived, lang: 'es' | 'en' = 'es') =>
		plain(groupsOf([s], {}, lang === 'es' ? es.suggest : en.suggest, lang, HOME))[0].cards[0];

	it('a card with 12 folders without permission, with the notices', () => {
		expect(card(cachesLocked)).toMatchObject({
			blocked: false,
			checked: true,
			excludedText: 'Sin contar 12 carpetas sin permiso',
			action: 'notices'
		});
		expect(card(cachesLocked, 'en')).toMatchObject({
			excludedText: 'Not counting 12 folders without permission',
			action: 'notices'
		});
	});

	it('protected ones say their size and offer no permissions', () => {
		expect(card(homeProtected)).toMatchObject({
			excludedText: 'Sin contar 1 carpeta protegida · 2,1 GB'
		});
		expect(
			groupsOf([homeProtected], {}, es.suggest, 'es', HOME)[0].cards[0].action
		).toBeUndefined();
		expect(card(homeProtected, 'en').excludedText).toBe('Not counting 1 protected folder · 2.1 GB');
	});

	it('both reasons, joined with «y»', () => {
		expect(card(both)).toMatchObject({
			excludedText: 'Sin contar 3 carpetas sin permiso y 2 carpetas protegidas · 2,1 GB',
			action: 'notices'
		});
		expect(card(both, 'en').excludedText).toBe(
			'Not counting 3 folders without permission and 2 protected folders · 2.1 GB'
		);
	});

	it('without nodes because it could not be read: no checkbox, with the notices', () => {
		expect(card(logsBlocked)).toMatchObject({
			blocked: true,
			checked: false,
			excludedText: 'No se ha podido leer: 1 carpeta sin permiso',
			action: 'notices'
		});
		expect(card(logsBlocked, 'en').excludedText).toBe(
			'Couldn’t be read: 1 folder without permission'
		);
	});

	it('without nodes because it is protected: Windows Update', () => {
		const [system] = plain(groupsOf([updateBlocked], {}, es.suggest, 'es', 'C:\\Users\\jomalopez'));
		expect(system.total).toBe('');
		expect(system.cards[0]).toMatchObject({
			title: 'Caché de Windows Update',
			blocked: true,
			excludedText: 'Protegida: no se puede borrar · 7,2 GB'
		});
		expect(
			groupsOf([updateBlocked], {}, es.suggest, 'es', HOME)[0].cards[0].action
		).toBeUndefined();
		expect(card(updateBlocked, 'en').excludedText).toBe('Protected: can’t be deleted · 7.2 GB');
		expect(
			card(suggestion({ ...updateBlocked, excluded: { ...updateBlocked.excluded, protected: 2 } }))
				.excludedText
		).toBe('2 carpetas protegidas: no se pueden borrar · 7,2 GB');
		expect(card(suggestion({ ...logsBlocked, excluded: { ...both.excluded } })).excludedText).toBe(
			'No se puede sugerir: 3 carpetas sin permiso y 2 carpetas protegidas · 2,1 GB'
		);
	});

	it('nothing left out, no line', () => {
		expect(card(suggestion({ ...caches, excluded: none })).excludedText).toBeUndefined();
	});

	it('one without nodes is never selected nor counted, and goes last in its group', () => {
		const all = [...items, logsBlocked, homeProtected];
		expect(selectable(logsBlocked)).toBe(false);
		expect(isSelected({ 'user-logs': true }, logsBlocked)).toBe(false);
		expect(selectedOf(all, onlySafe(all, {})).map((s) => s.rule)).not.toContain('user-logs');
		expect(onlySafe(all, {})).not.toHaveProperty('user-logs');
		expect(selectNone(all, {})).not.toHaveProperty('user-logs');
		const summary = plain(summaryOf(all, {}, undefined, es.suggest, 'es'));
		expect(summary.detail).toBe('4 de 5 sugerencias');
		const system = plain(groupsOf(all, {}, es.suggest, 'es', HOME)).find(
			(g) => g.group === 'system'
		)!;
		expect(system.cards.map((c) => c.rule)).toEqual(['user-temp', 'user-logs']);
		expect(system.total).toBe('9,8 GB');
		expect(inScreenOrder([logsBlocked, homeProtected]).map((s) => s.rule)).toEqual([
			'user-temp',
			'user-logs'
		]);
	});
});

// --- Claude's recommendations for the drive (add-ai-drive-analysis, D7) ---

function rec(
	over: Partial<Recommendation> & Pick<Recommendation, 'node' | 'path'>
): Recommendation {
	return {
		bytes: GB,
		action: 'delete',
		safety: 'review',
		reason: 'Porque sí.',
		protected: false,
		...over
	};
}

const installers = rec({ node: 50, path: '~/Downloads/Instaladores', bytes: 12 * GB });
const docker = rec({
	node: 51,
	path: '~/Library/Application Support/Docker',
	bytes: 22.6 * GB,
	action: 'review'
});
const safeTemp = rec({ node: 52, path: '~/tmp', action: 'deleteContents', safety: 'safe' });
const privateFolder = rec({
	node: 53,
	path: '/private',
	action: 'review',
	protected: true,
	bytes: 31.7 * GB
});
const old = rec({ node: 54, path: '~/Development/archivo-2022', action: 'move' });
const recs = [installers, docker, safeTemp, privateFolder, old];

describe('Claude in the selection', () => {
	it('never comes selected, not even a «Seguro» one', () => {
		expect(recs.map((r) => isClaudeSelected({}, r))).toEqual([false, false, false, false, false]);
		expect(selectedClaudeOf(recs, {})).toEqual([]);
	});

	it('is selected only by the user, and only with a checkbox', () => {
		const selection = {
			[claudeKey(50)]: true,
			[claudeKey(53)]: true,
			[claudeKey(54)]: true
		};
		expect(selectedClaudeOf(recs, selection)).toEqual([installers]);
	});

	it('«Solo las seguras» selects the safe rules and nothing of Claude', () => {
		const selection = { [claudeKey(50)]: true, [claudeKey(52)]: true };
		const next = onlySafe(items, selection);
		expect(selectedClaudeOf(recs, next)).toEqual([]);
		expect(selectedOf(items, next).map((s) => s.rule)).toEqual([
			'xcode-derived-data',
			'user-caches',
			'node-modules'
		]);
	});

	it('«Ninguna» also takes Claude out', () => {
		const next = selectNone(items, { [claudeKey(50)]: true });
		expect(selectedClaudeOf(recs, next)).toEqual([]);
		expect(selectedOf(items, next)).toEqual([]);
	});

	it('a recommendation gone from the report leaves the selection', () => {
		const selection = { [claudeKey(50)]: true, [claudeKey(51)]: true, 'node-modules': false };
		const next = pruneClaude(selection, [docker]);
		expect(next).toEqual({ [claudeKey(51)]: true, 'node-modules': false });
	});

	it("the summary counts both, and how many are Claude's", () => {
		const space = { available: 200 * GB, trash: 0, trashName: 'Papelera' };
		const none = plain(summaryOf(items, {}, space, es.suggest, 'es', recs));
		// 4 rules + 3 of Claude with a checkbox; the safe rules selected, nothing of Claude.
		expect(none.detail.startsWith('3 de 7 sugerencias')).toBe(true);
		expect(none.claude).toBe(0);
		const one = plain(summaryOf(items, { [claudeKey(50)]: true }, space, es.suggest, 'es', recs));
		expect(one.detail.startsWith('4 de 7 sugerencias')).toBe(true);
		expect(one.claude).toBe(1);
		expect(one.bytes).toBeCloseTo((41.2 + 29.4 + 18.4 + 12) * GB);
		// Only Claude's selected: «Revisar y borrar…» is enabled.
		const only = summaryOf(items, selectNone(items, {}), space, es.suggest, 'es', recs);
		expect(only.empty).toBe(true);
		const claudeOnly = summaryOf(
			items,
			{ ...selectNone(items, {}), [claudeKey(51)]: true },
			space,
			es.suggest,
			'es',
			recs
		);
		expect(claudeOnly.empty).toBe(false);
		expect(es.ai.drive.includes(1, '1')).toBe('Incluye 1 sugerencia de Claude');
		expect(en.ai.drive.includes(2, '2')).toBe('Includes 2 Claude suggestions');
	});
});

describe('Claude cards and rows', () => {
	it('show the folder, its path, the action and why; no checkbox when protected or advice', () => {
		const cards = plain(claudeCardsOf(recs, { [claudeKey(50)]: true }, es, 'es', HOME));
		expect(cards.map((c) => [c.title, c.verb, c.blocked, c.checked])).toEqual([
			['Instaladores', 'Borrar', false, true],
			['Docker', undefined, false, false],
			['tmp', 'Vaciar su contenido', false, false],
			['private', 'Protegida: no se puede borrar', true, false],
			['archivo-2022', 'Mover a otro disco', true, false]
		]);
		expect(cards[0].size).toBe('12,0 GB');
		expect(cards[0].badge).toBe('Revisar');
		expect(cards[2].badge).toBe('Seguro');
		expect(cards[3].locked).toBe(true);
		expect(cards[4].locked).toBe(false);
		const english = claudeCardsOf([docker], {}, en, 'en', HOME);
		expect(english[0].badge).toBe('Review');
	});

	it('show Windows paths in full, with backslashes', () => {
		const home = 'C:\\Users\\jomalopez';
		expect(claudePathOf('~\\AppData\\Local\\Docker', home)).toBe(
			'C:\\Users\\jomalopez\\AppData\\Local\\Docker'
		);
		expect(claudePathOf('C:\\Windows', home)).toBe('C:\\Windows');
		expect(claudePathOf('~', home)).toBe(home);
		// macOS keeps `~`, as the cards of the rules.
		expect(claudePathOf('~/Library', HOME)).toBe('~/Library');
		const [card] = claudeCardsOf(
			[rec({ node: 1, path: '~\\Downloads\\Instaladores' })],
			{},
			es,
			'es',
			home
		);
		expect(card.title).toBe('Instaladores');
		expect(card.path).toBe('C:\\Users\\jomalopez\\Downloads\\Instaladores');
	});

	it("one row per Claude recommendation in the confirmation, marked as Claude's", () => {
		expect(claudeConfirmRows([installers], HOME)).toEqual([
			{
				title: 'Instaladores',
				path: '~/Downloads/Instaladores',
				text: '~/Downloads/Instaladores',
				bytes: 12 * GB,
				claude: true
			}
		]);
	});
});
