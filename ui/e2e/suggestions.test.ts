import { expect, test, type Page } from '@playwright/test';

// The Sugerencias screen (add-suggestions-screen) against the production build with the simulated
// backend: the suggestions of ui/fixtures/suggestions/ over the simulated trees, by group, the
// safe ones selected, «Solo las seguras» and «Ninguna», the Trash of the drive as its own card,
// the same confirmation as «Para borrar» with one row per suggestion, and its states (loading
// with `&suggestDelay=`, none with `&suggest=none`, an error with `&suggestFail`). Nothing on the
// disk is touched: the mock records what it was asked (`__barrenderoMockActions`). References:
// docs/design-hifi/04-sugerencias-*.png and 04.1–04.6, at the size of the boards (1280 × 1000).

const MAC = '/scan/%2F?scan=instant&trashBefore';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows&trashBefore';

test.use({ viewport: { width: 1280, height: 1000 } });

const access = (page: Page) => page.getByTestId('explore-suggestions');
const screen = (page: Page) => page.getByTestId('suggestions');
const summary = (page: Page) =>
	page.getByRole('complementary', { name: 'Resumen de lo seleccionado' });
const review = (page: Page) => summary(page).getByRole('button', { name: 'Revisar y borrar…' });
const card = (page: Page, title: string) =>
	page.getByRole('checkbox', { name: title, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const notice = (page: Page) => page.getByTestId('explore-notice');

async function openExplorer(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
}

async function openSuggestions(page: Page, url = MAC) {
	await openExplorer(page, url);
	await access(page).click();
	await expect(page).toHaveURL(/\/explore\/1\?view=suggestions$/);
	await expect(screen(page)).toBeVisible();
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled', fullPage: true });
}

/** What the simulated backend was asked to delete. */
async function deleted(page: Page): Promise<string[]> {
	const actions = await page.evaluate(() => window.__barrenderoMockActions ?? []);
	return actions.filter((a) => a.action === 'delete').map((a) => a.path);
}

test('the Explorer header shows «Sugerencias» with their total (04.6)', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await openExplorer(page, MAC);
	await expect(access(page)).toHaveText('Sugerencias · 98,3 GB');
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot('04.6-explorador-acceso.png', { animations: 'disabled' });
});

test('deleting from the Explorer updates the total of «Sugerencias»', async ({ page }) => {
	await openExplorer(page, MAC);
	await expect(access(page)).toHaveText('Sugerencias · 98,3 GB');
	const list = page.getByRole('listbox', { name: /^Contenido de / });
	for (const name of ['Users', 'jomalopez', 'Library', 'Developer']) {
		await list.getByRole('option', { name: new RegExp(`^${name},`) }).click();
	}
	await page.getByRole('checkbox', { name: 'Marcar DerivedData para borrar' }).check();
	await page
		.getByRole('region', { name: 'Para borrar' })
		.getByRole('button', { name: 'Revisar y borrar…' })
		.click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(access(page)).toHaveText('Sugerencias · 57,1 GB');
});

test('the Explorer does not wait for the suggestions', async ({ page }) => {
	await openExplorer(page, `${MAC}&suggestDelay=3000`);
	await expect(access(page)).toHaveText('Sugerencias');
	await expect(access(page)).toHaveText('Sugerencias · 98,3 GB', { timeout: 6000 });
});

test('the screen by group, the safe ones selected, and back to the Explorer (04)', async ({
	page
}) => {
	await openSuggestions(page);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Sugerencias de limpieza' })
	).toBeFocused();
	const groups = screen(page).getByRole('heading', { level: 2 });
	await expect(groups).toHaveText(['Desarrollo', 'Cachés', 'Papelera']);
	await expect(card(page, 'Xcode DerivedData')).toBeChecked();
	await expect(card(page, 'node_modules (3 carpetas)')).toBeChecked();
	await expect(card(page, 'Archivos de Xcode')).not.toBeChecked();
	await expect(card(page, 'Archivos de Xcode')).toHaveAccessibleDescription(
		'Revisar, ~/Library/Developer/Archives, 3,2 GB'
	);
	await expect(summary(page).getByRole('status')).toContainText('95,1 GB');
	await expect(summary(page).getByRole('status')).toContainText(
		'4 de 5 sugerencias · hasta 314 GB libres al borrarlas y vaciar la Papelera'
	);
	await screenshot(page, '04-sugerencias-macos.png');

	await page.getByTestId('suggestions-back').click();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(access(page)).toBeFocused();
	// The selection is kept while the scan is open.
	await card(page, 'Xcode DerivedData').waitFor({ state: 'detached' });
	await access(page).click();
	await card(page, 'Archivos de Xcode').check();
	await page.goBack();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await page.goForward();
	await expect(card(page, 'Archivos de Xcode')).toBeChecked();
});

