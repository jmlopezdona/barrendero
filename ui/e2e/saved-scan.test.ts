import { expect, test, type Page } from '@playwright/test';

// Saved scans (add-scan-cache, RF-DRV-5, RF-CCH-1, 2) against the production build with the
// simulated backend. `?saved=some` gives the saved scans of the boards 1.6–1.9 (Macintosh HD 2
// days ago, Samsung T7 3 h ago and partial; `C:` 5 days ago, `E:` 1 h ago and partial);
// `damaged` makes the first one fail to open, `slow` keeps it opening. References:
// docs/design-hifi/01.6–01.9, at the size of the canvas boards (1280 × 800).

const card = (page: Page, name: string) => page.getByRole('article', { name });
const viewLast = (page: Page, name: string) =>
	page.getByRole('button', { name: `Ver último análisis de ${name}` });

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('cards with a saved scan, one partial (01.8)', async ({ page }) => {
	await page.goto('/?saved=some');
	await expect(card(page, 'Macintosh HD')).toContainText('Analizado hace 2 días');
	await expect(card(page, 'Samsung T7')).toContainText('Analizado hace 3 h (parcial)');
	await expect(card(page, 'Backups')).toContainText('Sin analizar');
	await expect(viewLast(page, 'Macintosh HD')).toBeEnabled();
	await expect(viewLast(page, 'Samsung T7')).toBeEnabled();
	await expect(viewLast(page, 'Backups')).toHaveCount(0);
	await screenshot(page, 'saved-macos.png');
});

test('Windows (01.9)', async ({ page }) => {
	await page.goto('/?drives=windows&saved=some');
	await expect(card(page, 'Windows (C:)')).toContainText('Analizado hace 5 días');
	await expect(card(page, 'USB (E:)')).toContainText('Analizado hace 1 h (parcial)');
	await expect(viewLast(page, 'Datos (D:)')).toHaveCount(0);
	await screenshot(page, 'saved-windows.png');
});

test('opens the Explorer without scanning, with the age of the scan (RF-CCH-1, 2)', async ({
	page
}) => {
	await page.goto('/?saved=some');
	await viewLast(page, 'Macintosh HD').click();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('explore-meta')).toHaveText(/^Analizado hace 2 días · /);
	await expect(page.getByRole('button', { name: 'Reanalizar' })).toBeVisible();
});

test('a partial saved scan opens as partial', async ({ page }) => {
	await page.goto('/?saved=some');
	await viewLast(page, 'Samsung T7').click();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByTestId('explore-meta')).toHaveText(/^Analizado hace 3 h · /);
	await expect(page.getByText('Análisis parcial')).toBeVisible();
});

test('with the keyboard', async ({ page }) => {
	await page.goto('/?saved=some');
	await expect(viewLast(page, 'Macintosh HD')).toBeVisible();
	// The Settings gear, «Analizar» and then «Ver último análisis».
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(viewLast(page, 'Macintosh HD')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/explore\/1$/);
});

test('opening: the button is busy and the others wait (01.6)', async ({ page }) => {
	await page.goto('/?saved=slow');
	await viewLast(page, 'Macintosh HD').click();
	await expect(viewLast(page, 'Macintosh HD')).toHaveAttribute('aria-busy', 'true');
	await expect(viewLast(page, 'Samsung T7')).toBeDisabled();
	await expect(page).toHaveURL(/\/\?saved=slow$/);
	await screenshot(page, 'saved-opening.png');
});

test('a damaged saved scan: notice, and the card goes back to «Sin analizar» (01.7)', async ({
	page
}) => {
	await page.goto('/?saved=damaged');
	await viewLast(page, 'Macintosh HD').click();
	const alert = page.getByRole('alert');
	await expect(alert).toContainText('No se pudo abrir el último análisis de «Macintosh HD»');
	await expect(alert).toContainText('estaba dañado');
	await expect(card(page, 'Macintosh HD')).toContainText('Sin analizar');
	await expect(viewLast(page, 'Macintosh HD')).toHaveCount(0);
	await expect(page).toHaveURL(/\/\?saved=damaged$/);
	await screenshot(page, 'saved-damaged.png');
	await page.getByRole('button', { name: 'Cerrar aviso' }).click();
	await expect(alert).toHaveCount(0);
});

test('a scan that ends is offered back in Unidades', async ({ page }) => {
	await page.goto('/scan/%2F?scan=instant');
	await expect(page).toHaveURL(/\/explore\/1$/);
	await page.getByRole('button', { name: 'Volver a Unidades' }).click();
	await expect(card(page, 'Macintosh HD')).toContainText('Analizado hace un momento');
	await viewLast(page, 'Macintosh HD').click();
	await expect(page).toHaveURL(/\/explore\/2$/);
	await expect(page.getByTestId('explore-meta')).toHaveText(/^Analizado hace un momento · /);
});
