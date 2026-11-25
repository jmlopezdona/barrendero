// Sizes and percentages as the UI shows them (add-drive-listing, D7). Pure, tested in size.test.ts.
// Decimal units (1 GB = 10^9 bytes), like Finder and Windows 11 Explorer: one decimal below 100,
// none from 100, next unit from 1000 («44,5 GB», «476 GB», «1,0 TB»).

import type { Language } from '#lib/ipc/types.ts';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

/** Non-breaking space: «41,2 GB» and «79 %» never break across lines. */
const NBSP = ' ';

function number(value: number, decimals: number, language: Language): string {
	return new Intl.NumberFormat(language, {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
		useGrouping: false
	}).format(value);
}

/** «44,5 GB» in Spanish, «44.5 GB» in English. Negative or invalid sizes show as 0 B. */
export function formatBytes(bytes: number, language: Language): string {
	let value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	let unit = 0;
	while (value >= 1000 && unit < UNITS.length - 1) {
		value /= 1000;
		unit += 1;
	}
	let decimals = value >= 100 || unit === 0 ? 0 : 1;
	// 999,96 GB would round to «1000 GB»: show «1,0 TB» instead.
	if (Number(value.toFixed(decimals)) >= 1000 && unit < UNITS.length - 1) {
		value /= 1000;
		unit += 1;
		decimals = 1;
	}
	return `${number(value, decimals, language)}${NBSP}${UNITS[unit]}`;
}

/** «79 %» in Spanish, «79%» in English, rounded and clamped to 0–100. */
export function formatPercent(ratio: number, language: Language): string {
	const pct = Math.round(Math.min(Math.max(Number.isFinite(ratio) ? ratio : 0, 0), 1) * 100);
	return language === 'es' ? `${pct}${NBSP}%` : `${pct}%`;
}

/**
 * Share of a whole with one decimal (add-icicle-explorer): «78,0 %» in Spanish, «78.0%» in
 * English, clamped to 0–100.
 */
export function formatShare(ratio: number, language: Language): string {
	const pct = Math.min(Math.max(Number.isFinite(ratio) ? ratio : 0, 0), 1) * 100;
	const text = number(pct, 1, language);
	return language === 'es' ? `${text}${NBSP}%` : `${text}%`;
}
