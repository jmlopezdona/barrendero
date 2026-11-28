import type {
	Action,
	ActionError,
	AiError,
	AiModel,
	AiProgress,
	AiReportRef,
	AiSettings,
	AiStatus_Serialize as AiStatus,
	DriveReportView_Serialize as DriveReportView,
	FolderReportView,
	Recommendation,
	AppInfo_Serialize as AppInfo,
	AppearanceChoice,
	ChildEntry,
	Crumb,
	DeletedItem,
	DeleteError,
	DeleteFailure,
	DeleteMode,
	DeleteProgress,
	DeleteReport_Serialize as DeleteReport,
	DriveKind,
	DriveMedia,
	DriveSpace,
	EmptyTrashError,
	EmptyTrashReport_Serialize as EmptyTrashReport,
	FailedEntry,
	FolderChildren,
	Group,
	Kind,
	Language,
	LanguageChoice,
	LanguageSetting,
	NodeDetail,
	NodeId,
	OpenSavedScanError,
	Outcome,
	Protection,
	Safety,
	SavedScan,
	SaveSettingsError,
	Drive_Serialize as Drive,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted,
	StartScanError,
	Excluded,
	SuggestError,
	Suggestion_Serialize as Suggestion,
	SuggestionList_Serialize as SuggestionList,
	TrashInfo,
	TrashState,
	TreeError,
	TreeSummary,
	UnreadableCounts,
	UnreadableFolder,
	UnreadableList,
	UnreadableReason,
	FullDiskAccess,
	PermissionError,
	PermissionStatus,
	RelaunchError,
	DriftState,
	RescanError,
	RescanProgress,
	RescanReport,
	ScanDrift,
	UndoError,
	UndoFailure,
	UndoneItem,
	UndoOutcome,
	UndoReport_Serialize as UndoReport,
	View_Serialize as View,
	ViewNode_Serialize as ViewNode
} from './bindings.ts';

/**
 * `AppInfo`, `DeleteReport`, `Drive`, `EmptyTrashReport`, `Suggestion`, `SuggestionList`,
 * `UndoReport`, `View` and `ViewNode` are the shapes Rust serializes
 * (`*_Serialize` in the generated bindings).
 */
export type {
	Action,
	ActionError,
	AiError,
	AiModel,
	AiProgress,
	AiReportRef,
	AiSettings,
	AiStatus,
	DriveReportView,
	FolderReportView,
	Recommendation,
	AppInfo,
	AppearanceChoice,
	ChildEntry,
	Crumb,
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
	EmptyTrashError,
	EmptyTrashReport,
	FailedEntry,
	FolderChildren,
	Group,
	Kind,
	Language,
	LanguageChoice,
	LanguageSetting,
	NodeDetail,
	NodeId,
	OpenSavedScanError,
	Outcome,
	Protection,
	Safety,
	SavedScan,
	SaveSettingsError,
	ScanEvent,
	ScanFailed,
	ScanFailure,
	ScanFinished,
	ScanFolder,
	ScanProgress,
	ScanStarted,
	StartScanError,
	Excluded,
	SuggestError,
	Suggestion,
	SuggestionList,
	TrashInfo,
	TrashState,
	TreeError,
	TreeSummary,
	UnreadableCounts,
	UnreadableFolder,
	UnreadableList,
	UnreadableReason,
	FullDiskAccess,
	PermissionError,
	PermissionStatus,
	RelaunchError,
	DriftState,
	RescanError,
	RescanProgress,
	RescanReport,
	ScanDrift,
	UndoError,
	UndoFailure,
	UndoneItem,
	UndoOutcome,
	UndoReport,
	View,
	ViewNode
};

/**
 * Contract between the UI and the backend. One method per IPC command or event.
 * Implemented by the real Tauri backend (`tauri.ts`) and the simulated one (`mock.ts`).
 */
