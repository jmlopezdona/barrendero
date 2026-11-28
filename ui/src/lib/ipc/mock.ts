import savedFixture from '../../../fixtures/saved/saved.json' with { type: 'json' };
import { DRIVE_FIXTURES } from './mock-drives.ts';
import {
	MOCK_SCAN_ERROR,
	MockScan,
	SCAN_FIXTURES,
	realClock,
	type Clock,
	type ScanFixture
} from './mock-scan.ts';
import { suggestionFixtureFor, suggestionsFor } from './mock-suggest.ts';
import { createMockAi, type MockAiSettings } from './mock-ai.ts';
import { countReasons, treeError, treeFor, type MockTree } from './mock-tree.ts';
import { theme } from '#lib/design/theme.svelte.ts';
import { effectiveLanguage, pickLanguage } from '#lib/i18n/pick.ts';
import type {
	ActionError,
	AppInfo,
	Backend,
	DeletedItem,
	DeleteError,
	Drive,
	EmptyTrashError,
	FailedEntry,
	Language,
	AppearanceChoice,
	LanguageChoice,
	NodeId,
	OpenSavedScanError,
	PermissionError,
	PermissionStatus,
	RelaunchError,
	RescanError,
	SavedScan,
	ScanDrift,
	SaveSettingsError,
	ScanFinished,
	StartScanError,
	SuggestError,
	TreeSummary,
	UndoError,
	UndoneItem,
	UnreadableFolder
} from './types.ts';

/** Fixed data returned by the simulated backend. */
export const MOCK_APP_INFO: AppInfo = {
	name: 'Barrendero',
	version: '0.0.0-mock',
	os: 'mock',
	arch: 'web',
	homeDir: '/Users/jomalopez'
};

/**
 * Drive lists in `ui/fixtures/drives/`. JSON imports type `kind` as `string`, so they are cast
 * here and checked against the generated types by `mock.test.ts`.
 */
export { DRIVE_FIXTURES };

export const MOCK_DRIVES_ERROR = 'No se pudo consultar el sistema de ficheros (os error 5)';

/** Hooks for the browser and Playwright to simulate what only the real OS can do. */
export interface MockControls {
	/** Replaces the drive list and notifies `onDrivesChanged`, like `drives://changed`. */
	setDrives(next: Drive[] | string): void;
	/** The scan in progress, to drive it from Playwright (add-scan-progress, D9). */
	/**
	 * Changes the permissions of the simulated process (add-permissions-onboarding): as if the
	 * user granted Full Disk Access in System Settings, or took it away.
	 */
	setPermissions(perm: string): void;
	/**
	 * As if «Ajustes…» were chosen in the macOS app menu (`settings://open`, add-language-setting),
	 * which the browser has no way to show.
	 */
	openSettings(): void;
	/**
	 * Whether saving a setting (language or appearance) fails from now on (`&settingsSaveFail`, or
	 * its old name `&langSaveFail`, at start).
	 */
	setLangSaveFail(fail: boolean): void;
	/**
	 * Plays the system's appearance (add-light-theme, `?theme=` at start), as if it changed in
	 * macOS or Windows; `null` goes back to the browser's.
	 */
	setSystemTheme(theme: 'light' | 'dark' | null): void;
	/**
	 * The drift `getScanDrift` answers from now on (`more`, `less`, `unknown` or `current`, as
	 * `&drift=`); with `notify`, the drive list is sent again, like `drives://changed` when the
	 * space of a drive changes (add-folder-rescan).
	 */
	setDrift(drift: string, notify?: boolean): void;
	scan: {
		/** Jumps to this percentage of the used space. */
		advanceTo(pct: number): void;
		/** Ends it complete. */
		finish(): void;
		/** The drive disappears: the scan fails as unmounted. */
		unmount(): void;
	};
}

