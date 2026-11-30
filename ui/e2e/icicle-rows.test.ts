import { expect, test, type Page } from '@playwright/test';

// The icicle fills the map's column like the treemap and shows the rows that make sense for its
// size (adapt-icicle-depth): against the production build with the simulated backend. The
// screenshots of the Explorer are in explore.test.ts; here, the geometry.

const MAC = '/scan/%2F?scan=instant&viz=icicle';
const EDGE =
	'/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases&viz=icicle';

type Stats = { frames: number[]; navigations: number[] };

const map = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const block = (page: Page, name: string) =>
	map(page).getByRole('button', { name: new RegExp(`^${name},`) });
const card = (page: Page) => page.getByTestId('selection-card');
const splitter = (page: Page) => page.getByRole('separator', { name: 'Ancho del panel' });

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(card(page)).toBeVisible();
}

async function rows(page: Page): Promise<number> {
	return Number(await map(page).getAttribute('data-rows'));
}

/** Height of each row shown, from the buttons of its blocks. */
async function rowHeights(page: Page): Promise<number[]> {
	const boxes = await map(page)
		.getByRole('button')
		.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
	const byTop = new Map<number, number>();
	for (const b of boxes) byTop.set(Math.round(b.top), b.height);
	return [...byTop.entries()].sort((a, b) => a[0] - b[0]).map(([, h]) => h);
}

async function viewsAsked(page: Page): Promise<number> {
	return page.evaluate(
		() =>
			(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.navigations
				.length
	);
}

test.beforeEach(async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.addInitScript(() => {
		(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats = {
			frames: [],
			navigations: []
		};
	});
});

test('1440 × 900: the icicle reaches the legend like the treemap, with more than 4 rows', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, MAC);
	expect(await rows(page)).toBeGreaterThan(4);
	const icicle = (await map(page).boundingBox())!;
	const legend = (await page.getByTestId('explore-map').locator('.foot').boundingBox())!;
	expect(Math.abs(icicle.y + icicle.height + 12 - legend.y)).toBeLessThan(1);
	const scroll = await page.evaluate(
		() => document.documentElement.scrollHeight - document.documentElement.clientHeight
	);
	expect(scroll).toBeLessThanOrEqual(0);

	await page.getByRole('radio', { name: 'Treemap' }).click();
	const treemap = (await page.getByRole('group', { name: 'Mapa de carpetas' }).boundingBox())!;
	expect(Math.abs(treemap.height - icicle.height)).toBeLessThan(1);
});

test('a deep chain shows its 8 rows; the focus row keeps its height', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await open(page, EDGE);
	await block(page, 'Profundo').click();
	await expect(map(page)).toHaveAttribute('data-rows', '8');
	const heights = await rowHeights(page);
	expect(heights).toHaveLength(8);
	expect(heights[0]).toBeCloseTo(48, 0);
	for (const h of heights.slice(1)) expect(h).toBeGreaterThanOrEqual(44);
	expect(heights[1]).toBeGreaterThan(heights[4]);
});

test('1280 × 600: the icicle at its minimum height, no row under its minimum', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 600 });
	await open(page, EDGE);
	await block(page, 'Profundo').click();
	const icicle = (await map(page).boundingBox())!;
	expect(Math.round(icicle.height)).toBe(320);
	await expect(map(page)).toHaveAttribute('data-rows', '6');
	for (const h of (await rowHeights(page)).slice(1)) expect(h).toBeGreaterThanOrEqual(44 - 0.5);
});

test('a selection in a row that no longer fits goes to its ancestor in the last row', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await open(page, EDGE);
	await block(page, 'Profundo').click();
	await expect(map(page)).toHaveAttribute('data-rows', '8');
	await block(page, 'Profundo').focus();
	for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown');
	await expect(card(page)).toContainText('nivel-7');
	await page.setViewportSize({ width: 1440, height: 600 });
	await expect(map(page)).toHaveAttribute('data-rows', '6');
	await expect(card(page).getByRole('heading')).toHaveText(/nivel-5/);
});

test('a narrower map leaves out rows without asking for another view', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await open(page, MAC);
	await block(page, 'Users').click();
	await expect(map(page)).toHaveAttribute('data-rows', '5');
	const asked = await viewsAsked(page);
	const box = (await splitter(page).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 - 1000, box.y + box.height / 2, { steps: 5 });
	await page.mouse.up();
	await expect(map(page)).toHaveAttribute('data-rows', '4');
	expect(await viewsAsked(page)).toBe(asked);
});

async function framesDrawn(page: Page): Promise<number> {
	return page.evaluate(
		() =>
			(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.frames
				.length
	);
}

test('other rows are animated, and change at once with reduced motion', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await open(page, MAC);
	await block(page, 'Users').click();
	await expect(map(page)).toHaveAttribute('data-rows', '5');
	let before = await framesDrawn(page);
	await block(page, 'jomalopez').click();
	await expect(map(page)).toHaveAttribute('data-rows', '4');
	// ≈ 27 frames in 450 ms at 60 fps; without the animation, a few redraws.
	await expect.poll(async () => (await framesDrawn(page)) - before).toBeGreaterThan(15);

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page
		.getByRole('navigation', { name: 'Ruta' })
		.getByRole('button', { name: 'Users' })
		.click();
	await expect(map(page)).toHaveAttribute('data-rows', '5');
	before = await framesDrawn(page);
	await block(page, 'jomalopez').click();
	await expect(map(page)).toHaveAttribute('data-rows', '4');
	await page.waitForTimeout(600);
	expect((await framesDrawn(page)) - before).toBeLessThanOrEqual(6);
});

test('switching maps: the icicle keeps a fifth-level selection; the treemap takes a seventh-level one to its folder', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await open(page, EDGE);
	await block(page, 'Profundo').click();
	await block(page, 'Profundo').focus();
	for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown');
	await expect(card(page).getByRole('heading')).toHaveText(/nivel-7/);

	await page.getByRole('radio', { name: 'Treemap' }).click();
	await expect(card(page).getByRole('heading')).toHaveText(/nivel-4/);

	await page.getByRole('radio', { name: 'Icicle' }).click();
	await expect(card(page).getByRole('heading')).toHaveText(/nivel-4/);
	await expect(block(page, 'nivel-4')).toHaveAttribute('aria-current', 'true');
	await expect(map(page)).toHaveAttribute('data-rows', '8');
});
