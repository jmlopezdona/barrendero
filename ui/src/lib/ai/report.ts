// The report of «¿Qué es esto?» as the dialog shows it (add-ai-folder-explain, D10). Pure: it
// receives the dictionary, the language and the answers of the backend.

import { formatBytes } from '#lib/format/size.ts';
import { truncateMiddle } from '#lib/format/path.ts';
import type { Messages } from '#lib/i18n/index.svelte.ts';
import type { AiError, AiModel, FolderReportView, Language } from '#lib/ipc/types.ts';

/** «Claude Opus 5.5» from «claude-opus-5-5»; anything else as it comes. */
export function modelLabel(model: string): string {
	const match = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(model);
	if (!match) return model;
	const [, family, major, minor] = match;
	const name = family.charAt(0).toUpperCase() + family.slice(1);
	return `Claude ${name} ${minor === undefined ? major : `${major}.${minor}`}`;
}

/** «hace 2 días», «just now». */
export function aiAgo(t: Messages, elapsedMs: number): string {
	const minutes = Math.floor(Math.max(elapsedMs, 0) / 60_000);
	if (minutes < 1) return t.ai.ago.now;
	if (minutes < 60) return t.ai.ago.minutes(minutes);
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return t.ai.ago.hours(hours);
	return t.ai.ago.days(Math.floor(hours / 24));
}

/** «26 nov» / «Nov 26»: the day of the scan. */
export function scanDay(ms: number, language: Language): string {
	return new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', {
		day: 'numeric',
		month: 'short'
	})
		.format(new Date(ms))
		.replace('.', '');
}

/** The line under the title: the model, how long ago and, for an old one, the scan it is about. */
export function metaLine(
	t: Messages,
	report: Pick<FolderReportView, 'model' | 'createdAt' | 'scannedAt'>,
	now: number,
	language: Language
): string {
	const model = modelLabel(report.model);
	if (now - report.createdAt < 60_000) return t.ai.metaNow(model);
	return t.ai.meta(model, aiAgo(t, now - report.createdAt), scanDay(report.scannedAt, language));
}

/** The folder changed enough since it was asked about: more than 5 % or 100 MB. */
export function staleText(
	t: Messages,
	report: Pick<FolderReportView, 'bytesAtAsk' | 'bytesNow'>,
	language: Language
): string | null {
	const diff = Math.abs(report.bytesNow - report.bytesAtAsk);
	if (diff <= 100_000_000 && diff <= report.bytesAtAsk * 0.05) return null;
	return t.ai.stale(
		formatBytes(report.bytesNow, language),
		formatBytes(report.bytesAtAsk, language)
	);
}

/** What `AiRecommendation` receives for each recommendation. */
export type RecommendationItem = {
	node: number;
	path: string;
	pathText: string;
	sizeText: string;
	actionLabel: string | null;
	safety: 'safe' | 'review';
	safetyLabel: string;
	protectedLabel: string | null;
	reason: string;
};

/** The recommendations of `report`, ready for `AiRecommendation`. */
export function recommendationItems(
	t: Messages,
	report: FolderReportView,
	language: Language
): RecommendationItem[] {
	return report.recommendations.map((rec) => ({
		node: rec.node,
		path: rec.path,
		pathText: truncateMiddle(rec.path, 64),
		sizeText: formatBytes(rec.bytes, language),
		// «Revisar» is already the badge.
		actionLabel: rec.action === 'review' ? null : t.ai.action[rec.action],
		safety: rec.safety,
		safetyLabel: t.suggest.safety[rec.safety],
		protectedLabel: rec.protected ? t.ai.protected : null,
		reason: rec.reason
	}));
}

/** What the dialog says when a query fails, and its main button. */
export type ErrorView = {
	title: string;
	text: string;
	/** The command to run, if there is one. */
	command: string | null;
	/** Claude Code's own message, untranslated. */
	detail: string | null;
	primary: 'retry' | 'settings';
};

/** The error of a query, with how to solve it on `windows` or macOS. */
export function errorView(t: Messages, error: AiError, windows: boolean): ErrorView {
	const detail = 'detail' in error ? error.detail : null;
	switch (error.code) {
		case 'notInstalled':
			return {
				title: t.ai.notInstalledTitle,
				text: t.ai.notInstalledText(windows),
				command: t.ai.installCommand,
				detail: null,
				primary: 'settings'
			};
		case 'notLoggedIn':
			return {
				title: t.ai.notLoggedInTitle,
				text: t.ai.notLoggedInText(windows ? 'PowerShell' : 'Terminal'),
				command: t.ai.loginCommand,
				detail,
				primary: 'retry'
			};
		case 'usageLimit':
			return {
				title: t.ai.usageLimitTitle,
				text: t.ai.usageLimitText,
				command: null,
				detail,
				primary: 'retry'
			};
		case 'serviceError':
			return {
				title: t.ai.serviceErrorTitle,
				text: t.ai.serviceErrorText,
				command: null,
				detail,
				primary: 'retry'
			};
		case 'badResponse':
			return {
				title: t.ai.badResponseTitle,
				text: t.ai.badResponseText,
				command: null,
				detail,
				primary: 'retry'
			};
		case 'timeout':
			return {
				title: t.ai.timeoutTitle,
				text: t.ai.timeoutText,
				command: null,
				detail: null,
				primary: 'retry'
			};
		case 'disabled':
			return {
				title: t.ai.otherTitle,
				text: t.ai.useHint,
				command: null,
				detail: null,
				primary: 'settings'
			};
		default:
			return {
				title: t.ai.otherTitle,
				text: t.ai.otherText,
				command: null,
				detail,
				primary: 'retry'
			};
	}
}

/** The model as Settings names it, for «Preguntando a Claude (Opus)…». */
export function modelName(t: Messages, model: AiModel): string {
	return t.ai.modelName[model];
}
