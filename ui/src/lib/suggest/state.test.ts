import { describe, expect, it } from 'vitest';
import { es, type RuleTexts } from '#lib/i18n/messages/es.ts';
import { Explorer } from '#lib/explore/state.svelte.ts';
import { createMockBackend, type MockScanSettings } from '#lib/ipc/mock.ts';
import type { Backend, NodeId } from '#lib/ipc/types.ts';
import { confirmRows, inScreenOrder, onlySafe, selectedOf } from './suggest.ts';

// The suggestions kept by the Explorer and the deletion from Sugerencias (add-suggestions-screen,
// D2–D4), over the simulated backend.

async function opened(settings: MockScanSettings = {}, wrap?: (backend: Backend) => Backend) {
	const queue: (() => void)[] = [];
	const mock = createMockBackend('macos', {
		scenario: 'instant',
		clock: {
			every: () => () => {},
			after: (_ms, run) => {
				queue.push(run);
				return () => {};
			}
		},
		...settings
	});
	const id = await mock.startScan('/', () => {});
	while (queue.length) queue.shift()?.();
	const backend = wrap ? wrap(mock) : mock;
	const explorer = new Explorer(backend, id);
	await explorer.load();
	await explorer.suggestions.loading;
	return { backend, explorer };
}

const build = (selected: Parameters<typeof confirmRows>[0]) =>
	confirmRows(selected, es.suggest, 'es', '/Users/jomalopez');

function rules(explorer: Explorer): string[] {
	return explorer.suggestions.list!.items.map((s) => s.rule);
}

function idOf(explorer: Explorer, name: string): NodeId {
	const node = explorer.view!.nodes.find((n) => n.name === name);
	if (node?.id == null) throw new Error(`no block ${name}`);
	return node.id;
}

