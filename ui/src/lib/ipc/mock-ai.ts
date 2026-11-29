import macos from '../../../fixtures/ai/macos.json' with { type: 'json' };
import windows from '../../../fixtures/ai/windows.json' with { type: 'json' };
import demo from '../../../fixtures/ai/demo.json' with { type: 'json' };
import driveMacos from '../../../fixtures/ai/drive-macos.json' with { type: 'json' };
import driveWindows from '../../../fixtures/ai/drive-windows.json' with { type: 'json' };
import { driveDrift, dropRuleOverlaps } from '#lib/ai/drive-checks.ts';
import type { MockTree } from './mock-tree.ts';
import type {
	Action,
	AiError,
	AiModel,
	AiProgress,
	AiReportRef,
	AiSettings,
	AiStatus,
	Backend,
	DriveReportView,
	FolderReportView,
	Language,
	NodeId,
	Recommendation,
	Safety,
	Suggestion
} from './types.ts';

// The AI of the simulated backend (add-ai-folder-explain, design D12): Claude Code is played by
// `?ai=` (its status), `&aiOn` (the AI on at start), `&aiFail=<code>` (how a query fails;
// `&aiFailOnce`, only the first time), `&aiDelay=<ms>` (how long a query takes) and `&aiReports`
// (a saved report of the folder of `ui/fixtures/ai/`, two days old and out of date). Reports are
// checked against the tree as the backend does: a path that is not there is dropped, a
// protected folder never comes out as «delete», and «safe» stays only inside a folder that is
// just a cache or where a safe suggestion of the rules vouches for it (harden-ai-explain, D1/D8).
//
// The analysis of the whole drive (add-ai-drive-analysis, D9) answers with
// `ui/fixtures/ai/drive-<system>.json`, checked like the backend does: against the tree from its
// root, and without what the rules suggest now. `&aiDrive=saved` starts with that analysis saved
// three hours ago; `&aiDrive=stale`, five days ago, with 80 GB more in use then.

/** Where the simulated backend remembers the AI settings, as the real one does in its file. */
export const AI_SETTINGS_KEY = 'barrendero.settings.ai';

/** The version of Claude Code it plays. */
export const MOCK_CLAUDE_VERSION = '2.1.332';

/** What `claude -p` says when it is not signed in (the detail of `notLoggedIn`). */
export const MOCK_NOT_LOGGED_IN = 'Not logged in · Please run /login';

/** How long a query takes by default, in ms. */
export const MOCK_AI_DELAY_MS = 1500;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface MockAiSettings {
	/** `?ai=`: `ready` (default), `notInstalled`, `notLoggedIn` or `unknown`. */
	status?: string | null;
	/** `&aiOn`: the AI on at start, whatever was remembered. */
	on?: boolean;
	/** `&aiFail=`: the `AiError` code a query fails with. */
	fail?: string | null;
	/** `&aiFailOnce`: only the first query fails. */
	failOnce?: boolean;
	/** `&aiDelay=`: how long a query takes, in ms. */
	delayMs?: number | null;
	/** `&aiReports`: start with the saved report of the fixture's folder. */
	reports?: boolean;
	/** `&aiDrive=`: `saved` or `stale`, a saved analysis of the drive (add-ai-drive-analysis). */
	drive?: string | null;
}

/** What the AI needs from the rest of the simulated backend. */
export interface MockAiDeps {
	/** The open scan, or throws its `TreeError`. */
	open(scanId: number): { tree: MockTree; driveId: string; scannedAt: number };
	language(): Language;
	/** Whether saving a setting fails (`&settingsSaveFail`). */
	saveFails(): boolean;
	saveError(): unknown;
	now(): number;
	storage(): Storage | null;
	/** What the rules suggest now in the open scan (add-ai-drive-analysis). */
	suggestions(scanId: number): Suggestion[];
	/** The space in use of the drive now, or `null` if it does not say. */
	usedNow(driveId: string): number | null;
}

interface FixtureRecommendation {
	path: string;
	action: string;
	safety: string;
	reason: { es: string; en: string };
}

interface AiFixture {
	folder: string;
	model: string;
	summary: { es: string; en: string };
	recommendations: FixtureRecommendation[];
}

// `demo` is the report of ~/Library in the made-up tree of the public screenshots (`?tree=demo`,
// add-public-site): the tree decides which one applies, since each folder is in only one.
const FIXTURES: AiFixture[] = [macos, windows, demo];

