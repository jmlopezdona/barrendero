import { describe, expect, it } from 'vitest';
import { createMockBackend } from './mock.ts';
import { SCAN_FIXTURES, type Clock } from './mock-scan.ts';
import {
	MAX_BLOCKS,
	MAX_DEPTH,
	MIN_DEPTH,
	MIN_FRACTION,
	MockTree,
	TREE_FIXTURES,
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
			generation: 0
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
		await expect(backend.getView(id, 0, 6, MIN_FRACTION)).rejects.toEqual({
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
