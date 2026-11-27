import { expect, test, type Page } from '@playwright/test';

// Permissions (add-permissions-onboarding, RF-PER-1, RF-PER-2) against the production build with
// the simulated backend. `?perm=missing` takes the permission away (macOS without Full Disk
// Access, Windows not elevated); `&permFail=` makes an action fail; the actions are recorded in
// `window.__barrenderoMockActions`, so nothing opens System Settings or a UAC prompt. References:
// docs/design-hifi/01.10, 01.11 and 02.7–02.10.

const MAC_SCAN = '/scan/%2F';
const WINDOWS_C = '/scan/C%3A%5C?drives=windows';
const banner = (page: Page) => page.getByTestId('permission-banner');

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function actions(page: Page): Promise<string[]> {
	return page.evaluate(() => (window.__barrenderoMockActions ?? []).map((a) => a.action));
}

/** Back from System Settings: the window gets the focus again. */
async function comeBack(page: Page) {
	await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}

test.describe('Full Disk Access banner in Unidades (macOS)', () => {
	test('without the permission it asks for it above the drives (01.10)', async ({ page }) => {
		await page.goto('/?perm=missing');
		const region = page.getByRole('region', {
			name: 'Concede «Acceso total al disco» a Barrendero'
		});
		await expect(region).toBeVisible();
		await expect(region).toContainText(
			'Sin este permiso macOS oculta parte de ~/Library, Mail y Mensajes'
		);
		await expect(region.getByRole('button')).toHaveText(['Abrir Ajustes del Sistema', 'Ahora no']);
		await expect(page.getByRole('article')).toHaveCount(3);
		await screenshot(page, 'permissions-banner.png');
	});

	test('Tab reaches its buttons before the drives', async ({ page }) => {
		await page.goto('/?perm=missing');
		await expect(banner(page)).toBeVisible();
		// After the Settings gear of the header (add-language-setting).
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Ajustes', exact: true })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Abrir Ajustes del Sistema' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Ahora no' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'Analizar Macintosh HD' })).toBeFocused();
	});

	test('with the permission, with nothing to tell or on Windows, there is no banner', async ({
		page
	}) => {
		for (const url of ['/', '/?perm=unknown', '/?drives=windows&perm=missing']) {
			await page.goto(url);
			await expect(page.getByRole('article').first()).toBeVisible();
			await expect(banner(page)).toHaveCount(0);
		}
	});

	test('«Ahora no» hides it for good and moves the focus to the title', async ({ page }) => {
		await page.goto('/?perm=missing');
		await page.getByRole('button', { name: 'Ahora no' }).click();
		await expect(banner(page)).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Barrendero', level: 1 })).toBeFocused();
		await page.reload();
		await expect(page.getByRole('article').first()).toBeVisible();
		await expect(banner(page)).toHaveCount(0);
	});

	test('opening System Settings and coming back without it offers to reopen (01.11)', async ({
		page
	}) => {
		await page.goto('/?perm=missing');
		await page.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		expect(await actions(page)).toEqual(['openPermissionSettings']);
		await comeBack(page);
		await expect(banner(page)).toContainText(
			'Si ya lo has concedido, reabre Barrendero para que surta efecto.'
		);
		await expect(banner(page).getByRole('button')).toHaveText([
			'Reabrir Barrendero',
			'Abrir Ajustes del Sistema',
			'Ahora no'
		]);
		await page.mouse.move(0, 0);
		await screenshot(page, 'permissions-reopen.png');
		await page.getByRole('button', { name: 'Reabrir Barrendero' }).click();
		expect(await actions(page)).toEqual(['openPermissionSettings', 'restartApp']);
	});

	test('granted meanwhile: the banner goes and it is announced', async ({ page }) => {
		await page.goto('/?perm=missing');
		await page.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		await page.evaluate(() => window.__barrenderoMock!.setPermissions('granted'));
		await comeBack(page);
		await expect(banner(page)).toHaveCount(0);
		await expect(page.getByTestId('drive-notice').getByRole('status')).toHaveText(
			/Barrendero ya tiene «Acceso total al disco»/
		);
	});

	test('System Settings that does not open is said, and the banner stays', async ({ page }) => {
		await page.goto('/?perm=missing&permFail=settings');
		await page.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		await expect(page.getByRole('alert')).toHaveText(/No se pudo abrir Ajustes del Sistema/);
		await expect(banner(page)).toBeVisible();
	});
});