interface DriveFixture {
	model: string;
	overview: { es: string; en: string };
	recommendations: FixtureRecommendation[];
}

const HOUR_MS = 60 * 60 * 1000;

/** How much more was in use when the stale analysis was made (`&aiDrive=stale`). */
export const MOCK_STALE_DRIVE_BYTES = 80_000_000_000;

const MODELS: readonly AiModel[] = ['fable', 'opus', 'sonnet', 'haiku'];

const CONCRETE_MODEL: Record<AiModel, string> = {
	fable: 'claude-fable-5-2',
	opus: 'claude-opus-5-5',
	sonnet: 'claude-sonnet-5-5',
	haiku: 'claude-haiku-5-5'
};

/** The AI settings remembered in `localStorage`; unknown or missing, off and Opus. */
export function storedAiSettings(store: Storage | null): AiSettings {
	try {
		const value = JSON.parse(store?.getItem(AI_SETTINGS_KEY) ?? '{}') as Partial<AiSettings>;
		return {
			enabled: value.enabled === true,
			model: MODELS.includes(value.model as AiModel) ? (value.model as AiModel) : 'opus'
		};
	} catch {
		return { enabled: false, model: 'opus' };
	}
}

function isWindows(path: string): boolean {
	return /^[A-Za-z]:\\/.test(path);
}

/** The home folder of the simulated user, on the system of the tree. */
export function mockHome(rootPath: string): string {
	return isWindows(rootPath) ? 'C:\\Users\\jomalopez' : '/Users/jomalopez';
}

/** `path` with the home folder as `~`, as the backend shows it. */
export function withTilde(path: string, home: string): string {
	const sep = isWindows(home) ? '\\' : '/';
	if (path === home) return '~';
	return path.startsWith(home + sep) ? '~' + path.slice(home.length) : path;
}

function under(path: string, folder: string): boolean {
	const sep = isWindows(folder) ? '\\' : '/';
	if (path === folder) return true;
	return path.startsWith(folder.endsWith(sep) ? folder : folder + sep);
}

const DELETING: readonly Action[] = ['delete', 'deleteContents'];

/** Folder names that are only caches, anywhere (`kind::STRICT_CACHE_NAMES` in the core). */
const STRICT_CACHE_NAMES = ['caches', 'cache', '.cache', 'temp', 'tmp'];

/** Whether `path` is, or is inside, a folder that is only a cache (`is_strict_cache`): not all of
 * `~/Library` or `AppData`, which are Cache in the legend but also hold the data of apps. */
export function isStrictCache(path: string, home: string): boolean {
	const windows = isWindows(path);
	const names = path.split(windows ? /[\\/]/ : '/').filter((n) => n !== '');
	if (names.some((n) => STRICT_CACHE_NAMES.includes(n.toLowerCase()))) return true;
	const exact = windows
		? ['C:\\Windows\\Temp']
		: [`${home}/Library/Caches`, '/Library/Caches', '/private/var/folders'];
	const lower = path.toLowerCase();
	return exact.some((cache) => under(lower, cache.toLowerCase()));
}

/** What the safe suggestions of `rules` vouch for (`ai::Vouched` in the core): their nodes and
 * what is inside them, and a folder mostly made of them, but not what else it holds. */
export function vouchedBy(tree: MockTree, rules: readonly Suggestion[]): (node: NodeId) => boolean {
	const nodes = rules
		.filter((s) => s.safety === 'safe')
		.flatMap((s) => s.nodes)
		.filter((n) => tree.contains(n))
		.map((n) => ({ path: tree.path(n), bytes: tree.detail(n).bytes }));
	const outermost = nodes.filter(
		(n) => !nodes.some((other) => other.path !== n.path && under(n.path, other.path))
	);
	return (node) => {
		const path = tree.path(node);
		if (nodes.some((n) => under(path, n.path))) return true;
		const held = outermost
			.filter((n) => n.path !== path && under(n.path, path))
			.reduce((sum, n) => sum + n.bytes, 0);
		return held * 2 > tree.detail(node).bytes;
	};
}

/** Claude's recommendations checked against the tree, as `ai::reconcile` in the core, with the
 * suggestions of the rules now to vouch for «safe». */
