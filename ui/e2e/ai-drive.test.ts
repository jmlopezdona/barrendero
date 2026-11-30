import { expect, test, type Page } from '@playwright/test';

// «Sugerencias de Claude» (add-ai-drive-analysis, RF-AI-5) against the production build with the
// simulated backend: the analysis of the drive of ui/fixtures/ai/drive-*.json, checked like the
// backend (DerivedData repeats a rule, ~/Parallels is not in the tree), never selected unless the
// user does it, in the same summary and confirmation as the rules. Nothing on the disk is
// touched. References: docs/design-hifi/04.9–04.14, at the size of the boards.

const MAC = '/scan/%2F?scan=instant&trashBefore';
const WINDOWS_C = '/scan/C%3A%5C?scan=instant&drives=windows&trashBefore';

const access = (page: Page) => page.getByTestId('explore-suggestions');
const screen = (page: Page) => page.getByTestId('suggestions');
const section = (page: Page) => page.getByTestId('suggestions-claude');
const summary = (page: Page) =>
	page.getByRole('complementary', { name: 'Resumen de lo seleccionado' });
const status = (page: Page) => summary(page).getByRole('status');
const card = (page: Page, title: string) =>
	page.getByRole('checkbox', { name: title, exact: true });
const analyze = (page: Page) =>
	section(page).getByRole('button', { name: 'Analizar la unidad con Claude' });
const again = (page: Page) =>
	section(page).getByRole('button', { name: 'Volver a analizar con Claude' });
const dialog = (page: Page) => page.getByRole('dialog');
const notice = (page: Page) => page.getByTestId('explore-notice');

async function openSuggestions(page: Page, url: string) {
	await page.goto(url);
	await expect(page).toHaveURL(/\/explore\/1$/);
	await access(page).click();
	await expect(screen(page)).toBeVisible();
	await expect(summary(page)).toBeVisible();
}

async function screenshot(
	page: Page,
	name: string,
	{ mask = [], fullPage = true }: { mask?: string[]; fullPage?: boolean } = {}
) {
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, {
		animations: 'disabled',
		fullPage,
		mask: mask.map((id) => page.getByTestId(id))
	});
}

/** What the simulated backend was asked to delete. */
async function deleted(page: Page): Promise<string[]> {
	const actions = await page.evaluate(() => window.__barrenderoMockActions ?? []);
	return actions.filter((a) => a.action === 'delete').map((a) => a.path);
}

