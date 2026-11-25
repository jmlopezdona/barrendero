import { describe, expect, it } from 'vitest';
import { DRIVE_FIXTURES } from '#lib/ipc/mock.ts';
import type { Drive } from '#lib/ipc/index.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { es } from '#lib/i18n/messages/es.ts';
import { driveCard as cardIn } from './card.ts';

const driveCard = (drive: Drive) => cardIn(es, 'es', drive);

/** Only the space between a number and its unit is non-breaking. */
const nb = (s: string) => s.replace(/(\d) (GB|TB|MB|%)/g, '$1\u00a0$2');
const [macintosh] = DRIVE_FIXTURES.macos;
const [windowsC] = DRIVE_FIXTURES.windows;

function withUsage(total: number, used: number): Drive {
	return {
		...macintosh,
		space: { totalBytes: total, usedBytes: used, availableBytes: total - used }
	};
}

describe('driveCard (spec «Tarjeta de unidad»)', () => {
	it('formats Macintosh HD like the design', () => {
		const card = driveCard(macintosh);
		expect(card).toMatchObject({
			name: 'Macintosh HD',
			subtitle: 'SSD interno · APFS',
			status: 'Sin analizar',
			analyzeLabel: 'Analizar Macintosh HD',
			unresponsive: false,
			percent: nb('79 %'),
			usedOfTotal: nb('782 GB / 995 GB'),
			freeLabel: nb('212 GB libres'),
			warning: false
		});
	});

	it('has the accessible summary of the bar', () => {
		const card = driveCard(macintosh);
		expect(card.unresponsive || card.barLabel).toBe(
			nb('79 % usado: 782 GB de 995 GB, 212 GB libres')
		);
	});

	it('warns above 85 % (Windows C: at 91 %)', () => {
		const card = driveCard(windowsC);
		expect(card).toMatchObject({
			name: 'Windows (C:)',
			percent: nb('91 %'),
			freeLabel: nb('44,5 GB libres'),
			warning: true
		});
	});

	it('does not warn at exactly 85 %', () => {
		expect(driveCard(withUsage(1000, 850))).toMatchObject({ warning: false });
		expect(driveCard(withUsage(1000, 851))).toMatchObject({ warning: true });
	});

	it('marks a drive without space as unresponsive', () => {
		const backups = DRIVE_FIXTURES.unresponsive.find((d) => d.space === null)!;
		expect(driveCard(backups)).toEqual({
			id: '/Volumes/Backups',
			name: 'Backups',
			subtitle: 'Unidad de red · SMB',
			status: 'Sin analizar',
			analyzeLabel: 'Analizar Backups',
			unresponsive: true
		});
	});
});

describe('driveCard in English (spec localization)', () => {
	it('formats Macintosh HD in English', () => {
		const card = cardIn(en, 'en', macintosh);
		expect(card).toMatchObject({
			subtitle: 'Internal SSD · APFS',
			status: 'Not scanned',
			analyzeLabel: 'Scan Macintosh HD',
			percent: '79%',
			freeLabel: nb('212 GB free')
		});
		expect(card.unresponsive || card.barLabel).toBe(nb('79% used: 782 GB of 995 GB, 212 GB free'));
	});

	it('uses English decimals', () => {
		expect(cardIn(en, 'en', windowsC)).toMatchObject({ freeLabel: nb('44.5 GB free') });
	});
});
