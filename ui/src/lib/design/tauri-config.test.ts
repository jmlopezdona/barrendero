import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tokens } from './tokens.ts';

// Tauri cannot read the tokens, so the window background is a literal in tauri.conf.json.
// It must stay equal to bg.canvas to avoid a flash of another colour when the window opens (D6).
const TAURI_CONF = resolve(import.meta.dirname, '../../../../src-tauri/tauri.conf.json');

describe('tauri.conf.json', () => {
	it('uses bg.canvas as the window background', () => {
		const conf = JSON.parse(readFileSync(TAURI_CONF, 'utf8'));
		const windows: { backgroundColor?: string; theme?: string }[] = conf.app.windows;
		expect(windows.length).toBeGreaterThan(0);
		for (const w of windows) {
			expect(w.backgroundColor?.toUpperCase(), 'backgroundColor must equal bg.canvas').toBe(
				tokens.bg.canvas.toUpperCase()
			);
		}
	});

	it('forces the dark theme on the native window (title bar) until add-light-theme', () => {
		const conf = JSON.parse(readFileSync(TAURI_CONF, 'utf8'));
		for (const w of conf.app.windows as { theme?: string }[]) {
			expect(w.theme).toBe('Dark');
		}
	});
});