export interface Backend {
	/** Diagnostic command: application name, version and platform. */
	appInfo(): Promise<AppInfo>;
	/**
	 * Interface language (RNF-9): the one chosen in Settings or, with «Igual que el sistema», the
	 * OS's if it is Spanish or English; otherwise English.
	 */
	getLanguage(): Promise<Language>;
	/** The language setting: the choice, the active language and the system's (add-language-setting). */
	getLanguageSetting(): Promise<LanguageSetting>;
	/**
	 * Chooses the interface language, saves it and rebuilds the macOS app menu; resolves with the
	 * active language. If it cannot be saved, it is applied anyway and the promise is rejected
	 * with a `SaveSettingsError` code (`saveFailed` with the OS's `detail`).
	 */
	setLanguageChoice(choice: LanguageChoice): Promise<Language>;
	/** The appearance chosen in Settings: `system`, `light` or `dark` (add-light-theme). */
	getAppearanceSetting(): Promise<AppearanceChoice>;
	/**
	 * Chooses the appearance: the backend applies the native theme and background of the window
	 * and saves it. If it cannot be saved, it is applied anyway and the promise is rejected with a
	 * `SaveSettingsError` code (`saveFailed` with the OS's `detail`).
	 */
	setAppearanceChoice(choice: AppearanceChoice): Promise<void>;
	/** Calls `listener` when «Ajustes…» is chosen in the macOS app menu (`settings://open`). */
	onOpenSettings(listener: () => void): Promise<() => void>;
	/** Mounted drives, boot drive first. Rejects with the OS message if they cannot be listed. */
	listDrives(): Promise<Drive[]>;
	/** Calls `listener` with the whole list whenever it changes (`drives://changed`). */
	onDrivesChanged(listener: (drives: Drive[]) => void): Promise<() => void>;
	/**
	 * Starts scanning a drive and resolves with the scan id. `onEvent` receives, in order, one
	 * `started`, any number of `progress` and one `finished` or `failed`. Rejects with a
	 * `StartScanError` code (the UI writes the text) if the drive is gone, does not respond or
	 * another scan is running.
	 */
	startScan(driveId: string, onEvent: (event: ScanEvent) => void): Promise<number>;
	/**
	 * The saved scan of each mounted drive that has one (add-scan-cache): when it ended and whether
	 * it is complete.
	 */
	listSavedScans(): Promise<SavedScan[]>;
	/**
	 * Opens the saved scan of a drive without scanning it, in place of the open one, and resolves
	 * with its scan id. Rejects with an `OpenSavedScanError` code; a damaged one is discarded.
	 */
	openSavedScan(driveId: string): Promise<number>;
	/** Stops a running scan: it ends with `finished` and `complete: false`. */
	cancelScan(scanId: number): Promise<void>;
	/** Releases the tree of a scan (and stops it, without keeping it, if it is still running). */
	closeScan(scanId: number): Promise<void>;
	/**
	 * Totals of the tree of a finished scan. The three tree reads reject with a `TreeError` code
	 * (`{ code: 'scanNotOpen' }`…) that the UI writes in its language.
	 */
	getTreeSummary(scanId: number): Promise<TreeSummary>;
	/**
	 * Visible blocks from `focus` down, `depth` levels (2 to 5), leaving out the ones narrower than
	 * `minFraction` of the focus (at least 0.003). Flat, by level and then by `offset`.
	 */
	getView(scanId: number, focus: NodeId, depth: number, minFraction: number): Promise<View>;
	/** Details of one folder or large file, with its full path. */
	getNode(scanId: number, node: NodeId): Promise<NodeDetail>;
	/**
	 * The `limit` (1 to 1 000) largest children of a folder, largest first, with how many and how
	 * much are left out and the size of its loose files (add-folder-panel).
	 */
	getChildren(scanId: number, node: NodeId, limit: number): Promise<FolderChildren>;
	/**
	 * Up to `limit` (1 to 1 000) unreadable folders of a finished scan, sorted by path, with the
	 * total (add-explorer-scan-notices). Rejects with `scanNotOpen` or `invalidLimit`.
	 */
	getUnreadableFolders(scanId: number, limit: number): Promise<UnreadableList>;
	/**
	 * The cleanup suggestions of a finished scan, largest first (add-suggestion-rules): for each
	 * rule that found something, the nodes `deleteNodes` would delete, never anything protected.
	 * The UI has the title and explanation of each `rule`. Rejects with a `SuggestError` code.
	 */
	getSuggestions(scanId: number): Promise<SuggestionList>;
	/**
	 * Opens Finder or File Explorer with the node selected. The backend builds the path from the
	 * tree. Rejects with an `ActionError` code (`pathGone` if it is no longer on the disk).
	 */
	revealInFileManager(scanId: number, node: NodeId): Promise<void>;
	/** Copies the node's full path to the clipboard. Rejects with an `ActionError` code. */
	copyPath(scanId: number, node: NodeId): Promise<void>;
	/**
	 * Deletes folders and large files of a finished scan (add-folder-deletion): to the Trash
	 * (never for good) or for good, as `mode` says (there is no default). The backend checks the
	 * whole request first and rejects it with a `DeleteError` code, touching nothing, if a node is
	 * protected, missing or unreadable. Then it deletes item by item, calling `onProgress` after
	 * each one, and resolves with what happened to each (`deleted`, `gone`, `partial`, `failed`)
	 * and the new `generation` of the tree, already updated without scanning again.
	 */
	deleteNodes(
		scanId: number,
		nodes: NodeId[],
		mode: DeleteMode,
		onProgress: (progress: DeleteProgress) => void
	): Promise<DeleteReport>;
	/**
	 * Undoes the last deletion to the Trash of the scan (add-undo-delete): `undoId` is the one
	 * its report gave. Each item goes back to its place, never over something that took it (that
	 * one stays in the Trash with its reason), and back into the tree without scanning; resolves
	 * with the new `generation`. Rejects with an `UndoError` code, touching nothing.
	 */
	undoDelete(scanId: number, undoId: number): Promise<UndoReport>;
	/**
	 * Scans folder `node` again and grafts it into the tree (RF-SYN-1; add-folder-rescan). Rejects
	 * with a `RescanError` code without changing the tree.
	 */
	rescanFolder(
		scanId: number,
		node: NodeId,
		onProgress: (progress: RescanProgress) => void
	): Promise<RescanReport>;
	/** Cancels the rescan of a folder of `scanId`: it ends with `cancelled`. */
	cancelRescan(scanId: number): Promise<void>;
	/** The space in use of the drive against what the scan expects (RF-SYN-2). */
	getScanDrift(scanId: number): Promise<ScanDrift>;
	/**
	 * How the Trash of a drive is (add-empty-trash): its total size and items, or that it cannot be
	 * read (macOS without Full Disk Access) or does not exist, with what Barrendero moved to it.
	 * Rejects with an `EmptyTrashError` code (`notADrive`).
	 */
	getTrashInfo(driveId: string): Promise<TrashInfo>;
	/**
	 * Empties the Trash of a drive for good, after the confirmation (add-empty-trash). If scan
	 * `scanId` is open and holds the Trash folder, the tree is updated without scanning the rest
	 * (`generation`). Rejects with an `EmptyTrashError` code, touching nothing.
	 */
	emptyTrash(driveId: string, scanId: number | null): Promise<EmptyTrashReport>;
	/** Opens the Trash of a drive in Finder or File Explorer, to empty it there. */
	openTrash(driveId: string): Promise<void>;
	/**
	 * The permissions of the process (add-permissions-onboarding): on macOS whether it has Full
	 * Disk Access (`granted`, `missing`, `unknown`), on Windows whether it runs elevated.
	 */
	checkPermissions(): Promise<PermissionStatus>;
	/** Opens System Settings at Full Disk Access (macOS). Rejects with a `PermissionError` code. */
	openPermissionSettings(): Promise<void>;
	/** Quits Barrendero and opens it again, so that a permission just granted applies (macOS). */
	restartApp(): Promise<void>;
	/**
	 * Opens Barrendero again as administrator and quits this one (Windows). Rejects with a
	 * `RelaunchError` code (`cancelled` if the UAC prompt was declined), changing nothing.
	 */
	relaunchElevated(): Promise<void>;
	/** «Inteligencia Artificial» in Settings: whether it is on and the model (add-ai-folder-explain). */
	getAiSettings(): Promise<AiSettings>;
	/**
	 * Turns the AI on or off. If it cannot be saved, it is applied anyway and the promise is
	 * rejected with a `SaveSettingsError` code.
	 */
	setAiEnabled(enabled: boolean): Promise<void>;
	/** Chooses the model; like `setAiEnabled` if it cannot be saved. */
	setAiModel(model: AiModel): Promise<void>;
	/**
	 * Whether the user's Claude Code is there and signed in, without using the subscription;
	 * `refresh` looks for it again. Rejects with `{ code: 'disabled' }` with the AI off.
	 */
	getAiStatus(refresh: boolean): Promise<AiStatus>;
	/**
	 * «¿Qué es esto?»: asks the user's Claude Code about a folder of the open scan, calling
	 * `onProgress` with the model and then each second, saves the report and resolves with it
	 * checked against the tree. Rejects with an `AiError` code. Marks and deletes nothing.
	 */
	explainFolder(
		scanId: number,
		node: NodeId,
		onProgress: (progress: AiProgress) => void
	): Promise<FolderReportView>;
	/** Cancels the running query: it rejects with `{ code: 'cancelled' }` and nothing is saved. */
	cancelAi(): Promise<void>;
	/** The folders of the open scan with a saved report (the selection card offers it). */
	listAiReports(scanId: number): Promise<AiReportRef[]>;
	/** The saved report of a folder checked against the tree, or `null`. Never runs Claude Code. */
	getAiReport(scanId: number, node: NodeId): Promise<FolderReportView | null>;
	/** Exactly what was sent for a folder's saved report, as indented JSON, or `null`. */
	getAiReportDigest(scanId: number, node: NodeId): Promise<string | null>;
	/**
	 * «Analizar la unidad con Claude» (add-ai-drive-analysis): asks the user's Claude Code about
	 * the whole drive of the open scan, with the suggestions of the rules, calling `onProgress`
	 * with the model and then each second; saves the analysis and resolves with it checked
	 * against the tree and the rules. Rejects with an `AiError` code (`busy` while «¿Qué es
	 * esto?» runs, and the other way round). Selects, marks and deletes nothing; closing the scan
	 * cancels it.
	 */
	analyzeDrive(
		scanId: number,
		onProgress: (progress: AiProgress) => void
	): Promise<DriveReportView>;
	/**
	 * The saved analysis of the drive of the open scan, checked against the tree and the rules
	 * now, or `null`. Never runs Claude Code, also with the AI off.
	 */
	getDriveReport(scanId: number): Promise<DriveReportView | null>;
	/** Exactly what was sent for the drive's saved analysis, as indented JSON, or `null`. */
	getDriveReportDigest(scanId: number): Promise<string | null>;
}

export type BackendKind = 'tauri' | 'mock';
