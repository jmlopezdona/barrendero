import { expect, test, type Page } from '@playwright/test';

// Panel with the children of the focus and context menu of the Explorer (add-folder-panel, D7)
// against the production build with the simulated backend. References:
// docs/design-hifi/03.19–03.27, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant';
const EDGE = '/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

const panel = (page: Page) => page.getByTestId('children-panel');
const list = (page: Page) => panel(page).getByRole('listbox');
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
const block = (page: Page, name: string) =>
	page
		.getByRole('group', { name: 'Mapa de carpetas' })
		.getByRole('button', { name: new RegExp(`^${escape(name)},`) });
const card = (page: Page) => page.getByTestId('selection-card');
const menu = (page: Page) => page.getByTestId('context-menu');
const notice = (page: Page) => page.getByTestId('explore-notice');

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
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

const actions = (page: Page) =>
	page.evaluate(
		() =>
			(window as unknown as { __barrenderoMockActions?: unknown[] }).__barrenderoMockActions ?? []
	);

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the panel of the root: title, count and rows by size (03.19)', async ({ page }) => {
	await open(page, MAC);
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Macintosh HD');
	await expect(panel(page)).toContainText('6 elementos');
	await expect(list(page)).toHaveAttribute('aria-label', 'Contenido de Macintosh HD');
	await expect(list(page).getByRole('option')).toHaveCount(6);
	await expect(list(page).getByRole('option').first()).toHaveAccessibleName(
		/^Users, 530\sGB, protegida$/
	);
	await expect(list(page).getByRole('option').last()).toHaveAccessibleName(/^Otros ficheros, /);
	// No row has a button: a click on the row enters (update-panel-navigation).
	await expect(list(page).getByRole('button')).toHaveCount(0);
	await expect(
		page.getByText('Clic: entrar · clic derecho: acciones · Espacio: marcar')
	).toBeVisible();
	await page.mouse.move(0, 0);
	await screenshot(page, 'panel-normal.png');
});

test('one selection for the icicle and the list', async ({ page }) => {
	await open(page, MAC);
	await select(page, 'Applications');
	await expect(row(page, 'Applications')).toHaveAttribute('aria-selected', 'true');
	await expect(card(page)).toContainText('Applications');
	await expect(card(page)).toContainText('/Applications');
	await expect(block(page, 'Applications')).toHaveAttribute('aria-current', 'true');

	await block(page, 'Macintosh HD').focus();
	await page.keyboard.press('ArrowDown');
	await expect(row(page, 'Users')).toHaveAttribute('aria-selected', 'true');
	await expect(row(page, 'Applications')).toHaveAttribute('aria-selected', 'false');
});

test('entering from the list: a click on the row and Intro; Backspace goes up', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users');
	await expect(block(page, '↑ Users').or(block(page, 'Users'))).toBeVisible();
	await expect(card(page)).toContainText('/Users');
	await select(page, 'jomalopez');
	await page.keyboard.press('Enter');
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de jomalopez');
	await select(page, 'Library');
	await page.keyboard.press('Backspace');
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Users');
});

test('keyboard of the list: one Tab stop, arrows, Home and End', async ({ page }) => {
	await open(page, MAC);
	await expect(list(page).locator('[tabindex="0"]')).toHaveCount(1);
	await select(page, 'Users');
	await page.keyboard.press('ArrowDown');
	await expect(row(page, 'Applications')).toBeFocused();
	await expect(card(page)).toContainText('Applications');
	// The arrows select without entering.
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Macintosh HD');
	await page.keyboard.press('End');
	await expect(row(page, 'Otros ficheros')).toBeFocused();
	await expect(card(page)).toContainText('Otros ficheros');
	await page.keyboard.press('Home');
	await expect(row(page, 'Users')).toBeFocused();
	await expect(list(page).locator('[tabindex="0"]')).toHaveAccessibleName(/^Users,/);
});

test('2,000 children: 200 rows, the rest in the footer, a row without block (03.22)', async ({
	page
}) => {
	await open(page, EDGE);
	await enter(page, 'Miles de carpetas');
	await expect(panel(page)).toContainText('2.000 elementos');
	await expect(list(page).getByRole('option')).toHaveCount(200);
	await expect(page.getByTestId('children-rest')).toHaveText(/y 1\.800 más\s*9,0\sGB/);
	await select(page, 'entrada-0003');
	await expect(card(page)).toContainText('entrada-0003');
	await expect(card(page)).toContainText('/Volumes/Casos extremos/Miles de carpetas/entrada-0003');
	await expect(
		page.getByRole('group', { name: 'Mapa de carpetas' }).locator('[aria-current="true"]')
	).toHaveCount(0);
	await page.mouse.move(0, 0);
	await screenshot(page, 'panel-thousands.png');
});

