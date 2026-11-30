import { expect, test, type Page } from '@playwright/test';

// The treemap and the Treemap / Icicle selector (add-treemap-view, make-treemap-default-view)
// against the production build with the simulated backend. Each test starts with the icicle chosen
// (playwright.config.ts) except those «without a preference», where the Explorer opens with the
// treemap. `&viz=treemap` opens the Explorer in the treemap without touching what is remembered.
// References: docs/design-hifi/03.74–03.80, at the size of the canvas boards.

const MAC = '/scan/%2F?scan=instant';
const EDGE = '/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

type Stats = { frames: number[]; navigations: number[] };

const map = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const block = (page: Page, name: string | RegExp) =>
	map(page).getByRole('button', {
		name: typeof name === 'string' ? new RegExp(`^${escape(name)},`) : name
	});
const card = (page: Page) => page.getByTestId('selection-card');
const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Ruta' });
const toggle = (page: Page) => page.getByRole('radiogroup', { name: 'Vista del mapa' });
const option = (page: Page, name: 'Icicle' | 'Treemap') =>
	toggle(page).getByRole('radio', { name });
const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
const cart = (page: Page) => page.getByRole('region', { name: 'Para borrar' });
const chips = (page: Page) =>
	cart(page).getByRole('list', { name: 'Marcadas para borrar' }).locator('[data-chip]');
const menu = (page: Page) => page.getByTestId('context-menu');
const canvasOf = (page: Page) => map(page).locator('canvas');

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(card(page)).toBeVisible();
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