test('Windows 11: the Recycle Bin and full paths with backslashes', async ({ page }) => {
	await openSuggestions(page, WINDOWS_C);
	await expect(screen(page)).toContainText('Sitios que suelen acumular basura en Windows.');
	await expect(screen(page).getByRole('heading', { level: 2 })).toHaveText([
		'Desarrollo',
		'Sistema y apps',
		'Papelera de reciclaje'
	]);
	await expect(screen(page)).toContainText('C:\\Users\\jomalopez\\source');
	await expect(
		page.getByTestId('suggestions-trash').getByRole('button', {
			name: 'Vaciar Papelera de reciclaje…'
		})
	).toBeVisible();
	await screenshot(page, '04-sugerencias-windows.png');
});

test('«Solo las seguras», «Ninguna» and the keyboard (04.3)', async ({ page }) => {
	await openSuggestions(page);
	await card(page, 'Archivos de Xcode').check();
	await card(page, 'Cachés de usuario').uncheck();
	await summary(page).getByRole('button', { name: 'Solo las seguras' }).click();
	await expect(card(page, 'Archivos de Xcode')).not.toBeChecked();
	await expect(card(page, 'Cachés de usuario')).toBeChecked();

	await summary(page).getByRole('button', { name: 'Ninguna' }).click();
	await expect(summary(page).getByRole('status')).toContainText('0 B');
	await expect(summary(page).getByRole('status')).toContainText(
		'0 de 5 sugerencias · marca las que quieras borrar'
	);
	await expect(review(page)).toBeDisabled();
	await page.keyboard.press('Meta+Backspace');
	await expect(dialog(page)).toHaveCount(0);
	await screenshot(page, '04.3-ninguna.png');

	// Everything with the keyboard: Tab reaches each checkbox, and Space changes it.
	await card(page, 'Xcode DerivedData').focus();
	await page.keyboard.press('Space');
	await expect(card(page, 'Xcode DerivedData')).toBeChecked();
	await page.keyboard.press('Tab');
	await expect(card(page, 'node_modules (3 carpetas)')).toBeFocused();
	await expect(review(page)).toBeEnabled();
});

test('loading: the shapes of the cards and a busy summary (04.1)', async ({ page }) => {
	await openExplorer(page, `${MAC}&suggestDelay=4000`);
	await access(page).click();
	await expect(page.getByTestId('suggestions-loading')).toHaveAttribute('aria-busy', 'true');
	await expect(summary(page)).toHaveAttribute('aria-busy', 'true');
	await expect(review(page)).toBeDisabled();
	await screenshot(page, '04.1-cargando.png');
	await expect(card(page, 'Xcode DerivedData')).toBeVisible({ timeout: 8000 });
});

test('no suggestions: it says so, still with the Trash (04.2)', async ({ page }) => {
	await openSuggestions(page, `${MAC}&suggest=none`);
	const none = page.getByTestId('suggestions-none');
	await expect(none.getByRole('heading')).toHaveText('No hay sugerencias en este análisis');
	await expect(summary(page)).toHaveCount(0);
	await expect(page.getByTestId('suggestions-trash')).toContainText('6,8 GB');
	await screenshot(page, '04.2-sin-sugerencias.png');
	await none.getByRole('button', { name: 'Volver al explorador' }).click();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(access(page)).toHaveText('Sugerencias');
});

