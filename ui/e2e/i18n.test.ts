import { expect, test, type Page } from '@playwright/test';

// The interface in English (add-i18n-foundation, D9; spec localization) against the production
// build with the simulated backend. `?lang=en` forces English in a browser set to Spanish
// (playwright.config.ts); without it, the mock follows the browser's languages.

const MAC = '/scan/%2F';
const T7 = '/scan/%2FVolumes%2FSamsung%20T7';
const WINDOWS_C = '/scan/C%3A%5C';

/** Spanish phrases that must not be left anywhere on an English screen. */
const SPANISH_SENTINELS = [
	'Analizar',
	'Analizando',
	'Unidades',
	'Sin analizar',
	'libres',
	'Cancelar',
	'Ficheros',
	'Carpetas',
	'Avisos',
	'Volver',
	'Lo más grande',
	'Calculando',
	'Quedan',
	'sin permiso'
];

async function expectEnglish(page: Page) {
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	const text = await page.locator('body').innerText();
	const labels = await page
		.locator('[aria-label]')
		.evaluateAll((elements) => elements.map((e) => e.getAttribute('aria-label') ?? ''));
	for (const sentinel of SPANISH_SENTINELS) {
		expect(text, `«${sentinel}» on the page`).not.toContain(sentinel);
		expect(labels.join('\n'), `«${sentinel}» in an accessible name`).not.toContain(sentinel);
	}
}

/** No button or title is wider than its box: English texts must fit like the Spanish ones. */
async function expectNoOverflow(page: Page) {
	const overflowing = await page
		.locator('button, h1, h2, [data-testid="scan-eta"], [data-testid="scan-walked"]')
		.evaluateAll((elements) =>
			elements
				.filter((e) => e.scrollWidth > e.clientWidth + 1)
				.map((e) => (e as HTMLElement).innerText)
		);
	expect(overflowing).toEqual([]);
}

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

test.describe('Drives in English', () => {
	test('macOS drives', async ({ page }) => {
		await page.goto('/?lang=en');
		const t7 = page.getByRole('article', { name: 'Samsung T7' });
		await expect(page.getByRole('heading', { name: 'Drives' })).toBeVisible();
		await expect(t7).toContainText('External SSD · exFAT');
		await expect(t7).toContainText('Not scanned');
		await expect(t7).toContainText('360 GB free');
		await expect(page.getByRole('button', { name: 'Scan Samsung T7' })).toBeVisible();
		await expect(
			page.getByRole('article', { name: 'Macintosh HD' }).getByRole('img')
		).toHaveAccessibleName('79% used: 782 GB of 995 GB, 212 GB free');
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-drives-macos.png');
	});

	test('Windows drives, with English decimals and a drive without a label', async ({ page }) => {
		await page.goto('/?drives=windows&lang=en');
		await expect(page.getByRole('article', { name: 'Windows (C:)' })).toContainText('44.5 GB free');
		await expect(page.getByRole('article', { name: 'Windows (C:)' })).toContainText('91%');
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-drives-windows.png');

		await page.goto('/?drives=long-names&lang=en');
		await expect(page.getByRole('heading', { name: 'Local Disk (G:)' })).toBeVisible();
	});

	test('a drive that does not respond', async ({ page }) => {
		await page.goto('/?drives=unresponsive&lang=en');
		const backups = page.getByRole('article', { name: 'Backups' });
		await expect(backups).toContainText('Not responding');
		await expect(backups).toContainText('No space information');
		await expect(page.getByRole('button', { name: 'Scan Backups' })).toBeDisabled();
		await expectEnglish(page);
	});

	test('loading and error', async ({ page }) => {
		await page.goto('/?drives=loading&lang=en');
		await expect(page.getByTestId('drives')).toHaveAttribute('aria-busy', 'true');
		await expectEnglish(page);

		await page.goto('/?drives=error&lang=en');
		const alert = page.getByRole('alert');
		await expect(alert).toContainText('Couldn’t read the drives');
		// The OS's technical detail is shown as the OS gives it.
		await expect(alert).toContainText('os error 5');
		await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
		await expectNoOverflow(page);

		await page.goto('/?drives=empty&lang=en');
		await expect(page.getByRole('alert')).toContainText('The system reported no drives.');
	});

	test('connecting and disconnecting are announced in English', async ({ page }) => {
		await page.goto('/?drives=single&lang=en');
		await mock(page);
		await page.evaluate(() => window.__barrenderoMock!.setDrives('macos'));
		await expect(page.getByTestId('drive-notice')).toContainText('“Samsung T7” was connected');
		await expect(page.getByTestId('drive-notice')).toContainText(
			'It now appears in the list of drives.'
		);
	});
});

