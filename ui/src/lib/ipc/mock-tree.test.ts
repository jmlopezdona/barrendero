import { describe, expect, it, vi } from 'vitest';
import { createMockBackend } from './mock.ts';
import { SCAN_FIXTURES, type Clock } from './mock-scan.ts';
import {
	MAX_BLOCKS,
	MAX_CHILDREN,
	MAX_DEPTH,
	MIN_DEPTH,
	MIN_FRACTION,
	MockTree,
	TREE_FIXTURES,
	treeFor,
	type FixtureNode
} from './mock-tree.ts';
import type { Kind, ScanEvent, View } from './types.ts';

const KINDS: Kind[] = ['sys', 'docs', 'cache', 'dev', 'media', 'apps'];
const EPS = 1e-9;

/** A clock that runs every timer at once, oldest first. */
function instantClock(): { clock: Clock; flush: () => void } {
	const queue: (() => void)[] = [];
	return {
		clock: {
			every: () => () => {},
			after: (_ms, run) => {
				queue.push(run);
				return () => {};
			}
		},
		flush: () => {
			while (queue.length) queue.shift()?.();
		}
	};
}

/** Scans `drive` to the end with the `instant` scenario and returns its id. */
async function finishedScan(drive = '/', tree: string | null = null, drives = 'macos') {
	const { clock, flush } = instantClock();
	const backend = createMockBackend(drives, { scenario: 'instant', tree, clock });
	const events: ScanEvent[] = [];
	const id = await backend.startScan(drive, (e) => events.push(e));
	flush();
	return { backend, id, events, flush };
}

/** The fixture entries, depth first. */
function* entries(node: FixtureNode): Generator<FixtureNode> {
	yield node;
	for (const child of node.children ?? []) yield* entries(child);
}

/** The invariants of every view, the same as the Rust property tests (D2, D4). */
function assertView(tree: MockTree, view: View, focus: number, depth: number, fraction: number) {
	const nodes = view.nodes;
	expect(nodes.length).toBeLessThanOrEqual(MAX_BLOCKS);
	expect(nodes[0]).toMatchObject({ id: focus, level: 0, offset: 0, width: 1, parent: null });
	expect(view.ancestors.at(-1)?.id).toBe(focus);
	expect(view.ancestors[0].id).toBe(tree.root);
	const total = tree.nodes[focus].totalBytes;
	nodes.forEach((node, i) => {
		if (i === 0) return;
		expect(node.level).toBeLessThan(depth);
		expect(node.width).toBeGreaterThanOrEqual(fraction);
		const parent = nodes[node.parent ?? -1];
		expect(node.parent).toBeLessThan(i);
		expect(node.level).toBe(parent.level + 1);
		expect(node.offset).toBeGreaterThanOrEqual(parent.offset - EPS);
		expect(node.offset + node.width).toBeLessThanOrEqual(parent.offset + parent.width + EPS);
		expect(Math.abs(node.width - node.bytes / total)).toBeLessThan(EPS);
		const previous = nodes[i - 1];
		expect(previous.level < node.level || previous.offset < node.offset + EPS).toBe(true);
		if (node.other) {
			expect(node.id).toBeNull();
			expect(node.name).toBe('');
			expect(node.hasChildren).toBe(false);
			expect(node.kind).toBe(parent.kind);
		}
		expect(KINDS).toContain(node.kind);
	});
	nodes.forEach((parent, p) => {
		const children = nodes.filter((n) => n.parent === p);
		let offset = parent.offset;
		children.forEach((child, i) => {
			if (i > 0) expect(children[i - 1].bytes).toBeGreaterThanOrEqual(child.bytes);
			expect(Math.abs(child.offset - offset)).toBeLessThan(EPS);
			offset += child.width;
		});
		const visible = children.reduce((sum, c) => sum + c.bytes, 0);
		const widths = children.reduce((sum, c) => sum + c.width, 0);
		// An empty focus has no size: its blocks have no width (the core uses a scale of 0).
		if (total === 0) return;
		expect(Math.abs(widths + (parent.bytes - visible) / total - parent.width)).toBeLessThan(1e-6);
	});
}

/** Deterministic pseudo-random numbers, so a failure can be reproduced. */
function random(seed: number) {
	let state = seed;
	return () => {
		state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
		return state / 2_147_483_648;
	};
}

describe('tree fixtures', () => {
	it.each(Object.entries(TREE_FIXTURES))('%s has the expected shape', (_, fixture) => {
		expect(typeof fixture.description).toBe('string');
		expect(KINDS).toContain(fixture.root.kind);
		for (const entry of entries(fixture.root)) {
			if (entry.kind !== undefined) expect(KINDS).toContain(entry.kind);
			if (entry.loose) {
				expect(entry.name).toBeUndefined();
				expect(entry.children).toBeUndefined();
				expect(Number.isInteger(entry.bytes)).toBe(true);
			} else {
				expect(typeof entry.name).toBe('string');
				if (!entry.children) expect(Number.isInteger(entry.bytes)).toBe(true);
				if (entry.file) expect(entry.children).toBeUndefined();
			}
		}
	});

	it('the finished totals of each scan scenario are the root of its tree', () => {
		for (const [scenario, tree] of [
			['normal', 'macos'],
			['warnings', 'macos'],
			['windows', 'windows']
		]) {
			const root = new MockTree(TREE_FIXTURES[tree]).summary(true);
			const { bytes, files, dirs } = SCAN_FIXTURES[scenario].totals;
			expect({ bytes: root.bytes, files: root.files, dirs: root.dirs }).toEqual({
				bytes,
				files,
				dirs
			});
		}
	});

	it('ids are in preorder: a parent always has a smaller id', () => {
		for (const fixture of Object.values(TREE_FIXTURES)) {
			const nodes = new MockTree(fixture).nodes;
			nodes.forEach((node, id) => {
				if (node.parent !== null) expect(node.parent).toBeLessThan(id);
				const sizes = Array.from(node.children, (c) => nodes[c].totalBytes);
				expect(sizes.every((s, i) => i === 0 || sizes[i - 1] >= s)).toBe(true);
			});
		}
	});
});

