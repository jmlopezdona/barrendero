import { expect, test } from '@playwright/test';

test('the app opens on the Drives screen with the mock backend', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Barrendero', level: 1 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Unidades', level: 2 })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Analizar Macintosh HD' })).toBeVisible();
});
