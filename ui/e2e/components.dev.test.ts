import { expect, test, type Locator, type Page } from '@playwright/test';

// Base components in the catalog against `vite dev` (add-base-components, D7). The catalog shows
// every component with its variants and writes the actions they report to «Última acción».

const lastAction = (page: Page) => page.getByTestId('action-log');

async function open(page: Page) {
	await page.goto('/catalog');
	await expect(page.getByRole('heading', { name: 'Componentes', exact: true })).toBeVisible();
}

test.beforeEach(async ({ page }) => open(page));

test.describe('Button', () => {
	test('runs its action with a click, Enter and Space', async ({ page }) => {
		const button = page.getByRole('button', { name: 'Secundario' });
		await button.click();
		await expect(lastAction(page)).toHaveText('Secundario');
		await page.getByRole('button', { name: 'Primario' }).focus();
		await page.keyboard.press('Enter');
		await expect(lastAction(page)).toHaveText('Primario');
		await button.focus();
		await page.keyboard.press('Space');
		await expect(lastAction(page)).toHaveText('Secundario');
	});

	test('a disabled button does nothing', async ({ page }) => {
		const disabled = page.getByRole('button', { name: 'Deshabilitado' });
		await expect(disabled).toBeDisabled();
		await disabled.click({ force: true });
		await expect(lastAction(page)).toHaveText('—');
	});

	test('a loading button is busy, keeps its width and does nothing', async ({ page }) => {
		const loading = page.getByRole('button', { name: 'Cargando' });
		await expect(loading).toHaveAttribute('aria-busy', 'true');
		await expect(loading).toHaveAttribute('aria-disabled', 'true');
		const box = await loading.boundingBox();
		expect(box!.width).toBeGreaterThan(100);
		// aria-disabled: Playwright would wait for it to be enabled, so the click is forced.
		await loading.click({ force: true });
		await loading.focus();
		await page.keyboard.press('Enter');
		await expect(lastAction(page)).toHaveText('—');
	});

	test('icon buttons have an accessible name and a hidden icon', async ({ page }) => {
		const close = page.getByRole('button', { name: 'Cerrar', exact: true });
		await expect(close).toBeVisible();
		await expect(close.locator(':scope > [aria-hidden="true"]')).toHaveCount(1);
		await expect(page.getByRole('button', { name: 'Abrir carpeta' })).toBeVisible();
	});

	test('the neutral secondary has its own fill and border in both themes (improve-dialog-close-and-focus)', async ({
		page
	}) => {
		const secondary = page.getByRole('button', { name: 'Secundario', exact: true });
		const outline = page.getByRole('button', { name: 'Abrir carpeta' });
		// A toned secondary sits on a coloured surface and keeps it (no fill of its own).
		const toned = page.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).first();
		const looks = async (fill: string, border: string) => {
			await expect(secondary).toHaveCSS('background-color', fill);
			await expect(secondary).toHaveCSS('border-top-color', border);
			await expect(outline).toHaveCSS('background-color', fill);
			await expect(outline).toHaveCSS('border-top-color', border);
			await expect(toned).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		};
		// Dark: button.secondary-surface gray.750, button.secondary-border gray.560.
		await looks('rgb(46, 51, 60)', 'rgb(90, 96, 107)');
		await page.getByRole('radio', { name: 'Claro' }).check();
		// Light: gray.80 and gray.250, a grey fill on the white bg.surface.
		await looks('rgb(223, 226, 231)', 'rgb(173, 179, 187)');
	});

	test('a button with an icon: hidden icon before the text, cut when narrow (update-panel-navigation)', async ({
		page
	}) => {
		const up = page.getByRole('button', { name: 'Subir a Users', exact: true });
		await expect(up).toHaveText('Users');
		const icon = up.locator('.bz-icon');
		await expect(icon).toHaveCount(1);
		await expect(icon).toHaveAttribute('aria-hidden', 'true');
		const [iconBox, textBox] = await Promise.all([
			icon.boundingBox(),
			up.locator('.text').boundingBox()
		]);
		expect(iconBox!.x + iconBox!.width).toBeLessThanOrEqual(textBox!.x);
		await up.click();
		await expect(lastAction(page)).toHaveText('Subir a Users');

		const long = page.getByTestId('icon-button-long');
		const longButton = long.getByRole('button');
		await expect(longButton.locator('.text')).toHaveCSS('text-overflow', 'ellipsis');
		const [box, button] = await Promise.all([long.boundingBox(), longButton.boundingBox()]);
		expect(button!.x + button!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
		await expect(page.getByTestId('icon-buttons')).toHaveScreenshot('icon-buttons.png', {
			animations: 'disabled'
		});
	});
});

test('every interactive component shows the 2 px focus ring', async ({ page }) => {
	const names = ['Primario', 'Abrir carpeta', 'Quitar Caches', 'Users'];
	for (const name of names) {
		await page.getByRole('button', { name, exact: true }).focus();
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Tab');
		const outline = await page.evaluate(() => {
			const s = getComputedStyle(document.activeElement!);
			return [s.outlineStyle, s.outlineWidth, s.outlineColor];
		});
		expect(outline, name).toEqual(['solid', '2px', 'rgb(255, 255, 255)']);
	}
	const checkbox = page.getByRole('checkbox', { name: 'Normal' });
	await checkbox.focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(checkbox).toBeFocused();
	await expect(checkbox).toHaveCSS('outline-width', '2px');
});

test.describe('Checkbox and RadioGroup', () => {
	test('Space toggles a checkbox', async ({ page }) => {
		const normal = page.getByRole('checkbox', { name: 'Normal' });
		await expect(normal).not.toBeChecked();
		await normal.focus();
		await page.keyboard.press('Space');
		await expect(normal).toBeChecked();
	});

	test('the indeterminate checkbox is announced as mixed', async ({ page }) => {
		const mixed = page.getByRole('checkbox', { name: 'Mixto' });
		await expect(mixed).toHaveJSProperty('indeterminate', true);
		const snapshot = await page.getByTestId('selection').ariaSnapshot();
		expect(snapshot).toContain('checkbox "Mixto" [checked=mixed]');
	});

	test('a disabled checkbox does not change', async ({ page }) => {
		const locked = page.getByRole('checkbox', { name: 'Bloqueado' });
		await expect(locked).toBeDisabled();
		await locked.click({ force: true });
		await expect(locked).not.toBeChecked();
	});

	test('arrow keys move the selection in a group', async ({ page }) => {
		const group = page.getByRole('group', { name: 'Modo de borrado' });
		const trash = group.getByRole('radio', { name: 'Papelera' });
		await expect(trash).toBeChecked();
		await trash.focus();
		await page.keyboard.press('ArrowDown');
		await expect(group.getByRole('radio', { name: 'Definitivo' })).toBeChecked();
		await expect(trash).not.toBeChecked();
		await expect(lastAction(page)).toHaveText('Modo: permanent');
	});

	test('an option can declare its own language (add-language-setting)', async ({ page }) => {
		const group = page.getByRole('group', { name: 'Idioma' });
		await expect(
			group.getByRole('radio', { name: 'Igual que el sistema (Español)' })
		).toBeChecked();
		await expect(group.getByText('English', { exact: true })).toHaveAttribute('lang', 'en');
		await expect(group.getByText('Español', { exact: true })).toHaveAttribute('lang', 'es');
		await expect(group.getByText('Igual que el sistema (Español)')).not.toHaveAttribute('lang');
		await group.getByRole('radio', { name: 'English' }).check();
		await expect(lastAction(page)).toHaveText('Idioma: en');
	});
});

test('the default IconButton is 44 px with a 20 px icon (add-language-setting)', async ({
	page
}) => {
	const button = page.getByTestId('icon-button-default');
	await expect(button).toHaveAccessibleName('Ajustes');
	const box = await button.boundingBox();
	expect([box!.width, box!.height]).toEqual([44, 44]);
	const icon = await button.locator('svg').boundingBox();
	expect([icon!.width, icon!.height]).toEqual([20, 20]);
	await button.click();
	await expect(lastAction(page)).toHaveText('Ajustes');
	// From the keyboard, so that :focus-visible applies.
	await button.focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(button).toBeFocused();
	await expect(button).toHaveCSS('outline-width', '2px');
	await expect(button.locator('..')).toHaveScreenshot('icon-button-default-focus.png', {
		animations: 'disabled'
	});
});

