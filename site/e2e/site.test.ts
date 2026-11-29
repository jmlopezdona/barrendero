// The public website end to end (add-public-site, specs/public-site): two builds served under
// /barrendero by e2e/serve.mjs, one without releases (NONE) and one with the 0.9.0 beta (BETA).
import { expect, test, type Page } from '@playwright/test';

import { en } from '../src/lib/i18n/en.ts';
import { es } from '../src/lib/i18n/es.ts';

const NONE = 'http://localhost:4281/barrendero';
const BETA = 'http://localhost:4282/barrendero';
const ORIGINS = [new URL(NONE).origin, new URL(BETA).origin];

const WINDOWS_UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const LINUX_UA =
	'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

const downloads = (page: Page) => page.locator('.hero .downloads');
const item = (page: Page, os: 'mac' | 'windows') => downloads(page).locator(`.os-${os}`);

/**
 * Clicks the ES | EN selector where it is, as a person would: `locator.click()` scrolls the page
 * first, even though the selector is in the sticky header, and that changes the section in view.
 */
async function clickLanguage(page: Page) {
	const box = (await page.locator('a[data-lang]').boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Scrolls the whole page, so that lazy images and scroll animations are reached. */
async function scrollAll(page: Page) {
	await page.evaluate(async () => {
		for (let y = 0; y <= document.body.scrollHeight; y += 500) {
			window.scrollTo(0, y);
			await new Promise((r) => setTimeout(r, 30));
		}
	});
	await page.waitForLoadState('networkidle');
}

test.describe('language (RF-WEB-1)', () => {
	for (const [locale, lang] of [
		['es-MX', 'es'],
		['es-419', 'es'],
		['de-DE', 'en'],
		['en-GB', 'en']
	] as const) {
		test(`the root takes a ${locale} browser to /${lang}/`, async ({ browser }) => {
			const context = await browser.newContext({ locale });
			const page = await context.newPage();
			await page.goto(`${BETA}/`);
			await expect(page).toHaveURL(`${BETA}/${lang}/`);
			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await context.close();
		});
	}

	test('the root keeps the section and remembers the language chosen', async ({ page }) => {
		// Without smooth scrolling, so that the section in view is the one the page jumped to.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${BETA}/es/#privacy`);
		await clickLanguage(page);
		await expect(page).toHaveURL(`${BETA}/en/#privacy`);
		await page.goto(`${BETA}/#install`);
		await expect(page).toHaveURL(`${BETA}/en/#install`);
	});

	test('the selector keeps the section in view, not a stale #section of the address', async ({
		page
	}) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(`${BETA}/es/`);
		await page
			.getByRole('navigation', { name: es.nav.label })
			.getByRole('link', { name: es.nav.privacy })
			.click();
		await expect(page).toHaveURL(`${BETA}/es/#privacy`);
		await page.evaluate(() => document.getElementById('suggestions')!.scrollIntoView());
		await clickLanguage(page);
		await expect(page).toHaveURL(`${BETA}/en/#suggestions`);
		await page.evaluate(() => window.scrollTo(0, 0));
		await clickLanguage(page);
		await expect(page).toHaveURL(`${BETA}/es/`);
	});

	test('without JavaScript the root offers both languages', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		await page.goto(`${BETA}/`);
		await expect(page.getByRole('link', { name: 'Español' })).toHaveAttribute(
			'href',
			'/barrendero/es/'
		);
		await expect(page.getByRole('link', { name: 'English' })).toHaveAttribute(
			'href',
			'/barrendero/en/'
		);
		await context.close();
	});

	test('the English page is all in English', async ({ page }) => {
		await page.goto(`${BETA}/en/`);
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
		await expect(page).toHaveTitle(en.meta.title);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(en.hero.title);
		await expect(page.getByRole('heading', { name: en.install.title })).toBeVisible();
		await expect(page.locator('.hero img').first()).toHaveAttribute('alt', en.shots.explorer);
		await expect(page.locator('a[data-lang]')).toHaveAccessibleName(en.nav.otherLanguage);
		await expect(page.locator('body')).not.toContainText(es.hero.title);
	});
});