/** Views asked to the backend since the page was opened (one per change of focus). */
async function viewsAsked(page: Page): Promise<number> {
	return page.evaluate(
		() =>
			(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.navigations
				.length
	);
}

/** Clicks a block on its top-left corner: the middle of a folder is covered by its children. */
async function tap(page: Page, name: string | RegExp, button: 'left' | 'right' = 'left') {
	await block(page, name).click({ position: { x: 6, y: 6 }, button });
}

/** Clicks the point of the treemap `x`, `y` px from its top-left corner. */
async function clickAt(page: Page, x: number, y: number) {
	const box = (await canvasOf(page).boundingBox())!;
	await page.mouse.click(box.x + x, box.y + y);
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.addInitScript(() => {
		(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats = {
			frames: [],
			navigations: []
		};
	});
});

test.describe('selector', () => {
	test.describe('without a preference', () => {
		test.use({ storageState: { cookies: [], origins: [] } });

		test('opens with the treemap, first in the selector next to the breadcrumbs (03.74)', async ({
			page
		}) => {
			await open(page, MAC);
			await expect(toggle(page).getByRole('radio')).toHaveText(['Treemap', 'Icicle']);
			await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
			await expect(page.getByTestId('treemap-announcer')).toHaveCount(1);
			const nav = (await crumbs(page).boundingBox())!;
			const sel = (await toggle(page).boundingBox())!;
			expect(sel.x).toBeGreaterThan(nav.x);
			expect(Math.abs(sel.y - nav.y)).toBeLessThan(8);
			const treemapBox = (await option(page, 'Treemap').boundingBox())!;
			const icicleBox = (await option(page, 'Icicle').boundingBox())!;
			expect(treemapBox.x).toBeLessThan(icicleBox.x);
			// The board 03.74 is the selector with the icicle chosen.
			await option(page, 'Icicle').click();
			await expect(map(page).locator('canvas')).toHaveCount(1);
			await screenshot(page, 'treemap-selector.png');
		});

		test('the view chosen is remembered for the next scan; the treemap without a preference', async ({
			page
		}) => {
			await open(page, MAC);
			await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
			await option(page, 'Icicle').click();
			// Another scan in the same page: the simulated backend loses its scans on a reload, the
			// webview's storage stays.
			await page.goto('/scan/%2F?scan=instant');
			await expect(page).toHaveURL(/\/explore\/\d+$/);
			await expect(option(page, 'Icicle')).toHaveAttribute('aria-checked', 'true');
			await expect(page.getByTestId('treemap-announcer')).toHaveCount(0);
			await option(page, 'Treemap').click();
			await page.goto('/scan/%2F?scan=instant');
			await expect(page).toHaveURL(/\/explore\/\d+$/);
			await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
			await expect(page.getByTestId('treemap-announcer')).toHaveCount(1);
		});

		test('an unreadable preference opens with the treemap', async ({ page }) => {
			await page.addInitScript(() =>
				localStorage.setItem('barrendero.explorer.mapView', 'sunburst')
			);
			await open(page, MAC);
			await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
		});
	});

	test('with the icicle chosen, it opens with the icicle', async ({ page }) => {
		await open(page, MAC);
		await expect(option(page, 'Icicle')).toHaveAttribute('aria-checked', 'true');
		await expect(page.getByTestId('treemap-announcer')).toHaveCount(0);
	});

	test('switching keeps focus, selection, marks, card, list and cart, without navigating', async ({
		page
	}) => {
		await open(page, MAC);
		for (const name of ['Users', 'jomalopez', 'Library']) await row(page, name).click();
		await page.getByRole('checkbox', { name: 'Marcar Caches para borrar' }).click();
		await row(page, 'Developer').click({ position: { x: 200, y: 10 } });
		await crumbs(page).getByRole('button', { name: 'Library' }).click();
		await row(page, 'Otros ficheros').click();
		const asked = await viewsAsked(page);
		const cardText = await card(page).innerText();

		await option(page, 'Treemap').click();
		await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
		await expect(crumbs(page).getByRole('button').last()).toHaveText('Library');
		await expect(block(page, /^Otros ficheros, 9,3\sGB$/)).toHaveAttribute('aria-current', 'true');
		await expect(block(page, /^Caches, .*, marcada$/)).toHaveCount(1);
		await expect(card(page)).toHaveText(cardText);
		await expect(list(page)).toHaveAccessibleName('Contenido de Library');
		await expect(chips(page)).toHaveCount(1);
		expect(await viewsAsked(page)).toBe(asked);

		await option(page, 'Icicle').click();
		await expect(block(page, /^Otros ficheros, 9,3\sGB$/)).toHaveAttribute('aria-current', 'true');
		expect(await viewsAsked(page)).toBe(asked);
	});

	test('keyboard: the selector is one Tab stop; Home, End and the arrows switch the view', async ({
		page
	}) => {
		await open(page, MAC);
		await option(page, 'Icicle').focus();
		await page.keyboard.press('Home');
		await expect(option(page, 'Treemap')).toBeFocused();
		await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
		await page.keyboard.press('End');
		await expect(option(page, 'Icicle')).toBeFocused();
		await expect(option(page, 'Icicle')).toHaveAttribute('aria-checked', 'true');
		await page.keyboard.press('ArrowLeft');
		await expect(option(page, 'Treemap')).toBeFocused();
		await expect(page.getByTestId('treemap-announcer')).toHaveCount(1);
		await screenshot(page, 'treemap-selector-focus.png');
	});
});

test.describe('treemap', () => {
	test('the root with Users selected (03.75)', async ({ page }) => {
		await open(page, `${MAC}&viz=treemap`);
		await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
		await row(page, 'Users').click({ modifiers: [] });
		await crumbs(page).getByRole('button', { name: 'Macintosh HD' }).click();
		await block(page, 'Users').focus();
		await page.keyboard.press('ArrowUp');
		await page.keyboard.press('ArrowDown');
		await expect(block(page, 'Users')).toHaveAttribute('aria-current', 'true');
		await expect(row(page, 'Users')).toHaveAttribute('aria-selected', 'true');
		await screenshot(page, 'treemap-root.png');
	});

	test('a click enters, the focus header goes up, its gap only selects', async ({ page }) => {
		await open(page, `${MAC}&viz=treemap`);
		await tap(page, 'Users');
		await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD', 'Users']);
		await expect(block(page, /^Users, 530\sGB\. Subir un nivel$/)).toBeVisible();
		await expect(page.getByTestId('treemap-announcer')).toHaveText('Mostrando Users');
		// Users has one child that does not fill it: its gap is under jomalopez... or not; the
		// right margin of the focus is always its gap.
		const box = (await canvasOf(page).boundingBox())!;
		await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2);
		await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD', 'Users']);
		await expect(card(page)).toContainText('/Users');
		await clickAt(page, 40, 8);
		await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD']);
		await expect(card(page)).toContainText('Macintosh HD');
	});

	test('a large file is only selected, loose files dimmed and named, with the tooltip (03.76)', async ({
		page
	}) => {
		await open(page, `${MAC}&viz=treemap`);
		for (const name of ['Users', 'jomalopez', 'Downloads']) await tap(page, name);
		await tap(page, /^Fichero entrevista-completa\.mov,/);
		await expect(crumbs(page).getByRole('button').last()).toHaveText('Downloads');
		await expect(card(page)).toContainText('/Users/jomalopez/Downloads/entrevista-completa.mov');
		await expect(block(page, /^Otros ficheros, 300\sMB$/)).toHaveCount(1);
		const file = (await block(page, /^Fichero entrevista-completa\.mov,/).boundingBox())!;
		await page.mouse.move(file.x + file.width / 2, file.y + file.height / 2);
		const tip = page.getByTestId('treemap-tooltip');
		await expect(tip).toContainText('entrevista-completa.mov');
		await expect(tip).toContainText(/\/Users\/jomalopez\/.*entrevista-completa\.mov/);
		await page.evaluate(() => document.fonts.ready);
		await expect(page).toHaveScreenshot('treemap-files.png', { animations: 'disabled' });
	});

	test('the tooltip of a folder as tall as the map goes next to the pointer (fix-tooltip-tall-blocks)', async ({
		page
	}) => {
		await open(page, `${MAC}&viz=treemap`);
		const users = (await block(page, 'Users').boundingBox())!;
		const frame = (await canvasOf(page).boundingBox())!;
		const tip = page.getByTestId('treemap-tooltip');
		const GAP = 6; // space.6

		// On its header: just below the pointer, not stuck to the top of the map over it.
		const high = { x: users.x + 120, y: users.y + 8 };
		await page.mouse.move(high.x, high.y);
		await expect(tip).toContainText('/Users');
		await expect(tip).toHaveAttribute('data-side-y', 'below');
		let box = (await tip.boundingBox())!;
		// The gap counts the tooltip's border: it is measured whole (offset*, not client*).
		expect(Math.abs(box.y - high.y - GAP)).toBeLessThanOrEqual(1);

		// On its bottom edge, with no room below the pointer: just above it, inside the map.
		const low = { x: users.x + 120, y: users.y + users.height - 2 };
		await page.mouse.move(low.x, low.y);
		await expect(tip).toHaveAttribute('data-side-y', 'above');
		await expect(tip).toContainText('/Users');
		box = (await tip.boundingBox())!;
		expect(Math.abs(low.y - (box.y + box.height) - GAP)).toBeLessThanOrEqual(1);
		expect(box.y).toBeGreaterThanOrEqual(frame.y - 1);
	});

	test('keyboard: one Tab stop, arrows, Enter, Backspace and Space', async ({ page }) => {
		await open(page, `${MAC}&viz=treemap`);
		await block(page, 'Macintosh HD').focus();
		await expect(map(page).locator('button[tabindex="0"]')).toHaveCount(1);
		await page.keyboard.press('ArrowDown');
		await expect(block(page, 'Users')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(block(page, 'Applications')).toBeFocused();
		await expect(card(page)).toContainText('/Applications');
		await page.keyboard.press('Enter');
		await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD', 'Applications']);
		await expect(block(page, /Subir un nivel$/)).toBeFocused();
		await page.keyboard.press('Backspace');
		await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD']);
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowDown');
		await expect(block(page, 'jomalopez')).toBeFocused();
		await page.keyboard.press(' ');
		await expect(block(page, /^jomalopez, .*protegida/)).toBeFocused();
		await expect(chips(page)).toHaveCount(0);
		await page.keyboard.press('Tab');
		await expect(map(page).locator(':focus')).toHaveCount(0);
	});

	test('marked blocks and the context menu (03.77)', async ({ page }) => {
		await open(page, `${MAC}&viz=treemap`);
		for (const name of ['Users', 'jomalopez', 'Library']) await tap(page, name);
		await tap(page, /^Caches, 29,4\sGB/, 'right');
		await menu(page).getByRole('menuitem', { name: 'Marcar para borrar' }).click();
		await expect(chips(page)).toHaveCount(1);
		await expect(block(page, /^Caches, .*, marcada$/)).toHaveCount(1);
		await tap(page, 'Developer');
		await block(page, 'DerivedData').focus();
		await page.keyboard.press('Shift+F10');
		await expect(menu(page)).toBeVisible();
		await expect(menu(page)).toContainText('DerivedData');
		await expect(menu(page).getByRole('menuitem', { name: 'Marcar para borrar' })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(block(page, 'DerivedData')).toBeFocused();
		await crumbs(page).getByRole('button', { name: 'Library' }).click();
		// Right after a menu from the keyboard, the browser's own `contextmenu` is ignored.
		await page.waitForTimeout(600);
		await tap(page, 'Developer', 'right');
		await expect(menu(page)).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		await expect(page).toHaveScreenshot('treemap-menu.png', { animations: 'disabled' });
	});

	test('deleting with the treemap shown recalculates without rescanning', async ({ page }) => {
		await open(page, `${MAC}&viz=treemap`);
		for (const name of ['Users', 'jomalopez', 'Library']) await tap(page, name);
		await page.getByRole('checkbox', { name: 'Marcar Caches para borrar' }).click();
		await cart(page).getByRole('button', { name: 'Revisar y borrar…' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Mover a la Papelera' }).click();
		await expect(page.getByTestId('explore-notice')).toContainText('Movido a la Papelera');
		await expect(block(page, /^Caches, 29,4\sGB/)).toHaveCount(0);
		await expect(block(page, /^Library, 171\sGB\. Subir un nivel$/)).toHaveCount(1);
		const actions = await page.evaluate(() =>
			(window.__barrenderoMockActions ?? []).map((a) => a.action)
		);
		expect(actions).not.toContain('scan');
	});

	test('2,000 small children leave only the focus header (03.78)', async ({ page }) => {
		await open(page, `${EDGE}&viz=treemap`);
		await tap(page, 'Miles de carpetas');
		await expect(crumbs(page).getByRole('button').last()).toHaveText('Miles de carpetas');
		await expect(map(page).getByRole('button')).toHaveCount(1);
		await screenshot(page, 'treemap-thousands.png');
	});

	test('deep focus: the path wraps and the selector stays visible', async ({ page }) => {
		await open(page, `${EDGE}&viz=treemap`);
		await tap(page, 'Profundo');
		for (let i = 1; i <= 11; i++) await tap(page, `nivel-${i}`);
		await expect(crumbs(page).getByRole('button')).toHaveCount(13);
		await expect(toggle(page)).toBeInViewport();
		const nav = (await crumbs(page).boundingBox())!;
		const sel = (await toggle(page).boundingBox())!;
		expect(nav.x + nav.width).toBeLessThanOrEqual(sel.x);
		const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(scroll).toBeLessThanOrEqual(1440);
	});

	test('fills the height left without a page scroll, and redraws when the panel is dragged', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await open(page, `${MAC}&viz=treemap`);
		const scroll = await page.evaluate(() => [
			document.documentElement.scrollHeight,
			window.innerHeight
		]);
		expect(scroll[0]).toBeLessThanOrEqual(scroll[1]);
		const before = (await canvasOf(page).boundingBox())!;
		expect(before.height).toBeGreaterThanOrEqual(320);
		const asked = await viewsAsked(page);
		const splitter = page.getByRole('separator', { name: 'Ancho del panel' });
		const s = (await splitter.boundingBox())!;
		await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
		await page.mouse.down();
		await page.mouse.move(s.x - 150, s.y + s.height / 2, { steps: 6 });
		await page.mouse.up();
		await expect
			.poll(async () => (await canvasOf(page).boundingBox())!.width)
			.toBeLessThan(before.width - 100);
		expect(await viewsAsked(page)).toBe(asked);
	});

	test('Windows 11: C: in the treemap (03.80)', async ({ page }) => {
		await open(page, `${WINDOWS_C}&viz=treemap`);
		await expect(block(page, /^Windows \(C:\),/)).toHaveAttribute('aria-current', 'true');
		await screenshot(page, 'treemap-windows.png');
	});

	test('the move between views is animated, and not with reduced motion', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await open(page, `${MAC}&viz=treemap`);
		const before = await viewsAsked(page);
		await page.evaluate(() => {
			(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.frames = [];
		});
		await tap(page, 'Users');
		await page.waitForTimeout(700);
		const animated = await page.evaluate(
			() =>
				(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.frames
					.length
		);
		expect(animated).toBeGreaterThan(5);
		expect(await viewsAsked(page)).toBe(before + 1);

		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.evaluate(() => {
			(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.frames = [];
		});
		await crumbs(page).getByRole('button', { name: 'Macintosh HD' }).click();
		await page.waitForTimeout(700);
		const direct = await page.evaluate(
			() =>
				(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.frames
					.length
		);
		expect(direct).toBeLessThanOrEqual(2);
	});
});
