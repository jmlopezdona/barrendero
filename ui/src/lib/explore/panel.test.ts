import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { createMockBackend } from '#lib/ipc/mock.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { View } from '#lib/ipc/types.ts';
import { EMPTY_CART, chainOfChild, toggle, type Cart } from './cart.ts';
import { listKey } from './list-keys.ts';
import { blockTarget, panel, rowCard, rowTarget } from './panel.ts';
import { Explorer, LIST_LIMIT, blockOf, selectionOfBlock } from './state.svelte.ts';

const NBSP = '\u00a0';
const mac = new MockTree(TREE_FIXTURES.macos);
const win = new MockTree(TREE_FIXTURES.windows);
const edge = new MockTree(TREE_FIXTURES['edge-cases']);
const idIn = (tree: MockTree, name: string) => tree.nodes.findIndex((n) => n.name === name);
const focusOf = (tree: MockTree, id: number, name: string) => ({
	name,
	bytes: tree.nodes[id].totalBytes,
	kind: tree.nodes[id].kind
});
const view = (tree: MockTree, id: number): View => tree.view(id, 4, MIN_FRACTION);

describe('padlocks in the panel (add-protected-paths)', () => {
	it('rows of protected children are locked and say so; loose files never', () => {
		const p = panel(es, 'es', mac.children(0, LIST_LIMIT), focusOf(mac, 0, 'Macintosh HD'));
		const locked = p.rows.filter((row) => row.locked).map((row) => row.name);
		expect(locked).toEqual(
			expect.arrayContaining(['Users', 'Applications', 'System', 'Library', 'private'])
		);
		const system = p.rows.find((row) => row.name === 'System')!;
		expect(system.label).toMatch(/, protegida$/);
		const home = idIn(win, 'jomalopez');
		const q = panel(en, 'en', win.children(home, LIST_LIMIT), focusOf(win, home, 'jomalopez'));
		const byName = Object.fromEntries(q.rows.map((row) => [row.name, row.locked]));
		expect(byName).toMatchObject({ AppData: true, Downloads: true, source: false });
		expect(q.rows.find((row) => row.dim)?.locked ?? false).toBe(false);
		const appdata = q.rows.find((row) => row.name === 'AppData')!;
		expect(appdata.label).toMatch(/, protected$/);
		expect(rowCard(en, 'en', view(win, home), appdata, 'C:\\', undefined).protected).toBe(true);
	});
});

describe('marks in the panel (add-deletion-cart)', () => {
	// ~/Library (since add-suggestions-screen there is also a CoreSimulator/Caches in the tree).
	const lib = mac.nodes.findIndex(
		(n) => n.name === 'Library' && n.parent !== null && mac.nodes[n.parent].name === 'jomalopez'
	);
	const libView = view(mac, lib);
	const chain = chainOfChild(libView);
	const libPanel = (cart: Cart, t = es, language: 'es' | 'en' = 'es') =>
		panel(t, language, mac.children(lib, LIST_LIMIT), focusOf(mac, lib, 'Library'), cart, chain);
	const row = (p: ReturnType<typeof libPanel>, name: string) =>
		p.rows.find((r) => r.name === name)!;

	it('rows are markable, except the loose files, and say when they are marked', () => {
		const before = libPanel(EMPTY_CART);
		const caches = row(before, 'Caches');
		expect(caches).toMatchObject({ marked: false, inherited: false, reason: undefined });
		const other = before.rows.find((r) => r.dim)!;
		expect(other).toMatchObject({ target: undefined, reason: 'loose', marked: false });
		const after = libPanel(toggle(EMPTY_CART, caches.target!));
		expect(row(after, 'Caches')).toMatchObject({
			marked: true,
			inherited: false,
			reason: undefined
		});
		expect(row(after, 'Caches').label).toMatch(/, marcada$/);
		const english = libPanel(toggle(EMPTY_CART, caches.target!), en, 'en');
		expect(row(english, 'Caches').label).toMatch(/, marked$/);
	});

	it('inside a marked folder, rows are checked, disabled and struck through', () => {
		const developer = row(libPanel(EMPTY_CART), 'Developer').target!;
		const cart = toggle(EMPTY_CART, developer);
		const dev = developer.id!;
		const inside = panel(
			es,
			'es',
			mac.children(dev, LIST_LIMIT),
			focusOf(mac, dev, 'Developer'),
			cart,
			chainOfChild(view(mac, dev))
		);
		for (const r of inside.rows) expect(r).toMatchObject({ marked: true, inherited: true });
		expect(inside.rows.filter((r) => !r.dim).every((r) => r.reason === 'inside')).toBe(true);
	});

	it('protected rows cannot be marked', () => {
		const p = panel(
			es,
			'es',
			mac.children(0, LIST_LIMIT),
			focusOf(mac, 0, 'Macintosh HD'),
			EMPTY_CART,
			[0]
		);
		expect(row(p, 'System').reason).toBe('protected');
		expect(row(p, 'Users').reason).toBe('protected');
	});
});