test.describe('content (RF-WEB-2, RF-WEB-3)', () => {
	test('every section, the warning and the links of the foot', async ({ page }) => {
		await page.goto(`${BETA}/es/`);
		for (const title of [
			es.features.title,
			es.explorer.title,
			es.deletion.title,
			es.suggestions.title,
			es.ai.title,
			es.install.title,
			es.privacy.title
		]) {
			await expect(page.getByRole('heading', { name: title })).toBeVisible();
		}
		await expect(page.getByRole('complementary', { name: es.warning.title })).toContainText(
			'el borrado definitivo no se puede deshacer'
		);
		const foot = page.getByRole('contentinfo');
		for (const file of ['LICENSE', 'SECURITY.md', 'THIRD-PARTY-NOTICES.md']) {
			await expect(foot.locator(`a[href$="/blob/main/${file}"]`)).toHaveCount(1);
		}
		await expect(foot.locator('a[href="https://github.com/jmlopezdona/barrendero"]')).toHaveCount(
			1
		);
		// «Invitar a un café» has its own block at the end, not only a link in the foot.
		const coffee = page.getByRole('complementary', { name: es.closing.coffeeTitle });
		await expect(coffee.getByRole('link', { name: es.closing.coffeeButton })).toHaveAttribute(
			'href',
			'https://ko-fi.com/jmlopezdona'
		);
	});

	test('the screenshots follow the page language and the theme', async ({ browser }) => {
		for (const theme of ['dark', 'light'] as const) {
			const context = await browser.newContext({ colorScheme: theme });
			const page = await context.newPage();
			await page.goto(`${BETA}/en/`);
			const shown = page.locator('.hero img:visible');
			await expect(shown).toHaveCount(1);
			await expect(shown).toHaveAttribute('src', `/barrendero/shots/explorer-${theme}-en.png`);
			await context.close();
		}
	});
});

test.describe('theme switch (RF-WEB-6)', () => {
	const toggle = (page: Page) => page.locator('[data-theme-toggle]');
	const theme = (page: Page) => page.locator('html').getAttribute('data-theme');
	const stored = (page: Page) => page.evaluate(() => localStorage.getItem('barrendero.site.theme'));

	test('switches to light and back, the screenshots too, and remembers it', async ({ page }) => {
		await page.goto(`${BETA}/es/`);
		await expect(toggle(page)).toHaveAccessibleName(es.nav.themeToLight);
		await toggle(page).click();
		expect(await theme(page)).toBe('light');
		expect(await stored(page)).toBe('light');
		await expect(toggle(page)).toHaveAccessibleName(es.nav.themeToDark);
		await expect(page.locator('.hero img:visible')).toHaveAttribute(
			'src',
			'/barrendero/shots/explorer-light-es.png'
		);
		const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
		// Remembered, and applied before the page is painted.
		await page.reload();
		expect(await theme(page)).toBe('light');
		expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
			background
		);
		// Back to the system's theme (dark): the choice is forgotten.
		await toggle(page).click();
		expect(await theme(page)).toBeNull();
		expect(await stored(page)).toBeNull();
		await expect(page.locator('.hero img:visible')).toHaveAttribute(
			'src',
			'/barrendero/shots/explorer-dark-es.png'
		);
	});

	test('with the system in light, it offers the dark theme', async ({ browser }) => {
		const context = await browser.newContext({ colorScheme: 'light' });
		const page = await context.newPage();
		await page.goto(`${BETA}/en/`);
		await expect(toggle(page)).toHaveAccessibleName(en.nav.themeToDark);
		await toggle(page).click();
		expect(await theme(page)).toBe('dark');
		await context.close();
	});

	test('without JavaScript there is no switch', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		await page.goto(`${BETA}/es/`);
		await expect(toggle(page)).toBeHidden();
		await context.close();
	});
});

test.describe('downloads (RF-WEB-4)', () => {
	test('a published beta: both installers, its version and «beta»', async ({ page }) => {
		await page.goto(`${BETA}/es/`);
		const mac = item(page, 'mac').getByRole('link');
		const windows = item(page, 'windows').getByRole('link');
		await expect(mac).toHaveAttribute(
			'href',
			'https://github.com/jmlopezdona/barrendero/releases/download/v0.9.0/Barrendero_0.9.0_macos_universal.dmg'
		);
		await expect(windows).toHaveAttribute('href', /Barrendero_0\.9\.0_windows_x64-setup\.exe$/);
		await expect(downloads(page)).toContainText('Versión 0.9.0');
		await expect(downloads(page)).toContainText('beta');
		await expect(
			downloads(page).getByRole('link', { name: es.downloads.allReleases })
		).toHaveAttribute('href', 'https://github.com/jmlopezdona/barrendero/releases');
	});

	test('no releases: both disabled, «Próximamente», no link and not in the tab order', async ({
		page
	}) => {
		await page.goto(`${NONE}/es/`);
		for (const os of ['mac', 'windows'] as const) {
			const button = item(page, os).locator('[aria-disabled="true"]');
			await expect(button).toContainText('Próximamente');
			await expect(button).not.toHaveAttribute('href');
			await expect(button).not.toHaveAttribute('tabindex');
		}
		await expect(item(page, 'mac').locator('a')).toHaveCount(0);
		await expect(downloads(page)).not.toContainText('Versión');
		await expect(
			downloads(page).getByRole('link', { name: es.downloads.allReleases })
		).toBeVisible();
	});

	for (const [ua, first, os] of [
		[WINDOWS_UA, 'windows', 'windows'],
		[LINUX_UA, 'mac', null]
	] as const) {
		test(`from ${os ?? 'Linux'}, ${os ? 'its button goes first' : 'both weigh the same'}`, async ({
			browser
		}) => {
			const context = await browser.newContext({ userAgent: ua });
			const page = await context.newPage();
			await page.goto(`${BETA}/es/`);
			if (os) await expect(page.locator('html')).toHaveAttribute('data-os', os);
			else await expect(page.locator('html')).not.toHaveAttribute('data-os');
			const x = async (o: 'mac' | 'windows') => (await item(page, o).boundingBox())!.x;
			const other = first === 'mac' ? 'windows' : 'mac';
			expect(await x(first)).toBeLessThan(await x(other));
			const background = (o: 'mac' | 'windows') =>
				item(page, o)
					.locator('.button')
					.evaluate((el) => getComputedStyle(el).backgroundColor);
			if (os) expect(await background('windows')).not.toBe(await background('mac'));
			else expect(await background('windows')).toBe(await background('mac'));
			await context.close();
		});
	}
});

