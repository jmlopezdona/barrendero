import { expect, test, type Page } from '@playwright/test';

// Undoing a deletion to the Trash (add-undo-delete) against the production build with the
// simulated backend: «Deshacer» in the notice after the Trash, busy while it undoes, the tree and
// «En Papelera» back, and what stays in the Trash (`&undoFail=`). Nothing on the disk is touched:
// the mock records each undone item (`__barrenderoMockActions`). References:
// docs/design-hifi/03.54–03.58, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^${name},`) });
const checkbox = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Marcar ${name} para borrar` });
const cart = (page: Page) => page.getByRole('region', { name: 'Para borrar' });
const chips = (page: Page) =>
	cart(page).getByRole('list', { name: 'Marcadas para borrar' }).locator('[data-chip]');
const review = (page: Page) => cart(page).getByRole('button', { name: 'Revisar y borrar…' });
const dialog = (page: Page) => page.getByRole('dialog');
const notice = (page: Page) => page.getByTestId('explore-notice');
const undoButton = (page: Page) => notice(page).getByRole('button', { name: 'Deshacer' });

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

/** What the simulated backend was asked to undo. */
async function undone(page: Page): Promise<string[]> {
	const actions = await page.evaluate(() => window.__barrenderoMockActions ?? []);
	return actions.filter((a) => a.action === 'undo').map((a) => a.path);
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

test('the notice after the Trash offers «Deshacer» and stays (03.54)', async ({ page }) => {
	await trashLibrary(page);
	await expect(undoButton(page)).toBeVisible();
	await screenshot(page, 'undo-offer.png');
	// A success without «Deshacer» goes away after 5 s; this one stays.
	await page.waitForTimeout(6000);
	await expect(undoButton(page)).toBeVisible();
	expect(await undone(page)).toEqual([]);
});

test('«Deshacer» puts everything back without marking it again (03.56)', async ({ page }) => {
	await trashLibrary(page);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera\s*108\sGB/);
	await undoButton(page).focus();
	await page.keyboard.press('Enter');
	await expect(notice(page)).toContainText(/Restaurado desde la Papelera: 108\sGB/);
	await expect(undoButton(page)).toHaveCount(0);
	await expect(page.getByTestId('selection-card')).toContainText(/201\sGB/);
	await expect(row(page, 'Developer')).toContainText(/78,7\sGB/);
	await expect(row(page, 'Caches')).toContainText(/29,4\sGB/);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera\s*0\sB/);
	await expect(chips(page)).toHaveCount(0);
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	// The button is gone: the focus is on the screen, not lost.
	await expect(page.locator('body')).not.toBeFocused();
	expect(await undone(page)).toEqual([
		'/Users/jomalopez/Library/Developer',
		'/Users/jomalopez/Library/Caches'
	]);
	await screenshot(page, 'undo-restored.png');
});

test('while undoing the button is busy and nothing else can be deleted (03.55)', async ({
	page
}) => {
	await trashLibrary(page, '&deleteDelay=1500');
	await checkbox(page, 'Containers').click();
	await undoButton(page).click();
	await expect(undoButton(page)).toHaveAttribute('aria-busy', 'true');
	// A second click asks nothing more, and «Revisar y borrar…» does not open the confirmation.
	await undoButton(page).click({ force: true });
	await review(page).click();
	await expect(dialog(page)).toBeHidden();
	await screenshot(page, 'undo-busy.png');
	await expect(notice(page)).toContainText(/Restaurado desde la Papelera/, { timeout: 10_000 });
	expect(await undone(page)).toHaveLength(2);
	await expect(chips(page)).toHaveCount(1);
});

test('what cannot go back stays in the Trash and the notice says why (03.57)', async ({ page }) => {
	await trashLibrary(page, '&undoFail=occupied');
	await undoButton(page).click();
	const alert = notice(page).getByRole('alert');
	await expect(alert).toContainText('No se ha restaurado 1 elemento');
	await expect(alert).toContainText(
		'Caches: ya hay algo con ese nombre en su sitio. Sigue en la Papelera.'
	);
	await expect(undoButton(page)).toHaveCount(0);
	await expect(row(page, 'Developer')).toBeVisible();
	await expect(row(page, 'Caches')).toHaveCount(0);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera\s*29,4\sGB/);
	await screenshot(page, 'undo-failed.png');
});

test('a refused undo leaves the tree as it was', async ({ page }) => {
	await trashLibrary(page, '&undoFail=nothing');
	await undoButton(page).click();
	await expect(notice(page).getByRole('alert')).toContainText('No se ha podido deshacer');
	await expect(notice(page)).toContainText('Lo movido sigue en la Papelera.');
	await expect(row(page, 'Developer')).toHaveCount(0);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera\s*108\sGB/);
});

test('deleting for good offers no «Deshacer»', async ({ page }) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await checkbox(page, 'Caches').click();
	await review(page).click();
	await dialog(page)
		.getByRole('radio', { name: /Eliminar definitivamente/ })
		.check();
	await dialog(page).getByRole('button', { name: 'Eliminar definitivamente' }).click();
	await expect(notice(page)).toContainText(/Eliminado definitivamente/);
	await expect(undoButton(page)).toHaveCount(0);
});

test('Windows 11: «Deshacer» after the Recycle Bin (03.58)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await enter(page, 'Users', 'jomalopez', 'AppData', 'Local');
	await checkbox(page, 'Temp').click();
	await checkbox(page, 'Docker').click();
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera de reciclaje' }).click();
	await expect(notice(page)).toContainText(/Movido a la Papelera de reciclaje: 28,1\sGB/);
	await expect(undoButton(page)).toBeVisible();
	await screenshot(page, 'undo-offer-windows.png');
	await undoButton(page).click();
	await expect(notice(page)).toContainText(/Restaurado desde la Papelera de reciclaje: 28,1\sGB/);
});
