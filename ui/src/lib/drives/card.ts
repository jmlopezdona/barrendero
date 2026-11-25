// What a drive card shows, already formatted (add-drive-listing, D7). Pure, tested in card.test.ts.

import { usageSegments } from '#lib/components/usage.ts';
import { formatBytes, formatPercent } from '#lib/format/size.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Drive, Language } from '#lib/ipc/index.ts';
import { driveName, driveSubtitle } from './labels.ts';

export type DriveCardModel = {
	id: string;
	name: string;
	subtitle: string;
	/** Until analyses are saved (add-scan-cache, 3.3), always «Sin analizar» / «Not scanned». */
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

export function driveCard(t: Messages, language: Language, drive: Drive): DriveCardModel {
	const name = driveName(t, drive);
	const common = {
		id: drive.id,
		name,
		subtitle: driveSubtitle(t, drive),
		status: t.drives.notScanned,
		analyzeLabel: t.drives.analyzeDrive(name)
	};
	if (!drive.space) return { ...common, unresponsive: true };

	const { totalBytes: total, usedBytes: used, availableBytes: free } = drive.space;
	const percent = formatPercent(total > 0 ? used / total : 0, language);
	const usedText = formatBytes(used, language);
	const totalText = formatBytes(total, language);
	const freeText = formatBytes(free, language);
	return {
		...common,
		unresponsive: false,
		percent,
		usedOfTotal: `${usedText} / ${totalText}`,
		freeLabel: t.drives.free(freeText),
		usage: { total, used },
		barLabel: t.drives.usageSummary(percent, usedText, totalText, freeText),
		warning: usageSegments({ total, used }).isWarning
	};
}
