import { expect, test, type Page } from '@playwright/test';

// Protected paths in the Explorer (add-protected-paths, D7): padlock in the rows, line of the
// selection card and what the screen reader says, against the production build with the
// simulated backend (the fixtures mark the protected entries). References:
// docs/design-hifi/03.28–03.32, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';
const PROTECTED_LINE = 'Protegida: no se puede borrar desde Barrendero';

const panel = (page: Page) => page.getByTestId('children-panel');
const list = (page: Page) => panel(page).getByRole('listbox');
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
/** The `li` of a row, which holds the option and its padlock. */
const rowItem = (page: Page, name: string) =>
	list(page)
		.locator('li')
		.filter({
			has: page.getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) })
		});
const block = (page: Page, name: string) =>
	page
		.getByRole('group', { name: 'Mapa de carpetas' })
		.getByRole('button', { name: new RegExp(`^${escape(name)},`) });
const card = (page: Page) => page.getByTestId('selection-card');

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(panel(page)).toBeVisible();
}

/** Enters each folder with a click on its row (update-panel-navigation). */
async function enter(page: Page, ...names: string[]) {
	for (const name of names) {
		await row(page, name).click();
		await expect(panel(page).getByRole('heading')).toHaveText(`Dentro de ${name}`);
	}
}

/** Selects a row without entering it: with the arrows, as a click on a folder would enter it. */
async function select(page: Page, name: string) {
	const labels = await list(page)
		.getByRole('option')
		.evaluateAll((rows) => rows.map((r) => r.getAttribute('aria-label') ?? ''));
	const index = labels.findIndex((label) => new RegExp(`^(Fichero )?${escape(name)},`).test(label));
	expect(index).toBeGreaterThanOrEqual(0);
	await list(page).locator('[tabindex="0"]').focus();
	await page.keyboard.press('Home');
	for (let i = 0; i < index; i++) await page.keyboard.press('ArrowDown');
	await expect(row(page, name)).toHaveAttribute('aria-selected', 'true');
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function lockedRows(page: Page, names: string[]): Promise<string[]> {
	const locked: string[] = [];
	for (const name of names) {
		if ((await rowItem(page, name).getByTestId('lock').count()) > 0) locked.push(name);
	}
	return locked;
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('padlocks in the list of the macOS root; the root is protected (03.28)', async ({ page }) => {
	await open(page, MAC);
	expect(await lockedRows(page, ['Users', 'Applications', 'System', 'Library', 'private'])).toEqual(
		['Users', 'Applications', 'System', 'Library', 'private']
	);
	await expect(rowItem(page, 'System').getByRole('img', { name: 'Protegida' })).toBeVisible();
	await expect(row(page, 'System')).toHaveAccessibleName(/^System, .*, protegida$/);
	await expect(card(page).getByTestId('selection-protected')).toHaveText(PROTECTED_LINE);
	await screenshot(page, 'protected-root.png');
});

test('a protected folder selected: the card says it (03.29)', async ({ page }) => {
	await open(page, MAC);
	await select(page, 'System');
	await expect(card(page)).toContainText('/System');
	await expect(card(page).getByTestId('selection-protected')).toHaveText(PROTECTED_LINE);
	await screenshot(page, 'protected-selected.png');
});

test('the home folder: standard folders protected themselves, not what they hold (03.30)', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez');
	expect(
		await lockedRows(page, ['Library', 'Development', 'Movies', 'Downloads', 'Pictures'])
	).toEqual(['Library', 'Movies', 'Downloads', 'Pictures']);
	await screenshot(page, 'protected-home.png');
	await select(page, 'Development');
	await expect(card(page).getByTestId('selection-protected')).toHaveCount(0);
	await enter(page, 'Library');
	expect(await lockedRows(page, ['Developer', 'Caches'])).toEqual([]);
});

test('the screen reader hears that a block is protected', async ({ page }) => {
	await open(page, MAC);
	await expect(block(page, 'System')).toHaveAccessibleName(/^System, 63,8\sGB, protegida$/);
	await expect(block(page, 'Users')).toHaveAccessibleName(/, protegida$/);
	await enter(page, 'Users', 'jomalopez');
	await expect(block(page, 'Development')).not.toHaveAccessibleName(/protegid/);
});

test('Windows 11: padlocks at C: and in the home folder (03.31, 03.32)', async ({ page }) => {
	await open(page, WINDOWS_C);
	expect(
		await lockedRows(page, [
			'Users',
			'SteamLibrary',
			'Program Files',
			'Windows',
			'pagefile.sys',
			'ProgramData'
		])
	).toEqual(['Users', 'Program Files', 'Windows', 'pagefile.sys', 'ProgramData']);
	await expect(row(page, 'pagefile.sys')).toHaveAccessibleName(
		/^Fichero pagefile\.sys, .*, protegido$/
	);
	await screenshot(page, 'protected-windows.png');
	await enter(page, 'Users', 'jomalopez');
	expect(await lockedRows(page, ['AppData', 'source', 'Videos', 'Downloads', '.nuget'])).toEqual([
		'AppData',
		'Videos',
		'Downloads'
	]);
	await screenshot(page, 'protected-windows-home.png');
	await enter(page, 'AppData', 'Local');
	expect(await lockedRows(page, ['Docker', 'Temp'])).toEqual([]);
});
