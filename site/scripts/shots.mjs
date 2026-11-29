// `pnpm site:shots` (add-public-site, D8): screenshots of the app for the website, taken from the
// production build of ui/ with the simulated backend and the made-up tree (`?tree=demo`), in the
// dark and light themes and in Spanish and English. Writes site/static/shots/, which is versioned:
// look at the result before committing it, as with docs/design-hifi/.
//
//   pnpm site:shots                 build ui/ and take every screenshot
//   pnpm site:shots --skip-build    reuse the current ui/build/
//   pnpm site:shots --only ai       only the screenshots whose name starts with `ai`
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const UI = resolve(SITE, '../ui');
const OUT = resolve(SITE, 'static/shots');

const args = process.argv.slice(2);
const skipBuild = args.includes('--skip-build');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const THEMES = /** @type {const} */ (['dark', 'light']);
const LANGS = /** @type {const} */ (['es', 'en']);
const SIZE = { width: 1440, height: 900 };

/** The few texts of the app the screenshots click on, in each language. */
const TEXT = {
	es: {
		review: 'Revisar y borrar…',
		whatIsThis: /^¿Qué es esto\?/,
		mark: (/** @type {string} */ name) => `Marcar ${name} para borrar`
	},
	en: {
		review: 'Review and delete…',
		whatIsThis: /^What is this\?/,
		mark: (/** @type {string} */ name) => `Mark ${name} for deletion`
	}
};

/** @param {string} text */
function escape(text) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** @param {import('@playwright/test').Page} page @param {string} name */
const row = (page, name) =>
	page
		.getByTestId('children-panel')
		.getByRole('listbox')
		.getByRole('option', { name: new RegExp(`^(\\S+ )?${escape(name)},`) });

/** @param {import('@playwright/test').Page} page @param {string[]} names */
async function enter(page, ...names) {
	for (const name of names) {
		await row(page, name).click();
		await page
			.getByTestId('children-panel')
			.getByRole('heading', { name: new RegExp(`${escape(name)}$`) })
			.waitFor();
	}
}

/** @param {import('@playwright/test').Page} page @param {string} url */
async function explorer(page, url) {
	await page.goto(url);
	await page.waitForURL(/\/explore\/1/);
	await page.getByTestId('children-panel').waitFor();
}

/**
 * Each screenshot: its name, the URL of the app (without the language and theme) and what to do
 * before taking it.
 * @type {{ name: string, url: string, height?: number, prepare?: (page: import('@playwright/test').Page, lang: 'es' | 'en') => Promise<void> }[]}
 */
const SHOTS = [
	{ name: 'explorer', url: '/scan/%2F?scan=instant&tree=demo&viz=treemap' },
	{ name: 'icicle', url: '/scan/%2F?scan=instant&tree=demo&viz=icicle' },
	{
		name: 'delete',
		url: '/scan/%2F?scan=instant&tree=demo&viz=treemap',
		prepare: async (page, lang) => {
			await enter(page, 'Users', 'lucia', 'Library');
			for (const name of ['Developer', 'Caches'])
				await page.getByRole('checkbox', { name: TEXT[lang].mark(name) }).click();
			await page.getByTestId('cart-bar').getByRole('button', { name: TEXT[lang].review }).click();
			await page.getByRole('dialog').waitFor();
		}
	},
	{
		name: 'suggestions',
		url: '/scan/%2F?scan=instant&tree=demo&viz=treemap',
		prepare: async (page) => {
			await page.getByTestId('explore-suggestions').click();
			await page.getByTestId('suggestions').waitFor();
		}
	},
	{
		name: 'ai',
		url: '/scan/%2F?scan=instant&tree=demo&viz=treemap&aiOn&aiDelay=0',
		prepare: async (page, lang) => {
			await enter(page, 'Users', 'lucia');
			await row(page, 'Library').click({ button: 'right' });
			await page
				.getByTestId('context-menu')
				.getByRole('menuitem', { name: TEXT[lang].whatIsThis })
				.click();
			await page.getByRole('dialog').getByText('DerivedData').first().waitFor();
		}
	},
	// Drives has little on it: a shorter window, without the empty half.
	{ name: 'drives', url: '/?drives=windows', height: 520 }
];

/** A free TCP port on this machine. */
function freePort() {
	return new Promise((done, fail) => {
		const server = createServer();
		server.on('error', fail);
		server.listen(0, () => {
			const address = server.address();
			const port = typeof address === 'object' && address ? address.port : 0;
			server.close(() => done(port));
		});
	});
}

/** @param {string} url */
async function waitFor(url) {
	for (let i = 0; i < 100; i += 1) {
		try {
			if ((await fetch(url)).ok) return;
		} catch {
			// not up yet
		}
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new Error(`the preview server at ${url} did not start`);
}

/** @param {import('@playwright/test').Page} page @param {string} path */
async function settle(page, path) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await page.waitForTimeout(300);
	await page.screenshot({ path, animations: 'disabled' });
	console.log(`shots: ${path.slice(SITE.length + 1)}`);
}

async function main() {
	if (!skipBuild) {
		const build = spawnSync('pnpm', ['--filter', 'ui', 'build'], { stdio: 'inherit' });
		if (build.status !== 0) process.exit(build.status ?? 1);
	}
	const port = await freePort();
	const origin = `http://localhost:${port}`;
	const server = spawn(
		'pnpm',
		['exec', 'vite', 'preview', '--port', String(port), '--strictPort'],
		{ cwd: UI, stdio: 'ignore', detached: process.platform !== 'win32' }
	);
	mkdirSync(OUT, { recursive: true });
	const browser = await chromium.launch();
	try {
		await waitFor(origin);
		for (const shot of SHOTS.filter((s) => !only || s.name.startsWith(only))) {
			for (const theme of THEMES) {
				for (const lang of LANGS) {
					const context = await browser.newContext({
						viewport: { ...SIZE, height: shot.height ?? SIZE.height },
						deviceScaleFactor: 2,
						colorScheme: theme,
						reducedMotion: 'reduce',
						locale: lang === 'es' ? 'es-ES' : 'en-US'
					});
					const page = await context.newPage();
					const glue = shot.url.includes('?') ? '&' : '?';
					const url = `${origin}${shot.url}${glue}lang=${lang}&theme=${theme}`;
					if (shot.url.startsWith('/scan/')) await explorer(page, url);
					else await page.goto(url);
					await shot.prepare?.(page, lang);
					await settle(page, resolve(OUT, `${shot.name}-${theme}-${lang}.png`));
					await context.close();
				}
			}
		}
		// The image for social networks (Open Graph), one per language, in the dark theme.
		if (!only || 'og'.startsWith(only)) {
			for (const lang of LANGS) {
				const context = await browser.newContext({
					viewport: { width: 1200, height: 630 },
					colorScheme: 'dark',
					reducedMotion: 'reduce',
					locale: lang === 'es' ? 'es-ES' : 'en-US'
				});
				const page = await context.newPage();
				await explorer(page, `${origin}${SHOTS[0].url}&lang=${lang}&theme=dark`);
				await settle(page, resolve(OUT, `og-${lang}.png`));
				await context.close();
			}
		}
	} finally {
		await browser.close();
		if (process.platform === 'win32')
			spawnSync('taskkill', ['/pid', String(server.pid), '/t', '/f']);
		else if (server.pid) process.kill(-server.pid);
	}
}

await main();