test('an error says why, and «Reintentar» asks again', async ({ page }) => {
	await openSuggestions(page, `${MAC}&suggestFail=once`);
	const error = page.getByTestId('suggestions-error');
	await expect(error).toContainText('No se han podido calcular las sugerencias');
	await expect(error).toContainText('simulated failure');
	await error.getByRole('button', { name: 'Reintentar' }).click();
	await expect(card(page, 'Xcode DerivedData')).toBeVisible();
});

test('the Trash without Full Disk Access (04.4)', async ({ page }) => {
	await openSuggestions(page, `${MAC}&trash=noAccess`);
	const trash = page.getByTestId('suggestions-trash');
	await expect(trash).toContainText(
		'Barrendero no puede leer la Papelera sin «Acceso total al disco». Puedes vaciarla desde Finder.'
	);
	// Without reading it, the summary does not count it.
	await expect(summary(page).getByRole('status')).toContainText('hasta 308 GB libres al borrarlas');
	await screenshot(page, '04.4-papelera-sin-acceso.png');
	await trash.getByRole('button', { name: 'Vaciar Papelera…' }).click();
	await expect(dialog(page)).toHaveAccessibleName('Vacía la Papelera desde Finder');
});

test('the same confirmation, one row per suggestion, and Cancel deletes nothing (04.5)', async ({
	page
}) => {
	await openSuggestions(page);
	await review(page).click();
	await expect(dialog(page)).toHaveAccessibleName('Borrar 4 sugerencias · 95,1 GB');
	const rows = dialog(page).getByTestId('delete-paths').getByRole('listitem');
	await expect(rows).toHaveCount(4);
	await expect(rows.nth(1)).toContainText('node_modules');
	await expect(rows.nth(1)).toContainText('~/Development · 3 carpetas');
	await expect(dialog(page).getByRole('radio', { name: /Mover a la Papelera/ })).toBeChecked();
	await expect(dialog(page)).toBeFocused();
	await screenshot(page, '04.5-confirmar.png');
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toHaveCount(0);
	expect(await deleted(page)).toEqual([]);
	await expect(card(page, 'Xcode DerivedData')).toBeChecked();

	// ⌘⌫ opens it too; Enter right after opening and the X delete nothing
	// (improve-dialog-close-and-focus).
	await page.keyboard.press('Meta+Backspace');
	await expect(dialog(page)).toHaveAccessibleName('Borrar 4 sugerencias · 95,1 GB');
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toBeVisible();
	await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
	await expect(dialog(page)).toHaveCount(0);
	expect(await deleted(page)).toEqual([]);
	await expect(card(page, 'Xcode DerivedData')).toBeChecked();
});

