import { en } from './en.ts';
import { es, type Messages } from './es.ts';

export type Lang = 'es' | 'en';
export type { Messages };

export const LANGS: readonly Lang[] = ['es', 'en'];

export const messages: Record<Lang, Messages> = { es, en };

export function isLang(value: string): value is Lang {
	return (LANGS as readonly string[]).includes(value);
}

/** Replaces `{name}` placeholders in a text. */
export function format(text: string, values: Record<string, string>): string {
	return text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}
