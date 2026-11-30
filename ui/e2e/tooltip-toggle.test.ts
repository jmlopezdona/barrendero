import { expect, test, type Page } from '@playwright/test';

// The tooltip toggle next to the Treemap / Icicle selector (add-tooltip-toggle; RF-EXP-11) against
// the production build with the simulated backend. Each test starts with the icicle chosen and no
// preference about the tooltip (playwright.config.ts): the tooltip is on. `&tips=off` opens the
// Explorer with it off without touching what is remembered. References: docs/design-hifi/03.89–03.91.

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';
const KEY = 'barrendero.explorer.tooltips';

const map = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const block = (page: Page, name: string) =>
	map(page).getByRole('button', { name: new RegExp(`^${name},`) });
const tips = (page: Page) => page.getByTestId('tooltip-toggle');
const toggle = (page: Page) => page.getByRole('radiogroup', { name: 'Vista del mapa' });
const option = (page: Page, name: 'Icicle' | 'Treemap') =>
	toggle(page).getByRole('radio', { name });
const card = (page: Page) => page.getByTestId('selection-card');
const tooltip = (page: Page) => page.locator('[role="tooltip"]');

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(card(page)).toBeVisible();
}

/** Puts the pointer in the middle of a block's top band (a folder's middle is its children). */
async function hover(page: Page, name: string) {
	const box = (await block(page, name).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + Math.min(8, box.height / 2));
}

const saved = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('on by default: pressed, next to the selector, as tall, and the tooltip shows', async ({
	page
}) => {
	await open(page, MAC);
	await expect(tips(page)).toHaveAccessibleName('Detalles al pasar el puntero');
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'true');
	const track = (await tips(page).locator('..').boundingBox())!;
	const selector = (await toggle(page).boundingBox())!;
	expect(track.height).toBe(selector.height);
	expect(track.y).toBe(selector.y);
	expect(track.x - (selector.x + selector.width)).toBe(8);
	await hover(page, 'Users');
	await expect(tooltip(page)).toContainText('/Users');
	expect(await saved(page)).toBeNull();
});

test('off: no block of the icicle or the treemap shows its tooltip; the highlight and the click stay', async ({
	page
}) => {
	await open(page, MAC);
	await tips(page).click();
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'false');
	expect(await saved(page)).toBe('off');

	// Icicle: the block under the pointer is still highlighted (the canvas changes), with no tooltip.
	const canvas = map(page).locator('canvas');
	await page.mouse.move(0, 0);
	const before = await canvas.screenshot();
	await hover(page, 'Users');
	await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
	await expect(tooltip(page)).toHaveCount(0);
	await block(page, 'Users').click({ position: { x: 6, y: 6 } });
	await expect(card(page)).toContainText('/Users');

	// Treemap: the same, and the toggle keeps its state.
	await option(page, 'Treemap').click();
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'false');
	await hover(page, 'jomalopez');
	await expect(tooltip(page)).toHaveCount(0);
	await block(page, 'jomalopez').click({ position: { x: 6, y: 6 }, button: 'right' });
	await expect(page.getByTestId('context-menu')).toBeVisible();
	await page.keyboard.press('Escape');
	await block(page, 'jomalopez').click({ position: { x: 6, y: 6 } });
	await expect(card(page)).toContainText('/Users/jomalopez');

	// On again: the tooltip comes back.
	await tips(page).click();
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'true');
	await hover(page, 'jomalopez');
	await expect(tooltip(page)).toContainText('/Users/jomalopez');
	expect(await saved(page)).toBe('on');
});

test('remembered after reloading, for any analysis', async ({ page }) => {
	await open(page, MAC);
	await tips(page).click();
	await open(page, MAC);
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'false');
	await hover(page, 'Users');
	await expect(tooltip(page)).toHaveCount(0);
});

test('&tips=off opens it off without saving it', async ({ page }) => {
	await open(page, `${MAC}&tips=off`);
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'false');
	await hover(page, 'Users');
	await expect(tooltip(page)).toHaveCount(0);
	expect(await saved(page)).toBeNull();
});

test('keyboard: Tab from the selector reaches it, with the ring inside, and Space changes it (03.91)', async ({
	page
}) => {
	await open(page, `${MAC}&viz=treemap`);
	await option(page, 'Treemap').focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(option(page, 'Treemap')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(tips(page)).toBeFocused();
	await expect(tips(page)).toHaveCSS('outline-offset', '-2px');
	await page.mouse.move(0, 0);
	await expect(page.locator('.map-head')).toHaveScreenshot('tooltip-toggle-focus.png', {
		animations: 'disabled'
	});
	await page.keyboard.press('Space');
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'false');
	await page.keyboard.press('Enter');
	await expect(tips(page)).toHaveAttribute('aria-pressed', 'true');
});

test('visual reference: on and off, in the treemap (03.89, 03.90)', async ({ page }) => {
	await open(page, `${MAC}&viz=treemap`);
	await page.evaluate(() => document.fonts.ready);
	const head = page.locator('.map-head');
	await page.mouse.move(0, 0);
	await expect(head).toHaveScreenshot('tooltip-toggle-on.png', { animations: 'disabled' });
	await tips(page).click();
	await page.mouse.move(0, 0);
	await expect(head).toHaveScreenshot('tooltip-toggle-off.png', { animations: 'disabled' });
});

test('in English it is «Details on hover»', async ({ page }) => {
	await open(page, `${MAC}&lang=en`);
	await expect(tips(page)).toHaveAccessibleName('Details on hover');
	await expect(tips(page)).toHaveAttribute('title', 'Details on hover');
});

test('Windows 11: next to the selector, as tall, and it turns the tooltip off', async ({
	page
}) => {
	await open(page, WINDOWS_C);
	const track = (await tips(page).locator('..').boundingBox())!;
	const selector = (await toggle(page).boundingBox())!;
	expect(track.height).toBe(selector.height);
	expect(track.x).toBeGreaterThan(selector.x);
	await hover(page, 'Users');
	await expect(tooltip(page)).toContainText('Users');
	await tips(page).click();
	await page.mouse.move(0, 0);
	await hover(page, 'Users');
	await expect(tooltip(page)).toHaveCount(0);
});
