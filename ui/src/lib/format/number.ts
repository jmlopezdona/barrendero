// Counts, rates and durations as the Analizando screen shows them (add-scan-progress, D6).
// Pure, tested in number.test.ts.

import type { Language } from '#lib/ipc/types.ts';

/** Non-breaking space: «61 k/s» never breaks across lines. */
const NBSP = ' ';

function group(digits: string, separator: string): string {
	return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * «1.284.311» in Spanish, «1,284,311» in English, always grouped (Intl does not group 4-digit
 * numbers in Spanish). Negative or invalid counts show as 0.
 */
export function formatCount(count: number, language: Language): string {
	const value = Number.isFinite(count) && count > 0 ? Math.round(count) : 0;
	return group(String(value), language === 'es' ? '.' : ',');
}

/** Files per second: «850/s», «61 k/s», «1,2 M/s» («1.2 M/s» in English). */
export function formatRate(perSecond: number, language: Language): string {
	const value = Number.isFinite(perSecond) && perSecond > 0 ? perSecond : 0;
	if (value < 1000) return `${Math.round(value)}/s`;
	if (value < 999_500) return `${Math.round(value / 1000)}${NBSP}k/s`;
	const millions = (value / 1_000_000).toFixed(1);
	return `${language === 'es' ? millions.replace('.', ',') : millions}${NBSP}M/s`;
}

/** Elapsed time: «00:21», «12:05», and «1:02:03» from one hour on. */
export function formatElapsed(ms: number): string {
	const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = total % 60;
	const two = (n: number) => String(n).padStart(2, '0');
	return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

/**
 * A count in a short header (add-icicle-explorer): grouped below a million («284.311»), in
 * millions with one decimal from there («1,9 M» / «1.9M»).
 */
export function formatCompactCount(count: number, language: Language): string {
	const value = Number.isFinite(count) && count > 0 ? Math.round(count) : 0;
	if (value < 999_950) return formatCount(value, language);
	const millions = (value / 1_000_000).toFixed(1);
	return language === 'es' ? `${millions.replace('.', ',')}${NBSP}M` : `${millions}M`;
}