test('long names are cut in the list (03.23)', async ({ page }) => {
	await open(page, EDGE);
	const long = list(page).getByRole('option', { name: /^Carpeta con un nombre larguísimo/ });
	await long.focus();
	await page.keyboard.press('Home');
	await expect(long).toHaveAttribute('aria-selected', 'true');
	const [name, size] = await Promise.all([
		long.locator('.text').boundingBox(),
		long.locator('.size').boundingBox()
	]);
	expect(name!.x + name!.width).toBeLessThanOrEqual(size!.x);
	await page.mouse.move(0, 0);
	await screenshot(page, 'panel-long-names.png');
});

test('menu of a block: right click, its header and the actions; Esc closes it (03.20)', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await block(page, 'DerivedData').click({ button: 'right' });
	await expect(menu(page)).toHaveAttribute('role', 'menu');
	await expect(menu(page)).toHaveAccessibleName('Acciones de DerivedData');
	await expect(menu(page)).toContainText('DerivedData');
	// Cut in the middle (it keeps the name), whole in the title.
	await expect(menu(page).locator('.path')).toHaveAttribute(
		'title',
		'/Users/jomalopez/Library/Developer/DerivedData'
	);
	await expect(menu(page).getByRole('menuitem')).toHaveText([
		/^\s*Marcar para borrar\s*Espacio\s*$/,
		/^\s*Mostrar en Finder\s*$/,
		/^\s*Copiar ruta\s*$/,
		/^\s*Volver a analizar esta carpeta\s*$/
	]);
	await expect(card(page)).toContainText('DerivedData');
	await screenshot(page, 'panel-menu-block.png');
	await page.keyboard.press('Escape');
	await expect(menu(page)).toHaveCount(0);
});

test('the menu key and Mayús+F10 open it on a block', async ({ page }) => {
	await open(page, MAC);
	await block(page, 'Macintosh HD').focus();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Shift+F10');
	await expect(menu(page)).toHaveAccessibleName('Acciones de Users');
	await page.keyboard.press('Escape');
	await expect(block(page, 'Users')).toBeFocused();
	await page.keyboard.press('ContextMenu');
	await expect(menu(page)).toHaveAccessibleName('Acciones de Users');
});

test('Windows: menu of a row with the keyboard, focus back on Esc (03.21)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await enter(page, 'Users', 'jomalopez');
	await select(page, 'AppData');
	await page.mouse.move(0, 0);
	await page.keyboard.press('Shift+F10');
	// «Marcar para borrar» is disabled: AppData is protected (add-deletion-cart).
	await expect(menu(page).getByRole('menuitem')).toHaveText([
		/^\s*Marcar para borrar\s*Espacio\s*$/,
		/^\s*Mostrar en el Explorador\s*$/,
		/^\s*Copiar ruta\s*$/,
		// Reading it again deletes nothing: also for a protected folder (add-folder-rescan).
		/^\s*Volver a analizar esta carpeta\s*$/
	]);
	await expect(
		menu(page).getByRole('menuitem', { name: 'Mostrar en el Explorador' })
	).toBeFocused();
	await expect(menu(page)).toContainText('C:\\Users\\jomalopez\\AppData');
	await screenshot(page, 'panel-menu-row-windows.png');
	await page.keyboard.press('Escape');
	await expect(menu(page)).toHaveCount(0);
	await expect(row(page, 'AppData')).toBeFocused();
});

test('copy the path: the backend copies it and the toast says so (03.24)', async ({ page }) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await block(page, 'DerivedData').click({ button: 'right' });
	await menu(page).getByRole('menuitem', { name: 'Copiar ruta' }).click();
	await expect(menu(page)).toHaveCount(0);
	expect(await actions(page)).toEqual([
		{ action: 'copy', path: '/Users/jomalopez/Library/Developer/DerivedData' }
	]);
	await expect(notice(page).getByRole('status')).toContainText('Ruta copiada');
	await expect(notice(page)).toContainText('/Users/jomalopez/Library/Developer/DerivedData');
	await page.mouse.move(0, 0);
	await screenshot(page, 'panel-copied.png');
	await notice(page).getByRole('button', { name: 'Cerrar aviso' }).click();
	await expect(notice(page).getByRole('status')).toHaveCount(0);
});

