import { expect, test } from '@playwright/test';

test('the provisional screen shows the app name and the mock version', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Barrendero' })).toBeVisible();
	await expect(page.getByTestId('app-info')).toHaveText('v0.0.0-mock · mock/web');
});