test.describe('the section of Claude', () => {
	test.use({ viewport: { width: 1280, height: 1000 } });

	test('without the AI the screen is as before: no section', async ({ page }) => {
		await openSuggestions(page, MAC);
		await expect(card(page, 'Xcode DerivedData')).toBeVisible();
		await expect(section(page)).toHaveCount(0);
		await expect(status(page)).toContainText('4 de 5 sugerencias');
	});

	test('without an analysis: what is sent and «Analizar la unidad con Claude» (04.9)', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 1240 });
		await openSuggestions(page, `${MAC}&aiOn`);
		await expect(section(page).getByRole('heading', { level: 2 })).toHaveText(
			'Sugerencias de Claude'
		);
		await expect(section(page)).toContainText('nunca el contenido de los ficheros');
		await expect(analyze(page)).toBeEnabled();
		// After the rules and before the Trash.
		const order = await page
			.locator('[data-testid="suggestions"] section')
			.evaluateAll((all) =>
				all.map((s) => s.getAttribute('data-testid') ?? s.getAttribute('data-group'))
			);
		expect(order).toEqual(['dev', 'caches', 'suggestions-claude', 'suggestions-trash']);
		await screenshot(page, '04.9-claude-sin-informe.png');
	});

	test('analyzing: the rest of the screen still works (04.10)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 1240 });
		await openSuggestions(page, `${MAC}&aiOn&aiDelay=60000`);
		await analyze(page).click();
		const running = page.getByTestId('claude-running');
		await expect(running.getByRole('status')).toContainText(
			'Analizando la unidad con Claude (Opus)…'
		);
		await expect(running.getByRole('progressbar')).toBeVisible();
		await card(page, 'Archivos de Xcode').check();
		await expect(status(page)).toContainText('5 de 5 sugerencias');
		await screenshot(page, '04.10-claude-analizando.png', { mask: ['claude-elapsed'] });
		await running.getByRole('button', { name: 'Cancelar' }).click();
		await expect(running).toHaveCount(0);
		await expect(analyze(page)).toBeVisible();
	});

	test('with a report: selected only by hand, and in the summary (04.11)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 1740 });
		await openSuggestions(page, `${MAC}&aiOn&aiDrive=saved`);
		const report = page.getByTestId('claude-report');
		await expect(report).toContainText('Macintosh HD tiene 776 GB en uso');
		await expect(report).toContainText('Claude Opus 5.5 · hace 3 h');
		await expect(card(page, 'Instaladores')).not.toBeChecked();
		await expect(card(page, 'Docker')).not.toBeChecked();
		await expect(status(page)).toContainText('4 de 7 sugerencias');
		// /private (protected) and archivo-2022 (move) have no checkbox.
		for (const name of ['private', 'archivo-2022']) {
			await expect(card(page, name)).toHaveCount(0);
		}
		await expect(section(page).locator('[data-claude]')).toHaveCount(4);
		await expect(section(page)).toContainText('Protegida: no se puede borrar');
		await card(page, 'Instaladores').check();
		await expect(status(page)).toContainText('5 de 7 sugerencias');
		await expect(status(page)).toContainText('Incluye 1 sugerencia de Claude');
		await screenshot(page, '04.11-claude-informe.png');
	});

	test('«Solo las seguras» and «Ninguna» never select Claude', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDrive=saved`);
		await card(page, 'Instaladores').check();
		await summary(page).getByRole('button', { name: 'Solo las seguras' }).click();
		await expect(card(page, 'Instaladores')).not.toBeChecked();
		await expect(card(page, 'Xcode DerivedData')).toBeChecked();
		await card(page, 'Docker').check();
		await summary(page).getByRole('button', { name: 'Ninguna' }).click();
		await expect(card(page, 'Docker')).not.toBeChecked();
		await expect(status(page)).toContainText('0 de 7 sugerencias');
	});

	test('out of date, with what was left out (04.12)', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 1700 });
		await openSuggestions(page, `${MAC}&aiOn&aiDrive=stale`);
		await expect(page.getByTestId('claude-stale')).toHaveText(
			'La unidad ha cambiado desde el análisis de Claude: hay 80,0 GB menos en uso. Puede que las recomendaciones no estén al día.'
		);
		await expect(page.getByTestId('claude-dropped')).toHaveText(
			'Se descartaron 2 recomendaciones: 1 ya la sugieren las reglas y 1 no está en el análisis.'
		);
		await expect(page.getByTestId('claude-report')).toContainText('hace 5 días');
		await expect(again(page)).toBeVisible();
		await screenshot(page, '04.12-claude-desfasado.png');
	});

	test('the confirmation lists the row of Claude; deleting it and undoing (04.13)', async ({
		page
	}) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDrive=saved`);
		await card(page, 'node_modules (3 carpetas)').uncheck();
		await card(page, 'Cachés del simulador de iOS').uncheck();
		await card(page, 'Instaladores').check();
		await summary(page).getByRole('button', { name: 'Revisar y borrar…' }).click();
		await expect(dialog(page)).toBeVisible();
		await expect(dialog(page).getByRole('heading', { level: 2 })).toContainText(
			'Borrar 3 sugerencias'
		);
		const rows = page.getByTestId('delete-paths').getByRole('listitem');
		await expect(rows).toHaveCount(3);
		await expect(rows.nth(2)).toContainText(
			'Sugerencia de Claude, Instaladores, ~/Downloads/Instaladores'
		);
		await expect(rows.nth(2).locator('.mark')).toHaveCount(1);
		// A dialog over the board's window (1280 × 1000), as 04.13.
		await screenshot(page, '04.13-claude-confirmar.png', { fullPage: false });
		await dialog(page).getByRole('button', { name: 'Mover a la Papelera' }).click();
		await expect(dialog(page)).toHaveCount(0);
		expect(await deleted(page)).toContain('/Users/jomalopez/Downloads/Instaladores');
		// Gone from the analysis after deleting it, and out of the selection.
		await expect(card(page, 'Instaladores')).toHaveCount(0);
		await expect(status(page)).not.toContainText('Claude');
		await notice(page).getByRole('button', { name: 'Deshacer' }).click();
		await expect(notice(page)).toContainText('Restaurado');
		await expect(card(page, 'Instaladores')).toBeVisible();
		await expect(card(page, 'Instaladores')).not.toBeChecked();
	});

	test('Windows 11 without a session: how to sign in, with PowerShell (04.14)', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 1080 });
		await openSuggestions(page, `${WINDOWS_C}&aiOn&ai=notLoggedIn&aiDelay=0`);
		await analyze(page).click();
		const error = page.getByTestId('claude-error');
		await expect(error).toContainText('Claude Code no tiene la sesión iniciada');
		await expect(error).toContainText('Abre PowerShell');
		await expect(error).toContainText('Not logged in · Please run /login');
		await expect(error.getByRole('button', { name: 'Reintentar' })).toBeVisible();
		await screenshot(page, '04.14-claude-sin-sesion-windows.png');
	});

	test('Windows 11: the folders of the cards in full, with backslashes', async ({ page }) => {
		await openSuggestions(page, `${WINDOWS_C}&aiOn&aiDelay=0`);
		await analyze(page).click();
		await expect(page.getByTestId('claude-report')).toBeVisible();
		await expect(section(page).locator('[data-claude] .path').nth(1)).toHaveText(
			'C:\\Users\\jomalopez\\AppData\\Local\\Docker'
		);
	});

	test('cancelling keeps the previous report', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDrive=saved&aiDelay=60000`);
		await again(page).click();
		const running = page.getByTestId('claude-running');
		await expect(running).toBeVisible();
		// The previous analysis stays visible under it.
		await expect(page.getByTestId('claude-report')).toBeVisible();
		await running.getByRole('button', { name: 'Cancelar' }).click();
		await expect(running).toHaveCount(0);
		await expect(page.getByTestId('claude-error')).toHaveCount(0);
		await expect(page.getByTestId('claude-report')).toContainText('hace 3 h');
	});

	test('the analysis keeps running out of the screen', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDelay=3000`);
		await analyze(page).click();
		await expect(page.getByTestId('claude-running')).toBeVisible();
		await page.getByTestId('suggestions-back').click();
		await expect(screen(page)).toHaveCount(0);
		await access(page).click();
		const running = page.getByTestId('claude-running');
		const report = page.getByTestId('claude-report');
		await expect(running.or(report)).toBeVisible();
		await expect(report).toContainText('Claude Opus 5.5 · ahora', { timeout: 10_000 });
	});

	test('«¿Qué es esto?» is disabled while the drive is analyzed', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDelay=60000`);
		await analyze(page).click();
		await page.getByTestId('suggestions-back').click();
		const list = page.getByRole('listbox', { name: /^Contenido de / });
		await list.getByRole('option', { name: /^Users,/ }).click({ button: 'right' });
		const item = page.getByRole('menu').getByRole('menuitem', { name: /^¿Qué es esto\?/ });
		await expect(item).toBeDisabled();
		await expect(item).toHaveAccessibleName(/Ya hay una consulta en curso/);
	});

	test('with the AI off, a saved report shows without «Volver a analizar»', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiDrive=saved`);
		await expect(page.getByTestId('claude-report')).toBeVisible();
		await expect(again(page)).toHaveCount(0);
		await expect(analyze(page)).toHaveCount(0);
	});

	test('«Ver lo que se envió» shows what Claude got', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDrive=saved`);
		await section(page).getByRole('button', { name: 'Ver lo que se envió' }).click();
		const sent = page.getByRole('dialog', { name: 'Lo que se envió a Claude' });
		await expect(sent).toContainText('"task": "analyzeDrive"');
		await expect(sent).toContainText('ruleSuggestions');
		// The bottom «Cerrar» is the primary button; the X shares its name (improve-dialog-close-and-focus).
		const close = sent.getByRole('button', { name: 'Cerrar', exact: true }).last();
		await expect(close).toHaveAttribute('data-variant', 'primary');
		await close.click();
		await expect(sent).toHaveCount(0);
	});

	test('by keyboard: analyze with Enter and select a card with Space', async ({ page }) => {
		await openSuggestions(page, `${MAC}&aiOn&aiDelay=0`);
		await analyze(page).focus();
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('claude-report')).toBeVisible();
		await card(page, 'Docker').focus();
		await page.keyboard.press('Space');
		await expect(card(page, 'Docker')).toBeChecked();
		await expect(status(page)).toContainText('Incluye 1 sugerencia de Claude');
	});
});
