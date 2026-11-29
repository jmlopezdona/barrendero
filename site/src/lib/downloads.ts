/**
 * Which installers the website offers (RF-WEB-4, D5), from the GitHub Releases API response
 * (`GET /repos/{owner}/{repo}/releases`), decided when the site is built.
 */

/** The fields of a release of the GitHub API that matter here. */
export type ApiRelease = {
	tag_name: string;
	draft: boolean;
	prerelease: boolean;
	published_at: string | null;
	html_url: string;
	assets: { name: string; browser_download_url: string }[];
};

export type Downloads = {
	/** Version of the release (its tag without the `v`), or `null` when there is no release. */
	version: string | null;
	prerelease: boolean;
	/** Page of the release on GitHub. */
	releaseUrl: string | null;
	/** Installer of each OS, or `null` when that release does not have it. */
	macos: string | null;
	windows: string | null;
};

/** Names of the installers `pnpm release` attaches (docs/05-desarrollo.md, «Publicar una versión»). */
const MACOS = /_macos_universal\.dmg$/;
const WINDOWS = /_windows_x64-setup\.exe$/;

export const NO_DOWNLOADS: Downloads = {
	version: null,
	prerelease: false,
	releaseUrl: null,
	macos: null,
	windows: null
};

/**
 * The latest published release, pre-releases included (GitHub leaves them out of «latest») and
 * drafts never; then its installer for each OS.
 */
export function pickDownloads(releases: readonly ApiRelease[]): Downloads {
	const latest = releases
		.filter((r) => !r.draft && r.published_at)
		.sort((a, b) => Date.parse(b.published_at ?? '') - Date.parse(a.published_at ?? ''))[0];
	if (!latest) return NO_DOWNLOADS;
	const asset = (pattern: RegExp) =>
		latest.assets.find((a) => pattern.test(a.name))?.browser_download_url ?? null;
	return {
		version: latest.tag_name.replace(/^v/, ''),
		prerelease: latest.prerelease,
		releaseUrl: latest.html_url,
		macos: asset(MACOS),
		windows: asset(WINDOWS)
	};
}
