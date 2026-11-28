import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { modelOptions, statusView } from './settings.ts';

describe('the status of Claude Code in Settings', () => {
	it('says it is being checked', () => {
		expect(statusView(es, null, false)).toEqual({
			kind: 'checking',
			text: 'Comprobando Claude Code…'
		});
	});

	it('ready, with the version and the plan', () => {
		expect(
			statusView(es, { state: 'ready', version: '2.1.332', subscription: 'max' }, false)
		).toEqual({ kind: 'ready', text: 'Claude Code 2.1.332 · sesión iniciada (Max)' });
		expect(
			statusView(en, { state: 'ready', version: '2.1.332', subscription: null }, false)
		).toEqual({
			kind: 'ready',
			text: 'Claude Code 2.1.332 · signed in'
		});
	});

	it('not installed, with the instructions of each system', () => {
		const mac = statusView(es, { state: 'notInstalled' }, false);
		const win = statusView(es, { state: 'notInstalled' }, true);
		expect(mac.kind === 'problem' && mac.command).toBe('npm install -g @anthropic-ai/claude-code');
		expect(win.kind === 'problem' && win.text).toContain('instalador para Windows');
		expect(mac.kind === 'problem' && mac.text).not.toContain('Windows');
	});

	it('not signed in names Terminal or PowerShell', () => {
		const mac = statusView(es, { state: 'notLoggedIn', version: '2.1.332' }, false);
		const win = statusView(en, { state: 'notLoggedIn', version: '2.1.220' }, true);
		expect(mac.kind === 'problem' && mac.text).toContain('Terminal');
		expect(mac.kind === 'problem' && mac.command).toBe('claude');
		expect(win.kind === 'problem' && win.text).toContain('PowerShell');
	});

	it('an unknown answer has no command', () => {
		const view = statusView(es, { state: 'unknown', version: null, detail: 'x' }, false);
		expect(view).toEqual({
			kind: 'problem',
			title: es.ai.unknownTitle,
			text: es.ai.unknownText,
			command: null
		});
	});
});

describe('the model options', () => {
	it('are the four families, Opus among them', () => {
		expect(modelOptions(es).map((o) => o.value)).toEqual(['fable', 'opus', 'sonnet', 'haiku']);
		expect(modelOptions(en).map((o) => o.label)).toEqual(['Fable', 'Opus', 'Sonnet', 'Haiku']);
	});
});

describe('the warning of Settings with the AI', () => {
	it('speaks of the AI when it was the last choice not saved', async () => {
		const { saveNotice } = await import('#lib/settings/appearance.ts');
		expect(saveNotice(es, null, null, 'ai', 'disk full')).toEqual({
			text: es.settings.saveFailedSame,
			detail: 'disk full'
		});
		expect(saveNotice(es, null, null, null, 'disk full')).toBeNull();
	});
});
