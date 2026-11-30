import { expect, test, type Page } from '@playwright/test';

// Emptying the Trash of the drive (add-empty-trash) against the production build with the
// simulated backend: «En Papelera» with what was already there, «Vaciar Papelera…» in the drive
// bar and in the notice after the Trash, the confirmation with what was moved, what was already
// there and what will be freed, «Vaciando…», the notice after it, what stays (`&trash=partial`),
// a refusal (`&trash=fail`), macOS without Full Disk Access (`&trash=noAccess`) and a drive
// without a Trash (`&trash=noTrash`). Nothing on the disk is touched: the mock records what it was
// asked (`__barrenderoMockActions`); with `&trashBefore` the Trash already held 6,8 GB (4,1 GB on
// `C:`). References: docs/design-hifi/03.4, 03.5, 03.8 and
// 03.59–03.63, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant&trashBefore';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows&trashBefore';

const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^${name},`) });
const checkbox = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Marcar ${name} para borrar` });
const cart = (page: Page) => page.getByRole('region', { name: 'Para borrar' });
const review = (page: Page) => cart(page).getByRole('button', { name: 'Revisar y borrar…' });
const dialog = (page: Page) => page.getByRole('dialog');
const notice = (page: Page) => page.getByTestId('explore-notice');
const legendTrash = (page: Page) => page.getByTestId('legend-trash');
const barEmpty = (page: Page) => page.getByTestId('empty-trash');
const noticeEmpty = (page: Page, trash = 'Papelera') =>
	notice(page).getByRole('button', { name: `Vaciar ${trash}…` });

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
}

async function enter(page: Page, ...names: string[]) {
	for (const name of names) {
		await row(page, name).click();
		await expect(list(page)).toHaveAccessibleName(`Contenido de ${name}`);
	}
}

