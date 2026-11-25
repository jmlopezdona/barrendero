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
		showInFileManager: { macos: 'Show in Finder', windows: 'Show in File Explorer' }
	},
	drives: {
		subtitle: 'Choose a drive to see which folders take up its space',
		footnote:
			'Percentages come from the file system and show up instantly; scanning folders only starts when you click “Scan”.',
		analyze: 'Scan',
		analyzeDrive: (name) => `Scan ${name}`,
		notScanned: 'Not scanned',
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
			macos: 'Their size isn’t counted. They’re usually system caches protected by SIP.',
			windows: 'Their size isn’t counted. They’re usually system folders or other users’ folders.'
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
	results: {
		complete: 'Scan complete',
		partial: 'Partial results',
		completeText: 'The folder explorer is coming in a future version.',
		partialText:
			'The scan stopped before it finished: sizes only count what was scanned. The folder explorer is coming in a future version.',
		summary: 'Scan summary',
		totalSize: 'Total size',
		unreadable: 'Without read permission',
		noneTitle: 'No scan is open',
		noneText: 'Go back to Drives and scan a drive.'
	}
};
