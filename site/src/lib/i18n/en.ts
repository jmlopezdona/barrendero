import type { Messages } from './es.ts';

/**
 * English texts of the public website (add-public-site, D3): same keys as es.ts. Direct
 * imperative, sentence case, “…” quotes and typographic apostrophes (docs/04-diseno-ui.md §2.9).
 */
export const en: Messages = {
	lang: 'en',
	locale: 'en_US',
	meta: {
		title: 'Barrendero · See what fills each drive and clean it up without fear',
		description:
			'A free and open source desktop app for macOS and Windows 11 that shows which folders fill each drive, as a treemap or an icicle, and lets you delete them safely.',
		ogAlt: 'Barrendero’s Explorer showing the drive as a treemap of folders colored by type'
	},
	nav: {
		skip: 'Skip to content',
		home: 'Barrendero, home',
		label: 'Sections',
		features: 'Features',
		install: 'Install',
		privacy: 'Privacy',
		github: 'GitHub',
		githubLabel: 'Barrendero’s code on GitHub',
		language: 'Language',
		otherLanguage: 'Leer en español',
		themeToLight: 'Switch to the light theme',
		themeToDark: 'Switch to the dark theme'
	},
	hero: {
		eyebrow: 'Free and open source · macOS and Windows 11',
		title: 'See what fills each drive and clean it up without fear.',
		lead: 'Barrendero scans a drive in seconds and shows you which folders eat up the space. Mark what you don’t need, see how much you’d free and delete it right from the view, without scanning the drive again.',
		coffee: 'It’s free. If you find it useful, buy me a coffee'
	},
	downloads: {
		label: 'Downloads',
		macos: 'Download for macOS',
		windows: 'Download for Windows',
		soonMacos: 'macOS · Coming soon',
		soonWindows: 'Windows · Coming soon',
		unavailable: 'Not available yet',
		version: 'Version {version}',
		beta: 'beta',
		macosNote: 'macOS 13 or later · Apple silicon and Intel',
		windowsNote: 'Windows 11 · x64',
		allReleases: 'All releases',
		betaNote: 'It’s a beta: it works, but there are checks left before 1.0.'
	},
	shots: {
		explorer:
			'Barrendero’s Explorer: the drive as a treemap of folders colored by type, with the list of what’s inside and the “To delete” bar.',
		icicle:
			'The same drive as an icicle: each row is a level of folders and each block is as wide as the space it takes.',
		delete:
			'The “Review and delete…” dialog with the full paths of the marked folders and the Trash chosen.',
		suggestions:
			'The Suggestions screen with the caches and temporary files found, grouped, and how much you’d free.',
		ai: 'Claude’s “What is this?” report on a folder: what it holds and whether it can be deleted.',
		drives: 'The Drives screen on Windows 11 with the used and free space of each drive.'
	},
	features: {
		kicker: 'Features',
		title: 'Everything you need to get space back',
		items: [
			{
				icon: 'map',
				title: 'Treemap and icicle',
				text: 'The drive as a map of folders colored by type: system, documents, caches, development, media and apps.'
			},
			{
				icon: 'gauge',
				title: 'Fast scan',
				text: 'Walks the drive in parallel, with real progress and the largest folders live, without counting hard links twice or crossing volumes.'
			},
			{
				icon: 'trash',
				title: 'Safe deletion',
				text: 'Mark, review and confirm. To the Trash by default, with Undo.'
			},
			{
				icon: 'lock',
				title: 'Protected folders',
				text: 'System folders and your home folder can’t be deleted, and the app checks again before every deletion.'
			},
			{
				icon: 'sparkles',
				title: 'Cleanup suggestions',
				text: 'Fixed rules for what tends to pile up: DerivedData, node_modules, caches and temporary files.'
			},
			{
				icon: 'save',
				title: 'Saved scans',
				text: 'The last scan of each drive opens instantly, and you can rescan just one folder.'
			},
			{
				icon: 'bot',
				title: 'Optional AI',
				text: '“What is this?” explains a folder with your own Claude Code. Only if you turn it on.'
			},
			{
				icon: 'languages',
				title: 'Your language, your theme',
				text: 'English and Spanish, light or dark theme, and everything works with the keyboard too.'
			}
		]
	},
	explorer: {
		kicker: 'Explorer',
		title: 'The whole drive at a glance',
		text: 'Each block is a folder and its size is the space it takes. Switch between treemap and icicle whenever you like: your selection and what you marked stay. Next to it, the list of what’s inside, sorted by size.',
		points: [
			'Colored by type of content',
			'Files of 1 GB or more get their own block',
			'Keyboard, screen reader and a tooltip on every folder'
		]
	},
	deletion: {
		kicker: 'Safe deletion',
		title: 'Delete knowing what you delete',
		text: 'Mark folders with the checkbox, the menu or the space bar. The “To delete” bar adds up what you marked and the drive bar tells you how much will be free. “Review and delete…” shows you the full paths before you confirm.',
		points: [
			'To the Trash by default, with Undo',
			'Permanent deletion is always an explicit choice',
			'Sizes update instantly, without scanning again'
		]
	},
	warning: {
		title: 'Barrendero deletes files from your drive',
		text: 'That’s why it does so carefully: by default it moves them to the Trash, with Undo; it asks for confirmation before every deletion and protects system folders and your home folder. Even so, permanent deletion can’t be undone and the app comes with no warranty. Check what you mark.'
	},
	suggestions: {
		kicker: 'Suggestions',
		title: 'What you usually don’t need, already found',
		text: 'Fixed rules find development caches, node_modules with its package.json next to it, DerivedData, logs and temporary files. Each suggestion says whether it’s safe or worth a review, and what it left out because it was protected or not accessible.',
		points: [
			'Safe: it comes back on its own',
			'Review: take a look before deleting',
			'Deleted with the usual confirmation'
		]
	},
	ai: {
		kicker: 'Optional AI',
		title: 'Ask Claude what a folder is',
		text: 'With AI turned on in Settings, “What is this?” explains a folder and “Analyze the drive with Claude” looks for what the rules don’t cover. It uses your own {claude} with your subscription: Barrendero never asks for a token.',
		claude: 'Claude Code',
		points: [
			'Off by default',
			'Sends folder names and sizes, never the contents of your files',
			'Never marks or deletes anything: Claude’s suggestions are never preselected'
		]
	},
	platforms: {
		kicker: 'macOS and Windows 11',
		title: 'The same on your Mac and your PC',
		text: 'One app that behaves the same on both systems: the Trash or the Recycle Bin, Show in Finder or Show in File Explorer, and each one’s shortcuts.'
	},
	install: {
		kicker: 'Install',
		title: 'Install it in a minute',
		intro:
			'The installers aren’t signed yet, so your system warns you the first time. That’s expected; here’s how to open it:',
		macos: {
			title: 'macOS 13 or later',
			subtitle: 'Apple silicon or Intel',
			steps: [
				'Open the .dmg and drag Barrendero to Applications.',
				'When you open the app, macOS says it can’t check it for malicious software: click OK.',
				'Go to System Settings › Privacy & Security and, at the bottom, click “Open Anyway” next to “Barrendero was blocked”.'
			],
			note: 'To scan the whole drive, grant Full Disk Access when the app asks for it.'
		},
		windows: {
			title: 'Windows 11',
			subtitle: 'x64',
			steps: [
				'Run the .exe installer: it installs just for your user, without asking for administrator rights.',
				'If SmartScreen says “Windows protected your PC”, click “More info” and then “Run anyway”.'
			],
			note: 'To read system folders, Barrendero offers to “Run as administrator”.'
		},
		checksums: {
			title: 'Check your download',
			text: 'Every release comes with its SHA-256 checksums. On macOS:',
			windows: 'In PowerShell, and compare it with the line in SHA256SUMS-windows.txt:',
			macosCommand: 'shasum -a 256 -c SHA256SUMS-macos.txt',
			windowsCommand: 'Get-FileHash <file>'
		},
		updates: 'The app doesn’t update itself: for a new version, install the new installer over it.'
	},
	privacy: {
		kicker: 'Privacy',
		title: 'Your drive stays on your computer',
		items: [
			{
				title: 'No telemetry, no accounts',
				text: 'Barrendero doesn’t send anything anywhere. Scans are saved only on your computer.'
			},
			{
				title: 'AI only if you turn it on',
				text: 'And then it only sends folder names and sizes to Claude, through your Claude Code.'
			},
			{
				title: 'This site doesn’t track you either',
				text: 'No analytics, no cookies and no requests to other sites. It only remembers in your browser the language you choose.'
			}
		]
	},
	closing: {
		title: 'Free, open and made with care',
		coffeeTitle: 'Found it useful?',
		coffeeText:
			'Barrendero is free and I make it in my spare time. If it saved you some space (or some time), you can buy me a coffee: it’s appreciated, though it doesn’t commit me to support or new features.',
		coffeeButton: 'Buy me a coffee',
		text: 'Barrendero is free software: the code is on GitHub, every change passes its tests on macOS and on Windows 11, and you can see exactly what it does with your files.'
	},
	footer: {
		tagline: 'See what fills each drive and clean it up without fear.',
		license: 'Free software under the GPL-3.0 license, with no warranty.',
		linksLabel: 'Project links',
		code: 'Code',
		issues: 'Bugs and ideas',
		licenseLink: 'GPL-3.0 license',
		security: 'Security',
		notices: 'Third-party notices',
		coffee: 'Buy me a coffee',
		credits:
			'Credits: Inter and JetBrains Mono typefaces (SIL Open Font License 1.1) and Lucide icons (ISC license).',
		copyright: '© 2026 Jose Manuel Lopez Doña'
	},
	notFound: {
		title: 'This page doesn’t exist',
		text: 'The link may be wrong or the page may have moved.',
		back: 'Back to home'
	}
};
