// English texts of the interface (add-i18n-foundation, D1). Same keys and signatures as `es.ts`:
// a missing or extra key does not compile. Glossary and tone: docs/04-diseno-ui.md §2.9.

import type { Messages } from './es.ts';

export const en: Messages = {
	common: {
		appName: 'Barrendero',
		breadcrumbs: 'Path',
		drives: 'Drives',
		backToDrives: 'Back to Drives',
		close: 'Close',
		retry: 'Try again',
		removeItem: (label) => `Remove ${label}`
	},
	os: {
		trash: { macos: 'Trash', windows: 'Recycle Bin' },
		showInFileManager: { macos: 'Show in Finder', windows: 'Show in File Explorer' },
		fileManager: { macos: 'Finder', windows: 'File Explorer' },
		name: { macos: 'macOS', windows: 'Windows' }
	},
	drives: {
		subtitle: 'Choose a drive to see which folders take up its space',
		footnote:
			'Percentages come from the file system and show up instantly; scanning folders only starts when you click “Scan”.',
		analyze: 'Scan',
		analyzeDrive: (name) => `Scan ${name}`,
		notScanned: 'Not scanned',
		partialScan: (ago) => `${ago} (partial)`,
		viewLastScan: 'View last scan',
		viewLastScanDrive: (name) => `View last scan of ${name}`,
		openErrorTitle: (name) => `Couldn’t open the last scan of “${name}”`,
		openError: {
			damaged: 'The saved file was damaged and has been discarded. Scan the drive again.',
			noSavedScan: 'There is no saved scan of this drive anymore. Scan it again.',
			driveGone: 'The drive is no longer connected.',
			alreadyRunning: 'A scan is running. Wait for it to finish or cancel it.'
		},
		free: (size) => `${size} free`,
		usageSummary: (percent, used, total, free) =>
			`${percent} used: ${used} of ${total}, ${free} free`,
		unresponsive: 'Not responding',
		noSpaceData: 'No space information',
		localDisk: 'Local Disk',
		kind: {
			internalSsd: 'Internal SSD',
			internalHdd: 'Hard disk',
			internalUnknown: 'Internal drive',
			externalSsd: 'External SSD',
			externalHdd: 'External hard disk',
			externalUnknown: 'External drive',
			removable: 'Removable',
			network: 'Network drive'
		},
		loadErrorTitle: 'Couldn’t read the drives',
		noDrives: 'The system reported no drives.',
		connected: (name) => `“${name}” was connected`,
		disconnected: (name) => `“${name}” was disconnected`,
		connectedDetail: 'It now appears in the list of drives.',
		disconnectedDetail: 'It no longer appears in the list of drives.'
	},
	scan: {
		scanning: (drive) => `Scanning ${drive}`,
		cancelling: 'Cancelling…',
		cancel: 'Cancel',
		explorePartial: 'Explore partial results',
		progressLabel: 'Scan progress',
		walked: (walked, used) => `${walked} scanned of the ${used} the system reports as used`,
		calculating: 'Calculating…',
		remaining: (time) => `About ${time} left`,
		finishingReads: 'Finishing the reads in progress…',
		reading: 'Reading',
		stats: 'Statistics',
		files: 'Files',
		folders: 'Folders',
		speed: 'Speed',
		time: 'Time',
		largestTitle: 'Largest found so far',
		largestHint: 'Reorders live',
		largestWaiting: 'Looking for the largest folders…',
		notices: 'Notices',
		unreadableTitle: (n, count) =>
			n === 1 ? '1 folder without read permission' : `${count} folders without read permission`,
		unreadableText: {
			macos: 'Their size isn’t counted. They’re usually other users’ folders or system folders.',
			windows: 'Their size isn’t counted. They’re usually system folders or other users’ folders.'
		},
		restrictedTitle: (n, count) =>
			n === 1 ? '1 folder protected by macOS' : `${count} folders protected by macOS`,
		restrictedText: {
			missing:
				'Their size isn’t counted. Many can be read if you give Barrendero Full Disk Access.',
			granted:
				'Their size isn’t counted. System Integrity Protection (SIP) protects them; no permission opens them.'
		},
		showList: 'Show list',
		skipped: {
			macos: {
				title: 'Other volumes are skipped',
				text: '/Volumes and APFS firmlinks aren’t scanned twice.'
			},
			windows: {
				title: 'Links and other drives aren’t followed',
				text: 'Drives mounted in folders, symbolic links and junctions aren’t scanned.'
			}
		},
		unreadableListLabel: 'Folders without read permission',
		unreadableListDescription:
			'Their contents couldn’t be read, so their size isn’t counted in the scan.',
		andMore: (count) => `And ${count} more.`,
		unmountedTitle: (drive) => `“${drive}” was disconnected`,
		unmountedText:
			'The scan can’t be completed because the drive is no longer connected. Reconnect it and scan it again.',
		failedTitle: (drive) => `Couldn’t scan “${drive}”`,
		unreadableRoot: 'The drive’s folder can’t be read.',
		rejected: {
			alreadyRunning: 'A scan is already running.',
			driveGone: 'The drive is no longer connected.',
			driveUnresponsive: 'The drive isn’t responding.',
			drivesUnavailable: 'Couldn’t get the list of drives.'
		},
		announce: {
			stopping: 'Cancelling the scan',
			complete: 'Scan complete',
			stopped: 'Scan stopped',
			failed: 'The scan couldn’t be completed'
		}
	},
	permissions: {
		bannerLabel: 'Permissions',
		bannerTitle: 'Give Barrendero Full Disk Access',
		bannerText:
			'Without it, macOS hides part of ~/Library, Mail and Messages, and the scan falls short of the space in use.',
		reopenText: 'If you’ve already given it, reopen Barrendero for it to take effect.',
		openSettings: 'Open System Settings',
		notNow: 'Not now',
		reopen: 'Reopen Barrendero',
		granted: 'Barrendero now has Full Disk Access',
		settingsFailed: 'Couldn’t open System Settings',
		runAsAdmin: 'Run as administrator',
		relaunchTitle: 'Open Barrendero as administrator?',
		relaunchText:
			'Barrendero will close and open again as administrator to read the restricted folders. The scan in progress will stop, and connected network drives may not appear.',
		relaunchConfirm: 'Open as administrator',
		cancel: 'Cancel',
		relaunchCancelled: 'Administrator permission wasn’t given',
		relaunchFailed: 'Couldn’t open Barrendero as administrator'
	},
	suggest: {
		open: 'Suggestions',
		openWithTotal: (size) => `Suggestions · ${size}`,
		back: 'Back to the explorer',
		title: 'Cleanup suggestions',
		intro: (os) =>
			`Places that tend to pile up junk on ${os}. What is marked “Safe” comes back by itself; “Review” may hold something you want to keep.`,
		osName: { macos: 'macOS', windows: 'Windows' },
		safety: { safe: 'Safe', review: 'Review' },
		groups: {
			dev: 'Development',
			caches: 'Caches',
			system: 'System and apps',
			downloads: 'Downloads'
		},
		loading: 'Looking for suggestions',
		emptyTitle: 'No suggestions in this scan',
		emptyText:
			'The rules found no caches, temporary files or build folders worth deleting. You can keep looking in the explorer.',
		errorTitle: 'The suggestions could not be worked out',
		summary: {
			label: 'Summary of the selection',
			heading: 'Selected',
			count: (selected, all) => `${selected} of ${all} suggestions`,
			freeAfter: (free) => `up to ${free} free after deleting them`,
			freeAfterTrash: (free, trash) =>
				`up to ${free} free after deleting them and emptying the ${trash}`,
			nothing: 'tick the ones you want to delete',
			searching: 'Looking for suggestions…',
			onlySafe: 'Only the safe ones',
			none: 'None',
			review: 'Review and delete…',
			note: 'The suggestions use the latest scan. When you delete, the explorer updates the sizes without scanning again.',
			announce: (total, selected, all) => `Selected: ${total}, ${selected} of ${all} suggestions`
		},
		trash: {
			text: (trash) => `It is already in the ${trash}, but it takes up space until you empty it.`,
			noAccess: (trash, fileManager) =>
				`Barrendero cannot read the ${trash} without “Full Disk Access”. You can empty it from ${fileManager}.`
		},
		confirmTitle: (n, count, size) =>
			n === 1 ? `Delete 1 suggestion · ${size}` : `Delete ${count} suggestions · ${size}`,
		folders: (n, count) => (n === 1 ? '1 folder' : `${count} folders`),
		items: (n, count) => (n === 1 ? '1 item' : `${count} items`),
		resultRest: (n, count) => (n === 1 ? '1 more item' : `${count} more items`),
		excluded: {
			unreadable: (n, count) =>
				n === 1 ? '1 folder without permission' : `${count} folders without permission`,
			protected: (n, count, size) =>
				n === 1 ? `1 protected folder · ${size}` : `${count} protected folders · ${size}`,
			both: (unreadable, protectedText) => `${unreadable} and ${protectedText}`,
			notCounted: (what) => `Not counting ${what}`,
			unreadableOnly: (what) => `Couldn’t be read: ${what}`,
			protectedOnly: (n, count, size) =>
				n === 1
					? `Protected: can’t be deleted · ${size}`
					: `${count} protected folders: can’t be deleted · ${size}`,
			mixed: (what) => `Can’t be suggested: ${what}`,
			notices: 'See the scan notices'
		},
		rules: {
			'xcode-derived-data': {
				title: () => 'Xcode DerivedData',
				text: () => 'Xcode builds it again on the next build.'
			},
			'xcode-device-support': {
				title: () => 'Xcode device support',
				text: () =>
					'Symbols of iOS versions to debug on a device. Xcode downloads them again when you connect one with that version.'
			},
			'xcode-archives': {
				title: () => 'Xcode archives',
				text: () =>
					'Builds archived for the App Store. Keep them if you still debug those versions.'
			},
			'simulator-caches': {
				title: () => 'iOS Simulator caches',
				text: () => 'The Simulator creates them again when it needs them.'
			},
			'npm-cache': {
				title: () => 'npm cache',
				text: () => 'npm downloads the packages again when it needs them.'
			},
			'npm-cache-windows': {
				title: () => 'npm cache',
				text: () => 'npm downloads the packages again when it needs them.'
			},
			'nuget-cache': {
				title: () => 'NuGet cache',
				text: () => 'It is downloaded again when you build.'
			},
			'gradle-cache': {
				title: () => 'Gradle cache',
				text: () => 'Gradle downloads the dependencies again on the next build.'
			},
			'cargo-registry': {
				title: () => 'Cargo registry',
				text: () => 'Cargo downloads the packages again on the next build.'
			},
			'node-modules': {
				title: (n, count) => (n === 1 ? 'node_modules' : `node_modules (${count} folders)`),
				text: (n, days) =>
					days === null
						? 'Reinstalled with npm install.'
						: n === 1
							? `Reinstalled with npm install. Not changed in the last ${days} days.`
							: `Reinstalled with npm install. None changed in the last ${days} days.`
			},
			'rust-target': {
				title: (n, count) => (n === 1 ? 'Rust target' : `Rust target (${count} folders)`),
				text: (n, days) =>
					days === null
						? 'Cargo builds them again when you build.'
						: n === 1
							? `Cargo builds it again when you build. Not changed in the last ${days} days.`
							: `Cargo builds them again when you build. None changed in the last ${days} days.`
			},
			'homebrew-cache': {
				title: () => 'Homebrew cache',
				text: () =>
					'Downloads of what is already installed. Homebrew fetches them again if it needs them.'
			},
			'user-caches': {
				title: () => 'User caches',
				text: () => 'Apps create them again when they need them.'
			},
			'user-logs': {
				title: () => 'User logs',
				text: () => 'App logs; they only help to diagnose past problems.'
			},
			'user-temp': {
				title: () => 'Temporary files',
				text: () => 'Leftovers of installers and apps that have already closed.'
			},
			'windows-update': {
				title: () => 'Windows Update cache',
				text: () =>
					'Updates already downloaded. Windows deletes them by itself once they are no longer needed; if it takes a lot of space, try Settings › System › Storage › Temporary files.'
			}
		}
	},
	explore: {
		kinds: {
			sys: 'System',
			docs: 'Documents',
			cache: 'Caches',
			dev: 'Development',
			media: 'Media',
			apps: 'Apps'
		},
		legend: 'Content types',
		fileLegend: 'File ≥ 1 GB',
		otherFiles: 'Other files',
		file: 'File',
		freeOf: (total) => `free of ${total}`,
		used: 'Used',
		free: 'Free',
		usageSummary: (used, free, total) => `Used ${used}, free ${free} of ${total}`,
		space: 'Drive space',
		partial: 'Partial scan',
		scannedAgo: {
			now: 'Scanned just now',
			minutes: (n) => `Scanned ${n} min ago`,
			hours: (n) => `Scanned ${n} h ago`,
			days: (n) => (n === 1 ? 'Scanned 1 day ago' : `Scanned ${n} days ago`)
		},
		files: (n, count) => (n === 1 ? '1 file' : `${count} files`),
		rescan: 'Rescan',
		notices: {
			access: (n, count) =>
				n === 1 ? '1 folder not accessible' : `${count} folders not accessible`,
			accessLabel: (access) => `${access}. Show scan notices`,
			title: 'Scan notices',
			intro: 'What this scan couldn’t read or doesn’t walk; its size isn’t in the total.',
			restrictedText: {
				missing:
					'Their size isn’t counted. Many can be read if you give Barrendero Full Disk Access and scan again.',
				granted:
					'Their size isn’t counted. If the scan was made without Full Disk Access, rescan to read the ones that can be opened now; the ones SIP protects can’t be opened with any permission.'
			},
			windowsText: {
				notElevated:
					'Their size isn’t counted. They’re usually system folders or other users’ folders. As administrator, the restricted ones can be read if you scan again.',
				elevated:
					'Their size isn’t counted. They’re usually system folders or other users’ folders. If the scan was made without administrator rights, rescan to read the restricted ones.'
			},
			relaunchText:
				'Barrendero will close and open again as administrator. You can open this scan again from Drives and rescan the drive to read the restricted folders. Connected network drives may not appear.'
		},
		map: 'Folder map',
		mapView: { label: 'Map view', icicle: 'Icicle', treemap: 'Treemap' },
		tooltips: { label: 'Details on hover' },
		hint: 'Click: open · right-click: actions · Space: mark',
		share: (percent, kind) => `${percent} of disk · ${kind}`,
		selection: 'Selection',
		panelWidth: 'Panel width',
		block: {
			folder: (name, size) => `${name}, ${size}`,
			file: (name, size) => `File ${name}, ${size}`,
			other: (size) => `Other files, ${size}`,
			unreadable: (name, size) => `${name}, ${size}, without read permission`,
			up: (name, size) => `${name}, ${size}. Go up one level`,
			protectedFolder: (label) => `${label}, protected`,
			protectedFile: (label) => `${label}, protected`,
			markedFolder: (label) => `${label}, marked`,
			markedFile: (label) => `${label}, marked`
		},
		protected: {
			label: 'Protected',
			card: 'Protected: Barrendero can’t delete this'
		},
		showing: (name) => `Showing ${name}`,
		panel: {
			title: (name) => `Inside ${name}`,
			items: (n, count) => (n === 1 ? '1 item' : `${count} items`),
			rest: (count) => `and ${count} more`,
			empty: 'Nothing inside',
			up: (name) => `Up to ${name}`,
			list: (name) => `Contents of ${name}`
		},
		menu: {
			label: (name) => `Actions for ${name}`,
			copyPath: 'Copy path',
			mark: 'Mark for deletion',
			unmark: 'Remove from “To delete”',
			spaceKey: 'Space',
			rescanFolder: 'Rescan this folder'
		},
		cart: {
			title: 'To delete',
			checkbox: (name) => `Mark ${name} for deletion`,
			reasons: {
				protected: 'Protected: can’t be deleted',
				loose: 'Loose files: can’t be marked as a block',
				inside: 'Already inside a marked folder'
			},
			empty:
				'Mark folders or large files (checkbox, right-click or Space) to see how much space you’d get back before deleting anything.',
			review: 'Review and delete…',
			remove: (name) => `Remove ${name}`,
			list: 'Marked for deletion',
			more: (count) => `+${count}`,
			moreLabel: (n, count) => (n === 1 ? 'Show the other one' : `Show the other ${count}`),
			less: 'Show less',
			marked: 'Marked',
			freeAfter: (free) => `→ up to ${free} free after deleting what’s marked`,
			usageSummary: (used, marked, free, total) =>
				`Used ${used}, marked ${marked}, free ${free} of ${total}`,
			announceMarked: (name, total) => `${name} marked for deletion. Total: ${total}`,
			announceUnmarked: (name, total) => `${name} removed from “To delete”. Total: ${total}`
		},
		deletion: {
			title: (n, count, size) =>
				n === 1 ? `Delete 1 item · ${size}` : `Delete ${count} items · ${size}`,
			description: 'Check the list before you confirm.',
			paths: 'Items to delete',
			how: 'How to delete',
			trash: (trash) => `Move to ${trash}`,
			trashHelp: (trash) =>
				`You can undo it. It still takes up space until you empty the ${trash}.`,
			permanent: 'Delete permanently',
			permanentHelp: 'Frees the space right away. Can’t be undone.',
			cancel: 'Cancel',
			deletingTrash: (trash) => `Moving to ${trash}…`,
			deletingPermanent: 'Deleting permanently…',
			deletingHelp: 'You can keep looking at the disk; this closes when it’s done.',
			progress: (done, total, bytes, all) => `Deleting ${done} of ${total}… · ${bytes} of ${all}`,
			progressLabel: 'Deletion progress',
			resultTitle: 'Deleted with problems',
			freed: (size) => `${size} freed.`,
			moved: (size, trash) => `${size} moved to ${trash}.`,
			partialCount: (n, count) =>
				n === 1 ? '1 item was partly deleted' : `${count} items were partly deleted`,
			failedCount: (n, count, toTrash) =>
				n === 1
					? `1 item wasn’t ${toTrash ? 'moved' : 'deleted'}`
					: `${count} items weren’t ${toTrash ? 'moved' : 'deleted'}`,
			and: (parts) => `${parts.join(' and ')}.`,
			deleted: (trash) => (trash ? `Moved to ${trash}.` : 'Deleted permanently.'),
			gone: 'It was no longer on the disk.',
			partial: (freed, remaining) => `Partly deleted: ${freed} freed, ${remaining} left.`,
			failed: (toTrash, reason) =>
				`Not ${toTrash ? 'moved' : 'deleted'}. ${reason}. Still in “To delete”.`,
			more: (count) => `and ${count} more`,
			reasons: {
				noTrash: (trash) => `This drive has no ${trash}, or it doesn’t fit`,
				changed: 'It changed after the scan',
				inUse: 'In use by another app',
				permissionDenied: 'No permission',
				otherVolume: 'Another volume is mounted inside',
				protected: 'It’s protected',
				failed: 'System error'
			},
			status: { deleted: 'Deleted', partial: 'Partly deleted', failed: 'Not deleted' },
			offer: 'Delete permanently…',
			close: 'Close',
			rejectedTitle: 'Nothing was deleted',
			rejected: {
				protected: (name) =>
					`“${name}” is protected: Barrendero won’t delete it. Nothing was touched; your marks are as they were.`,
				noSuchNode: (name) => `“${name}” is no longer in the scan. Nothing was touched.`,
				unreadableName: (name) =>
					`The name of “${name}” couldn’t be read exactly, so Barrendero won’t risk deleting it. Nothing was touched.`,
				scanNotOpen: 'The scan is no longer open. Go back to Drives and scan the drive again.',
				alreadyDeleting: 'Another deletion is running. Wait for it to finish and try again.',
				empty: 'Nothing is marked.',
				failed: 'The deletion stopped because of an unexpected error. Nothing else was touched.'
			},
			goneTitle: 'It’s no longer in the scan',
			goneText: (name) => `“${name}” was removed from “To delete”.`,
			toastTrash: (trash, size) => `Moved to ${trash}: ${size}`,
			toastTrashDetail: (trash) => `It still takes up space until you empty the ${trash}.`,
			toastPermanent: (size) => `Deleted permanently: ${size}`,
			toastPermanentDetail: (free) => `You now have ${free} free.`,
			undo: 'Undo',
			restored: (trash, size) => `Restored from the ${trash}: ${size}`,
			undoFailedTitle: (n, count) =>
				n === 1 ? '1 item wasn’t restored' : `${count} items weren’t restored`,
			undoFailedItem: (name, reason) => `${name}: ${reason}.`,
			undoReasons: {
				occupied: (trash) =>
					`something with that name is already in its place. It’s still in the ${trash}`,
				notInTrash: (trash) => `it’s no longer in the ${trash}`,
				parentGone: (trash) => `its folder no longer exists. It’s still in the ${trash}`,
				inUse: (trash) => `it’s in use. It’s still in the ${trash}`,
				permissionDenied: (trash) => `no permission. It’s still in the ${trash}`,
				failed: (trash) => `system error. It’s still in the ${trash}`
			},
			undoRejectedTitle: 'Couldn’t undo',
			undoRejected: {
				nothingToUndo: (trash) =>
					`This deletion can no longer be undone from here. What was moved is still in the ${trash}.`,
				scanNotOpen: (trash) =>
					`The scan is no longer open. What was moved is still in the ${trash}.`,
				alreadyDeleting: () =>
					'A deletion is already running. Wait for it to finish and try again.',
				failed: (trash) =>
					`It stopped because of an unexpected error. What wasn’t restored is still in the ${trash}.`
			},
			inTrash: (trash) => `In ${trash}`,
			freeAfterTrash: (free, trash) =>
				`→ up to ${free} free after deleting what’s marked and emptying the ${trash}`,
			emptyOpen: (trash) => `Empty ${trash}…`,
			emptyTitle: (trash, drive) => `Empty the ${trash} on ${drive}?`,
			emptyText:
				'Everything in it will be deleted, not just what you moved with Barrendero. This can’t be undone.',
			emptyMoved: 'Moved now with Barrendero',
			emptyAlready: (trash) => `Already in the ${trash}`,
			emptyTotal: 'Will be freed',
			emptyConfirm: (trash) => `Empty ${trash}`,
			emptying: (trash, size) => `Emptying the ${trash}… · ${size}`,
			emptied: (trash, size) => `${trash} emptied: ${size} freed`,
			emptiedDetail: (free) => `You now have ${free} free.`,
			emptyPartialTitle: (trash, size) => `${trash} partly emptied: ${size} freed`,
			emptyPartialLeft: (size, trash) => `${size} is still in the ${trash}.`,
			emptyPartialItem: (name, reason) => `${name}: ${reason}.`,
			emptyPartialMore: (count) => `And ${count} more.`,
			noAccessTitle: (trash, fileManager) => `Empty the ${trash} in ${fileManager}`,
			noAccessText: (trash, fileManager) =>
				`Without Full Disk Access, Barrendero can’t see or empty the ${trash} of this disk. Open it in ${fileManager} and empty it there.`,
			openTrash: (trash) => `Open the ${trash}`,
			emptyRejectedTitle: (trash) => `The ${trash} wasn’t emptied`,
			emptyRejected: {
				notADrive: () => 'The drive is no longer connected. Nothing was touched.',
				noTrash: (trash) => `This drive has no ${trash}. Nothing was touched.`,
				noAccess: (trash) =>
					`Barrendero can’t read the ${trash} of this disk. Nothing was touched.`,
				notATrash: (trash) =>
					`The ${trash} of this drive isn’t a normal folder, so Barrendero won’t risk emptying it. Nothing was touched.`,
				alreadyDeleting: () =>
					'A deletion is already running. Wait for it to finish and try again.',
				failed: (trash) => `The system didn’t empty the ${trash}. Nothing was touched.`
			},
			usageSummary: (used, trash, inTrash, marked, free, total) =>
				`Used ${used}, in ${trash} ${inTrash}, marked ${marked}, free ${free} of ${total}`
		},
		copied: 'Path copied',
		closeNotice: 'Close notice',
		folderRescan: {
			title: (name) => `Rescanning “${name}”`,
			progress: (files, size) => `${files} files · ${size}`,
			progressLabel: 'Scan progress',
			text: 'Only this folder is read again; the rest of the scan stays as it is.',
			cancel: 'Cancel',
			updated: (name) => `Folder updated: “${name}”`,
			beforeAfter: (before, after) => `Before ${before} · now ${after}`,
			gone: (name) => `No longer there: “${name}”`,
			goneText: 'It has been taken out of the scan.',
			unmarked: (n) =>
				n === 1
					? '1 mark inside the folder was removed.'
					: `${n} marks inside the folder were removed.`,
			errors: {
				busy: 'Can’t rescan right now',
				busyText: 'Another operation is running. Try again when it ends.',
				notAFolder: 'No longer a folder',
				notAFolderText: (name) =>
					`Something else is where “${name}” was. Rescan the folder that holds it.`,
				failed: 'Couldn’t rescan the folder'
			}
		},
		drift: {
			title: 'This drive has changed since the scan',
			more: (size) =>
				`${size} more in use than when it was scanned. Rescan the drive to see it up to date.`,
			less: (size) =>
				`${size} less in use than when it was scanned. Rescan the drive to see it up to date.`,
			close: 'Close'
		},
		actionErrors: {
			pathGone: 'It’s no longer on the disk',
			pathGoneText: (name) => `“${name}” was moved or deleted after the scan.`,
			noSuchNode: 'That folder is not in the scan.',
			failed: 'That couldn’t be done'
		},
		loading: 'Loading the scan',
		noneTitle: 'No scan is open',
		noneText: 'Go back to Drives and scan a drive.',
		errorTitle: 'The scan could not be opened',
		treeErrors: {
			scanNotOpen: 'The scan is no longer open.',
			noSuchNode: 'That folder is not in the scan.',
			invalidDepth: 'The requested depth is not valid.',
			invalidFraction: 'The requested minimum block size is not valid.',
			notAFolder: 'Only folders can be opened.',
			invalidLimit: 'The folder’s contents could not be read.'
		}
	},
	settings: {
		title: 'Settings',
		general: 'General',
		language: 'Language',
		languageHint: 'Applies right away to the whole app.',
		languageSystem: (name) => `Same as system (${name})`,
		languageName: { es: 'Español', en: 'English' },
		languageInText: { es: 'Spanish', en: 'English' },
		saveFailedTitle: 'Couldn’t save your choice',
		saveFailedNext: (now, next) =>
			`Barrendero will stay in ${now} until you close it, and will open in ${next} next time.`,
		saveFailedSame: 'It applies now, but Barrendero won’t remember it next time it opens.',
		appearance: 'Appearance',
		appearanceHint: (os) => `“Same as system” follows the light or dark mode of ${os}.`,
		appearanceName: { system: 'Same as system', light: 'Light', dark: 'Dark' }
	},
	ai: {
		section: 'Artificial Intelligence',
		use: 'Use Claude',
		useHint:
			'Sends Claude, through your Claude Code, the names and sizes of the folders you choose; never the contents of your files. Needs Claude Code with a Claude subscription.',
		checking: 'Checking Claude Code…',
		ready: (version, plan) =>
			`Claude Code ${version} · signed in${plan ? ` (${plan.charAt(0).toUpperCase()}${plan.slice(1)})` : ''}`,
		checkAgain: 'Check again',
		model: 'Model',
		modelHint: 'Opus by default. Haiku answers fastest; Fable is the most capable.',
		modelName: { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' },
		notInstalledTitle: 'Claude Code not found',
		notInstalledText: (windows) =>
			windows
				? 'Install it from claude.com/claude-code (installer for Windows) or with npm:'
				: 'Install it from claude.com/claude-code or with npm:',
		installCommand: 'npm install -g @anthropic-ai/claude-code',
		notLoggedInTitle: 'Claude Code isn’t signed in',
		notLoggedInText: (terminal) =>
			`Or its session expired. Open ${terminal}, run this command and sign in with your Claude subscription (type /login if it doesn’t ask):`,
		loginCommand: 'claude',
		unknownTitle: 'Couldn’t check Claude Code',
		unknownText:
			'Claude Code didn’t answer as expected. Check that it works in a terminal and try again.',
		menu: 'What is this?',
		menuBadge: 'AI',
		busy: 'Another query is running',
		title: (name) => `What is “${name}”?`,
		asking: (model, elapsed) => `Asking Claude (${model})… ${elapsed}`,
		askingHint:
			'Claude gets the names and sizes in this folder, never the contents of your files. It may take a minute.',
		askingLabel: 'Asking Claude',
		cancel: 'Cancel',
		meta: (model, ago, date) => `${model} · ${ago} · about the scan of ${date}`,
		metaNow: (model) => `${model} · just now`,
		ago: {
			now: 'just now',
			minutes: (n) => `${n} min ago`,
			hours: (n) => `${n} h ago`,
			days: (n) => (n === 1 ? '1 day ago' : `${n} days ago`)
		},
		stale: (now, before) =>
			`The folder changed since it was asked about: ${now} now, ${before} before. The recommendations may be out of date.`,
		otherLanguage: (language) => `This report is in ${language}.`,
		recommendations: 'To save space',
		none: 'Claude sees nothing to free in this folder.',
		action: {
			delete: 'Delete',
			deleteContents: 'Empty its contents',
			review: 'Review',
			keep: 'Keep',
			move: 'Move to another drive'
		},
		protected: 'Protected',
		goTo: 'Go to this folder in the Explorer',
		dropped: (n) =>
			n === 1
				? '1 recommendation that isn’t in the scan was left out.'
				: `${n} recommendations that aren’t in the scan were left out.`,
		opinion:
			'This is Claude’s opinion: check it before deleting. Barrendero doesn’t mark or delete anything on its own.',
		showSent: 'See what was sent',
		sentHint:
			'This is exactly what Claude got: names, sizes and counts, cut down to the largest folders. No file contents.',
		backToReport: 'Back to the report',
		askAgain: 'Ask again',
		close: 'Close',
		retry: 'Try again',
		openSettings: 'Open Settings',
		cardLine: (ago) => `Claude’s report · ${ago}`,
		usageLimitTitle: 'You’ve reached your subscription’s usage limit',
		usageLimitText: 'Claude Code can’t answer now. Try again when your limit resets.',
		serviceErrorTitle: 'Claude couldn’t answer',
		serviceErrorText: 'Claude Code or the service failed. Try again in a while.',
		badResponseTitle: 'Claude’s answer isn’t valid',
		badResponseText:
			'Claude answered without a report of the expected shape. Try again or choose another model in Settings.',
		timeoutTitle: 'Claude took too long',
		timeoutText: 'The query was stopped. Try again or choose a faster model in Settings.',
		otherTitle: 'Couldn’t ask Claude',
		otherText: 'Try again.',
		drive: {
			section: 'Claude’s suggestions',
			intro:
				'Claude looks for what the rules don’t cover, with your Claude Code. It gets the names and sizes of the drive’s folders and what the rules already suggest, never the contents of your files.',
			analyze: 'Analyze the drive with Claude',
			analyzing: (model, elapsed) => `Analyzing the drive with Claude (${model})… ${elapsed}`,
			analyzingLabel: 'Analyzing the drive with Claude',
			analyzingHint: 'It may take a few minutes. You can keep using the screen meanwhile.',
			meta: (model, ago) => `${model} · ${ago}`,
			again: 'Analyze again with Claude',
			stale: (change, more) =>
				`The drive has changed since Claude’s analysis: ${change} ${more ? 'more' : 'less'} in use. The recommendations may be out of date.`,
			none: 'Claude found nothing else to free.',
			dropped: (rules, gone, rulesText, goneText) => {
				const total = rules + gone;
				const head =
					total === 1 ? '1 recommendation was left out' : `${total} recommendations were left out`;
				if (gone === 0) return `${head}: the rules already suggest ${total === 1 ? 'it' : 'them'}.`;
				if (rules === 0) return `${head}: not in the scan.`;
				return `${head}: ${rulesText} already suggested by the rules and ${goneText} not in the scan.`;
			},
			opinion:
				'This is Claude’s opinion: check it before deleting. Barrendero never selects a Claude suggestion on its own.',
			protected: 'Protected: can’t be deleted',
			includes: (n, count) =>
				n === 1 ? 'Includes 1 Claude suggestion' : `Includes ${count} Claude suggestions`,
			rowLabel: 'Claude suggestion',
			sentTitle: 'What was sent to Claude'
		}
	}
};
