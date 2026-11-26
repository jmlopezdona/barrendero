import { expect, test, type Page } from '@playwright/test';

// The deletion cart (add-deletion-cart) against the production build with the simulated backend:
// marking with the checkbox, the context menu and Espacio, what cannot be marked, the striped
// blocks, the drive bar and the «Para borrar» bar. Nothing is ever deleted. References:
// docs/design-hifi/03.33–03.41, at the size of the canvas boards (1440 × 1060).

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const icicle = (page: Page) => page.getByRole('group', { name: 'Mapa de carpetas' });
const block = (page: Page, name: string) =>
	icicle(page).getByRole('button', { name: new RegExp(`^${escape(name)},`) });
const list = (page: Page) => page.getByRole('listbox', { name: /^Contenido de / });
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
const checkbox = (page: Page, name: string) =>
	page.getByRole('checkbox', { name: `Marcar ${name} para borrar` });
const cart = (page: Page) => page.getByRole('region', { name: 'Para borrar' });
const chips = (page: Page) =>
	cart(page).getByRole('list', { name: 'Marcadas para borrar' }).locator('[data-chip]');
const menu = (page: Page) => page.getByTestId('context-menu');
const announcer = (page: Page) => page.getByTestId('cart-announcer');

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

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('without marks: the bar with how to mark, protected checkboxes disabled (03.33)', async ({
	page
}) => {
	await open(page, MAC);
	await expect(cart(page).getByTestId('cart-empty')).toContainText(
		'Marca carpetas o ficheros grandes (casilla, clic derecho o Espacio)'
	);
	await expect(cart(page).getByTestId('cart-total')).toHaveText(/^0\sB$/);
	await expect(cart(page).getByRole('button', { name: 'Revisar y borrar…' })).toBeDisabled();
	for (const name of ['Users', 'Applications', 'System', 'Library', 'private']) {
		await expect(checkbox(page, name)).toBeDisabled();
	}
	await expect(page.getByTestId('explore-space')).toContainText(/Marcado\s*0\sB/);
	await expect(page.getByTestId('free-after')).toHaveCount(0);
	await expect(
		page.getByText('Clic: entrar · clic derecho: acciones · Espacio: marcar')
	).toBeVisible();
	await screenshot(page, 'cart-empty.png');
});

test('the checkbox marks without entering; the bar, the stripes and the drive bar (03.34)', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	const [listBefore, barBefore] = await Promise.all([
		list(page).boundingBox(),
		cart(page).boundingBox()
	]);
	await checkbox(page, 'Developer').click();
	// The list and the bar keep their size: the bar is always there.
	const [listAfter, barAfter] = await Promise.all([
		list(page).boundingBox(),
		cart(page).boundingBox()
	]);
	expect(listAfter!.height).toBe(listBefore!.height);
	expect(barAfter!.height).toBe(barBefore!.height);
	// It did not enter the folder.
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	await checkbox(page, 'Caches').click();
	await expect(checkbox(page, 'Developer')).toBeChecked();
	await expect(row(page, 'Caches')).toHaveAccessibleName(/, marcada$/);
	await expect(row(page, 'Developer').locator('.text')).toHaveCSS(
		'text-decoration-line',
		'line-through'
	);
	// «Otros ficheros» has no checkbox.
	await expect(
		page.locator('[data-row]', { hasText: 'Otros ficheros' }).getByRole('checkbox')
	).toHaveCount(0);
	await expect(cart(page).getByTestId('cart-total')).toHaveText(/^108\sGB$/);
	await expect(chips(page)).toHaveText([/^Developer · 78,7\sGB/, /^Caches · 29,4\sGB/]);
	// Enabled with something marked since add-deletion-dialog.
	await expect(cart(page).getByRole('button', { name: 'Revisar y borrar…' })).toBeEnabled();
	await expect(page.getByTestId('free-after')).toHaveText(
		/→ hasta 321\sGB libres al borrar lo marcado/
	);
	await expect(page.getByTestId('explore-space').getByRole('img')).toHaveAttribute(
		'aria-label',
		/^En uso 674\sGB, marcado 108\sGB, libre 212\sGB de 995\sGB$/
	);
	await expect(block(page, 'DerivedData')).toHaveAccessibleName(/, marcada$/);
	await expect(block(page, 'Application Support')).not.toHaveAccessibleName(/marcada/);
	await expect(announcer(page)).toHaveText(/^Caches marcada para borrar\. Total: 108\sGB$/);
	// No page scroll with the bar.
	const scrolls = await page.evaluate(
		() => document.documentElement.scrollHeight > window.innerHeight
	);
	expect(scrolls).toBe(false);
	await screenshot(page, 'cart-marked.png');
});