test('moving them to the Trash: undo, the suggestions again, and the cart', async ({ page }) => {
	// Mark Developer in the Explorer: it holds DerivedData, CoreSimulator/Caches and Archives.
	await openExplorer(page, MAC);
	const list = page.getByRole('listbox', { name: /^Contenido de / });
	for (const name of ['Users', 'jomalopez', 'Library']) {
		await list.getByRole('option', { name: new RegExp(`^${name},`) }).click();
	}
	await page.getByRole('checkbox', { name: 'Marcar Developer para borrar' }).check();
	const cart = page.getByRole('region', { name: 'Para borrar' });
	await expect(cart).toContainText('78,7 GB');

	await access(page).click();
	await summary(page).getByRole('button', { name: 'Ninguna' }).click();
	await card(page, 'Xcode DerivedData').check();
	await card(page, 'node_modules (3 carpetas)').check();
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(notice(page)).toContainText('Movido a la Papelera: 59,6 GB');
	await expect(notice(page).getByRole('button', { name: 'Deshacer' })).toBeVisible();
	await expect(notice(page).getByRole('button', { name: 'Vaciar Papelera…' })).toBeVisible();
	expect(await deleted(page)).toEqual([
		'/Users/jomalopez/Library/Developer/DerivedData',
		'/Users/jomalopez/Development/work/monorepo-api/node_modules',
		'/Users/jomalopez/Development/work/mobile-app/node_modules',
		'/Users/jomalopez/Development/personal/web-portfolio/node_modules'
	]);
	// The deleted suggestions are gone; the others keep their selection («Ninguna»).
	await expect(card(page, 'Xcode DerivedData')).toHaveCount(0);
	await expect(card(page, 'node_modules (3 carpetas)')).toHaveCount(0);
	await expect(card(page, 'Cachés de usuario')).not.toBeChecked();
	await expect(summary(page).getByRole('status')).toContainText('0 de 3 sugerencias');

	// Back in the Explorer, Developer is still marked, without the 41,2 GB of DerivedData.
	await page.getByTestId('suggestions-back').click();
	await expect(cart).toContainText('37,5 GB');

	// Undo (the notice is the page's) brings them back, selected as they were.
	await notice(page).getByRole('button', { name: 'Deshacer' }).click();
	await expect(notice(page)).toContainText('Restaurado');
	await access(page).click();
	await expect(card(page, 'Xcode DerivedData')).toBeChecked();
	await expect(card(page, 'node_modules (3 carpetas)')).toBeChecked();
});

test('the guard of the backend rejects a protected node: nothing is deleted', async ({ page }) => {
	// `&protect=` makes the simulated guard reject any request with a node of that name, as the
	// real one does with a protected path (RF-PRT-2), even if it came in a suggestion.
	await openSuggestions(page, `${MAC}&protect=DerivedData`);
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toHaveAccessibleName('No se ha borrado nada');
	await expect(dialog(page).getByTestId('delete-rejected')).toContainText('DerivedData');
	expect(await deleted(page)).toEqual([]);
	// «Cerrar» is the primary button; the X closes it too (improve-dialog-close-and-focus).
	await expect(
		dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last()
	).toHaveAttribute('data-variant', 'primary');
	await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).first().click();
	await expect(dialog(page)).toHaveCount(0);
	expect(await deleted(page)).toEqual([]);
	await expect(card(page, 'Xcode DerivedData')).toBeChecked();
	await expect(summary(page).getByRole('status')).toContainText('95,1 GB');
});

test('emptying the Trash from its card', async ({ page }) => {
	await openSuggestions(page);
	await page
		.getByTestId('suggestions-trash')
		.getByRole('button', { name: 'Vaciar Papelera…' })
		.click();
	await expect(dialog(page)).toHaveAccessibleName('¿Vaciar la Papelera de Macintosh HD?');
	await dialog(page).getByRole('button', { name: 'Vaciar Papelera' }).click();
	await expect(notice(page)).toContainText('Papelera vaciada');
	await expect(page.getByTestId('suggestions-trash')).toHaveCount(0);
});

// What the rules left out (add-suggestion-exclusions): `?suggest=excluded` gives the suggestions of
// `ui/fixtures/suggestions/*-excluded.json`; with the scan without Full Disk Access (macOS) or not
// elevated (Windows), «Ver los avisos del análisis» opens the notices with the permission action.
// References: docs/design-hifi/04.7-excluidas.png and 04.8-excluidas-windows.png.
const MAC_EXCLUDED =
	'/scan/%2F?scan=no-access&instant&perm=missing&trash=noAccess&suggest=excluded';
const WINDOWS_EXCLUDED =
	'/scan/C%3A%5C?scan=instant&drives=windows&perm=missing&trashBefore&suggest=excluded';

const cardOf = (page: Page, rule: string) => screen(page).locator(`[data-rule="${rule}"]`);