describe('simulated views keep the contract of the core', () => {
	it.each(Object.keys(TREE_FIXTURES))('%s: random focus, depth and fraction', (name) => {
		const tree = new MockTree(TREE_FIXTURES[name]);
		const folders = tree.nodes.flatMap((node, id) => (node.isFile ? [] : [id]));
		const next = random(name.length);
		for (let run = 0; run < 200; run += 1) {
			const focus = folders[Math.floor(next() * folders.length)];
			const depth = MIN_DEPTH + Math.floor(next() * (MAX_DEPTH - MIN_DEPTH + 1));
			const fraction = MIN_FRACTION + next() * 0.2;
			assertView(tree, tree.view(focus, depth, fraction), focus, depth, fraction);
		}
		for (const depth of [MIN_DEPTH, 4, MAX_DEPTH]) {
			assertView(tree, tree.view(tree.root, depth, MIN_FRACTION), tree.root, depth, MIN_FRACTION);
		}
	});

	it('loose files are a block without name, placed by size', () => {
		const tree = new MockTree(TREE_FIXTURES.macos);
		const downloads = tree.nodes.findIndex((n) => n.name === 'Downloads');
		const view = tree.view(downloads, 2, MIN_FRACTION);
		expect(view.nodes.slice(1).map((n) => (n.other ? '' : n.name))).toEqual([
			'Instaladores',
			'Comprimidos',
			'entrevista-completa.mov',
			''
		]);
		const other = view.nodes.at(-1);
		expect(other).toMatchObject({ id: null, name: '', bytes: 300_000_000, kind: 'docs' });
		const video = view.nodes.find((n) => n.name === 'entrevista-completa.mov');
		expect(video).toMatchObject({ isFile: true, hasChildren: false, kind: 'media' });
	});

	it('the root of macos: kinds by the rules and the ancestors', () => {
		const tree = new MockTree(TREE_FIXTURES.macos);
		const view = tree.view(tree.root, 5, MIN_FRACTION);
		expect(view.nodes[0]).toMatchObject({ name: '/', kind: 'sys' });
		const byName = (name: string) => view.nodes.find((n) => n.name === name);
		expect(byName('Users')?.kind).toBe('docs');
		expect(byName('Applications')?.kind).toBe('apps');
		expect(byName('Developer')?.kind).toBe('dev');
		expect(byName('Movies')?.kind).toBe('media');
		const developer = tree.nodes.findIndex((n) => n.name === 'Developer');
		expect(tree.view(developer, 2, MIN_FRACTION).ancestors.map((c) => c.name)).toEqual([
			'/',
			'Users',
			'jomalopez',
			'Library',
			'Developer'
		]);
	});

	it('edge cases: 2.000 small children are left out, deep focus, unreadable folder', () => {
		const tree = new MockTree(TREE_FIXTURES['edge-cases']);
		const many = tree.nodes.findIndex((n) => n.name === 'Miles de carpetas');
		expect(tree.nodes[many].children).toHaveLength(2000);
		expect(tree.view(many, 5, MIN_FRACTION).nodes).toHaveLength(1);
		const deepest = tree.nodes.findIndex((n) => n.name === 'nivel-12');
		expect(tree.view(deepest, 3, MIN_FRACTION).ancestors).toHaveLength(14);
		const locked = tree.view(tree.root, 2, MIN_FRACTION).nodes.find((n) => n.unreadable);
		expect(locked).toMatchObject({ name: 'Sin permiso', hasChildren: false });
		expect(tree.view(tree.root, 2, MIN_FRACTION).nodes.some((n) => n.name.length === 200)).toBe(
			true
		);
	});
});

