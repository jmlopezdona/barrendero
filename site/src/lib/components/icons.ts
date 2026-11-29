import Bot from '@lucide/svelte/icons/bot';
import Gauge from '@lucide/svelte/icons/gauge';
import Languages from '@lucide/svelte/icons/languages';
import Lock from '@lucide/svelte/icons/lock';
import Map from '@lucide/svelte/icons/map';
import Save from '@lucide/svelte/icons/save';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Trash from '@lucide/svelte/icons/trash';
import type { Component } from 'svelte';

/** Lucide icons of the feature list, by the name the dictionaries give (D3). */
export const FEATURE_ICONS: Record<string, Component<{ size?: number; strokeWidth?: number }>> = {
	map: Map,
	gauge: Gauge,
	trash: Trash,
	lock: Lock,
	sparkles: Sparkles,
	save: Save,
	bot: Bot,
	languages: Languages
};