/** How the simulated scan behaves: `?scan=<scenario>&at=<percentage>` in the URL. */
export interface MockScanSettings {
	/** A fixture of `ui/fixtures/scan/` (by default, `windows` for `C:\…` and `normal` otherwise), `error` (`startScan` is rejected: the drive does not respond), `running` (rejected: another scan is running) or `instant` (finishes at once). */
	scenario?: string | null;
	/**
	 * The scan of `scenario` finishes at once, like `instant` but with that fixture (`&instant`):
	 * to open the Explorer of `no-access` or `many-unreadable` (add-explorer-scan-notices).
	 */
	instant?: boolean;
	/** Freeze at this percentage (0: only `started`). */
	at?: number | null;
	/** How long «Cancelar» takes to end the scan, in ms (`&stop=`, to capture «Cancelando…»). */
	stopDelayMs?: number | null;
	/** A fixture of `ui/fixtures/trees/` for the finished scan (`?tree=`); by default `windows` for `C:\…` and `macos` otherwise. */
	tree?: string | null;
	/** How long the tree summary takes to arrive, in ms (`&load=`, to capture the Explorer loading). */
	treeDelayMs?: number | null;
	/** «Show in Finder» and «Copy path» reject with `pathGone` for nodes with this name (`&gone=`). */
	gone?: string | null;
	/** How long each deleted item takes, in ms (`&deleteDelay=`, to see the deletion in progress). */
	deleteDelayMs?: number | null;
	/**
	 * `deleteNodes` rejects the whole request with `protected` if it has a node with this name
	 * (`&protect=`): the guard of the real backend, which also sees what the UI cannot (e.g. a
	 * link to a protected folder). Add-deletion-dialog.
	 */
	protect?: string | null;
	/**
	 * Undoing fails (add-undo-delete, `&undoFail=`): `occupied`, `notInTrash` or `parentGone`
	 * make the last item of the deletion stay in the Trash with that reason; `nothing` rejects
	 * the request with `nothingToUndo`.
	 */
	undoFail?: string | null;
	/**
	 * How the Trash of the drive behaves (add-empty-trash, `&trash=`): `noAccess` (macOS without
	 * Full Disk Access), `noTrash`, `fail` (emptying rejects with `failed`) or `partial` (2 GB in use
	 * stay in the Trash).
	 */
	trash?: string | null;
	/**
	 * The Trash of Macintosh HD and `C:` already holds what `MOCK_TRASH_ALREADY` says
	 * (`&trashBefore`, as in the boards of add-empty-trash). Without it every Trash starts empty, as
	 * the boards before 2.5 assume.
	 */
	trashBefore?: boolean;
	/**
	 * Saved scans (add-scan-cache, `?saved=`): `some` (the ones of `ui/fixtures/saved/`, as in the
	 * boards 1.6–1.9), `damaged` (the same, but the first one cannot be opened: it is discarded),
	 * `slow` (the same, and opening never ends, to capture «abriendo»). Without it there are none,
	 * as the boards before 3.3 assume; a scan that ends in the session is saved either way.
	 */
	saved?: string | null;
	/**
	 * Saving a setting fails (add-language-setting `&langSaveFail`; add-light-theme
	 * `&settingsSaveFail`, the same): the choice is applied and `setLanguageChoice` /
	 * `setAppearanceChoice` reject with `saveFailed`.
	 */
	langSaveFail?: boolean;
	/** The system's appearance (add-light-theme, `?theme=light|dark`); the browser's without it. */
	theme?: string | null;
	/**
	 * The permissions of the process (add-permissions-onboarding, `?perm=`): `granted` (by
	 * default, as the boards assume: on Windows, elevated), `missing` (macOS without Full Disk
	 * Access; Windows not elevated) or `unknown` (macOS: nothing to tell).
	 */
	perm?: string | null;
	/**
	 * How the permission actions answer (`&permFail=`): `settings` (System Settings cannot be
	 * opened), `cancelled` (the UAC prompt is declined) or `failed` (relaunching fails).
	 */
	permFail?: string | null;
	/**
	 * The cleanup suggestions (add-suggestion-rules, `?suggest=`): `none` gives none; `excluded`,
	 * the ones with what the rules left out (`*-excluded.json`, add-suggestion-exclusions); by
	 * default, the ones of `ui/fixtures/suggestions/` for the system of the tree.
	 */
	suggest?: string | null;
	/**
	 * `getSuggestions` rejects with `failed` (`&suggestFail`); with `&suggestFail=once`, only the
	 * first time, to try «Reintentar» (add-suggestions-screen).
	 */
	suggestFail?: boolean | 'once';
	/** How long `getSuggestions` takes, in ms (`&suggestDelay=`, add-suggestions-screen). */
	suggestDelayMs?: number | null;
	/**
	 * How scanning a folder again ends (add-folder-rescan, `&rescan=`): by default the folder
	 * shrinks to a tenth (its node_modules went away); `grow` adds half of it; `gone` it is no
	 * longer there; `notAFolder`, `busy` and `fail` reject with that `RescanError`.
	 */
	rescan?: string | null;
	/** How long a rescan takes, in ms (`&rescanDelay=`, to see its dialog and cancel it). */
	rescanDelayMs?: number | null;
	/**
	 * The AI (add-ai-folder-explain): `?ai=` (Claude Code's status), `&aiOn`, `&aiFail=`,
	 * `&aiFailOnce`, `&aiDelay=`, `&aiReports` and (add-ai-drive-analysis) `&aiDrive=`; see
	 * `mock-ai.ts`.
	 */
	ai?: MockAiSettings;
	/**
	 * How the space in use of the drive compares with what the scan expects (add-folder-rescan,
	 * `&drift=`): `more` (12,4 GB more, stale), `less` (8 GB less, stale) or `unknown`; by
	 * default it is current. `window.__barrenderoMock.setDrift()` changes it later.
	 */
	drift?: string | null;
	clock?: Clock;
	/** Now, in ms since 1970 (tests fix it). */
	now?: () => number;
}

/**
 * The saved scans of `ui/fixtures/saved/`: by drive id, how long ago each one ended and whether it
 * is complete (add-scan-cache). As in the canvas: Macintosh HD 2 days ago, Samsung T7 3 h ago and
 * partial; `C:` 5 days ago, `E:` 1 h ago and partial.
 */
export const SAVED_FIXTURE = savedFixture as Record<string, { ageMs: number; complete: boolean }>;

/**
 * What was already in the Trash of each drive before Barrendero opened (add-empty-trash): bytes
 * and items. As in the canvas: 6,8 GB on Macintosh HD and 4,1 GB on `C:`.
 */
export const MOCK_TRASH_ALREADY: Record<string, { bytes: number; items: number }> = {
	'/': { bytes: 6_800_000_000, items: 3 },
	'C:\\': { bytes: 4_100_000_000, items: 5 }
};

/** What stays in the Trash with `&trash=partial`: a file in use by another app. */
export const MOCK_TRASH_STUCK_BYTES = 2_000_000_000;

/**
 * «Show in Finder», «Copy path» or one deleted item as the mock received it, with the path the
 * backend built (`delete` from add-folder-deletion, so that tests can prove nothing was deleted).
 */
export interface MockAction {
	action:
		| 'reveal'
		| 'copy'
		| 'delete'
		| 'undo'
		| 'emptyTrash'
		| 'rescan'
		| 'openTrash'
		| 'openPermissionSettings'
		| 'restartApp'
		| 'relaunchElevated';
	path: string;
}