describe('simulated tree commands', () => {
	it('the summary, a view and a node of a finished scan', async () => {
		const { backend, id } = await finishedScan();
		const summary = await backend.getTreeSummary(id);
		expect(summary).toEqual({
			root: 0,
			rootPath: '/',
			complete: true,
			bytes: SCAN_FIXTURES.normal.totals.bytes,
			files: SCAN_FIXTURES.normal.totals.files,
			dirs: SCAN_FIXTURES.normal.totals.dirs,
			unreadable: 0,
			unreadableByReason: { restricted: 0, denied: 0, other: 0 },
			generation: 0,
			trashedBytes: 0,
			scannedAt: expect.any(Number)
		});
		const view = await backend.getView(id, summary.root, 4, MIN_FRACTION);
		expect(view.generation).toBe(summary.generation);
		const library = view.nodes.find((n) => n.name === 'Library' && n.kind === 'cache');
		const detail = await backend.getNode(id, library?.id ?? -1);
		expect(detail).toMatchObject({
			path: '/Users/jomalopez/Library',
			kind: 'cache',
			isFile: false,
			unreadable: false
		});
	});

	it('a Windows drive gets the windows tree, with C:\\ paths', async () => {
		const { backend, id } = await finishedScan('C:\\', null, 'windows');
		const summary = await backend.getTreeSummary(id);
		expect(summary.rootPath).toBe('C:\\');
		expect(summary.bytes).toBe(SCAN_FIXTURES.windows.totals.bytes);
		expect(summary.unreadable).toBe(SCAN_FIXTURES.windows.unreadable.length);
		const view = await backend.getView(id, 0, 5, MIN_FRACTION);
		const local = view.nodes.find((n) => n.name === 'Local');
		await expect(backend.getNode(id, local?.id ?? -1)).resolves.toMatchObject({
			path: 'C:\\Users\\jomalopez\\AppData\\Local',
			kind: 'cache'
		});
	});

	it('?tree= picks another tree', async () => {
		const { backend, id } = await finishedScan('/', 'edge-cases');
		await expect(backend.getTreeSummary(id)).resolves.toMatchObject({
			rootPath: '/Volumes/Casos extremos',
			unreadable: 1
		});
	});

	it('a stopped scan is partial in the summary only', async () => {
		const { clock, flush } = instantClock();
		const backend = createMockBackend('macos', { scenario: null, at: 50, stopDelayMs: 0, clock });
		const events: ScanEvent[] = [];
		const id = await backend.startScan('/', (e) => events.push(e));
		flush();
		await backend.cancelScan(id);
		flush();
		const finished = events.at(-1);
		expect(finished).toMatchObject({ kind: 'finished', complete: false });
		const summary = await backend.getTreeSummary(id);
		expect(summary.complete).toBe(false);
		expect(finished?.kind === 'finished' && summary.bytes).toBe(
			finished?.kind === 'finished' && finished.bytes
		);
		const view = await backend.getView(id, 0, 2, MIN_FRACTION);
		expect(view.nodes[0].bytes).toBe(SCAN_FIXTURES.normal.totals.bytes);
	});

	it('rejects with the same codes as the real backend', async () => {
		const { backend, id } = await finishedScan();
		const film = (await backend.getView(id, 0, 5, MIN_FRACTION)).nodes.find((n) => n.isFile);
		await expect(backend.getView(id, 0, 1, MIN_FRACTION)).rejects.toEqual({
			code: 'invalidDepth'
		});
		await expect(backend.getView(id, 0, 9, MIN_FRACTION)).rejects.toEqual({
			code: 'invalidDepth'
		});
		await expect(backend.getView(id, 0, 4, 0.001)).rejects.toEqual({ code: 'invalidFraction' });
		await expect(backend.getView(id, 0, 4, Number.NaN)).rejects.toEqual({
			code: 'invalidFraction'
		});
		await expect(backend.getView(id, film?.id ?? -1, 4, MIN_FRACTION)).rejects.toEqual({
			code: 'notAFolder'
		});
		await expect(backend.getView(id, 99_999, 4, MIN_FRACTION)).rejects.toEqual({
			code: 'noSuchNode'
		});
		await expect(backend.getNode(id, 99_999)).rejects.toEqual({ code: 'noSuchNode' });
		await expect(backend.getTreeSummary(id + 1)).rejects.toEqual({ code: 'scanNotOpen' });

		await backend.closeScan(id);
		await expect(backend.getTreeSummary(id)).rejects.toEqual({ code: 'scanNotOpen' });
		await expect(backend.getView(id, 0, 4, MIN_FRACTION)).rejects.toEqual({
			code: 'scanNotOpen'
		});
		await expect(backend.getNode(id, 0)).rejects.toEqual({ code: 'scanNotOpen' });
	});

	it('a running or replaced scan is not open', async () => {
		const { backend, id, flush } = await finishedScan();
		const running = await backend.startScan('/', () => {});
		await expect(backend.getTreeSummary(id)).rejects.toEqual({ code: 'scanNotOpen' });
		await expect(backend.getTreeSummary(running)).rejects.toEqual({ code: 'scanNotOpen' });
		flush();
		await expect(backend.getTreeSummary(running)).resolves.toMatchObject({ complete: true });
	});
});

