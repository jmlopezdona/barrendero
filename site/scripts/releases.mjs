// Writes src/lib/generated/releases.json, the Releases of the repository the website decides its
// download buttons from (add-public-site, D5). Runs before `vite dev` and `vite build`.
//
//   SITE_RELEASES=<file>     use a saved API response instead of the API (tests, offline work)
//   GITHUB_TOKEN=<token>     authenticate the request (the Pages workflow passes its own)
//   SITE_RELEASES_STRICT=1   fail if the API fails, so the workflow never deploys a site whose
//                            buttons are disabled by a passing error (the previous one stays)
//   SITE_RELEASES_URL=<url>  another API address (only to check the failure path)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(SITE, 'src/lib/generated/releases.json');
const API = 'https://api.github.com/repos/jmlopezdona/barrendero/releases?per_page=20';

/** @typedef {import('../src/lib/downloads.ts').ApiRelease} ApiRelease */

/**
 * Keeps only the fields the website uses (src/lib/downloads.ts, `ApiRelease`).
 * @param {any} releases the API response
 * @returns {ApiRelease[]}
 */
function slim(releases) {
	if (!Array.isArray(releases)) throw new Error('the response is not a list of releases');
	return releases.map((/** @type {any} */ r) => ({
		tag_name: String(r.tag_name),
		draft: Boolean(r.draft),
		prerelease: Boolean(r.prerelease),
		published_at: r.published_at ?? null,
		html_url: String(r.html_url),
		assets: (r.assets ?? []).map((/** @type {any} */ a) => ({
			name: String(a.name),
			browser_download_url: String(a.browser_download_url)
		}))
	}));
}

async function fromApi() {
	/** @type {Record<string, string>} */
	const headers = {
		Accept: 'application/vnd.github+json',
		'X-GitHub-Api-Version': '2022-11-28',
		'User-Agent': 'barrendero-site-build'
	};
	if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
	const response = await fetch(process.env.SITE_RELEASES_URL ?? API, {
		headers,
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) throw new Error(`GitHub answered ${response.status} ${response.statusText}`);
	return response.json();
}

async function main() {
	/** @type {ApiRelease[]} */
	let releases;
	if (process.env.SITE_RELEASES) {
		const file = resolve(SITE, process.env.SITE_RELEASES);
		releases = slim(JSON.parse(readFileSync(file, 'utf8')));
		console.log(`releases: ${releases.length} from ${process.env.SITE_RELEASES}`);
	} else {
		try {
			releases = slim(await fromApi());
			console.log(`releases: ${releases.length} from the GitHub API`);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			if (process.env.SITE_RELEASES_STRICT === '1') {
				console.error(`releases: the GitHub API failed (${reason}); not building the site.`);
				process.exit(1);
			}
			console.warn(
				`releases: the GitHub API failed (${reason}); the download buttons will be disabled.`
			);
			releases = [];
		}
	}
	mkdirSync(dirname(OUT), { recursive: true });
	writeFileSync(OUT, `${JSON.stringify(releases, null, '\t')}\n`);
}

await main();
