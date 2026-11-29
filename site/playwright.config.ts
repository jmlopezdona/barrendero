import { defineConfig, devices } from '@playwright/test';

// End-to-end tests of the public website (add-public-site, D9): two builds served as GitHub Pages
// would, under /barrendero (e2e/serve.mjs), one without releases and one with the 0.9.0 beta.
export default defineConfig({
	testDir: 'e2e',
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	// Visual references are stored per platform (`-darwin`, `-win32`): fonts render differently.
	expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
	projects: [
		{
			name: 'site',
			use: { ...devices['Desktop Chrome'], locale: 'es-ES', colorScheme: 'dark' }
		}
	],
	webServer: {
		command: 'node e2e/serve.mjs',
		url: 'http://localhost:4282/barrendero/es/',
		reuseExistingServer: !process.env.CI,
		timeout: 180_000
	}
});
