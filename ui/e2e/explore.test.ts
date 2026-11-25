import { expect, test, type Page } from '@playwright/test';

// Explorer (add-icicle-explorer, D5) against the production build with the simulated backend.
// It is opened through a scan that finishes at once (`?scan=instant`); `&tree=` picks the tree,
// `&drives=` the drive list and `&load=` delays the tree to see the loading state. References:
// docs/design-hifi/03.9–03.18, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant';
const EDGE = '/scan/%2FVolumes%2FCasos%20extremos?scan=instant&drives=edge-cases&tree=edge-cases';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

const block = (page: Page, name: string | RegExp) =>
	page.getByRole('group', { name: 'Mapa de carpetas' }).getByRole('button', {
		name: typeof name === 'string' ? new RegExp(`^${escape(name)},`) : name
	});
const card = (page: Page) => page.getByTestId('selection-card');
const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Ruta' });

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(card(page)).toBeVisible();
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('normal: header, drive space, icicle, legend and the root selected (03.9)', async ({
	page
}) => {
	await open(page, MAC);
	await expect(page.getByRole('heading', { name: 'Macintosh HD', level: 1 })).toBeVisible();
	await expect(page.getByTestId('explore-meta')).toHaveText(
		/^Analizado hace un momento · 2,1\sM ficheros$/
	);
	await expect(page.getByText('Análisis parcial')).toHaveCount(0);
	const space = page.getByTestId('explore-space');
	await expect(space).toContainText(/212\sGB\s*libres de 995\sGB/);
	await expect(space.getByRole('img')).toHaveAttribute(
		'aria-label',
		/^En uso 782\sGB, libre 212\sGB de 995\sGB$/
	);
	await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD']);
	await expect(card(page)).toContainText('Macintosh HD');
	await expect(card(page)).toContainText(/78,1\s% del disco · Sistema/);
	await expect(
		page.getByRole('list', { name: 'Tipos de contenido' }).getByRole('listitem')
	).toHaveText([
		'Sistema',
		'Documentos',
		'Cachés',
		'Desarrollo',
		'Multimedia',
		'Aplicaciones',
		'Fichero ≥ 1 GB'
	]);
	await expect(block(page, 'Macintosh HD')).toHaveAttribute('aria-current', 'true');
	await screenshot(page, 'explore-normal.png');
});

test('a click enters a folder, the top row and the breadcrumbs go up', async ({ page }) => {
	await open(page, MAC);
	await block(page, 'Users').click();
	await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD', 'Users']);
	await expect(block(page, /^Users, 530\sGB\. Subir un nivel$/)).toBeVisible();
	await expect(card(page)).toContainText('/Users');
	await expect(page.getByTestId('icicle-announcer')).toHaveText('Mostrando Users');

	await block(page, 'jomalopez').click();
	await block(page, 'Downloads').click();
	await expect(crumbs(page).getByRole('button')).toHaveText([
		'Macintosh HD',
		'Users',
		'jomalopez',
		'Downloads'
	]);
	await crumbs(page).getByRole('button', { name: 'Users' }).click();
	await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD', 'Users']);
	await block(page, /Subir un nivel$/).click();
	await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD']);
	await expect(card(page)).toContainText('Macintosh HD');
});

test('a large file is only selected; loose files are named (03.7)', async ({ page }) => {
	await open(page, MAC);
	for (const name of ['Users', 'jomalopez', 'Downloads']) await block(page, name).click();
	await block(page, /^Fichero entrevista-completa\.mov,/).click();
	await expect(crumbs(page).getByRole('button').last()).toHaveText('Downloads');
	await expect(card(page)).toContainText('entrevista-completa.mov');
	await expect(card(page)).toContainText('Fichero');
	await expect(card(page)).toContainText('/Users/jomalopez/Downloads/entrevista-completa.mov');
	await expect(card(page)).toContainText(/1,2\s% del disco · Multimedia/);
	await expect(block(page, /^Otros ficheros, 300\sMB$/)).toHaveCount(1);
	await screenshot(page, 'explore-files.png');
});

