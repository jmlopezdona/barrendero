import { expect, test, type Page } from '@playwright/test';

// The light theme (add-light-theme; specs design-system and app-settings) against the production
// build with the simulated backend. The tests run with a dark system (playwright.config.ts); here
// the system is light with `colorScheme: 'light'` or `?theme=light`, and `setSystemTheme()` plays a
// change of the system's appearance. References: docs/design-hifi/07-*.png … 07.9-ajustes.png.

const MAC = '/scan/%2F?scan=instant';

const gear = (page: Page) =>
	page.getByTestId('open-settings').and(page.getByRole('button', { name: 'Ajustes' }));
const dialog = (page: Page, name = 'Ajustes') => page.getByRole('dialog', { name });
const appearance = (page: Page, name: string) =>
	dialog(page).getByRole('group', { name: 'Apariencia' }).getByRole('radio', { name, exact: true });
const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${name},`) });
const checkbox = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Marcar ${name} para borrar` });
const map = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const block = (page: Page, name: string | RegExp) =>
	map(page).getByRole('button', {
		name: typeof name === 'string' ? new RegExp(`^${name},`) : name
	});

const menu = (page: Page) => page.getByTestId('context-menu');
const cart = (page: Page) => page.getByRole('region', { name: 'Para borrar' });
const html = (page: Page) => page.locator('html');

type Stats = { frames: number[]; navigations: number[] };

/** Views asked to the backend since the page was opened (as in treemap.test.ts). */
async function viewsAsked(page: Page): Promise<number> {
	return page.evaluate(
		() =>
			(window as unknown as { __barrenderoIcicleStats: Stats }).__barrenderoIcicleStats.navigations
				.length
	);
}

const LIGHT_CANVAS = 'rgb(244, 245, 247)';
const DARK_CANVAS = 'rgb(17, 19, 23)';

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function openExplorer(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1(\?.*)?$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
}

/** Library with Developer and Caches marked, as in the boards 07.4–07.7. */
async function markLibrary(page: Page, url = MAC) {
	await openExplorer(page, url);
	for (const name of ['Users', 'jomalopez', 'Library']) {
		await row(page, name).click();
		await expect(list(page)).toHaveAccessibleName(`Contenido de ${name}`);
	}
	await checkbox(page, 'Developer').click();
	await checkbox(page, 'Caches').click();
}

/** The colour of a pixel of the map's canvas, in device pixels. */
async function pixel(page: Page, x: number, y: number) {
	return map(page)
		.locator('canvas')
		.evaluate(
			(canvas: HTMLCanvasElement, [px, py]) =>
				Array.from(canvas.getContext('2d')!.getImageData(px, py, 1, 1).data),
			[x, y]
		);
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

test.describe('with the system in light', () => {
	test.use({ colorScheme: 'light' });

	test('Drives on macOS (07.1) and Windows (07.2)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/?saved=some');
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		// «Igual que el sistema»: no data-theme, the CSS follows prefers-color-scheme.
		await expect(html(page)).not.toHaveAttribute('data-theme');
		await screenshot(page, 'theme-drives.png');
		await page.goto('/?saved=some&drives=windows');
		await screenshot(page, 'theme-drives-windows.png');
	});

	test('Scanning with warnings (07.3)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 820 });
		await page.goto('/scan/%2F?scan=warnings&at=62');
		await expect(page.getByRole('progressbar')).toBeVisible();
		await screenshot(page, 'theme-scan.png');
	});

	test('the Explorer with the icicle, marks and «Para borrar» (07.4)', async ({ page }) => {
		await markLibrary(page);
		await expect(cart(page)).toContainText('108 GB');
		await screenshot(page, 'theme-explorer.png');
	});

	test('the treemap with the context menu (07.5)', async ({ page }) => {
		await openExplorer(page, `${MAC}&viz=treemap`);
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await block(page, name).click({ position: { x: 6, y: 6 } });
		}
		await block(page, /^Caches, 29,4\sGB/).click({ position: { x: 6, y: 6 }, button: 'right' });
		await menu(page).getByRole('menuitem', { name: 'Marcar para borrar' }).click();
		await block(page, 'Developer').click({ position: { x: 6, y: 6 } });
		await page.waitForTimeout(600);
		await block(page, 'DerivedData').click({ position: { x: 6, y: 6 }, button: 'right' });
		await expect(menu(page)).toBeVisible();
		await screenshot(page, 'theme-treemap-menu.png');
	});

	test('confirming the deletion (07.6) and the notice with «Deshacer» (07.7)', async ({ page }) => {
		await markLibrary(page);
		await cart(page).getByRole('button', { name: 'Revisar y borrar…' }).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await screenshot(page, 'theme-confirm.png');
		await page.getByRole('dialog').getByRole('button', { name: 'Mover a la Papelera' }).click();
		await expect(page.getByRole('dialog')).toBeHidden();
		await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();
		await screenshot(page, 'theme-undo.png');
	});

	test('Suggestions (07.8)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 1000 });
		await openExplorer(page, MAC);
		await page.getByTestId('explore-suggestions').click();
		await expect(page.getByTestId('suggestions')).toBeVisible();
		await screenshot(page, 'theme-suggestions.png');
	});

	test('Claude’s suggestions with a selected one (add-ai-drive-analysis)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 1740 });
		await page.goto(`${MAC}&trashBefore&aiOn&aiDrive=saved`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		await page.getByTestId('explore-suggestions').click();
		await expect(page.getByTestId('claude-report')).toBeVisible();
		await page.getByRole('checkbox', { name: 'Instaladores', exact: true }).check();
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		await page.evaluate(() => document.fonts.ready);
		await page.mouse.move(0, 0);
		await expect(page).toHaveScreenshot('theme-claude-suggestions.png', {
			animations: 'disabled',
			fullPage: true
		});
	});
});