describe('panel (add-folder-panel, D5)', () => {
	it('the root of macOS: title, count and rows largest first with their share', () => {
		const p = panel(es, 'es', mac.children(0, LIST_LIMIT), focusOf(mac, 0, 'Macintosh HD'));
		expect(p.title).toBe('Dentro de Macintosh HD');
		const loose = mac.nodes[0].ownBytes > 0 ? 1 : 0;
		expect(p.count).toBe(`${mac.nodes[0].children.length + loose} elementos`);
		expect(p.rows[0]).toMatchObject({ name: 'Users', color: 'kind.docs', dim: false });
		expect(p.rows[0].enter).toBe(idIn(mac, 'Users'));
		expect(p.rows[0].fraction).toBeCloseTo(
			mac.nodes[idIn(mac, 'Users')].totalBytes / mac.nodes[0].totalBytes
		);
		expect(p.rest).toBeUndefined();
		expect(p.listLabel).toBe('Contenido de Macintosh HD');
	});

	it('the loose files go among the children by size, dimmed, and count as one item', () => {
		const library = mac.nodes.findIndex((n) => n.name === 'Library' && n.kind === 'cache');
		const children = mac.children(library, LIST_LIMIT);
		const p = panel(es, 'es', children, focusOf(mac, library, 'Library'));
		const other = p.rows.findIndex((r) => r.dim);
		expect(p.rows[other]).toMatchObject({
			key: 'other',
			name: 'Otros ficheros',
			selection: { otherOf: library },
			enter: undefined
		});
		expect(p.rows[other].label).toMatch(/^Otros ficheros, /);
		p.rows.forEach((row, i) => {
			if (i > 0) expect(p.rows[i - 1].bytes).toBeGreaterThanOrEqual(row.bytes);
		});
		expect(p.count).toBe(`${children.total + 1} elementos`);
	});

	it('icons: a folder for every folder, empty or not, a file for files, none for the loose files', () => {
		const p = panel(es, 'es', edge.children(0, LIST_LIMIT), focusOf(edge, 0, 'Casos extremos'));
		const empty = p.rows.find((r) => r.name === 'Carpeta vacía')!;
		expect(empty).toMatchObject({ icon: 'folder', enter: undefined });
		expect(p.rows.find((r) => r.name === 'Profundo')).toMatchObject({ icon: 'folder' });
		expect(p.rows.find((r) => r.dim)!.icon).toBeUndefined();
		const downloads = mac.nodes.findIndex((n) => n.name === 'Downloads');
		const d = panel(
			es,
			'es',
			mac.children(downloads, LIST_LIMIT),
			focusOf(mac, downloads, 'Downloads')
		);
		expect(d.rows.find((r) => r.file)!.icon).toBe('file');
	});

	it('a large file cannot be entered and is read as a file', () => {
		const downloads = mac.nodes.findIndex((n) => n.name === 'Downloads');
		const p = panel(
			es,
			'es',
			mac.children(downloads, LIST_LIMIT),
			focusOf(mac, downloads, 'Downloads')
		);
		const film = p.rows.find((r) => r.file)!;
		expect(film.enter).toBeUndefined();
		expect(film.label).toBe(`Fichero entrevista-completa.mov, 12,1${NBSP}GB`);
	});

	it('2.000 children: 200 rows, «2.000 elementos» and a footer with the rest', () => {
		const many = idIn(edge, 'Miles de carpetas');
		const p = panel(
			es,
			'es',
			edge.children(many, LIST_LIMIT),
			focusOf(edge, many, 'Miles de carpetas')
		);
		expect(p.rows).toHaveLength(200);
		expect(p.count).toBe('2.000 elementos');
		expect(p.rest).toEqual({ label: 'y 1.800 más', size: `9,0${NBSP}GB` });
		const enP = panel(
			en,
			'en',
			edge.children(many, LIST_LIMIT),
			focusOf(edge, many, 'Miles de carpetas')
		);
		expect(enP.count).toBe('2,000 items');
		expect(enP.rest?.label).toBe('and 1,800 more');
		expect(enP.title).toBe('Inside Miles de carpetas');
	});

	it('an empty folder: no rows and no count', () => {
		const empty = idIn(edge, 'Carpeta vacía');
		const p = panel(
			es,
			'es',
			edge.children(empty, LIST_LIMIT),
			focusOf(edge, empty, 'Carpeta vacía')
		);
		expect(p.rows).toEqual([]);
		expect(p.count).toBeUndefined();
	});

	it('the card of a row: path of the focus plus its name, share of the disk', () => {
		const users = idIn(mac, 'Users');
		const v = view(mac, users);
		const p = panel(es, 'es', mac.children(users, LIST_LIMIT), focusOf(mac, users, 'Users'));
		const card = rowCard(es, 'es', v, p.rows[0], '/', 1_000_000_000_000);
		expect(card.path).toBe(`/Users/${p.rows[0].name}`);
		expect(card.detail).toMatch(/ del disco · Documentos$/);
		const local = idIn(win, 'Local');
		const wv = view(win, local);
		const wp = panel(es, 'es', win.children(local, LIST_LIMIT), focusOf(win, local, 'Local'));
		expect(rowCard(es, 'es', wv, wp.rows[0], 'C:\\', undefined).path).toBe(
			`C:\\Users\\jomalopez\\AppData\\Local\\${wp.rows[0].name}`
		);
	});

	it('the menu acts on the folder of the loose files, with its path', () => {
		const library = mac.nodes.findIndex((n) => n.name === 'Library' && n.kind === 'cache');
		const v = view(mac, library);
		const p = panel(es, 'es', mac.children(library, LIST_LIMIT), focusOf(mac, library, 'Library'));
		const other = p.rows.find((r) => r.dim)!;
		expect(rowTarget(v, other, '/', 'Library')).toEqual({
			header: { name: 'Otros ficheros', size: other.size, path: '/Users/jomalopez/Library' },
			node: library,
			name: 'Library'
		});
		const otherBlock = v.nodes.findIndex((n) => n.other && n.parent === 0);
		const target = blockTarget(es, 'es', v, otherBlock, {
			name: 'Macintosh HD',
			path: '/',
			isRoot: false
		});
		expect(target.node).toBe(library);
		expect(target.header.path).toBe('/Users/jomalopez/Library');
		const dev = v.nodes.findIndex((n) => n.name === 'Developer');
		expect(
			blockTarget(es, 'es', v, dev, { name: 'Macintosh HD', path: '/', isRoot: false })
		).toMatchObject({
			node: v.nodes[dev].id,
			header: { name: 'Developer', path: '/Users/jomalopez/Library/Developer' }
		});
	});
});

