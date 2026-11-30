import { expect, test, type Page } from '@playwright/test';

// Settings and the language setting (add-language-setting; specs app-settings and localization)
// against the production build with the simulated backend. `?lang=` plays the language of the
// system; the choice is remembered in `localStorage`, which each test starts without any setting
// (only the map view, chosen in playwright.config.ts). References:
// docs/design-hifi/06-ajustes-macos.png … 06.4-foco.png, 01.12 and 3.81.

const MAC = '/scan/%2F?scan=instant';

const gear = (page: Page, name = 'Ajustes') =>
	page.getByTestId('open-settings').and(page.getByRole('button', { name }));
const dialog = (page: Page, name = 'Ajustes') => page.getByRole('dialog', { name });
const languages = (page: Page, name = 'Idioma') =>
	dialog(page, name === 'Idioma' ? 'Ajustes' : 'Settings').getByRole('group', { name });
const option = (page: Page, name: string, group = 'Idioma') =>
	languages(page, group).getByRole('radio', { name, exact: true });
const list = (page: Page) => page.getByRole('listbox', { name: /^(Contenido de|Contents of) / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero |File )?${name},`) });
const checkbox = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Marcar ${name} para borrar` });
const map = (page: Page, name = 'Mapa de carpetas') => page.getByRole('group', { name });

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function openExplorer(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
});

test.describe('opening Settings', () => {
	test('from the gear of Drives: focus on the dialog, Tab from the X, Esc gives it back', async ({
		page
	}) => {
		await page.goto('/?lang=es');
		await gear(page).click();
		await expect(dialog(page)).toBeVisible();
		await expect(dialog(page).getByRole('heading', { name: 'General' })).toBeVisible();
		// improve-dialog-close-and-focus: the focus is on the dialog, no option highlighted.
		await expect(dialog(page)).toBeFocused();
		// The focus stays inside: Tab goes to the X, to the group, to «Apariencia» (add-light-theme),
		// to «Usar Claude» (add-ai-folder-explain), to «Cerrar» and back to the X.
		const [x, close] = [
			dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).first(),
			dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last()
		];
		await page.keyboard.press('Tab');
		await expect(x).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(option(page, 'Igual que el sistema (Español)')).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(
			dialog(page)
				.getByRole('group', { name: 'Apariencia' })
				.getByRole('radio', { name: 'Igual que el sistema', exact: true })
		).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(dialog(page).getByRole('checkbox', { name: 'Usar Claude' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(close).toBeFocused();
		await expect(close).toHaveAttribute('data-variant', 'primary');
		await page.keyboard.press('Tab');
		await expect(x).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		await expect(gear(page)).toBeFocused();
	});

	test('«Cerrar» and the X close it too', async ({ page }) => {
		await page.goto('/?lang=es');
		for (const which of ['last', 'first'] as const) {
			await gear(page).click();
			await dialog(page).getByRole('button', { name: 'Cerrar', exact: true })[which]().click();
			await expect(dialog(page)).toBeHidden();
			await expect(gear(page)).toBeFocused();
		}
	});

	test('from the gear of the Explorer, keeping focus, selection and marks', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await openExplorer(page, `${MAC}&lang=es`);
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await row(page, name).click();
			await expect(list(page)).toHaveAccessibleName(`Contenido de ${name}`);
		}
		await checkbox(page, 'Caches').click();
		await checkbox(page, 'Developer').click();
		const selection = await page.getByTestId('selection-card').innerText();

		await gear(page).click();
		await expect(dialog(page)).toBeVisible();
		await page.keyboard.press('Escape');

		await expect(list(page)).toHaveAccessibleName('Contenido de Library');
		await expect(page.getByTestId('selection-card')).toHaveText(selection);
		await expect(checkbox(page, 'Caches')).toBeChecked();
		await expect(checkbox(page, 'Developer')).toBeChecked();
	});

	test('«Ajustes…» of the macOS menu opens it over Analizando without stopping the scan', async ({
		page
	}) => {
		await page.goto('/scan/%2F?at=40&lang=es');
		const progress = page.getByRole('progressbar');
		await expect(progress).toBeVisible();
		await page.waitForFunction(() => window.__barrenderoMock !== undefined);
		await page.evaluate(() => window.__barrenderoMock!.openSettings());
		await expect(dialog(page)).toBeVisible();
		// A second «Ajustes…» does not open another one.
		await page.evaluate(() => window.__barrenderoMock!.openSettings());
		await expect(page.getByRole('dialog')).toHaveCount(1);
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		await expect(page).toHaveURL(/\/scan\//);
		await page.evaluate(() => window.__barrenderoMock!.scan.finish());
		await expect(page).toHaveURL(/\/explore\/\d+$/);
	});
});

test.describe('choosing the language', () => {
	test('the options with a Spanish system and nothing chosen (06)', async ({ page }) => {
		await page.goto('/?lang=es');
		await gear(page).click();
		await expect(option(page, 'Igual que el sistema (Español)')).toBeChecked();
		await expect(option(page, 'Español')).not.toBeChecked();
		await expect(option(page, 'English')).not.toBeChecked();
		await expect(languages(page).getByText('English', { exact: true })).toHaveAttribute(
			'lang',
			'en'
		);
		await screenshot(page, 'settings-macos.png');
	});

	test('choosing «English» switches everything at once and is remembered (06.1)', async ({
		page
	}) => {
		await page.goto('/?lang=es');
		await gear(page).click();
		await option(page, 'English').check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(dialog(page, 'Settings')).toBeVisible();
		await expect(option(page, 'Same as system (Español)', 'Language')).not.toBeChecked();
		await expect(option(page, 'English', 'Language')).toBeChecked();
		await expect(page.getByRole('heading', { name: 'Drives' })).toBeAttached();
		await screenshot(page, 'settings-english.png');

		await page.keyboard.press('Escape');
		await expect(gear(page, 'Settings')).toBeFocused();
		await expect(page.getByRole('article', { name: 'Samsung T7' })).toContainText('360 GB free');

		await page.reload();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(page.getByRole('heading', { name: 'Drives' })).toBeVisible();
	});

	test('«Igual que el sistema» follows the system again', async ({ page }) => {
		await page.goto('/?lang=es');
		await gear(page).click();
		await option(page, 'English').check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await option(page, 'Same as system (Español)', 'Language').check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'es');
		await page.goto('/?lang=en');
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	});

	test('a choice wins over the system', async ({ page }) => {
		await page.goto('/?lang=en');
		await gear(page, 'Settings').click();
		await expect(option(page, 'Same as system (English)', 'Language')).toBeChecked();
		await option(page, 'Español', 'Language').check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'es');
		await page.goto('/?lang=en');
		await expect(page.locator('html')).toHaveAttribute('lang', 'es');
		await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();
	});

	test('in the Explorer the texts, the map and the sizes change, and nothing else', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await openExplorer(page, `${MAC}&lang=es`);
		for (const name of ['Users', 'jomalopez', 'Downloads']) {
			await row(page, name).click();
		}
		await expect(list(page)).toHaveAccessibleName('Contenido de Downloads');
		const otros = map(page).getByRole('button', { name: 'Otros ficheros, 300 MB' });
		await expect(otros).toHaveCount(1);
		// By position: the group of the map changes its name with the language.
		const canvas = page.locator('canvas').first();
		const before = await canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL());

		await gear(page).click();
		await option(page, 'English').check();
		await page.keyboard.press('Escape');

		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(list(page)).toHaveAccessibleName('Contents of Downloads');
		await expect(
			map(page, 'Folder map').getByRole('button', { name: 'Other files, 300 MB' })
		).toHaveCount(1);
		// The map is drawn again with the English texts.
		await expect
			.poll(() => canvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL()))
			.not.toBe(before);
		await expect(page.getByRole('button', { name: 'Rescan', exact: true })).toBeVisible();

		// The treemap too.
		await page.getByRole('radio', { name: 'Treemap' }).check();
		await expect(
			map(page, 'Folder map').getByRole('button', { name: /^Other files, / })
		).toHaveCount(1);
	});
});

