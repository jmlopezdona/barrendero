import { expect, test, type Page } from '@playwright/test';

// Analizando screen (add-scan-progress, D7, D9, D10; the results open in the Explorer since
// add-icicle-explorer) against the
// production build with the simulated backend. `?scan=` picks the fixture, `&at=` freezes the
// scan at a percentage and `&stop=` sets how long «Cancelar» takes; `window.__barrenderoMock.scan`
// drives it.

const MAC = '/scan/%2F';
const T7 = '/scan/%2FVolumes%2FSamsung%20T7';
const WINDOWS_C = '/scan/C%3A%5C?drives=windows';

const percent = (page: Page) => page.getByTestId('scan-percent');
const announcer = (page: Page) => page.getByTestId('scan-announcer');

async function mock(page: Page) {
	await page.waitForFunction(() => window.__barrenderoMock !== undefined);
	return page;
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 820 });
});

test('start: 0 %, counters at zero, «Calculando…» and the waiting text (02.1)', async ({
	page
}) => {
	await page.goto(`${MAC}?at=0`);
	await expect(page.getByRole('heading', { name: 'Analizando Macintosh HD' })).toBeVisible();
	await expect(percent(page)).toHaveText('0 %');
	await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
	await expect(page.getByTestId('scan-eta')).toHaveText('Calculando…');
	await expect(page.getByLabel('Estadísticas')).toContainText(/Ficheros\s*0\s*Carpetas\s*0/);
	await expect(page.getByText('Buscando las carpetas más grandes…')).toBeVisible();
	await expect(page.getByTestId('notice-rest')).toHaveCount(0);
	await expect(page.getByTestId('notice-restricted')).toHaveCount(0);
	await expect(page.getByText('Se omiten otros volúmenes')).toBeVisible();
	await screenshot(page, 'scan-start.png');
});