test.describe('the appearance in Settings', () => {
	test('«Claro» over a dark system, in the Explorer, keeping focus, selection and marks (07.9)', async ({
		page
	}) => {
		await markLibrary(page);

		const selection = await page.getByTestId('selection-card').innerText();
		await expect(html(page)).toHaveCSS('background-color', DARK_CANVAS);

		await gear(page).click();
		await expect(appearance(page, 'Igual que el sistema')).toBeChecked();
		await expect(dialog(page)).toContainText(
			'«Igual que el sistema» sigue el modo claro u oscuro de macOS.'
		);
		await appearance(page, 'Claro').check();
		await expect(html(page)).toHaveAttribute('data-theme', 'light');
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		await page.setViewportSize({ width: 1280, height: 800 });
		await screenshot(page, 'theme-settings.png');
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.keyboard.press('Escape');

		await expect(page.getByTestId('selection-card')).toHaveText(selection);
		await expect(cart(page)).toContainText('108 GB');
		// Remembered: the next run opens in light.
		await page.reload();
		await expect(html(page)).toHaveAttribute('data-theme', 'light');
	});

	test('«Oscuro» wins over a light system, and «Igual que el sistema» follows it again', async ({
		page
	}) => {
		await page.goto('/?theme=light');
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		await gear(page).click();
		await appearance(page, 'Oscuro').check();
		await expect(html(page)).toHaveCSS('background-color', DARK_CANVAS);
		// A change of the system does not change a fixed choice.
		await page.evaluate(() => window.__barrenderoMock?.setSystemTheme('light'));
		await expect(html(page)).toHaveCSS('background-color', DARK_CANVAS);
		await appearance(page, 'Igual que el sistema').check();
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		await page.evaluate(() => window.__barrenderoMock?.setSystemTheme('dark'));
		await expect(html(page)).toHaveCSS('background-color', DARK_CANVAS);
	});

	test('a choice that cannot be saved is applied, with the warning until one is saved', async ({
		page
	}) => {
		await page.goto('/?settingsSaveFail');
		await gear(page).click();
		await appearance(page, 'Claro').check();
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		const warning = page.getByTestId('settings-save-failed');
		await expect(warning).toContainText('No se ha podido guardar la elección');
		await expect(warning).toContainText(
			'Se aplica ahora, pero no se recordará al volver a abrir Barrendero.'
		);
		await expect(warning).toContainText('No space left on device (os error 28)');
		await page.evaluate(() => window.__barrenderoMock?.setLangSaveFail(false));
		await appearance(page, 'Oscuro').check();
		await expect(warning).toBeHidden();
	});

	test('the hint names Windows on Windows', async ({ page }) => {
		await page.goto('/?drives=windows');
		await gear(page).click();
		await expect(dialog(page)).toContainText(
			'«Igual que el sistema» sigue el modo claro u oscuro de Windows.'
		);
	});
});

test.describe('the system changes with the app open', () => {
	test('the Explorer goes light without asking for views and keeps its state', async ({ page }) => {
		await markLibrary(page);
		await row(page, 'Containers').click();
		const selection = await page.getByTestId('selection-card').innerText();
		const before = await pixel(page, 2, 2);
		const views = await viewsAsked(page);

		await page.evaluate(() => window.__barrenderoMock?.setSystemTheme('light'));
		await expect(html(page)).toHaveCSS('background-color', LIGHT_CANVAS);
		// The canvas of the map is drawn again with the light palette.
		await expect.poll(() => pixel(page, 2, 2)).not.toEqual(before);
		await expect(page.getByTestId('selection-card')).toHaveText(selection);
		await expect(cart(page)).toContainText('108 GB');
		expect(await viewsAsked(page)).toBe(views);

		await page.evaluate(() => window.__barrenderoMock?.setSystemTheme('dark'));
		await expect(html(page)).toHaveCSS('background-color', DARK_CANVAS);
	});
});

test.describe('«¿Qué es esto?» in light (add-ai-folder-explain)', () => {
	test.use({ colorScheme: 'light' });

	test('the report reads well in light', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.goto(`${MAC}&aiOn&aiDelay=0`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		await row(page, 'Users').click();
		await row(page, 'jomalopez').click({ button: 'right' });
		await page
			.getByTestId('context-menu')
			.getByRole('menuitem', { name: /^¿Qué es esto\?/ })
			.click();
		const report = page
			.getByRole('dialog', { name: '¿Qué es «jomalopez»?' })
			.getByTestId('ai-report');
		await expect(report).toBeVisible();
		await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(244, 245, 247)');
		await expect(page).toHaveScreenshot('ai-report-light.png', { animations: 'disabled' });
	});
});
