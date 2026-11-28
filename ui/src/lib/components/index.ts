// Base components of the design system (add-base-components). Presentational only: no IPC and
// no domain state; they receive already formatted text and report actions through callbacks.
export { default as AiRecommendation } from './AiRecommendation.svelte';
export { default as Icon } from './Icon.svelte';
export { default as Button } from './Button.svelte';
export { default as IconButton } from './IconButton.svelte';
export { default as Checkbox } from './Checkbox.svelte';
export { default as RadioGroup } from './RadioGroup.svelte';
export { default as Badge } from './Badge.svelte';
export { default as Chip } from './Chip.svelte';
export { default as UsageBar } from './UsageBar.svelte';
export { default as ProgressBar } from './ProgressBar.svelte';
export { usageSegments, WARNING_THRESHOLD } from './usage.ts';
export { default as Card } from './Card.svelte';
export { default as Banner } from './Banner.svelte';
export { default as StatTile } from './StatTile.svelte';
export { default as Breadcrumbs } from './Breadcrumbs.svelte';
export { default as Toast } from './Toast.svelte';
export { default as Dialog } from './Dialog.svelte';
// Screen components (add-drive-listing).
export { default as DriveCard } from './DriveCard.svelte';
export { default as Skeleton } from './Skeleton.svelte';
// Analizando components (add-scan-progress).
export { default as PathBox } from './PathBox.svelte';
export { default as SizeRow } from './SizeRow.svelte';
export { default as Notice } from './Notice.svelte';
// Explorer components (add-icicle-explorer).
export { default as Legend } from './Legend.svelte';
export { default as Tooltip } from './Tooltip.svelte';
export { placeTooltip } from './tooltip.ts';
// Explorer panel and menu (add-folder-panel).
export { default as FolderRow } from './FolderRow.svelte';
export { default as ContextMenu } from './ContextMenu.svelte';
export { placeMenu, nextEnabled, type MenuItem } from './menu.ts';
// Deletion cart (add-deletion-cart).
export { default as CartBar } from './CartBar.svelte';
export { fitCount } from './cart-bar.ts';
// Deletion dialog (add-deletion-dialog).
export { default as DeletePathList } from './DeletePathList.svelte';
export { default as DeleteResult } from './DeleteResult.svelte';
// Unreadable folders by reason, on Analizando and in the Explorer (add-explorer-scan-notices).
export { default as UnreadableList } from './UnreadableList.svelte';
// Resizable divider between two zones (add-resizable-panel).
export { default as Splitter } from './Splitter.svelte';
// Cleanup suggestions screen (add-suggestions-screen).
export { default as SuggestionCard } from './SuggestionCard.svelte';
export { default as SelectionSummary } from './SelectionSummary.svelte';
// Icicle / Treemap selector of the Explorer (add-treemap-view).
export { default as ViewToggle } from './ViewToggle.svelte';
