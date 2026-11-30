import { describe, expect, it } from 'vitest';
import { HugeStore, HUGE_FOLDERS } from './mock-huge.ts';
import { MAX_BLOCKS, MIN_FRACTION, MockTree } from './mock-tree.ts';

describe('huge tree (?tree=huge)', () => {
	const started = performance.now();
	const store = new HugeStore();
	const built = performance.now() - started;
	const tree = new MockTree(store);

	it('has 2 million folders and is built in less than 3 s', () => {
		expect(store.count).toBe(HUGE_FOLDERS);
		expect(tree.summary(true).dirs).toBe(HUGE_FOLDERS - 1);
		expect(built).toBeLessThan(3000);
	});

	it('keeps the view contract: focus first, children largest first, bounded', () => {
		for (const depth of [2, 4, 5, 8]) {
			const view = tree.view(tree.root, depth, MIN_FRACTION);
			expect(view.nodes[0]).toMatchObject({ level: 0, offset: 0, width: 1 });
			expect(view.nodes.length).toBeLessThanOrEqual(MAX_BLOCKS);
			for (const n of view.nodes.slice(1)) expect(n.width).toBeGreaterThanOrEqual(MIN_FRACTION);
		}
		const root = store.node(0);
		const sizes = Array.from(root.children, (c) => store.node(c).totalBytes);
		expect(sizes.every((s, i) => i === 0 || sizes[i - 1] >= s)).toBe(true);
	});

	it('can be explored down to its leaves', () => {
		let view = tree.view(tree.root, 4, MIN_FRACTION);
		for (let i = 0; i < 6; i++) {
			const next = view.nodes.find((n) => n.level === 1 && n.hasChildren && n.id !== null);
			if (!next) break;
			view = tree.view(next.id!, 4, MIN_FRACTION);
		}
		expect(view.ancestors.length).toBeGreaterThan(3);
		expect(tree.detail(view.focus).path.startsWith('/')).toBe(true);
	});

	it('is the same tree every time', () => {
		const other = new HugeStore(10_000);
		const again = new HugeStore(10_000);
		expect(other.node(0).totalBytes).toBe(again.node(0).totalBytes);
	});
});
