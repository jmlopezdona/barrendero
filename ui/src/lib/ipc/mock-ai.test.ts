// The AI of the simulated backend (add-ai-folder-explain, D12): the same contract as the AI
// commands of the real one.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	AI_SETTINGS_KEY,
	isStrictCache,
	mockHome,
	storedAiSettings,
	withTilde
} from './mock-ai.ts';
import { createMockBackend, type MockScanSettings } from './mock.ts';
import type { Clock } from './mock-scan.ts';
import type { AiError, AiProgress, Backend } from './types.ts';

/** A clock whose timers run at once when asked, so that the scan takes no time. */
function fastClock(): { clock: Clock; run: () => void } {
	let timers: { run: () => void; every: boolean }[] = [];
	const add = (every: boolean, run: () => void) => {
		const timer = { run, every };
		timers.push(timer);
		return () => {
			timers = timers.filter((t) => t !== timer);
		};
	};
	return {
		clock: { every: (_ms, run) => add(true, run), after: (_ms, run) => add(false, run) },
		run: () => {
			for (let guard = 0; guard < 1000 && timers.some((t) => !t.every); guard += 1) {
				const due = timers.find((t) => !t.every)!;
				timers = timers.filter((t) => t !== due);
				due.run();
			}
		}
	};
}

const NOW = Date.UTC(2026, 10, 28, 12);

/** `localStorage` of the browser, in memory (Vitest runs in Node). */
function memoryStorage(): Storage {
	const items = new Map<string, string>();
	return {
		get length() {
			return items.size;
		},
		clear: () => items.clear(),
		getItem: (k) => items.get(k) ?? null,
		key: (i) => [...items.keys()][i] ?? null,
		removeItem: (k) => void items.delete(k),
		setItem: (k, v) => void items.set(k, String(v))
	};
}

beforeEach(() => {
	vi.stubGlobal('localStorage', memoryStorage());
});

async function opened(
	settings: MockScanSettings = {},
	drives = 'macos',
	drive = '/'
): Promise<{ backend: Backend; id: number }> {
	const { clock, run } = fastClock();
	const backend = createMockBackend(drives, {
		scenario: 'instant',
		clock,
		now: () => NOW,
		...settings,
		ai: { on: true, delayMs: 0, ...settings.ai }
	});
	const id = await backend.startScan(drive, () => {});
	run();
	return { backend, id };
}

async function nodeOf(backend: Backend, id: number, ...names: string[]) {
	let current = (await backend.getTreeSummary(id)).root;
	for (const name of names) {
		const list = await backend.getChildren(id, current, 200);
		current = list.items.find((item) => item.name === name)!.id;
	}
	return current;
}

async function rejection(promise: Promise<unknown>): Promise<AiError> {
	try {
		await promise;
	} catch (error) {
		return error as AiError;
	}
	throw new Error('it did not reject');
}

const HOME = ['Users', 'jomalopez'];

describe('AI settings in the mock', () => {
	it('starts off with Opus and remembers the choice', async () => {
		localStorage.removeItem(AI_SETTINGS_KEY);
		const backend = createMockBackend('macos', {});
		expect(await backend.getAiSettings()).toEqual({ enabled: false, model: 'opus' });
		await backend.setAiEnabled(true);
		await backend.setAiModel('haiku');
		expect(storedAiSettings(localStorage)).toEqual({ enabled: true, model: 'haiku' });
		expect(await createMockBackend('macos', {}).getAiSettings()).toEqual({
			enabled: true,
			model: 'haiku'
		});
		localStorage.removeItem(AI_SETTINGS_KEY);
	});

	it('reads damaged or unknown values as off and Opus', () => {
		const store = new Map<string, string>();
		const fake = { getItem: (k: string) => store.get(k) ?? null } as Storage;
		store.set(AI_SETTINGS_KEY, '{ broken');
		expect(storedAiSettings(fake)).toEqual({ enabled: false, model: 'opus' });
		store.set(AI_SETTINGS_KEY, '{"enabled": "yes", "model": "gpt"}');
		expect(storedAiSettings(fake)).toEqual({ enabled: false, model: 'opus' });
	});

	it('applies the choice even if it cannot be saved, and rejects', async () => {
		localStorage.removeItem(AI_SETTINGS_KEY);
		const backend = createMockBackend('macos', { langSaveFail: true });
		const error = await rejection(backend.setAiEnabled(true));
		expect((error as unknown as { code: string }).code).toBe('saveFailed');
		expect((await backend.getAiSettings()).enabled).toBe(true);
		expect(localStorage.getItem(AI_SETTINGS_KEY)).toBeNull();
	});
});