export function reconcile(
	tree: MockTree,
	focus: NodeId,
	raw: readonly { path: string; action: Action; safety: Safety; reason: string }[],
	rules: readonly Suggestion[]
): { recommendations: Recommendation[]; dropped: number } {
	const focusPath = tree.path(focus);
	const home = mockHome(tree.rootPath);
	const vouched = vouchedBy(tree, rules);
	const recommendations: Recommendation[] = [];
	let dropped = 0;
	for (const rec of raw) {
		const node = tree.find(rec.path);
		if (
			node === null ||
			!under(rec.path, focusPath) ||
			recommendations.some((r) => r.node === node)
		) {
			dropped += 1;
			continue;
		}
		const detail = tree.detail(node);
		const action =
			detail.protected && DELETING.includes(rec.action) ? ('review' as const) : rec.action;
		// Claude alone does not make a folder safe (a name may carry instructions for it).
		const backed = vouched(node) || isStrictCache(detail.path, home);
		recommendations.push({
			node,
			path: withTilde(detail.path, home),
			bytes: detail.bytes,
			action,
			safety: detail.protected || (rec.safety === 'safe' && !backed) ? 'review' : rec.safety,
			reason: rec.reason,
			protected: detail.protected
		});
	}
	return { recommendations, dropped };
}

/** Claude's answer for a folder: the fixture's for its folder, a generic one otherwise. */
function answerFor(
	tree: MockTree,
	node: NodeId,
	language: Language
): { summary: string; raw: Parameters<typeof reconcile>[2] } {
	const path = tree.path(node);
	const fixture = FIXTURES.find((f) => f.folder === path);
	if (fixture) {
		return {
			summary: fixture.summary[language],
			raw: fixture.recommendations.map((r) => ({
				path: r.path,
				action: r.action as Action,
				safety: r.safety as Safety,
				reason: r.reason[language]
			}))
		};
	}
	const children = tree.children(node, 2).items.filter((c) => !c.isFile);
	const names = children.map((c) => `«${c.name}»`).join(language === 'es' ? ' y ' : ' and ');
	const name = tree.detail(node).name;
	return {
		summary:
			language === 'es'
				? `«${name}» no es una carpeta conocida. Lo que más ocupa dentro es ${names || 'su contenido'}; revisa qué contiene antes de borrar nada.`
				: `“${name}” is not a well-known folder. What takes the most space in it is ${names || 'its contents'}; check what it holds before deleting anything.`,
		raw: children.map((c) => ({
			path: tree.path(c.id as NodeId),
			action: 'review' as Action,
			safety: 'review' as Safety,
			reason:
				language === 'es'
					? 'Revisa qué contiene antes de borrarla.'
					: 'Check what it holds before deleting it.'
		}))
	};
}

/** What was sent for `node`, as the backend shows it («Ver lo que se envió»). */
function sentJson(tree: MockTree, node: NodeId, language: Language): string {
	const detail = tree.detail(node);
	const home = mockHome(tree.rootPath);
	const children = tree.children(node, 8).items;
	return JSON.stringify(
		{
			task: 'explainFolder',
			language,
			digest: {
				os: isWindows(tree.rootPath) ? 'windows' : 'macos',
				focus: {
					path: withTilde(detail.path, home),
					bytes: detail.bytes,
					files: detail.files,
					dirs: detail.dirs,
					kind: detail.kind,
					protected: detail.protected
				},
				tree: {
					name: detail.name,
					bytes: detail.bytes,
					children: children.map((c) => ({ name: c.name, bytes: c.bytes, kind: c.kind }))
				}
			}
		},
		null,
		2
	);
}

interface SavedMockReport {
	path: string;
	summary: string;
	raw: Parameters<typeof reconcile>[2];
	model: string;
	language: Language;
	createdAt: number;
	scannedAt: number;
	bytesAtAsk: number;
	sent: string;
}

function aiError(code: string): AiError {
	switch (code) {
		case 'notLoggedIn':
			return { code: 'notLoggedIn', detail: MOCK_NOT_LOGGED_IN };
		case 'usageLimit':
			return {
				code: 'usageLimit',
				detail: 'Claude usage limit reached. Your limit will reset at 5pm.'
			};
		case 'serviceError':
			return { code: 'serviceError', detail: 'API Error: 529 Overloaded' };
		case 'badResponse':
			return { code: 'badResponse', detail: 'no structured_output: Here is the report…' };
		case 'timeout':
			return { code: 'timeout' };
		case 'notInstalled':
			return { code: 'notInstalled' };
		default:
			return { code: 'serviceError', detail: `simulated ${code}` };
	}
}

interface SavedMockDrive {
	overview: string;
	raw: Parameters<typeof reconcile>[2];
	model: string;
	language: Language;
	createdAt: number;
	usedAtAsk: number;
	sent: string;
}

