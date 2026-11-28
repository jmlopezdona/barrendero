// The analysis of the drive as the Explorer keeps it (add-ai-drive-analysis, D6), with a fake
// backend.
import { describe, expect, it, vi } from 'vitest';
import type { AiError, AiProgress, Backend, DriveReportView } from '#lib/ipc/types.ts';
import { DriveAnalysis, aiErrorOf } from './drive.svelte.ts';

function report(overview: string): DriveReportView {
	return {
		overview,
		recommendations: [],
		model: 'claude-opus-5-5',
		language: 'es',
		createdAt: 1,
		usedAtAsk: 1,
		usedNow: 1,
		driftBytes: null,
		droppedNotInScan: 0,
		droppedRuleOverlap: 0
	};
}

/** A query that answers when `answer` or `fail` is called. */
function fakeBackend(saved: DriveReportView | null = null) {
	let progress: (p: AiProgress) => void = () => {};
	let settle: { resolve: (r: DriveReportView) => void; reject: (e: unknown) => void } | undefined;
	const backend = {
		getDriveReport: vi.fn(async () => saved),
		getDriveReportDigest: vi.fn(async () => '{"task":"analyzeDrive"}'),
		analyzeDrive: vi.fn(
			(_scanId: number, onProgress: (p: AiProgress) => void) =>
				new Promise<DriveReportView>((resolve, reject) => {
					progress = onProgress;
					settle = { resolve, reject };
				})
		),
		cancelAi: vi.fn(async () => settle?.reject({ code: 'cancelled' } satisfies AiError))
	};
	return {
		backend: backend as unknown as Backend,
		calls: backend,
		progress: (p: AiProgress) => progress(p),
		answer: (r: DriveReportView) => settle?.resolve(r),
		fail: (e: unknown) => settle?.reject(e)
	};
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('DriveAnalysis', () => {
	it('loads the saved analysis without running Claude', async () => {
		const fake = fakeBackend(report('guardado'));
		const drive = new DriveAnalysis(fake.backend, 1, () => {});
		expect(drive.loaded).toBe(false);
		await drive.load();
		expect(drive.loaded).toBe(true);
		expect(drive.report?.overview).toBe('guardado');
		expect(fake.calls.analyzeDrive).not.toHaveBeenCalled();
	});

	it('runs with the model and the seconds, and keeps the answer', async () => {
		const fake = fakeBackend();
		const drive = new DriveAnalysis(fake.backend, 1, () => {});
		const running = drive.analyze('haiku');
		expect(drive.running).toEqual({ model: 'haiku', secs: 0 });
		fake.progress({ kind: 'started', model: 'opus' });
		fake.progress({ kind: 'elapsed', secs: 72 });
		expect(drive.running).toEqual({ model: 'opus', secs: 72 });
		// One at a time.
		await drive.analyze('haiku');
		expect(fake.calls.analyzeDrive).toHaveBeenCalledTimes(1);
		fake.answer(report('nuevo'));
		await running;
		expect(drive.running).toBeNull();
		expect(drive.report?.overview).toBe('nuevo');
	});

	it('a failure keeps the previous analysis under the error', async () => {
		const fake = fakeBackend(report('anterior'));
		const drive = new DriveAnalysis(fake.backend, 1, () => {});
		await drive.load();
		const running = drive.analyze('opus');
		fake.fail({ code: 'notLoggedIn', detail: 'Not logged in' });
		await running;
		expect(drive.error).toEqual({ code: 'notLoggedIn', detail: 'Not logged in' });
		expect(drive.report?.overview).toBe('anterior');
		// «Reintentar» clears the error while it runs.
		void drive.analyze('opus');
		expect(drive.error).toBeUndefined();
	});

	it('«Cancelar» leaves it as it was, without an error', async () => {
		const fake = fakeBackend(report('anterior'));
		const drive = new DriveAnalysis(fake.backend, 1, () => {});
		await drive.load();
		const running = drive.analyze('opus');
		await drive.cancel();
		await running;
		expect(drive.running).toBeNull();
		expect(drive.error).toBeUndefined();
		expect(drive.report?.overview).toBe('anterior');
	});

	it('closing the scan cancels the query and keeps nothing', async () => {
		const fake = fakeBackend();
		const lost = vi.fn();
		const drive = new DriveAnalysis(fake.backend, 1, lost);
		const running = drive.analyze('opus');
		drive.close();
		await running;
		expect(fake.calls.cancelAi).toHaveBeenCalled();
		expect(drive.report).toBeNull();
		expect(drive.error).toBeUndefined();
		expect(lost).not.toHaveBeenCalled();
		// Nothing starts after closing.
		await drive.analyze('opus');
		expect(fake.calls.analyzeDrive).toHaveBeenCalledTimes(1);
	});

	it('the scan gone meanwhile says the scan is lost', async () => {
		const fake = fakeBackend();
		const lost = vi.fn();
		const drive = new DriveAnalysis(fake.backend, 1, lost);
		const running = drive.analyze('opus');
		fake.fail({ code: 'scanNotOpen' });
		await running;
		expect(lost).toHaveBeenCalled();
	});

	it('reloads after a deletion only if there is an analysis', async () => {
		const fake = fakeBackend(null);
		const drive = new DriveAnalysis(fake.backend, 1, () => {});
		await drive.load();
		await drive.reload();
		expect(fake.calls.getDriveReport).toHaveBeenCalledTimes(1);
		drive.report = report('x');
		await drive.reload();
		await tick();
		expect(fake.calls.getDriveReport).toHaveBeenCalledTimes(2);
	});

	it('reads any rejection as an AiError', () => {
		expect(aiErrorOf({ code: 'timeout' })).toEqual({ code: 'timeout' });
		expect(aiErrorOf(new Error('boom'))).toEqual({ code: 'serviceError', detail: 'boom' });
	});
});
