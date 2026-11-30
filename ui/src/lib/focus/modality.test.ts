import { describe, expect, it } from 'vitest';
import { MODALITY_ATTRIBUTE, modalityOf, trackInputModality } from './modality.ts';

function keydown(key: string): Event {
	const event = new Event('keydown');
	Object.defineProperty(event, 'key', { value: key });
	return event;
}

function root() {
	const attributes = new Map<string, string>();
	return {
		attributes,
		setAttribute: (name: string, value: string) => void attributes.set(name, value)
	};
}

describe('modalityOf', () => {
	it('a pointer press is the pointer', () => {
		expect(modalityOf(new Event('pointerdown'))).toBe('pointer');
	});

	it('any key is the keyboard, also Escape, Enter and the arrows', () => {
		for (const key of ['Tab', 'Escape', 'Enter', ' ', 'ArrowDown', 'a', 'Backspace', 'F10']) {
			expect(modalityOf(keydown(key))).toBe('keyboard');
		}
	});

	it('a modifier alone does not change it', () => {
		for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Fn']) {
			expect(modalityOf(keydown(key))).toBeNull();
		}
	});

	it('other events do not change it', () => {
		expect(modalityOf(new Event('focus'))).toBeNull();
		expect(modalityOf(new Event('pointermove'))).toBeNull();
	});
});

describe('trackInputModality', () => {
	it('writes the last modality on the root and stops when asked', () => {
		const target = new EventTarget();
		const html = root();
		const stop = trackInputModality(target, html);
		expect(html.attributes.has(MODALITY_ATTRIBUTE)).toBe(false);

		target.dispatchEvent(new Event('pointerdown'));
		expect(html.attributes.get(MODALITY_ATTRIBUTE)).toBe('pointer');
		target.dispatchEvent(keydown('Shift'));
		expect(html.attributes.get(MODALITY_ATTRIBUTE)).toBe('pointer');
		target.dispatchEvent(keydown('Tab'));
		expect(html.attributes.get(MODALITY_ATTRIBUTE)).toBe('keyboard');

		stop();
		target.dispatchEvent(new Event('pointerdown'));
		expect(html.attributes.get(MODALITY_ATTRIBUTE)).toBe('keyboard');
	});
});
