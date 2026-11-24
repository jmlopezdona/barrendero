import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			// SPA mode: Tauri serves the static build; every route falls back to index.html (design D1).
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	// Tauri expects a fixed port and must not have its console output cleared.
	clearScreen: false,
	server: {
		port: 5173,
		strictPort: true,
		watch: { ignored: ['**/src-tauri/**'] }
	},
	preview: {
		port: 4173,
		strictPort: true
	},
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});