describe('simulated children keep the contract of the core (add-folder-panel, D4)', () => {
	it('every folder of every fixture: largest first, totals add up, the same as its view', () => {
		for (const name of Object.keys(TREE_FIXTURES)) {
			const tree = new MockTree(TREE_FIXTURES[name]);
			tree.nodes.forEach((node, id) => {
				if (node.isFile || node.undetailed) return;
				const all = tree.children(id, MAX_CHILDREN);
				expect(all.items.map((item) => item.id)).toEqual([...node.children].slice(0, MAX_CHILDREN));
				all.items.forEach((item, i) => {
					if (i > 0) expect(all.items[i - 1].bytes).toBeGreaterThanOrEqual(item.bytes);
				});
				expect(all.total).toBe(node.children.length);
				const shown = all.items.reduce((sum, item) => sum + item.bytes, 0);
				expect(shown + all.restBytes + all.looseBytes).toBe(node.totalBytes);
				expect(all.looseBytes).toBe(node.ownBytes);

				const two = tree.children(id, 2);
				expect(two.items).toEqual(all.items.slice(0, 2));
				expect(two.restCount).toBe(Math.max(0, all.total - 2));
				expect(two.restBytes).toBe(
					all.items.slice(2).reduce((sum, item) => sum + item.bytes, 0) + all.restBytes
				);

				const view = tree.view(id, 2, MIN_FRACTION);
				for (const block of view.nodes.filter((n) => n.level === 1 && !n.other)) {
					const item = all.items.find((i) => i.id === block.id);
					expect(item).toMatchObject({
						name: block.name,
						bytes: block.bytes,
						kind: block.kind,
						isFile: block.isFile,
						hasChildren: block.hasChildren,
						unreadable: block.unreadable
					});
				}
			});
		}
	});

	it('2.000 small children are cut at the limit; an empty folder has nothing', () => {
		const tree = new MockTree(TREE_FIXTURES['edge-cases']);
		const id = (name: string) => tree.nodes.findIndex((n) => n.name === name);
		const many = tree.children(id('Miles de carpetas'), 200);
		expect(many.items).toHaveLength(200);
		expect([many.total, many.restCount]).toEqual([2000, 1800]);
		expect(many.restBytes).toBe(1800 * 5_000_000);
		const empty = tree.children(id('Carpeta vacía'), 200);
		expect(empty).toMatchObject({ items: [], total: 0, restCount: 0, restBytes: 0, looseBytes: 0 });
	});

	it('a folder whose content the fixture does not detail: all of it is left out', () => {
		const tree = new MockTree(TREE_FIXTURES.macos);
		const id = tree.nodes.findIndex((n) => n.undetailed && n.dirs > 0);
		const node = tree.nodes[id];
		expect(tree.children(id, 200)).toMatchObject({
			items: [],
			total: node.dirs,
			restCount: node.dirs,
			restBytes: node.totalBytes,
			looseBytes: 0
		});
	});

	it('rejects with the same codes as the core', () => {
		const tree = new MockTree(TREE_FIXTURES.macos);
		const file = tree.nodes.findIndex((n) => n.isFile);
		expect(() => tree.children(0, 0)).toThrow(expect.objectContaining({ code: 'invalidLimit' }));
		expect(() => tree.children(0, MAX_CHILDREN + 1)).toThrow(
			expect.objectContaining({ code: 'invalidLimit' })
		);
		expect(() => tree.children(99_999, 10)).toThrow(
			expect.objectContaining({ code: 'noSuchNode' })
		);
		expect(() => tree.children(file, 10)).toThrow(expect.objectContaining({ code: 'notAFolder' }));
	});
});

