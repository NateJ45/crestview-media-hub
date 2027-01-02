// The service page's one side panel: what is in it and who opened it (`ServicePanel.svelte` draws
// it). A part of the page hands it a snippet, which stays live, so a panel shows what the page holds
// now. It shares `framePanels` with the frame's own panels: opening chat, to-dos or alerts shuts it.
import type { Snippet } from 'svelte';
import { framePanels } from '#lib/frame-panels.svelte.js';

export interface PanelContent {
	title: string;
	/** One quiet line under the title; a function where it changes while the panel is open. */
	subtitle?: string | (() => string);
	body: Snippet;
}

/** Context: this is inside the side panel, so a `PanelFoot` is drawn at its foot. */
export const IN_PANEL = Symbol('in the side panel');

class ServicePanelState {
	content = $state.raw<PanelContent | null>(null);
	/** The pinned row of what is in it now (`PanelFoot`), and which one put it there: a plain value,
	 *  because state read while a component goes is what it was before (the next step's row is in). */
	foot = $state.raw<{ note: string; row: Snippet } | null>(null);
	footOf: symbol | null = null;
	/** Where focus goes back to. */
	opener: HTMLElement | null = null;
	/** The card (or `data-panel-back` row) the opener was in: a save can take the button away, and
	 *  that is still there. */
	private card: HTMLElement | null = null;
	/** Goes up with every opening, so the panel starts at the top with a fresh body. */
	turn = $state(0);

	get open() {
		return framePanels.open === 'service' && !!this.content;
	}
	show(content: PanelContent) {
		// Opened from inside the panel (a person's "Change"): focus still goes back to the page.
		const at = document.activeElement;
		if (!this.open && at instanceof HTMLElement) {
			// Opened by a single key with nothing in focus: there is nothing to go back to.
			this.opener = at === document.body ? null : at;
			this.card = at.closest<HTMLElement>('article, [data-panel-back]');
		}
		this.content = content;
		this.turn++;
		framePanels.open = 'service';
	}
	giveBack() {
		const to = this.opener?.isConnected ? this.opener : this.card;
		if (to === this.card) to?.setAttribute('tabindex', '-1');
		to?.focus({ preventScroll: true });
	}
	close() {
		if (framePanels.open === 'service') framePanels.open = null;
	}
	/** The page's new data landed after a save had closed the panel. Where it took the opener away
	 *  ("1 needed" is a name now), focus goes to its card, not to the top of the page. */
	settle() {
		if (!this.open && this.card && document.activeElement === document.body) this.giveBack();
	}
}

export const servicePanel = new ServicePanelState();
