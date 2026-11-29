// Builds the website twice, one per saved Releases response (no releases, and the 0.9.0 beta), and
// serves each build as GitHub Pages would: under /barrendero, with 404.html for anything else
// (add-public-site, D9). Used by playwright.config.ts as its only web server.
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(fileURLToPath(import.meta.url), '../..');
export const BASE = '/barrendero';
export const BUILDS = [
	{ out: 'build-none', releases: 'fixtures/releases/none.json', port: 4281 },
	{ out: 'build-beta', releases: 'fixtures/releases/beta.json', port: 4282 }
];

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
	'.json': 'application/json'
};

/** @param {string} root @param {number} port */
function serve(root, port) {
	createServer((request, response) => {
		const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
		let file = null;
		if (path.startsWith(`${BASE}/`)) {
			const candidate = join(root, path.slice(BASE.length));
			if (existsSync(candidate) && statSync(candidate).isFile()) file = candidate;
			else if (existsSync(join(candidate, 'index.html'))) file = join(candidate, 'index.html');
		}
		const status = file ? 200 : 404;
		file ??= join(root, '404.html');
		response.writeHead(status, {
			'Content-Type':
				TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] ?? 'application/octet-stream'
		});
		createReadStream(file).pipe(response);
	}).listen(port);
}

for (const build of BUILDS) {
	const env = {
		...process.env,
		SITE_OUT: build.out,
		BASE_PATH: BASE,
		SITE_RELEASES: build.releases
	};
	// As `pnpm build` does: the Releases first (here, the saved response), then Vite (D5).
	/** @type {[string, string[]][]} */
	const steps = [
		['node', ['scripts/releases.mjs']],
		['pnpm', ['exec', 'vite', 'build']]
	];
	for (const [command, args] of steps) {
		const result = spawnSync(command, args, {
			cwd: SITE,
			stdio: 'inherit',
			shell: process.platform === 'win32',
			env
		});
		if (result.status !== 0) process.exit(result.status ?? 1);
	}
}

for (const build of BUILDS) serve(resolve(SITE, build.out), build.port);
console.log(`serving ${BUILDS.map((b) => `http://localhost:${b.port}${BASE}/`).join(' and ')}`);
