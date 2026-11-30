import { expect, test, type Page } from '@playwright/test';

// The Explorer in a short or narrow window (fix-short-window-layout): the body never gets lower
// than the map, so the page scrolls and the «Para borrar» bar stays below the map and the panel,
// without covering them. Geometry only, so no screenshots: it does not depend on each OS's fonts.

const MAC = '/scan/%2F?scan=instant';
const EDGE = '/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases';

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const map = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const block = (page: Page, name: string) =>
	map(page).getByRole('button', { name: new RegExp(`^${escape(name)},`) });
const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Ruta' });
const menu = (page: Page) => page.getByTestId('context-menu');
const notice = (page: Page) => page.getByTestId('explore-notice');

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
}

/** Top and bottom of an element in page coordinates (with the page scroll). */
async function span(page: Page, testId: string) {
	return page.getByTestId(testId).evaluate((el) => {
		const rect = el.getBoundingClientRect();
		return { top: rect.top + scrollY, bottom: rect.bottom + scrollY, height: rect.height };
	});
}

const pageScrolls = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);

/** The bar starts below `testId`, the page scrolls, and at the end the bar is seen whole. */
async function expectBarBelow(page: Page, testId: string) {
	const above = await span(page, testId);
	const bar = await span(page, 'cart-bar');
	expect(bar.top).toBeGreaterThanOrEqual(above.bottom);
	expect(await pageScrolls(page)).toBe(true);
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	// Seen whole, with the screen's bottom margin (`space.40`) below it, as in a tall window.
	const room = await page.getByTestId('cart-bar').evaluate((el) => ({
		below: window.innerHeight - el.getBoundingClientRect().bottom,
		margin: parseFloat(getComputedStyle(el).getPropertyValue('--bz-space-40'))
	}));
	expect(room.margin).toBeGreaterThan(0);
	expect(room.below).toBeGreaterThanOrEqual(room.margin);
}

test.beforeEach(async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.describe('a short window (1280 × 600)', () => {
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 600 });
	});

	test('with the icicle: the bar stays below the map, legend and hint included', async ({
		page
	}) => {
		await open(page, MAC);
		await expect(map(page)).toBeVisible();
		await expectBarBelow(page, 'explore-map');
	});

	test('with the treemap: it keeps its minimum height and the bar stays below', async ({
		page
	}) => {
		await open(page, `${MAC}&viz=treemap`);
		await expect(map(page)).toBeVisible();
		// The treemap's box (its padding included) is at least `treemap.min-height`.
		const sizes = await page
			.getByTestId('explore-map')
			.locator('.treemap')
			.evaluate((el) => ({
				box: el.getBoundingClientRect().height,
				min: parseFloat(getComputedStyle(el).getPropertyValue('--bz-treemap-min-height'))
			}));
		expect(sizes.min).toBeGreaterThan(0);
		expect(sizes.box).toBeGreaterThanOrEqual(sizes.min);
		await expectBarBelow(page, 'explore-map');
	});

	test('with a deep focus: the path wraps and the bar still stays below', async ({ page }) => {
		await open(page, EDGE);
		for (const name of ['Profundo', 'nivel-3', 'nivel-6', 'nivel-9', 'nivel-11']) {
			await block(page, name).click();
		}
		await expect(crumbs(page).getByRole('button')).toHaveCount(13);
		await expectBarBelow(page, 'explore-map');
	});

	test('the toast stays in the window and above the bar when the page is scrolled', async ({
		page
	}) => {
		await open(page, MAC);
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		await row(page, 'Users').click({ button: 'right' });
		await expect(menu(page)).toBeVisible();
		// The menu stays in what is visible, even with the page scrolled.
		const inView = await menu(page).evaluate((el) => {
			const rect = el.getBoundingClientRect();
			return rect.top >= 0 && rect.bottom <= window.innerHeight;
		});
		expect(inView).toBe(true);
		await menu(page).getByRole('menuitem', { name: 'Copiar ruta' }).click();
		await expect(notice(page).getByRole('status')).toContainText('Ruta copiada');
		const box = await notice(page).evaluate((el) => {
			const rect = el.getBoundingClientRect();
			return { top: rect.top, bottom: rect.bottom };
		});
		const bar = await page.getByTestId('cart-bar').evaluate((el) => el.getBoundingClientRect().top);
		expect(box.top).toBeGreaterThanOrEqual(0);
		expect(box.bottom).toBeLessThanOrEqual(bar);
	});
});

test('a narrow window (900 × 900): the panel below the map, the bar below the panel', async ({
	page
}) => {
	await page.setViewportSize({ width: 900, height: 900 });
	await open(page, EDGE);
	await row(page, 'Miles de carpetas').click();
	await expect(list(page)).toHaveAccessibleName('Contenido de Miles de carpetas');
	const mapBox = await span(page, 'explore-map');
	const side = await span(page, 'explore-side');
	expect(side.top).toBeGreaterThanOrEqual(mapBox.bottom);
	expect(side.height).toBeLessThanOrEqual(900);
	const sizes = await list(page).evaluate((el) => ({
		list: el.clientHeight,
		content: el.scrollHeight
	}));
	expect(sizes.content).toBeGreaterThan(sizes.list);
	await expectBarBelow(page, 'explore-side');
});
