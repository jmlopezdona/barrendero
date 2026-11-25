// Active language of the interface (add-i18n-foundation, D2). Reactive: screens read `i18n.t`
// and `i18n.language`, so changing the language (add-language-setting, 3.5) repaints everything
// without reloading. Pure logic does not import this: it receives the dictionary (D3).

import type { Language } from '#lib/ipc/types.ts';
import { en } from './messages/en.ts';
import { es, type Messages } from './messages/es.ts';

export type { Language, Messages };

const DICTIONARIES: Record<Language, Messages> = { es, en };

/** The dictionary of a language. */
export function messagesFor(language: Language): Messages {
	return DICTIONARIES[language];
}

let current = $state<Language>('es');

export const i18n = {
	get language(): Language {
		return current;
	},
	get t(): Messages {
		return DICTIONARIES[current];
	}
};

/** Changes the active language and declares it on the document for screen readers (RNF-7). */
export function setLanguage(language: Language): void {
	current = language;
	if (typeof document !== 'undefined') document.documentElement.lang = language;
}