/** The analysis of the drive of the fixture of the tree's system. */
function driveAnswer(
	tree: MockTree,
	language: Language
): { overview: string; raw: Parameters<typeof reconcile>[2]; model: string } {
	const fixture: DriveFixture = isWindows(tree.rootPath) ? driveWindows : driveMacos;
	return {
		overview: fixture.overview[language],
		model: fixture.model,
		raw: fixture.recommendations.map((r) => ({
			path: r.path,
			action: r.action as Action,
			safety: r.safety as Safety,
			reason: r.reason[language]
		}))
	};
}

/** What was sent for the drive, as the backend shows it («Ver lo que se envió»). */
function driveSentJson(
	tree: MockTree,
	language: Language,
	rules: readonly Suggestion[],
	usedNow: number | null
): string {
	const home = mockHome(tree.rootPath);
	const root = tree.detail(tree.root);
	return JSON.stringify(
		{
			task: 'analyzeDrive',
			language,
			digest: {
				os: isWindows(tree.rootPath) ? 'windows' : 'macos',
				focus: {
					path: tree.rootPath,
					bytes: root.bytes,
					files: root.files,
					dirs: root.dirs,
					kind: root.kind,
					protected: root.protected
				},
				tree: {
					name: tree.rootPath,
					bytes: root.bytes,
					children: tree
						.children(tree.root, 8)
						.items.map((c) => ({ name: c.name, bytes: c.bytes, kind: c.kind }))
				},
				driveFree: usedNow === null ? 0 : Math.max(root.bytes - usedNow, 0),
				trashBytes: null,
				ruleSuggestions: rules
					.filter((r) => r.nodes.length > 0)
					.map((r) => ({
						rule: r.rule,
						group: r.group,
						safety: r.safety,
						paths: r.nodes.slice(0, 10).map((n) => withTilde(tree.path(n), home)),
						count: r.nodes.length,
						bytes: r.bytes
					}))
			}
		},
		null,
		2
	);
}

/** The AI methods of the simulated backend. */
export function createMockAi(
	settings: MockAiSettings,
	deps: MockAiDeps
): Pick<
	Backend,
	| 'getAiSettings'
	| 'setAiEnabled'
	| 'setAiModel'
	| 'getAiStatus'
	| 'explainFolder'
	| 'cancelAi'
	| 'listAiReports'
	| 'getAiReport'
	| 'getAiReportDigest'
	| 'analyzeDrive'
	| 'getDriveReport'
	| 'getDriveReportDigest'