describe('simulated actions of the context menu (add-folder-panel, D4)', () => {
	it('show and copy build the path like the backend and record it', async () => {
		vi.stubGlobal('window', {});
		try {
			const { backend, id } = await finishedScan('C:\\', null, 'windows');
			const view = await backend.getView(id, 0, 5, MIN_FRACTION);
			const local = view.nodes.find((n) => n.name === 'Local')?.id ?? -1;
			await backend.revealInFileManager(id, local);
			await backend.copyPath(id, 0);
			expect(window.__barrenderoMockActions).toEqual([
				{ action: 'reveal', path: 'C:\\Users\\jomalopez\\AppData\\Local' },
				{ action: 'copy', path: 'C:\\' }
			]);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('rejects with ActionError codes: gone, missing node, closed scan', async () => {
		const { clock, flush } = instantClock();
		const backend = createMockBackend('macos', { scenario: 'instant', gone: 'Library', clock });
		const id = await backend.startScan('/', () => {});
		flush();
		const view = await backend.getView(id, 0, 4, MIN_FRACTION);
		const library = view.nodes.find((n) => n.name === 'Library')?.id ?? -1;
		await expect(backend.revealInFileManager(id, library)).rejects.toEqual({ code: 'pathGone' });
		await expect(backend.revealInFileManager(id, 99_999)).rejects.toEqual({ code: 'noSuchNode' });
		await backend.closeScan(id);
		await expect(backend.copyPath(id, 0)).rejects.toEqual({ code: 'scanNotOpen' });
	});
});

describe('simulated protected paths (add-protected-paths, D7)', () => {
	/** Names of the protected nodes of a fixture, by path. */
	function protectedPaths(name: string): Set<string> {
		const tree = new MockTree(TREE_FIXTURES[name]);
		return new Set(tree.nodes.flatMap((node, id) => (node.protected ? [tree.path(id)] : [])));
	}

	it('the root is always protected and «tree» is inherited, «self» is not', () => {
		const mac = protectedPaths('macos');
		for (const path of [
			'/',
			'/Users',
			'/Users/jomalopez',
			'/Users/jomalopez/Library',
			'/Applications',
			'/System',
			'/private'
		]) {
			expect(mac, path).toContain(path);
		}
		expect(mac).not.toContain('/Users/jomalopez/Library/Caches');
		expect(mac).not.toContain('/Users/jomalopez/Development');
		expect(mac).not.toContain('/Applications/Xcode.app');
		const win = protectedPaths('windows');
		for (const path of [
			'C:\\',
			'C:\\Windows',
			'C:\\Program Files',
			'C:\\pagefile.sys',
			'C:\\Users\\jomalopez\\AppData\\Local'
		]) {
			expect(win, path).toContain(path);
		}
		expect(win).not.toContain('C:\\Users\\jomalopez\\AppData\\Local\\Temp');
		expect(win).not.toContain('C:\\SteamLibrary');
		expect(protectedPaths('edge-cases')).toEqual(new Set(['/Volumes/Casos extremos']));
	});

	it('every folder that holds a protected entry is protected too', () => {
		for (const name of Object.keys(TREE_FIXTURES)) {
			const tree = new MockTree(TREE_FIXTURES[name]);
			tree.nodes.forEach((node, id) => {
				if (!node.protected || node.parent === null) return;
				expect(tree.nodes[node.parent].protected, `${name}: above ${tree.path(id)}`).toBe(true);
			});
		}
	});

	it('views, children and details carry the same mark; loose files never', () => {
		const tree = new MockTree(TREE_FIXTURES.macos);
		const view = tree.view(tree.root, 4, MIN_FRACTION);
		for (const block of view.nodes) {
			if (block.id === null) expect(block.protected).toBe(false);
			else expect(block.protected).toBe(tree.nodes[block.id].protected);
		}
		for (const item of tree.children(tree.root, 200).items) {
			expect(item.protected).toBe(tree.detail(item.id).protected);
		}
		expect(tree.detail(tree.root).protected).toBe(true);
	});
});

// add-folder-deletion (D9): deleting from a simulated tree with the real backend's contract.

/** The id of the node at `names` below the root. */
function idOf(tree: MockTree, ...names: string[]): number {
	let id = tree.root;
	for (const name of names) {
		const next = [...tree.nodes[id].children].find((child) => tree.nodes[child].name === name);
		if (next === undefined) throw new Error(`${names.join('/')} is not in the tree`);
		id = next;
	}
	return id;
}

const LIBRARY = ['Users', 'jomalopez', 'Library'];

describe('deleting from a simulated tree', () => {
	it('subtracts from every ancestor, keeps children sorted and bumps the generation', () => {
		const tree = new MockTree(structuredClone(TREE_FIXTURES.macos));
		const library = idOf(tree, ...LIBRARY);
		const caches = idOf(tree, ...LIBRARY, 'Caches');
		const [libraryBytes, rootBytes] = [tree.nodes[library].totalBytes, tree.summary(true).bytes];
		const cachesBytes = tree.nodes[caches].totalBytes;
		const items = tree.plan([caches]).map((id) => tree.outcome(id, 'trash'));
		expect(items).toEqual([
			{
				node: caches,
				name: 'Caches',
				path: '/Users/jomalopez/Library/Caches',
				outcome: { status: 'deleted', bytes: cachesBytes }
			}
		]);
		// Nothing changes until the deletion is applied.
		expect(tree.generation).toBe(0);
		tree.apply(items);
		expect(tree.generation).toBe(1);
		expect(tree.nodes[library].totalBytes).toBe(libraryBytes - cachesBytes);
		expect(tree.summary(true).bytes).toBe(rootBytes - cachesBytes);
		expect(tree.contains(caches)).toBe(false);
		expect(() => tree.detail(caches)).toThrow(expect.objectContaining({ code: 'noSuchNode' }));
		const list = tree.children(library, 200);
		expect(list.generation).toBe(1);
		expect(list.items.map((item) => item.name)).not.toContain('Caches');
		const sizes = list.items.map((item) => item.bytes);
		expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
		const view = tree.view(library, 4, MIN_FRACTION);
		expect(view.generation).toBe(1);
		assertView(tree, view, library, 4, MIN_FRACTION);
	});

	it('refuses the whole request like the real backend', () => {
		const tree = new MockTree(structuredClone(TREE_FIXTURES.macos));
		const system = idOf(tree, 'System');
		const developer = idOf(tree, ...LIBRARY, 'Developer');
		const derived = idOf(tree, ...LIBRARY, 'Developer', 'DerivedData');
		expect(() => tree.plan([])).toThrow(expect.objectContaining({ code: 'empty' }));
		expect(() => tree.plan([developer, 99_999])).toThrow(
			expect.objectContaining({ code: 'noSuchNode', node: 99_999 })
		);
		expect(() => tree.plan([developer, system])).toThrow(
			expect.objectContaining({ code: 'protected', node: system })
		);
		expect(() => tree.plan([tree.root])).toThrow(
			expect.objectContaining({ code: 'protected', node: tree.root })
		);
		expect(tree.plan([derived, developer])).toEqual([developer]);
		tree.apply([tree.outcome(developer, 'permanent')]);
		expect(() => tree.plan([derived])).toThrow(
			expect.objectContaining({ code: 'noSuchNode', node: derived })
		);
	});

	it('gives each item the outcome its fixture asks for', () => {
		const tree = new MockTree(structuredClone(TREE_FIXTURES['edge-cases']));
		const long = tree.nodes[tree.root].children[0];
		const video = idOf(tree, 'Boda de Begoña e Íñigo', 'vídeo-ñandú-🎉.mov');
		const locked = idOf(tree, 'Sin permiso');
		const partial = idOf(tree, 'Una sola carpeta');
		const outcome = (id: number, mode: 'trash' | 'permanent') => tree.outcome(id, mode).outcome;
		expect(outcome(long, 'trash')).toEqual({ status: 'failed', reason: { code: 'noTrash' } });
		expect(outcome(long, 'permanent').status).toBe('deleted');
		expect(outcome(video, 'trash')).toEqual({ status: 'failed', reason: { code: 'inUse' } });
		expect(outcome(locked, 'permanent')).toEqual({
			status: 'failed',
			reason: { code: 'permissionDenied' }
		});
		const before = tree.summary(true).bytes;
		const items = [partial, video].map((id) => tree.outcome(id, 'trash'));
		expect(items[0].outcome).toEqual({
			status: 'partial',
			freedBytes: 8e9,
			remainingBytes: 2e9,
			errorCount: 1,
			errors: [
				{
					path: '/Volumes/Casos extremos/Una sola carpeta/bloqueado',
					reason: { code: 'inUse' }
				}
			]
		});
		tree.apply(items);
		// The partial one keeps its id with only what is left; the failed one is untouched.
		expect(tree.contains(partial)).toBe(true);
		expect(tree.detail(partial).bytes).toBe(2e9);
		expect(tree.children(partial, 10)).toMatchObject({ items: [], looseBytes: 2e9 });
		expect(tree.contains(video)).toBe(true);
		expect(tree.summary(true).bytes).toBe(before - 8e9);
		expect(tree.generation).toBe(1);
	});

	it('the huge tree does not delete', () => {
		const huge = treeFor('huge', '/');
		expect(() => huge.plan([1])).toThrow(/cannot be deleted/);
	});
});

describe('deleteNodes of the simulated backend', () => {
	async function libraryScan(settings: { deleteDelayMs?: number; protect?: string } = {}) {
		const { clock, flush } = instantClock();
		const backend = createMockBackend('macos', { scenario: 'instant', clock, ...settings });
		const id = await backend.startScan('/', () => {});
		flush();
		const node = async (...names: string[]) => {
			let current = (await backend.getTreeSummary(id)).root;
			for (const name of names) {
				const list = await backend.getChildren(id, current, 200);
				current = list.items.find((item) => item.name === name)!.id;
			}
			return current;
		};
		return { backend, id, node };
	}

	it('reports progress per item, updates the tree and adds up the Trash', async () => {
		const { backend, id, node } = await libraryScan();
		const caches = await node(...LIBRARY, 'Caches');
		const developer = await node(...LIBRARY, 'Developer');
		const progress: unknown[] = [];
		const report = await backend.deleteNodes(id, [caches, developer], 'trash', (p) =>
			progress.push(p)
		);
		expect(report.items.map((item) => item.outcome.status)).toEqual(['deleted', 'deleted']);
		expect(report.freedBytes).toBe(29.4e9 + 78.7e9);
		expect(report.trashedBytes).toBe(report.freedBytes);
		expect(report.generation).toBe(2);
		expect(progress).toEqual([
			{ done: 1, total: 2, bytes: 29.4e9 },
			{ done: 2, total: 2, bytes: 29.4e9 + 78.7e9 }
		]);
		const summary = await backend.getTreeSummary(id);
		expect(summary.generation).toBe(2);
		expect(summary.trashedBytes).toBe(report.freedBytes);
		await expect(backend.getNode(id, caches)).rejects.toEqual({ code: 'noSuchNode' });
		// For good does not add to the Trash.
		const containers = await node(...LIBRARY, 'Containers');
		const permanent = await backend.deleteNodes(id, [containers], 'permanent', () => {});
		expect(permanent.trashedBytes).toBe(report.freedBytes);
	});

	it('frees the drive space after deleting for good, not after the Trash', async () => {
		const { backend, id, node } = await libraryScan();
		const free = async () => (await backend.listDrives()).find((d) => d.mountPoint === '/')!.space!;
		const before = await free();
		await backend.deleteNodes(id, [await node(...LIBRARY, 'Caches')], 'trash', () => {});
		expect((await free()).availableBytes).toBe(before.availableBytes);
		await backend.deleteNodes(id, [await node(...LIBRARY, 'Developer')], 'permanent', () => {});
		const after = await free();
		expect(after.availableBytes).toBe(before.availableBytes + 78.7e9);
		expect(after.usedBytes).toBe(before.usedBytes - 78.7e9);
	});

	it('simulates the guard of the backend with &protect=, touching nothing', async () => {
		const { backend, id, node } = await libraryScan({ protect: 'Caches' });
		const caches = await node(...LIBRARY, 'Caches');
		const developer = await node(...LIBRARY, 'Developer');
		await expect(backend.deleteNodes(id, [developer, caches], 'trash', () => {})).rejects.toEqual({
			code: 'protected',
			node: caches,
			protection: { code: 'itself' }
		});
		expect((await backend.getTreeSummary(id)).generation).toBe(0);
		await expect(backend.getNode(id, developer)).resolves.toMatchObject({ name: 'Developer' });
	});

	it('refuses a protected node, a closed scan and a second deletion at once', async () => {
		const { backend, id, node } = await libraryScan({ deleteDelayMs: 1 });
		const system = await node('System');
		await expect(backend.deleteNodes(id, [system], 'trash', () => {})).rejects.toMatchObject({
			code: 'protected',
			node: system
		});
		const caches = await node(...LIBRARY, 'Caches');
		const first = backend.deleteNodes(id, [caches], 'trash', () => {});
		await expect(backend.deleteNodes(id, [caches], 'trash', () => {})).rejects.toEqual({
			code: 'alreadyDeleting'
		});
		// Views answer with the tree as it was until the deletion ends.
		expect((await backend.getTreeSummary(id)).generation).toBe(0);
		await backend.closeScan(id);
		const report = await first;
		expect(report.generation).toBeNull();
		expect(report.trashedBytes).toBe(29.4e9);
		await expect(backend.deleteNodes(id, [caches], 'trash', () => {})).rejects.toEqual({
			code: 'scanNotOpen'
		});
	});
});

describe('undoDelete of the simulated backend (add-undo-delete, D7)', () => {
	async function libraryScan(settings: { deleteDelayMs?: number; undoFail?: string } = {}) {
		const { clock, flush } = instantClock();
		const backend = createMockBackend('macos', { scenario: 'instant', clock, ...settings });
		const id = await backend.startScan('/', () => {});
		flush();
		const node = async (...names: string[]) => {
			let current = (await backend.getTreeSummary(id)).root;
			for (const name of names) {
				const list = await backend.getChildren(id, current, 200);
				current = list.items.find((item) => item.name === name)!.id;
			}
			return current;
		};
		return { backend, id, node };
	}

	it('puts the last deletion to the Trash back in the tree and takes it off the Trash', async () => {
		const { backend, id, node } = await libraryScan();
		const library = await node(...LIBRARY);
		const before = await backend.getNode(id, library);
		const caches = await node(...LIBRARY, 'Caches');
		const developer = await node(...LIBRARY, 'Developer');
		const report = await backend.deleteNodes(id, [caches, developer], 'trash', () => {});
		expect(report.undoId).not.toBeNull();
		const undone = await backend.undoDelete(id, report.undoId!);
		expect(undone.items.map((i) => i.outcome)).toEqual([
			{ status: 'restored', bytes: 29.4e9 },
			{ status: 'restored', bytes: 78.7e9 }
		]);
		expect(undone.restoredBytes).toBe(report.freedBytes);
		expect(undone.trashedBytes).toBe(0);
		expect(undone.generation).toBe(4);
		const summary = await backend.getTreeSummary(id);
		expect(summary.generation).toBe(4);
		expect(summary.trashedBytes).toBe(0);
		expect(await backend.getNode(id, library)).toEqual(before);
		const list = await backend.getChildren(id, library, 200);
		expect(list.items.map((i) => i.name).slice(0, 2)).toEqual(['Developer', 'Application Support']);
		// Only once.
		await expect(backend.undoDelete(id, report.undoId!)).rejects.toEqual({ code: 'nothingToUndo' });
	});

	it('only the last deletion to the Trash, and never one for good', async () => {
		const { backend, id, node } = await libraryScan();
		const first = await backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Caches')],
			'trash',
			() => {}
		);
		const permanent = await backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Developer')],
			'permanent',
			() => {}
		);
		expect(permanent.undoId).toBeNull();
		await expect(backend.undoDelete(id, first.undoId!)).rejects.toEqual({ code: 'nothingToUndo' });
	});

	it('&undoFail= keeps the last item in the Trash with its reason', async () => {
		for (const code of ['occupied', 'notInTrash', 'parentGone'] as const) {
			const { backend, id, node } = await libraryScan({ undoFail: code });
			const caches = await node(...LIBRARY, 'Caches');
			const developer = await node(...LIBRARY, 'Developer');
			const report = await backend.deleteNodes(id, [caches, developer], 'trash', () => {});
			const undone = await backend.undoDelete(id, report.undoId!);
			expect(undone.items[1].outcome).toEqual({ status: 'failed', reason: { code } });
			expect(undone.restoredBytes).toBe(29.4e9);
			expect(undone.trashedBytes).toBe(78.7e9);
			await expect(backend.getNode(id, developer)).rejects.toEqual({ code: 'noSuchNode' });
			await expect(backend.getNode(id, caches)).resolves.toMatchObject({ name: 'Caches' });
		}
		const { backend, id, node } = await libraryScan({ undoFail: 'nothing' });
		const report = await backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Caches')],
			'trash',
			() => {}
		);
		await expect(backend.undoDelete(id, report.undoId!)).rejects.toEqual({ code: 'nothingToUndo' });
		expect((await backend.getTreeSummary(id)).generation).toBe(1);
	});

	it('refuses while deleting and after closing the scan', async () => {
		const { backend, id, node } = await libraryScan({ deleteDelayMs: 1 });
		const report = await backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Caches')],
			'trash',
			() => {}
		);
		const second = backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Developer')],
			'trash',
			() => {}
		);
		await expect(backend.undoDelete(id, report.undoId!)).rejects.toEqual({
			code: 'alreadyDeleting'
		});
		await second;
		await backend.closeScan(id);
		await expect(backend.undoDelete(id, 1)).rejects.toEqual({ code: 'scanNotOpen' });
	});
});

