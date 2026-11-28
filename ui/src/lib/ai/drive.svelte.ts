// «Analizar la unidad con Claude» (add-ai-drive-analysis, D6): the analysis of the drive of the
// open scan, kept by the Explorer and not by the screen, so that it keeps running when the user
// goes back to the map and is seen running or finished on coming back to Sugerencias. Closing
// the scan (back to Drives) cancels it; the backend then saves nothing.

import type { AiError, AiModel, Backend, DriveReportView } from '#lib/ipc/types.ts';

const AI_CODES = new Set<string>([
	'disabled',
	'busy',
	'scanNotOpen',
	'notAFolder',
	'notInstalled',
	'notLoggedIn',
	'usageLimit',
	'serviceError',
	'badResponse',
	'timeout',
	'cancelled'
]);

/** The `AiError` a rejection carries, or `serviceError` with what was thrown. */
export function aiErrorOf(error: unknown): AiError {
	const code = (error as { code?: unknown } | null)?.code;
	if (typeof code === 'string' && AI_CODES.has(code)) return error as AiError;
	return {
		code: 'serviceError',
		detail: error instanceof Error ? error.message : String(error)
	};
}

export class DriveAnalysis {
	/** The last analysis: the saved one, or the one that just finished. */
	report = $state<DriveReportView | null>(null);
	/** Whether the saved analysis was asked for already. */
	loaded = $state(false);
	/** The query in progress: the model it runs with and the seconds elapsed. */
	running = $state<{ model: AiModel; secs: number } | null>(null);
	/** Why the last query failed; the previous analysis stays in `report`. */
	error = $state<AiError | undefined>();

	private closed = false;
	private request = 0;

	constructor(
		private backend: Backend,
		private scanId: number,
		/** The scan is no longer open. */
		private onLost: () => void
	) {}

	/** Asks for the saved analysis, checked against the tree and the rules now. Never runs Claude. */
	async load(): Promise<void> {
		const ticket = ++this.request;
		try {
			const report = await this.backend.getDriveReport(this.scanId);
			if (ticket !== this.request || this.closed) return;
			// A query that finished meanwhile is newer.
			if (!this.running) this.report = report;
		} catch (error) {
			if (aiErrorOf(error).code === 'scanNotOpen' && !this.closed) this.onLost();
		} finally {
			if (ticket === this.request) this.loaded = true;
		}
	}

	/** Asks for the saved analysis again only if there is one (after a deletion). */
	async reload(): Promise<void> {
		if (this.report && !this.running) await this.load();
	}

	/**
	 * «Analizar la unidad con Claude» or «Volver a analizar con Claude»: one at a time. `model` is
	 * the one of Settings, shown until the backend says which it started with. A cancellation
	 * leaves the section as it was; a failure keeps the previous analysis under the error.
	 */
	async analyze(model: AiModel): Promise<void> {
		if (this.running || this.closed) return;
		this.error = undefined;
		this.running = { model, secs: 0 };
		this.request += 1;
		try {
			const report = await this.backend.analyzeDrive(this.scanId, (progress) => {
				if (!this.running) return;
				this.running =
					progress.kind === 'started'
						? { model: progress.model, secs: 0 }
						: { ...this.running, secs: progress.secs };
			});
			if (!this.closed) this.report = report;
		} catch (error) {
			const code = aiErrorOf(error);
			if (this.closed || code.code === 'cancelled') return;
			if (code.code === 'scanNotOpen') {
				this.onLost();
				return;
			}
			this.error = code;
		} finally {
			this.running = null;
			this.loaded = true;
		}
	}

	/** «Cancelar»: the query ends with `cancelled` and nothing changes. */
	async cancel(): Promise<void> {
		if (this.running) await this.backend.cancelAi().catch(() => {});
	}

	/** Exactly what was sent for the saved analysis («Ver lo que se envió»). */
	sent(): Promise<string | null> {
		return this.backend.getDriveReportDigest(this.scanId);
	}

	/** The scan is being closed: the query stops (the backend also stops it) and nothing is kept. */
	close(): void {
		this.closed = true;
		if (this.running) void this.backend.cancelAi().catch(() => {});
	}
}