describe('Claude Code status in the mock', () => {
	it('is refused with the AI off', async () => {
		localStorage.removeItem(AI_SETTINGS_KEY);
		const backend = createMockBackend('macos', {});
		expect(await rejection(backend.getAiStatus(false))).toEqual({ code: 'disabled' });
	});

	it('plays ?ai=', async () => {
		const status = async (ai: string | null) =>
			createMockBackend('macos', { ai: { on: true, status: ai } }).getAiStatus(false);
		expect(await status(null)).toEqual({ state: 'ready', version: '2.1.332', subscription: 'max' });
		expect(await status('notInstalled')).toEqual({ state: 'notInstalled' });
		expect(await status('notLoggedIn')).toEqual({ state: 'notLoggedIn', version: '2.1.332' });
		expect((await status('unknown')).state).toBe('unknown');
	});
});

describe('explainFolder in the mock', () => {
	it('answers the fixture of the home folder checked against the tree', async () => {
		const { backend, id } = await opened({ ai: { delayMs: 2000 } });
		await backend.setLanguageChoice('es');
		const home = await nodeOf(backend, id, ...HOME);
		const seen: AiProgress[] = [];
		const report = await backend.explainFolder(id, home, (p) => seen.push(p));
		expect(seen[0]).toEqual({ kind: 'started', model: 'opus' });
		expect(seen.filter((p) => p.kind === 'elapsed')).toEqual([
			{ kind: 'elapsed', secs: 1 },
			{ kind: 'elapsed', secs: 2 }
		]);
		expect(report.model).toBe('claude-opus-5-5');
		expect(report.summary).toContain('carpeta personal');
		// The made-up path is dropped.
		expect(report.dropped).toBe(1);
		expect(report.recommendations[0].path).toBe('~/Library/Developer/DerivedData');
		expect(report.recommendations[0].action).toBe('deleteContents');
		expect(report.recommendations[0].safety).toBe('safe');
		// RF-PRT-1: ~/Downloads is protected, so «review», never «delete».
		const downloads = report.recommendations.find((r) => r.path === '~/Downloads')!;
		expect(downloads.protected).toBe(true);
		expect(downloads.action).toBe('review');
		expect(downloads.safety).toBe('review');
		expect(report.bytesNow).toBe(report.bytesAtAsk);
	});

	it('answers in English and with the chosen model', async () => {
		const { backend, id } = await opened();
		await backend.setLanguageChoice('en');
		await backend.setAiModel('haiku');
		const home = await nodeOf(backend, id, ...HOME);
		const report = await backend.explainFolder(id, home, () => {});
		expect(report.language).toBe('en');
		expect(report.model).toBe('claude-haiku-5-5');
		expect(report.summary).toContain('home folder');
		localStorage.clear();
	});

	it('answers a generic report for any other folder', async () => {
		const { backend, id } = await opened();
		const apps = await nodeOf(backend, id, 'Applications');
		const report = await backend.explainFolder(id, apps, () => {});
		expect(report.summary).toContain('Applications');
		expect(report.recommendations.length).toBeGreaterThan(0);
		expect(report.recommendations.every((r) => r.action === 'review')).toBe(true);
	});

	it('saves the report: listed, reopened and what was sent', async () => {
		const { backend, id } = await opened();
		const home = await nodeOf(backend, id, ...HOME);
		expect(await backend.listAiReports(id)).toEqual([]);
		expect(await backend.getAiReport(id, home)).toBeNull();
		const report = await backend.explainFolder(id, home, () => {});
		expect(await backend.listAiReports(id)).toEqual([{ node: home, createdAt: NOW }]);
		expect(await backend.getAiReport(id, home)).toEqual(report);
		const sent = JSON.parse((await backend.getAiReportDigest(id, home))!);
		expect(sent.task).toBe('explainFolder');
		expect(sent.digest.focus.path).toBe('~');
	});

	it('cancels, one query at a time and saves nothing', async () => {
		const { backend, id } = await opened({ ai: { delayMs: 10_000 } });
		const home = await nodeOf(backend, id, ...HOME);
		const first = backend.explainFolder(id, home, () => {});
		expect(await rejection(backend.explainFolder(id, home, () => {}))).toEqual({ code: 'busy' });
		await backend.cancelAi();
		expect(await rejection(first)).toEqual({ code: 'cancelled' });
		expect(await backend.listAiReports(id)).toEqual([]);
	});

	it('fails as &aiFail= says, once with &aiFailOnce', async () => {
		const { backend, id } = await opened({ ai: { fail: 'usageLimit', failOnce: true } });
		const home = await nodeOf(backend, id, ...HOME);
		expect((await rejection(backend.explainFolder(id, home, () => {}))).code).toBe('usageLimit');
		await expect(backend.explainFolder(id, home, () => {})).resolves.toBeTruthy();
	});

	it('fails without Claude Code or without a session', async () => {
		const missing = await opened({ ai: { status: 'notInstalled' } });
		const a = await nodeOf(missing.backend, missing.id, ...HOME);
		expect(await rejection(missing.backend.explainFolder(missing.id, a, () => {}))).toEqual({
			code: 'notInstalled'
		});
		const signedOut = await opened({ ai: { status: 'notLoggedIn' } });
		const b = await nodeOf(signedOut.backend, signedOut.id, ...HOME);
		expect((await rejection(signedOut.backend.explainFolder(signedOut.id, b, () => {}))).code).toBe(
			'notLoggedIn'
		);
	});

	it('refuses with the AI off and on a file', async () => {
		const { backend, id } = await opened();
		const mov = await nodeOf(backend, id, ...HOME, 'Downloads', 'entrevista-completa.mov');
		expect(await rejection(backend.explainFolder(id, mov, () => {}))).toEqual({
			code: 'notAFolder'
		});
		await backend.setAiEnabled(false);
		const home = await nodeOf(backend, id, ...HOME);
		expect(await rejection(backend.explainFolder(id, home, () => {}))).toEqual({
			code: 'disabled'
		});
		localStorage.clear();
	});

	it('&aiReports starts with an out-of-date report of the home folder', async () => {
		const { backend, id } = await opened({ ai: { reports: true, on: false } });
		const home = await nodeOf(backend, id, ...HOME);
		const [ref] = await backend.listAiReports(id);
		expect(ref.node).toBe(home);
		const report = (await backend.getAiReport(id, home))!;
		expect(report.createdAt).toBe(NOW - 2 * 24 * 60 * 60 * 1000);
		expect(report.bytesAtAsk).toBeGreaterThan(report.bytesNow);
	});

	it('answers the report of ~/Library in the made-up tree of the screenshots (add-public-site)', async () => {
		const { backend, id } = await opened({ tree: 'demo' });
		await backend.setLanguageChoice('es');
		const library = await nodeOf(backend, id, 'Users', 'lucia', 'Library');
		const report = await backend.explainFolder(id, library, () => {});
		expect(report.summary).toContain('Biblioteca');
		expect(report.dropped).toBe(0);
		expect(report.recommendations.map((r) => r.path)).toEqual([
			'/Users/lucia/Library/Developer/DerivedData',
			'/Users/lucia/Library/Caches',
			'/Users/lucia/Library/Developer/CoreSimulator',
			'/Users/lucia/Library/Containers',
			'/Users/lucia/Library/Developer/Archives'
		]);
		// Caches is a cache: «safe» stays. DerivedData is vouched for by the rule of the demo tree.
		expect(report.recommendations.slice(0, 2).every((r) => r.safety === 'safe')).toBe(true);
		expect(report.recommendations.slice(2).every((r) => r.safety === 'review')).toBe(true);
	});

	it('on Windows: AppData\\Local with backslashes and ~', async () => {
		const { backend, id } = await opened({}, 'windows', 'C:\\');
		const local = await nodeOf(backend, id, ...HOME, 'AppData', 'Local');
		const report = await backend.explainFolder(id, local, () => {});
		expect(report.recommendations[0].path).toBe('~\\AppData\\Local\\Temp');
		expect(report.dropped).toBe(1);
	});
});

