import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// Public website (add-public-site, D1): every page is prerendered and ships no framework
// JavaScript. `BASE_PATH` is `/barrendero` on GitHub Pages and empty locally; `SITE_OUT` lets the
// e2e tests build the site twice (one per saved Releases response) side by side.
const out = process.env.SITE_OUT ?? 'build';
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({ pages: out, assets: out, strict: true }),
			paths: { base, relative: false }
		})
	],
	clearScreen: false,
	server: {
		port: 5180,
		strictPort: true,
		// The colors, fonts and motion come from the app's tokens (D2); the logo is the app icon.
		fs: { allow: ['../ui/src/lib/design', '../src-tauri/icons'] }
	},
	preview: { port: 4180, strictPort: true },
	test: {
		include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
		environment: 'node'
	}
});
