// Texts that describe a drive (add-drive-listing, D7), in the language of `t`
// (add-i18n-foundation, D3).

import type { Messages } from '#lib/i18n/messages/es.ts';
import type { Drive, DriveKind, DriveMedia } from '#lib/ipc/index.ts';

/** `C:\` → `C`; `undefined` for macOS mount points. */
function driveLetter(mountPoint: string): string | undefined {
	return /^([A-Za-z]):[\\/]?$/.exec(mountPoint)?.[1]?.toUpperCase();
}

/**
 * The name shown for a drive: «Windows (C:)» and «Disco local (D:)» / «Local Disk (D:)» (no
 * label) on Windows, the volume name on macOS («Macintosh HD»).
 */
export function driveName(t: Messages, drive: Pick<Drive, 'label' | 'mountPoint'>): string {
	const letter = driveLetter(drive.mountPoint);
	if (letter) return `${drive.label ?? t.drives.localDisk} (${letter}:)`;
	return drive.label ?? drive.mountPoint;
}

/** «SSD interno», «Disco duro», «Extraíble», «Unidad de red»… */
export function kindLabel(t: Messages, kind: DriveKind, media: DriveMedia): string {
	const k = t.drives.kind;
	switch (kind) {
		case 'internal':
			return { ssd: k.internalSsd, hdd: k.internalHdd, unknown: k.internalUnknown }[media];
		case 'external':
			return { ssd: k.externalSsd, hdd: k.externalHdd, unknown: k.externalUnknown }[media];
		case 'removable':
			return k.removable;
		case 'network':
			return k.network;
	}
}

/** Card subtitle: «SSD interno · APFS». */
export function driveSubtitle(
	t: Messages,
	drive: Pick<Drive, 'kind' | 'media' | 'fileSystem'>
): string {
	return `${kindLabel(t, drive.kind, drive.media)} · ${drive.fileSystem}`;
}