describe('«safe» backed by the core in the mock (harden-ai-explain, D8)', () => {
	const safety = (report: { recommendations: { path: string; safety: string }[] }, path: string) =>
		report.recommendations.find((r) => r.path === path)?.safety;

	it('without the rule of DerivedData, its «safe» becomes «review»; a cache stays «safe»', async () => {
		const { backend, id } = await opened({ suggest: 'none' });
		const home = await nodeOf(backend, id, ...HOME);
		const report = await backend.explainFolder(id, home, () => {});
		const derived = report.recommendations.find(
			(r) => r.path === '~/Library/Developer/DerivedData'
		)!;
		expect([derived.action, derived.safety]).toEqual(['deleteContents', 'review']);
		expect(safety(report, '~/Library/Caches')).toBe('safe');
		// The saved report is checked again when opened, with the same rule.
		expect(safety((await backend.getAiReport(id, home))!, '~/Library/Developer/DerivedData')).toBe(
			'review'
		);
	});

	it('with the rules of the fixture, the badges of the fixture stay as they are', async () => {
		const { backend, id } = await opened();
		const home = await nodeOf(backend, id, ...HOME);
		const report = await backend.explainFolder(id, home, () => {});
		expect(safety(report, '~/Library/Developer/DerivedData')).toBe('safe');
		expect(safety(report, '~/Library/Caches')).toBe('safe');
		const drive = await backend.analyzeDrive(id, () => {});
		expect(drive.recommendations.every((r) => r.safety === 'review')).toBe(true);
	});

	it('on Windows, Temp is a cache: «safe» without any rule', async () => {
		const { backend, id } = await opened({ suggest: 'none' }, 'windows', 'C:\\');
		const local = await nodeOf(backend, id, ...HOME, 'AppData', 'Local');
		const report = await backend.explainFolder(id, local, () => {});
		expect(safety(report, '~\\AppData\\Local\\Temp')).toBe('safe');
	});

	it('the analysis of the drive without rules: DerivedData comes back, as «review»', async () => {
		const { backend, id } = await opened({ suggest: 'none' });
		const drive = await backend.analyzeDrive(id, () => {});
		expect(safety(drive, '~/Library/Developer/DerivedData')).toBe('review');
	});

	it('only folders that are just caches, not all of ~/Library or AppData', () => {
		const mac = mockHome('/');
		expect(isStrictCache('/Users/jomalopez/Library/Caches/com.app', mac)).toBe(true);
		expect(isStrictCache('/private/var/folders/zz', mac)).toBe(true);
		expect(isStrictCache('/Users/jomalopez/dev/.cache', mac)).toBe(true);
		expect(isStrictCache('/Users/jomalopez/Library/Mail', mac)).toBe(false);
		expect(isStrictCache('/Users/jomalopez/Library', mac)).toBe(false);
		expect(isStrictCache('/Users/jomalopez/Documents/Impuestos', mac)).toBe(false);
		const win = mockHome('C:\\');
		expect(isStrictCache('C:\\Users\\jomalopez\\AppData\\Local\\Temp', win)).toBe(true);
		expect(isStrictCache('C:\\Windows\\Temp\\x', win)).toBe(true);
		expect(isStrictCache('C:\\Users\\jomalopez\\AppData\\Roaming\\App', win)).toBe(false);
		expect(isStrictCache('C:\\Windows', win)).toBe(false);
	});
});

