// Texts that describe a drive (add-drive-listing, D7). Spanish only until add-i18n-english (3.5).

import type { Drive, DriveKind, DriveMedia } from '#lib/ipc/index.ts';

/** `C:\` → `C`; `undefined` for macOS mount points. */
function driveLetter(mountPoint: string): string | undefined {
	return /^([A-Za-z]):[\\/]?$/.exec(mountPoint)?.[1]?.toUpperCase();
}

/**
 * The name shown for a drive: «Windows (C:)» and «Disco local (D:)» (no label) on Windows, the
 * volume name on macOS («Macintosh HD»).
 */
export function driveName(drive: Pick<Drive, 'label' | 'mountPoint'>): string {
	const letter = driveLetter(drive.mountPoint);
	if (letter) return `${drive.label ?? 'Disco local'} (${letter}:)`;
	return drive.label ?? drive.mountPoint;
}

/** «SSD interno», «Disco duro», «Extraíble», «Unidad de red»… */
export function kindLabel(kind: DriveKind, media: DriveMedia): string {
	switch (kind) {
		case 'internal':
			return { ssd: 'SSD interno', hdd: 'Disco duro', unknown: 'Unidad interna' }[media];
		case 'external':
			return { ssd: 'SSD externo', hdd: 'Disco duro externo', unknown: 'Unidad externa' }[media];
		case 'removable':
			return 'Extraíble';
		case 'network':
			return 'Unidad de red';
	}
}

/** Card subtitle: «SSD interno · APFS». */
export function driveSubtitle(drive: Pick<Drive, 'kind' | 'media' | 'fileSystem'>): string {
	return `${kindLabel(drive.kind, drive.media)} · ${drive.fileSystem}`;
}
