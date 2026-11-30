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
	'sin permiso',
	'Reanalizar',
	'Otros ficheros',
	'del disco',
	'Análisis parcial',
	'Mostrando',
	'Dentro de',
	'elementos',
	'Mostrar en',
	'Copiar ruta',
	'Ruta copiada',
	'Ya no está',
	'Para borrar',
	'Marcar',
	'marcada',
	'Ver último',
	'Analizado',
	'parcial',
	'Sugerencias',
	'Seleccionado',
	'Solo las seguras',
	'Seguro',
	'Desarrollo',
	'Sin contar',
	'No se ha podido leer',
	'Ver los avisos',
	'Protegida',
	'Ajustes',
	'Igual que el sistema'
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

	test('saved scans and a damaged one (add-scan-cache)', async ({ page }) => {
		await page.goto('/?saved=damaged&lang=en');
		await expect(page.getByRole('article', { name: 'Macintosh HD' })).toContainText(
			'Scanned 2 days ago'
		);
		await expect(page.getByRole('article', { name: 'Samsung T7' })).toContainText(
			'Scanned 3 h ago (partial)'
		);
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-drives-saved.png');
		await page.getByRole('button', { name: 'View last scan of Macintosh HD' }).click();
		await expect(page.getByRole('alert')).toContainText(
			'Couldn’t open the last scan of “Macintosh HD”'
		);
		await expect(page.getByRole('alert')).toContainText('The saved file was damaged');
		await expectEnglish(page);
		await page.getByRole('button', { name: 'View last scan of Samsung T7' }).click();
		await expect(page.getByTestId('explore-meta')).toHaveText(/^Scanned 3 h ago · /);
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
		await expect(page.getByTestId('notice-rest')).toContainText(/folders? without read permission/);
		await expect(page.getByTestId('notice-restricted')).toContainText(
			/folders? protected by macOS/
		);
		await expect(page.getByText('Other volumes are skipped')).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Path' })).toBeVisible();
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-scan-running.png');

		await page.getByTestId('notice-rest').getByRole('button', { name: 'Show list' }).click();
		const dialog = page.getByRole('dialog', { name: 'Folders without read permission' });
		await expect(dialog.getByRole('heading', { level: 3 })).toHaveText([
			'31 folders without read permission',
			'6 folders protected by macOS'
		]);
		await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(2);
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

	test('Explorer: partial scan', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.goto(`${MAC}?at=62&lang=en`);
		await expect(page.getByTestId('scan-percent')).toHaveText('62%');
		await page.getByRole('button', { name: 'Explore partial results' }).click();
		await expect(page).toHaveURL(/\/explore\/1$/);
		await expect(page.getByText('Partial scan')).toBeVisible();
		await expect(page.getByTestId('explore-meta')).toHaveText(/1\.3M files$/);
		await expect(page.getByTestId('explore-space')).toContainText(/212\sGB\s*free of 995\sGB/);
		await expect(page.getByTestId('selection-card')).toContainText(/78\.1% of disk · System/);
		await expect(page.getByRole('list', { name: 'Content types' })).toContainText('Development');
		// The root is protected (add-protected-paths): the card's line and the rows' padlocks.
		await expect(page.getByTestId('selection-protected')).toHaveText(
			'Protected: Barrendero can’t delete this'
		);
		const list = page.getByTestId('children-panel').getByRole('listbox');
		await expect(list.getByRole('img', { name: 'Protected' })).toHaveCount(5);
		await expect(list.getByRole('option', { name: /^System, .*, protected$/ })).toBeVisible();
		await expect(
			page
				.getByRole('group', { name: 'Folder map' })
				.getByRole('button', { name: /^System, .*, protected$/ })
		).toBeVisible();
		await expectEnglish(page);
		await expectNoOverflow(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-explore-partial.png');
	});

	test('Explorer: loose files, a large file and the tooltip', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${MAC}?scan=instant&lang=en`);
		const map = page.getByRole('group', { name: 'Folder map' });
		for (const name of ['Users', 'jomalopez', 'Downloads']) {
			await map.getByRole('button', { name: new RegExp(`^${name},`) }).click();
		}
		await expect(
			map.getByRole('button', { name: /^Downloads, 48\.3\sGB\. Go up one level$/ })
		).toBeVisible();
		await expect(map.getByRole('button', { name: /^Other files, 300\sMB$/ })).toHaveCount(1);
		const film = map.getByRole('button', { name: /^File entrevista-completa\.mov,/ });
		await film.click();
		await expect(page.getByTestId('selection-card')).toContainText('File');
		const box = (await film.boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await expect(page.getByTestId('icicle-tooltip')).toContainText('entrevista-completa.mov');
		await expectEnglish(page);
	});

	test('Explorer: the map view selector and the treemap (add-treemap-view)', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${MAC}?scan=instant&lang=en`);
		const selector = page.getByRole('radiogroup', { name: 'Map view' });
		await expect(selector.getByRole('radio')).toHaveText(['Treemap', 'Icicle']);
		await selector.getByRole('radio', { name: 'Treemap' }).click();
		const map = page.getByRole('group', { name: 'Folder map' });
		await expect(page.getByTestId('treemap-announcer')).toHaveCount(1);
		await map.getByRole('button', { name: /^Users,/ }).click({ position: { x: 6, y: 6 } });
		await expect(
			map.getByRole('button', { name: /^Users, 530\sGB\. Go up one level$/ })
		).toBeVisible();
		await expect(page.getByTestId('treemap-announcer')).toHaveText('Showing Users');
		await expectEnglish(page);
	});

	test('Explorer: the panel and the context menu (add-folder-panel)', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${MAC}?scan=instant&lang=en&gone=Containers`);
		const panel = page.getByTestId('children-panel');
		await expect(panel.getByRole('heading')).toHaveText('Inside Macintosh HD');
		await expect(panel).toContainText('6 items');
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await panel.getByRole('option', { name: new RegExp(`^${name},`) }).click();
			await expect(panel.getByRole('heading')).toHaveText(`Inside ${name}`);
		}
		await expect(panel.getByRole('listbox', { name: 'Contents of Library' })).toBeVisible();
		// The button above the title shows where it goes and is announced in English
		// (update-panel-navigation).
		const up = panel.getByRole('button', { name: 'Up to jomalopez', exact: true });
		await expect(up).toHaveText('jomalopez');
		await expect(panel.getByRole('option', { name: /^Other files, / })).toBeVisible();
		await expect(page.getByText('Click: open · right-click: actions · Space: mark')).toBeVisible();

		const map = page.getByRole('group', { name: 'Folder map' });
		await map.getByRole('button', { name: /^DerivedData,/ }).click({ button: 'right' });
		const menu = page.getByRole('menu', { name: 'Actions for DerivedData' });
		await expect(menu.getByRole('menuitem')).toHaveText([
			/^\s*Mark for deletion\s*Space\s*$/,
			/^\s*Show in Finder\s*$/,
			/^\s*Copy path\s*$/,
			/^\s*Rescan this folder\s*$/
		]);
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-explore-menu.png');

		await menu.getByRole('menuitem', { name: 'Copy path' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Path copied' })).toBeVisible();
		await panel.getByRole('option', { name: /^Containers,/ }).click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Show in Finder' }).click();
		const alert = page.getByRole('alert');
		await expect(alert).toContainText('It’s no longer on the disk');
		await expect(alert).toContainText('“Containers” was moved or deleted after the scan.');
		await expectEnglish(page);
	});

	test('Explorer: marking for deletion (add-deletion-cart)', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${MAC}?scan=instant&lang=en`);
		const panel = page.getByTestId('children-panel');
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await panel.getByRole('option', { name: new RegExp(`^${name},`) }).click();
			await expect(panel.getByRole('heading')).toHaveText(`Inside ${name}`);
		}
		await page.getByRole('checkbox', { name: 'Mark Developer for deletion' }).click();
		await page.getByRole('checkbox', { name: 'Mark Caches for deletion' }).click();
		const cart = page.getByRole('region', { name: 'To delete' });
		await expect(cart.getByTestId('cart-total')).toHaveText(/^108\sGB$/);
		await expect(cart.getByRole('button', { name: 'Remove Caches' })).toBeVisible();
		await expect(cart.getByRole('button', { name: 'Review and delete…' })).toBeEnabled();
		await expect(page.getByTestId('free-after')).toHaveText(
			/→ up to 321\sGB free after deleting what’s marked/
		);
		await expect(panel.getByRole('option', { name: /^Caches, .*, marked$/ })).toBeVisible();
		const map = page.getByRole('group', { name: 'Folder map' });
		await map
			.getByRole('button', { name: /^Library,/ })
			.first()
			.click({ button: 'right' });
		const menu = page.getByRole('menu');
		await expect(
			menu.getByRole('menuitem', { name: 'Mark for deletion. Protected: can’t be deleted' })
		).toBeDisabled();
		await expectEnglish(page);
		await expectNoOverflow(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-explore-cart.png');
	});

	test('Explorer: the deletion dialog (add-deletion-dialog)', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${MAC}?scan=instant&lang=en`);
		const panel = page.getByTestId('children-panel');
		for (const name of ['Users', 'jomalopez', 'Library']) {
			await panel.getByRole('option', { name: new RegExp(`^${name},`) }).click();
			await expect(panel.getByRole('heading')).toHaveText(`Inside ${name}`);
		}
		await page.getByRole('checkbox', { name: 'Mark Developer for deletion' }).click();
		await page.getByRole('checkbox', { name: 'Mark Caches for deletion' }).click();
		await page.getByRole('button', { name: 'Review and delete…' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toHaveAccessibleName(/^Delete 2 items · 108\sGB$/);
		await expect(dialog.getByRole('radio', { name: /Move to Trash/ })).toBeChecked();
		await expect(dialog.getByRole('radio', { name: /Delete permanently/ })).toBeVisible();
		await expectEnglish(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-delete-confirm.png');
		await dialog.getByRole('button', { name: 'Move to Trash' }).click();
		await expect(
			page.getByRole('status').filter({ hasText: /Moved to Trash: 108\sGB/ })
		).toBeVisible();
		await expect(page.getByTestId('legend-trash')).toHaveText(/In Trash\s*108\sGB/);
		await expectEnglish(page);
		// Undoing it (add-undo-delete).
		const undo = page.getByTestId('explore-notice').getByRole('button', { name: 'Undo' });
		await expect(undo).toBeVisible();
		await expectNoOverflow(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-undo-offer.png');
		await undo.click();
		await expect(
			page.getByRole('status').filter({ hasText: /Restored from the Trash: 108\sGB/ })
		).toBeVisible();
		await expect(page.getByTestId('legend-trash')).toHaveText(/In Trash\s*0\sB/);
		await expectEnglish(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-undo-restored.png');
	});

	test('Explorer: a deletion with problems (add-deletion-dialog)', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(
			'/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases&lang=en'
		);
		for (const name of ['Una sola carpeta', 'Sin permiso', 'Boda de Begoña e Íñigo']) {
			await page.getByRole('checkbox', { name: `Mark ${name} for deletion` }).click();
		}
		await page.getByRole('button', { name: 'Review and delete…' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('radio', { name: /Delete permanently/ }).check();
		await dialog.getByRole('button', { name: 'Delete permanently' }).click();
		await expect(dialog).toHaveAccessibleName('Deleted with problems');
		const result = page.getByTestId('delete-result');
		await expect(result.getByRole('alert')).toHaveText(
			/15\.9\sGB freed\. 1 item was partly deleted and 1 item wasn’t deleted\./
		);
		await expect(result).toContainText('Not deleted. No permission. Still in “To delete”.');
		await expect(result).toContainText('In use by another app');
		await expectEnglish(page);
		await expectNoOverflow(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-delete-partial.png');
	});

	test('Explorer: emptying the Trash (add-empty-trash)', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${MAC}?scan=instant&lang=en&trashBefore`);
		await expect(page.getByTestId('legend-trash')).toHaveText(/In Trash\s*6\.8\sGB/);
		await page.getByTestId('empty-trash').click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toHaveAccessibleName('Empty the Trash on Macintosh HD?');
		await expect(dialog.getByTestId('empty-totals')).toHaveText(
			/Moved now with Barrendero\s*0\sB\s*Already in the Trash\s*6\.8\sGB\s*Will be freed\s*6\.8\sGB/
		);
		await expectEnglish(page);
		await expectNoOverflow(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-empty-confirm.png');
		await dialog.getByRole('button', { name: 'Empty Trash' }).click();
		await expect(
			page.getByRole('status').filter({ hasText: /Trash emptied: 6\.8\sGB freed/ })
		).toBeVisible();
		await expect(page.getByTestId('legend-trash')).toHaveText(/In Trash\s*0\sB/);
		await expectEnglish(page);
		await page.mouse.move(0, 0);
		await screenshot(page, 'en-empty-done.png');
	});

	test('Explorer: no scan open', async ({ page }) => {
		await page.goto('/explore/7?lang=en');
		await expect(page.getByRole('heading', { name: 'No scan is open' })).toBeVisible();
		await expect(page.getByText('Go back to Drives and scan a drive.')).toBeVisible();
		await expectEnglish(page);
		await screenshot(page, 'en-explore-none.png');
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

test.describe('Permissions in English (add-permissions-onboarding)', () => {
	test('the Full Disk Access banner', async ({ page }) => {
		await page.goto('/?perm=missing&lang=en');
		const banner = page.getByRole('region', { name: 'Give Barrendero Full Disk Access' });
		await expect(banner).toContainText('Without it, macOS hides part of ~/Library');
		await expect(banner.getByRole('button')).toHaveText(['Open System Settings', 'Not now']);
		await expectEnglish(page);
		await expectNoOverflow(page);
		await screenshot(page, 'en-permissions-banner.png');
	});

	test('the notices of a scan without the permission', async ({ page }) => {
		await page.goto(`${MAC}?scan=no-access&perm=missing&at=62&lang=en`);
		const restricted = page.getByTestId('notice-restricted');
		await expect(restricted).toContainText('193 folders protected by macOS');
		await expect(restricted.getByRole('button', { name: 'Open System Settings' })).toBeVisible();
		await expectEnglish(page);

		await page.goto(`${WINDOWS_C}?drives=windows&perm=missing&at=47&lang=en`);
		await page.getByRole('button', { name: 'Run as administrator' }).click();
		const dialog = page.getByRole('dialog', { name: 'Open Barrendero as administrator?' });
		await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
		await expect(dialog.getByRole('button')).toHaveText(['', 'Cancel', 'Open as administrator']);
		await expectEnglish(page);
		await expectNoOverflow(page);
	});
});

test.describe('Scan notices in the Explorer in English (add-explorer-scan-notices)', () => {
	test('macOS: the access, the notices and the list', async ({ page }) => {
		await page.goto(`${MAC}?scan=no-access&instant&perm=missing&lang=en`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		const access = page.getByTestId('explore-notices-access');
		await expect(access).toHaveText('197 folders not accessible');
		await expect(access).toHaveAccessibleName('197 folders not accessible. Show scan notices');
		await access.click();
		const dialog = page.getByRole('dialog', { name: 'Scan notices' });
		await expect(dialog.getByTestId('explore-notice-restricted')).toContainText('and scan again');
		await expect(dialog.getByRole('button', { name: 'Open System Settings' })).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(2);
		await expectEnglish(page);
		await expectNoOverflow(page);
	});

	test('Windows not elevated: run as administrator, with its own confirmation', async ({
		page
	}) => {
		await page.goto(`${WINDOWS_C}?scan=instant&drives=windows&perm=missing&lang=en`);
		await page.getByTestId('explore-notices-access').click();
		await page.getByRole('button', { name: 'Run as administrator' }).click();
		const confirm = page.getByRole('dialog', { name: /as administrator\?/ });
		await expect(confirm).toContainText('You can open this scan again from Drives');
		await expectEnglish(page);
	});
});

test('the splitter of the Explorer panel in English (add-resizable-panel)', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.goto(`${MAC}?scan=instant&lang=en`);
	await expect(page).toHaveURL(/\/explore\/1$/);
	const splitter = page.getByRole('separator', { name: 'Panel width' });
	await expect(splitter).toHaveAttribute('aria-valuenow', '360');
	await splitter.focus();
	await page.keyboard.press('ArrowLeft');
	await expect(splitter).toHaveAttribute('aria-valuenow', '376');
});

test('Suggestions in English (add-suggestions-screen)', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 1000 });
	await page.goto(`${MAC}?scan=instant&trashBefore&lang=en`);
	await expect(page).toHaveURL(/\/explore\/1$/);
	const access = page.getByTestId('explore-suggestions');
	await expect(access).toHaveText('Suggestions · 98.3 GB');
	await expectEnglish(page);
	await access.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cleanup suggestions');
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		'Development',
		'Caches',
		'Trash'
	]);
	await expect(page.getByRole('checkbox', { name: 'node_modules (3 folders)' })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: 'Xcode archives' })).toHaveAccessibleDescription(
		'Review, ~/Library/Developer/Archives, 3.2 GB'
	);
	await expect(page.getByTestId('suggestions-summary').getByRole('status')).toContainText(
		'4 of 5 suggestions · up to 314 GB free after deleting them and emptying the Trash'
	);
	await expectEnglish(page);
	await expectNoOverflow(page);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot('en-suggestions.png', {
		animations: 'disabled',
		fullPage: true
	});
	await page.getByRole('button', { name: 'Review and delete…' }).click();
	await expect(page.getByRole('dialog')).toHaveAccessibleName('Delete 4 suggestions · 95.1 GB');
	await expect(page.getByRole('dialog')).toContainText('~/Development · 3 folders');
	await expectEnglish(page);
});

