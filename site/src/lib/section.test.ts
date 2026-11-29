import { describe, expect, it } from 'vitest';

import { sectionInView } from './section.ts';

const SECTIONS = (offset: number) =>
	[
		{ id: 'features', top: 900 },
		{ id: 'explorer', top: 1800 },
		{ id: 'privacy', top: 5000 }
	].map((s) => ({ ...s, top: s.top - offset }));

describe('sectionInView', () => {
	it('is none at the top of the page', () => {
		expect(sectionInView(SECTIONS(0), 300)).toBeNull();
	});

	it('is the last section whose top went above the line', () => {
		expect(sectionInView(SECTIONS(700), 300)).toBe('features');
		expect(sectionInView(SECTIONS(2400), 300)).toBe('explorer');
		expect(sectionInView(SECTIONS(4800), 300)).toBe('privacy');
	});

	it('works once serialized, as the inline script uses it', () => {
		const revived = new Function(`return (${sectionInView.toString()})`)() as typeof sectionInView;
		expect(revived(SECTIONS(2400), 300)).toBe('explorer');
		expect(revived(SECTIONS(0), 300)).toBeNull();
	});
});