test('keyboard: one Tab stop, arrows, Enter and Backspace', async ({ page }) => {
	await open(page, MAC);
	const icicle = page.getByRole('group', { name: 'Mapa de carpetas' });
	await block(page, 'Macintosh HD').focus();
	await expect(icicle.locator('button[tabindex="0"]')).toHaveCount(1);
	await page.keyboard.press('ArrowDown');
	await expect(block(page, 'Users')).toBeFocused();
	await expect(card(page)).toContainText('/Users');
	await page.keyboard.press('ArrowRight');
	await expect(block(page, 'Applications')).toBeFocused();
	await expect(block(page, 'Applications')).toHaveAttribute('aria-current', 'true');
	await page.keyboard.press('Enter');
	await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD', 'Applications']);
	await expect(block(page, /Subir un nivel$/)).toBeFocused();
	await page.keyboard.press('Backspace');
	await expect(crumbs(page).getByRole('button')).toHaveText(['Macintosh HD']);
	await expect(block(page, 'Macintosh HD')).toBeFocused();
	// Tab leaves the icicle at once, whatever its number of blocks.
	await page.keyboard.press('Tab');
	await expect(icicle.locator(':focus')).toHaveCount(0);
});

test('tooltip under a block without a label, mirrored at the edge; Esc hides it (03.14)', async ({
	page
}) => {
	await open(page, MAC);
	const priv = block(page, 'private');
	const box = (await priv.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const tip = page.getByTestId('icicle-tooltip');
	await expect(tip).toBeVisible();
	await expect(tip).toContainText('private');
	await expect(tip).toContainText('/private');
	await expect(tip).toHaveAttribute('data-side-x', 'left');
	const tipBox = (await tip.boundingBox())!;
	expect(tipBox.y).toBeGreaterThanOrEqual(box.y + box.height);
	await page.evaluate(() => document.fonts.ready);
	await expect(page).toHaveScreenshot('explore-tooltip.png', { animations: 'disabled' });
	await page.keyboard.press('Escape');
	await expect(tip).toHaveCount(0);
});

test('long names, emoji and a folder without permission (03.10)', async ({ page }) => {
	await open(page, EDGE);
	await expect(page.getByRole('heading', { name: 'Casos extremos', level: 1 })).toBeVisible();
	await block(page, /^Carpeta con un nombre larguísimo/).click();
	await expect(card(page)).toContainText('/Volumes/Casos extremos/Carpeta con un nombre');
	const longCrumb = crumbs(page).getByRole('button').last();
	await expect(longCrumb).toHaveAttribute(
		'title',
		/^Carpeta con un nombre larguísimo.*larguísimo$/
	);
	expect((await longCrumb.boundingBox())!.width).toBeLessThanOrEqual(320);
	expect((await longCrumb.boundingBox())!.height).toBeLessThan(40);
	await crumbs(page).getByRole('button', { name: 'Casos extremos' }).click();
	// ↓ from the focus selects its first child, the long one, without entering it.
	await block(page, /^Casos extremos,/).focus();
	await page.keyboard.press('ArrowDown');
	await expect(card(page)).toContainText('Carpeta con un nombre larguísimo');
	await expect(block(page, /^Sin permiso, 1,5\sGB, sin permiso de lectura$/)).toHaveCount(1);
	await screenshot(page, 'explore-long-names.png');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

test('deep focus: 13 levels in the breadcrumbs, nothing overflows (03.11)', async ({ page }) => {
	await open(page, EDGE);
	for (const name of ['Profundo', 'nivel-3', 'nivel-6', 'nivel-9', 'nivel-11']) {
		await block(page, name).click();
	}
	await expect(crumbs(page).getByRole('button')).toHaveCount(13);
	await expect(card(page)).toContainText('/Volumes/Casos extremos/Profundo/nivel-1/');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
	await screenshot(page, 'explore-deep.png');
});

test('one child fills the row; 2,000 small children leave only the focus (03.12, 03.13)', async ({
	page
}) => {
	await open(page, EDGE);
	await block(page, 'Una sola carpeta').click();
	const focus = (await block(page, /^Una sola carpeta,.*Subir un nivel$/).boundingBox())!;
	const only = (await block(page, 'única hija').boundingBox())!;
	expect(Math.abs(only.width - focus.width)).toBeLessThan(1);
	await screenshot(page, 'explore-one-child.png');

	await crumbs(page).getByRole('button', { name: 'Casos extremos' }).click();
	await block(page, 'Miles de carpetas').click();
	await expect(
		page.getByRole('group', { name: 'Mapa de carpetas' }).getByRole('button')
	).toHaveCount(1);
	await screenshot(page, 'explore-thousands.png');
});

test('loading: the shape of the screen while the tree arrives (03.15)', async ({ page }) => {
	await page.goto(`${MAC}&load=60000`);
	await expect(page).toHaveURL(/\/explore\/1$/);
	const loading = page.getByTestId('explore-loading');
	await expect(loading).toHaveAttribute('aria-busy', 'true');
	await expect(loading).toHaveAttribute('aria-label', 'Cargando el análisis');
	await screenshot(page, 'explore-loading.png');
});

test('partial scan: badge in the header (03.16)', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/scan/%2F?at=62');
	await expect(page.getByTestId('scan-percent')).toHaveText('62 %');
	await page.getByRole('button', { name: 'Explorar resultados parciales' }).click();
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(page.getByText('Análisis parcial')).toBeVisible();
	await expect(page.getByTestId('explore-meta')).toHaveText(/1,3\sM ficheros$/);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await screenshot(page, 'explore-partial.png');
});

test('no scan open after a reload, and back to Drives (03.17)', async ({ page }) => {
	await open(page, MAC);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'No hay ningún análisis abierto' })).toBeVisible();
	await screenshot(page, 'explore-none.png');
	await page.getByRole('button', { name: 'Volver a Unidades' }).last().click();
	await expect(page).toHaveURL(/\/$/);
});