> & {
	/** The scan was closed: its analysis of the drive stops (`closeScan`). */
	cancelScan(scanId: number): void;
} {
	let ai = storedAiSettings(deps.storage());
	if (settings.on) ai = { ...ai, enabled: true };
	let failNext = settings.fail ?? null;
	let running: { cancelled: boolean; wake: () => void; scanId?: number } | null = null;
	/** Saved analyses of each drive (add-ai-drive-analysis). */
	const savedDrives = new Map<string, SavedMockDrive>();
	const seededDrives = new Set<string>();
	/** Saved reports by drive and folder path. */
	const saved = new Map<string, SavedMockReport>();
	const seeded = new Set<string>();
	const key = (driveId: string, path: string) => `${driveId}\u0000${path}`;

	const save = (next: AiSettings) => {
		ai = next;
		if (deps.saveFails()) throw deps.saveError();
		deps.storage()?.setItem(AI_SETTINGS_KEY, JSON.stringify(next));
	};

	/** With `&aiReports`, the fixture's folder of this drive has a saved report. */
	const seed = (open: { tree: MockTree; driveId: string }) => {
		if (!settings.reports || seeded.has(open.driveId)) return;
		seeded.add(open.driveId);
		const fixture = FIXTURES.find((f) => open.tree.find(f.folder) !== null);
		const node = fixture ? open.tree.find(fixture.folder) : null;
		if (!fixture || node === null) return;
		const language = deps.language();
		const answer = answerFor(open.tree, node, language);
		const createdAt = deps.now() - 2 * DAY_MS;
		saved.set(key(open.driveId, fixture.folder), {
			path: fixture.folder,
			summary: answer.summary,
			raw: answer.raw,
			model: fixture.model,
			language,
			createdAt,
			scannedAt: createdAt - 60 * 60 * 1000,
			// The folder shrank since: it is out of date.
			bytesAtAsk: Math.round(open.tree.detail(node).bytes * 1.085),
			sent: sentJson(open.tree, node, language)
		});
	};

	/** With `&aiDrive=saved|stale`, the drive has a saved analysis. */
	const seedDrive = (scanId: number, open: { tree: MockTree; driveId: string }) => {
		if (!settings.drive || seededDrives.has(open.driveId)) return;
		seededDrives.add(open.driveId);
		const stale = settings.drive === 'stale';
		const language = deps.language();
		const answer = driveAnswer(open.tree, language);
		const used = deps.usedNow(open.driveId) ?? 0;
		savedDrives.set(open.driveId, {
			...answer,
			language,
			createdAt: deps.now() - (stale ? 5 * DAY_MS : 3 * HOUR_MS),
			usedAtAsk: stale ? used + MOCK_STALE_DRIVE_BYTES : used,
			sent: driveSentJson(open.tree, language, deps.suggestions(scanId), used)
		});
	};

	/** As the backend's `drive_view`: checked against the tree and the rules of now. */
	const driveView = (
		scanId: number,
		open: { tree: MockTree; driveId: string },
		report: SavedMockDrive
	): DriveReportView => {
		const { tree } = open;
		const rules = deps.suggestions(scanId);
		const checked = reconcile(tree, tree.root, report.raw, rules);
		const ruleNodes = rules
			.flatMap((s) => s.nodes)
			.filter((n) => tree.contains(n))
			.map((n) => ({ path: tree.path(n), bytes: tree.detail(n).bytes }));
		const placed = checked.recommendations.map((r) => ({
			rec: r,
			path: tree.path(r.node),
			bytes: r.bytes
		}));
		const overlaps = dropRuleOverlaps(placed, ruleNodes, isWindows(tree.rootPath) ? '\\' : '/');
		const usedNow = deps.usedNow(open.driveId);
		return {
			overview: report.overview,
			recommendations: overlaps.kept.map((k) => k.rec),
			model: report.model,
			language: report.language,
			createdAt: report.createdAt,
			usedAtAsk: report.usedAtAsk,
			usedNow,
			driftBytes: usedNow === null ? null : driveDrift(report.usedAtAsk, usedNow),
			droppedNotInScan: checked.dropped,
			droppedRuleOverlap: overlaps.dropped
		};
	};

	/** Waits `delayMs` (or the default) as a query does, sending the progress; `cancelled` if so. */
	const wait = async (
		me: { cancelled: boolean; wake: () => void },
		onProgress: (progress: AiProgress) => void
	) => {
		const total = settings.delayMs ?? MOCK_AI_DELAY_MS;
		let waited = 0;
		while (waited < total && !me.cancelled) {
			const step = Math.min(1000, total - waited);
			await new Promise<void>((resolve) => {
				const timer = setTimeout(resolve, step);
				me.wake = () => {
					clearTimeout(timer);
					resolve();
				};
			});
			waited += step;
			if (!me.cancelled && waited % 1000 === 0) {
				onProgress({ kind: 'elapsed', secs: waited / 1000 });
			}
		}
		if (me.cancelled) throw { code: 'cancelled' } satisfies AiError;
		if (settings.status === 'notLoggedIn') throw aiError('notLoggedIn');
		if (failNext) {
			const code = failNext;
			if (settings.failOnce) failNext = null;
			throw aiError(code);
		}
	};

	const view = (
		scanId: number,
		tree: MockTree,
		node: NodeId,
		report: SavedMockReport
	): FolderReportView => {
		const checked = reconcile(tree, node, report.raw, deps.suggestions(scanId));
		return {
			summary: report.summary,
			recommendations: checked.recommendations,
			dropped: checked.dropped,
			model: report.model,
			language: report.language,
			createdAt: report.createdAt,
			scannedAt: report.scannedAt,
			bytesAtAsk: report.bytesAtAsk,
			bytesNow: tree.detail(node).bytes
		};
	};

	const folderOf = (scanId: number, node: NodeId) => {
		const open = deps.open(scanId);
		seed(open);
		if (!open.tree.contains(node) || open.tree.detail(node).isFile) {
			throw { code: 'notAFolder' } satisfies AiError;
		}
		return open;
	};

	return {
		async getAiSettings() {
			return { ...ai };
		},
		async setAiEnabled(enabled) {
			save({ ...ai, enabled });
		},
		async setAiModel(model) {
			save({ ...ai, model });
		},
		async getAiStatus(): Promise<AiStatus> {
			if (!ai.enabled) throw { code: 'disabled' } satisfies AiError;
			switch (settings.status) {
				case 'notInstalled':
					return { state: 'notInstalled' };
				case 'notLoggedIn':
					return { state: 'notLoggedIn', version: MOCK_CLAUDE_VERSION };
				case 'unknown':
					return {
						state: 'unknown',
						version: MOCK_CLAUDE_VERSION,
						detail: 'claude auth status gave no answer'
					};
				default:
					return { state: 'ready', version: MOCK_CLAUDE_VERSION, subscription: 'max' };
			}
		},
		async explainFolder(scanId, node, onProgress: (progress: AiProgress) => void) {
			if (!ai.enabled) throw { code: 'disabled' } satisfies AiError;
			if (running) throw { code: 'busy' } satisfies AiError;
			const open = folderOf(scanId, node);
			if (settings.status === 'notInstalled') throw aiError('notInstalled');
			const me = { cancelled: false, wake: () => {} };
			running = me;
			try {
				const model = ai.model;
				const language = deps.language();
				onProgress({ kind: 'started', model });
				await wait(me, onProgress);
				const answer = answerFor(open.tree, node, language);
				const report: SavedMockReport = {
					path: open.tree.path(node),
					summary: answer.summary,
					raw: answer.raw,
					// The model chosen in Settings is the one that answers.
					model: CONCRETE_MODEL[model],
					language,
					createdAt: deps.now(),
					scannedAt: open.scannedAt,
					bytesAtAsk: open.tree.detail(node).bytes,
					sent: sentJson(open.tree, node, language)
				};
				saved.set(key(open.driveId, report.path), report);
				return view(scanId, open.tree, node, report);
			} finally {
				if (running === me) running = null;
			}
		},
		async cancelAi() {
			if (running) {
				running.cancelled = true;
				running.wake();
			}
		},
		cancelScan(scanId) {
			if (running && running.scanId === scanId) {
				running.cancelled = true;
				running.wake();
			}
		},
		async analyzeDrive(scanId, onProgress: (progress: AiProgress) => void) {
			if (!ai.enabled) throw { code: 'disabled' } satisfies AiError;
			if (running) throw { code: 'busy' } satisfies AiError;
			const open = deps.open(scanId);
			seedDrive(scanId, open);
			if (settings.status === 'notInstalled') throw aiError('notInstalled');
			const me = { cancelled: false, wake: () => {}, scanId };
			running = me;
			try {
				const model = ai.model;
				const language = deps.language();
				const rules = deps.suggestions(scanId);
				const used = deps.usedNow(open.driveId);
				onProgress({ kind: 'started', model });
				await wait(me, onProgress);
				// Closed meanwhile: nothing is saved.
				const current = deps.open(scanId);
				const answer = driveAnswer(current.tree, language);
				const report: SavedMockDrive = {
					overview: answer.overview,
					raw: answer.raw,
					// The model chosen in Settings is the one that answers.
					model: CONCRETE_MODEL[model],
					language,
					createdAt: deps.now(),
					usedAtAsk: used ?? 0,
					sent: driveSentJson(current.tree, language, rules, used)
				};
				savedDrives.set(current.driveId, report);
				return driveView(scanId, current, report);
			} finally {
				if (running === me) running = null;
			}
		},
		async getDriveReport(scanId) {
			const open = deps.open(scanId);
			seedDrive(scanId, open);
			const report = savedDrives.get(open.driveId);
			return report ? driveView(scanId, open, report) : null;
		},
		async getDriveReportDigest(scanId) {
			const open = deps.open(scanId);
			seedDrive(scanId, open);
			return savedDrives.get(open.driveId)?.sent ?? null;
		},
		async listAiReports(scanId): Promise<AiReportRef[]> {
			const open = deps.open(scanId);
			seed(open);
			const refs: AiReportRef[] = [];
			const prefix = key(open.driveId, '');
			for (const [k, report] of saved) {
				if (!k.startsWith(prefix)) continue;
				const node = open.tree.find(report.path);
				if (node !== null) refs.push({ node, createdAt: report.createdAt });
			}
			return refs.sort((a, b) => a.node - b.node);
		},
		async getAiReport(scanId, node) {
			const open = folderOf(scanId, node);
			const report = saved.get(key(open.driveId, open.tree.path(node)));
			return report ? view(scanId, open.tree, node, report) : null;
		},
		async getAiReportDigest(scanId, node) {
			const open = folderOf(scanId, node);
			return saved.get(key(open.driveId, open.tree.path(node)))?.sent ?? null;
		}
	};
}
