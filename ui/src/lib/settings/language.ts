// The language setting of the Settings dialog (add-language-setting, D2 and D6). Pure: it
// receives the dictionary and the answers of the backend.

import { effectiveLanguage } from '#lib/i18n/pick.ts';
import type { Messages } from '#lib/i18n/index.svelte.ts';
import type { Language, LanguageChoice, LanguageSetting } from '#lib/ipc/types.ts';

/** What the dialog knows about the language setting. */
export type LanguageModel = {
	/** The choice applied now. */
	choice: LanguageChoice;
	/** The language the system gives. */
	system: Language;
	/** The last choice that was saved: the one Barrendero will open with next time. */
	saved: LanguageChoice;
	/** The OS's message if the last choice could not be saved; `null` once one is saved. */
	failure: string | null;
};

export type LanguageOption = { value: LanguageChoice; label: string; lang?: Language };

/** The model when the dialog opens: what the backend says, keeping a failure not yet repaired. */
export function openedModel(
	setting: LanguageSetting,
	previous: LanguageModel | null
): LanguageModel {
	if (previous?.failure) return { ...previous, choice: setting.choice, system: setting.system };
	return { choice: setting.choice, system: setting.system, saved: setting.choice, failure: null };
}

/** «Igual que el sistema (Español)», «Español», «English»: the names in their own language. */
export function languageOptions(t: Messages, system: Language): LanguageOption[] {
	return [
		{ value: 'system', label: t.settings.languageSystem(t.settings.languageName[system]) },
		{ value: 'es', label: t.settings.languageName.es, lang: 'es' },
		{ value: 'en', label: t.settings.languageName.en, lang: 'en' }
	];
}

/** The choice was saved: it is the one Barrendero will open with, and any warning goes away. */
export function saved(model: LanguageModel, choice: LanguageChoice): LanguageModel {
	return { ...model, choice, saved: choice, failure: null };
}

/** The choice is applied but could not be saved. */
export function notSaved(
	model: LanguageModel,
	choice: LanguageChoice,
	detail: string
): LanguageModel {
	return { ...model, choice, failure: detail };
}

/** The language of the interface for the model's choice. */
export function activeLanguage(model: LanguageModel): Language {
	return effectiveLanguage(model.choice, model.system);
}

/** The text under «No se ha podido guardar la elección»: which language Barrendero will open in. */
export function failureText(t: Messages, model: LanguageModel): string {
	const now = activeLanguage(model);
	const next = effectiveLanguage(model.saved, model.system);
	if (now === next) return t.settings.saveFailedSame;
	return t.settings.saveFailedNext(t.settings.languageInText[now], t.settings.languageInText[next]);
}

/** The OS's message of a rejected `setLanguageChoice`. */
export function saveFailureDetail(error: unknown): string {
	if (error && typeof error === 'object' && 'detail' in error && typeof error.detail === 'string')
		return error.detail;
	return error instanceof Error ? error.message : String(error);
}
