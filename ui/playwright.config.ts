import { defineConfig, devices } from '@playwright/test';

// E2E tests run in the browser against the simulated backend (design D5): the Tauri WebDriver
// does not work on macOS, so the real app is checked manually.
export default defineConfig({
	testDir: 'e2e',
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: { baseURL: 'http://localhost:4173' },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'pnpm build && pnpm preview',
		port: 4173,
		env: { VITE_BACKEND: 'mock' },
		reuseExistingServer: !process.env.CI
	}
});
