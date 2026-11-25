// What a drive card shows, already formatted (add-drive-listing, D7). Pure, tested in card.test.ts.

import { usageSegments } from '#lib/components/usage.ts';
import { formatBytes, formatPercent, type Locale } from '#lib/format/size.ts';
import type { Drive } from '#lib/ipc/index.ts';
import { driveName, driveSubtitle } from './labels.ts';

export type DriveCardModel = {
	id: string;
	name: string;
	subtitle: string;
	/** Until analyses are saved (add-scan-cache, 3.3), always «Sin analizar». */
	status: string;
	/** Accessible name of the «Analizar» button: «Analizar Samsung T7». */
	analyzeLabel: string;
} & (
	| {
			unresponsive: false;
			percent: string;
			usedOfTotal: string;
			freeLabel: string;
			/** Bytes for `UsageBar`. */
			usage: { total: number; used: number };
			/** Accessible summary of the bar: «79 % usado: 782 GB de 995 GB, 212 GB libres». */
			barLabel: string;
			/** Usage strictly above 85 % (RF-DRV-3). */
			warning: boolean;
	  }
	| { unresponsive: true }
);

export function driveCard(drive: Drive, locale: Locale = 'es'): DriveCardModel {
	const name = driveName(drive);
	const common = {
		id: drive.id,
		name,
		subtitle: driveSubtitle(drive),
		status: 'Sin analizar',
		analyzeLabel: `Analizar ${name}`
	};
	if (!drive.space) return { ...common, unresponsive: true };

	const { totalBytes: total, usedBytes: used, availableBytes: free } = drive.space;
	const percent = formatPercent(total > 0 ? used / total : 0, locale);
	const usedText = formatBytes(used, locale);
	const totalText = formatBytes(total, locale);
	const freeText = formatBytes(free, locale);
	return {
		...common,
		unresponsive: false,
		percent,
		usedOfTotal: `${usedText} / ${totalText}`,
		freeLabel: `${freeText} libres`,
		usage: { total, used },
		barLabel: `${percent} usado: ${usedText} de ${totalText}, ${freeText} libres`,
		warning: usageSegments({ total, used }).isWarning
	};
}