test.describe('two-state IconButton in a track (add-tooltip-toggle)', () => {
	const pressed = (page: Page) => page.getByTestId('icon-button-pressed');

	test('a click and Space change aria-pressed, and the name stays', async ({ page }) => {
		const button = pressed(page);
		await expect(button).toHaveAccessibleName('Detalles al pasar el puntero');
		await expect(button).toHaveAttribute('aria-pressed', 'true');
		await button.click();
		await expect(button).toHaveAttribute('aria-pressed', 'false');
		await expect(lastAction(page)).toHaveText('Detalles: no');
		await expect(button).toHaveAccessibleName('Detalles al pasar el puntero');
		await button.focus();
		await page.keyboard.press('Space');
		await expect(button).toHaveAttribute('aria-pressed', 'true');
		await expect(lastAction(page)).toHaveText('Detalles: sí');
		await page.keyboard.press('Enter');
		await expect(button).toHaveAttribute('aria-pressed', 'false');
	});

	test('the track is as tall as the ViewToggle: 44 px, with a 36 px button and a 14 px icon', async ({
		page
	}) => {
		const button = pressed(page);
		const track = await button.locator('..').boundingBox();
		expect([track!.width, track!.height]).toEqual([44, 44]);
		const box = await button.boundingBox();
		expect([box!.width, box!.height]).toEqual([36, 36]);
		const icon = await button.locator('svg').boundingBox();
		expect([icon!.width, icon!.height]).toEqual([14, 14]);
		const toggle = await page.getByRole('radiogroup', { name: 'Vista del mapa' }).boundingBox();
		expect(toggle!.height).toBe(44);
	});

	test("pressed: the chosen option's fill and the primary text; not pressed: transparent", async ({
		page
	}) => {
		const chosen = page
			.getByRole('radiogroup', { name: 'Vista del mapa' })
			.getByRole('radio', { name: 'Treemap' });
		const fill = await chosen.evaluate((e) => getComputedStyle(e).backgroundColor);
		await expect(pressed(page)).toHaveCSS('background-color', fill);
		const unpressed = page.getByTestId('icon-button-unpressed');
		await expect(unpressed).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		const primary = await chosen.evaluate((e) => getComputedStyle(e).color);
		await expect(pressed(page)).toHaveCSS('color', primary);
		await expect(unpressed).not.toHaveCSS('color', primary);
	});

	test('visual reference: pressed, not pressed and with the focus inside', async ({ page }) => {
		const row = pressed(page).locator('../..');
		await row.scrollIntoViewIfNeeded();
		await expect(row).toHaveScreenshot('icon-button-track.png', { animations: 'disabled' });
		await pressed(page).focus();
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Tab');
		await expect(pressed(page)).toBeFocused();
		await expect(pressed(page)).toHaveCSS('outline-offset', '-2px');
		await expect(row).toHaveScreenshot('icon-button-track-focus.png', { animations: 'disabled' });
	});
});

test('removing a chip reports it, with Enter too', async ({ page }) => {
	await page.getByRole('button', { name: 'Quitar Caches' }).click();
	await expect(lastAction(page)).toHaveText('Quitado: Caches');
	await expect(page.getByRole('button', { name: 'Quitar Caches' })).toHaveCount(0);
	const remove = page.getByRole('button', { name: 'Quitar DerivedData' });
	expect((await remove.boundingBox())!.width).toBeGreaterThanOrEqual(28);
	await remove.focus();
	await page.keyboard.press('Enter');
	await expect(lastAction(page)).toHaveText('Quitado: DerivedData');
});

test.describe('bars', () => {
	test('the stacked bar keeps its order and recalculates', async ({ page }) => {
		const bar = page.getByRole('img', { name: /580 GB usados/ });
		const widths = async () =>
			bar
				.locator('[data-segment]')
				.evaluateAll((els) =>
					els.map((e) => [e.getAttribute('data-segment'), (e as HTMLElement).style.width])
				);
		expect(await widths()).toEqual([
			['used', '58%'],
			['trash', '9%'],
			['marked', '11%']
		]);
		await page.getByRole('button', { name: 'Mover marcadas a la Papelera' }).click();
		await expect(page.getByRole('img', { name: /470 GB usados/ })).toBeVisible();
	});

	test('the simple bar warns above 85 %', async ({ page }) => {
		const normal = page
			.getByRole('img', { name: '64 % usado', exact: true })
			.locator('[data-segment]');
		const warning = page
			.getByRole('img', { name: '91 % usado', exact: true })
			.locator('[data-segment]');
		await expect(normal).toHaveCSS('background-color', 'rgb(91, 155, 248)');
		await expect(warning).toHaveCSS('background-color', 'rgb(240, 138, 60)');
	});

	test('the progress bar exposes its value', async ({ page }) => {
		const progress = page.getByRole('progressbar', { name: 'Progreso del análisis', exact: true });
		await expect(progress).toHaveAttribute('aria-valuenow', '62');
		await expect(progress).toHaveAttribute('aria-valuemin', '0');
		await expect(progress).toHaveAttribute('aria-valuemax', '100');
		await page.getByRole('button', { name: 'Avanzar' }).click();
		await expect(progress).toHaveAttribute('aria-valuenow', '81');
	});

	test('no shine and no resize animation with reduced motion', async ({ page }) => {
		const fill = page
			.getByRole('progressbar', { name: 'Progreso del análisis', exact: true })
			.locator('div');
		await expect(fill).not.toHaveCSS('animation-name', 'none');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expect(fill).toHaveCSS('animation-name', 'none');
		await expect(fill).toHaveCSS('transition-duration', '0s');
		await expect(page.locator('[data-segment=used]').first()).toHaveCSS(
			'transition-duration',
			'0s'
		);
	});
});

