import { describe, expect, it } from 'vitest';
import { formatBytes } from '#lib/format/size.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import type { FolderReportView } from '#lib/ipc/types.ts';
import {
	aiAgo,
	errorView,
	metaLine,
	modelLabel,
	recommendationItems,
	scanDay,
	staleText
} from './report.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 28, 12);

function report(over: Partial<FolderReportView> = {}): FolderReportView {
	return {
		summary: 'Es tu carpeta personal.',
		recommendations: [
			{
				node: 4,
				path: '~/Library/Developer/DerivedData',
				bytes: 41_200_000_000,
				action: 'deleteContents',
				safety: 'safe',
				reason: 'Se regenera.',
				protected: false
			},
			{
				node: 9,
				path: '~/Downloads',
				bytes: 48_300_000_000,
				action: 'review',
				safety: 'review',
				reason: 'Revisa.',
				protected: true
			}
		],
		dropped: 1,
		model: 'claude-opus-5-5',
		language: 'es',
		createdAt: NOW,
		scannedAt: NOW - DAY,
		bytesAtAsk: 525_700_000_000,
		bytesNow: 525_700_000_000,
		...over
	};
}

describe('the report of Claude', () => {
	it('names the model as people read it', () => {
		expect(modelLabel('claude-opus-5-5')).toBe('Claude Opus 5.5');
		expect(modelLabel('claude-haiku-5-5')).toBe('Claude Haiku 5.5');
		expect(modelLabel('claude-fable-5')).toBe('Claude Fable 5');
		expect(modelLabel('something-else')).toBe('something-else');
	});

	it('says how long ago', () => {
		expect(aiAgo(es, 10_000)).toBe('ahora');
		expect(aiAgo(es, 5 * 60_000)).toBe('hace 5 min');
		expect(aiAgo(es, 3 * 60 * 60_000)).toBe('hace 3 h');
		expect(aiAgo(es, 2 * DAY)).toBe('hace 2 días');
		expect(aiAgo(en, DAY)).toBe('1 day ago');
	});

	it('the meta line: just now, or how old and about which scan', () => {
		expect(metaLine(es, report(), NOW, 'es')).toBe('Claude Opus 5.5 · ahora');
		const old = report({ createdAt: NOW - 2 * DAY, scannedAt: Date.UTC(2026, 10, 26, 10) });
		expect(metaLine(es, old, NOW, 'es')).toBe(
			`Claude Opus 5.5 · hace 2 días · sobre el análisis del ${scanDay(old.scannedAt, 'es')}`
		);
		expect(scanDay(Date.UTC(2026, 10, 26, 10), 'es')).toBe('26 nov');
		expect(scanDay(Date.UTC(2026, 10, 26, 10), 'en')).toBe('Nov 26');
	});

	it('warns only when the folder changed more than 5 % or 100 MB', () => {
		expect(staleText(es, report(), 'es')).toBeNull();
		expect(staleText(es, report({ bytesNow: 525_650_000_000 }), 'es')).toBeNull();
		expect(staleText(es, report({ bytesNow: 484_500_000_000 }), 'es')).toBe(
			es.ai.stale(formatBytes(484_500_000_000, 'es'), formatBytes(525_700_000_000, 'es'))
		);
		// A small folder: under 5 % and under 100 MB, nothing; doubling it, the warning.
		expect(staleText(es, report({ bytesAtAsk: 1_000_000, bytesNow: 1_010_000 }), 'es')).toBeNull();
		expect(
			staleText(es, report({ bytesAtAsk: 1_000_000, bytesNow: 2_000_000 }), 'es')
		).not.toBeNull();
		expect(
			staleText(es, report({ bytesAtAsk: 1_000_000_000, bytesNow: 1_200_000_000 }), 'es')
		).not.toBeNull();
	});

	it('recommendations: «Revisar» only as the badge, the padlock and the size', () => {
		const [safe, locked] = recommendationItems(es, report(), 'es');
		expect(safe).toMatchObject({
			actionLabel: 'Vaciar su contenido',
			safetyLabel: 'Seguro',
			sizeText: formatBytes(41_200_000_000, 'es'),
			protectedLabel: null
		});
		expect(locked).toMatchObject({
			actionLabel: null,
			safetyLabel: 'Revisar',
			protectedLabel: 'Protegida'
		});
		expect(recommendationItems(en, report(), 'en')[0].sizeText).toBe(
			formatBytes(41_200_000_000, 'en')
		);
		expect(formatBytes(41_200_000_000, 'es')).toMatch(/^41,2\sGB$/);
	});
});

describe('the errors of a query', () => {
	it('not installed opens Settings, with the instructions of each system', () => {
		const mac = errorView(es, { code: 'notInstalled' }, false);
		expect(mac.primary).toBe('settings');
		expect(mac.command).toBe('npm install -g @anthropic-ai/claude-code');
		expect(errorView(es, { code: 'notInstalled' }, true).text).toContain('Windows');
	});

	it('not signed in: Terminal or PowerShell, the command and Claude Code’s message', () => {
		const error = { code: 'notLoggedIn' as const, detail: 'Not logged in · Please run /login' };
		const mac = errorView(es, error, false);
		expect(mac).toMatchObject({ command: 'claude', primary: 'retry', detail: error.detail });
		expect(mac.text).toContain('Terminal');
		expect(errorView(en, error, true).text).toContain('PowerShell');
	});

	it('the other errors retry, with the detail when there is one', () => {
		for (const code of ['usageLimit', 'serviceError', 'badResponse'] as const) {
			const view = errorView(es, { code, detail: 'x' }, false);
			expect(view.primary).toBe('retry');
			expect(view.detail).toBe('x');
		}
		expect(errorView(es, { code: 'timeout' }, false)).toMatchObject({
			title: es.ai.timeoutTitle,
			detail: null
		});
	});
});
