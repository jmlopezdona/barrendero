import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { palettes } from './tokens.ts';

// Tauri cannot read the tokens, so the window background is a literal in tauri.conf.json.
// It must stay equal to the dark bg.canvas to avoid a flash of another colour when the window opens
// (D6); since add-light-theme, setup() changes it to the bg.canvas of the theme in use.
const TAURI_CONF = resolve(import.meta.dirname, '../../../../src-tauri/tauri.conf.json');
const THEME_RS = resolve(import.meta.dirname, '../../../../src-tauri/src/theme.rs');

describe('tauri.conf.json', () => {
	it('uses bg.canvas as the window background', () => {
		const conf = JSON.parse(readFileSync(TAURI_CONF, 'utf8'));
		const windows: { backgroundColor?: string; theme?: string }[] = conf.app.windows;
		expect(windows.length).toBeGreaterThan(0);
		for (const w of windows) {
			expect(w.backgroundColor?.toUpperCase(), 'backgroundColor must equal bg.canvas').toBe(
				palettes.dark.bg.canvas.toUpperCase()
			);
		}
	});

	it('creates the window hidden, without a fixed theme (add-light-theme, D4)', () => {
		const conf = JSON.parse(readFileSync(TAURI_CONF, 'utf8'));
		for (const w of conf.app.windows as { theme?: string; visible?: boolean }[]) {
			// setup() applies the chosen appearance and shows it, so it never flashes another theme.
			expect(w.visible).toBe(false);
			expect(w.theme).toBeUndefined();
		}
	});
});

describe('src-tauri/src/theme.rs', () => {
	const source = readFileSync(THEME_RS, 'utf8');

	it.each(['dark', 'light'] as const)('has the bg.canvas of the %s theme', (theme) => {
		const name = `BG_CANVAS_${theme.toUpperCase()}`;
		const m = new RegExp(`pub const ${name}: &str = "(#[0-9A-Fa-f]{6})";`).exec(source);
		expect(m, `${name} not found in theme.rs`).not.toBeNull();
		expect(m?.[1].toUpperCase()).toBe(palettes[theme].bg.canvas.toUpperCase());
	});
});
