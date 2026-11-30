import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { createMockBackend } from '#lib/ipc/mock.ts';
import { MIN_FRACTION, MockTree, TREE_FIXTURES } from '#lib/ipc/mock-tree.ts';
import type { Backend, ScanEvent, TrashInfo, View } from '#lib/ipc/types.ts';
import { DEPTH, Explorer, TREEMAP_DEPTH } from './state.svelte.ts';
import {
	blockLabel,
	crumbs,
	headerMeta,
	legendItems,
	nodePath,
	scannedAgo,
	selectionCard
} from './texts.ts';

const NBSP = '\u00a0';
const mac = new MockTree(TREE_FIXTURES.macos);
const win = new MockTree(TREE_FIXTURES.windows);
const viewOf = (tree: MockTree, focus = tree.root, depth = 4) =>
	tree.view(focus, depth, MIN_FRACTION);
const idOf = (view: View, name: string) => view.nodes.find((n) => n.name === name)!.id!;
const indexOf = (view: View, name: string) => view.nodes.findIndex((n) => n.name === name);

/** Focus on `names` one after the other, from the root. */
function walk(tree: MockTree, ...names: string[]): View {
	let view = viewOf(tree);
	for (const name of names) view = viewOf(tree, idOf(view, name));
	return view;
}

describe('paths', () => {
	it('builds macOS paths from the ancestors and the view', () => {
		const view = walk(mac, 'Users', 'jomalopez');
		expect(nodePath(view, 0, '/')).toBe('/Users/jomalopez');
		const film = view.nodes.findIndex((n) => n.name === 'entrevista-completa.mov');
		expect(nodePath(view, film, '/')).toBe('/Users/jomalopez/Downloads/entrevista-completa.mov');
		expect(nodePath(viewOf(mac), 0, '/')).toBe('/');
	});

	it('builds Windows paths with backslashes', () => {
		const view = walk(win, 'Users', 'jomalopez');
		expect(nodePath(view, indexOf(view, 'AppData'), 'C:\\')).toBe('C:\\Users\\jomalopez\\AppData');
		expect(nodePath(viewOf(win), 0, 'C:\\')).toBe('C:\\');
	});

	it('gives loose files the path of their folder', () => {
		const view = walk(mac, 'Users', 'jomalopez', 'Downloads');
		const loose = view.nodes.findIndex((n) => n.other);
		expect(nodePath(view, loose, '/')).toBe('/Users/jomalopez/Downloads');
	});

	it('names the root of the breadcrumbs as the drive', () => {
		const view = walk(mac, 'Users', 'jomalopez');
		expect(crumbs(view, 'Macintosh HD').map((c) => c.label)).toEqual([
			'Macintosh HD',
			'Users',
			'jomalopez'
		]);
	});
});

describe('selection card', () => {
	const disk = 994.7e9;

	it('says whether the selection is protected (add-protected-paths)', () => {
		const root = { name: 'Macintosh HD', path: '/', isRoot: true };
		const view = viewOf(mac);
		expect(selectionCard(es, 'es', view, 0, root, disk).protected).toBe(true);
		expect(selectionCard(es, 'es', view, indexOf(view, 'System'), root, disk).protected).toBe(true);
		const lib = walk(mac, 'Users', 'jomalopez', 'Library');
		expect(selectionCard(es, 'es', lib, 0, root, disk).protected).toBe(true);
		expect(selectionCard(es, 'es', lib, indexOf(lib, 'Caches'), root, disk).protected).toBe(false);
	});

	it('shows the root as the drive with its share of the disk and kind', () => {
		const view = viewOf(mac);
		const card = selectionCard(
			es,
			'es',
			view,
			0,
			{ name: 'Macintosh HD', path: '/', isRoot: true },
			disk
		);
		expect(card).toMatchObject({
			name: 'Macintosh HD',
			path: '/',
			color: 'kind.sys',
			isFile: false
		});
		expect(card.detail).toBe(`78,1${NBSP}% del disco · Sistema`);
	});

	it('shows a large file in English', () => {
		const view = walk(mac, 'Users', 'jomalopez', 'Downloads');
		const i = indexOf(view, 'entrevista-completa.mov');
		const card = selectionCard(
			en,
			'en',
			view,
			i,
			{ name: 'Macintosh HD', path: '/', isRoot: false },
			disk
		);
		expect(card).toMatchObject({
			path: '/Users/jomalopez/Downloads/entrevista-completa.mov',
			size: `12.1${NBSP}GB`,
			detail: '1.2% of disk · Media',
			isFile: true
		});
	});

	it('names loose files and gives only the kind without the disk size', () => {
		const view = walk(mac, 'Users', 'jomalopez', 'Downloads');
		const loose = view.nodes.findIndex((n) => n.other);
		const card = selectionCard(
			es,
			'es',
			view,
			loose,
			{ name: 'Macintosh HD', path: '/', isRoot: false },
			undefined
		);
		expect(card.name).toBe('Otros ficheros');
		expect(card.detail).toBe('Documentos');
	});
});

