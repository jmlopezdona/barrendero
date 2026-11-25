import { expect, test, type Page } from '@playwright/test';
import { DRIVE_FIXTURES } from '../src/lib/ipc/mock.ts';

// Drives screen (add-drive-listing, D10) against the production build with the simulated
// backend. `?drives=<scenario>` picks the fixture; `window.__barrenderoMock.setDrives` plays the
// part of `drives://changed`.

const open = (page: Page, scenario = 'macos') => page.goto(`/?drives=${scenario}`);
const list = (page: Page) => page.getByTestId('drive-list');
const cards = (page: Page) => list(page).getByRole('article');
const notice = (page: Page) => page.getByTestId('drive-notice');

async function setDrives(page: Page, next: unknown) {
	// The simulated backend (and its hooks) is created when the page first asks for the drives.
	await page.waitForFunction(() => window.__barrenderoMock !== undefined);
	await page.evaluate((drives) => window.__barrenderoMock!.setDrives(drives as never), next);
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

test('lists the macOS drives in order with their space (RF-DRV-1, 2)', async ({ page }) => {
	await open(page);
	await expect(cards(page)).toHaveCount(3);
	await expect(cards(page).getByRole('heading')).toHaveText([
		'Macintosh HD',
		'Samsung T7',
		'Backups'
	]);
	const hd = cards(page).first();
	await expect(hd).toContainText('SSD interno · APFS');
	await expect(hd).toContainText('79 %');
	await expect(hd).toContainText('782 GB / 995 GB');
	await expect(hd).toContainText('212 GB libres');
	await expect(hd).toContainText('Sin analizar');
	await expect(cards(page).nth(2)).toContainText('Unidad de red · SMB');
	await screenshot(page, 'drives-macos.png');
});

test('bars and buttons have accessible names', async ({ page }) => {
	await open(page);
	await expect(
		page.getByRole('img', { name: '79 % usado: 782 GB de 995 GB, 212 GB libres' })
	).toBeVisible();
	for (const name of ['Macintosh HD', 'Samsung T7', 'Backups']) {
		await expect(page.getByRole('button', { name: `Analizar ${name}` })).toBeEnabled();
	}
	await expect(page.getByRole('list')).toHaveCount(1);
	await expect(page.getByRole('listitem')).toHaveCount(3);
});

test('Tab goes through «Analizar» in card order', async ({ page }) => {
	await open(page);
	await expect(cards(page)).toHaveCount(3);
	for (const name of ['Macintosh HD', 'Samsung T7', 'Backups']) {
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: `Analizar ${name}` })).toBeFocused();
	}
	const ring = await page
		.getByRole('button', { name: 'Analizar Backups' })
		.evaluate((el) => getComputedStyle(el).outlineWidth);
	expect(ring).toBe('2px');
});

test('a drive above 85 % is highlighted (RF-DRV-3)', async ({ page }) => {
	await open(page, 'windows');
	await expect(cards(page).getByRole('heading')).toHaveText([
		'Windows (C:)',
		'Datos (D:)',
		'USB (E:)'
	]);
	const c = cards(page).first();
	await expect(c).toContainText('91 %');
	await expect(c.locator('[data-segment="used"]')).toHaveCSS(
		'background-color',
		'rgb(240, 138, 60)'
	);
	await expect(c.getByText('44,5 GB libres')).toHaveCSS('color', 'rgb(246, 166, 106)');
	const d = cards(page).nth(1);
	await expect(d).toContainText('Disco duro · NTFS');
	await expect(d.getByText('759 GB libres')).toHaveCSS('color', 'rgb(195, 200, 207)');
	await expect(cards(page).nth(2)).toContainText('Extraíble · FAT32');
	await screenshot(page, 'drives-windows.png');
});

test('a single drive does not stretch across the row', async ({ page }) => {
	await open(page, 'single');
	await expect(cards(page)).toHaveCount(1);
	const card = await cards(page).first().boundingBox();
	const row = await list(page).boundingBox();
	expect(card!.width).toBeLessThan(row!.width / 2);
	await screenshot(page, 'drives-single.png');
});

