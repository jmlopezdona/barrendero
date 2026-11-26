// The notices and the list of unreadable folders of the Analizando screen, by reason
// (add-permissions-onboarding, D4): on macOS the folders macOS protects (`restricted`) apart from
// the rest, each with the permission that may open them. Pure: texts come from `t`.

import { formatCount } from '#lib/format/number.ts';
import type { Messages } from '#lib/i18n/messages/es.ts';
import type {
	Language,
	PermissionStatus,
	UnreadableCounts,
	UnreadableFolder
} from '#lib/ipc/types.ts';

/** `restricted`: macOS protects them; `rest`: denied or any other error. */
export type UnreadableGroup = 'restricted' | 'rest';

/**
 * Where the notices are shown: on Analizando, during the scan, or in the Explorer, about a scan
 * already made (add-explorer-scan-notices, D3): there, with the permission at hand, they suggest
 * scanning again instead of offering it.
 */
export type NoticeContext = 'scan' | 'explorer';

/** What a notice offers to read the folders: System Settings (macOS) or administrator (Windows). */
export type PermissionAction = 'openSettings' | 'runAsAdmin';

export interface UnreadableNotice {
	group: UnreadableGroup;
	title: string;
	text: string;
	action: PermissionAction | null;
}

export interface UnreadableListGroup {
	group: UnreadableGroup;
	title: string;
	/** Each folder's full path and how it is shown (`~` on macOS). */
	items: { path: string; label: string }[];
	/** «Y 187 más.», or `null` when every one is listed. */
	more: string | null;
}

function groupOf(folder: UnreadableFolder): UnreadableGroup {
	return folder.reason === 'restricted' ? 'restricted' : 'rest';
}

function countOf(counts: UnreadableCounts, group: UnreadableGroup): number {
	return group === 'restricted' ? counts.restricted : counts.denied + counts.other;
}

/** Whether the process lacks the permission that may open the folders of `group`. */
export function actionFor(
	group: UnreadableGroup,
	status: PermissionStatus | null
): PermissionAction | null {
	if (!status) return null;
	if (group === 'restricted') {
		return status.os === 'macos' && status.fullDiskAccess === 'missing' ? 'openSettings' : null;
	}
	return status.os === 'windows' && !status.elevated ? 'runAsAdmin' : null;
}

function titleOf(t: Messages, language: Language, group: UnreadableGroup, count: number): string {
	const shown = formatCount(count, language);
	return group === 'restricted'
		? t.scan.restrictedTitle(count, shown)
		: t.scan.unreadableTitle(count, shown);
}

/**
 * The notices of the unreadable folders: «N carpetas protegidas por macOS» (macOS only) and
 * «N carpetas sin permiso de lectura», each one only if it has folders.
 */
export function unreadableNotices(
	t: Messages,
	language: Language,
	windows: boolean,
	counts: UnreadableCounts,
	status: PermissionStatus | null,
	context: NoticeContext = 'scan'
): UnreadableNotice[] {
	const notices: UnreadableNotice[] = [];
	const groups: UnreadableGroup[] = ['restricted', 'rest'];
	for (const group of groups) {
		// Windows has no `restricted`: if a code ever said so, it goes with the rest.
		const count =
			windows && group === 'rest'
				? counts.restricted + countOf(counts, group)
				: countOf(counts, group);
		if (count === 0 || (windows && group === 'restricted')) continue;
		notices.push({
			group,
			title: titleOf(t, language, group, count),
			text: noticeText(t, group, windows, status, context),
			action: actionFor(group, status)
		});
	}
	return notices;
}

function noticeText(
	t: Messages,
	group: UnreadableGroup,
	windows: boolean,
	status: PermissionStatus | null,
	context: NoticeContext
): string {
	const missing = status?.os === 'macos' && status.fullDiskAccess === 'missing';
	if (context === 'explorer') {
		const texts = t.explore.notices;
		if (group === 'restricted') {
			if (missing) return texts.restrictedText.missing;
			if (status?.os === 'macos' && status.fullDiskAccess === 'granted') {
				return texts.restrictedText.granted;
			}
		} else if (windows && status?.os === 'windows') {
			return texts.windowsText[status.elevated ? 'elevated' : 'notElevated'];
		}
	}
	if (group === 'restricted') return t.scan.restrictedText[missing ? 'missing' : 'granted'];
	return windows ? t.scan.unreadableText.windows : t.scan.unreadableText.macos;
}

/**
 * The groups of the list dialog, the one of the notice it was opened from first. `display`
 * shortens each path (`~` on macOS). One group has no title of its own: the dialog's is its.
 */
export function unreadableListGroups(
	t: Messages,
	language: Language,
	windows: boolean,
	folders: readonly UnreadableFolder[],
	counts: UnreadableCounts,
	first: UnreadableGroup,
	display: (path: string) => string = (path) => path
): UnreadableListGroup[] {
	const order: UnreadableGroup[] =
		first === 'restricted' ? ['restricted', 'rest'] : ['rest', 'restricted'];
	return order.flatMap((group): UnreadableListGroup[] => {
		const listed = folders.filter((f) => (windows ? group === 'rest' : groupOf(f) === group));
		const total = windows
			? group === 'rest'
				? counts.restricted + counts.denied + counts.other
				: 0
			: countOf(counts, group);
		const count = Math.max(total, listed.length);
		if (count === 0) return [];
		const hidden = count - listed.length;
		return [
			{
				group,
				title: titleOf(t, language, group, count),
				items: listed.map((f) => ({ path: f.path, label: display(f.path) })),
				more: hidden > 0 ? t.scan.andMore(formatCount(hidden, language)) : null
			}
		];
	});
}
