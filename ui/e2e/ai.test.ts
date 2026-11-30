import { expect, test, type Page } from '@playwright/test';

// «¿Qué es esto?» and «Inteligencia Artificial» in Settings (add-ai-folder-explain, RF-AI-1..4,
// RF-SET-5) against the production build with the simulated backend: `?ai=` plays Claude Code,
// `&aiOn` turns the AI on, `&aiDelay=` is how long a query takes, `&aiFail=` how it fails and
// `&aiReports` starts with a saved report. References: docs/design-hifi/06.5–06.7 and 08–08.6.

const MAC = '/scan/%2F?scan=instant';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows';

const panel = (page: Page) => page.getByTestId('children-panel');
const list = (page: Page) => panel(page).getByRole('listbox');
const row = (page: Page, name: string) =>
	list(page).getByRole('option', { name: new RegExp(`^(Fichero )?${escape(name)},`) });
const block = (page: Page, name: string) =>
	page
		.getByRole('group', { name: 'Mapa de carpetas' })
		.getByRole('button', { name: new RegExp(`^${escape(name)},`) });
const menu = (page: Page) => page.getByTestId('context-menu');
const whatIsThis = (page: Page) => menu(page).getByRole('menuitem', { name: /^¿Qué es esto\?/ });
const dialog = (page: Page) => page.getByRole('dialog', { name: /^¿Qué es «/ });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Ajustes' });
const cardAi = (page: Page) => page.getByTestId('selection-ai');
const cartTotal = (page: Page) => page.getByTestId('cart-bar').getByTestId('cart-total');

function escape(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function open(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await expect(panel(page)).toBeVisible();
}

async function enter(page: Page, ...names: string[]) {
	for (const name of names) {
		await row(page, name).click();
		await expect(panel(page).getByRole('heading')).toHaveText(`Dentro de ${name}`);
	}
}

/** Opens «¿Qué es esto?» of a child of the focus from its row's menu. */
async function ask(page: Page, name: string) {
	await row(page, name).click({ button: 'right' });
	await whatIsThis(page).click();
	await expect(dialog(page)).toBeVisible();
}

async function screenshot(page: Page, name: string) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, { animations: 'disabled' });
}

async function openSettings(page: Page) {
	await page.getByRole('button', { name: 'Ajustes' }).first().click();
	await expect(settings(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1060 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.describe('Settings › Inteligencia Artificial', () => {
	test('off by default, with what is sent and no token field (06.5)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/');
		await openSettings(page);
		const section = settings(page).getByTestId('settings-ai');
		await expect(section.getByRole('heading')).toHaveText('Inteligencia Artificial');
		await expect(section.getByRole('checkbox', { name: 'Usar Claude' })).not.toBeChecked();
		await expect(section).toContainText('nunca el contenido de los ficheros');
		await expect(settings(page).getByRole('textbox')).toHaveCount(0);
		await expect(section.getByRole('radio')).toHaveCount(0);
		await screenshot(page, 'ai-settings-off.png');
	});

	test('on: Claude Code signed in and Opus by default, remembered (06.6)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/');
		await openSettings(page);
		const section = settings(page).getByTestId('settings-ai');
		await section.getByRole('checkbox', { name: 'Usar Claude' }).check();
		await expect(section.getByTestId('settings-ai-status')).toHaveText(
			'Claude Code 2.1.332 · sesión iniciada (Max)'
		);
		await expect(section.getByRole('radio', { name: 'Opus' })).toBeChecked();
		await screenshot(page, 'ai-settings-ready.png');
		await section.getByRole('radio', { name: 'Haiku' }).check();
		await page.reload();
		await openSettings(page);
		await expect(settings(page).getByRole('radio', { name: 'Haiku' })).toBeChecked();
		await expect(settings(page).getByRole('checkbox', { name: 'Usar Claude' })).toBeChecked();
	});

	test('without Claude Code on Windows: how to install it and «Comprobar de nuevo» (06.7)', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/?drives=windows&aiOn&ai=notInstalled');
		await openSettings(page);
		const status = settings(page).getByTestId('settings-ai-status');
		await expect(status).toContainText('No se encuentra Claude Code');
		await expect(status).toContainText('instalador para Windows');
		await expect(status).toContainText('npm install -g @anthropic-ai/claude-code');
		await expect(status.getByRole('button', { name: 'Comprobar de nuevo' })).toBeVisible();
		await screenshot(page, 'ai-settings-not-installed-windows.png');
	});

	test('not signed in names Terminal and the command', async ({ page }) => {
		await page.goto('/?aiOn&ai=notLoggedIn');
		await openSettings(page);
		const status = settings(page).getByTestId('settings-ai-status');
		await expect(status).toContainText('Claude Code no tiene la sesión iniciada');
		await expect(status).toContainText('Terminal');
	});
});

