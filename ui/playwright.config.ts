import { defineConfig, devices } from '@playwright/test';

// E2E tests run in the browser against the simulated backend (design D5): the Tauri WebDriver
// does not work on macOS, so the real app is checked manually.
//
// Two servers: `vite preview` serves the production build (what Tauri ships) and `vite dev`
// serves the development-only pages such as /catalog (add-design-tokens, D7). The dev server
// uses port 5174 so it does not clash with a `pnpm dev` already running on 5173, and skips
// Vite 8's lock of one dev server per project.
const PREVIEW = 'http://localhost:4173';
const DEV = 'http://localhost:5174';
// The app follows the browser's language in the mock (add-i18n-foundation, D9): the tests and
// their references are in Spanish; e2e/i18n.test.ts checks English with `?lang=en`.
const LOCALE = 'es-ES';
// The app follows the system's appearance (add-light-theme, D8) and Playwright plays a light system
// by default: the references are of the dark theme, so the system is dark unless a test says
// otherwise (`test.use({ colorScheme: 'light' })` or `?theme=light`, e2e/theme.test.ts).
const COLOR_SCHEME = 'dark';
// Without a preference the Explorer opens with the treemap (make-treemap-default-view, D3), but most
// tests and their references are of the icicle: each test starts with the icicle chosen. The tests
// of the default view (e2e/treemap.test.ts) start with an empty storage; `&viz=` still wins.
const ICICLE_CHOSEN = (origin: string) => ({
	cookies: [],
	origins: [{ origin, localStorage: [{ name: 'barrendero.explorer.mapView', value: 'icicle' }] }]
});

export default defineConfig({
	testDir: 'e2e',
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	// Visual references are stored per platform (`-darwin`, `-win32`): fonts render differently.
	expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
	projects: [
		{
			name: 'preview',
			testMatch: /^(?!.*\.dev\.test\.ts$).*\.test\.ts$/,
			use: {
				...devices['Desktop Chrome'],
				baseURL: PREVIEW,
				locale: LOCALE,
				colorScheme: COLOR_SCHEME,
				storageState: ICICLE_CHOSEN(PREVIEW)
			}
		},
		{
			name: 'dev',
			testMatch: /\.dev\.test\.ts$/,
			use: {
				...devices['Desktop Chrome'],
				baseURL: DEV,
				locale: LOCALE,
				colorScheme: COLOR_SCHEME,
				storageState: ICICLE_CHOSEN(DEV)
			}
		}
	],
	webServer: [
		{
			command: 'pnpm build && pnpm preview',
			url: PREVIEW,
			env: { VITE_BACKEND: 'mock' },
			reuseExistingServer: !process.env.CI
		},
		{
			// --bypass-lock: Vite 8 refuses a second dev server of the same project, and a `pnpm dev`
			// or `pnpm tauri dev` may be running on 5173 while the tests run.
			command: 'pnpm dev --port 5174 --bypass-lock',
			url: DEV,
			env: { VITE_BACKEND: 'mock' },
			reuseExistingServer: !process.env.CI
		}
	]
});