test('what the rules left out, in English (add-suggestion-exclusions)', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 1240 });
	await page.goto(
		`${MAC}?scan=no-access&instant&perm=missing&trash=noAccess&suggest=excluded&lang=en`
	);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await page.getByTestId('explore-suggestions').click();
	const caches = page.locator('[data-rule="user-caches"]');
	await expect(caches).toContainText('Not counting 12 folders without permission');
	await expect(page.getByRole('checkbox', { name: 'User caches' })).toHaveAccessibleDescription(
		'Safe, ~/Library/Caches, 29.4 GB. Not counting 12 folders without permission'
	);
	await expect(page.locator('[data-rule="user-logs"]')).toContainText(
		'Couldn’t be read: 1 folder without permission'
	);
	await expect(page.getByTestId('suggestions-summary').getByRole('status')).toContainText(
		'4 of 5 suggestions'
	);
	await expectEnglish(page);
	await expectNoOverflow(page);
	await caches.getByRole('button', { name: 'See the scan notices' }).click();
	await expect(page.getByRole('dialog', { name: 'Scan notices' })).toBeVisible();

	await page.goto(`${WINDOWS_C}?scan=instant&drives=windows&perm=missing&suggest=excluded&lang=en`);
	await page.getByTestId('explore-suggestions').click();
	const update = page.locator('[data-rule="windows-update"]');
	await expect(update).toContainText('Windows Update cache');
	await expect(update).toContainText('Protected: can’t be deleted · 7.2 GB');
	await expect(update).toContainText('Windows deletes them by itself');
	await expectEnglish(page);
	await expectNoOverflow(page);
});

