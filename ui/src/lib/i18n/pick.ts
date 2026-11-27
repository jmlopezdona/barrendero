// The interface language for a list of preferred languages (RNF-9, add-i18n-foundation D7).
// Same rule as `barrendero_core::language::pick_language`, which the real app uses; this copy is
// only for the simulated backend, and i18n.test.ts checks the same cases as the Rust tests.

import type { Language, LanguageChoice } from '#lib/ipc/types.ts';

/** The language for a tag (`es-ES`, `es_419`, `EN-gb`), if the interface is available in it. */
export function languageFromTag(tag: string): Language | null {
	const primary = tag
		.split(/[-_.@]/)[0]
		.trim()
		.toLowerCase();
	return primary === 'es' || primary === 'en' ? primary : null;
}

/** The first available language of `preferred` (most preferred first), or English. */
export function pickLanguage(preferred: readonly string[]): Language {
	for (const tag of preferred) {
		const language = languageFromTag(tag);
		if (language) return language;
	}
	return 'en';
}

/**
 * The interface language for the choice made in Settings and the language the system gives
 * (add-language-setting, D6). Same rule as `barrendero_core::settings::effective_language`.
 */
export function effectiveLanguage(choice: LanguageChoice, system: Language): Language {
	return choice === 'system' ? system : choice;
}