describe('texts', () => {
	it('legend has the six kinds in each language', () => {
		expect(legendItems(es).map((i) => i.label)).toEqual([
			'Sistema',
			'Documentos',
			'Cachés',
			'Desarrollo',
			'Multimedia',
			'Aplicaciones'
		]);
		expect(legendItems(en).map((i) => i.color)).toEqual([
			'kind.sys',
			'kind.docs',
			'kind.cache',
			'kind.dev',
			'kind.media',
			'kind.apps'
		]);
	});

	it('labels blocks for screen readers', () => {
		const view = walk(mac, 'Users', 'jomalopez', 'Downloads');
		const film = view.nodes[indexOf(view, 'entrevista-completa.mov')];
		expect(blockLabel(es, 'es', film, 'Macintosh HD', false)).toBe(
			`Fichero entrevista-completa.mov, 12,1${NBSP}GB`
		);
		expect(blockLabel(en, 'en', view.nodes[0], 'Macintosh HD', false)).toBe(
			`Downloads, 48.3${NBSP}GB. Go up one level`
		);
		const loose = view.nodes.find((n) => n.other)!;
		expect(blockLabel(es, 'es', loose, 'Macintosh HD', false)).toMatch(/^Otros ficheros, /);
	});

	it('says that a block is protected (add-protected-paths)', () => {
		const root = viewOf(mac);
		const system = root.nodes[indexOf(root, 'System')];
		expect(blockLabel(es, 'es', system, 'Macintosh HD', true)).toMatch(
			/^System, [\d,]+\u00a0GB, protegida$/
		);
		expect(blockLabel(en, 'en', system, 'Macintosh HD', true)).toMatch(/, protected$/);
		const users = walk(mac, 'Users', 'jomalopez');
		const dev = users.nodes[indexOf(users, 'Development')];
		expect(blockLabel(es, 'es', dev, 'Macintosh HD', true)).not.toMatch(/protegid/);
		const c = viewOf(win);
		const pagefile = c.nodes[indexOf(c, 'pagefile.sys')];
		expect(blockLabel(es, 'es', pagefile, 'Windows (C:)', true)).toMatch(
			/^Fichero pagefile\.sys, .*, protegido$/
		);
		const loose = walk(mac, 'Users', 'jomalopez', 'Downloads').nodes.find((n) => n.other)!;
		expect(blockLabel(es, 'es', loose, 'Macintosh HD', false)).not.toMatch(/protegid/);
	});

	it('says how long ago the scan was', () => {
		expect(scannedAgo(es, 20_000)).toBe('Analizado hace un momento');
		expect(scannedAgo(es, 2 * 60_000)).toBe('Analizado hace 2 min');
		expect(scannedAgo(en, 3 * 3_600_000)).toBe('Scanned 3 h ago');
		expect(scannedAgo(es, 50 * 3_600_000)).toBe('Analizado hace 2 días');
		expect(headerMeta(es, 'es', 1_912_345, 120_000)).toBe(
			`Analizado hace 2 min · 1,9${NBSP}M ficheros`
		);
		expect(headerMeta(en, 'en', 1, undefined)).toBe('1 file');
	});
});