test.describe('Scanning a folder again and the drift in English (add-folder-rescan)', () => {
	test('the dialog, the result and the drift banner', async ({ page }) => {
		await page.goto(`${MAC}?scan=instant&drift=more&rescanDelay=2000&lang=en`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		const drift = page.getByTestId('explore-drift');
		await expect(drift).toContainText('This drive has changed since the scan');
		await expect(drift).toContainText('12.4\u00a0GB more in use');
		await expect(drift.getByRole('button', { name: 'Rescan', exact: true })).toBeVisible();
		await expect(drift.getByRole('button', { name: 'Close' })).toBeVisible();
		const panel = page.getByTestId('children-panel');
		await panel.getByRole('option', { name: /^Users,/ }).click();
		await expect(panel.getByRole('heading')).toHaveText('Inside Users');
		await page.getByTestId('selection-rescan').click();
		const dialog = page.getByRole('dialog', { name: 'Rescanning “Users”' });
		await expect(dialog).toContainText(/files · /);
		await expect(dialog).toBeFocused();
		await expectEnglish(page);
		await expectNoOverflow(page);
		const status = page.getByTestId('explore-notice').getByRole('status');
		await expect(status).toContainText('Folder updated: “Users”', { timeout: 10_000 });
		await expect(status).toContainText(/Before .* · now /);
		await expectEnglish(page);
	});
});

test.describe('switching to English in Settings (add-language-setting)', () => {
	/** Chooses «English» in Settings and closes it, without leaving the screen. */
	async function chooseEnglish(page: Page) {
		await mock(page);
		await page.evaluate(() => window.__barrenderoMock!.openSettings());
		await page
			.getByRole('dialog', { name: 'Ajustes' })
			.getByRole('radio', { name: 'English', exact: true })
			.check();
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
	}

	test('Drives', async ({ page }) => {
		await page.goto('/?lang=es');
		await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();
		await chooseEnglish(page);
		await expect(page.getByRole('article', { name: 'Samsung T7' })).toContainText('360 GB free');
		await expectEnglish(page);
	});

	test('Analizando, without stopping the scan', async ({ page }) => {
		await page.goto(`${MAC}?at=62&lang=es`);
		await expect(page.getByRole('progressbar')).toBeVisible();
		await chooseEnglish(page);
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Scanning');
		await expectEnglish(page);
		await page.evaluate(() => window.__barrenderoMock!.scan.finish());
		await expect(page).toHaveURL(/\/explore\/\d+$/);
		await expectEnglish(page);
	});

	test('Suggestions', async ({ page }) => {
		await page.goto(`${MAC}?scan=instant&lang=es`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		await page.getByTestId('explore-suggestions').click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sugerencias de limpieza');
		await chooseEnglish(page);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cleanup suggestions');
		await expectEnglish(page);
	});
});

test.describe('«What is this?» in English (add-ai-folder-explain)', () => {
	test('the menu, the dialog and Settings, with no Spanish left', async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 1060 });
		await page.goto(`${MAC}?scan=instant&lang=en&aiOn&aiDelay=0`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		const list = page.getByTestId('children-panel').getByRole('listbox');
		await list.getByRole('option', { name: /^Users,/ }).click();
		await list.getByRole('option', { name: /^jomalopez,/ }).click({ button: 'right' });
		await page
			.getByTestId('context-menu')
			.getByRole('menuitem', { name: /^What is this\?/ })
			.click();
		const dialog = page.getByRole('dialog', { name: 'What is “jomalopez”?' });
		const report = dialog.getByTestId('ai-report');
		await expect(report).toContainText('To save space');
		await expect(report).toContainText('Empty its contents');
		await expect(report).toContainText('This is your home folder');
		await expect(report).toContainText('Claude Opus 5.5 · just now');
		for (const word of ['Para ahorrar', 'Vaciar', 'Revisar', 'Seguro', 'Protegida', 'ahora']) {
			await expect(dialog).not.toContainText(word);
		}
		await expect(page).toHaveScreenshot('ai-report-en.png', { animations: 'disabled' });
	});
});

