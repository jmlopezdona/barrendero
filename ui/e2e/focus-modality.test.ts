import { expect, test, type Locator, type Page } from '@playwright/test';

// After a click, the focus the app moves by itself is not painted; any key brings the ring back
// (improve-dialog-close-and-focus, D7, lib/focus/modality.ts). Chromium already hides the ring of
// a button focused from code after a click, but WebKit (the macOS app) paints it: a synthetic
// `pointerdown` stands for that click while an element keeps its keyboard focus.

const MAC = '/scan/%2F?scan=instant';

const panel = (page: Page) => page.getByTestId('children-panel');
const list = (page: Page) => panel(page).getByRole('listbox');
const block = (page: Page, name: string) =>
	page
		.getByRole('group', { name: 'Mapa de carpetas' })
		.getByRole('button', { name: new RegExp(`^${name},`) });
const menu = (page: Page) => page.getByTestId('context-menu');
const access = (page: Page) => page.getByTestId('explore-suggestions');
const reanalyze = (page: Page) => page.getByRole('button', { name: 'Reanalizar', exact: true });

async function open(page: Page) {
	await page.goto(MAC);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(panel(page)).toBeVisible();
}

const pointer = (page: Page) =>
	page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown')));

async function painted(locator: Locator, yes: boolean) {
	await expect(locator).toHaveCSS('outline-style', yes ? 'solid' : 'none');
}

test('a pointer press hides the ring of the focused element; a key brings it back', async ({
	page
}) => {
	await open(page);
	await reanalyze(page).focus();
	await page.keyboard.press('Shift+Tab');
	await expect(access(page)).toBeFocused();
	await painted(access(page), true);
	await pointer(page);
	await expect(page.locator('html')).toHaveAttribute('data-input', 'pointer');
	await expect(access(page)).toBeFocused();
	await painted(access(page), false);
	await page.keyboard.press('Tab');
	await expect(reanalyze(page)).toBeFocused();
	await painted(reanalyze(page), true);
});

test('back from Suggestions with clicks: «Sugerencias» has the focus, without the ring', async ({
	page
}) => {
	await open(page);
	await access(page).click();
	await expect(page).toHaveURL(/\?view=suggestions$/);
	await page.getByRole('button', { name: 'Volver al explorador' }).click();
	await expect(access(page)).toBeFocused();
	await painted(access(page), false);
	// The keyboard paints it again.
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(access(page)).toBeFocused();
	await painted(access(page), true);
});

test('a row focused from the keyboard loses its highlight after a click elsewhere', async ({
	page
}) => {
	await open(page);
	await list(page).locator('[tabindex="0"]').focus();
	await page.keyboard.press('Home');
	const focused = list(page).locator('[tabindex="0"]').locator('xpath=..');
	await expect(focused).not.toHaveCSS('box-shadow', 'none');
	await pointer(page);
	await expect(focused).toHaveCSS('box-shadow', 'none');
});

test('the context menu: a right click does not highlight the first item, Shift+F10 does', async ({
	page
}) => {
	await open(page);
	await block(page, 'Users').click({ button: 'right' });
	// The menu focuses its first enabled item, with no highlight after the click.
	const first = menu(page).locator('[role="menuitem"]:focus');
	await expect(first).toHaveCount(1);
	await expect(first).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	await painted(first, false);
	await page.keyboard.press('Escape');
	await expect(menu(page)).toHaveCount(0);
	// The same menu from the keyboard: the focused item (the first one enabled) is highlighted.
	await page.mouse.move(0, 0);
	await page.keyboard.press('Shift+F10');
	const focused = menu(page).locator('[role="menuitem"]:focus');
	await expect(focused).toHaveCount(1);
	await expect(focused).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});
