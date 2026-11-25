import { expect, test } from '@playwright/test';

// Design system catalog against `vite dev` (add-design-tokens, D7/D8).

test('shows the token names and values', async ({ page }) => {
	await page.goto('/catalog');
	await expect(page.getByRole('heading', { name: 'Sistema de diseño' })).toBeVisible();
	const expected: Record<string, string> = {
		'bg.canvas': '#111317',
		'text.primary': '#E8EAED',
		accent: '#F5B544',
		'kind.dev': '#5B9BF8',
		'usage.free': '#262A31',
		'usage.warning-fill': '#F08A3C',
		'text.inverse-muted': '#3A3F49',
		// Component sizes (add-base-components, D2).
		'icon.14': '14 px',
		'control.check': '18 px',
		'dialog.md': '560 px',
		'bar.md': '14 px',
		// Icicle (add-icicle-explorer, D2).
		'icicle.row-1': '76 px',
		'icicle.label-min': '64 px',
		'tooltip.max': '360 px',
		// Deletion cart (add-deletion-cart).
		'icicle.stripe': '7 px',
		'control.chip-max': '280 px',
		'cart.open-max': '148 px',
		'opacity.other': '0.55'
	};
	for (const [name, value] of Object.entries(expected)) {
		const token = page.locator(`[data-token="${name}"]`);
		await expect(token).toContainText(name);
		await expect(token.getByTestId('value')).toHaveText(value);
	}
	for (const section of ['Tipografía', 'Espaciado', 'Radios', 'Movimiento y elevación']) {
		await expect(page.getByRole('heading', { name: new RegExp(section) })).toBeVisible();
	}
});

test('loads every resource from the app itself', async ({ page, baseURL }) => {
	const foreign: string[] = [];
	const origin = new URL(baseURL!).origin;
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== origin) {
			foreign.push(request.url());
		}
	});
	await page.goto('/catalog');
	await page.waitForLoadState('networkidle');
	expect(foreign).toEqual([]);
});

test('uses the bundled Inter and JetBrains Mono', async ({ page }) => {
	await page.goto('/catalog');
	// In dev the styles are injected by JS: wait for the page before asking for the fonts.
	await expect(page.getByRole('heading', { name: 'Sistema de diseño' })).toBeVisible();
	const fonts = await page.evaluate(async () => {
		await document.fonts.ready;
		const loaded = [...document.fonts]
			.filter((f) => f.status === 'loaded')
			.map((f) => f.family.replace(/"/g, ''));
		return {
			loaded: [...new Set(loaded)],
			inter: document.fonts.check('14px "Inter Variable"'),
			mono: document.fonts.check('12px "JetBrains Mono Variable"')
		};
	});
	expect(fonts.loaded).toEqual(
		expect.arrayContaining(['Inter Variable', 'JetBrains Mono Variable'])
	);
	expect(fonts.inter).toBe(true);
	expect(fonts.mono).toBe(true);
});

test('shows a 0 ms resize duration with reduced motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/catalog');
	await expect(page.getByTestId('resize-duration')).toHaveText('0 ms');
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(page.getByTestId('resize-duration')).toHaveText('450 ms');
});

test('matches the visual reference', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/catalog');
	await expect(page.getByRole('heading', { name: 'Sistema de diseño' })).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	await expect(page).toHaveScreenshot('catalog.png', { fullPage: true });
});
