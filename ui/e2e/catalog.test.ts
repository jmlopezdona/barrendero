import { expect, test } from '@playwright/test';

// In the production build (what Tauri ships) the catalog must not be reachable (D7).
test('the catalog is not available in the production build', async ({ page }) => {
	await page.goto('/catalog');
	await expect(page.getByRole('heading', { name: 'Sistema de diseño' })).toHaveCount(0);
	await expect(page.getByText('404')).toBeVisible();
});