describe('the Trash of a drive in the simulated backend (add-empty-trash, D7)', () => {
	async function libraryScan(settings: { deleteDelayMs?: number; trash?: string } = {}) {
		const { clock, flush } = instantClock();
		const backend = createMockBackend('macos', {
			scenario: 'instant',
			clock,
			trashBefore: true,
			...settings
		});
		const id = await backend.startScan('/', () => {});
		flush();
		const node = async (...names: string[]) => {
			let current = (await backend.getTreeSummary(id)).root;
			for (const name of names) {
				const list = await backend.getChildren(id, current, 200);
				current = list.items.find((item) => item.name === name)!.id;
			}
			return current;
		};
		return { backend, id, node };
	}

	it('starts every Trash empty without &trashBefore', async () => {
		const { clock, flush } = instantClock();
		const backend = createMockBackend('macos', { scenario: 'instant', clock });
		await backend.startScan('/', () => {});
		flush();
		expect((await backend.getTrashInfo('/')).state).toEqual({
			status: 'available',
			totalBytes: 0,
			items: 0
		});
	});

	it('adds what Barrendero moved to what was already there', async () => {
		const { backend, id, node } = await libraryScan();
		expect(await backend.getTrashInfo('/')).toEqual({
			driveId: '/',
			state: { status: 'available', totalBytes: 6.8e9, items: 3 },
			movedBytes: 0
		});
		await backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Caches'), await node(...LIBRARY, 'Developer')],
			'trash',
			() => {}
		);
		const info = await backend.getTrashInfo('/');
		expect(info.movedBytes).toBe(108.1e9);
		expect(info.state).toEqual({ status: 'available', totalBytes: 6.8e9 + 108.1e9, items: 5 });
		expect((await backend.getTrashInfo('/Volumes/Samsung T7')).state).toEqual({
			status: 'available',
			totalBytes: 0,
			items: 0
		});
	});

	it('empties it, frees the space and the deletion can no longer be undone', async () => {
		const { backend, id, node } = await libraryScan();
		const freeBefore = (await backend.listDrives())[0].space!.availableBytes;
		const report = await backend.deleteNodes(
			id,
			[await node(...LIBRARY, 'Caches')],
			'trash',
			() => {}
		);
		const emptied = await backend.emptyTrash('/', id);
		expect(emptied).toEqual({
			freedBytes: 6.8e9 + 29.4e9,
			remainingBytes: 0,
			errorCount: 0,
			errors: [],
			trashedBytes: 0,
			generation: null
		});
		expect((await backend.getTrashInfo('/')).state).toEqual({
			status: 'available',
			totalBytes: 0,
			items: 0
		});
		expect((await backend.getTreeSummary(id)).trashedBytes).toBe(0);
		expect((await backend.listDrives())[0].space!.availableBytes).toBe(freeBefore + 36.2e9);
		await expect(backend.undoDelete(id, report.undoId!)).rejects.toEqual({ code: 'nothingToUndo' });
	});

	it('says each state and code of &trash=', async () => {
		let { backend } = await libraryScan({ trash: 'noAccess' });
		expect((await backend.getTrashInfo('/')).state).toEqual({ status: 'noAccess' });
		await expect(backend.emptyTrash('/', null)).rejects.toEqual({ code: 'noAccess' });
		await expect(backend.openTrash('/')).resolves.toBeUndefined();

		({ backend } = await libraryScan({ trash: 'noTrash' }));
		expect((await backend.getTrashInfo('/')).state).toEqual({ status: 'noTrash' });
		await expect(backend.emptyTrash('/', null)).rejects.toEqual({ code: 'noTrash' });

		({ backend } = await libraryScan({ trash: 'fail' }));
		await expect(backend.emptyTrash('/', null)).rejects.toMatchObject({ code: 'failed' });
		expect((await backend.getTrashInfo('/')).state).toMatchObject({ totalBytes: 6.8e9 });

		({ backend } = await libraryScan({ trash: 'partial' }));
		const partial = await backend.emptyTrash('/', null);
		expect(partial).toMatchObject({
			freedBytes: 4.8e9,
			remainingBytes: 2e9,
			errorCount: 1,
			errors: [{ path: '/Users/jomalopez/.Trash/Grabación.mov', reason: { code: 'inUse' } }]
		});
		expect((await backend.getTrashInfo('/')).state).toEqual({
			status: 'available',
			totalBytes: 2e9,
			items: 1
		});

		await expect(backend.getTrashInfo('/Volumes/Nope')).rejects.toEqual({ code: 'notADrive' });
		await expect(backend.emptyTrash('/Volumes/Nope', null)).rejects.toEqual({
			code: 'notADrive'
		});
	});

	it('never empties while deleting', async () => {
		const { backend, id, node } = await libraryScan({ deleteDelayMs: 1 });
		const deleting = backend.deleteNodes(id, [await node(...LIBRARY, 'Caches')], 'trash', () => {});
		await expect(backend.emptyTrash('/', id)).rejects.toEqual({ code: 'alreadyDeleting' });
		await deleting;
		const emptying = backend.emptyTrash('/', id);
		await expect(
			backend.deleteNodes(id, [await node(...LIBRARY, 'Developer')], 'trash', () => {})
		).rejects.toEqual({ code: 'alreadyDeleting' });
		await emptying;
	});
});