test.describe('a choice that cannot be saved', () => {
	test('applies it, says so with the OS message, and the warning goes once saved (06.3)', async ({
		page
	}) => {
		await page.goto('/?lang=en&langSaveFail');
		await gear(page, 'Settings').click();
		await option(page, 'Español', 'Language').check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'es');
		const warning = page.getByTestId('settings-save-failed');
		await expect(warning).toContainText('No se ha podido guardar la elección');
		await expect(warning).toContainText(
			'Barrendero seguirá en español hasta que lo cierres y volverá a abrirse en inglés.'
		);
		await expect(warning).toContainText('No space left on device (os error 28)');
		await expect(option(page, 'Español')).toBeChecked();
		await screenshot(page, 'settings-save-failed.png');

		// Closing and opening again keeps the warning until a choice is saved.
		await page.keyboard.press('Escape');
		await gear(page).click();
		await expect(warning).toBeVisible();

		await page.evaluate(() => window.__barrenderoMock!.setLangSaveFail(false));
		await option(page, 'Español').check({ force: true });
		await option(page, 'English').check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(warning).toBeHidden();
	});
});

test('Windows 11 (06.2)', async ({ page }) => {
	await page.goto('/?drives=windows&lang=es');
	await gear(page).click();
	await expect(option(page, 'Igual que el sistema (Español)')).toBeChecked();
	await screenshot(page, 'settings-windows.png');
});

test('the focus on an option (06.4)', async ({ page }) => {
	await page.goto('/?lang=es');
	await gear(page).click();
	// The dialog opens with nothing focused: Tab goes to the X and then to the language.
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('ArrowDown');
	await expect(option(page, 'Español')).toBeFocused();
	await expect(page.locator('html')).toHaveAttribute('lang', 'es');
	await screenshot(page, 'settings-focus.png');
});

test('the gear in the headers (01.12, 3.81)', async ({ page }) => {
	await page.goto('/?lang=es&saved=some');
	await expect(gear(page)).toHaveAttribute('title', 'Ajustes');
	await expect(gear(page)).toHaveAttribute('aria-haspopup', 'dialog');
	await screenshot(page, 'settings-gear-drives.png');

	await page.setViewportSize({ width: 1440, height: 1060 });
	await openExplorer(page, `${MAC}&lang=es`);
	await expect(gear(page)).toBeVisible();
	await screenshot(page, 'settings-gear-explorer.png');
});
