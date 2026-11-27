import { expect, test, type Page } from '@playwright/test';

// The width of the Explorer's panel (add-resizable-panel) against the production build with the
// simulated backend. References: docs/design-hifi/03.69–03.73.

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

const side = (page: Page) => page.getByTestId('explore-side');
const splitter = (page: Page) => page.getByRole('separator', { name: 'Ancho del panel' });

async function open(page: Page, url = MAC) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('children-panel')).toBeVisible();
}

/** The panel's width, in px (the icicle's leftover share of a pixel aside). */
async function panelWidth(page: Page) {
	return Math.floor((await side(page).boundingBox())!.width);
}

async function expectPanel(page: Page, width: number) {
	await expect.poll(() => panelWidth(page)).toBe(width);
}

/** Drags the splitter `dx` px (negative: to the left, a wider panel). */
async function drag(page: Page, dx: number) {
	const box = (await splitter(page).boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y, { steps: 8 });
	await page.mouse.up();
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.describe('automatic width', () => {
	test('360 px at 1440 px, like before, with the splitter in the gap', async ({ page }) => {
		await open(page);
		await expectPanel(page, 360);
		const gap = (await splitter(page).boundingBox())!;
		const panel = (await side(page).boundingBox())!;
		expect(gap.width).toBe(20);
		expect(Math.round(gap.x + gap.width)).toBe(Math.round(panel.x));
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '360');
		await expect(splitter(page)).toHaveAttribute('aria-valuemin', '360');
		await expect(splitter(page)).toHaveAttribute('aria-valuemax', '716');
		// Invisible at rest.
		await expect(splitter(page).locator('.line')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	});

	test('25 % on a big monitor (03.69)', async ({ page }) => {
		await page.setViewportSize({ width: 2560, height: 1440 });
		await open(page);
		await expectPanel(page, 625);
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '624');
		await screenshot(page, 'panel-width-wide.png');
	});

	test('Windows 11 on a big monitor (03.73)', async ({ page }) => {
		await page.setViewportSize({ width: 2560, height: 1440 });
		await open(page, WINDOWS_C);
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '624');
		await screenshot(page, 'panel-width-wide-windows.png');
	});

	test('below the icicle and without a splitter at the narrowest window', async ({ page }) => {
		await page.setViewportSize({ width: 960, height: 1060 });
		await open(page);
		await expect(splitter(page)).toHaveCount(0);
		const map = (await page.getByRole('region', { name: 'Mapa de carpetas' }).boundingBox())!;
		const panel = (await side(page).boundingBox())!;
		expect(panel.y).toBeGreaterThan(map.y + map.height);
		expect(Math.round(panel.width)).toBe(Math.round(map.width));
	});
});

test.describe('dragging', () => {
	test('200 px to the left gives a 560 px panel, within its range (03.70, 03.71)', async ({
		page
	}) => {
		await open(page);
		await splitter(page).hover();
		await expect(splitter(page).locator('.line')).toHaveCSS(
			'background-color',
			'rgb(245, 181, 68)'
		);
		await screenshot(page, 'panel-width-hover.png');
		await drag(page, -200);
		await expectPanel(page, 560);
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '560');
		await screenshot(page, 'panel-width-dragged.png');
		await drag(page, -1000);
		await expectPanel(page, 716);
		await drag(page, 1000);
		await expectPanel(page, 360);
	});

	test('a double click goes back to the automatic width', async ({ page }) => {
		await open(page);
		await drag(page, -200);
		await expectPanel(page, 560);
		await splitter(page).dblclick();
		await expectPanel(page, 360);
	});
});

test.describe('keyboard', () => {
	test('a Tab stop between the icicle and the panel, with the focus ring (03.72)', async ({
		page
	}) => {
		await open(page);
		await page
			.getByRole('group', { name: 'Mapa de carpetas' })
			.locator('[tabindex="0"]')
			.first()
			.focus();
		await page.keyboard.press('Tab');
		await expect(splitter(page)).toBeFocused();
		await expect(splitter(page)).toHaveCSS('outline-color', 'rgb(255, 255, 255)');
		await screenshot(page, 'panel-width-focus.png');
	});

	test('← three times gives 408 px; End the maximum; Home the automatic width', async ({
		page
	}) => {
		await open(page);
		await splitter(page).focus();
		for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
		await expectPanel(page, 408);
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '408');
		await page.keyboard.press('Shift+ArrowRight');
		await expectPanel(page, 360);
		await page.keyboard.press('End');
		await expectPanel(page, 716);
		await page.keyboard.press('Home');
		await expectPanel(page, 360);
	});
});

test.describe('remembered', () => {
	test('in a new scan after reopening, and as a share with another window', async ({ page }) => {
		await open(page);
		await drag(page, -200);
		await expectPanel(page, 560);
		// A new launch: the simulated backend forgets the scan, the webview keeps its storage.
		await open(page);
		await expectPanel(page, 560);
		// 560 of 1376 px of body is 40.7 %: 1016 of 2496 px.
		await page.setViewportSize({ width: 2560, height: 1440 });
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '1016');
	});

	test('the panel goes below in a narrow window and back to its share when widened', async ({
		page
	}) => {
		await open(page);
		await drag(page, -200);
		await expectPanel(page, 560);
		await page.setViewportSize({ width: 960, height: 1060 });
		await expect(splitter(page)).toHaveCount(0);
		await page.setViewportSize({ width: 1440, height: 1060 });
		await expectPanel(page, 560);
	});

	test('going back to the automatic width forgets it', async ({ page }) => {
		await open(page);
		await drag(page, -200);
		await splitter(page).focus();
		await page.keyboard.press('Home');
		// A new launch: the simulated backend forgets the scan, the webview keeps its storage.
		await open(page);
		await expectPanel(page, 360);
	});
});