test('macOS without Full Disk Access: what was left out, and the card without a checkbox (04.7)', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 1240 });
	await openSuggestions(page, MAC_EXCLUDED);
	const caches = cardOf(page, 'user-caches');
	await expect(caches).toContainText('Sin contar 12 carpetas sin permiso');
	await expect(card(page, 'Cachés de usuario')).toHaveAccessibleDescription(
		'Seguro, ~/Library/Caches, 29,4 GB. Sin contar 12 carpetas sin permiso'
	);
	const logs = cardOf(page, 'user-logs');
	await expect(logs).toContainText('No se ha podido leer: 1 carpeta sin permiso');
	await expect(logs.getByRole('checkbox')).toHaveCount(0);
	// It never counts: «4 de 5».
	await expect(summary(page).getByRole('status')).toContainText('4 de 5 sugerencias');
	await expect(page.locator('[data-group="system"]')).toContainText('Sistema y apps');
	await screenshot(page, '04.7-excluidas.png');

	// The link opens the notices with the permission; closing them gives the focus back.
	const link = caches.getByRole('button', { name: 'Ver los avisos del análisis' });
	await link.click();
	await expect(dialog(page)).toHaveAccessibleName('Avisos del análisis');
	await expect(
		dialog(page).getByRole('button', { name: 'Abrir Ajustes del Sistema' })
	).toBeVisible();
	await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last().click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(link).toBeFocused();
});

test('the card without a checkbox is never selected, counted or deleted', async ({ page }) => {
	await openSuggestions(page, MAC_EXCLUDED);
	const logs = cardOf(page, 'user-logs');
	await summary(page).getByRole('button', { name: 'Ninguna' }).click();
	await summary(page).getByRole('button', { name: 'Solo las seguras' }).click();
	await expect(summary(page).getByRole('status')).toContainText('4 de 5 sugerencias');
	// By keyboard: from the last checkbox, Tab goes to its link, never to a control of the card.
	await card(page, 'Cachés de usuario').focus();
	await page.keyboard.press('Tab');
	await expect(
		cardOf(page, 'user-caches').getByRole('button', { name: 'Ver los avisos del análisis' })
	).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(logs.getByRole('button', { name: 'Ver los avisos del análisis' })).toBeFocused();
	await logs.click({ position: { x: 30, y: 30 } });
	await expect(summary(page).getByRole('status')).toContainText('4 de 5 sugerencias');

	await review(page).click();
	await expect(dialog(page)).toHaveAccessibleName('Borrar 4 sugerencias · 95,1 GB');
	const rows = dialog(page).getByTestId('delete-paths').getByRole('listitem');
	await expect(rows).toHaveCount(4);
	await expect(dialog(page)).not.toContainText('Registros de usuario');
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toHaveCount(0);
	// Only the nodes of the suggestions: nothing of Logs, nothing left out of Caches.
	const paths = await deleted(page);
	expect(paths).toContain('/Users/jomalopez/Library/Caches');
	expect(paths.some((p) => p.startsWith('/Users/jomalopez/Library/Logs'))).toBe(false);
});

test('Windows 11 not elevated: «Ejecutar como administrador» from the notices, Windows Update protected (04.8)', async ({
	page
}) => {
	await openSuggestions(page, WINDOWS_EXCLUDED);
	const temp = cardOf(page, 'user-temp');
	await expect(temp).toContainText('Sin contar 3 carpetas sin permiso');
	const update = cardOf(page, 'windows-update');
	await expect(update).toContainText('Caché de Windows Update');
	await expect(update).toContainText('Protegida: no se puede borrar · 7,2 GB');
	await expect(update.getByRole('button')).toHaveCount(0);
	await expect(update.getByRole('checkbox')).toHaveCount(0);
	await expect(summary(page).getByRole('status')).toContainText('3 de 3 sugerencias');
	await screenshot(page, '04.8-excluidas-windows.png');
	await temp.getByRole('button', { name: 'Ver los avisos del análisis' }).click();
	await expect(dialog(page)).toHaveAccessibleName('Avisos del análisis');
	await expect(
		dialog(page).getByRole('button', { name: 'Ejecutar como administrador' })
	).toBeVisible();
});