test.describe('privacy (RF-WEB-5)', () => {
	test('no request leaves the site and no cookie is set', async ({ page, context }) => {
		const requests: string[] = [];
		page.on('request', (r) => requests.push(r.url()));
		await page.goto(`${BETA}/`);
		await expect(page).toHaveURL(`${BETA}/es/`);
		await scrollAll(page);
		await page.goto(`${BETA}/en/`);
		await scrollAll(page);
		const outside = requests.filter(
			(url) => !url.startsWith('data:') && !ORIGINS.includes(new URL(url).origin)
		);
		expect(outside).toEqual([]);
		expect(await context.cookies()).toEqual([]);
	});
});

test.describe('accessibility and theme (RF-WEB-6)', () => {
	test('with «reduce motion», nothing is animated', async ({ browser }) => {
		const context = await browser.newContext({ reducedMotion: 'reduce' });
		const page = await context.newPage();
		await page.goto(`${BETA}/es/`);
		const animations = await page.evaluate(() =>
			[...document.querySelectorAll('.site-reveal, .hero figure')].map(
				(el) => getComputedStyle(el).animationName
			)
		);
		expect(animations.length).toBeGreaterThan(5);
		expect(animations.every((name) => name === 'none')).toBe(true);
		await context.close();
	});

	test('Tab reaches the links and the theme switch, never a disabled button', async ({ page }) => {
		await page.goto(`${NONE}/es/`);
		const seen: string[] = [];
		for (let i = 0; i < 12; i += 1) {
			await page.keyboard.press('Tab');
			seen.push(
				await page.evaluate(() => {
					const el = document.activeElement as HTMLElement;
					return `${el.tagName}:${el.getAttribute('aria-disabled') ?? ''}:${el.textContent?.trim().slice(0, 30)}`;
				})
			);
		}
		expect(seen[0]).toContain(es.nav.skip);
		expect(seen.some((s) => s.includes('ES | EN') || s.includes('ES|EN'))).toBe(true);
		expect(seen.some((s) => s.includes(es.downloads.allReleases))).toBe(true);
		// Links, and the theme switch as the only button.
		expect(seen.filter((s) => s.startsWith('BUTTON:'))).toHaveLength(1);
		expect(seen.every((s) => s.startsWith('A:') || s.startsWith('BUTTON:'))).toBe(true);
		expect(seen.some((s) => s.includes(':true:'))).toBe(false);
	});

	test('an unknown address shows the 404 in both languages', async ({ page }) => {
		const response = await page.goto(`${BETA}/no-such-page/`);
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: es.notFound.title })).toBeVisible();
		await expect(page.getByRole('heading', { name: en.notFound.title })).toBeVisible();
	});
});

test.describe('reference screenshots', () => {
	for (const theme of ['dark', 'light'] as const) {
		test(`the top of the page in the ${theme} theme`, async ({ browser }) => {
			const context = await browser.newContext({
				colorScheme: theme,
				reducedMotion: 'reduce',
				viewport: { width: 1440, height: 900 },
				locale: 'es-ES'
			});
			const page = await context.newPage();
			await page.goto(`${BETA}/es/`);
			await page.evaluate(() => document.fonts.ready);
			await page.locator('.hero img:visible').evaluate((img: HTMLImageElement) => img.decode());
			await expect(page).toHaveScreenshot(`portada-${theme}.png`, { animations: 'disabled' });
			await context.close();
		});
	}
});
