// The suggestions of the open scan (add-suggestions-screen, D2). The Explorer keeps one of these:
// they are asked for in the background when the Explorer opens (the backend may take up to 2 s to
// check the disk) and again whenever the tree changes. What the user selected is kept per rule,
// so it survives going back to the Explorer and asking again.

import type { Backend, SuggestError, SuggestionList } from '#lib/ipc/types.ts';
import { select, type Selection } from './suggest.ts';

const ERROR_CODES = new Set<string>(['scanNotOpen', 'failed']);

/** The `SuggestError` a rejected `getSuggestions` carries, or `failed` with what was thrown. */
export function suggestErrorOf(error: unknown): SuggestError {
	const code = (error as { code?: unknown } | null)?.code;
	if (typeof code === 'string' && ERROR_CODES.has(code)) return error as SuggestError;
	return { code: 'failed', detail: error instanceof Error ? error.message : String(error) };
}

export class Suggestions {
	/** `loading` only until the first answer: a new request keeps showing the last list. */
	status = $state<'loading' | 'ready' | 'error'>('loading');
	list = $state<SuggestionList | undefined>();
	error = $state<SuggestError | undefined>();
	selection = $state<Selection>({});

	private request = 0;
	/** The request in progress, to wait for it (before opening the confirmation). */
	loading: Promise<void> = Promise.resolve();

	constructor(
		private backend: Backend,
		private scanId: number,
		/** The scan is no longer open. */
		private onLost: () => void
	) {}

	/** Asks for the suggestions; only the answer to the last request is kept. */
	load(): Promise<void> {
		const ticket = ++this.request;
		if (!this.list) this.status = 'loading';
		this.loading = this.backend.getSuggestions(this.scanId).then(
			(list) => {
				if (ticket !== this.request) return;
				// An answer computed from an older tree than one already shown is dropped.
				if (this.list && list.generation < this.list.generation) return;
				this.list = list;
				this.error = undefined;
				this.status = 'ready';
			},
			(error) => {
				if (ticket !== this.request) return;
				const code = suggestErrorOf(error);
				if (code.code === 'scanNotOpen') {
					this.onLost();
					return;
				}
				this.error = code;
				this.status = 'error';
			}
		);
		return this.loading;
	}

	/** Asks again only if the list was computed from an older tree than `generation`. */
	async ensureFresh(generation: number): Promise<void> {
		await this.loading;
		if (this.list && this.list.generation < generation) await this.load();
	}

	/** The total of every suggestion, for the Explorer header; `undefined` until known. */
	get totalBytes(): number | undefined {
		if (this.status !== 'ready' || !this.list || this.list.items.length === 0) return undefined;
		return this.list.items.reduce((sum, s) => sum + s.bytes, 0);
	}

	toggle(rule: string, selected: boolean): void {
		this.selection = select(this.selection, rule, selected);
	}

	setSelection(selection: Selection): void {
		this.selection = selection;
	}
}
