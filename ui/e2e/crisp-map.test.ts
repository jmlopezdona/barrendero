import { expect, test, type Page } from '@playwright/test';

// A crisp map (fix-crisp-map-edges): the canvas of the treemap and of the icicle is as big as the
// physical pixels it covers and starts on one, so the browser never rescales it, whatever the width
// of the window or of the panel and at 2× (Retina) and 1.5× (Windows at 150 %).

const MAC = '/scan/%2F?scan=instant';

const map = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const splitter = (page: Page) => page.getByRole('separator', { name: 'Ancho del panel' });

type Fit = {
	dpr: number;
	bitmap: [number, number];
	css: [number, number];
	left: number;
	top: number;
	stage: [number, number];
};

async function fit(page: Page): Promise<Fit> {
	return map(page)
		.locator('canvas')
		.evaluate((canvas: HTMLCanvasElement) => {
			const box = canvas.getBoundingClientRect();
			const stage = canvas.closest('.stage')!.getBoundingClientRect();
			return {
				dpr: window.devicePixelRatio,
				bitmap: [canvas.width, canvas.height] as [number, number],
				css: [box.width, box.height] as [number, number],
				left: box.left,
				top: box.top,
				stage: [stage.width, stage.height] as [number, number]
			};
		});
}

/** The canvas is not rescaled: its bitmap is its size in physical pixels, from a physical pixel. */
async function expectCrisp(page: Page) {
	await expect
		.poll(async () => {
			const f = await fit(page);
			const whole = (v: number) => Math.abs(v * f.dpr - Math.round(v * f.dpr)) < 0.02;
			return {
				width: Math.abs(f.bitmap[0] - f.css[0] * f.dpr) < 0.02,
				height: Math.abs(f.bitmap[1] - f.css[1] * f.dpr) < 0.02,
				left: whole(f.left),
				top: whole(f.top),
				covers: f.css[0] >= f.stage[0] - 0.02 && f.css[1] >= f.stage[1] - 0.02,
				within:
					(f.css[0] - f.stage[0]) * f.dpr < 1 + 0.02 && (f.css[1] - f.stage[1]) * f.dpr < 1 + 0.02
			};
		})
		.toEqual({ width: true, height: true, left: true, top: true, covers: true, within: true });
}

async function drag(page: Page, dx: number) {
	const box = (await splitter(page).boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y, { steps: 8 });
	await page.mouse.up();
}

for (const dpr of [2, 1.5]) {
	for (const viz of ['treemap', 'icicle'] as const) {
		test.describe(`${viz} at ${dpr}×`, () => {
			test.use({ deviceScaleFactor: dpr });

			for (const [width, height] of [
				[1440, 900],
				[1611, 1000]
			]) {
				test(`fits the physical pixels at ${width} × ${height}`, async ({ page }) => {
					await page.setViewportSize({ width, height });
					await page.goto(`${MAC}&viz=${viz}`);
					await expect(page).toHaveURL(/\/explore\/1$/);
					await expect(map(page).locator('canvas')).toBeVisible();
					await expectCrisp(page);
				});
			}

			test('fits again after dragging the panel to a fractional width', async ({ page }) => {
				await page.setViewportSize({ width: 1440, height: 900 });
				await page.goto(`${MAC}&viz=${viz}`);
				await expect(page).toHaveURL(/\/explore\/1$/);
				await expectCrisp(page);
				const before = await fit(page);
				await drag(page, -137);
				await expect.poll(async () => (await fit(page)).stage[0]).not.toBe(before.stage[0]);
				await expectCrisp(page);
			});
		});
	}
}
