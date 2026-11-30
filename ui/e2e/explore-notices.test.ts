import { expect, test, type Page } from '@playwright/test';

// The scan's notices in the Explorer (add-explorer-scan-notices, RF-SCN-7, RF-PER-1, RF-PER-2)
// against the production build with the simulated backend. `&instant` ends the scan of `?scan=`
// at once; `?perm=` gives the permissions of the process and `&permFail=` makes an action fail.
// Nothing opens System Settings or a UAC prompt: the actions are recorded in
// `window.__barrenderoMockActions`. References: docs/design-hifi/03.64–03.68.

const NO_ACCESS = '/scan/%2F?scan=no-access&instant';
const MANY = '/scan/%2F?scan=many-unreadable&instant';
const MAC_CLEAN = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

const access = (page: Page) => page.getByTestId('explore-notices-access');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Avisos del análisis' });

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('explore-meta')).toBeVisible();
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function actions(page: Page): Promise<string[]> {
	return page.evaluate(() => (window.__barrenderoMockActions ?? []).map((a) => a.action));
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.describe('access in the header', () => {
	test('with unreadable folders, «N carpetas sin acceso» after the scan (03.64)', async ({
		page
	}) => {
		await open(page, `${NO_ACCESS}&perm=missing`);
		await expect(access(page)).toHaveText('197 carpetas sin acceso');
		await expect(access(page)).toHaveAccessibleName(
			'197 carpetas sin acceso. Ver avisos del análisis'
		);
		await screenshot(page, 'explore-notices-access.png');
	});

	test('without unreadable folders the header shows nothing', async ({ page }) => {
		await open(page, MAC_CLEAN);
		await expect(access(page)).toHaveCount(0);
	});

	test('it opens with the keyboard and Esc gives the focus back', async ({ page }) => {
		await open(page, `${NO_ACCESS}&perm=missing`);
		await access(page).focus();
		await page.keyboard.press('Enter');
		await expect(dialog(page)).toBeVisible();
		await expect(dialog(page)).toBeFocused();
		await expect(
			dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last()
		).toHaveAttribute('data-variant', 'primary');
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		await expect(access(page)).toBeFocused();
	});

	test('a saved scan opened again keeps its notices', async ({ page }) => {
		await open(page, `${NO_ACCESS}&perm=missing`);
		await page.getByRole('button', { name: 'Volver a Unidades' }).click();
		await expect(page).toHaveURL(/\/$/);
		await page
			.getByRole('button', { name: /Ver último análisis/ })
			.first()
			.click();
		await expect(page).toHaveURL(/\/explore\/2$/);
		await expect(access(page)).toHaveText('197 carpetas sin acceso');
	});
});

test.describe('the notices dialog', () => {
	test('macOS without Full Disk Access: System Settings and the list by reason (03.65)', async ({
		page
	}) => {
		await open(page, `${NO_ACCESS}&perm=missing`);
		await access(page).click();
		const box = dialog(page);
		await expect(box.getByTestId('explore-notice-restricted')).toContainText(
			'193 carpetas protegidas por macOS'
		);
		await expect(box.getByTestId('explore-notice-restricted')).toContainText(
			'y vuelves a analizar'
		);
		await expect(box.getByTestId('explore-notice-rest')).toContainText(
			'4 carpetas sin permiso de lectura'
		);
		const list = box.getByTestId('explore-unreadable');
		await expect(list.getByRole('heading', { level: 3 })).toHaveText([
			'193 carpetas protegidas por macOS',
			'4 carpetas sin permiso de lectura'
		]);
		// Sorted by full path; the home folder is shown as `~`.
		await expect(
			list.getByRole('listitem').filter({ hasText: /^~\/Library\/Mail$/ })
		).toHaveAttribute('title', '/Users/jomalopez/Library/Mail');
		await expect(box).toContainText('Se omiten otros volúmenes');
		await screenshot(page, 'explore-notices-missing.png');

		await box.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		expect(await actions(page)).toContain('openPermissionSettings');
		await expect(box).toBeVisible();
	});

	test('with the permission granted now it suggests rescanning (03.66)', async ({ page }) => {
		await open(page, `${NO_ACCESS}&perm=granted`);
		await access(page).click();
		const restricted = dialog(page).getByTestId('explore-notice-restricted');
		await expect(restricted).toContainText('reanaliza para leer las que ahora se pueden abrir');
		await expect(restricted.getByRole('button')).toHaveCount(0);
		await screenshot(page, 'explore-notices-granted.png');
	});

	test('System Settings that does not open says so', async ({ page }) => {
		await open(page, `${NO_ACCESS}&perm=missing&permFail=settings`);
		await access(page).click();
		await dialog(page).getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		await expect(page.getByTestId('explore-notice')).toContainText(
			'No se pudo abrir Ajustes del Sistema'
		);
	});

	test('more than 200: the first ones and how many more', async ({ page }) => {
		await open(page, `${MANY}&perm=missing`);
		await expect(access(page)).toHaveText('447 carpetas sin acceso');
		await access(page).click();
		const list = dialog(page).getByTestId('explore-unreadable');
		await expect(list.getByRole('listitem')).toHaveCount(200);
		await expect(list).toContainText('más.');
	});

	test('deleting the folder that holds some updates the access and the list', async ({ page }) => {
		await open(page, `${NO_ACCESS}&perm=missing`);
		await page
			.getByRole('listbox')
			.getByRole('option', { name: /^Users/ })
			.click();
		await page
			.getByRole('listbox')
			.getByRole('option', { name: /^jomalopez/ })
			.click();
		await page
			.getByRole('listbox')
			.getByRole('option', { name: /^Library/ })
			.click();
		const containers = page.getByRole('listbox').getByRole('option', { name: /^Containers/ });
		await containers.press('Space');
		await page.getByRole('button', { name: 'Revisar y borrar…' }).click();
		await page
			.getByRole('dialog')
			.getByRole('button', { name: /Mover a la Papelera/ })
			.click();
		await expect(access(page)).toHaveText('196 carpetas sin acceso');
		await access(page).click();
		await expect(dialog(page).getByTestId('explore-notice-restricted')).toContainText(
			'192 carpetas protegidas por macOS'
		);
	});
});

test.describe('Windows 11', () => {
	test('not elevated: «Ejecutar como administrador» with its confirmation (03.67, 03.68)', async ({
		page
	}) => {
		await open(page, `${WINDOWS_C}&perm=missing`);
		await expect(access(page)).toHaveText('12 carpetas sin acceso');
		await access(page).click();
		const rest = dialog(page).getByTestId('explore-notice-rest');
		await expect(rest).toContainText('Como administrador se pueden leer las restringidas');
		await expect(dialog(page).getByTestId('explore-unreadable')).toContainText('C:\\');
		await screenshot(page, 'explore-notices-windows.png');

		await rest.getByRole('button', { name: 'Ejecutar como administrador' }).click();
		const confirm = page.getByRole('dialog', { name: '¿Abrir Barrendero como administrador?' });
		await expect(confirm).toContainText('Podrás volver a abrir este análisis desde Unidades');
		await expect(confirm).toBeFocused();
		await screenshot(page, 'explore-notices-relaunch.png');

		await confirm.getByRole('button', { name: 'Cancelar' }).click();
		await expect(confirm).toBeHidden();
		expect(await actions(page)).not.toContain('relaunchElevated');
		await rest.getByRole('button', { name: 'Ejecutar como administrador' }).click();
		await confirm.getByRole('button', { name: 'Abrir como administrador' }).click();
		expect(await actions(page)).toContain('relaunchElevated');
	});

	test('a refused UAC prompt or a failure says so', async ({ page }) => {
		for (const [fail, text] of [
			['cancelled', 'No se ha concedido el permiso de administrador'],
			['failed', 'No se pudo abrir Barrendero como administrador']
		]) {
			await open(page, `${WINDOWS_C}&perm=missing&permFail=${fail}`);
			await access(page).click();
			await dialog(page).getByRole('button', { name: 'Ejecutar como administrador' }).click();
			await page.getByRole('button', { name: 'Abrir como administrador' }).click();
			await expect(page.getByTestId('explore-notice')).toContainText(text);
		}
	});

	test('elevated: no action, it suggests rescanning', async ({ page }) => {
		await open(page, `${WINDOWS_C}&perm=granted`);
		await access(page).click();
		const rest = dialog(page).getByTestId('explore-notice-rest');
		await expect(rest).toContainText('reanaliza para leer las restringidas');
		await expect(rest.getByRole('button')).toHaveCount(0);
	});
});