test.describe('«Claude’s suggestions» in English (add-ai-drive-analysis)', () => {
	test('the section, its cards, the summary and the confirmation, with no Spanish left', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 1740 });
		await page.goto(`${MAC}?scan=instant&lang=en&aiOn&aiDelay=0`);
		await expect(page).toHaveURL(/\/explore\/1$/);
		await page.getByTestId('explore-suggestions').click();
		const section = page.getByTestId('suggestions-claude');
		await expect(section.getByRole('heading', { level: 2 })).toHaveText('Claude’s suggestions');
		await section.getByRole('button', { name: 'Analyze the drive with Claude' }).click();
		await expect(section.getByTestId('claude-report')).toContainText(
			'Macintosh HD has 776 GB in use'
		);
		await expect(section).toContainText('Claude Opus 5.5 · just now');
		await expect(section).toContainText('Protected: can’t be deleted');
		await expect(section).toContainText('Move to another drive');
		await expect(section.getByTestId('claude-dropped')).toHaveText(
			'2 recommendations were left out: 1 already suggested by the rules and 1 not in the scan.'
		);
		await page.getByRole('checkbox', { name: 'Instaladores', exact: true }).check();
		const status = page.getByTestId('suggestions-summary').getByRole('status');
		await expect(status).toContainText('Includes 1 Claude suggestion');
		for (const word of ['Borrar', 'Revisar', 'Seguro', 'Protegida', 'Incluye', 'Analizar']) {
			await expect(section).not.toContainText(word);
		}
		await page.evaluate(() => document.fonts.ready);
		await page.mouse.move(0, 0);
		await expect(page).toHaveScreenshot('claude-suggestions-en.png', {
			animations: 'disabled',
			fullPage: true
		});
	});
});
