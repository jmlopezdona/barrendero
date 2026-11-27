import { describe, expect, it } from 'vitest';
import { messagesFor } from '#lib/i18n/index.svelte.ts';
import { settingsDialog } from './state.svelte.ts';
import {
	activeLanguage,
	failureText,
	languageOptions,
	notSaved,
	openedModel,
	saveFailureDetail,
	saved
} from './language.ts';

const es = messagesFor('es');
const en = messagesFor('en');

describe('settings dialog state', () => {
	it('opens once and closes', () => {
		settingsDialog.show();
		settingsDialog.show();
		expect(settingsDialog.open).toBe(true);
		settingsDialog.close();
		expect(settingsDialog.open).toBe(false);
	});
});

describe('language options (add-language-setting, D2)', () => {
	it('says what the system gives and writes each language in its own', () => {
		expect(languageOptions(es, 'es')).toEqual([
			{ value: 'system', label: 'Igual que el sistema (Español)' },
			{ value: 'es', label: 'Español', lang: 'es' },
			{ value: 'en', label: 'English', lang: 'en' }
		]);
		expect(languageOptions(en, 'es').map((o) => o.label)).toEqual([
			'Same as system (Español)',
			'Español',
			'English'
		]);
	});
});

describe('language model (add-language-setting, D6)', () => {
	const opened = openedModel({ choice: 'system', active: 'en', system: 'en' }, null);

	it('starts with what the backend says, saved', () => {
		expect(opened).toEqual({ choice: 'system', system: 'en', saved: 'system', failure: null });
		expect(activeLanguage(opened)).toBe('en');
	});

	it('a failed save keeps the choice applied and says where it will open next time', () => {
		const failed = notSaved(opened, 'es', 'No space left on device (os error 28)');
		expect(activeLanguage(failed)).toBe('es');
		expect(failureText(es, failed)).toBe(
			'Barrendero seguirá en español hasta que lo cierres y volverá a abrirse en inglés.'
		);
		expect(failureText(en, failed)).toBe(
			'Barrendero will stay in Spanish until you close it, and will open in English next time.'
		);
	});

	it('the same language now and next time only says it is not remembered', () => {
		const failed = notSaved(opened, 'en', 'denied');
		expect(failureText(es, failed)).toBe(es.settings.saveFailedSame);
	});

	it('a later save clears the warning', () => {
		const failed = notSaved(opened, 'es', 'denied');
		expect(saved(failed, 'en')).toEqual({ choice: 'en', system: 'en', saved: 'en', failure: null });
	});

	it('reopening keeps a warning not yet repaired', () => {
		const failed = notSaved(opened, 'es', 'denied');
		const reopened = openedModel({ choice: 'es', active: 'es', system: 'en' }, failed);
		expect(reopened.failure).toBe('denied');
		expect(reopened.saved).toBe('system');
	});

	it('takes the detail of a SaveSettingsError or of any other error', () => {
		expect(saveFailureDetail({ code: 'saveFailed', detail: 'disk full' })).toBe('disk full');
		expect(saveFailureDetail(new Error('boom'))).toBe('boom');
	});
});