test('«Otros ficheros» acts on its folder', async ({ page }) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await row(page, 'Otros ficheros').click({ button: 'right' });
	await expect(menu(page)).toContainText('/Users/jomalopez/Library');
	await menu(page).getByRole('menuitem', { name: 'Mostrar en Finder' }).click();
	expect(await actions(page)).toEqual([{ action: 'reveal', path: '/Users/jomalopez/Library' }]);
	await expect(notice(page).getByRole('status')).toHaveCount(0);
});

test('a folder gone from the disk: error toast (03.25)', async ({ page }) => {
	await open(page, `${MAC}&gone=Containers`);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await row(page, 'Containers').click({ button: 'right' });
	await menu(page).getByRole('menuitem', { name: 'Mostrar en Finder' }).click();
	const alert = notice(page).getByRole('alert');
	await expect(alert).toContainText('Ya no está en el disco');
	await expect(alert).toContainText('«Containers» se ha movido o borrado desde el análisis.');
	expect(await actions(page)).toEqual([]);
	await page.mouse.move(0, 0);
	await screenshot(page, 'panel-gone.png');
});

test('Windows 11: the panel of C: (03.27)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Windows (C:)');
	await select(page, 'Users');
	await expect(card(page)).toContainText('C:\\Users');
	await page.mouse.move(0, 0);
	await screenshot(page, 'panel-windows.png');
});

test('«↑ Users» in the panel goes up one level; none at the root', async ({ page }) => {
	await open(page, MAC);
	await expect(panel(page).getByRole('button', { name: /^Subir a / })).toHaveCount(0);
	const rootTitle = await panel(page).getByRole('heading').boundingBox();
	await enter(page, 'Users', 'jomalopez');
	// It shows where it goes and is announced as «Subir a Users», above the title, which keeps
	// its horizontal place (update-panel-navigation, D3).
	const up = panel(page).getByRole('button', { name: 'Subir a Users', exact: true });
	await expect(up).toHaveText('Users');
	await expect(up).toHaveAttribute('title', 'Users');
	const [upBox, title] = await Promise.all([
		up.boundingBox(),
		panel(page).getByRole('heading').boundingBox()
	]);
	expect(upBox!.y + upBox!.height).toBeLessThanOrEqual(title!.y);
	expect(Math.abs(title!.x - rootTitle!.x)).toBeLessThan(1);
	await up.click();
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Users');
	await panel(page).getByRole('button', { name: 'Subir a Macintosh HD', exact: true }).click();
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Macintosh HD');
	await expect(panel(page).getByRole('button', { name: /^Subir a / })).toHaveCount(0);
});

test('a click selects a file, the loose files and an empty folder without entering them', async ({
	page
}) => {
	await open(page, EDGE);
	await row(page, 'Carpeta vacía').click();
	await expect(row(page, 'Carpeta vacía')).toHaveAttribute('aria-selected', 'true');
	await expect(card(page)).toContainText('Carpeta vacía');
	await row(page, 'Otros ficheros').click();
	await expect(row(page, 'Otros ficheros')).toHaveAttribute('aria-selected', 'true');
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Casos extremos');

	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Downloads');
	await row(page, 'entrevista-completa.mov').click();
	await expect(card(page)).toContainText('entrevista-completa.mov');
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Downloads');
});

test('a right click on a folder opens its menu without entering it', async ({ page }) => {
	await open(page, MAC);
	await row(page, 'Applications').click({ button: 'right' });
	await expect(menu(page)).toBeVisible();
	await expect(row(page, 'Applications')).toHaveAttribute('aria-selected', 'true');
	await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Macintosh HD');
});

test('a maximized window has no page scroll: the list scrolls inside the panel', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, EDGE);
	await enter(page, 'Miles de carpetas');
	const sizes = await page.evaluate(() => ({
		page: document.documentElement.scrollHeight,
		window: innerHeight,
		list: document.querySelector('[role="listbox"]')!.clientHeight,
		content: document.querySelector('[role="listbox"]')!.scrollHeight
	}));
	expect(sizes.page).toBeLessThanOrEqual(sizes.window);
	expect(sizes.content).toBeGreaterThan(sizes.list);
	await expect(page.getByTestId('children-rest')).toBeInViewport();
	// The last row can still be reached by scrolling the list.
	await row(page, 'entrada-0199').scrollIntoViewIfNeeded();
	await expect(row(page, 'entrada-0199')).toBeInViewport();
});
