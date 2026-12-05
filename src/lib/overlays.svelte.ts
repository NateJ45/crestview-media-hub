// The overlay queue for every signed-in screen (rules: #lib/overlay-rules.ts, DESIGN.md "One
// overlay at a time"). Toasts and the running tour are read from their own stores; a tour
// invitation and a moment claim a place while they want to show, and draw only when
// `visible` names their kind. Browser state: nothing here runs on the server.
import { untrack } from 'svelte';
import { browser } from '$app/env';
import {
	MOMENT_DELAY_MS,
	MOMENT_FIRST_VISIT_DELAY_MS,
	pickVisible,
	type OverlayKind
} from './overlay-rules.js';
import { toast } from './toast.svelte.js';
import { tourStore } from './tours/store.svelte.js';

class Overlays {
	/** Claims by id, per kind that is claimed (a tour and a toast are read from their stores). */
	#claims = $state<Record<'invite' | 'moment', string[]>>({ invite: [], moment: [] });
	/** No tour or tip recorded for this person yet: the very first visit. */
	firstEver = $state(false);
	/** The context menu is open (`ui/context-menu.svelte.ts` sets it): the rest wait. */
	menu = $state(false);
	#short = $state(!browser);
	#long = $state(!browser);
	#next = 1;

	constructor() {
		if (!browser) return;
		setTimeout(() => (this.#short = true), MOMENT_DELAY_MS);
		setTimeout(() => (this.#long = true), MOMENT_FIRST_VISIT_DELAY_MS);
	}

	/** Has a moment waited long enough since the app opened? */
	get momentReady() {
		return this.firstEver ? this.#long : this.#short;
	}

	/** Ask for a place. Returns the release function (call it when the thing goes). */
	claim(kind: 'invite' | 'moment'): () => void {
		const id = `${kind}-${this.#next++}`;
		// Called from effects: reading the list here must not make the caller depend on it.
		untrack(() => (this.#claims[kind] = [...this.#claims[kind], id]));
		return () => untrack(() => (this.#claims[kind] = this.#claims[kind].filter((c) => c !== id)));
	}

	/** The one kind that may be on screen now. */
	get visible(): OverlayKind | null {
		return pickVisible({
			menu: this.menu,
			toast: toast.items.length > 0,
			tour: !!tourStore.running,
			invite: this.#claims.invite.length > 0,
			moment: this.#claims.moment.length > 0 && this.momentReady
		});
	}
}

export const overlays = new Overlays();