describe('paths of the mock', () => {
	it('shortens the home folder on both systems', () => {
		expect(withTilde('/Users/jomalopez/Library', mockHome('/'))).toBe('~/Library');
		expect(withTilde('/Users/jomalopezz', mockHome('/'))).toBe('/Users/jomalopezz');
		expect(withTilde('C:\\Users\\jomalopez\\AppData', mockHome('C:\\'))).toBe('~\\AppData');
	});
});

describe('the analysis of the drive in the mock (add-ai-drive-analysis)', () => {
	it('answers with the fixture checked against the tree and the rules', async () => {
		const { backend, id } = await opened();
		expect(await backend.getDriveReport(id)).toBeNull();
		const progress: AiProgress[] = [];
		const report = await backend.analyzeDrive(id, (p) => progress.push(p));
		expect(progress[0]).toEqual({ kind: 'started', model: 'opus' });
		expect(report.model).toBe('claude-opus-5-5');
		// The language of the system running the tests: English or Spanish.
		expect(report.overview).toMatch(/^Macintosh HD (has|tiene) 776 GB/);
		// DerivedData repeats a rule; ~/Parallels is not in the tree.
		expect(report.droppedRuleOverlap).toBe(1);
		expect(report.droppedNotInScan).toBe(1);
		const paths = report.recommendations.map((r) => r.path);
		expect(paths).toEqual([
			'~/Library/Application Support/Docker',
			'~/Downloads/Instaladores',
			'~/Development/personal/archivo-2022',
			'/private'
		]);
		// /private is protected: never «delete».
		const priv = report.recommendations[3];
		expect(priv.protected).toBe(true);
		expect(priv.action).toBe('review');
		expect(report.driftBytes).toBeNull();
		// Saved: the same answer without Claude Code, and what was sent.
		expect(await backend.getDriveReport(id)).toEqual(report);
		const sent = JSON.parse((await backend.getDriveReportDigest(id))!);
		expect(sent.task).toBe('analyzeDrive');
		expect(sent.digest.ruleSuggestions.map((r: { rule: string }) => r.rule)).toContain(
			'xcode-derived-data'
		);
	});

	it('leaves out what was deleted since', async () => {
		const { backend, id } = await opened();
		await backend.analyzeDrive(id, () => {});
		const installers = await nodeOf(backend, id, ...HOME, 'Downloads', 'Instaladores');
		await backend.deleteNodes(id, [installers], 'trash', () => {});
		const report = (await backend.getDriveReport(id))!;
		expect(report.recommendations.map((r) => r.path)).not.toContain('~/Downloads/Instaladores');
		expect(report.droppedNotInScan).toBe(2);
	});

	it('&aiDrive=saved and &aiDrive=stale start with a saved analysis', async () => {
		const saved = await opened({ ai: { drive: 'saved', on: false } });
		const fresh = (await saved.backend.getDriveReport(saved.id))!;
		expect(fresh.createdAt).toBe(NOW - 3 * 60 * 60 * 1000);
		expect(fresh.driftBytes).toBeNull();
		const stale = await opened({ ai: { drive: 'stale' } });
		const old = (await stale.backend.getDriveReport(stale.id))!;
		expect(old.createdAt).toBe(NOW - 5 * 24 * 60 * 60 * 1000);
		expect(old.driftBytes).toBe(-80_000_000_000);
	});

	it('runs one query at a time with «¿Qué es esto?», and is cancelled', async () => {
		const { backend, id } = await opened({ ai: { delayMs: 10_000 } });
		const home = await nodeOf(backend, id, ...HOME);
		const running = backend.analyzeDrive(id, () => {});
		expect(await rejection(backend.explainFolder(id, home, () => {}))).toEqual({ code: 'busy' });
		await backend.cancelAi();
		expect(await rejection(running)).toEqual({ code: 'cancelled' });
		expect(await backend.getDriveReport(id)).toBeNull();
		const folder = backend.explainFolder(id, home, () => {});
		expect(await rejection(backend.analyzeDrive(id, () => {}))).toEqual({ code: 'busy' });
		await backend.cancelAi();
		await rejection(folder);
	});

	it('closing the scan cancels it and saves nothing', async () => {
		const { backend, id } = await opened({ ai: { delayMs: 10_000 } });
		const running = backend.analyzeDrive(id, () => {});
		await backend.closeScan(id);
		expect(await rejection(running)).toEqual({ code: 'cancelled' });
	});

	it('fails as &aiFail= says and with the AI off', async () => {
		const { backend, id } = await opened({ ai: { fail: 'notLoggedIn' } });
		expect((await rejection(backend.analyzeDrive(id, () => {}))).code).toBe('notLoggedIn');
		expect(await backend.getDriveReport(id)).toBeNull();
		localStorage.clear();
		const off = await opened({ ai: { on: false } });
		expect(await rejection(off.backend.analyzeDrive(off.id, () => {}))).toEqual({
			code: 'disabled'
		});
	});

	it('on Windows: full paths with backslashes, the repeated rule and the invented one left out', async () => {
		const { backend, id } = await opened({}, 'windows', 'C:\\');
		const report = await backend.analyzeDrive(id, () => {});
		expect(report.recommendations.map((r) => r.path)).toEqual([
			'C:\\SteamLibrary\\Cyberpunk 2077',
			'~\\AppData\\Local\\Docker',
			'~\\Downloads\\Instaladores',
			'C:\\Windows'
		]);
		expect([report.droppedRuleOverlap, report.droppedNotInScan]).toEqual([1, 1]);
	});
});