/** What the simulated backend was asked to do with the Trash. */
async function trashActions(page: Page): Promise<string[]> {
	const actions = await page.evaluate(() => window.__barrenderoMockActions ?? []);
	return actions
		.filter((a) => a.action === 'emptyTrash' || a.action === 'openTrash')
		.map((a) => `${a.action} ${a.path}`);
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

/** `Developer` and `Caches` of `~/Library` moved to the Trash, as in the boards. */
async function trashLibrary(page: Page, query = '') {
	await open(page, `${MAC}${query}`);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await checkbox(page, 'Developer').click();
	await checkbox(page, 'Caches').click();
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(notice(page)).toContainText(/Movido a la Papelera: 108\sGB/);
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('«En Papelera» counts what was already in the Trash', async ({ page }) => {
	await open(page, MAC);
	await expect(legendTrash(page)).toHaveText(/En Papelera\s*6,8\sGB/);
	await expect(barEmpty(page)).toHaveText('Vaciar Papelera…');
});

test('after the Trash: «Deshacer» and «Vaciar Papelera…» in the notice and the bar (03.4)', async ({
	page
}) => {
	await trashLibrary(page);
	await expect(legendTrash(page)).toHaveText(/En Papelera\s*115\sGB/);
	await expect(notice(page).getByRole('button', { name: 'Deshacer' })).toBeVisible();
	await expect(noticeEmpty(page)).toBeVisible();
	await expect(barEmpty(page)).toBeVisible();
	await screenshot(page, 'empty-offer.png');
});

test('«Vaciar Papelera…» keeps its distance from the usage bar and does not move the screen', async ({
	page
}) => {
	const bar = page.getByTestId('explore-space').getByRole('img');
	const foot = page.getByTestId('explore-space').locator('.space-foot');
	await open(page, MAC.replace('&trashBefore', ''));
	await expect(barEmpty(page)).toBeHidden();
	const footBefore = await foot.boundingBox();
	await page.goto(MAC);
	await expect(barEmpty(page)).toBeVisible();
	const [barBox, buttonBox, footAfter] = await Promise.all([
		bar.boundingBox(),
		barEmpty(page).boundingBox(),
		foot.boundingBox()
	]);
	// The panel's gap (--bz-space-10), as in 03.4.
	expect(buttonBox!.y - (barBox!.y + barBox!.height)).toBeGreaterThanOrEqual(10);
	expect(footAfter!.height).toBe(footBefore!.height);
});

test('the confirmation lists what was moved, what was there and what will be freed (03.5)', async ({
	page
}) => {
	await trashLibrary(page);
	await noticeEmpty(page).click();
	const d = dialog(page);
	await expect(d).toHaveAccessibleName('¿Vaciar la Papelera de Macintosh HD?');
	await expect(d.getByTestId('empty-totals')).toHaveText(
		/Movido ahora con Barrendero\s*108\sGB\s*Ya estaba en la Papelera\s*6,8\sGB\s*Se liberarán\s*115\sGB/
	);
	await expect(d).toBeFocused();
	await screenshot(page, 'empty-confirm.png');
	// Cancelling asks nothing.
	await page.keyboard.press('Escape');
	await expect(d).toBeHidden();
	expect(await trashActions(page)).toEqual([]);
	await expect(noticeEmpty(page)).toBeVisible();
	// improve-dialog-close-and-focus: Enter right after opening empties nothing, and the X cancels.
	await noticeEmpty(page).click();
	await page.keyboard.press('Enter');
	await expect(d).toBeVisible();
	await d.getByRole('button', { name: 'Cerrar', exact: true }).click();
	await expect(d).toBeHidden();
	expect(await trashActions(page)).toEqual([]);
	await expect(noticeEmpty(page)).toBeVisible();
});

test('emptying frees the Trash and says how much is free now (03.59, 03.60)', async ({ page }) => {
	await trashLibrary(page, '&deleteDelay=1500');
	await barEmpty(page).click();
	await dialog(page).getByRole('button', { name: 'Vaciar Papelera' }).click();
	await expect(dialog(page).getByTestId('empty-progress')).toHaveText(
		/Vaciando la Papelera… · 115\sGB/
	);
	await expect(dialog(page).getByRole('button')).toHaveCount(0);
	await screenshot(page, 'empty-busy.png');
	// It cannot be closed, and nothing else starts meanwhile.
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toBeVisible();
	await expect(notice(page)).toContainText(/Papelera vaciada: 115\sGB liberados/, {
		timeout: 10_000
	});
	await expect(notice(page)).toContainText(/Ahora tienes 327\sGB libres/);
	await expect(dialog(page)).toBeHidden();
	await expect(legendTrash(page)).toHaveText(/En Papelera\s*0\sB/);
	await expect(barEmpty(page)).toHaveCount(0);
	await expect(notice(page).getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	expect(await trashActions(page)).toEqual(['emptyTrash /']);
	await screenshot(page, 'empty-done.png');
});

test('what stays in the Trash is told in an error notice (03.61)', async ({ page }) => {
	await trashLibrary(page, '&trash=partial');
	await noticeEmpty(page).click();
	await dialog(page).getByRole('button', { name: 'Vaciar Papelera' }).click();
	const alert = notice(page).getByRole('alert');
	await expect(alert).toContainText(/Papelera vaciada en parte: 113\sGB liberados/);
	await expect(alert).toContainText(
		/Quedan 2,0\sGB en la Papelera\. Grabación\.mov: En uso por otra app\./
	);
	await expect(legendTrash(page)).toHaveText(/En Papelera\s*2,0\sGB/);
	await screenshot(page, 'empty-partial.png');
	// It does not go away by itself.
	await page.waitForTimeout(6000);
	await expect(alert).toBeVisible();
});

test('a refusal changes nothing', async ({ page }) => {
	await trashLibrary(page, '&trash=fail');
	await noticeEmpty(page).click();
	await dialog(page).getByRole('button', { name: 'Vaciar Papelera' }).click();
	const alert = notice(page).getByRole('alert');
	await expect(alert).toContainText('No se ha vaciado la Papelera');
	await expect(legendTrash(page)).toHaveText(/En Papelera\s*115\sGB/);
	await expect(barEmpty(page)).toBeVisible();
});

test('macOS without Full Disk Access opens the Trash in Finder instead (03.62)', async ({
	page
}) => {
	await trashLibrary(page, '&trash=noAccess');
	await expect(legendTrash(page)).toHaveText(/En Papelera\s*108\sGB/);
	await noticeEmpty(page).click();
	const d = dialog(page);
	await expect(d).toHaveAccessibleName('Vacía la Papelera desde Finder');
	await expect(d).toContainText('Sin «Acceso total al disco»');
	await expect(d.getByTestId('empty-totals')).toHaveText(/Movido ahora con Barrendero\s*108\sGB/);
	await expect(d.getByRole('button', { name: 'Vaciar Papelera' })).toHaveCount(0);
	await screenshot(page, 'empty-no-access.png');
	await d.getByRole('button', { name: 'Abrir la Papelera' }).click();
	await expect(d).toBeHidden();
	expect(await trashActions(page)).toEqual(['openTrash /']);
});

test('a drive without a Trash does not offer to empty it', async ({ page }) => {
	await trashLibrary(page, '&trash=noTrash');
	await expect(barEmpty(page)).toHaveCount(0);
	await expect(noticeEmpty(page)).toHaveCount(0);
	await expect(notice(page).getByRole('button', { name: 'Deshacer' })).toBeVisible();
});

test('Windows 11: the Recycle Bin (03.8, 03.63)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await expect(legendTrash(page)).toHaveText(/En Papelera de reciclaje\s*4,1\sGB/);
	await barEmpty(page).click();
	const d = dialog(page);
	await expect(d).toHaveAccessibleName(/^¿Vaciar la Papelera de reciclaje de .*\(C:\)\?$/);
	await expect(d.getByRole('button', { name: 'Vaciar Papelera de reciclaje' })).toBeVisible();
	await screenshot(page, 'empty-windows.png');
});