describe('Explorer state', () => {
	async function opened(tree: string | null = null) {
		const queue: (() => void)[] = [];
		const backend = createMockBackend('macos', {
			scenario: 'instant',
			tree,
			clock: {
				every: () => () => {},
				after: (_ms, run) => {
					queue.push(run);
					return () => {};
				}
			}
		});
		const events: ScanEvent[] = [];
		const id = await backend.startScan('/', (e) => events.push(e));
		while (queue.length) queue.shift()?.();
		const explorer = new Explorer(backend, id);
		await explorer.load();
		return { backend, explorer };
	}

	it('loads the summary, the drive and the root view, with the root selected', async () => {
		const { explorer } = await opened();
		expect(explorer.status).toBe('ready');
		expect(explorer.drive?.mountPoint).toBe('/');
		expect(explorer.view?.nodes[0].id).toBe(explorer.summary?.root);
		expect(explorer.selected).toBe(0);
		expect(explorer.isRoot).toBe(true);
	});

	it('enters, selects and goes up', async () => {
		const { explorer } = await opened();
		const users = idOf(explorer.view!, 'Users');
		await explorer.focus(users);
		expect(explorer.view?.focus).toBe(users);
		expect(explorer.isRoot).toBe(false);
		explorer.select(2);
		expect(explorer.selected).toBe(2);
		await explorer.up();
		expect(explorer.view?.focus).toBe(explorer.summary?.root);
		expect(explorer.selected).toBe(0);
	});

	it('drops a view that arrives after a newer navigation', async () => {
		const { explorer } = await opened();
		const users = idOf(explorer.view!, 'Users');
		const apps = idOf(explorer.view!, 'Applications');
		const first = explorer.focus(users);
		const second = explorer.focus(apps);
		await Promise.all([first, second]);
		expect(explorer.view?.focus).toBe(apps);
	});

	it('fails with scanNotOpen once the scan is closed', async () => {
		const { backend, explorer } = await opened();
		await explorer.close();
		await expect(backend.getTreeSummary(explorer.scanId)).rejects.toEqual({ code: 'scanNotOpen' });
		const again = new Explorer(backend, explorer.scanId);
		await again.load();
		expect(again.status).toBe('error');
		expect(again.error).toBe('scanNotOpen');
	});

	it('asks for the depth of each map and keeps the selection, or its closest folder', async () => {
		// The icicle asks for 8 levels and trims its rows (adapt-icicle-depth); the treemap, 5.
		const { explorer } = await opened();
		expect(explorer.depth).toBe(DEPTH);
		const deepest = Math.max(...explorer.view!.nodes.map((n) => n.level));
		expect(deepest).toBeLessThanOrEqual(DEPTH - 1);
		expect(deepest).toBeGreaterThan(TREEMAP_DEPTH - 1);

		// A block only the icicle has: in the treemap, its closest folder there.
		const nodes = explorer.view!.nodes;
		const deep = nodes.findIndex((n) => n.level === deepest && !n.other);
		let above = deep;
		while (nodes[above].level > TREEMAP_DEPTH - 1) above = nodes[above].parent!;
		explorer.select(deep);
		await explorer.setDepth(TREEMAP_DEPTH);
		expect(explorer.depth).toBe(TREEMAP_DEPTH);
		expect(explorer.view!.focus).toBe(explorer.summary!.root);
		expect(Math.max(...explorer.view!.nodes.map((n) => n.level))).toBe(TREEMAP_DEPTH - 1);
		expect(explorer.selection).toEqual({ node: nodes[above].id });
		expect(explorer.view!.nodes[explorer.selected!].level).toBe(TREEMAP_DEPTH - 1);

		// Back in the icicle, every block of the treemap is there: the selection stays.
		const kept = explorer.selection;
		await explorer.setDepth(DEPTH);
		expect(explorer.selection).toEqual(kept);
		// Focus changes keep asking for the depth of the map.
		await explorer.setDepth(TREEMAP_DEPTH);
		await explorer.focus(idOf(explorer.view!, 'Users'));
		expect(Math.max(...explorer.view!.nodes.map((n) => n.level))).toBe(TREEMAP_DEPTH - 1);
	});

	it('keeps the marks across focus changes (add-deletion-cart)', async () => {
		const { explorer } = await opened();
		const users = idOf(explorer.view!, 'Users');
		await explorer.focus(users);
		await explorer.focus(idOf(explorer.view!, 'jomalopez'));
		await explorer.focus(idOf(explorer.view!, 'Library'));
		const caches = explorer.children!.items.find((i) => i.name === 'Caches')!;
		expect(explorer.toggleMark(explorer.childTarget(caches)!)).toBe(true);
		await explorer.up();
		await explorer.focus(explorer.summary!.root);
		expect(explorer.cart.marks.map((m) => m.name)).toEqual(['Caches']);
		expect(explorer.markedBytes).toBe(caches.bytes);
		expect(explorer.isMarked(caches.id)).toBe(true);
		const system = explorer.blockTarget(indexOf(explorer.view!, 'System'))!;
		expect(explorer.toggleMark(system)).toBe(false);
		explorer.unmark(caches.id);
		expect(explorer.markedBytes).toBe(0);
	});

	it('works without the drive in the list (unplugged)', async () => {
		const { explorer } = await opened('edge-cases');
		expect(explorer.status).toBe('ready');
		expect(explorer.drive).toBeUndefined();
	});
});