test('the menu marks a block and shows «Espacio»; then unmarks it (03.35)', async ({ page }) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await checkbox(page, 'Caches').click();
	await block(page, 'DerivedData').click({ button: 'right' });
	const mark = menu(page).getByRole('menuitem', { name: 'Marcar para borrar' });
	await expect(mark).toBeEnabled();
	await expect(mark).toContainText('Espacio');
	await screenshot(page, 'cart-menu.png');
	await mark.click();
	await expect(menu(page)).toHaveCount(0);
	await expect(chips(page)).toHaveCount(2);
	await block(page, 'DerivedData').click({ button: 'right' });
	await menu(page).getByRole('menuitem', { name: 'Quitar de «Para borrar»' }).click();
	await expect(chips(page)).toHaveText([/^Caches/]);
});

test('a protected folder cannot be marked: menu with the reason, checkbox, Espacio (03.36)', async ({
	page
}) => {
	await open(page, MAC);
	await block(page, 'System').click({ button: 'right' });
	await expect(
		menu(page).getByRole('menuitem', { name: 'Marcar para borrar. Protegida: no se puede borrar' })
	).toBeDisabled();
	await expect(menu(page).getByRole('menuitem', { name: 'Mostrar en Finder' })).toBeFocused();
	await screenshot(page, 'cart-protected-menu.png');
	await page.keyboard.press('Escape');
	await block(page, 'System').focus();
	await page.keyboard.press('Space');
	await expect(announcer(page)).toHaveText('Protegida: no se puede borrar');
	await expect(chips(page)).toHaveCount(0);
	await checkbox(page, 'System').click({ force: true });
	await expect(chips(page)).toHaveCount(0);
});

test('marking a folder takes its marked descendants; inside it nothing marks alone (03.37)', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library', 'Developer');
	await checkbox(page, 'DerivedData').click();
	await expect(chips(page)).toHaveText([/^DerivedData/]);
	await page.getByRole('button', { name: 'Subir a Library' }).click();
	await expect(list(page)).toHaveAccessibleName('Contenido de Library');
	await checkbox(page, 'Developer').click();
	await expect(chips(page)).toHaveText([/^Developer · 78,7\sGB/]);
	await expect(cart(page).getByTestId('cart-total')).toHaveText(/^78,7\sGB$/);
	await enter(page, 'Developer');
	for (const name of ['DerivedData', 'CoreSimulator']) {
		await expect(checkbox(page, name)).toBeChecked();
		await expect(checkbox(page, name)).toBeDisabled();
	}
	await row(page, 'CoreSimulator').focus();
	await page.keyboard.press('Space');
	await expect(announcer(page)).toHaveText('Ya incluida en una carpeta marcada');
	await expect(chips(page)).toHaveCount(1);
	await block(page, 'DerivedData').click({ button: 'right' });
	await expect(
		menu(page).getByRole('menuitem', {
			name: 'Marcar para borrar. Ya incluida en una carpeta marcada'
		})
	).toBeDisabled();
	await page.keyboard.press('Escape');
	await page.mouse.move(0, 0);
	await row(page, 'DerivedData').click();
	await screenshot(page, 'cart-inside.png');
});

test('Espacio marks once in the icicle and in the list; focus and scroll stay', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await block(page, 'Containers').focus();
	await page.keyboard.press('Space');
	await expect(chips(page)).toHaveText([/^Containers/]);
	await expect(block(page, 'Containers')).toBeFocused();
	await row(page, 'Caches').focus();
	await page.keyboard.press('Space');
	await expect(chips(page)).toHaveText([/^Containers/, /^Caches/]);
	await expect(row(page, 'Caches')).toBeFocused();
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
	await page.keyboard.press('Space');
	await expect(chips(page)).toHaveText([/^Containers/]);
	await expect(announcer(page)).toHaveText(/^Caches quitada de «Para borrar»/);
	// The loose files say why.
	await page.locator('[data-row]', { hasText: 'Otros ficheros' }).getByRole('option').focus();
	await page.keyboard.press('Space');
	await expect(announcer(page)).toHaveText('Ficheros sueltos: no se pueden marcar en bloque');
});

test('removing chips updates everything; the bar stays, empty, after the last one', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	await checkbox(page, 'Developer').click();
	await checkbox(page, 'Caches').click();
	const listBox = await list(page).boundingBox();
	await cart(page).getByRole('button', { name: 'Quitar Developer' }).click();
	await expect(checkbox(page, 'Developer')).not.toBeChecked();
	await expect(block(page, 'Developer')).not.toHaveAccessibleName(/marcada/);
	await expect(cart(page).getByTestId('cart-total')).toHaveText(/^29,4\sGB$/);
	await expect(cart(page).getByRole('button', { name: 'Quitar Caches' })).toBeFocused();
	await cart(page).getByRole('button', { name: 'Quitar Caches' }).click();
	await expect(cart(page).getByTestId('cart-empty')).toBeVisible();
	await expect(chips(page)).toHaveCount(0);
	await expect(page.getByTestId('free-after')).toHaveCount(0);
	await expect(page.getByTestId('explore-space')).toContainText(/Marcado\s*0\sB/);
	// The list keeps (or recovers) its height.
	const after = await list(page).boundingBox();
	expect(after!.height).toBeGreaterThanOrEqual(listBox!.height - 1);
});

