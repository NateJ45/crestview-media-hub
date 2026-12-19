// The service page's one side panel: what is in it and who opened it (`ServicePanel.svelte` draws
// it). A part of the page hands it a snippet, which stays live, so a panel shows what the page holds
// now. It shares `framePanels` with the frame's own panels: opening chat, to-dos or alerts shuts it.
import type { Snippet } from 'svelte';
import { framePanels } from '#lib/frame-panels.svelte.js';

export interface PanelContent {
	title: string;
	subtitle?: string;
	body: Snippet;
	footer?: Snippet;
}

class ServicePanelState {
	content = $state.raw<PanelContent | null>(null);
	/** Where focus goes back to. */
	opener: HTMLElement | null = null;
	/** Goes up with every opening, so the panel starts at the top with a fresh body. */
	turn = $state(0);

	get open() {
		return framePanels.open === 'service' && !!this.content;
	}
	show(content: PanelContent) {
		// Opened from inside the panel (a person's "Change"): focus still goes back to the page.
		const at = document.activeElement;
		if (!this.open && at instanceof HTMLElement && at !== document.body) this.opener = at;
		this.content = content;
		this.turn++;
		framePanels.open = 'service';
	}
	close() {
		if (framePanels.open === 'service') framePanels.open = null;
	}
}

export const servicePanel = new ServicePanelState();