declare global {
	interface Window {
		__barrenderoMock?: MockControls;
		/** What the actions of the context menu did, for the end-to-end tests. */
		__barrenderoMockActions?: MockAction[];
	}
}

/**
 * The search of the URL the app was loaded with: the simulated backend's parameters (and the
 * Explorer's `?viz=`, add-treemap-view) stay in force after navigating without them.
 */
export const launchSearch: string = typeof location === 'undefined' ? '' : location.search;

function scenarioFromUrl(): string {
	if (typeof location === 'undefined') return 'macos';
	return new URLSearchParams(location.search).get('drives') ?? 'macos';
}

function scanSettingsFromUrl(): MockScanSettings {
	if (typeof location === 'undefined') return {};
	const params = new URLSearchParams(location.search);
	const number = (key: string) => (params.get(key) === null ? null : Number(params.get(key)));
	return {
		scenario: params.get('scan'),
		at: number('at'),
		stopDelayMs: number('stop'),
		tree: params.get('tree'),
		treeDelayMs: number('load'),
		gone: params.get('gone'),
		deleteDelayMs: number('deleteDelay'),
		protect: params.get('protect'),
		undoFail: params.get('undoFail'),
		trash: params.get('trash'),
		trashBefore: params.has('trashBefore'),
		saved: params.get('saved'),
		perm: params.get('perm'),
		permFail: params.get('permFail'),
		suggest: params.get('suggest'),
		suggestFail: params.get('suggestFail') === 'once' ? 'once' : params.has('suggestFail'),
		suggestDelayMs: number('suggestDelay'),
		instant: params.has('instant'),
		rescan: params.get('rescan'),
		rescanDelayMs: number('rescanDelay'),
		drift: params.get('drift'),
		langSaveFail: params.has('langSaveFail') || params.has('settingsSaveFail'),
		theme: params.get('theme'),
		ai: {
			status: params.get('ai'),
			on: params.has('aiOn'),
			fail: params.get('aiFail'),
			failOnce: params.has('aiFailOnce'),
			delayMs: number('aiDelay'),
			reports: params.has('aiReports'),
			drive: params.get('aiDrive')
		}
	};
}

const RUNNING: StartScanError = { code: 'alreadyRunning' };
const SCAN_NOT_OPEN = treeError('scanNotOpen');
const ACTION_SCAN_NOT_OPEN: ActionError = { code: 'scanNotOpen' };

/** The tree of the last finished simulated scan, until it is closed or replaced. */
interface OpenTree {
	scanId: number;
	driveId: string;
	tree: MockTree;
	finished: ScanFinished;
	/** When the scan ended (ms since 1970), also for one opened from its saved copy. */
	scannedAt: number;
	/**
	 * The unreadable folders the simulated scan reported (add-explorer-scan-notices): the scan
	 * fixtures list paths the tree fixtures do not have, so they travel beside the tree.
	 */
	reported: UnreadableFolder[];
}

/** Most unreadable folders that may be asked for at once, like the core. */
const MAX_UNREADABLE = 1000;

/**
 * The unreadable folders of an open simulated scan: the tree's own and the ones its scan
 * reported, without the ones inside something deleted since. Sorted by path, like the core.
 */