describe('Explorer deletion (add-deletion-dialog)', () => {
	async function opened(tree: string | null = null, wrap?: (backend: Backend) => Backend) {
		const queue: (() => void)[] = [];
		const mock = createMockBackend('macos', {
			scenario: 'instant',
			tree,
			clock: {
				every: () => () => {},
				after: (_ms, run) => {
					queue.push(run);
					return () => {};
				}
			}
		});
		const id = await mock.startScan('/', () => {});
		while (queue.length) queue.shift()?.();
		const backend = wrap ? wrap(mock) : mock;
		const explorer = new Explorer(backend, id);
		await explorer.load();
		return { backend, explorer };
	}

	/** Focus on `names` from the root, by the view's blocks. */
	async function go(explorer: Explorer, ...names: string[]) {
		for (const name of names) await explorer.focus(idOf(explorer.view!, name));
	}

	function mark(explorer: Explorer, ...names: string[]) {
		for (const name of names) {
			const child = explorer.children!.items.find((i) => i.name === name)!;
			expect(explorer.toggleMark(explorer.childTarget(child)!)).toBe(true);
		}
	}

	it('confirms with the paths, moves to the Trash and recalculates without scanning', async () => {
		const { explorer } = await opened();
		await go(explorer, 'Users', 'jomalopez', 'Library');
		const before = explorer.view!.nodes[0].bytes;
		mark(explorer, 'Developer', 'Caches');
		const marked = explorer.markedBytes;
		expect(await explorer.openReview()).toEqual([]);
		const step = explorer.deletion;
		expect(step.step).toBe('confirm');
		if (step.step !== 'confirm') return;
		expect(step.mode).toBe('trash');
		expect(step.items.map((i) => i.path)).toEqual([
			'/Users/jomalopez/Library/Developer',
			'/Users/jomalopez/Library/Caches'
		]);
		const report = await explorer.confirm();
		expect(report?.mode).toBe('trash');
		expect(explorer.deletion.step).toBe('closed');
		expect(explorer.cart.marks).toEqual([]);
		expect(explorer.view!.nodes[0].bytes).toBe(before - marked);
		expect(explorer.view!.nodes.some((n) => n.name === 'Developer')).toBe(false);
		expect(explorer.summary!.trashedBytes).toBe(marked);
		expect(explorer.summary!.generation).toBe(report!.generation);
	});

	it('jumps to the closest ancestor when the focus is deleted', async () => {
		const { explorer } = await opened();
		await go(explorer, 'Users', 'jomalopez', 'Library');
		const library = explorer.view!.focus;
		mark(explorer, 'Developer');
		await go(explorer, 'Developer', 'DerivedData');
		await explorer.openReview();
		explorer.setMode('permanent');
		const report = await explorer.confirm();
		expect(report?.mode).toBe('permanent');
		expect(explorer.view!.focus).toBe(library);
		expect(explorer.selection).toEqual({ node: library });
		expect(explorer.summary!.trashedBytes).toBe(0);
	});

	it('shows the result of a partial deletion and keeps marked what failed', async () => {
		const { explorer } = await opened('edge-cases');
		mark(explorer, 'Una sola carpeta', 'Sin permiso', 'Boda de Begoña e Íñigo');
		await explorer.openReview();
		explorer.setMode('permanent');
		expect(await explorer.confirm()).toBeUndefined();
		const step = explorer.deletion;
		expect(step.step).toBe('result');
		if (step.step !== 'result') return;
		expect(step.report.items.map((i) => i.outcome.status)).toEqual([
			'partial',
			'failed',
			'deleted'
		]);
		expect(step.offer).toEqual([]);
		expect(explorer.cart.marks.map((m) => m.name)).toEqual(['Sin permiso']);
		const una = explorer.children!.items.find((i) => i.name === 'Una sola carpeta')!;
		expect(una.bytes).toBe(2_000_000_000);
		explorer.closeDeletion();
		expect(explorer.deletion.step).toBe('closed');
	});

	it('offers deleting for good what had no Trash, and deletes nothing until confirmed', async () => {
		const { explorer } = await opened('edge-cases');
		const long = explorer.children!.items.find((i) => i.name.startsWith('Carpeta con un nombre'))!;
		expect(explorer.toggleMark(explorer.childTarget(long)!)).toBe(true);
		await explorer.openReview();
		await explorer.confirm();
		const step = explorer.deletion;
		expect(step.step === 'result' && step.offer.map((i) => i.id)).toEqual([long.id]);
		explorer.offerPermanent();
		const confirm = explorer.deletion;
		expect(confirm.step === 'confirm' && confirm.mode).toBe('permanent');
		expect(explorer.children!.items.some((i) => i.id === long.id)).toBe(true);
		await explorer.confirm();
		expect(explorer.deletion.step).toBe('closed');
		expect(explorer.children!.items.some((i) => i.id === long.id)).toBe(false);
	});

	it.each([
		[{ code: 'protected', node: 0, protection: { code: 'itself' } }],
		[{ code: 'alreadyDeleting' }],
		[{ code: 'scanNotOpen' }]
	])('changes nothing when the backend refuses the request (%o)', async (error) => {
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			deleteNodes: () => Promise.reject(error)
		}));
		await go(explorer, 'Users', 'jomalopez', 'Library');
		mark(explorer, 'Caches');
		const view = explorer.view;
		await explorer.openReview();
		await explorer.confirm();
		const step = explorer.deletion;
		expect(step.step === 'rejected' && step.error).toEqual(error);
		expect(explorer.cart.marks.map((m) => m.name)).toEqual(['Caches']);
		expect(explorer.view).toBe(view);
	});

	it('shows «no scan» when the scan was closed during the deletion', async () => {
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			deleteNodes: async (...args) => ({
				...(await backend.deleteNodes(...args)),
				generation: null
			})
		}));
		await go(explorer, 'Users', 'jomalopez', 'Library');
		mark(explorer, 'Caches');
		await explorer.openReview();
		await explorer.confirm();
		expect(explorer.status).toBe('error');
		expect(explorer.error).toBe('scanNotOpen');
		expect(explorer.deletion.step).toBe('closed');
	});

	it('takes out of the cart a mark that is no longer in the scan', async () => {
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			getNode: (scanId, node) =>
				explorer.cart.marks[0].id === node
					? Promise.reject({ code: 'noSuchNode' })
					: backend.getNode(scanId, node)
		}));
		await go(explorer, 'Users', 'jomalopez', 'Library');
		mark(explorer, 'Developer', 'Caches');
		expect(await explorer.openReview()).toEqual(['Developer']);
		expect(explorer.cart.marks.map((m) => m.name)).toEqual(['Caches']);
		const step = explorer.deletion;
		expect(step.step === 'confirm' && step.items.map((i) => i.name)).toEqual(['Caches']);
	});
	it('undoes a deletion to the Trash: the views as before, the focus kept, nothing marked', async () => {
		const { explorer } = await opened();
		await go(explorer, 'Users', 'jomalopez', 'Library');
		const before = explorer.view!.nodes.map((n) => [n.name, n.bytes]);
		mark(explorer, 'Developer', 'Caches');
		await explorer.openReview();
		const report = await explorer.confirm();
		expect(report?.undoId).not.toBeNull();
		mark(explorer, 'Containers');
		const result = await explorer.undo(report!.undoId!);
		expect(result && 'report' in result && result.report.restoredBytes).toBe(report!.freedBytes);
		expect(explorer.undoing).toBe(false);
		expect(explorer.view!.nodes.map((n) => [n.name, n.bytes])).toEqual(before);
		expect(explorer.view!.ancestors.at(-1)!.name).toBe('Library');
		expect(explorer.summary!.trashedBytes).toBe(0);
		expect(explorer.cart.marks.map((m) => m.name)).toEqual(['Containers']);
		// Once.
		expect(await explorer.undo(report!.undoId!)).toEqual({ error: { code: 'nothingToUndo' } });
	});

	it('blocks the review while undoing and undoes only once at a time', async () => {
		let release = () => {};
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			undoDelete: async (...args) => {
				await new Promise<void>((resolve) => (release = resolve));
				return backend.undoDelete(...args);
			}
		}));
		await go(explorer, 'Users', 'jomalopez', 'Library');
		mark(explorer, 'Caches');
		await explorer.openReview();
		const report = await explorer.confirm();
		mark(explorer, 'Developer');
		const first = explorer.undo(report!.undoId!);
		expect(explorer.undoing).toBe(true);
		expect(await explorer.undo(report!.undoId!)).toBeUndefined();
		expect(await explorer.openReview()).toEqual([]);
		expect(explorer.deletion.step).toBe('closed');
		release();
		expect(await first).toMatchObject({ report: { restoredBytes: 29.4e9 } });
	});

	it.each([[{ code: 'nothingToUndo' }], [{ code: 'scanNotOpen' }]])(
		'changes nothing when the backend refuses to undo (%o)',
		async (error) => {
			const { explorer } = await opened(null, (backend) => ({
				...backend,
				undoDelete: () => Promise.reject(error)
			}));
			await go(explorer, 'Users', 'jomalopez', 'Library');
			mark(explorer, 'Caches');
			await explorer.openReview();
			const report = await explorer.confirm();
			const view = explorer.view;
			expect(await explorer.undo(report!.undoId!)).toEqual({ error });
			expect(explorer.view).toBe(view);
			expect(explorer.undoing).toBe(false);
		}
	);
});

