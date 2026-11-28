// «Inteligencia Artificial» in Settings (add-ai-folder-explain, D9): what is shown for each status
// of Claude Code and the options of the model. Pure: it receives the dictionary and the answers.

import type { Messages } from '#lib/i18n/index.svelte.ts';
import type { AiModel, AiStatus } from '#lib/ipc/types.ts';

/** What the status row shows. `command` is the one to copy (install, sign in). */
export type StatusView =
	| { kind: 'checking'; text: string }
	| { kind: 'ready'; text: string }
	| { kind: 'problem'; title: string; text: string; command: string | null };

/** The status row for `status` (`null` while it is being checked). */
export function statusView(t: Messages, status: AiStatus | null, windows: boolean): StatusView {
	if (status === null) return { kind: 'checking', text: t.ai.checking };
	switch (status.state) {
		case 'ready':
			return { kind: 'ready', text: t.ai.ready(status.version, status.subscription ?? null) };
		case 'notInstalled':
			return {
				kind: 'problem',
				title: t.ai.notInstalledTitle,
				text: t.ai.notInstalledText(windows),
				command: t.ai.installCommand
			};
		case 'notLoggedIn':
			return {
				kind: 'problem',
				title: t.ai.notLoggedInTitle,
				text: t.ai.notLoggedInText(windows ? 'PowerShell' : 'Terminal'),
				command: t.ai.loginCommand
			};
		default:
			return { kind: 'problem', title: t.ai.unknownTitle, text: t.ai.unknownText, command: null };
	}
}

export type ModelOption = { value: AiModel; label: string };

/** «Fable», «Opus», «Sonnet», «Haiku». */
export function modelOptions(t: Messages): ModelOption[] {
	return (['fable', 'opus', 'sonnet', 'haiku'] as const).map((value) => ({
		value,
		label: t.ai.modelName[value]
	}));
}
