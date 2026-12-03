// The game layer's ring and moment for the team frame (docs/PERFORMANCE.md, DESIGN.md
// "Game layer"). The team layout used to derive the whole XP profile on every page and every
// navigation (about 15 D1 reads); now the frame asks GET /my/learn/xp once the page is drawn,
// and again only when it may have changed:
// - on entering or leaving an Academy page (`/my/learn...`), where most XP is earned,
// - otherwise at most once every REFRESH_MS, so XP earned elsewhere (a shoot, a sign-off)
//   still gets its moment on a later page.
// Own numbers only; a failure leaves the plain avatar. Nothing is kept in localStorage.
import type { XpRail } from '#lib/server/xp.js';

export type XpRailData = XpRail & {
	moment: { level: number | null; badges: string[] };
	/** Celebrations are off for this person: no moment is ever drawn. */
	quiet?: boolean;
};

export const REFRESH_MS = 3 * 60_000;

const isAcademy = (path: string | null | undefined) => !!path && path.startsWith('/my/learn');

/** Should a navigation from `from` to `to`, `age` ms after the last answer, ask again? */
export function wantsRefresh(
	from: string | null | undefined,
	to: string | null | undefined,
	age: number
): boolean {
	return isAcademy(from) || isAcademy(to) || age >= REFRESH_MS;
}

class XpRailStore {
	rail = $state<XpRailData | null>(null);
	#at = 0;
	#pending: Promise<void> | null = null;

	/** Ask for the ring and moment now (one request at a time). */
	refresh(): Promise<void> {
		if (this.#pending) return this.#pending;
		this.#pending = fetch('/my/learn/xp', { headers: { accept: 'application/json' } })
			.then(async (r) => {
				if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
				this.rail = (await r.json()) as XpRailData;
				this.#at = Date.now();
			})
			.catch(() => {})
			.finally(() => {
				this.#pending = null;
			});
		return this.#pending;
	}

	/** After a navigation: ask again only when XP may have moved (`wantsRefresh`). */
	navigated(from: string | null | undefined, to: string | null | undefined): void {
		if (!this.#at || wantsRefresh(from, to, Date.now() - this.#at)) void this.refresh();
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
