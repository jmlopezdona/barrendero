import { describe, expect, it } from 'vitest';
import { selectBackendKind } from './select.ts';

describe('selectBackendKind', () => {
	it('uses Tauri inside the Tauri webview', () => {
		expect(selectBackendKind({ insideTauri: true })).toBe('tauri');
	});

	it('uses the mock in a plain browser', () => {
		expect(selectBackendKind({ insideTauri: false })).toBe('mock');
	});

	it('VITE_BACKEND=mock forces the mock even inside Tauri', () => {
		expect(selectBackendKind({ forced: 'mock', insideTauri: true })).toBe('mock');
	});

	it('ignores other VITE_BACKEND values', () => {
		expect(selectBackendKind({ forced: 'tauri', insideTauri: false })).toBe('mock');
		expect(selectBackendKind({ forced: '', insideTauri: true })).toBe('tauri');
	});
});