test.describe('«¿Qué es esto?» in the menu', () => {
	test('not offered with the AI off', async ({ page }) => {
		await open(page, MAC);
		await enter(page, 'Users', 'jomalopez', 'Library');
		await block(page, 'Developer').click({ button: 'right' });
		await expect(menu(page)).toBeVisible();
		await expect(whatIsThis(page)).toHaveCount(0);
	});

	test('last, after a separator, on a folder with the AI on (08)', async ({ page }) => {
		await open(page, `${MAC}&aiOn`);
		await enter(page, 'Users', 'jomalopez', 'Library');
		await block(page, 'Developer').click({ button: 'right' });
		await expect(menu(page).getByRole('menuitem').last()).toHaveAccessibleName(/^¿Qué es esto\?/);
		await expect(menu(page).getByRole('separator').last()).toBeVisible();
		await screenshot(page, 'ai-menu.png');
	});

	test('on a protected folder too, never on a large file', async ({ page }) => {
		await open(page, `${MAC}&aiOn`);
		await enter(page, 'Users');
		await row(page, 'jomalopez').click({ button: 'right' });
		await expect(whatIsThis(page)).toBeVisible();
		await page.keyboard.press('Escape');
		await enter(page, 'jomalopez', 'Downloads');
		await row(page, 'entrevista-completa.mov').click({ button: 'right' });
		await expect(menu(page)).toBeVisible();
		await expect(whatIsThis(page)).toHaveCount(0);
	});
});