test('running: percentage over the used space, figures and the live list (02)', async ({
	page
}) => {
	await page.goto(`${MAC}?at=62`);
	await expect(percent(page)).toHaveText('62 %');
	await expect(page.getByTestId('scan-walked')).toHaveText(
		'485 GB recorridos de los 782 GB que el sistema reporta como usados'
	);
	await expect(page.getByTestId('scan-eta')).toHaveText('Quedan unos 15 s');
	const stats = page.getByLabel('Estadísticas');
	await expect(stats).toContainText(/Velocidad\s*62\sk\/s/);
	await expect(stats).toContainText(/Tiempo\s*00:20/);
	const rows = page.getByTestId('scan-largest').getByRole('listitem');
	await expect(rows).toHaveCount(6);
	await expect(rows.first()).toContainText('~/Library/Developer');
	await expect(rows.first()).toContainText('78,7 GB');
	await expect(rows.nth(2)).toContainText('/System/Library');
	await expect(page.getByTestId('scan-path')).toHaveAttribute('title', /^\/Users\/jomalopez\//);
	await screenshot(page, 'scan-running.png');
});

test('permission notices by reason and «Ver lista» (02.2, 02.3)', async ({ page }) => {
	// With Full Disk Access (the default of the mock): 6 protected by macOS (SIP), 31 denied.
	await page.goto(`${MAC}?scan=warnings&at=62`);
	const restricted = page.getByTestId('notice-restricted');
	await expect(restricted).toContainText('6 carpetas protegidas por macOS');
	await expect(restricted).toContainText('Las protege la Protección de la integridad del sistema');
	await expect(restricted.getByRole('button', { name: 'Abrir Ajustes del Sistema' })).toHaveCount(
		0
	);
	const notice = page.getByTestId('notice-rest');
	await expect(notice).toContainText('31 carpetas sin permiso de lectura');
	await expect(notice).toContainText('Suelen ser carpetas de otros usuarios o del sistema.');
	const open = notice.getByRole('button', { name: 'Ver lista' });
	await open.click();
	const dialog = page.getByRole('dialog', { name: 'Carpetas sin permiso de lectura' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('listitem')).toHaveCount(37);
	// The group of the notice it was opened from goes first.
	const groups = dialog.getByRole('heading', { level: 3 });
	await expect(groups).toHaveText([
		'31 carpetas sin permiso de lectura',
		'6 carpetas protegidas por macOS'
	]);
	await expect(dialog.getByRole('listitem').first()).toHaveText('/Users/invitado');
	await expect(dialog.getByRole('button', { name: 'Abrir Ajustes del Sistema' })).toHaveCount(0);
	await expect(dialog).toBeFocused();
	await expect(dialog.getByRole('button', { name: 'Cerrar', exact: true }).last()).toHaveAttribute(
		'data-variant',
		'primary'
	);
	await screenshot(page, 'scan-unreadable-list.png');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(open).toBeFocused();
});

test('«Cancelar» shows «Cancelando…» and goes back to Unidades (02.4)', async ({ page }) => {
	await page.goto(`${MAC}?at=62&stop=600000`);
	await expect(percent(page)).toHaveText('62 %');
	const cancel = page.getByRole('button', { name: 'Cancelar' });
	await cancel.click();
	await expect(page.getByRole('heading', { name: 'Cancelando…' })).toBeVisible();
	await expect(page.getByTestId('scan-eta')).toHaveText('Terminando las lecturas en curso…');
	await expect(cancel).toHaveAttribute('aria-busy', 'true');
	await expect(cancel).toBeFocused();
	await expect(page.getByRole('button', { name: 'Explorar resultados parciales' })).toBeDisabled();
	await expect(announcer(page)).toHaveText('Cancelando el análisis');
	await screenshot(page, 'scan-cancelling.png');
});

test('«Cancelar» ends the scan in the background and returns to Unidades', async ({ page }) => {
	await page.goto(MAC);
	await expect(percent(page)).not.toHaveText('0 %');
	await page.getByRole('button', { name: 'Cancelar' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { name: 'Barrendero' })).toBeVisible();
});

test('«Unidades» in the breadcrumbs behaves like «Cancelar»', async ({ page }) => {
	await page.goto(`${MAC}?at=40`);
	await expect(percent(page)).toHaveText('40 %');
	await page.getByRole('button', { name: 'Unidades' }).click();
	await expect(page.getByRole('heading', { name: 'Cancelando…' })).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
});

test('«Explorar resultados parciales» opens the Explorer with the partial tree', async ({
	page
}) => {
	await page.goto(`${MAC}?at=62`);
	await expect(percent(page)).toHaveText('62 %');
	await page.getByRole('button', { name: 'Explorar resultados parciales' }).click();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByText('Análisis parcial')).toBeVisible();
	await expect(page.getByTestId('explore-meta')).toHaveText(/1,3\sM ficheros$/);
});

test('a complete scan opens the Explorer', async ({ page }) => {
	await page.goto(`${MAC}?scan=instant`);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByRole('heading', { name: 'Macintosh HD', level: 1 })).toBeVisible();
	await expect(page.getByText('Análisis parcial')).toHaveCount(0);
	await expect(page.getByTestId('selection-card')).toContainText('776');
});

test('the scan reaches 100 % and opens the Explorer by itself', async ({ page }) => {
	await page.goto(`${MAC}?at=50`);
	await mock(page);
	await expect(percent(page)).toHaveText('50 %');
	await page.evaluate(() => window.__barrenderoMock!.scan.finish());
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('selection-card')).toBeVisible();
});

