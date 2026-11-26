// The Full Disk Access banner of Unidades (add-permissions-onboarding, D4). Pure, apart from the
// remembered «Ahora no», which lives in the webview's `localStorage` (decision of the user: it is
// remembered between launches).

import type { PermissionStatus } from '#lib/ipc/types.ts';

/** `ask`: open System Settings; `reopen`: it was opened and the permission still is not there. */
export type BannerState = 'hidden' | 'ask' | 'reopen';

/** Key of the remembered «Ahora no». */
export const DISMISSED_KEY = 'barrendero.fullDiskAccessBannerDismissed';

/** Only macOS without Full Disk Access shows it, unless the user said «Ahora no». */
export function bannerState(
	status: PermissionStatus | null,
	dismissed: boolean,
	settingsOpened: boolean
): BannerState {
	if (dismissed || status?.os !== 'macos' || status.fullDiskAccess !== 'missing') return 'hidden';
	return settingsOpened ? 'reopen' : 'ask';
}

/** Whether the user said «Ahora no» (on any launch). */
export function isDismissed(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
	return storage?.getItem(DISMISSED_KEY) === '1';
}

/** Remembers «Ahora no». */
export function dismiss(storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
	storage?.setItem(DISMISSED_KEY, '1');
}

function safeStorage(): Storage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}
