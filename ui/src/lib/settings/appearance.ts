// The appearance setting of the Settings dialog (add-light-theme, D6) and the one warning of
// Settings when a choice cannot be saved. Pure: it receives the dictionary and the answers.

import type { Messages } from '#lib/i18n/index.svelte.ts';
import type { AppearanceChoice } from '#lib/ipc/types.ts';
import { failureText, type LanguageModel } from './language.ts';

export type AppearanceOption = { value: AppearanceChoice; label: string };

/** «Igual que el sistema», «Claro», «Oscuro». */
export function appearanceOptions(t: Messages): AppearanceOption[] {
	return (['system', 'light', 'dark'] as const).map((value) => ({
		value,
		label: t.settings.appearanceName[value]
	}));
}

/** The OS as the texts name it, from `appInfo().os`. */
export function osOf(info: { os: string }): 'macos' | 'windows' {
	return info.os === 'windows' ? 'windows' : 'macos';
}

/** Which setting failed to save last, if the warning is showing. */
export type LastFailure = 'language' | 'appearance' | 'ai' | null;

/** The warning of Settings: the text and the OS's message, or `null` if there is none. */
export function saveNotice(
	t: Messages,
	language: LanguageModel | null,
	appearanceFailure: string | null,
	last: LastFailure,
	aiFailure: string | null = null
): { text: string; detail: string } | null {
	if (last === 'language' && language?.failure)
		return { text: failureText(t, language), detail: language.failure };
	if (last === 'appearance' && appearanceFailure)
		return { text: t.settings.saveFailedSame, detail: appearanceFailure };
	// add-ai-folder-explain: «Usar Claude» or the model, applied but not remembered.
	if (last === 'ai' && aiFailure) return { text: t.settings.saveFailedSame, detail: aiFailure };
	return null;
}