describe('keyboard of the list', () => {
	it('arrows, Home and End move inside the list; Intro enters only a folder; Backspace goes up', () => {
		expect(listKey('ArrowDown', 0, 5, true)).toEqual({ type: 'select', index: 1 });
		// Espacio marks the row (add-deletion-cart).
		expect(listKey(' ', 2, 5, false)).toEqual({ type: 'mark', index: 2 });
		expect(listKey('ArrowDown', 4, 5, true)).toEqual({ type: 'select', index: 4 });
		expect(listKey('ArrowUp', 0, 5, true)).toEqual({ type: 'select', index: 0 });
		expect(listKey('Home', 3, 5, true)).toEqual({ type: 'select', index: 0 });
		expect(listKey('End', 0, 5, true)).toEqual({ type: 'select', index: 4 });
		expect(listKey('Enter', 2, 5, true)).toEqual({ type: 'enter', index: 2 });
		expect(listKey('Enter', 2, 5, false)).toBeUndefined();
		expect(listKey('Backspace', 2, 5, false)).toEqual({ type: 'up' });
		expect(listKey('Backspace', 2, 5, false, true)).toBeUndefined();
		expect(listKey('a', 2, 5, true)).toBeUndefined();
		expect(listKey('ArrowDown', 0, 0, true)).toBeUndefined();
	});
});

describe('selection shared by the icicle and the list (D5)', () => {
	it('blocks and selections map both ways; a child without block has no index', () => {
		const library = mac.nodes.findIndex((n) => n.name === 'Library' && n.kind === 'cache');
		const v = view(mac, library);
		v.nodes.forEach((_, i) => expect(blockOf(v, selectionOfBlock(v, i))).toBe(i));
		expect(blockOf(v, { node: 99_999 })).toBeUndefined();
		const many = idIn(edge, 'Miles de carpetas');
		const ev = view(edge, many);
		expect(blockOf(ev, { node: edge.nodes[many].children[0] })).toBeUndefined();
	});

	it('the Explorer loads the children with the view and selects from either side', async () => {
		const queue: (() => void)[] = [];
		const backend = createMockBackend('macos', {
			scenario: 'instant',
			tree: 'edge-cases',
			clock: {
				every: () => () => {},
				after: (_ms, run) => {
					queue.push(run);
					return () => {};
				}
			}
		});
		const id = await backend.startScan('/', () => {});
		while (queue.length) queue.shift()?.();
		const explorer = new Explorer(backend, id);
		await explorer.load();
		expect(explorer.children?.node).toBe(0);
		expect(explorer.selected).toBe(0);

		const many = idIn(edge, 'Miles de carpetas');
		await explorer.focus(many);
		expect(explorer.children?.items).toHaveLength(LIST_LIMIT);
		expect(explorer.selection).toEqual({ node: many });
		explorer.selectNode({ node: explorer.children!.items[2].id });
		expect(explorer.selected).toBeUndefined();
		explorer.select(0);
		expect(explorer.selection).toEqual({ node: many });
	});
});