test('breadcrumbs mark the current level and report the chosen one', async ({ page }) => {
	const nav = page.getByRole('navigation', { name: 'Ejemplo de ruta' });
	await expect(nav.getByRole('button', { name: 'Library' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(nav.locator('li > span > [aria-hidden="true"]')).toHaveCount(2);
	await nav.getByRole('button', { name: 'Users' }).click();
	await expect(lastAction(page)).toHaveText('Ruta: users');
});

test('the permissions banner is a named region with a keyboard action', async ({ page }) => {
	const banner = page.getByRole('region', { name: /Acceso total al disco/ });
	await banner.getByRole('button', { name: 'Abrir Ajustes del Sistema' }).focus();
	await page.keyboard.press('Enter');
	await expect(lastAction(page)).toHaveText('Abrir Ajustes del Sistema');
});

test('toasts are announced as status or alert', async ({ page }) => {
	const toasts = page.getByTestId('toasts');
	await expect(toasts.getByRole('status')).toHaveCount(3);
	await expect(toasts.getByRole('alert')).toHaveText(/Borrado parcial/);
	// The info variant (add-drive-listing) takes a custom icon in the muted inverse colour.
	const info = toasts.getByRole('status').filter({ hasText: 'Se ha desconectado' });
	await expect(info.locator('.icon')).toHaveCSS('color', 'rgb(58, 63, 73)');
	await expect(
		toasts.getByRole('status').filter({ hasText: 'Movido a la Papelera' }).getByRole('button')
	).toHaveText(['Deshacer', 'Vaciar Papelera…']);
});

test.describe('Dialog', () => {
	const openConfirm = async (page: Page) => {
		const opener = page.getByRole('button', { name: 'Confirmar borrado' });
		await opener.focus();
		await page.keyboard.press('Enter');
		const dialog = page.getByRole('dialog', { name: 'Borrar 3 elementos · 82,7 GB' });
		await expect(dialog).toBeVisible();
		return { opener, dialog };
	};

	// improve-dialog-close-and-focus: the focus goes to the dialog itself, never to a button.
	const nothingFocusedInside = async (dialog: Locator) => {
		await expect(dialog).toBeFocused();
		expect(await dialog.evaluate((d) => d.querySelector(':focus') === null)).toBe(true);
	};

	test('moves the focus to the dialog itself and announces its title', async ({ page }) => {
		const { dialog } = await openConfirm(page);
		await nothingFocusedInside(dialog);
		await expect(dialog).toHaveAccessibleDescription('Revisa la lista antes de confirmar.');
	});

	test('opened with a click, nothing inside is focused or highlighted', async ({ page }) => {
		await page.getByRole('button', { name: 'Confirmar borrado' }).click();
		const dialog = page.getByRole('dialog', { name: 'Borrar 3 elementos · 82,7 GB' });
		await nothingFocusedInside(dialog);
		await expect(dialog.getByRole('button', { name: 'Cancelar' })).toHaveCSS(
			'outline-style',
			'none'
		);
		// The dialog itself paints no ring either.
		await expect(dialog).toHaveCSS('outline-style', 'none');
	});

	test('Enter right after opening does nothing', async ({ page }) => {
		const { dialog } = await openConfirm(page);
		await page.keyboard.press('Enter');
		await expect(dialog).toBeVisible();
		await expect(lastAction(page)).toHaveText('—');
	});

	test('Tab cycles inside the dialog, starting at the X', async ({ page }) => {
		const { dialog } = await openConfirm(page);
		const close = dialog.getByRole('button', { name: 'Cerrar', exact: true });
		const confirm = dialog.getByRole('button', { name: 'Mover a la Papelera' });
		await page.keyboard.press('Tab');
		await expect(close).toBeFocused();
		await expect(close).toHaveCSS('outline-width', '2px');
		await page.keyboard.press('Tab');
		await expect(dialog.getByRole('radio', { name: /Mover a la Papelera/ })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(confirm).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(close).toBeFocused();
		await page.keyboard.press('Shift+Tab');
		await expect(confirm).toBeFocused();
		for (let i = 0; i < 6; i++) {
			await page.keyboard.press('Tab');
			expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
		}
	});

	test('Shift+Tab from the dialog goes to the last element', async ({ page }) => {
		const { dialog } = await openConfirm(page);
		await page.keyboard.press('Shift+Tab');
		await expect(dialog.getByRole('button', { name: 'Mover a la Papelera' })).toBeFocused();
	});

	test('the X at the top right does what Esc does', async ({ page }) => {
		const { opener, dialog } = await openConfirm(page);
		const close = dialog.getByRole('button', { name: 'Cerrar', exact: true });
		const [closeBox, dialogBox] = await Promise.all([close.boundingBox(), dialog.boundingBox()]);
		// Top right: its right edge near the dialog's, above the title's baseline.
		expect(dialogBox!.x + dialogBox!.width - (closeBox!.x + closeBox!.width)).toBeLessThan(30);
		expect(closeBox!.y - dialogBox!.y).toBeLessThan(30);
		await close.click();
		await expect(dialog).toBeHidden();
		await expect(opener).toBeFocused();
		await expect(lastAction(page)).toHaveText('Diálogo cancelado');
	});

	test('the X works with Enter and Space', async ({ page }) => {
		for (const key of ['Enter', 'Space']) {
			const { dialog } = await openConfirm(page);
			await page.keyboard.press('Tab');
			await page.keyboard.press(key);
			await expect(dialog).toBeHidden();
		}
	});

	test('Esc closes it and gives the focus back', async ({ page }) => {
		const { opener, dialog } = await openConfirm(page);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(opener).toBeFocused();
		await expect(lastAction(page)).toHaveText('Diálogo cancelado');
	});

	test('a click on the scrim does not close it and the page behind is inert', async ({ page }) => {
		const { dialog } = await openConfirm(page);
		await page.mouse.click(10, 10);
		await expect(dialog).toBeVisible();
		// The page behind is inert: Playwright cannot click it (the trial times out).
		const clickable = await page
			.getByRole('button', { name: 'Primario' })
			.click({ timeout: 1000, trial: true })
			.then(
				() => true,
				() => false
			);
		expect(clickable).toBe(false);
		await expect(lastAction(page)).toHaveText('—');
	});

	test('a locked dialog stays open on Esc (add-deletion-dialog)', async ({ page }) => {
		await page.getByRole('button', { name: 'Bloqueado (borrando)' }).click();
		const dialog = page.getByRole('dialog', { name: 'Moviendo a la Papelera…' });
		await expect(dialog).toBeVisible();
		await expect(dialog).toHaveAttribute('aria-busy', 'true');
		// No X while locked (improve-dialog-close-and-focus).
		await expect(dialog.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeVisible();
		await expect(lastAction(page)).toHaveText('—');
		await dialog.getByRole('button', { name: /Terminar/ }).click();
		await expect(dialog).toBeHidden();
		await expect(lastAction(page)).toHaveText('Borrado terminado');
	});

	test('the focus goes to the fallback when the opener is gone', async ({ page }) => {
		await page.getByRole('button', { name: 'Abrir y desaparecer' }).click();
		const dialog = page.getByRole('dialog', { name: 'Quien lo abrió ya no está' });
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(page.getByRole('button', { name: 'Foco alternativo' })).toBeFocused();
	});

	test('the danger option turns the confirm button into danger', async ({ page }) => {
		const { dialog } = await openConfirm(page);
		await dialog.getByRole('radio', { name: /Eliminar definitivamente/ }).check();
		const confirm = dialog.getByRole('button', { name: 'Eliminar definitivamente' });
		await expect(confirm).toHaveCSS('background-color', 'rgb(240, 113, 103)');
		await confirm.click();
		await expect(dialog).toBeHidden();
		await expect(lastAction(page)).toHaveText('Eliminar definitivamente');
	});
});

test.describe('UnreadableList (add-explorer-scan-notices)', () => {
	test('a ghost button can paint its icon in the accent colour', async ({ page }) => {
		const button = page.getByTestId('icon-button-accent');
		await expect(button).toHaveAccessibleName('214 carpetas sin acceso. Ver avisos del análisis');
		await expect(button.locator('.icon-accent')).toHaveCSS('color', 'rgb(245, 181, 68)');
		await button.click();
		await expect(lastAction(page)).toHaveText('214 carpetas sin acceso');
	});

	test('groups with titles only when there are several, full paths in the tooltip', async ({
		page
	}) => {
		const two = page.getByRole('group', { name: 'Carpetas sin permiso de lectura', exact: true });
		await expect(two.getByRole('heading', { level: 3 })).toHaveText([
			'193 carpetas protegidas por macOS',
			'21 carpetas sin permiso de lectura'
		]);
		const first = two.getByRole('listitem').first();
		await expect(first).toHaveText('~/Library/Mail');
		await expect(first).toHaveAttribute('title', '/Users/jomalopez/Library/Mail');
		await expect(two).toContainText('Y 189 más.');
		const one = page.getByTestId('unreadable-one');
		await expect(one.getByRole('heading')).toHaveCount(0);
		await expect(one.getByRole('listitem')).toHaveCount(3);
		await expect(one).not.toContainText('más.');
	});

	test('it can be reached with the keyboard to scroll it', async ({ page }) => {
		const two = page.getByTestId('unreadable-two');
		await two.focus();
		await expect(two).toBeFocused();
		await expect(two).toHaveAttribute('tabindex', '0');
	});

	test('visual reference', async ({ page }) => {
		await expect(page.getByTestId('unreadable-lists')).toHaveScreenshot('unreadable-lists.png', {
			animations: 'disabled'
		});
	});
});

test.describe('Splitter (add-resizable-panel)', () => {
	const splitter = (page: Page) => page.getByRole('separator', { name: 'Ancho del panel' });
	const value = (page: Page) => page.getByTestId('split-value');
	const events = (page: Page) => page.getByTestId('split-events');

	test('is a vertical separator with its value and range', async ({ page }) => {
		const s = splitter(page);
		await expect(s).toHaveAttribute('aria-orientation', 'vertical');
		await expect(s).toHaveAttribute('aria-valuenow', '240');
		await expect(s).toHaveAttribute('aria-valuemin', '160');
		await expect(s).toHaveAttribute('aria-valuemax', '360');
		await expect(s).toHaveAttribute('tabindex', '0');
		await expect(s).toHaveCSS('cursor', 'col-resize');
	});

	test('dragging 50 px to the left widens the zone on its right, within its range', async ({
		page
	}) => {
		await splitter(page).scrollIntoViewIfNeeded();
		const box = (await splitter(page).boundingBox())!;
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x - 50, y, { steps: 5 });
		await expect(value(page)).toHaveText('290 px');
		// The pointer leaves the splitter: it keeps following it, up to the maximum.
		await page.mouse.move(x - 400, y, { steps: 5 });
		await expect(value(page)).toHaveText('360 px');
		await page.mouse.up();
		await expect(events(page)).toHaveText('1 guardados · 0 vueltas al automático');
		await expect(splitter(page)).toHaveAttribute('aria-valuenow', '360');
		// And down to the minimum.
		const after = (await splitter(page).boundingBox())!;
		await page.mouse.move(after.x + after.width / 2, y);
		await page.mouse.down();
		await page.mouse.move(after.x + 600, y, { steps: 5 });
		await page.mouse.up();
		await expect(value(page)).toHaveText('160 px');
	});

	test('keyboard: arrows, Shift, End and Home', async ({ page }) => {
		await splitter(page).focus();
		await page.keyboard.press('ArrowLeft');
		await expect(value(page)).toHaveText('256 px');
		await page.keyboard.press('Shift+ArrowRight');
		await expect(value(page)).toHaveText('192 px');
		await page.keyboard.press('Shift+ArrowRight');
		await expect(value(page)).toHaveText('160 px');
		await page.keyboard.press('End');
		await expect(value(page)).toHaveText('360 px');
		await expect(events(page)).toHaveText('4 guardados · 0 vueltas al automático');
		await page.keyboard.press('Home');
		await expect(value(page)).toHaveText('240 px');
		await expect(events(page)).toHaveText('4 guardados · 1 vueltas al automático');
	});

	test('a double click asks for the automatic width', async ({ page }) => {
		await splitter(page).focus();
		await page.keyboard.press('End');
		await splitter(page).dblclick();
		await expect(value(page)).toHaveText('240 px');
		await expect(events(page)).toContainText('1 vueltas al automático');
	});

	test('visual reference: at rest, on hover, dragging and with the focus', async ({ page }) => {
		const demo = page.getByTestId('splitters');
		const line = splitter(page).locator('.line');
		await expect(line).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		await expect(demo).toHaveScreenshot('splitter-rest.png', { animations: 'disabled' });
		await splitter(page).hover();
		await expect(line).toHaveCSS('background-color', 'rgb(245, 181, 68)');
		await expect(demo).toHaveScreenshot('splitter-hover.png', { animations: 'disabled' });
		await page.mouse.down();
		await page.mouse.move(0, 0);
		await expect(line).toHaveCSS('background-color', 'rgb(245, 181, 68)');
		await page.mouse.up();
		await splitter(page).focus();
		await page.keyboard.press('Home');
		await expect(value(page)).toHaveText('240 px');
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Tab');
		await expect(splitter(page)).toBeFocused();
		await expect(splitter(page)).toHaveCSS('outline-color', 'rgb(255, 255, 255)');
		await expect(demo).toHaveScreenshot('splitter-focus.png', { animations: 'disabled' });
	});
});

test.describe('ViewToggle (add-treemap-view)', () => {
	const group = (page: Page) => page.getByRole('radiogroup', { name: 'Vista del mapa' });
	const option = (page: Page, name: string) => group(page).getByRole('radio', { name });
	const value = (page: Page) => page.getByTestId('view-toggle-value');

	test('is a radio group with the treemap first and chosen, and a single Tab stop', async ({
		page
	}) => {
		await expect(group(page).getByRole('radio')).toHaveText(['Treemap', 'Icicle']);
		await expect(option(page, 'Treemap')).toHaveAttribute('aria-checked', 'true');
		await expect(option(page, 'Icicle')).toHaveAttribute('aria-checked', 'false');
		await expect(option(page, 'Treemap')).toHaveAttribute('tabindex', '0');
		await expect(option(page, 'Icicle')).toHaveAttribute('tabindex', '-1');
	});

	test('a click chooses an option and reports it', async ({ page }) => {
		await option(page, 'Icicle').click();
		await expect(value(page)).toHaveText('Vista elegida: icicle');
		await expect(lastAction(page)).toHaveText('Vista: icicle');
		await expect(option(page, 'Icicle')).toHaveAttribute('aria-checked', 'true');
		await expect(option(page, 'Icicle')).toHaveAttribute('tabindex', '0');
	});

	test('keyboard: arrows choose and move the focus, Home and End, wrapping', async ({ page }) => {
		await option(page, 'Treemap').focus();
		await page.keyboard.press('ArrowRight');
		await expect(value(page)).toHaveText('Vista elegida: icicle');
		await expect(option(page, 'Icicle')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(value(page)).toHaveText('Vista elegida: treemap');
		await expect(option(page, 'Treemap')).toBeFocused();
		await page.keyboard.press('ArrowLeft');
		await expect(value(page)).toHaveText('Vista elegida: icicle');
		await page.keyboard.press('Home');
		await expect(value(page)).toHaveText('Vista elegida: treemap');
		await page.keyboard.press('End');
		await expect(value(page)).toHaveText('Vista elegida: icicle');
		// One Tab stop: Tab leaves the group.
		await page.keyboard.press('Tab');
		await expect(group(page).locator(':focus')).toHaveCount(0);
	});

	test('visual reference: chosen, on hover and with the focus', async ({ page }) => {
		const demo = page.getByTestId('view-toggles');
		await demo.scrollIntoViewIfNeeded();
		await expect(demo).toHaveScreenshot('view-toggle.png', { animations: 'disabled' });
		await option(page, 'Icicle').hover();
		await expect(demo).toHaveScreenshot('view-toggle-hover.png', { animations: 'disabled' });
		await option(page, 'Treemap').focus();
		await page.keyboard.press('ArrowRight');
		await page.mouse.move(0, 0);
		await expect(option(page, 'Icicle')).toHaveCSS('outline-color', 'rgb(255, 255, 255)');
		await expect(demo).toHaveScreenshot('view-toggle-focus.png', { animations: 'disabled' });
	});
});

test.describe('DeletePathList and DeleteResult (add-deletion-dialog)', () => {
	test('the path list gives full paths to screen readers and scrolls with many', async ({
		page
	}) => {
		const long = page.getByTestId('paths-long');
		const full =
			'/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers/Data/Application';
		const first = long.getByRole('listitem').first();
		await expect(first).toHaveAttribute('title', full);
		await expect(first).toContainText(`${full}, 12,4 GB`);
		await expect(
			page.getByRole('list', { name: 'Diecisiete rutas' }).getByRole('listitem')
		).toHaveCount(17);
		const many = page.getByTestId('paths-many');
		const box = await many.boundingBox();
		expect(box!.height).toBeLessThanOrEqual(300);
		expect(await many.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
	});

	test('each result row says its state with an icon name, not only its colour', async ({
		page
	}) => {
		const result = page.getByTestId('result-three');
		await expect(result.getByRole('alert')).toHaveText(/Se han liberado 15,9 GB/);
		const names = await result
			.getByRole('img')
			.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
		expect(names).toEqual(['Borrado en parte', 'No borrado', 'Borrado']);
		await expect(result).toContainText('/Volumes/Casos extremos/Una sola carpeta/bloqueado');
		await expect(page.getByTestId('result-many')).toContainText('y 136 más');
		await expect(page.getByTestId('result-many')).toContainText(
			'Operation not permitted (os error 1)'
		);
	});

	test('visual reference', async ({ page }) => {
		await expect(page.getByTestId('delete-lists')).toHaveScreenshot('delete-lists.png', {
			animations: 'disabled'
		});
	});
});

test.describe('DeletePathList rows with a title (add-suggestions-screen)', () => {
	test('a row per suggestion shows its title and detail, and screen readers hear them', async ({
		page
	}) => {
		const list = page.getByRole('list', { name: 'Una fila por sugerencia' });
		const rows = list.getByRole('listitem');
		await expect(rows).toHaveCount(3);
		await expect(rows.nth(1)).toContainText('node_modules');
		await expect(rows.nth(1)).toContainText('~/Development · 23 carpetas');
		await expect(rows.nth(1)).toContainText('node_modules, ~/Development, 23 carpetas, 18,4 GB');
		await expect(rows.nth(1)).toHaveAttribute('title', '~/Development');
		// A row without a title keeps the 2.3b text for screen readers.
		const plain = page.getByTestId('paths-two').getByRole('listitem').first();
		await expect(plain).toContainText('/Users/jomalopez/Library/Developer, 78,7 GB');
	});
});

test.describe('SuggestionCard and SelectionSummary (add-suggestions-screen)', () => {
	test('the checkbox is named by the title and described by badge, folder and size', async ({
		page
	}) => {
		const box = page.getByRole('checkbox', { name: 'Xcode DerivedData', exact: true });
		await expect(box).toBeChecked();
		await expect(box).toHaveAccessibleDescription(
			'Seguro, ~/Library/Developer/DerivedData, 41,2 GB'
		);
		const review = page.getByRole('checkbox', { name: 'Archivos de Xcode' });
		await expect(review).not.toBeChecked();
		await expect(page.getByTestId('suggestion-review')).toContainText('Revisar');
	});

	test('a click anywhere on the card or Space toggles it, reporting once', async ({ page }) => {
		const card = page.getByTestId('suggestion-review');
		await card.getByText('Versiones archivadas', { exact: false }).click();
		await expect(lastAction(page)).toHaveText('Archivos de Xcode: seleccionada');
		await expect(page.getByRole('checkbox', { name: 'Archivos de Xcode' })).toBeChecked();
		await page.getByRole('checkbox', { name: 'Archivos de Xcode' }).focus();
		await page.keyboard.press('Space');
		await expect(lastAction(page)).toHaveText('Archivos de Xcode: sin seleccionar');
		await expect(page.getByRole('checkbox', { name: 'Archivos de Xcode' })).not.toBeChecked();
	});

	test('a long folder is cut in the middle and complete in its title', async ({ page }) => {
		const path = page.getByTestId('suggestion-long').locator('.path');
		await expect(path).toHaveAttribute(
			'title',
			'C:\\Users\\jomalopez\\AppData\\Local\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalCache\\Temp'
		);
		await expect(path).toContainText('…');
		await expect(path).toContainText('Temp');
	});

	test('the summary announces the total and runs its actions', async ({ page }) => {
		const some = page.getByRole('complementary', { name: 'Resumen con selección' });
		await expect(some.getByRole('status')).toContainText('116 GB');
		await expect(some.getByRole('status')).toContainText('5 de 8 sugerencias');
		await some.getByRole('button', { name: 'Solo las seguras' }).click();
		await expect(lastAction(page)).toHaveText('Solo las seguras');
		await some.getByRole('button', { name: 'Revisar y borrar…' }).click();
		await expect(lastAction(page)).toHaveText('Revisar y borrar…');
	});

	test('without a selection the main action is disabled and does nothing', async ({ page }) => {
		const none = page.getByRole('complementary', { name: 'Resumen sin selección' });
		const main = none.getByRole('button', { name: 'Revisar y borrar…' });
		await expect(main).toBeDisabled();
		await main.click({ force: true });
		await expect(lastAction(page)).toHaveText('—');
		await expect(none.getByRole('status')).toContainText('0 B');
	});

	test('busy: every action disabled and the region marked busy', async ({ page }) => {
		const busy = page.getByRole('complementary', { name: 'Resumen ocupado' });
		await expect(busy).toHaveAttribute('aria-busy', 'true');
		for (const name of ['Solo las seguras', 'Ninguna', 'Revisar y borrar…']) {
			await expect(busy.getByRole('button', { name })).toBeDisabled();
		}
		await expect(busy.getByRole('status')).not.toContainText('0 B');
	});

	test('what the rule left out is part of the description, and its link does not toggle the card (add-suggestion-exclusions)', async ({
		page
	}) => {
		const box = page.getByRole('checkbox', { name: 'Cachés de usuario', exact: true });
		await expect(box).toBeChecked();
		await expect(box).toHaveAccessibleDescription(
			'Seguro, ~/Library/Caches, 29,4 GB. Sin contar 12 carpetas sin permiso'
		);
		const card = page.getByTestId('suggestion-excluded');
		await card.getByRole('button', { name: 'Ver los avisos del análisis' }).click();
		await expect(lastAction(page)).toHaveText('Ver los avisos del análisis');
		await expect(box).toBeChecked();
		// The line itself is not part of the label either.
		await card.getByText('Sin contar 12 carpetas sin permiso', { exact: true }).click();
		await expect(box).toBeChecked();
		// Protected ones: no link.
		const protectedCard = page.getByTestId('suggestion-excluded-protected');
		await expect(protectedCard).toContainText('Sin contar 1 carpeta protegida · 2,1 GB');
		await expect(protectedCard.getByRole('button')).toHaveCount(0);
	});

	test('a card without a checkbox: no control nor size, only the link takes the focus', async ({
		page
	}) => {
		const card = page.getByTestId('suggestion-blocked');
		await expect(card.getByRole('checkbox')).toHaveCount(0);
		await expect(card).not.toContainText('0 B');
		await expect(card).toContainText('Registros de usuario');
		await expect(card).toContainText('No se ha podido leer: 1 carpeta sin permiso');
		await card.click({ position: { x: 20, y: 20 } });
		await expect(lastAction(page)).not.toHaveText('Registros de usuario (no debería)');
		// Tab from the card before it lands on the link of this one, nothing else in it.
		const link = card.getByRole('button', { name: 'Ver los avisos del análisis' });
		await page.getByTestId('suggestion-excluded-protected').getByRole('checkbox').focus();
		await page.keyboard.press('Tab');
		await expect(link).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(lastAction(page)).toHaveText('Ver los avisos del análisis (sin casilla)');
	});

	test('visual reference', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.evaluate(() => document.fonts.ready);
		await expect(page.getByTestId('suggestion-parts')).toHaveScreenshot('suggestion-parts.png', {
			animations: 'disabled'
		});
	});
});

test.describe('SuggestionCard of Claude, its summary and confirmation row (add-ai-drive-analysis)', () => {
	test('a selectable one: named by the folder, its action before the reason, it toggles', async ({
		page
	}) => {
		const card = page.getByTestId('suggestion-claude');
		await expect(card).toHaveAttribute('data-source', 'claude');
		const box = card.getByRole('checkbox', { name: 'Instaladores', exact: true });
		await expect(box).toBeChecked();
		await expect(box).toHaveAccessibleDescription('Revisar, ~/Downloads/Instaladores, 12,0 GB');
		await expect(card.locator('.verb')).toHaveText('Borrar');
		await expect(card.locator('.explanation')).toHaveText(
			'Borrar · Instaladores .dmg y .pkg de apps que ya están en Aplicaciones. Si alguno no lo está, guárdalo antes.'
		);
		await card.getByText('Instaladores .dmg', { exact: false }).click();
		await expect(lastAction(page)).toHaveText('Instaladores: sin seleccionar');
		// «Revisar» says no action: the badge says it.
		const review = page.getByTestId('suggestion-claude-review');
		await expect(review.locator('.verb')).toHaveCount(0);
		await expect(review.getByRole('checkbox', { name: 'Docker' })).not.toBeChecked();
	});

	test('protected and advice: no checkbox, a padlock or an info circle, and the size', async ({
		page
	}) => {
		const locked = page.getByTestId('suggestion-claude-protected');
		await expect(locked.getByRole('checkbox')).toHaveCount(0);
		await expect(locked).toContainText('Protegida: no se puede borrar');
		await expect(locked).toContainText('31,7 GB');
		await expect(locked.locator('.lucide-lock-keyhole')).toHaveCount(1);
		await locked.click({ position: { x: 20, y: 20 } });
		await expect(lastAction(page)).not.toHaveText('private (no debería)');
		const move = page.getByTestId('suggestion-claude-move');
		await expect(move.getByRole('checkbox')).toHaveCount(0);
		await expect(move).toContainText('Mover a otro disco');
		await expect(move).toContainText('11,3 GB');
		await expect(move.locator('.lucide-info')).toHaveCount(1);
		// Nothing in them takes the focus: Tab goes from Docker's checkbox to the long one.
		await page.getByRole('checkbox', { name: 'Docker' }).focus();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('checkbox', { name: 'DiagOutputDir' })).toBeFocused();
	});

	test('a long Windows path is cut in the middle and complete in its title', async ({ page }) => {
		const path = page.getByTestId('suggestion-claude-long').locator('.path');
		await expect(path).toHaveAttribute('title', /\\DiagOutputDir$/);
		await expect(path).toContainText('…');
	});

	test("the summary says how many are Claude's, and the confirmation marks its row", async ({
		page
	}) => {
		const summary = page.getByRole('complementary', { name: 'Resumen con una de Claude' });
		await expect(summary.getByRole('status')).toContainText('Incluye 1 sugerencia de Claude');
		const rows = page
			.getByRole('list', { name: 'Con una sugerencia de Claude' })
			.getByRole('listitem');
		await expect(rows.nth(1).locator('.mark')).toHaveCount(1);
		await expect(rows.nth(0).locator('.mark')).toHaveCount(0);
		await expect(rows.nth(1)).toContainText(
			'Sugerencia de Claude, Instaladores, ~/Downloads/Instaladores, 12,0 GB'
		);
	});

	test('visual reference', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.evaluate(() => document.fonts.ready);
		await expect(page.getByTestId('suggestion-claude-parts')).toHaveScreenshot(
			'suggestion-claude-parts.png',
			{ animations: 'disabled' }
		);
	});
});

test.describe('PathBox, SizeRow, Notice and paused ProgressBar (add-scan-progress)', () => {
	test('the path box gives the full path to screen readers and as a tooltip', async ({ page }) => {
		const full =
			'/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C2B7E-93A0-4D5C-8E61-0B2F7A9C1D34/data/Containers';
		const cut = page.getByTestId('path-cut');
		await expect(cut).toHaveAttribute('title', full);
		await expect(cut).toContainText(`Leyendo: ${full}`);
		await expect(cut.locator('[aria-hidden="true"]').last()).toHaveText(
			'/Users/jomalopez/Library/Developer/CoreSimulator/Devices/4F1C…/data/Containers'
		);
		const box = await cut.boundingBox();
		const parent = await page.getByTestId('scan-parts').boundingBox();
		expect(box!.x + box!.width).toBeLessThanOrEqual(parent!.x + parent!.width);
	});

	test('a long size row label is cut without pushing the size out', async ({ page }) => {
		const row = page.getByTestId('size-long');
		const label = row.locator('.label');
		const size = row.locator('.size');
		await expect(size).toHaveText('29,9 GB');
		await expect(label).toHaveCSS('text-overflow', 'ellipsis');
		const [rowBox, sizeBox] = [await row.boundingBox(), await size.boundingBox()];
		expect(sizeBox!.x + sizeBox!.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width + 0.5);
		// The full text stays in the DOM for screen readers.
		await expect(label).toHaveText(/modelo-de-prueba-con-un-nombre-muy-largo$/);
		await expect(page.getByTestId('size-full').locator('.label')).toHaveAttribute(
			'title',
			'/Users/jomalopez/Library/Developer'
		);
	});

	test('size rows: the bar length is the fraction, and it is not animated with reduced motion', async ({
		page
	}) => {
		const fill = page.getByTestId('size-half').locator('.fill');
		await expect(fill).toHaveAttribute('style', /width: 57%/);
		await expect(fill).toHaveCSS('background-color', 'rgb(91, 155, 248)');
		await expect(fill).not.toHaveCSS('transition-duration', '0s');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expect(fill).toHaveCSS('transition-duration', '0s');
		await page.getByRole('button', { name: 'Mover marcadas a la Papelera' }).click();
		await expect(fill).toHaveAttribute('style', /width: 20%/);
	});

	test('«Ver lista» works with a click, Enter and Space', async ({ page }) => {
		const action = page.getByTestId('notice-warning').getByRole('button', { name: 'Ver lista' });
		await action.click();
		await expect(lastAction(page)).toHaveText('Ver lista');
		await page.getByRole('button', { name: 'Secundario' }).click();
		await action.focus();
		await page.keyboard.press('Enter');
		await expect(lastAction(page)).toHaveText('Ver lista');
		await page.getByRole('button', { name: 'Secundario' }).click();
		await action.focus();
		await page.keyboard.press('Space');
		await expect(lastAction(page)).toHaveText('Ver lista');
	});

	test('warning and info notices use their icon colours, and info has no action', async ({
		page
	}) => {
		await expect(page.getByTestId('notice-warning').locator('.icon')).toHaveCSS(
			'color',
			'rgb(245, 181, 68)'
		);
		const info = page.getByTestId('notice-info');
		await expect(info.locator('.icon')).toHaveCSS('color', 'rgb(154, 160, 166)');
		await expect(info.getByRole('button')).toHaveCount(0);
	});

	test('a notice with an extra action shows it before the link, in one row', async ({ page }) => {
		const notice = page.getByTestId('notice-extra');
		const settings = notice.getByRole('button', { name: 'Abrir Ajustes del Sistema' });
		const list = notice.getByRole('button', { name: 'Ver lista' });
		await expect(settings).toHaveCSS('min-height', '36px');
		const [a, b] = [await settings.boundingBox(), await list.boundingBox()];
		expect(a!.x + a!.width).toBeLessThan(b!.x);
		expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(2);
		await settings.click();
		await expect(lastAction(page)).toHaveText('Abrir Ajustes del Sistema');
		await list.click();
		await expect(lastAction(page)).toHaveText('Ver lista (protegidas)');
	});

	test('an indeterminate progress bar announces no value (add-folder-rescan)', async ({ page }) => {
		const bar = page.getByRole('progressbar', { name: 'Avance del análisis de una carpeta' });
		await expect(bar).toBeVisible();
		await expect(bar).not.toHaveAttribute('aria-valuenow');
		await expect(bar.locator('div')).toHaveCount(1);
	});

	test('a paused progress bar is grey and has no shine', async ({ page }) => {
		const fill = page.getByRole('progressbar', { name: 'Análisis detenido' }).locator('div');
		await expect(fill).toHaveCSS('background-color', 'rgb(107, 113, 122)');
		await expect(fill).toHaveCSS('animation-name', 'none');
	});

	test('match the visual reference', async ({ page }) => {
		await page.evaluate(() => document.fonts.ready);
		await expect(page.getByTestId('scan-parts')).toHaveScreenshot('scan-parts.png', {
			animations: 'disabled'
		});
	});
});

test.describe('visual references', () => {
	test.beforeEach(async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.evaluate(() => document.fonts.ready);
	});

	test('components section', async ({ page }) => {
		await expect(page.locator('section[aria-labelledby="components"]')).toHaveScreenshot(
			'components.png',
			{ animations: 'disabled' }
		);
	});

	test('confirmation dialog', async ({ page }) => {
		await page.getByRole('button', { name: 'Confirmar borrado' }).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expect(page).toHaveScreenshot('dialog-confirm.png', { animations: 'disabled' });
	});

	test('empty Trash dialog', async ({ page }) => {
		await page.getByRole('button', { name: 'Vaciar Papelera…' }).last().click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await expect(page).toHaveScreenshot('dialog-empty-trash.png', { animations: 'disabled' });
	});

	test('empty Trash without access: accent icon, nothing deleted (add-empty-trash)', async ({
		page
	}) => {
		await page.getByRole('button', { name: 'Vaciar sin acceso' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toHaveAccessibleName('Vacía la Papelera desde Finder');
		// improve-dialog-close-and-focus: the dialog itself, not «Cancelar».
		await expect(dialog).toBeFocused();
		const icon = dialog.locator('[data-tone="accent"]');
		await expect(icon).toHaveCSS('background-color', 'rgb(58, 51, 38)');
		await expect(icon).toHaveCSS('color', 'rgb(245, 181, 68)');
		await expect(page).toHaveScreenshot('dialog-empty-trash-no-access.png', {
			animations: 'disabled'
		});
		await dialog.getByRole('button', { name: 'Abrir la Papelera' }).click();
		await expect(lastAction(page)).toHaveText('Abrir la Papelera');
	});
});

test.describe('DriveCard (add-drive-listing)', () => {
	const card = (page: Page, id: string) => page.getByTestId(id);

	test('shows name, type, usage, free space and status', async ({ page }) => {
		const t7 = card(page, 'drive-unanalysed');
		await expect(t7.getByRole('heading', { name: 'Samsung T7' })).toBeVisible();
		await expect(t7).toContainText('SSD externo · exFAT');
		await expect(t7).toContainText('64 %');
		await expect(t7).toContainText('641 GB / 1,0 TB');
		await expect(t7).toContainText('360 GB libres');
		await expect(t7).toContainText('Sin analizar');
		await expect(t7.getByRole('img')).toHaveAccessibleName(
			'64 % usado: 641 GB de 1,0 TB, 360 GB libres'
		);
		await t7.getByRole('button', { name: 'Analizar Samsung T7' }).click();
		await expect(lastAction(page)).toHaveText('Analizar Samsung T7');
	});

	test('the analysed variant has a second action', async ({ page }) => {
		const hd = card(page, 'drive-analysed');
		await expect(hd).toContainText('Analizado hace 2 días');
		await hd.getByRole('button', { name: 'Ver último análisis' }).click();
		await expect(lastAction(page)).toHaveText('Ver último análisis');
	});

	test('low space uses the warning colours', async ({ page }) => {
		const c = card(page, 'drive-warning');
		const color = (selector: string) =>
			c.locator(selector).evaluate((el) => getComputedStyle(el).color);
		const fill = await c
			.locator('[data-segment="used"]')
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(fill).toBe('rgb(240, 138, 60)'); // usage.warning-fill
		expect(await color('.free')).toBe('rgb(246, 166, 106)'); // usage.warning
	});

	test('an unresponsive drive shows «No responde» and cannot be analysed', async ({ page }) => {
		const backups = card(page, 'drive-unresponsive');
		await expect(backups).toContainText('No responde');
		await expect(backups).toContainText('Sin datos de espacio');
		await expect(backups.getByRole('img')).toHaveCount(0);
		await expect(backups.getByRole('button', { name: 'Analizar' })).toBeDisabled();
	});

	test('a long name is cut with an ellipsis but stays whole for screen readers', async ({
		page
	}) => {
		const c = card(page, 'drive-long-name');
		const name = 'Copia de seguridad del proyecto de fotografía de 2024 (disco grande)';
		const heading = c.getByRole('heading', { name });
		await expect(heading).toBeVisible();
		await expect(c).toHaveAccessibleName(name);
		const fits = await heading.evaluate((el) => el.scrollWidth <= el.clientWidth);
		expect(fits).toBe(false);
		const overflow = await c.evaluate((el) => el.scrollWidth <= el.clientWidth);
		expect(overflow).toBe(true);
		expect(await heading.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis');
	});
});

test.describe('Skeleton (add-drive-listing)', () => {
	test('is hidden from screen readers', async ({ page }) => {
		const skeleton = page.getByTestId('skeleton-card');
		await expect(skeleton).toBeVisible();
		await expect(skeleton).toHaveAttribute('aria-hidden', 'true');
		const snapshot = await page.getByTestId('drive-cards').ariaSnapshot();
		expect(snapshot).not.toContain('skeleton');
	});

	test('shines, and stops with reduced motion', async ({ page }) => {
		const block = page.getByTestId('skeleton-card').locator('.block').first();
		expect(await block.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		expect(await block.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
		expect(await block.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe('none');
	});

	test('has card and row variants', async ({ page }) => {
		await expect(page.getByTestId('skeleton-rows').locator('[data-variant="row"]')).toHaveCount(2);
		await expect(page.getByTestId('skeleton-card')).toHaveAttribute('data-variant', 'card');
	});
});

test('drive cards and skeletons match the visual reference', async ({ page }) => {
	await page.evaluate(() => document.fonts.ready);
	await expect(page.getByTestId('drive-cards')).toHaveScreenshot('drive-cards.png', {
		animations: 'disabled'
	});
});

test.describe('Legend and Tooltip (add-icicle-explorer)', () => {
	test('the legend is a named list with decorative swatches and an optional file item', async ({
		page
	}) => {
		const legend = page.getByRole('list', { name: 'Leyenda', exact: true });
		await expect(legend.getByRole('listitem')).toHaveCount(7);
		await expect(legend.getByRole('listitem').last()).toHaveText('Fichero ≥ 1 GB');
		const swatch = legend.locator('.swatch').first();
		await expect(swatch).toHaveAttribute('aria-hidden', 'true');
		await expect(swatch).toHaveCSS('background-color', 'rgb(138, 145, 156)');
		await expect(
			page.getByRole('list', { name: 'Leyenda sin ficheros' }).getByRole('listitem')
		).toHaveCount(3);
	});

	test('the tooltip is mirrored next to the edge and stays inside its box', async ({ page }) => {
		const box = await page.getByTestId('tip-box').boundingBox();
		const open = page.getByTestId('tip-open');
		const edge = page.getByTestId('tip-edge');
		await expect(open).toHaveAttribute('role', 'tooltip');
		await expect(open).toHaveAttribute('data-side-x', 'right');
		await expect(edge).toHaveAttribute('data-side-x', 'left');
		const tip = await edge.boundingBox();
		expect(tip!.x + tip!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
		await expect(edge.locator('.path')).toContainText('…');
		await expect(edge.locator('.path')).toHaveAttribute(
			'title',
			'/Users/jomalopez/Downloads/Entrevistas/2024/Proyecto con un nombre largo/entrevista-completa.mov'
		);
	});

	test('match the visual reference', async ({ page }) => {
		await page.evaluate(() => document.fonts.ready);
		await expect(page.getByTestId('explorer-parts')).toHaveScreenshot('explorer-parts.png', {
			animations: 'disabled'
		});
	});
});

test.describe('FolderRow · ContextMenu (add-folder-panel)', () => {
	test('the rows are options of a named listbox; open, select and menu are reported', async ({
		page
	}) => {
		const list = page.getByRole('listbox', { name: 'Contenido de Macintosh HD' });
		await expect(list.getByRole('option')).toHaveCount(10);
		// No row has a button of its own (update-panel-navigation, D1).
		await expect(list.getByRole('button')).toHaveCount(0);
		// A click on a folder with something inside opens it instead of selecting it.
		const users = list.getByRole('option', { name: 'Users, 530 GB' });
		await users.click();
		await expect(lastAction(page)).toHaveText('open Users');
		await expect(users).toHaveAttribute('aria-selected', 'false');
		// A file, the loose files and an empty folder are selected.
		const file = list.getByRole('option', { name: 'Fichero entrevista-completa.mov, 12,1 GB' });
		await file.click();
		await expect(lastAction(page)).toHaveText('select entrevista-completa.mov');
		await expect(file).toHaveAttribute('aria-selected', 'true');
		await expect(file).toHaveAttribute('tabindex', '0');
		await list.getByRole('option', { name: 'Otros ficheros, 9,3 GB' }).click();
		await expect(lastAction(page)).toHaveText('select Otros ficheros');
		await list.getByRole('option', { name: 'Vacía, 0 GB' }).click();
		await expect(lastAction(page)).toHaveText('select Vacía');
		await users.click({ button: 'right' });
		await expect(lastAction(page)).toHaveText('menu Users');
	});

	test('folders and files carry a decorative icon; the loose files keep its place empty', async ({
		page
	}) => {
		const icon = (name: string) => page.getByTestId(`row-${name}`).locator('.kind-icon');
		await expect(icon('Users')).toHaveAttribute('data-icon', 'folder');
		await expect(icon('Vacía')).toHaveAttribute('data-icon', 'folder');
		await expect(icon('entrevista-completa.mov')).toHaveAttribute('data-icon', 'file');
		await expect(icon('Otros')).not.toHaveAttribute('data-icon');
		await expect(icon('Users')).toHaveAttribute('aria-hidden', 'true');
		// The size of every row ends at the same place, the loose files' too.
		const sizes = await Promise.all(
			['Users', 'entrevista-completa.mov', 'Otros', 'Vacía'].map((name) =>
				page.getByTestId(`row-${name}`).locator('.size').boundingBox()
			)
		);
		const ends = sizes.map((box) => Math.round(box!.x + box!.width));
		expect(new Set(ends).size).toBe(1);
	});

	test("protected rows: a padlock after the name, named, and in the row's label (add-protected-paths)", async ({
		page
	}) => {
		const list = page.getByRole('listbox', { name: 'Contenido de Macintosh HD' });
		await expect(list.getByRole('option', { name: 'System, 63,8 GB, protegida' })).toBeVisible();
		await expect(
			list.getByRole('option', { name: 'Fichero pagefile.sys, 16,0 GB, protegido' })
		).toBeVisible();
		await expect(
			page.getByTestId('row-System').getByRole('img', { name: 'Protegida' })
		).toBeVisible();
		await expect(page.getByTestId('row-Users').getByTestId('lock')).toHaveCount(0);
		await expect(page.getByTestId('row-System').getByTestId('lock')).toHaveAttribute(
			'title',
			'Protegida'
		);
	});

	test('the checkbox marks without opening or selecting the row (add-deletion-cart)', async ({
		page
	}) => {
		const row = page.getByTestId('row-Users');
		const box = row.getByRole('checkbox', { name: 'Marcar Users para borrar' });
		await expect(box).not.toBeChecked();
		// Out of the tab order: the list marks with Espacio on the row.
		await expect(box).toHaveAttribute('tabindex', '-1');
		await box.click();
		await expect(lastAction(page)).toHaveText('mark Users');
		await expect(box).toBeChecked();
		await expect(page.getByTestId('row-Users').locator('.text')).toHaveCSS(
			'text-decoration-line',
			'line-through'
		);
		const list = page.getByRole('listbox', { name: 'Contenido de Macintosh HD' });
		await expect(list.getByRole('option', { name: 'Users, 530 GB, marcada' })).toHaveAttribute(
			'aria-selected',
			'false'
		);
		// Protected, and inside a marked folder: disabled.
		await expect(page.getByRole('checkbox', { name: 'Marcar System para borrar' })).toBeDisabled();
		const inside = page.getByRole('checkbox', { name: 'Marcar DerivedData para borrar' });
		await expect(inside).toBeDisabled();
		await expect(inside).toBeChecked();
		// The loose files have no checkbox, but keep its place: the swatches line up.
		await expect(page.getByTestId('row-Otros').getByRole('checkbox')).toHaveCount(0);
		const swatches = await Promise.all(
			['Users', 'Otros', 'entrevista-completa.mov'].map((name) =>
				page.getByTestId(`row-${name}`).locator('.swatch').boundingBox()
			)
		);
		expect(new Set(swatches.map((b) => Math.round(b!.x))).size).toBe(1);
	});

	test('a long name is cut with an ellipsis and keeps the size whole', async ({ page }) => {
		const row = page.getByTestId('row-Carpeta');
		const text = row.locator('.text');
		await expect(text).toHaveCSS('text-overflow', 'ellipsis');
		const [name, size, line] = await Promise.all([
			text.boundingBox(),
			row.locator('.size').boundingBox(),
			row.locator('.line').boundingBox()
		]);
		expect(name!.x + name!.width).toBeLessThanOrEqual(size!.x);
		// The padlock is never cut with the name: whole, between the name and the size.
		const lock = await row.getByTestId('lock').boundingBox();
		expect(lock!.width).toBeGreaterThan(0);
		expect(name!.x + name!.width).toBeLessThanOrEqual(lock!.x + 1);
		expect(lock!.x + lock!.width).toBeLessThanOrEqual(size!.x);
		expect(size!.x + size!.width).toBeLessThanOrEqual(line!.x + line!.width + 1);
	});

	test('the menu: role, keyboard skipping the disabled entry, and closing', async ({ page }) => {
		await page.getByTestId('menu-open').click();
		const menu = page.getByTestId('menu-live');
		await expect(menu).toHaveAttribute('role', 'menu');
		await expect(menu.getByRole('menuitem')).toHaveCount(4);
		// «Marcar para borrar» is disabled, with the reason in its name and under its label
		// (add-deletion-cart): the focus starts on «Mostrar en Finder».
		await expect(
			menu.getByRole('menuitem', { name: 'Marcar para borrar. Protegida: no se puede borrar' })
		).toBeDisabled();
		await expect(menu.getByText('Protegida: no se puede borrar')).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: 'Mostrar en Finder' })).toBeFocused();
		await page.keyboard.press('ArrowUp');
		await expect(menu.getByRole('menuitem', { name: /¿Qué es esto\?/ })).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(menu.getByRole('menuitem', { name: 'Mostrar en Finder' })).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(lastAction(page)).toHaveText('menu copy');
		await expect(menu).toHaveCount(0);

		await page.getByTestId('menu-open').click();
		await page.keyboard.press('Escape');
		await expect(lastAction(page)).toHaveText('menu close');
		await expect(page.getByTestId('menu-live')).toHaveCount(0);

		await page.getByTestId('menu-open').click();
		await page.getByRole('heading', { name: 'FolderRow · ContextMenu' }).click();
		await expect(page.getByTestId('menu-live')).toHaveCount(0);
	});

	test('the menu is mirrored next to the corner and stays inside its box', async ({ page }) => {
		const box = await page.getByTestId('menu-box').boundingBox();
		const edge = page.getByTestId('menu-edge');
		await expect(edge).toHaveAttribute('data-side-x', 'left');
		await expect(edge).toHaveAttribute('data-side-y', 'above');
		const menu = await edge.boundingBox();
		expect(menu!.x + menu!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
		expect(menu!.y + menu!.height).toBeLessThanOrEqual(box!.y + box!.height + 1);
	});

	test('looks like the design', async ({ page }) => {
		await expect(page.getByTestId('panel-parts')).toHaveScreenshot('panel-parts.png', {
			animations: 'disabled'
		});
	});
});

test.describe('CartBar (add-deletion-cart)', () => {
	test('one row with the total, a chip per item and the disabled button', async ({ page }) => {
		const bar = page.getByTestId('cart-two');
		await expect(bar).toHaveAttribute('aria-label', 'Para borrar');
		await expect(bar.getByTestId('cart-total')).toHaveText('117 GB');
		const list = bar.getByRole('list', { name: 'Marcadas para borrar' });
		await expect(list.getByRole('listitem')).toHaveCount(2);
		await expect(bar.getByRole('button', { name: 'Revisar y borrar…' })).toBeDisabled();
		await expect(bar.getByRole('button', { name: /^Ver las/ })).toHaveCount(0);
		// One row: the title, the chips and the button share a line.
		const [head, chip, button] = await Promise.all([
			bar.getByRole('heading', { name: 'Para borrar' }).boundingBox(),
			list.getByRole('listitem').first().boundingBox(),
			bar.getByRole('button', { name: 'Revisar y borrar…' }).boundingBox()
		]);
		expect(Math.abs(head!.y + head!.height / 2 - (chip!.y + chip!.height / 2))).toBeLessThan(4);
		expect(Math.abs(button!.y + button!.height / 2 - (chip!.y + chip!.height / 2))).toBeLessThan(4);
	});

	test('empty: the help instead of the chips, at the same height', async ({ page }) => {
		const empty = page.getByTestId('cart-none');
		await expect(empty.getByTestId('cart-empty')).toContainText(
			'Marca carpetas o ficheros grandes'
		);
		await expect(empty.locator('[data-chip]')).toHaveCount(0);
		await expect(empty.getByRole('button', { name: 'Revisar y borrar…' })).toBeDisabled();
		const [a, b] = await Promise.all([
			empty.boundingBox(),
			page.getByTestId('cart-two').boundingBox()
		]);
		expect(Math.round(a!.height)).toBe(Math.round(b!.height));
	});

	test('removing a chip reports its id and moves the focus to the next one', async ({ page }) => {
		const bar = page.getByTestId('cart-two');
		await bar.getByRole('button', { name: 'Quitar Developer' }).click();
		await expect(lastAction(page)).toHaveText('remove dev');
		await expect(bar.getByRole('button', { name: 'Quitar Containers' })).toBeFocused();
	});

	test('chips that do not fit go behind «+N», which unfolds and folds the bar', async ({
		page
	}) => {
		const bar = page.getByTestId('cart-many');
		const list = bar.getByRole('list', { name: 'Marcadas para borrar' });
		const more = bar.getByRole('button', { name: /^Ver las \d+ restantes$/ });
		await expect(more).toHaveAttribute('aria-expanded', 'false');
		// The bar measures its chips after the fonts load: wait until the chips and «+N» agree.
		await expect
			.poll(
				async () =>
					(await list.locator('[data-chip]').count()) + Number((await more.innerText()).slice(1))
			)
			.toBe(17);
		const chips = await list.locator('[data-chip]').count();
		expect(chips).toBeGreaterThan(0);
		expect(chips).toBeLessThan(17);
		// Nothing is cut: every visible chip ends inside the list.
		const box = await list.boundingBox();
		for (const chip of await list.locator('[data-chip]').all()) {
			const b = await chip.boundingBox();
			expect(b!.x + b!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
		}
		await more.click();
		await expect(list.locator('[data-chip]')).toHaveCount(17);
		const less = bar.getByRole('button', { name: 'Ver menos' });
		await expect(less).toHaveAttribute('aria-expanded', 'true');
		const open = await list.boundingBox();
		expect(open!.height).toBeLessThanOrEqual(148 + 1);
		await expect(page.getByTestId('cart-bars')).toHaveScreenshot('cart-bars-open.png', {
			animations: 'disabled'
		});
		await less.click();
		await expect(list.locator('[data-chip]')).toHaveCount(chips);
	});

	test('a narrower bar fits fewer chips', async ({ page }) => {
		const bar = page.getByTestId('cart-many');
		const count = () => bar.locator('ul:not([aria-hidden]) [data-chip]').count();
		const wide = await count();
		await bar.evaluate((el) => (el.style.width = '640px'));
		const more = bar.getByRole('button', { name: /^Ver las/ });
		// The bar measures again after resizing: wait until it fits fewer chips and «+N» agrees
		// (reading the count once raced with the measure on a loaded machine).
		await expect
			.poll(async () => {
				const chips = await count();
				return chips < wide && chips + Number((await more.innerText()).slice(1)) === 17;
			})
			.toBe(true);
	});

	test('a long name is cut with an ellipsis and keeps its remove button', async ({ page }) => {
		const bar = page.getByTestId('cart-many');
		await bar.getByRole('button', { name: /^Ver las/ }).click();
		const long = bar.locator('[data-chip]', { hasText: 'Carpeta con un nombre' }).first();
		await expect(long.locator('.text')).toHaveCSS('text-overflow', 'ellipsis');
		const [chip, remove] = await Promise.all([
			long.boundingBox(),
			long.getByRole('button', { name: /^Quitar Carpeta/ }).boundingBox()
		]);
		expect(chip!.width).toBeLessThanOrEqual(280 + 1);
		expect(remove!.x + remove!.width).toBeLessThanOrEqual(chip!.x + chip!.width + 1);
	});

	test('looks like the design', async ({ page }) => {
		await expect(page.getByTestId('cart-bars')).toHaveScreenshot('cart-bars.png', {
			animations: 'disabled'
		});
	});
});

test.describe('Theme selector of the catalog (add-light-theme)', () => {
	const canvasValue = (page: Page) => page.locator('[data-token="bg.canvas"]').getByTestId('value');

	test('switches the tokens and the components between the two themes', async ({ page }) => {
		// The system is dark in the tests (playwright.config.ts).
		await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();
		await expect(canvasValue(page)).toHaveText('#111317');
		await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(17, 19, 23)');

		await page.getByRole('radio', { name: 'Claro' }).check();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
		await expect(canvasValue(page)).toHaveText('#F4F5F7');
		await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(244, 245, 247)');
		// A base component (PathBox, on bg.code) takes the light tokens without knowing the theme.
		await expect(page.getByTestId('path-short')).toHaveCSS(
			'background-color',
			'rgb(240, 242, 245)'
		);

		await page.getByRole('radio', { name: 'Oscuro' }).check();
		await expect(canvasValue(page)).toHaveText('#111317');
		await expect(page.getByTestId('path-short')).toHaveCSS('background-color', 'rgb(20, 22, 26)');
	});
});

test.describe('AiRecommendation (add-ai-folder-explain)', () => {
	const card = (page: Page) => page.getByTestId('ai-recommendations');

	test('shows the folder, the size, the action, the badge and the reason; no checkbox', async ({
		page
	}) => {
		const first = card(page).getByTestId('ai-recommendation').first();
		await expect(first).toContainText('~/Library/Developer/DerivedData');
		await expect(first).toContainText('41,2 GB');
		await expect(first).toContainText('Vaciar su contenido');
		await expect(first).toContainText('Seguro');
		await expect(first).toContainText('Caché de compilación de Xcode');
		// The AI never marks (RF-AI-3): nothing to tick.
		await expect(card(page).getByRole('checkbox')).toHaveCount(0);
	});

	test('a protected one shows only «Revisar» and the padlock', async ({ page }) => {
		const protectedOne = card(page).getByTestId('ai-recommendation').nth(1);
		await expect(protectedOne).toContainText('Protegida');
		await expect(protectedOne).toContainText('Revisar');
		await expect(protectedOne).not.toContainText('Vaciar su contenido');
	});

	test('the folder is a button with an accessible name that goes to it', async ({ page }) => {
		const go = card(page).getByRole('button', {
			name: 'Ir a esta carpeta en el Explorador: ~/Downloads'
		});
		await go.focus();
		await page.keyboard.press('Enter');
		await expect(lastAction(page)).toHaveText('Ir a ~/Downloads');
	});

	test('a long folder is cut in the middle and whole in its title', async ({ page }) => {
		const path = card(page).getByTestId('ai-recommendation').last().locator('.path');
		await expect(path).toHaveAttribute('title', /WindowsTerminal.*Temp$/);
		await expect(path).toContainText('…');
	});
});

test('a ghost button with the accent tone reads as a link (add-ai-folder-explain)', async ({
	page
}) => {
	const accent = page.getByRole('button', { name: 'Ghost accent' });
	const plain = page.getByRole('button', { name: 'Ghost', exact: true });
	const color = (el: import('@playwright/test').Locator) =>
		el.evaluate((node) => getComputedStyle(node).color);
	expect(await color(accent)).not.toBe(await color(plain));
	await accent.click();
	await expect(lastAction(page)).toHaveText('Ghost accent');
});
