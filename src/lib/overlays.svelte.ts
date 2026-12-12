// The overlay queue for every signed-in screen (rules: #lib/overlay-rules.ts, DESIGN.md "One
// overlay at a time"). Toasts and the running tour are read from their own stores; a tour
// invitation and a moment claim a place while they want to show, and draw only when
// `visible` names their kind. Browser state: nothing here runs on the server.
import { untrack } from 'svelte';
import { browser } from '$app/env';
import {
	MOMENT_DELAY_MS,
	MOMENT_FIRST_VISIT_DELAY_MS,
	MOMENT_QUIET_AFTER_DECLINE_MS,
	pickVisible,
	quietAfterDecline,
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
	/** When a "no" was just said (`declined()`): moments hold back until the quiet passes. */
	#declinedAt = $state<number | null>(null);
	#hushTimer: ReturnType<typeof setTimeout> | undefined;

	constructor() {
		if (!browser) return;
		setTimeout(() => (this.#short = true), MOMENT_DELAY_MS);
		setTimeout(() => (this.#long = true), MOMENT_FIRST_VISIT_DELAY_MS);
	}

	/** Has a moment waited long enough since the app opened? */
	get momentReady() {
		return (
			!quietAfterDecline(Date.now(), this.#declinedAt) &&
			(this.firstEver ? this.#long : this.#short)
		);
	}

	/**
	 * The person has just declined something (a cover ask, a swap): no level up or badge straight
	 * after it (overlay-rules.ts `MOMENT_QUIET_AFTER_DECLINE_MS`). Call it from the answer, any page.
	 */
	declined() {
		if (!browser) return;
		this.#declinedAt = Date.now();
		clearTimeout(this.#hushTimer);
		this.#hushTimer = setTimeout(() => (this.#declinedAt = null), MOMENT_QUIET_AFTER_DECLINE_MS);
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
