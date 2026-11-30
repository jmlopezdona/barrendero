import { expect, test, type Page } from '@playwright/test';

// The deletion dialog (add-deletion-dialog) against the production build with the simulated
// backend: «Revisar y borrar…» and its shortcuts only open the confirmation; the progress, the
// toast, the result with problems, the offer for what has no Trash, a request refused by the
// backend, the recalculated tree and the jump to an ancestor. The mock only marks the tree as
// deleted (`__barrenderoMockActions`): nothing on the disk is touched. References:
// docs/design-hifi/03.42–03.53, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';
const EDGE = '/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases';
const LONG =
	'Carpeta con un nombre larguísimo para comprobar que nada se desborda en la interfaz Carpeta con un nombre larguísimo para comprobar que nada se desborda en la interfaz Carpeta con un nombre larguísimo';

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
const checkbox = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Marcar ${name} para borrar` });
const cart = (page: Page) => page.getByRole('region', { name: 'Para borrar' });
const chips = (page: Page) =>
	cart(page).getByRole('list', { name: 'Marcadas para borrar' }).locator('[data-chip]');
const review = (page: Page) => cart(page).getByRole('button', { name: 'Revisar y borrar…' });
const dialog = (page: Page) => page.getByRole('dialog');
const notice = (page: Page) => page.getByTestId('explore-notice');

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
}

/** Focus on `names` one after the other, with a click on each row (it enters). */
async function enter(page: Page, ...names: string[]) {
	for (const name of names) {
		await row(page, name).click();
		await expect(list(page)).toHaveAccessibleName(`Contenido de ${name}`);
	}
}

/** What the simulated backend was asked to delete. */
async function deleted(page: Page): Promise<string[]> {
	const actions = await page.evaluate(() => window.__barrenderoMockActions ?? []);
	return actions.filter((a) => a.action === 'delete').map((a) => a.path);
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

/** `Developer` and `Caches` of `~/Library` marked, as in the boards. */
async function markLibrary(page: Page, url = MAC) {
	await open(page, url);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await checkbox(page, 'Developer').click();
	await checkbox(page, 'Caches').click();
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the confirmation lists the paths, with the Trash selected (03.42)', async ({ page }) => {
	await markLibrary(page);
	await review(page).click();
	const confirm = dialog(page);
	await expect(confirm).toHaveAccessibleName(/^Borrar 2 elementos · 108\sGB$/);
	await expect(confirm).toHaveAccessibleDescription('Revisa la lista antes de confirmar.');
	await expect(page.getByTestId('delete-paths').getByRole('listitem')).toHaveText([
		/\/Users\/jomalopez\/Library\/Developer.*78,7\sGB/,
		/\/Users\/jomalopez\/Library\/Caches.*29,4\sGB/
	]);
	await expect(confirm.getByRole('radio', { name: /Mover a la Papelera/ })).toBeChecked();
	// improve-dialog-close-and-focus: the focus is on the dialog, not on «Cancelar».
	await expect(confirm).toBeFocused();
	await expect(confirm.getByRole('button', { name: 'Mover a la Papelera' })).toBeVisible();
	await screenshot(page, 'delete-confirm.png');

	// Esc and «Cancelar» delete nothing and keep the marks.
	await page.keyboard.press('Escape');
	await expect(confirm).toBeHidden();
	await expect(review(page)).toBeFocused();
	await review(page).click();
	await confirm.getByRole('button', { name: 'Cancelar' }).click();
	await expect(confirm).toBeHidden();
	await expect(chips(page)).toHaveCount(2);
	expect(await deleted(page)).toEqual([]);
});

test('Enter right after opening deletes nothing, also with ⌘⌫ (improve-dialog-close-and-focus)', async ({
	page
}) => {
	await markLibrary(page);
	await review(page).click();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await row(page, 'Developer').focus();
	await page.keyboard.press('Meta+Backspace');
	await expect(dialog(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toBeVisible();
	expect(await deleted(page)).toEqual([]);
});

test('the X closes the confirmation without deleting (improve-dialog-close-and-focus)', async ({
	page
}) => {
	await markLibrary(page);
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(review(page)).toBeFocused();
	await expect(chips(page)).toHaveCount(2);
	expect(await deleted(page)).toEqual([]);
});

test('deleting for good turns the option and the button into danger (03.43)', async ({ page }) => {
	await markLibrary(page);
	await review(page).click();
	await dialog(page)
		.getByRole('radio', { name: /Eliminar definitivamente/ })
		.check();
	const button = dialog(page).getByRole('button', { name: 'Eliminar definitivamente' });
	await expect(button).toHaveCSS('background-color', 'rgb(240, 113, 103)');
	await screenshot(page, 'delete-confirm-permanent.png');
	expect(await deleted(page)).toEqual([]);
});

test('⌘⌫ opens the confirmation, never deletes, and does not go up', async ({ page }) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await row(page, 'Developer').focus();
	// Without marks it does nothing.
	await page.keyboard.press('Meta+Backspace');
	await expect(dialog(page)).toBeHidden();
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	await checkbox(page, 'Caches').click();
	await row(page, 'Developer').focus();
	await page.keyboard.press('Meta+Backspace');
	await expect(dialog(page)).toHaveAccessibleName(/^Borrar 1 elemento · 29,4\sGB$/);
	await page.keyboard.press('Escape');
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	expect(await deleted(page)).toEqual([]);
});

test('Supr opens the confirmation on Windows 11 (03.52)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await enter(page, 'Users', 'jomalopez', 'AppData', 'Local');
	await checkbox(page, 'Temp').click();
	await checkbox(page, 'Docker').click();
	await row(page, 'Temp').focus();
	await page.keyboard.press('Delete');
	const confirm = dialog(page);
	await expect(confirm).toHaveAccessibleName(/^Borrar 2 elementos · 28,1\sGB$/);
	await expect(page.getByTestId('delete-paths')).toContainText(
		'C:\\Users\\jomalopez\\AppData\\Local\\Temp'
	);
	await expect(
		confirm.getByRole('radio', { name: /Mover a la Papelera de reciclaje/ })
	).toBeChecked();
	await screenshot(page, 'delete-confirm-windows.png');
	expect(await deleted(page)).toEqual([]);
});

test('while deleting, the dialog shows the progress and cannot be closed (03.44)', async ({
	page
}) => {
	await markLibrary(page, `${MAC}&deleteDelay=1500`);
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toHaveAccessibleName('Moviendo a la Papelera…');
	await expect(page.getByTestId('delete-progress')).toContainText('Borrando 1 de 2…');
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toBeVisible();
	await expect(review(page)).toBeDisabled();
	await screenshot(page, 'delete-progress.png');
	await expect(dialog(page)).toBeHidden({ timeout: 10_000 });
});

test('moving to the Trash recalculates without scanning and fills «En Papelera» (03.49)', async ({
	page
}) => {
	await markLibrary(page);
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toBeHidden();
	await expect(notice(page)).toContainText(/Movido a la Papelera: 108\sGB/);
	await expect(notice(page)).toContainText(
		'Seguirá ocupando espacio hasta que vacíes la Papelera.'
	);
	// «Deshacer» arrived with add-undo-delete (ui/e2e/undo.test.ts).
	await expect(notice(page).getByRole('button', { name: 'Deshacer' })).toHaveCount(1);
	await expect(page.getByTestId('selection-card')).toContainText(/92,4\sGB/);
	await expect(row(page, 'Developer')).toHaveCount(0);
	await expect(chips(page)).toHaveCount(0);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera\s*108\sGB/);
	await expect(page.getByTestId('explore-space')).toContainText(/Libre\s*212\sGB/);
	expect(await deleted(page)).toEqual([
		'/Users/jomalopez/Library/Developer',
		'/Users/jomalopez/Library/Caches'
	]);
	await screenshot(page, 'delete-after-trash.png');

	// With something marked again, «libre tras borrar» counts the Trash.
	await checkbox(page, 'Containers').click();
	await expect(page.getByTestId('free-after')).toHaveText(
		/→ hasta 359\sGB libres al borrar lo marcado y vaciar la Papelera/
	);
});

test('deleting for good frees the space the system reports (03.50)', async ({ page }) => {
	await markLibrary(page);
	await review(page).click();
	await dialog(page)
		.getByRole('radio', { name: /Eliminar definitivamente/ })
		.check();
	await dialog(page).getByRole('button', { name: 'Eliminar definitivamente' }).click();
	await expect(notice(page)).toContainText(/Eliminado definitivamente: 108\sGB/);
	await expect(notice(page)).toContainText(/Ahora tienes 321\sGB libres\./);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera\s*0\sB/);
	await screenshot(page, 'delete-after-permanent.png');
});

test('when the focus is deleted, it jumps to the closest ancestor (03.51)', async ({ page }) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await checkbox(page, 'Developer').click();
	await enter(page, 'Developer');
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	await expect(page.getByTestId('selection-card')).toContainText('Library');
	await expect(page.getByTestId('icicle-announcer')).toHaveText('Mostrando Library');
});

test('a deletion with problems shows the result and keeps marked what failed (03.45)', async ({
	page
}) => {
	await open(page, EDGE);
	for (const name of ['Una sola carpeta', 'Sin permiso', 'Boda de Begoña e Íñigo']) {
		await checkbox(page, name).click();
	}
	await review(page).click();
	await dialog(page)
		.getByRole('radio', { name: /Eliminar definitivamente/ })
		.check();
	await dialog(page).getByRole('button', { name: 'Eliminar definitivamente' }).click();
	await expect(dialog(page)).toHaveAccessibleName('Borrado con fallos');
	const result = page.getByTestId('delete-result');
	await expect(result.getByRole('alert')).toHaveText(
		/Se han liberado 15,9\sGB\. 1 elemento se borró en parte y 1 elemento no se borró\./
	);
	await expect(result).toContainText(/Se borró en parte: liberados 8,0\sGB, quedan 2,0\sGB\./);
	await expect(result).toContainText('/Volumes/Casos extremos/Una sola carpeta/bloqueado');
	await expect(result).toContainText('No se borró. Sin permiso. Sigue en «Para borrar».');
	await expect(dialog(page).getByRole('button', { name: 'Eliminar definitivamente…' })).toHaveCount(
		0
	);
	// A new step of the same dialog: the focus goes back to the dialog, nothing highlighted, and
	// «Cerrar» is the primary button (improve-dialog-close-and-focus).
	await expect(dialog(page)).toBeFocused();
	await expect(
		dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last()
	).toHaveAttribute('data-variant', 'primary');
	await screenshot(page, 'delete-partial.png');
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toBeHidden();
	await expect(chips(page)).toHaveText([/^Sin permiso/]);
	await expect(row(page, 'Una sola carpeta')).toContainText(/2,0\sGB/);
});

test('what has no Trash can be deleted for good, only after confirming again (03.46, 03.47)', async ({
	page
}) => {
	await open(page, EDGE);
	await checkbox(page, LONG).click();
	await checkbox(page, 'Boda de Begoña e Íñigo').click();
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(page.getByTestId('delete-result')).toContainText(
		'No se movió. Esta unidad no tiene Papelera o no cabe en ella. Sigue en «Para borrar».'
	);
	await screenshot(page, 'delete-no-trash.png');
	await dialog(page).getByRole('button', { name: 'Eliminar definitivamente…' }).click();
	await expect(dialog(page)).toHaveAccessibleName(/^Borrar 1 elemento · 30,0\sGB$/);
	await expect(dialog(page).getByRole('radio', { name: /Eliminar definitivamente/ })).toBeChecked();
	await screenshot(page, 'delete-offer.png');
	expect((await deleted(page)).filter((p) => p.includes('larguísimo'))).toHaveLength(1);
	await dialog(page).getByRole('button', { name: 'Eliminar definitivamente' }).click();
	await expect(notice(page)).toContainText(/Eliminado definitivamente: 30,0\sGB/);
	await expect(chips(page)).toHaveCount(0);
});

test('a request refused by the backend deletes nothing and keeps the marks (03.48)', async ({
	page
}) => {
	await markLibrary(page, `${MAC}&protect=Caches`);
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
	await expect(dialog(page)).toHaveAccessibleName('No se ha borrado nada');
	await expect(page.getByTestId('delete-rejected')).toHaveText(
		'«Caches» está protegida: Barrendero no la borra. No se ha tocado ningún elemento; tus marcas siguen como estaban.'
	);
	await screenshot(page, 'delete-rejected.png');
	// «Cerrar» is the primary button of the refusal; the X does the same (improve-dialog-close-and-focus).
	await expect(
		dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last()
	).toHaveAttribute('data-variant', 'primary');
	await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).first().click();
	await expect(chips(page)).toHaveCount(2);
	await expect(page.getByTestId('selection-card')).toContainText(/201\sGB/);
	expect(await deleted(page)).toEqual([]);
});

test('Windows 11: moved to the Recycle Bin (03.53)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await enter(page, 'Users', 'jomalopez', 'AppData', 'Local');
	await checkbox(page, 'Temp').click();
	await checkbox(page, 'Docker').click();
	await review(page).click();
	await dialog(page).getByRole('button', { name: 'Mover a la Papelera de reciclaje' }).click();
	await expect(notice(page)).toContainText(/Movido a la Papelera de reciclaje: 28,1\sGB/);
	await expect(page.getByTestId('legend-trash')).toHaveText(/En Papelera de reciclaje\s*28,1\sGB/);
	await screenshot(page, 'delete-after-trash-windows.png');
});
