// What a drive card shows, already formatted (add-drive-listing, D7). Pure, tested in card.test.ts.

import { usageSegments } from '#lib/components/usage.ts';
import { scannedAgo } from '#lib/format/ago.ts';
import { formatBytes, formatPercent } from '#lib/format/size.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Drive, Language, SavedScan } from '#lib/ipc/index.ts';
import { driveName, driveSubtitle } from './labels.ts';

export type DriveCardModel = {
	id: string;
	name: string;
	subtitle: string;
	/** «Sin analizar», or the age of its saved scan: «Analizado hace 2 días (parcial)». */
	status: string;
	/** Accessible name of the «Analizar» button: «Analizar Samsung T7». */
	analyzeLabel: string;
	/** It has a saved scan: «Ver último análisis» (RF-DRV-5, add-scan-cache). */
	hasSaved: boolean;
	/** Accessible name of that button: «Ver último análisis de Samsung T7». */
	viewLastLabel: string;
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

/** «Sin analizar», «Analizado hace 2 días» or «Analizado hace 3 h (parcial)». */
export function savedStatus(t: Messages, saved: SavedScan | undefined, now: number): string {
	if (!saved) return t.drives.notScanned;
	const ago = scannedAgo(t, now - saved.scannedAt);
	return saved.complete ? ago : t.drives.partialScan(ago);
}

/**
 * The card of `drive`; `saved` is its saved scan, if any, and `now` the time to measure its age
 * against (ms since 1970).
 */
export function driveCard(
	t: Messages,
	language: Language,
	drive: Drive,
	saved?: SavedScan,
	now: number = Date.now()
): DriveCardModel {
	const name = driveName(t, drive);
	const common = {
		id: drive.id,
		name,
		subtitle: driveSubtitle(t, drive),
		status: savedStatus(t, saved, now),
		analyzeLabel: t.drives.analyzeDrive(name),
		hasSaved: saved !== undefined,
		viewLastLabel: t.drives.viewLastScanDrive(name)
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
