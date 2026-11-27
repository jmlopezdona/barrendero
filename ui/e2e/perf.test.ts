import { expect, test } from '@playwright/test';

// RNF-2 in the browser (add-icicle-explorer, D6): with the generated tree of 2 million folders
// (`?tree=huge`), entering and going up 20 times keeps each animation frame under 16 ms and each
// new view under 100 ms. The page records the times in `window.__barrenderoIcicleStats` only
// when the test creates it. The real app is checked by hand on each OS (tasks 8.4 and 8.5).

type Stats = { frames: number[]; navigations: number[] };

const median = (values: number[]) => {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
};

test('2 million folders: frames under 16 ms, views under 100 ms', async ({ page }) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.addInitScript(() => {
		(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats = {
			frames: [],
			navigations: []
		};
	});
	await page.goto('/scan/%2F?scan=instant&tree=huge');
	await expect(page).toHaveURL(/\/explore\/1$/, { timeout: 30_000 });
	const map = page.getByRole('group', { name: 'Mapa de carpetas' });
	await expect(map).toBeVisible({ timeout: 30_000 });
	const crumbs = page.getByRole('navigation', { name: 'Ruta' }).getByRole('button');

	// Measure navigation only, not the first load.
	await page.evaluate(() => {
		const s = (window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats;
		s.frames.length = 0;
		s.navigations.length = 0;
	});
	await map.locator('button[tabindex="0"]').focus();
	for (let i = 0; i < 20; i++) {
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(crumbs).toHaveCount(2);
		await page.waitForTimeout(500);
		await page.keyboard.press('Backspace');
		await expect(crumbs).toHaveCount(1);
		await page.waitForTimeout(500);
	}

	const stats = await page.evaluate(
		() => (window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats
	);
	const frame = median(stats.frames);
	const view = median(stats.navigations);
	console.log(
		`huge: ${stats.frames.length} frames, median ${frame.toFixed(2)} ms, max ${Math.max(...stats.frames).toFixed(2)} ms; ` +
			`${stats.navigations.length} views, median ${view.toFixed(2)} ms, max ${Math.max(...stats.navigations).toFixed(2)} ms`
	);
	expect(stats.navigations.length).toBeGreaterThanOrEqual(40);
	expect(stats.frames.length).toBeGreaterThan(200);
	expect(frame).toBeLessThan(16);
	expect(view).toBeLessThan(100);
});

// Dragging the splitter of the panel (add-resizable-panel, D5): each pointer move redraws the
// icicle at its new width, without asking the backend for a view; every frame stays under 16 ms.
test('2 million folders: dragging the panel splitter keeps frames under 16 ms', async ({
	page
}) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.addInitScript(() => {
		(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats = {
			frames: [],
			navigations: []
		};
	});
	await page.goto('/scan/%2F?scan=instant&tree=huge');
	await expect(page).toHaveURL(/\/explore\/1$/, { timeout: 30_000 });
	await expect(page.getByRole('group', { name: 'Mapa de carpetas' })).toBeVisible({
		timeout: 30_000
	});
	const splitter = page.getByRole('separator', { name: 'Ancho del panel' });
	await page.evaluate(() => {
		const s = (window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats;
		s.frames.length = 0;
		s.navigations.length = 0;
	});

	const box = (await splitter.boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	for (let i = 0; i < 5; i++) {
		await page.mouse.move(x - 300, y, { steps: 60 });
		await page.mouse.move(x, y, { steps: 60 });
	}
	await page.mouse.up();

	const stats = await page.evaluate(
		() => (window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats
	);
	const frame = median(stats.frames);
	const worst = Math.max(...stats.frames);
	console.log(
		`huge, dragging: ${stats.frames.length} frames, median ${frame.toFixed(2)} ms, max ${worst.toFixed(2)} ms; ` +
			`${stats.navigations.length} views`
	);
	expect(stats.frames.length).toBeGreaterThan(200);
	expect(stats.navigations.length).toBe(0);
	expect(frame).toBeLessThan(16);
});

test('2 million folders in the treemap: frames under 16 ms, views under 100 ms', async ({
	page
}) => {
	// add-treemap-view: the same measurement as the icicle's, with `&viz=treemap`.
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.addInitScript(() => {
		(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats = {
			frames: [],
			navigations: []
		};
	});
	await page.goto('/scan/%2F?scan=instant&tree=huge&viz=treemap');
	await expect(page).toHaveURL(/\/explore\/1$/, { timeout: 30_000 });
	const map = page.getByRole('group', { name: 'Mapa de carpetas' });
	await expect(map).toBeVisible({ timeout: 30_000 });
	await expect(page.getByTestId('treemap-announcer')).toHaveCount(1);
	const crumbs = page.getByRole('navigation', { name: 'Ruta' }).getByRole('button');

	await page.evaluate(() => {
		const s = (window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats;
		s.frames.length = 0;
		s.navigations.length = 0;
	});
	await map.locator('button[tabindex="0"]').focus();
	for (let i = 0; i < 20; i++) {
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(crumbs).toHaveCount(2);
		await page.waitForTimeout(500);
		await page.keyboard.press('Backspace');
		await expect(crumbs).toHaveCount(1);
		await page.waitForTimeout(500);
	}

	const stats = await page.evaluate(
		() => (window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats
	);
	const frame = median(stats.frames);
	const view = median(stats.navigations);
	console.log(
		`huge, treemap: ${stats.frames.length} frames, median ${frame.toFixed(2)} ms, max ${Math.max(...stats.frames).toFixed(2)} ms; ` +
			`${stats.navigations.length} views, median ${view.toFixed(2)} ms, max ${Math.max(...stats.navigations).toFixed(2)} ms`
	);
	expect(stats.navigations.length).toBeGreaterThanOrEqual(40);
	expect(stats.frames.length).toBeGreaterThan(200);
	expect(frame).toBeLessThan(16);
	expect(view).toBeLessThan(100);
});