describe('Explorer and the Trash of the drive (add-empty-trash)', () => {
	async function opened(trash: string | null = null, wrap?: (backend: Backend) => Backend) {
		const queue: (() => void)[] = [];
		const mock = createMockBackend('macos', {
			scenario: 'instant',
			trash,
			trashBefore: true,
			clock: {
				every: () => () => {},
				after: (_ms, run) => {
					queue.push(run);
					return () => {};
				}
			}
		});
		const id = await mock.startScan('/', () => {});
		while (queue.length) queue.shift()?.();
		const backend = wrap ? wrap(mock) : mock;
		const explorer = new Explorer(backend, id);
		await explorer.load();
		return { backend, explorer };
	}

	async function moveToTrash(explorer: Explorer, ...names: string[]) {
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await explorer.focus(idOf(explorer.view!, name));
		}
		for (const name of names) {
			const child = explorer.children!.items.find((i) => i.name === name)!;
			explorer.toggleMark(explorer.childTarget(child)!);
		}
		await explorer.openReview();
		return explorer.confirm();
	}

	it('reads the Trash of the drive when it opens and after deleting', async () => {
		const { explorer } = await opened();
		await explorer.trashRead;
		expect(explorer.trash).toEqual({
			driveId: '/',
			state: { status: 'available', totalBytes: 6.8e9, items: 3 },
			movedBytes: 0
		});
		await moveToTrash(explorer, 'Developer', 'Caches');
		await explorer.trashRead;
		expect(explorer.trash).toMatchObject({
			state: { totalBytes: 6.8e9 + 108.1e9 },
			movedBytes: 108.1e9
		});
	});

	it('confirms with what is in the Trash now and empties it, keeping the focus', async () => {
		const { explorer } = await opened();
		const report = await moveToTrash(explorer, 'Developer', 'Caches');
		const view = explorer.view!.nodes.map((n) => [n.name, n.bytes]);
		await explorer.openEmpty();
		expect(explorer.empty).toMatchObject({ step: 'confirm', info: { movedBytes: 108.1e9 } });
		const emptied = explorer.emptyTrash();
		expect(explorer.empty.step).toBe('emptying');
		expect(explorer.busy).toBe(true);
		const result = await emptied;
		expect(result).toMatchObject({ report: { freedBytes: 6.8e9 + 108.1e9, remainingBytes: 0 } });
		expect(explorer.empty.step).toBe('closed');
		expect(explorer.trash).toMatchObject({ state: { totalBytes: 0 }, movedBytes: 0 });
		expect(explorer.summary!.trashedBytes).toBe(0);
		expect(explorer.drive!.space!.availableBytes).toBeCloseTo(212.4e9 + 114.9e9, -6);
		expect(explorer.view!.nodes.map((n) => [n.name, n.bytes])).toEqual(view);
		expect(explorer.view!.ancestors.at(-1)!.name).toBe('Library');
		expect(await explorer.undo(report!.undoId!)).toEqual({ error: { code: 'nothingToUndo' } });
	});

	it('a Trash that takes long to measure holds neither the Explorer nor the deletion', async () => {
		// The real backend walks the whole Trash (`~/.Trash` with Full Disk Access): that can take
		// seconds, and the confirmation stayed in «Moviendo a la Papelera…» meanwhile.
		let measured = () => {};
		let slow = false;
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			getTrashInfo: async (...args) => {
				if (slow) await new Promise<void>((resolve) => (measured = resolve));
				return backend.getTrashInfo(...args);
			}
		}));
		slow = true;
		const report = await moveToTrash(explorer, 'Caches');
		expect(report?.freedBytes).toBe(29.4e9);
		expect(explorer.deletion.step).toBe('closed');
		expect(explorer.trash).toMatchObject({ movedBytes: 0 });
		measured();
		await explorer.trashRead;
		expect(explorer.trash).toMatchObject({ movedBytes: 29.4e9 });
		// «Vaciar Papelera…» waits for a fresh reading, busy meanwhile, and opens once.
		const opening = explorer.openEmpty();
		expect(explorer.openingEmpty).toBe(true);
		await explorer.openEmpty();
		measured();
		await opening;
		expect(explorer.openingEmpty).toBe(false);
		expect(explorer.empty).toMatchObject({ step: 'confirm', info: { movedBytes: 29.4e9 } });
	});

	it('an older reading of the Trash that arrives late is dropped', async () => {
		const answers: ((value: TrashInfo) => void)[] = [];
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			getTrashInfo: () => new Promise<TrashInfo>((resolve) => answers.push(resolve))
		}));
		const first = explorer.loadTrash();
		const second = explorer.loadTrash();
		const info = (bytes: number): TrashInfo => ({
			driveId: '/',
			state: { status: 'available', totalBytes: bytes, items: 1 },
			movedBytes: 0
		});
		answers.at(-1)!(info(2));
		await second;
		answers.at(-2)!(info(1));
		await first;
		expect(explorer.trash).toEqual(info(2));
	});

	it('cancelling asks nothing', async () => {
		let emptied = 0;
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			emptyTrash: (...args) => {
				emptied += 1;
				return backend.emptyTrash(...args);
			}
		}));
		await explorer.openEmpty();
		explorer.closeEmpty();
		expect(explorer.empty.step).toBe('closed');
		expect(emptied).toBe(0);
	});

	it('without access it opens the Trash instead, and never empties it', async () => {
		const { explorer } = await opened('noAccess');
		await moveToTrash(explorer, 'Caches');
		await explorer.trashRead;
		expect(explorer.trash).toEqual({
			driveId: '/',
			state: { status: 'noAccess' },
			movedBytes: 29.4e9
		});
		await explorer.openEmpty();
		expect(await explorer.emptyTrash()).toBeUndefined();
		expect(explorer.empty.step).toBe('confirm');
		expect(await explorer.openTrash()).toBeUndefined();
		expect(explorer.empty.step).toBe('closed');
	});

	it('deleting, undoing and emptying never start while another is open', async () => {
		let release = () => {};
		const { explorer } = await opened(null, (backend) => ({
			...backend,
			emptyTrash: async (...args) => {
				await new Promise<void>((resolve) => (release = resolve));
				return backend.emptyTrash(...args);
			}
		}));
		const report = await moveToTrash(explorer, 'Caches');
		const child = explorer.children!.items.find((i) => i.name === 'Developer')!;
		explorer.toggleMark(explorer.childTarget(child)!);
		await explorer.openEmpty();
		expect(await explorer.openReview()).toEqual([]);
		expect(await explorer.undo(report!.undoId!)).toBeUndefined();
		const emptying = explorer.emptyTrash();
		await explorer.openEmpty();
		expect(explorer.empty.step).toBe('emptying');
		explorer.closeEmpty();
		expect(explorer.empty.step).toBe('emptying');
		release();
		await emptying;
		expect(await explorer.openReview()).toEqual([]);
		expect(explorer.deletion.step).toBe('confirm');
	});

	it.each([[{ code: 'alreadyDeleting' }], [{ code: 'noAccess' }]])(
		'changes nothing when the backend refuses to empty (%o)',
		async (error) => {
			const { explorer } = await opened(null, (backend) => ({
				...backend,
				emptyTrash: () => Promise.reject(error)
			}));
			await explorer.trashRead;
			const trash = explorer.trash;
			await explorer.openEmpty();
			expect(await explorer.emptyTrash()).toEqual({ error });
			expect(explorer.empty.step).toBe('closed');
			expect(explorer.trash).toEqual(trash);
		}
	);
});