function unreadableOf(open: OpenTree): UnreadableFolder[] {
	const { tree } = open;
	const byPath = new Map<string, UnreadableFolder>();
	for (const folder of open.reported)
		if (!tree.isGone(folder.path)) byPath.set(folder.path, folder);
	for (const folder of tree.unreadableFolders()) byPath.set(folder.path, folder);
	return [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * The summary of a simulated scan: the tree's totals, or the walked ones if it was stopped (the
 * views still show the whole tree, D4). The unreadable folders are the ones the scan reported, or
 * the tree's if it has more.
 */
function summaryOf(open: OpenTree, trashedBytes: number): TreeSummary {
	const { tree, finished } = open;
	const folders = unreadableOf(open);
	const summary = {
		...tree.summary(finished.complete),
		trashedBytes,
		scannedAt: open.scannedAt,
		unreadable: folders.length,
		unreadableByReason: countReasons(folders)
	};
	if (finished.complete) return summary;
	const { bytes, files, dirs } = finished;
	return { ...summary, bytes, files, dirs };
}
const DRIVE_GONE: StartScanError = { code: 'driveGone' };

/**
 * The interface language: `?lang=es|en` in the URL wins; otherwise the browser's languages with
 * the same rule as the real app (add-i18n-foundation, D7).
 */
export function languageFromEnvironment(
	search: string = typeof location === 'undefined' ? '' : location.search,
	preferred: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages
): Language {
	const forced = new URLSearchParams(search).get('lang');
	if (forced === 'es' || forced === 'en') return forced;
	return pickLanguage(preferred);
}

/** Where the simulated backend remembers the language choice, as the real one does in its file. */
export const LANGUAGE_CHOICE_KEY = 'barrendero.settings.language';

/** Where the simulated backend remembers the appearance choice (add-light-theme). */
export const APPEARANCE_CHOICE_KEY = 'barrendero.settings.appearance';

/** The detail of the simulated failure to save the settings (`&settingsSaveFail`). */
export const MOCK_SAVE_SETTINGS_DETAIL = 'No space left on device (os error 28)';

function storage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

/** The language choice remembered in `localStorage`; unknown or missing, «system». */
export function storedLanguageChoice(store: Storage | null = storage()): LanguageChoice {
	const value = store?.getItem(LANGUAGE_CHOICE_KEY);
	return value === 'es' || value === 'en' ? value : 'system';
}

/** The appearance choice remembered in `localStorage`; unknown or missing, «system». */
export function storedAppearanceChoice(store: Storage | null = storage()): AppearanceChoice {
	const value = store?.getItem(APPEARANCE_CHOICE_KEY);
	return value === 'light' || value === 'dark' ? value : 'system';
}

/** `?theme=` as a theme, or `null`. */
function simulatedTheme(value: string | null | undefined): 'light' | 'dark' | null {
	return value === 'light' || value === 'dark' ? value : null;
}

function scanFixture(scenario: string | null | undefined, root: string): ScanFixture {
	if (scenario && SCAN_FIXTURES[scenario]) return SCAN_FIXTURES[scenario];
	return /^[A-Za-z]:\\/.test(root) ? SCAN_FIXTURES.windows : SCAN_FIXTURES.normal;
}

function fixture(name: string): Drive[] {
	return structuredClone(DRIVE_FIXTURES[name] ?? DRIVE_FIXTURES.macos);
}

/**
 * `scenario` comes from `?drives=<scenario>` in the URL: a fixture name (default `macos`),
 * `loading` (never answers, for the skeleton) or `error` (the first call fails and the next ones
 * answer with `macos`, to try «Reintentar»).
 *
 * Simulated backend used in the browser (`pnpm dev`), in Playwright and when forced with
 * `VITE_BACKEND=mock`. Drives come from `ui/fixtures/drives/`.
 */
export function createMockBackend(
	scenario: string = scenarioFromUrl(),
	scanSettings: MockScanSettings = scanSettingsFromUrl()
): Backend {
	let drives = fixture(scenario);
	let failNext = scenario === 'error';
	const listeners = new Set<(drives: Drive[]) => void>();
	let nextScanId = 0;
	let scan: MockScan | null = null;
	let open: OpenTree | null = null;
	let deleting = false;
	/** The last deletion to the Trash of the open scan, to undo it (add-undo-delete, D4). */
	let undoable: { id: number; scanId: number; generation: number; items: DeletedItem[] } | null =
		null;
	let lastUndoId = 0;
	/** Bytes moved to the Trash per drive while the app is open (RF-DEL-9). */
	const trashed = new Map<string, number>();
	/** Items moved to the Trash per drive, for its count of items. */
	const trashedItems = new Map<string, number>();
	/** What was already in the Trash of each drive, until it is emptied (add-empty-trash). */
	const already = new Map(
		scanSettings.trashBefore
			? Object.entries(MOCK_TRASH_ALREADY).map(([id, value]) => [id, { ...value }])
			: []
	);
	/** Bytes deleted for good (or emptied from the Trash) per drive: the free space grows by them. */
	const freed = new Map<string, number>();
	/** Whether `getSuggestions` fails (`once`: only the next time). */
	let suggestFail = scanSettings.suggestFail ?? false;
	const clock = scanSettings.clock ?? realClock;
	const now = scanSettings.now ?? Date.now;
	/** The saved scan of each drive (add-scan-cache): when it ended and whether it is complete. */
	const saved = new Map<string, { scannedAt: number; complete: boolean }>(
		scanSettings.saved
			? Object.entries(SAVED_FIXTURE).map(([id, { ageMs, complete }]) => [
					id,
					{ scannedAt: now() - ageMs, complete }
				])
			: []
	);
	/** The unreadable folders each saved scan's scan reported (add-explorer-scan-notices). */
	const savedUnreadable = new Map<string, UnreadableFolder[]>();
	/** With `?saved=damaged`, the saved scan of the first listed drive is damaged. */
	let damaged = scanSettings.saved === 'damaged' ? (drives[0]?.id ?? null) : null;
	const openTree = (scanId: number) => {
		if (open?.scanId !== scanId) throw SCAN_NOT_OPEN;
		return open;
	};

	let perm = scanSettings.perm ?? 'granted';
	/** What `getScanDrift` answers (add-folder-rescan). */
	let drift = scanSettings.drift ?? 'current';
	/** The rescan in progress, to cancel it. */
	let rescanning: { scanId: number; cancelled: boolean } | null = null;
	/** The language choice of this session and whether saving it fails (add-language-setting). */
	let languageChoice = storedLanguageChoice();
	let langSaveFail = scanSettings.langSaveFail ?? false;
	let appearanceChoice = storedAppearanceChoice();
	// `?theme=` plays the system's appearance (D8): the CSS cannot be told what the system says.
	theme.simulateSystem(simulatedTheme(scanSettings.theme));
	const settingsListeners = new Set<() => void>();
	const controls: MockControls = {
		setPermissions(next) {
			perm = next;
		},
		openSettings() {
			for (const listener of settingsListeners) listener();
		},
		setLangSaveFail(fail) {
			langSaveFail = fail;
		},
		setSystemTheme(next) {
			theme.simulateSystem(next);
		},
		setDrift(next, notify = false) {
			drift = next;
			if (notify) for (const listener of listeners) listener(structuredClone(drives));
		},
		setDrives(next) {
			drives = typeof next === 'string' ? fixture(next) : structuredClone(next);
			for (const listener of listeners) listener(structuredClone(drives));
			// Like the real backend, a scan whose drive is gone fails as unmounted.
			if (scan && !scan.isEnded && !drives.some((d) => d.id === scanDrive)) scan.unmount();
		},
		scan: {
			advanceTo: (pct) => scan?.advanceTo(pct),
			finish: () => scan?.finish(),
			unmount: () => scan?.unmount()
		}
	};
	let scanDrive = '';
	if (typeof window !== 'undefined') window.__barrenderoMock = controls;
	const ai = createMockAi(scanSettings.ai ?? {}, {
		open: (scanId) => openTree(scanId),
		// The URL the app was loaded with: `?lang=` is gone once the Explorer opens.
		language: () => effectiveLanguage(languageChoice, languageFromEnvironment(launchSearch)),
		saveFails: () => langSaveFail,
		saveError: () =>
			({ code: 'saveFailed', detail: MOCK_SAVE_SETTINGS_DETAIL }) satisfies SaveSettingsError,
		now,
		storage,
		suggestions: (scanId) => {
			const current = openTree(scanId);
			if (scanSettings.suggest === 'none') return [];
			return suggestionsFor(
				current.tree,
				suggestionFixtureFor(current.tree.rootPath, scanSettings.suggest === 'excluded')
			).items;
		},
		usedNow: (driveId) => {
			const drive = drives.find((d) => d.id === driveId);
			if (!drive?.space) return null;
			return Math.max(drive.space.usedBytes - (freed.get(driveId) ?? 0), 0);
		}
	});

	return {
		...ai,
		async appInfo() {
			// `?drives=windows` plays Windows also for what asks the platform (add-light-theme).
			// …and its home folder (add-ai-drive-analysis: Claude's `~\` is the user's folder).
			return {
				...MOCK_APP_INFO,
				...(scenario === 'windows' ? { os: 'windows', homeDir: 'C:\\Users\\jomalopez' } : {})
			};
		},
		async getLanguage() {
			// `?lang=` (or the browser's languages) plays the system's language (D8).
			return effectiveLanguage(languageChoice, languageFromEnvironment());
		},
		async getLanguageSetting() {
			const system = languageFromEnvironment();
			return {
				choice: languageChoice,
				active: effectiveLanguage(languageChoice, system),
				system
			};
		},
		async setLanguageChoice(choice) {
			languageChoice = choice;
			if (langSaveFail) {
				const error: SaveSettingsError = { code: 'saveFailed', detail: MOCK_SAVE_SETTINGS_DETAIL };
				throw error;
			}
			storage()?.setItem(LANGUAGE_CHOICE_KEY, choice);
			return effectiveLanguage(choice, languageFromEnvironment());
		},
		async getAppearanceSetting() {
			return appearanceChoice;
		},
		async setAppearanceChoice(choice) {
			appearanceChoice = choice;
			if (langSaveFail) {
				const error: SaveSettingsError = { code: 'saveFailed', detail: MOCK_SAVE_SETTINGS_DETAIL };
				throw error;
			}
			storage()?.setItem(APPEARANCE_CHOICE_KEY, choice);
		},
		async onOpenSettings(listener) {
			settingsListeners.add(listener);
			return () => settingsListeners.delete(listener);
		},
		listDrives() {
			if (scenario === 'loading') return new Promise<Drive[]>(() => {});
			if (failNext) {
				failNext = false;
				return Promise.reject(new Error(MOCK_DRIVES_ERROR));
			}
			const listed = structuredClone(drives);
			for (const drive of listed) {
				const gain = freed.get(drive.id) ?? 0;
				if (drive.space && gain > 0) {
					drive.space.usedBytes = Math.max(drive.space.usedBytes - gain, 0);
					drive.space.availableBytes += gain;
				}
			}
			return Promise.resolve(listed);
		},
		async onDrivesChanged(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		async startScan(driveId, onEvent) {
			const drive = drives.find((d) => d.id === driveId);
			// Rejections are codes, like the real backend's `StartScanError`.
			if (!drive) throw DRIVE_GONE;
			if (!drive.space || scanSettings.scenario === 'error') throw MOCK_SCAN_ERROR;
			if ((scan && !scan.isEnded) || scanSettings.scenario === 'running') throw RUNNING;
			nextScanId += 1;
			const scanId = nextScanId;
			scanDrive = driveId;
			// A new scan releases the tree of the previous one.
			open = null;
			const root = drive.mountPoint;
			const fixture = scanFixture(scanSettings.scenario, drive.mountPoint);
			scan = new MockScan({
				scanId,
				root,
				usedBytes: drive.space.usedBytes,
				fixture,
				at: scanSettings.at,
				instant: scanSettings.scenario === 'instant' || scanSettings.instant === true,
				stopDelayMs: scanSettings.stopDelayMs,
				clock,
				// Asynchronous, like a channel: the id is known before the first event.
				emit: (event) =>
					clock.after(0, () => {
						// Like the real backend, the tree is there when the UI sees `finished`.
						if (event.kind === 'finished' && scan?.scanId === scanId) {
							const scannedAt = now();
							// The ones reported until it ended (all of them if it is complete).
							const reported = fixture.unreadable.slice(0, event.unreadable);
							open = {
								scanId,
								driveId,
								tree: treeFor(scanSettings.tree, root),
								finished: event,
								scannedAt,
								reported
							};
							// Saved, partial ones too (add-scan-cache).
							saved.set(driveId, { scannedAt, complete: event.complete });
							savedUnreadable.set(driveId, reported);
							if (damaged === driveId) damaged = null;
						}
						onEvent(event);
					})
			});
			const started = scan;
			clock.after(0, () => started.start());
			return nextScanId;
		},
		async listSavedScans() {
			// Only the mounted drives, like the real backend.
			return drives.flatMap((drive): SavedScan[] => {
				const entry = saved.get(drive.id);
				return entry ? [{ driveId: drive.id, ...entry }] : [];
			});
		},
		async openSavedScan(driveId) {
			const drive = drives.find((d) => d.id === driveId);
			if (!drive) throw { code: 'driveGone' } satisfies OpenSavedScanError;
			if (scan && !scan.isEnded) throw { code: 'alreadyRunning' } satisfies OpenSavedScanError;
			const entry = saved.get(driveId);
			if (!entry) throw { code: 'noSavedScan' } satisfies OpenSavedScanError;
			if (scanSettings.saved === 'slow') return new Promise<number>(() => {});
			if (damaged === driveId) {
				// Like the real backend: the damaged file is deleted.
				saved.delete(driveId);
				damaged = null;
				throw { code: 'damaged' } satisfies OpenSavedScanError;
			}
			nextScanId += 1;
			const tree = treeFor(scanSettings.tree, drive.mountPoint);
			const totals = tree.summary(entry.complete);
			open = {
				scanId: nextScanId,
				driveId,
				tree,
				finished: {
					complete: entry.complete,
					bytes: totals.bytes,
					files: totals.files,
					dirs: totals.dirs,
					unreadable: totals.unreadable,
					unreadableByReason: totals.unreadableByReason,
					elapsedMs: 0
				},
				scannedAt: entry.scannedAt,
				// Like the saved file, it keeps the unreadable folders and their reason.
				reported: savedUnreadable.get(driveId) ?? []
			};
			return nextScanId;
		},
		async cancelScan(scanId) {
			if (scan?.scanId === scanId) scan.cancel();
		},
		async closeScan(scanId) {
			// The analysis of its drive with Claude stops and saves nothing (add-ai-drive-analysis).
			ai.cancelScan(scanId);
			if (scan?.scanId === scanId && !scan.isEnded) scan.unmount();
			if (scan?.scanId === scanId) scan = null;
			if (open?.scanId === scanId) open = null;
		},
		async getTreeSummary(scanId) {
			const delay = scanSettings.treeDelayMs;
			if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
			const current = openTree(scanId);
			return summaryOf(current, trashed.get(current.driveId) ?? 0);
		},
		async getView(scanId, focus, depth, minFraction) {
			return openTree(scanId).tree.view(focus, depth, minFraction);
		},
		async getNode(scanId, node) {
			return openTree(scanId).tree.detail(node);
		},
		async getChildren(scanId, node, limit) {
			return openTree(scanId).tree.children(node, limit);
		},
		async getUnreadableFolders(scanId, limit) {
			const current = openTree(scanId);
			if (!Number.isInteger(limit) || limit < 1 || limit > MAX_UNREADABLE) {
				throw treeError('invalidLimit');
			}
			const folders = unreadableOf(current);
			return {
				generation: current.tree.generation,
				folders: folders.slice(0, limit),
				total: folders.length
			};
		},
		async getSuggestions(scanId) {
			const delay = scanSettings.suggestDelayMs;
			if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
			const current = openTree(scanId);
			if (suggestFail) {
				if (suggestFail === 'once') suggestFail = false;
				throw { code: 'failed', detail: 'simulated failure' } satisfies SuggestError;
			}
			if (scanSettings.suggest === 'none') {
				return { generation: current.tree.generation, items: [] };
			}
			return suggestionsFor(
				current.tree,
				suggestionFixtureFor(current.tree.rootPath, scanSettings.suggest === 'excluded')
			);
		},
		async revealInFileManager(scanId, node) {
			act('reveal', scanId, node);
		},
		async copyPath(scanId, node) {
			const path = act('copy', scanId, node);
			// In the development browser the real clipboard is harmless (and may be refused).
			await navigator.clipboard?.writeText(path).catch(() => undefined);
		},
		async deleteNodes(scanId, nodes, mode, onProgress) {
			// Like the real backend (D7): one at a time, the whole request checked first, the tree
			// updated at the end, so views answer with the tree as it was meanwhile.
			if (deleting) throw { code: 'alreadyDeleting' } satisfies DeleteError;
			if (open?.scanId !== scanId) throw { code: 'scanNotOpen' } satisfies DeleteError;
			const current = open;
			const ids = current.tree.plan(nodes);
			const guarded = scanSettings.protect
				? ids.find((id) => current.tree.detail(id).name === scanSettings.protect)
				: undefined;
			if (guarded !== undefined) {
				throw {
					code: 'protected',
					node: guarded,
					protection: { code: 'itself' }
				} satisfies DeleteError;
			}
			deleting = true;
			undoable = null;
			try {
				const items: DeletedItem[] = [];
				let bytes = 0;
				for (const id of ids) {
					const delay = scanSettings.deleteDelayMs;
					if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
					const item = current.tree.outcome(id, mode);
					items.push(item);
					record('delete', item.path);
					bytes += current.tree.detail(id).bytes;
					onProgress({ done: items.length, total: ids.length, bytes });
				}
				const stillOpen = open?.scanId === scanId;
				if (stillOpen) current.tree.apply(items);
				const freedBytes = items.reduce((sum, { outcome }) => sum + freedOf(outcome), 0);
				const total = (trashed.get(current.driveId) ?? 0) + (mode === 'trash' ? freedBytes : 0);
				trashed.set(current.driveId, total);
				if (mode === 'trash') {
					const moved = items.filter((i) => i.outcome.status === 'deleted').length;
					trashedItems.set(current.driveId, (trashedItems.get(current.driveId) ?? 0) + moved);
				}
				if (mode === 'permanent') {
					freed.set(current.driveId, (freed.get(current.driveId) ?? 0) + freedBytes);
				}
				const moved = items.filter((i) => i.outcome.status === 'deleted');
				const canUndo =
					stillOpen &&
					mode === 'trash' &&
					moved.length > 0 &&
					!items.some((i) => i.outcome.status === 'partial');
				if (canUndo) {
					lastUndoId += 1;
					undoable = {
						id: lastUndoId,
						scanId,
						generation: current.tree.generation,
						items: moved
					};
				}
				return {
					mode,
					generation: stillOpen ? current.tree.generation : null,
					freedBytes,
					trashedBytes: total,
					items,
					undoId: canUndo ? lastUndoId : null
				};
			} finally {
				deleting = false;
			}
		},
		async rescanFolder(scanId, node, onProgress) {
			// Like the real backend (D2): one change to the tree at a time, checked first, the tree
			// changed at the end, nothing changed if cancelled.
			const outcome = scanSettings.rescan;
			if (open?.scanId !== scanId) throw { code: 'scanNotOpen' } satisfies RescanError;
			const current = open;
			if (!current.tree.contains(node)) throw { code: 'noSuchNode' } satisfies RescanError;
			if (current.tree.detail(node).isFile || outcome === 'notAFolder') {
				throw { code: 'notAFolder' } satisfies RescanError;
			}
			if (deleting || rescanning || outcome === 'busy') {
				throw { code: 'busy' } satisfies RescanError;
			}
			deleting = true;
			const run = { scanId, cancelled: false };
			rescanning = run;
			try {
				const bytes = current.tree.detail(node).bytes;
				const steps = 4;
				for (let step = 1; step <= steps; step += 1) {
					const delay = scanSettings.rescanDelayMs;
					if (delay) await new Promise((resolve) => setTimeout(resolve, delay / steps));
					if (run.cancelled) throw { code: 'cancelled' } satisfies RescanError;
					onProgress({
						files: Math.round(12_480 * (step / steps)),
						dirs: Math.round(1_310 * (step / steps)),
						bytes: Math.round((bytes / 10) * (step / steps))
					});
				}
				if (open?.scanId !== scanId) throw { code: 'scanNotOpen' } satisfies RescanError;
				if (outcome === 'fail') {
					throw { code: 'failed', detail: 'simulated failure' } satisfies RescanError;
				}
				const change = outcome === 'gone' ? 'gone' : outcome === 'grow' ? 'grow' : 'shrink';
				record('rescan', current.tree.path(node));
				const { before, after } = current.tree.rescan(node, change);
				// The scan moved: the previous deletion can no longer be undone.
				undoable = null;
				return {
					generation: current.tree.generation,
					beforeBytes: before,
					afterBytes: after,
					gone: change === 'gone'
				};
			} finally {
				deleting = false;
				rescanning = null;
			}
		},
		async cancelRescan(scanId) {
			if (rescanning?.scanId === scanId) rescanning.cancelled = true;
		},
		async getScanDrift(scanId) {
			openTree(scanId);
			const answers: Record<string, ScanDrift> = {
				more: { state: 'stale', deltaBytes: 12_400_000_000 },
				less: { state: 'stale', deltaBytes: -8_000_000_000 },
				unknown: { state: 'unknown', deltaBytes: 0 }
			};
			return answers[drift] ?? { state: 'current', deltaBytes: 0 };
		},
		async undoDelete(scanId, undoId) {
			// Like the real backend (D4, D5): it counts as a deletion, only the last deletion to the
			// Trash of the open scan, once, and while the tree has not changed.
			if (deleting) throw { code: 'alreadyDeleting' } satisfies UndoError;
			if (open?.scanId !== scanId) throw { code: 'scanNotOpen' } satisfies UndoError;
			const current = open;
			const pending = undoable;
			if (
				scanSettings.undoFail === 'nothing' ||
				!pending ||
				pending.id !== undoId ||
				pending.scanId !== scanId ||
				pending.generation !== current.tree.generation
			) {
				throw { code: 'nothingToUndo' } satisfies UndoError;
			}
			undoable = null;
			deleting = true;
			try {
				const delay = scanSettings.deleteDelayMs;
				if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
				const fail = scanSettings.undoFail;
				const items: UndoneItem[] = pending.items.map((item, index) => {
					const { node, name, path } = item;
					record('undo', path);
					if (
						index === pending.items.length - 1 &&
						(fail === 'occupied' || fail === 'notInTrash' || fail === 'parentGone')
					) {
						return { node, name, path, outcome: { status: 'failed', reason: { code: fail } } };
					}
					const bytes = freedOf(item.outcome);
					return { node, name, path, outcome: { status: 'restored', bytes } };
				});
				const stillOpen = open?.scanId === scanId;
				let restoredBytes = 0;
				for (const item of items) {
					if (item.outcome.status !== 'restored') continue;
					restoredBytes += item.outcome.bytes;
					if (stillOpen) current.tree.restore(item.node);
				}
				const left = Math.max(0, (trashed.get(current.driveId) ?? 0) - restoredBytes);
				trashed.set(current.driveId, left);
				const back = items.filter((i) => i.outcome.status === 'restored').length;
				trashedItems.set(
					current.driveId,
					Math.max(0, (trashedItems.get(current.driveId) ?? 0) - back)
				);
				return {
					generation: stillOpen ? current.tree.generation : null,
					restoredBytes,
					trashedBytes: left,
					items
				};
			} finally {
				deleting = false;
			}
		},
		async getTrashInfo(driveId) {
			const drive = trashDrive(driveId);
			const movedBytes = trashed.get(drive.id) ?? 0;
			if (scanSettings.trash === 'noTrash') {
				return { driveId: drive.id, state: { status: 'noTrash' }, movedBytes };
			}
			if (scanSettings.trash === 'noAccess') {
				return { driveId: drive.id, state: { status: 'noAccess' }, movedBytes };
			}
			const before = already.get(drive.id) ?? { bytes: 0, items: 0 };
			return {
				driveId: drive.id,
				state: {
					status: 'available',
					totalBytes: before.bytes + movedBytes,
					items: before.items + (trashedItems.get(drive.id) ?? 0)
				},
				movedBytes
			};
		},
		async emptyTrash(driveId) {
			// Like the real backend (D3): it counts as a deletion, touches nothing when refused, and
			// what was in the Trash can no longer be undone.
			const drive = trashDrive(driveId);
			if (deleting) throw { code: 'alreadyDeleting' } satisfies EmptyTrashError;
			if (scanSettings.trash === 'noTrash') throw { code: 'noTrash' } satisfies EmptyTrashError;
			if (scanSettings.trash === 'noAccess') throw { code: 'noAccess' } satisfies EmptyTrashError;
			deleting = true;
			try {
				const delay = scanSettings.deleteDelayMs;
				if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
				if (scanSettings.trash === 'fail') {
					throw { code: 'failed', detail: 'HRESULT 0x80004005' } satisfies EmptyTrashError;
				}
				record('emptyTrash', drive.id);
				const before = already.get(drive.id) ?? { bytes: 0, items: 0 };
				const total = before.bytes + (trashed.get(drive.id) ?? 0);
				const stuck =
					scanSettings.trash === 'partial' ? Math.min(MOCK_TRASH_STUCK_BYTES, total) : 0;
				const errors: FailedEntry[] =
					stuck > 0 ? [{ path: stuckPath(drive), reason: { code: 'inUse' } }] : [];
				already.set(drive.id, { bytes: stuck, items: stuck > 0 ? 1 : 0 });
				trashed.set(drive.id, 0);
				trashedItems.set(drive.id, 0);
				freed.set(drive.id, (freed.get(drive.id) ?? 0) + total - stuck);
				if (open?.driveId === drive.id) undoable = null;
				return {
					freedBytes: total - stuck,
					remainingBytes: stuck,
					errorCount: errors.length,
					errors,
					trashedBytes: 0,
					// The simulated trees have no Trash folder: nothing in them changes.
					generation: null
				};
			} finally {
				deleting = false;
			}
		},
		async openTrash(driveId) {
			const drive = trashDrive(driveId);
			if (scanSettings.trash === 'noTrash') throw { code: 'noTrash' } satisfies EmptyTrashError;
			record('openTrash', drive.id);
		},
		async checkPermissions() {
			return permissionStatus(drives, perm);
		},
		async openPermissionSettings() {
			if (permissionStatus(drives, perm).os !== 'macos') {
				throw { code: 'notSupported' } satisfies PermissionError;
			}
			if (scanSettings.permFail === 'settings') {
				throw { code: 'failed', detail: 'LSOpenURLsWithRole() failed' } satisfies PermissionError;
			}
			record('openPermissionSettings', '');
		},
		async restartApp() {
			record('restartApp', '');
		},
		async relaunchElevated() {
			const status = permissionStatus(drives, perm);
			if (status.os !== 'windows') throw { code: 'notSupported' } satisfies RelaunchError;
			if (status.elevated) throw { code: 'alreadyElevated' } satisfies RelaunchError;
			if (scanSettings.permFail === 'cancelled')
				throw { code: 'cancelled' } satisfies RelaunchError;
			if (scanSettings.permFail === 'failed') {
				throw { code: 'failed', detail: 'ShellExecuteExW failed' } satisfies RelaunchError;
			}
			record('relaunchElevated', '');
		}
	};

	/** The listed drive `driveId`, or the `notADrive` code. */
	function trashDrive(driveId: string): Drive {
		const drive = drives.find((d) => d.id === driveId);
		if (!drive) throw { code: 'notADrive' } satisfies EmptyTrashError;
		return drive;
	}

	/** Records an action for the end-to-end tests. */
	function record(action: MockAction['action'], path: string): void {
		if (typeof window !== 'undefined') {
			window.__barrenderoMockActions ??= [];
			window.__barrenderoMockActions.push({ action, path });
		}
	}

	/** Resolves the path like the real backend and records the action, or throws its code. */
	function act(action: MockAction['action'], scanId: number, node: NodeId): string {
		if (open?.scanId !== scanId) throw ACTION_SCAN_NOT_OPEN;
		const tree = open.tree;
		if (!tree.contains(node)) throw { code: 'noSuchNode' } satisfies ActionError;
		if (scanSettings.gone && tree.detail(node).name === scanSettings.gone) {
			throw { code: 'pathGone' } satisfies ActionError;
		}
		const path = tree.path(node);
		record(action, path);
		return path;
	}
}

/**
 * The simulated permissions: Windows when the listed drives are Windows drives (`?drives=windows`),
 * macOS otherwise; `perm` as `?perm=` says.
 */
export function permissionStatus(drives: readonly Drive[], perm: string): PermissionStatus {
	if (drives.some((d) => /^[A-Za-z]:\\/.test(d.id))) {
		return { os: 'windows', elevated: perm !== 'missing' };
	}
	const fullDiskAccess =
		perm === 'missing' ? 'missing' : perm === 'unknown' ? 'unknown' : 'granted';
	return { os: 'macos', fullDiskAccess };
}

/** The file in use that stays in the Trash with `&trash=partial`. */
function stuckPath(drive: Drive): string {
	return drive.id.endsWith('\\')
		? `${drive.id}$Recycle.Bin\\grabacion.mp4`
		: `${drive.isBoot ? MOCK_APP_INFO.homeDir : drive.id}/.Trash/Grabación.mov`;
}

/** Bytes an outcome freed or moved to the Trash. */
function freedOf(outcome: DeletedItem['outcome']): number {
	if (outcome.status === 'deleted') return outcome.bytes;
	if (outcome.status === 'partial') return outcome.freedBytes;
	return 0;
}
