// The unseen level or badge for the Academy's moment card (docs/PERFORMANCE.md, DESIGN.md
// "Game layer"). Deriving XP is about 15 D1 reads, so the frame asks GET /my/learn/xp only on
// arriving at an Academy page (`/my/learn...`), the only place a moment may show.
// Own numbers only; a failure shows nothing. Nothing is kept in localStorage.
import type { XpRail } from '#lib/server/xp.js';

export type XpRailData = XpRail & {
	moment: { level: number | null; badges: string[] };
	/** Celebrations are off for this person: no moment is ever drawn. */
	quiet?: boolean;
};

class XpRailStore {
	rail = $state<XpRailData | null>(null);
	#pending: Promise<void> | null = null;

	/** Ask for the moment now (one request at a time). */
	refresh(): Promise<void> {
		if (this.#pending) return this.#pending;
		this.#pending = fetch('/my/learn/xp', { headers: { accept: 'application/json' } })
			.then(async (r) => {
				if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
				this.rail = (await r.json()) as XpRailData;
			})
			.catch(() => {})
			.finally(() => {
				this.#pending = null;
			});
		return this.#pending;
	}

	/** The moment was shown and stored as seen: never show it again from this answer. */
	seen(): void {
		if (this.rail) this.rail = { ...this.rail, moment: { level: null, badges: [] } };
	}
}

/**
 * The Celebrations switch (DESIGN.md "Game layer", "Moments"): the person's own choice, stored on
 * `xp_seen.quiet`. Off silences the moment cards only; it never removes XP, a level or a badge.
 */
export async function setCelebrations(on: boolean): Promise<boolean> {
	try {
		const r = await fetch('/my/learn/xp', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ quiet: !on })
		});
		if (!r.ok) return false;
		if (!on) xpRailStore.seen();
		if (xpRailStore.rail) xpRailStore.rail = { ...xpRailStore.rail, quiet: !on };
		return true;
	} catch {
		return false;
	}
}

export const xpRailStore = new XpRailStore();

/** They have seen their new level and badges, wherever it was drawn: never shown as new again. */
export async function momentSeen(): Promise<void> {
	try {
		const r = await fetch('/my/learn/xp', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ seen: true })
		});
		if (r.ok) xpRailStore.seen();
	} catch {
		// Not saved: it shows again next time, which is harmless.
	}
}
