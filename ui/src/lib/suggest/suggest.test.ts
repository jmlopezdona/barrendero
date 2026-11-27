import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import type { Suggestion } from '#lib/ipc/types.ts';
import {
	confirmRows,
	groupsOf,
	inScreenOrder,
	isSelected,
	onlySafe,
	select,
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
			checked: true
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