test.describe('notices of Analizando', () => {
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 820 });
	});

	test('macOS without Full Disk Access offers System Settings (02.7)', async ({ page }) => {
		await page.goto(`${MAC_SCAN}?scan=no-access&perm=missing&at=62`);
		const restricted = page.getByTestId('notice-restricted');
		await expect(restricted).toContainText('193 carpetas protegidas por macOS');
		await expect(restricted).toContainText(
			'Muchas se pueden leer si concedes «Acceso total al disco» a Barrendero.'
		);
		await expect(page.getByTestId('notice-rest')).toContainText(
			'4 carpetas sin permiso de lectura'
		);
		await expect(page.getByTestId('notice-rest').getByRole('button')).toHaveText(['Ver lista']);
		await screenshot(page, 'permissions-scan-macos.png');
		await restricted.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		expect(await actions(page)).toEqual(['openPermissionSettings']);
		// The scan goes on.
		await expect(page.getByTestId('scan-percent')).toHaveText('62 %');
	});

	test('the list by reason, from the protected ones, with System Settings (02.8)', async ({
		page
	}) => {
		await page.goto(`${MAC_SCAN}?scan=no-access&perm=missing&at=62`);
		await page.getByTestId('notice-restricted').getByRole('button', { name: 'Ver lista' }).click();
		const dialog = page.getByRole('dialog', { name: 'Carpetas sin permiso de lectura' });
		await expect(dialog.getByRole('heading', { level: 3 })).toHaveText([
			'193 carpetas protegidas por macOS',
			'4 carpetas sin permiso de lectura'
		]);
		await expect(dialog.getByRole('listitem').first()).toHaveText('~/Library/Mail');
		await expect(dialog.getByRole('listitem')).toHaveCount(197);
		await expect(dialog.getByRole('button', { name: 'Cerrar' })).toBeFocused();
		await screenshot(page, 'permissions-scan-list.png');
		await dialog.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).click();
		expect(await actions(page)).toEqual(['openPermissionSettings']);
	});

	test('the action goes when the permission arrives', async ({ page }) => {
		await page.goto(`${MAC_SCAN}?scan=no-access&perm=missing&at=62`);
		const settings = page.getByRole('button', { name: 'Abrir Ajustes del Sistema' });
		await expect(settings).toBeVisible();
		await page.evaluate(() => window.__barrenderoMock!.setPermissions('granted'));
		await comeBack(page);
		await expect(settings).toHaveCount(0);
		await expect(page.getByTestId('notice-restricted')).toContainText('SIP');
	});

	test('Windows not elevated offers «Ejecutar como administrador» (02.9, 02.10)', async ({
		page
	}) => {
		await page.goto(`${WINDOWS_C}&perm=missing&at=47`);
		const notice = page.getByTestId('notice-rest');
		await expect(notice).toContainText('12 carpetas sin permiso de lectura');
		const run = notice.getByRole('button', { name: 'Ejecutar como administrador' });
		await expect(run).toBeVisible();
		await screenshot(page, 'permissions-scan-windows.png');

		await run.click();
		const dialog = page.getByRole('dialog', { name: '¿Abrir Barrendero como administrador?' });
		await expect(dialog).toContainText('Se detendrá el análisis en curso');
		await expect(dialog).toContainText('las unidades de red conectadas pueden no aparecer');
		await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
		await screenshot(page, 'permissions-relaunch.png');
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(run).toBeFocused();
		expect(await actions(page)).toEqual([]);

		await run.click();
		await dialog.getByRole('button', { name: 'Abrir como administrador' }).click();
		expect(await actions(page)).toEqual(['relaunchElevated']);
	});

	test('a declined UAC prompt changes nothing and is said', async ({ page }) => {
		await page.goto(`${WINDOWS_C}&perm=missing&permFail=cancelled&at=47`);
		await page.getByRole('button', { name: 'Ejecutar como administrador' }).click();
		await page.getByRole('button', { name: 'Abrir como administrador' }).click();
		await expect(page.getByRole('dialog')).toBeHidden();
		await expect(page.getByTestId('permission-notice').getByRole('status')).toHaveText(
			/No se ha concedido el permiso de administrador/
		);
		await expect(page.getByTestId('scan-percent')).toHaveText('47 %');
		await expect(page.getByRole('heading', { name: 'Analizando Windows (C:)' })).toBeVisible();
	});
});
