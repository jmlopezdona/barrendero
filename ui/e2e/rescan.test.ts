import { expect, test, type Page } from '@playwright/test';

// Scanning a folder again and the drift of the scan in the Explorer (add-folder-rescan, RF-SYN-1,
// RF-SYN-2) against the production build with the simulated backend. `&rescan=` says how the
// rescan ends, `&rescanDelay=` how long it takes, and `&drift=` how the space in use compares with
// what the scan expects. References: docs/design-hifi/03.82–03.88.

const MAC = '/scan/%2F?scan=instant';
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
const cardRescan = (page: Page) => page.getByTestId('selection-rescan');
const dialog = (page: Page) => page.getByRole('dialog', { name: /^Volviendo a analizar/ });
const drift = (page: Page) => page.getByTestId('explore-drift');
const RESCAN = 'Volver a analizar esta carpeta';

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(panel(page)).toBeVisible();
}

async function enter(page: Page, ...names: string[]) {
	for (const name of names) {
		await row(page, name).click();
		await expect(panel(page).getByRole('heading')).toHaveText(`Dentro de ${name}`);
	}
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function actions(page: Page) {
	return page.evaluate(() => window.__barrenderoMockActions ?? []);
}

/** The size the list shows for a child of the focus. */
async function sizeOf(page: Page, name: string): Promise<string> {
	return (await row(page, name).locator('.size').textContent())?.trim() ?? '';
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.describe('where it is offered', () => {
	test('in the menu of a folder block, last (03.82)', async ({ page }) => {
		await open(page, MAC);
		await enter(page, 'Users', 'jomalopez', 'Library');
		await block(page, 'DerivedData').click({ button: 'right' });
		await expect(menu(page).getByRole('menuitem').last()).toHaveText(RESCAN);
		await screenshot(page, 'rescan-menu.png');
	});

	test('in a protected folder too: reading it again deletes nothing', async ({ page }) => {
		await open(page, MAC);
		await row(page, 'System').click({ button: 'right' });
		await expect(menu(page).getByRole('menuitem', { name: RESCAN })).toBeEnabled();
	});

	test('not for a large file, «Otros ficheros» nor the root', async ({ page }) => {
		await open(page, MAC);
		await block(page, 'Macintosh HD').click({ button: 'right' });
		await expect(menu(page).getByRole('menuitem', { name: RESCAN })).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(cardRescan(page)).toHaveCount(0);
		await enter(page, 'Users', 'jomalopez', 'Downloads');
		await row(page, 'entrevista-completa.mov').click({ button: 'right' });
		await expect(menu(page).getByRole('menuitem', { name: RESCAN })).toHaveCount(0);
		await page.keyboard.press('Escape');
		await row(page, 'Otros ficheros').click({ button: 'right' });
		await expect(menu(page).getByRole('menuitem', { name: RESCAN })).toHaveCount(0);
	});

	test('in the selection card of a folder, with the keyboard (03.83)', async ({ page }) => {
		await open(page, MAC);
		await enter(page, 'Users', 'jomalopez', 'Development', 'personal');
		await block(page, 'web-portfolio').click();
		await expect(card(page)).toContainText('web-portfolio');
		await expect(cardRescan(page)).toHaveText(RESCAN);
		await screenshot(page, 'rescan-card.png');
		await cardRescan(page).focus();
		await page.keyboard.press('Enter');
		await expect(notice(page).getByRole('status')).toContainText(
			'Carpeta actualizada: «web-portfolio»'
		);
	});

	test('in the treemap menu', async ({ page }) => {
		await open(page, `${MAC}&viz=treemap`);
		await expect(page.getByRole('radio', { name: 'Treemap' })).toBeChecked();
		await block(page, 'Users').focus();
		await page.keyboard.press('Shift+F10');
		await expect(menu(page)).toContainText('Users');
		await expect(menu(page).getByRole('menuitem', { name: RESCAN })).toBeVisible();
	});
});

test.describe('the rescan', () => {
	test('its dialog shows what is counted; it ends in a toast and the tree follows (03.84, 03.85)', async ({
		page
	}) => {
		await open(page, `${MAC}&rescanDelay=3000`);
		await enter(page, 'Users', 'jomalopez', 'Development', 'personal');
		const before = await sizeOf(page, 'web-portfolio');
		const heading = panel(page).getByRole('heading');
		await block(page, 'web-portfolio').click({ button: 'right' });
		await menu(page).getByRole('menuitem', { name: RESCAN }).click();
		await expect(dialog(page)).toBeVisible();
		await expect(dialog(page)).toContainText('/Users/jomalopez/Development/personal/web-portfolio');
		await expect(dialog(page)).toBeFocused();
		await expect(dialog(page)).toContainText(/ficheros · /);
		await screenshot(page, 'rescan-dialog.png');
		const status = notice(page).getByRole('status');
		await expect(status).toContainText('Carpeta actualizada: «web-portfolio»', { timeout: 10_000 });
		await expect(dialog(page)).toBeHidden();
		await expect(status).toContainText(`Antes ${before}`);
		await expect(heading).toHaveText('Dentro de personal');
		expect(await sizeOf(page, 'web-portfolio')).not.toBe(before);
		expect(await actions(page)).toEqual([
			{ action: 'rescan', path: '/Users/jomalopez/Development/personal/web-portfolio' }
		]);
		await screenshot(page, 'rescan-done.png');
	});

	test('a short rescan never shows its dialog', async ({ page }) => {
		await open(page, MAC);
		await enter(page, 'Users', 'jomalopez');
		await row(page, 'Library').click({ button: 'right' });
		await menu(page).getByRole('menuitem', { name: RESCAN }).click();
		await expect(notice(page).getByRole('status')).toContainText('Carpeta actualizada');
		await expect(dialog(page)).toHaveCount(0);
	});

	test('Esc cancels: nothing changes and the focus goes back', async ({ page }) => {
		await open(page, `${MAC}&rescanDelay=4000`);
		await enter(page, 'Users', 'jomalopez', 'Development', 'personal');
		// A click on the block enters it: the card is web-portfolio, the focus.
		await block(page, 'web-portfolio').click();
		await expect(card(page).getByRole('heading')).toHaveText('web-portfolio');
		const before = await card(page).textContent();
		await cardRescan(page).focus();
		await page.keyboard.press('Enter');
		await expect(dialog(page)).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		await expect(cardRescan(page)).toBeFocused();
		await expect(notice(page).getByRole('status')).toHaveCount(0);
		await expect(notice(page).getByRole('alert')).toHaveCount(0);
		expect(await card(page).textContent()).toBe(before);
	});

	test('the X cancels like Esc (improve-dialog-close-and-focus)', async ({ page }) => {
		await open(page, `${MAC}&rescanDelay=4000`);
		await enter(page, 'Users', 'jomalopez', 'Development', 'personal');
		await block(page, 'web-portfolio').click();
		const before = await card(page).textContent();
		await cardRescan(page).click();
		await expect(dialog(page)).toBeFocused();
		await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
		await expect(dialog(page)).toBeHidden();
		await expect(cardRescan(page)).toBeFocused();
		// Cancelled: no toast after the time the rescan would have taken.
		await page.waitForTimeout(4500);
		await expect(notice(page).getByRole('status')).toHaveCount(0);
		expect(await card(page).textContent()).toBe(before);
	});

	test('a folder that was gone leaves the map and the list (03.86)', async ({ page }) => {
		await open(page, `${MAC}&rescan=gone`);
		await enter(page, 'Users', 'jomalopez', 'Development', 'personal');
		await row(page, 'archivo-2022').click({ button: 'right' });
		await menu(page).getByRole('menuitem', { name: RESCAN }).click();
		await expect(notice(page).getByRole('status')).toContainText('Ya no estaba: «archivo-2022»');
		await expect(notice(page)).toContainText('Se ha quitado del análisis.');
		await expect(row(page, 'archivo-2022')).toHaveCount(0);
		await expect(block(page, 'archivo-2022')).toHaveCount(0);
		await screenshot(page, 'rescan-gone.png');
	});

	test('the focus block: its contents are replaced and the focus stays', async ({ page }) => {
		await open(page, MAC);
		await enter(page, 'Users', 'jomalopez', 'Library', 'Developer');
		await block(page, 'Developer').click({ button: 'right' });
		await menu(page).getByRole('menuitem', { name: RESCAN }).click();
		await expect(notice(page).getByRole('status')).toContainText('Carpeta actualizada');
		await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Developer');
		await expect(card(page).getByRole('heading')).toHaveText('Developer');
	});

	test('the focus of a folder that was gone goes to its parent', async ({ page }) => {
		await open(page, `${MAC}&rescan=gone`);
		await enter(page, 'Users', 'jomalopez', 'Library', 'Developer');
		await block(page, 'Developer').click({ button: 'right' });
		await menu(page).getByRole('menuitem', { name: RESCAN }).click();
		await expect(notice(page).getByRole('status')).toContainText('Ya no estaba: «Developer»');
		await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Library');
		await expect(row(page, 'Developer')).toHaveCount(0);
	});

	test('marks inside the folder leave «Para borrar»', async ({ page }) => {
		await open(page, MAC);
		await enter(page, 'Users', 'jomalopez', 'Library');
		await page.getByRole('checkbox', { name: 'Marcar Caches para borrar' }).check();
		await enter(page, 'Developer');
		await page.getByRole('checkbox', { name: 'Marcar DerivedData para borrar' }).check();
		await page.getByRole('button', { name: 'Subir a Library' }).click();
		await row(page, 'Developer').click({ button: 'right' });
		await menu(page).getByRole('menuitem', { name: RESCAN }).click();
		await expect(notice(page).getByRole('status')).toContainText('Carpeta actualizada');
		const bar = page.getByTestId('cart-bar');
		await expect(bar).toContainText('Caches');
		await expect(bar).not.toContainText('DerivedData');
		await expect(page.getByTestId('cart-announcer')).toHaveText(
			'Se ha quitado 1 marca de dentro de la carpeta.'
		);
	});

	test('refused or failed: an error toast and nothing changes', async ({ page }) => {
		for (const [rescan, title] of [
			['busy', 'No se puede volver a analizar ahora'],
			['notAFolder', 'Ya no es una carpeta'],
			['fail', 'No se ha podido volver a analizar la carpeta']
		] as const) {
			await open(page, `${MAC}&rescan=${rescan}`);
			await enter(page, 'Users', 'jomalopez');
			const before = await sizeOf(page, 'Library');
			await row(page, 'Library').click({ button: 'right' });
			await menu(page).getByRole('menuitem', { name: RESCAN }).click();
			await expect(notice(page).getByRole('alert')).toContainText(title);
			expect(await sizeOf(page, 'Library')).toBe(before);
		}
	});
});

test.describe('the drift banner', () => {
	test('macOS: «El disco ha cambiado desde el análisis» with 12,4 GB more (03.87)', async ({
		page
	}) => {
		await open(page, `${MAC}&drift=more`);
		await expect(drift(page)).toContainText('El disco ha cambiado desde el análisis');
		await expect(drift(page)).toContainText('Hay 12,4 GB más en uso');
		await screenshot(page, 'rescan-drift.png');
	});

	test('Windows 11: 8,0 GB less (03.88)', async ({ page }) => {
		await page.goto(`${WINDOWS_C}&drift=less`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		await expect(drift(page)).toContainText('Hay 8,0 GB menos en uso');
		await screenshot(page, 'rescan-drift-windows.png');
	});

	test('nothing when it is current or unknown', async ({ page }) => {
		await open(page, MAC);
		await expect(drift(page)).toHaveCount(0);
		await open(page, `${MAC}&drift=unknown`);
		await expect(drift(page)).toHaveCount(0);
	});

	test('it appears when the drives change, with the window in front', async ({ page }) => {
		await open(page, MAC);
		await expect(drift(page)).toHaveCount(0);
		await page.evaluate(() => window.__barrenderoMock?.setDrift('more', true));
		await expect(drift(page)).toContainText('Hay 12,4 GB más en uso');
	});

	test('it appears when the window comes back', async ({ page }) => {
		await open(page, MAC);
		await page.evaluate(() => window.__barrenderoMock?.setDrift('less'));
		await expect(drift(page)).toHaveCount(0);
		await page.evaluate(() => window.dispatchEvent(new Event('focus')));
		await expect(drift(page)).toContainText('menos en uso');
	});

	test('«Cerrar» hides it for this scan; «Reanalizar» scans the drive again', async ({ page }) => {
		await open(page, `${MAC}&drift=more`);
		await drift(page).getByRole('button', { name: 'Cerrar' }).click();
		await expect(drift(page)).toHaveCount(0);
		await page.evaluate(() => window.dispatchEvent(new Event('focus')));
		await page.evaluate(() => window.__barrenderoMock?.setDrift('more', true));
		await expect(drift(page)).toHaveCount(0);
		await open(page, `${MAC}&drift=more`);
		await drift(page).getByRole('button', { name: 'Reanalizar' }).click();
		// Analizando of the same drive; the simulated scan ends at once in a new Explorer.
		await expect(page).toHaveURL(/\/explore\/2$/);
	});
});
