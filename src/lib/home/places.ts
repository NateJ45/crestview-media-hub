// Module 12, Go to: home is the front door to the whole hub (Nathan, 2026-12-06). One tile per
// place the person's own menu holds, so the home never needs a second definition of what
// exists: the tiles are the sidebar's items (`focusNav`), minus home itself and the foot
// utilities, plus the leaders' area for someone who has one. Capabilities, the shelf
// (`SHELVED_NAV`) and team focus are all decided upstream; nothing here adds a page. Pure.
import { navBlurb, type NavItem } from '#lib/team.js';
import type { ModuleDef } from './types.js';

export const places: ModuleDef = {
	id: 'places',
	build({ data }) {
		// A live run keeps home to the service; any other day the tiles are always there.
		return data.live ? null : { kind: 'places' };
	}
};

export interface HomePlace {
	href: string;
	label: string;
	/** One plain line on what is there (`NAV_BLURBS`). */
	blurb: string;
	/** A neutral count beside the name (unread chat), never a zero. */
	count: number;
	/** What the count is, for a screen reader ("unread"). */
	countWord: string;
}

const HOME = '/my';
const CHAT = '/my/chat';

/**
 * The tiles, in the menu's own order. `leaders` is the leaders' landing page for someone who
 * has one (it leads the grid: it is where their work is), else null.
 */
export function placesFrom(
	sections: readonly { items: readonly NavItem[] }[],
	opts: { leaders?: { href: string; label: string } | null; chatUnread?: number } = {}
): HomePlace[] {
	const seen = new Set<string>([HOME]);
	const out: HomePlace[] = [];
	const add = (href: string, label: string, blurb: string | undefined, count = 0, word = '') => {
		if (seen.has(href)) return;
		seen.add(href);
		out.push({ href, label, blurb: blurb ?? '', count, countWord: word });
	};
	if (opts.leaders)
		add(opts.leaders.href, opts.leaders.label, navBlurb({ href: '/admin' }) ?? undefined);
	for (const s of sections) {
		for (const i of s.items) {
			if (i.foot) continue;
			const unread = i.href === CHAT ? Math.max(0, Math.floor(opts.chatUnread ?? 0)) : 0;
			add(i.href, i.label, navBlurb(i), unread, unread ? 'unread' : '');
		}
	}
	return out;
}
