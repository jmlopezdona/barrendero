// Whether Settings is open (add-language-setting, D1). One dialog for the whole app, mounted in
// `routes/+layout.svelte`: the headers' gear and «Ajustes…» of the macOS app menu open it the
// same way, and opening it again while it is open does nothing.

let open = $state(false);

export const settingsDialog = {
	get open(): boolean {
		return open;
	},
	show(): void {
		open = true;
	},
	close(): void {
		open = false;
	}
};
