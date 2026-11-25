// Notices for drives that appear or disappear between two lists (RF-DRV-4). Pure, tested in
// changes.test.ts. Space changes alone produce no notice.

import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Drive } from '#lib/ipc/index.ts';
import { driveName } from './labels.ts';

export type DriveChange = { kind: 'connected' | 'disconnected'; id: string; message: string };

export function driveChanges(t: Messages, before: Drive[], after: Drive[]): DriveChange[] {
	const beforeIds = new Set(before.map((d) => d.id));
	const afterIds = new Set(after.map((d) => d.id));
	return [
		...before
			.filter((d) => !afterIds.has(d.id))
			.map((d) => ({
				kind: 'disconnected' as const,
				id: d.id,
				message: t.drives.disconnected(driveName(t, d))
			})),
		...after
			.filter((d) => !beforeIds.has(d.id))
			.map((d) => ({
				kind: 'connected' as const,
				id: d.id,
				message: t.drives.connected(driveName(t, d))
			}))
	];
}
