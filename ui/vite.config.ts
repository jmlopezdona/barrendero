import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { packageOf } from '../scripts/licenses/notices.mjs';

/**
 * Writes the npm packages whose code or files end up in the production build of the UI, with
 * their version, to `.svelte-kit/bundled-packages.json` (outside `build/`, so it is not shipped).
 * `pnpm notices` reads it to list only what is distributed (add-third-party-notices, D3).
 */
function bundledPackages(): Plugin {
	let root = '';
	const dirs = new Map<string, string>();
	return {
		name: 'barrendero:bundled-packages',
		apply: 'build',
		configResolved(config) {
			root = config.root;
		},
		generateBundle(_options, bundle) {
			// Only the browser build ends up in the app; the server one only prerenders the fallback.
			if (this.environment.name !== 'client') return;
			for (const item of Object.values(bundle)) {
				const files = item.type === 'chunk' ? item.moduleIds : item.originalFileNames;
				for (const file of files) {
					const found = packageOf(resolve(root, file));
					if (found) dirs.set(found.name, found.dir);
				}
			}
		},
		writeBundle() {
			if (this.environment.name !== 'client') return;
			const packages = [...dirs]
				.map(([name, dir]) => {
					const { version } = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8'));
					return { name, version: String(version) };
				})
				.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
			const out = resolve(root, '.svelte-kit/bundled-packages.json');
			mkdirSync(dirname(out), { recursive: true });
			writeFileSync(out, `${JSON.stringify(packages, null, '\t')}\n`);
		}
	};
}

export default defineConfig({
	plugins: [
		sveltekit({
			// SPA mode: Tauri serves the static build; every route falls back to index.html (design D1).
			adapter: adapter({ fallback: 'index.html' })
		}),
		bundledPackages()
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