test('an unmounted drive shows the error and goes back to Unidades (02.5)', async ({ page }) => {
	await page.goto(`${T7}?at=30`);
	await mock(page);
	await expect(percent(page)).toHaveText('30 %');
	// The drive leaves the list, as drives://changed would tell.
	await page.evaluate(() => window.__barrenderoMock!.setDrives('single'));
	const error = page.getByTestId('scan-error');
	await expect(
		error.getByRole('heading', { name: 'Se ha desconectado «Samsung T7»' })
	).toBeVisible();
	await expect(error).toHaveAttribute('role', 'alert');
	const back = page.getByRole('button', { name: 'Volver a Unidades' });
	await expect(back).toBeFocused();
	await expect(page.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
	await screenshot(page, 'scan-unmounted.png');
	await back.click();
	await expect(page).toHaveURL(/\/$/);
});

test('the unmounted scenario fails by itself at 40 %', async ({ page }) => {
	await page.goto(`${T7}?scan=unmounted`);
	await expect(page.getByRole('heading', { name: 'Se ha desconectado «Samsung T7»' })).toBeVisible({
		timeout: 20_000
	});
});

test('a rejected start shows why', async ({ page }) => {
	await page.goto(`${MAC}?scan=error`);
	await expect(
		page.getByRole('heading', { name: 'No se pudo analizar «Macintosh HD»' })
	).toBeVisible();
	await expect(page.getByText('La unidad no responde.')).toBeVisible();
});

test('a drive that is gone cannot be analysed', async ({ page }) => {
	await page.goto('/scan/%2FVolumes%2FNada');
	await expect(page.getByRole('heading', { name: /No se pudo analizar/ })).toBeVisible();
	await expect(page.getByText('La unidad ya no está conectada.')).toBeVisible();
});

test('Windows 11: C:\\ paths and the Windows notices (02.6)', async ({ page }) => {
	await page.goto(`${WINDOWS_C}&at=47`);
	await expect(page.getByRole('heading', { name: 'Analizando Windows (C:)' })).toBeVisible();
	await expect(percent(page)).toHaveText('47 %');
	const rows = page.getByTestId('scan-largest').getByRole('listitem');
	await expect(rows.first()).toContainText('C:\\Users\\jomalopez\\AppData\\Local');
	await expect(page.getByText('No se siguen enlaces ni otras unidades')).toBeVisible();
	await expect(page.getByTestId('notice-rest')).toContainText('12 carpetas sin permiso de lectura');
	await expect(page.getByTestId('notice-rest')).toContainText(
		'Suelen ser carpetas del sistema o de otros usuarios.'
	);
	// Elevated (the default of the mock): nothing to offer.
	await expect(page.getByRole('button', { name: 'Ejecutar como administrador' })).toHaveCount(0);
	await expect(page.getByTestId('notice-restricted')).toHaveCount(0);
	await screenshot(page, 'scan-windows.png');
});

test('Tab goes through the breadcrumbs, Cancelar, Explorar and «Ver lista»', async ({ page }) => {
	await page.goto(`${MAC}?scan=warnings&at=62`);
	await expect(page.getByTestId('notice-rest')).toBeVisible();
	const order = [
		page.getByRole('button', { name: 'Unidades', exact: true }),
		page.getByRole('button', { name: 'Macintosh HD', exact: true }),
		page.getByRole('button', { name: 'Cancelar', exact: true }),
		page.getByRole('button', { name: 'Explorar resultados parciales', exact: true }),
		page.getByTestId('notice-restricted').getByRole('button', { name: 'Ver lista' }),
		page.getByTestId('notice-rest').getByRole('button', { name: 'Ver lista' })
	];
	await page.keyboard.press('Tab');
	for (const button of order) {
		await expect(button).toBeFocused();
		await page.keyboard.press('Tab');
	}
});

test('screen readers hear the tens of the percentage only', async ({ page }) => {
	await page.goto(`${MAC}?at=0`);
	await mock(page);
	await expect(announcer(page)).toHaveText('Analizando Macintosh HD');
	await expect(announcer(page)).toHaveAttribute('aria-live', 'polite');
	const heard: string[] = [];
	for (const pct of [5, 9, 15, 22, 26, 35]) {
		await page.evaluate((p) => window.__barrenderoMock!.scan.advanceTo(p), pct);
		await expect(percent(page)).toHaveText(`${pct} %`);
		// The percentage keeps its non-breaking space («30 %»), like everywhere else.
		heard.push(((await announcer(page).textContent()) ?? '').replace('\u00a0', ' '));
	}
	expect(heard).toEqual([
		'Analizando Macintosh HD',
		'Analizando Macintosh HD',
		'10 %',
		'20 %',
		'20 %',
		'30 %'
	]);
	await expect(page.getByTestId('scan-largest')).not.toHaveAttribute('aria-live');
});