test('many marks: «+N» unfolds the bar and «Ver menos» folds it (03.40, 03.41)', async ({
	page
}) => {
	await open(page, MAC);
	const mark = async (...names: string[]) => {
		for (const name of names) await checkbox(page, name).click();
	};
	await enter(page, 'Users', 'jomalopez', 'Library');
	await mark('Containers', 'Caches');
	await enter(page, 'Application Support');
	await mark('Docker', 'Google', 'Slack');
	await crumbsTo(page, 'jomalopez');
	await enter(page, 'Development', 'work');
	await mark('monorepo-api', 'mobile-app', 'datasets');
	await crumbsTo(page, 'Development');
	await enter(page, 'personal');
	await mark('ml-experiments', 'web-portfolio', 'archivo-2022', 'utils');
	await expect(chips(page)).not.toHaveCount(12);
	const more = cart(page).getByRole('button', { name: /^Ver las \d+ restantes$/ });
	const shown = await chips(page).count();
	await expect(more).toHaveText(`+${12 - shown}`);
	await screenshot(page, 'cart-many.png');
	await more.click();
	await expect(chips(page)).toHaveCount(12);
	await screenshot(page, 'cart-many-open.png');
	await cart(page).getByRole('button', { name: 'Ver menos' }).click();
	await expect(chips(page)).toHaveCount(shown);
});

async function crumbsTo(page: Page, name: string) {
	await page.getByRole('navigation', { name: 'Ruta' }).getByRole('button', { name }).click();
	await expect(list(page)).toHaveAccessibleName(`Contenido de ${name}`);
}

test('Windows 11: marking in AppData\\Local; protected rows and pagefile.sys (03.38)', async ({
	page
}) => {
	await open(page, WINDOWS_C);
	await expect(checkbox(page, 'pagefile.sys')).toBeDisabled();
	await expect(checkbox(page, 'Windows')).toBeDisabled();
	await enter(page, 'Users', 'jomalopez', 'AppData', 'Local');
	await checkbox(page, 'Temp').click();
	await checkbox(page, 'Docker').click();
	await expect(chips(page)).toHaveText([/^Temp/, /^Docker/]);
	await screenshot(page, 'cart-windows.png');
});

test('Windows 11: Mayús+F10 on a protected row shows the reason (03.39)', async ({ page }) => {
	await open(page, WINDOWS_C);
	await enter(page, 'Users', 'jomalopez');
	await row(page, 'AppData').focus();
	await page.keyboard.press('Shift+F10');
	await expect(
		menu(page).getByRole('menuitem', { name: 'Marcar para borrar. Protegida: no se puede borrar' })
	).toBeDisabled();
	await expect(
		menu(page).getByRole('menuitem', { name: 'Mostrar en el Explorador' })
	).toBeFocused();
	await screenshot(page, 'cart-row-menu-windows.png');
});

test('marking never deletes: the tree is the same after marking and unmarking', async ({
	page
}) => {
	await open(page, MAC);
	await enter(page, 'Users', 'jomalopez', 'Library');
	const before = await list(page).getByRole('option').allTextContents();
	await checkbox(page, 'Developer').click();
	await block(page, 'Containers').click({ button: 'right' });
	await menu(page).getByRole('menuitem', { name: 'Marcar para borrar' }).click();
	// «Revisar y borrar…» only opens the confirmation (add-deletion-dialog); cancelling it deletes
	// nothing.
	await cart(page).getByRole('button', { name: 'Revisar y borrar…' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
	await cart(page).getByRole('button', { name: 'Quitar Developer' }).click();
	await cart(page).getByRole('button', { name: 'Quitar Containers' }).click();
	await crumbsTo(page, 'jomalopez');
	await enter(page, 'Library');
	expect(await list(page).getByRole('option').allTextContents()).toEqual(before);
	await expect(page.getByTestId('selection-card')).toContainText(/201\sGB/);
	// And the simulated backend was never asked to delete anything (add-folder-deletion).
	const actions = await page.evaluate(() => window.__barrenderoMockActions ?? []);
	expect(actions.filter((a) => a.action === 'delete')).toEqual([]);
});
