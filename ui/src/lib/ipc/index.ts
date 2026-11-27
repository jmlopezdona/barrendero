import { createMockBackend } from './mock.ts';
import { isInsideTauri, selectBackendKind } from './select.ts';
import type { Backend, BackendKind } from './types.ts';

export type {
	AppInfo,
	Backend,
	BackendKind,
	DeletedItem,
	DeleteError,
	DeleteFailure,
	DeleteMode,
	DeleteProgress,
	DeleteReport,
	Drive,
	DriveKind,
	DriveMedia,
	DriveSpace,
	Group,
	Kind,
	Language,
	NodeDetail,
	NodeId,
	OpenSavedScanError,
	Outcome,
	PermissionError,
	PermissionStatus,
	RelaunchError,
	RescanError,
	RescanProgress,
	RescanReport,
	ScanDrift,
	Safety,
	SavedScan,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted,
	StartScanError,
	SuggestError,
	Suggestion,
	SuggestionList,
	TreeError,
	TreeSummary,
	UnreadableCounts,
	UnreadableFolder,
	UnreadableReason,
	View,
	ViewNode
} from './types.ts';

let backend: Promise<Backend> | undefined;

export function currentBackendKind(): BackendKind {
	return selectBackendKind({
		forced: import.meta.env.VITE_BACKEND,
		insideTauri: isInsideTauri()
	});
}

/** Returns the backend for this session, created lazily on first use. */
export function getBackend(): Promise<Backend> {
	backend ??=
		currentBackendKind() === 'tauri'
			? import('./tauri.ts').then((m) => m.createTauriBackend())
			: Promise.resolve(createMockBackend());
	return backend;
}