test('an unresponsive drive cannot be analysed and does not block the rest', async ({ page }) => {
	await open(page, 'unresponsive');
	const backups = cards(page).nth(2);
	await expect(backups).toContainText('No responde');
	await expect(backups).toContainText('Sin datos de espacio');
	await expect(page.getByRole('button', { name: 'Analizar Backups' })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Analizar Macintosh HD' })).toBeEnabled();
	await screenshot(page, 'drives-unresponsive.png');
});

test('shows skeletons while the list is loading', async ({ page }) => {
	await open(page, 'loading');
	const region = page.getByTestId('drives');
	await expect(region).toHaveAttribute('aria-busy', 'true');
	await expect(region.locator('[data-variant="card"]')).toHaveCount(3);
	await expect(page.getByRole('button', { name: /Analizar/ })).toHaveCount(0);
	await screenshot(page, 'drives-loading.png');
});

test('an error can be retried', async ({ page }) => {
	await open(page, 'error');
	const alert = page.getByRole('alert');
	await expect(alert).toContainText('No se pudieron leer las unidades');
	await expect(alert).toContainText('os error 5');
	await screenshot(page, 'drives-error.png');
	await page.getByRole('button', { name: 'Reintentar' }).click();
	await expect(cards(page)).toHaveCount(3);
	await expect(page.getByTestId('drives')).toHaveAttribute('aria-busy', 'false');
});

test('no drives at all is shown as an error', async ({ page }) => {
	await open(page, 'empty');
	await expect(page.getByRole('alert')).toContainText(
		'El sistema no ha informado de ninguna unidad.'
	);
});

test.describe('connecting and disconnecting (RF-DRV-4)', () => {
	test('a disconnected drive disappears with a notice that goes away', async ({ page }) => {
		await page.clock.install();
		await open(page);
		await expect(cards(page)).toHaveCount(3);
		await setDrives(
			page,
			DRIVE_FIXTURES.macos.filter((d) => d.label !== 'Samsung T7')
		);

		await expect(cards(page).getByRole('heading')).toHaveText(['Macintosh HD', 'Backups']);
		await expect(notice(page).getByRole('status')).toContainText('Se ha desconectado «Samsung T7»');
		await screenshot(page, 'drives-disconnected.png');

		await page.clock.fastForward(5000);
		await expect(notice(page).getByRole('status')).toHaveCount(0);
	});

	test('a connected drive appears with a notice', async ({ page }) => {
		await open(page, 'single');
		await setDrives(page, 'macos');
		await expect(cards(page)).toHaveCount(3);
		await expect(notice(page)).toContainText('Se ha conectado «Samsung T7»');
		await expect(notice(page)).toContainText('Se ha conectado «Backups»');
	});

	test('a change of free space updates the card without a notice', async ({ page }) => {
		await open(page);
		const next = structuredClone(DRIVE_FIXTURES.macos);
		next[0].space = { totalBytes: 994.7e9, usedBytes: 800e9, availableBytes: 194.7e9 };
		await setDrives(page, next);
		await expect(cards(page).first()).toContainText('195 GB libres');
		await expect(notice(page).getByRole('status')).toHaveCount(0);
	});

	test('a list that arrives after an error replaces it', async ({ page }) => {
		await open(page, 'error');
		await expect(page.getByRole('alert')).toBeVisible();
		await setDrives(page, 'single');
		await expect(cards(page)).toHaveCount(1);
	});
});

test('«Analizar» opens the drive’s analysis screen and comes back', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Analizar Samsung T7' }).click();
	await expect(page).toHaveURL(/\/scan\/%2FVolumes%2FSamsung%20T7$/);
	await expect(page.getByRole('heading', { name: 'Analizar Samsung T7' })).toBeVisible();
	await page.getByRole('button', { name: 'Volver a Unidades' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(cards(page)).toHaveCount(3);
});

test('the analysis screen says when the drive is gone', async ({ page }) => {
	await page.goto('/scan/%2FVolumes%2FNada');
	await expect(page.getByRole('heading', { name: 'La unidad ya no está conectada' })).toBeVisible();
});