test.describe('Scanning in English', () => {
	test('running on macOS, with the notices', async ({ page }) => {
		await page.goto(`${MAC}?scan=warnings&at=62&lang=en`);
		await expect(page.getByRole('heading', { name: 'Scanning Macintosh HD' })).toBeVisible();
		await expect(page.getByTestId('scan-percent')).toHaveText('62%');
		await expect(page.getByTestId('scan-walked')).toHaveText(
			'485 GB scanned of the 782 GB the system reports as used'
		);
		await expect(page.getByTestId('scan-eta')).toHaveText(/^About .+ left$/);
		await expect(page.getByLabel('Statistics')).toContainText(/Files\s*1,294,069/);
		await expect(page.getByText('Largest found so far')).toBeVisible();
		await expect(page.getByTestId('notice-unreadable')).toContainText(
			/folders? without read permission/
		);
		await expect(page.getByText('Other volumes are skipped')).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Path' })).toBeVisible();
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-scan-running.png');

		await page.getByRole('button', { name: 'Show list' }).click();
		const dialog = page.getByRole('dialog');
		await expect(
			dialog.getByRole('list', { name: 'Folders without read permission' })
		).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
		await expectEnglish(page);
	});

	test('the Windows notices', async ({ page }) => {
		await page.goto(`${WINDOWS_C}?drives=windows&scan=windows&at=53&lang=en`);
		await expect(page.getByRole('heading', { name: 'Scanning Windows (C:)' })).toBeVisible();
		await expect(page.getByText('Links and other drives aren’t followed')).toBeVisible();
		await expect(page.getByText(/symbolic links and junctions/)).toBeVisible();
		await expectEnglish(page);
		await expectNoOverflow(page);
	});

	test('cancelling', async ({ page }) => {
		await page.goto(`${MAC}?at=62&stop=600000&lang=en`);
		await expect(page.getByTestId('scan-percent')).toHaveText('62%');
		await page.getByRole('button', { name: 'Cancel', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Cancelling…' })).toBeVisible();
		await expect(page.getByTestId('scan-eta')).toHaveText('Finishing the reads in progress…');
		await expect(page.getByTestId('scan-announcer')).toHaveText('Cancelling the scan');
		await expectEnglish(page);
		await expectNoOverflow(page);
	});

	test('a start rejected because another scan is running', async ({ page }) => {
		await page.goto(`${MAC}?scan=running&lang=en`);
		await expect(page.getByRole('heading', { name: 'Couldn’t scan “Macintosh HD”' })).toBeVisible();
		await expect(page.getByText('A scan is already running.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Back to Drives' })).toBeVisible();
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-scan-rejected.png');
	});

	test('an unmounted drive', async ({ page }) => {
		await page.goto(`${T7}?at=40&lang=en`);
		await mock(page);
		await page.evaluate(() => window.__barrenderoMock!.scan.unmount());
		await expect(
			page.getByRole('heading', { name: '“Samsung T7” was disconnected' })
		).toBeVisible();
		await expect(page.getByText(/Reconnect it and scan it again\./)).toBeVisible();
		await expectEnglish(page);
	});

	test('partial results', async ({ page }) => {
		await page.goto(`${MAC}?at=62&lang=en`);
		await expect(page.getByTestId('scan-percent')).toHaveText('62%');
		await page.getByRole('button', { name: 'Explore partial results' }).click();
		await expect(page).toHaveURL(/\/explore\/1$/);
		await expect(page.getByText('Partial results')).toBeVisible();
		const summary = page.getByTestId('results-summary');
		await expect(summary).toContainText(/Total size\s*485\sGB/);
		await expect(summary).toContainText(/Files\s*1,294,069/);
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-results-partial.png');
	});
});

test.describe('language of the browser', () => {
	test.use({ locale: 'de-DE' });

	test('a browser in German, without ?lang, gets English', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Drives' })).toBeVisible();
		await expectEnglish(page);
	});
});