test.describe('the report', () => {
	test('asking, with the time and «Cancelar»; Esc cancels and nothing is saved (08.1)', async ({
		page
	}) => {
		await open(page, `${MAC}&aiOn&aiDelay=20000`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		await expect(dialog(page).getByTestId('ai-asking')).toContainText(
			'Preguntando a Claude (Opus)…'
		);
		// improve-dialog-close-and-focus: the focus is on the dialog, nothing highlighted.
		await expect(dialog(page)).toBeFocused();
		await screenshot(page, 'ai-asking.png');
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeHidden();
		await row(page, 'jomalopez').click({ button: 'right' });
		await page.keyboard.press('Escape');
		await expect(cardAi(page)).toHaveCount(0);
	});

	test('the X cancels the question like «Cancelar» (improve-dialog-close-and-focus)', async ({
		page
	}) => {
		await open(page, `${MAC}&aiOn&aiDelay=3000`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		await expect(dialog(page).getByTestId('ai-asking')).toBeVisible();
		await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
		await expect(dialog(page)).toBeHidden();
		// Nothing was saved: after the time the answer would have taken, the card has no report.
		await page.waitForTimeout(3500);
		await row(page, 'jomalopez').click();
		await expect(cardAi(page)).toHaveCount(0);
	});

	test('the answer checked against the scan: protected, dropped, nothing marked (08.2)', async ({
		page
	}) => {
		await open(page, `${MAC}&aiOn&aiDelay=0`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		const report = dialog(page).getByTestId('ai-report');
		await expect(report).toContainText('Claude Opus 5.5 · ahora');
		await expect(report).toContainText('Es tu carpeta personal');
		const recs = report.getByTestId('ai-recommendation');
		await expect(recs).toHaveCount(6);
		await expect(recs.first()).toContainText('~/Library/Developer/DerivedData');
		await expect(recs.first()).toContainText('Vaciar su contenido');
		const downloads = recs.filter({ hasText: '~/Downloads' });
		await expect(downloads).toContainText('Protegida');
		await expect(downloads).not.toContainText('Vaciar su contenido');
		await expect(report).toContainText('Se descartó 1 recomendación que no está en el análisis.');
		await expect(report).toContainText('Barrendero no marca ni borra nada');
		// RF-AI-3: nothing to tick, and «Para borrar» does not change.
		await expect(dialog(page).getByRole('checkbox')).toHaveCount(0);
		await screenshot(page, 'ai-report.png');
		await dialog(page).getByRole('button', { name: 'Cerrar', exact: true }).last().click();
		await expect(cartTotal(page)).toHaveText(/^0\sB$/);
		// Saved: the card offers it now.
		await expect(cardAi(page)).toHaveText('Informe de Claude · ahora');
	});

	test('a recommendation takes the Explorer to its folder', async ({ page }) => {
		await open(page, `${MAC}&aiOn&aiDelay=0`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		await dialog(page)
			.getByRole('button', { name: /^Ir a esta carpeta en el Explorador: ~\/Library\/Caches$/ })
			.click();
		await expect(dialog(page)).toBeHidden();
		await expect(panel(page).getByRole('heading')).toHaveText('Dentro de Caches');
	});

	test('saved two days ago, reopened from the card, out of date (08.3)', async ({ page }) => {
		await open(page, `${MAC}&aiReports`);
		await enter(page, 'Users', 'jomalopez');
		await expect(cardAi(page)).toHaveText('Informe de Claude · hace 2 días');
		await cardAi(page).click();
		const report = dialog(page).getByTestId('ai-report');
		await expect(report).toContainText('hace 2 días · sobre el análisis del');
		await expect(report.getByTestId('ai-stale')).toContainText('La carpeta ha cambiado');
		await screenshot(page, 'ai-saved.png');
		// With the AI off, the saved report still opens; Esc gives the focus back to the line.
		await page.keyboard.press('Escape');
		await expect(cardAi(page)).toBeFocused();
	});

	test('«Ver lo que se envió»: the digest, no contents (08.4)', async ({ page }) => {
		await open(page, `${MAC}&aiOn&aiDelay=0`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		await dialog(page).getByRole('button', { name: 'Ver lo que se envió' }).click();
		const sent = dialog(page).getByTestId('ai-sent');
		await expect(sent).toContainText('"task": "explainFolder"');
		await expect(sent).toContainText('"path": "~"');
		await screenshot(page, 'ai-sent.png');
		await dialog(page).getByRole('button', { name: 'Volver al informe' }).click();
		await expect(dialog(page).getByTestId('ai-report')).toBeVisible();
	});

	test('«Volver a preguntar» asks again', async ({ page }) => {
		await open(page, `${MAC}&aiOn&aiDelay=1500`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		await expect(dialog(page).getByTestId('ai-report')).toBeVisible();
		await dialog(page).getByRole('button', { name: 'Volver a preguntar' }).click();
		await expect(dialog(page).getByTestId('ai-asking')).toBeVisible();
		await expect(dialog(page).getByTestId('ai-report')).toBeVisible();
	});
});

test.describe('errors', () => {
	test('not signed in on macOS: Terminal, the command and Claude Code’s message (08.5)', async ({
		page
	}) => {
		await open(page, `${MAC}&aiOn&ai=notLoggedIn&aiDelay=0`);
		await enter(page, 'Users', 'jomalopez');
		await ask(page, 'Library');
		const error = dialog(page).getByTestId('ai-error');
		await expect(error).toContainText('Claude Code no tiene la sesión iniciada');
		await expect(error).toContainText('Abre Terminal');
		await expect(error).toContainText('Not logged in · Please run /login');
		await expect(dialog(page)).toBeFocused();
		await screenshot(page, 'ai-not-logged-in.png');
	});

	test('not installed on Windows: «Abrir Ajustes» opens Settings (08.6)', async ({ page }) => {
		await open(page, `${WINDOWS_C}&aiOn&ai=notInstalled&aiDelay=0`);
		await enter(page, 'Users', 'jomalopez', 'AppData');
		await ask(page, 'Local');
		const error = dialog(page).getByTestId('ai-error');
		await expect(error).toContainText('No se encuentra Claude Code');
		await expect(error).toContainText('instalador para Windows');
		await screenshot(page, 'ai-not-installed-windows.png');
		await dialog(page).getByRole('button', { name: 'Abrir Ajustes' }).click();
		await expect(settings(page)).toBeVisible();
	});

	test('a failure once, then «Reintentar» gives the report', async ({ page }) => {
		await open(page, `${MAC}&aiOn&aiDelay=0&aiFail=usageLimit&aiFailOnce`);
		await enter(page, 'Users');
		await ask(page, 'jomalopez');
		await expect(dialog(page).getByTestId('ai-error')).toContainText('límite de uso');
		await dialog(page).getByRole('button', { name: 'Reintentar' }).click();
		await expect(dialog(page).getByTestId('ai-report')).toBeVisible();
	});

	test('Windows: the report of AppData\\Local with backslashes', async ({ page }) => {
		await open(page, `${WINDOWS_C}&aiOn&aiDelay=0`);
		await enter(page, 'Users', 'jomalopez', 'AppData');
		await ask(page, 'Local');
		await expect(dialog(page).getByTestId('ai-recommendation').first()).toContainText(
			'~\\AppData\\Local\\Temp'
		);
	});
});