describe('suggestions of the Explorer', () => {
	it('the Explorer is ready before the suggestions arrive', async () => {
		let resolve: () => void = () => {};
		const gate = new Promise<void>((r) => (resolve = r));
		const queue: (() => void)[] = [];
		const mock = createMockBackend('macos', {
			scenario: 'instant',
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
		const explorer = new Explorer(
			{
				...mock,
				getSuggestions: async (scanId) => {
					await gate;
					return mock.getSuggestions(scanId);
				}
			},
			id
		);
		await explorer.load();
		expect(explorer.status).toBe('ready');
		expect(explorer.suggestions.status).toBe('loading');
		expect(explorer.suggestions.totalBytes).toBeUndefined();
		resolve();
		await explorer.suggestions.loading;
		expect(explorer.suggestions.status).toBe('ready');
		expect(explorer.suggestions.totalBytes).toBeGreaterThan(0);
	});

	it('keeps the selection by rule, and the safe ones come selected', async () => {
		const { explorer } = await opened();
		const items = explorer.suggestions.list!.items;
		expect(selectedOf(items, explorer.suggestions.selection)).toHaveLength(
			items.filter((s) => s.safety === 'safe').length
		);
		explorer.suggestions.toggle(items[0].rule, false);
		await explorer.suggestions.load();
		expect(
			selectedOf(explorer.suggestions.list!.items, explorer.suggestions.selection)
		).not.toContain(expect.objectContaining({ rule: items[0].rule }));
	});

	it('an error can be retried; a closed scan is the Explorer without a scan', async () => {
		const { explorer } = await opened({ suggestFail: true });
		expect(explorer.suggestions.status).toBe('error');
		expect(explorer.suggestions.error?.code).toBe('failed');

		const { backend, explorer: other } = await opened();
		await backend.closeScan(other.scanId);
		await other.suggestions.load();
		expect(other.status).toBe('error');
		expect(other.error).toBe('scanNotOpen');
	});
});

describe('deleting suggestions', () => {
	it('opens the same confirmation with one row per suggestion and the Trash chosen', async () => {
		let asked = 0;
		const { explorer } = await opened({}, (backend) => ({
			...backend,
			getNode: (scanId, node) => {
				asked += 1;
				return backend.getNode(scanId, node);
			}
		}));
		asked = 0;
		await explorer.openSuggested(build);
		const step = explorer.deletion;
		expect(step.step).toBe('confirm');
		if (step.step !== 'confirm') return;
		expect(step.mode).toBe('trash');
		expect(step.rows?.map((r) => r.title)).toEqual(
			inScreenOrder(selectedOf(explorer.suggestions.list!.items, {})).map((s) =>
				(es.suggest.rules as Record<string, RuleTexts>)[s.rule].title(1, '1')
			)
		);
		expect(step.items.length).toBeGreaterThanOrEqual(step.rows!.length);
		// Nothing is asked per node to open it.
		expect(asked).toBe(0);
	});

	it('with exclusions, only the nodes of the suggestions are asked to be deleted (add-suggestion-exclusions)', async () => {
		const asked: NodeId[][] = [];
		const { explorer } = await opened({ suggest: 'excluded' }, (backend) => ({
			...backend,
			deleteNodes: (scanId, nodes, mode, onProgress) => {
				asked.push([...nodes]);
				return backend.deleteNodes(scanId, nodes, mode, onProgress);
			}
		}));
		const items = explorer.suggestions.list!.items;
		const caches = items.find((s) => s.rule === 'user-caches')!;
		expect(caches.excluded.unreadable).toBe(12);
		// Even if the selection says so, the one without nodes is never selected.
		explorer.suggestions.setSelection(
			Object.fromEntries(
				items.map((s) => [s.rule, s.rule === 'user-caches' || s.rule === 'user-logs'])
			)
		);
		await explorer.openSuggested(build);
		const step = explorer.deletion;
		expect(step.step).toBe('confirm');
		if (step.step !== 'confirm') return;
		expect(step.rows?.map((r) => r.title)).toEqual(['Cachés de usuario']);
		await explorer.confirm();
		expect(asked).toEqual([caches.nodes]);
	});

	it('with nothing selected it does not open', async () => {
		const { explorer } = await opened();
		explorer.suggestions.setSelection(
			Object.fromEntries(rules(explorer).map((rule) => [rule, false]))
		);
		await explorer.openSuggested(build);
		expect(explorer.deletion.step).toBe('closed');
	});

	it('moves them to the Trash; they are asked for again and the rest stay selected', async () => {
		const { explorer } = await opened();
		const [first, ...rest] = rules(explorer);
		explorer.suggestions.setSelection(
			Object.fromEntries(rules(explorer).map((rule) => [rule, rule === first]))
		);
		await explorer.openSuggested(build);
		const report = await explorer.confirm();
		expect(report?.mode).toBe('trash');
		await explorer.suggestions.loading;
		expect(rules(explorer)).toEqual(rest);
		expect(explorer.suggestions.list!.generation).toBe(explorer.summary!.generation);
		expect(explorer.suggestions.selection[rest[0]]).toBe(false);
	});

	it('asks for the suggestions again if the tree changed since they were computed', async () => {
		const { explorer } = await opened();
		const before = explorer.suggestions.list!.generation;
		// Delete DerivedData from the Explorer, without the suggestions knowing yet.
		for (const name of ['Users', 'jomalopez', 'Library', 'Developer']) {
			await explorer.focus(idOf(explorer, name));
		}
		const child = explorer.children!.items.find((i) => i.name === 'DerivedData')!;
		explorer.toggleMark(explorer.childTarget(child)!);
		await explorer.openReview();
		await explorer.confirm();
		explorer.suggestions.list = { ...explorer.suggestions.list!, generation: before };
		await explorer.openSuggested(build);
		const step = explorer.deletion;
		expect(explorer.suggestions.list!.generation).toBeGreaterThan(before);
		expect(step.step === 'confirm' && step.rows?.map((r) => r.title)).not.toContain(
			'Xcode DerivedData'
		);
	});

	it('the guard of the backend rejects it whole, naming the protected node', async () => {
		const { explorer } = await opened({ protect: 'DerivedData' });
		explorer.suggestions.setSelection(onlySafe(explorer.suggestions.list!.items, {}));
		await explorer.openSuggested(build);
		const generation = explorer.summary!.generation;
		await explorer.confirm();
		const step = explorer.deletion;
		expect(step.step).toBe('rejected');
		if (step.step !== 'rejected') return;
		expect(step.error.code).toBe('protected');
		expect(step.rows).toBeDefined();
		const node = 'node' in step.error ? step.error.node : undefined;
		expect(step.items.find((i) => i.id === node)?.name).toBe('DerivedData');
		expect(explorer.summary!.generation).toBe(generation);
	});

	it('a marked folder that held a deleted suggestion gets its new size', async () => {
		const { explorer } = await opened();
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await explorer.focus(idOf(explorer, name));
		}
		const developer = explorer.children!.items.find((i) => i.name === 'Developer')!;
		explorer.toggleMark(explorer.childTarget(developer)!);
		const before = explorer.cart.marks[0].bytes;
		explorer.suggestions.setSelection(
			Object.fromEntries(rules(explorer).map((rule) => [rule, rule === 'xcode-derived-data']))
		);
		await explorer.openSuggested(build);
		await explorer.confirm();
		expect(explorer.cart.marks).toHaveLength(1);
		expect(explorer.cart.marks[0].bytes).toBe(before - 41_200_000_000);
	});
});