test('Windows 11: C: named as the drive, paths with backslashes (03.18)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await expect(page.getByRole('heading', { name: 'Windows (C:)', level: 1 })).toBeVisible();
	await expect(card(page)).toContainText('C:\\');
	await block(page, 'Users').click();
	await block(page, 'jomalopez').click();
	await block(page, 'AppData').click();
	await expect(card(page)).toContainText('C:\\Users\\jomalopez\\AppData');
	await crumbs(page).getByRole('button', { name: 'Windows (C:)' }).click();
	await screenshot(page, 'explore-windows.png');
});

test('a drive that is no longer listed: named by its path, without the space bar', async ({
	page
}) => {
	await open(page, `${MAC}&tree=edge-cases`);
	await expect(
		page.getByRole('heading', { name: '/Volumes/Casos extremos', level: 1 })
	).toBeVisible();
	await expect(page.getByTestId('explore-space')).toHaveCount(0);
	await expect(card(page)).not.toContainText('del disco');
});

test('«Reanalizar» scans the same drive again; the app button goes back to Drives', async ({
	page
}) => {
	await open(page, MAC);
	await page.getByRole('button', { name: 'Reanalizar' }).click();
	// The simulated backend keeps `?scan=instant`: the new scan ends at once and opens its Explorer.
	await expect(page).toHaveURL(/\/explore\/2$/);
	await expect(card(page)).toContainText('Macintosh HD');

	await open(page, MAC);
	await page.getByRole('button', { name: 'Volver a Unidades' }).click();
	await expect(page).toHaveURL(/\/$/);
});

test('the move between views is animated, and not with reduced motion', async ({ page }) => {
	await page.addInitScript(() => {
		(
			window as unknown as { __barrenderoIcicleStats: { frames: number[]; navigations: number[] } }
		).__barrenderoIcicleStats = { frames: [], navigations: [] };
	});
	const frames = () =>
		page.evaluate(
			() =>
				(window as unknown as { __barrenderoIcicleStats: { frames: number[] } })
					.__barrenderoIcicleStats.frames.length
		);
	await open(page, MAC);
	// With the keyboard: a pointer over the icicle redraws it on every move.
	await block(page, 'Macintosh HD').focus();
	await page.keyboard.press('ArrowDown');
	let before = await frames();
	await page.keyboard.press('Enter');
	await expect(crumbs(page).getByRole('button')).toHaveCount(2);
	await page.waitForTimeout(600);
	expect((await frames()) - before).toBeLessThanOrEqual(3);

	await page.emulateMedia({ reducedMotion: 'no-preference' });
	before = await frames();
	await page.keyboard.press('Backspace');
	await page.waitForTimeout(600);
	expect((await frames()) - before).toBeGreaterThan(10);
});
