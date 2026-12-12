// The Creative workspace's home (docs/CREATIVE-SPLIT-PLAN.md step 3, decision 9): under the lead
// (the next Photo or Video Sunday), one card of calm rows: shoots to claim, this week's posts,
// videos waiting for review, the kit you hold and the field card for your Sunday. A row with
// nothing to say is left out; someone with no Sundays leads with Social and Shoots, which then
// always show as the two doors. Counts only, never who made anything. Pure.
import { slotTeam } from '#lib/rota-teams.js';
import { shortDate } from '#lib/team.js';
import type { MySundaysData } from '#lib/server/team-sundays.js';
import type { ModuleDef } from './types.js';

export interface CreativeFacts {
	/** Open shoots still to come, with a spot left, that the person does not hold. */
	shoots: number;
	/** Posts on this week's desk (main account) not yet posted. */
	posts: number;
	/** Videos whose newest version waits for a leader's answer. */
	reviews: number;
	/** Names of the kit the person has out. */
	kit: string[];
	/** Media requests a leader gave this person that are not finished ("Given to me"). */
	given: number;
	/** Shoots a leader asked this person to take a spot on, not answered yet. */
	asks: number;
	/** The Photo and Video jobs on the next Sunday, for its field cards. */
	cards: ('photo' | 'video')[];
	/** The next Sunday those cards are for (yyyy-MM-dd), or ''. */
	date: string;
	may: { shoots: boolean; social: boolean };
}

export interface CreativeRow {
	key: string;
	sem: 'shoots' | 'social' | 'gear' | 'requests';
	title: string;
	meta: string;
	href: string;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function creativeRows(f: CreativeFacts, sundays: boolean): CreativeRow[] {
	const shoots: CreativeRow | null =
		f.may.shoots && (f.shoots || !sundays)
			? {
					key: 'shoots',
					sem: 'shoots',
					title: f.shoots ? count(f.shoots, 'shoot to claim', 'shoots to claim') : 'Shoots',
					meta: f.shoots ? 'Pick up a spot' : 'Photo and video jobs to pick up',
					href: '/my/shoots'
				}
			: null;
	const posts: CreativeRow | null =
		f.may.social && (f.posts || !sundays)
			? {
					key: 'posts',
					sem: 'social',
					title: f.posts ? count(f.posts, 'post due this week', 'posts due this week') : 'Social',
					meta: "This week's posts",
					href: '/my/social'
				}
			: null;
	const reviews: CreativeRow | null =
		f.may.social && f.reviews
			? {
					key: 'reviews',
					sem: 'social',
					title: count(f.reviews, 'video waiting for review', 'videos waiting for review'),
					meta: 'Watch and leave a note',
					href: '/my/social/reviews'
				}
			: null;
	const kit: CreativeRow | null = f.kit.length
		? {
				key: 'kit',
				sem: 'gear',
				title: count(f.kit.length, 'kit item with you', 'kit items with you'),
				meta: f.kit.slice(0, 3).join(', '),
				href: '/my/gear'
			}
		: null;
	const cards: CreativeRow[] = f.cards.map((job) => ({
		key: `card-${job}`,
		sem: 'shoots',
		title: `${job === 'photo' ? 'Photo' : 'Video'} field card`,
		meta: f.date ? `For ${shortDate(f.date)}` : 'For Sunday',
		href: `/my/shoots/card/${job}`
	}));
	// Things that wait on the person (a leader asked, a leader gave) come first, whatever else shows.
	const asks: CreativeRow | null = f.asks
		? {
				key: 'asks',
				sem: 'shoots',
				title: count(f.asks, 'shoot ask to answer', 'shoot asks to answer'),
				meta: 'A leader asked you to take a spot',
				href: '/my/shoots'
			}
		: null;
	const given: CreativeRow | null = f.given
		? {
				key: 'given',
				sem: 'requests',
				title: count(f.given, 'request given to you', 'requests given to you'),
				meta: 'Under Given to me',
				href: '/my/requests#given'
			}
		: null;
	const list = sundays
		? [asks, given, shoots, posts, reviews, kit, ...cards]
		: [asks, given, posts, shoots, reviews, kit];
	return list.filter((r): r is CreativeRow => !!r);
}

/**
 * The Creative workspace's Sundays: only rows with a Photo or Video job of the person's own, so the
 * lead is the next one of those. The row's other jobs stay on it (one answer covers the row).
 */
export function creativeOnly(d: MySundaysData): MySundaysData {
	const mine = [...(d.next ? [d.next] : []), ...d.upcoming].filter((c) =>
		c.jobs.some((j) => slotTeam(j.slot) === 'creative')
	);
	const next = mine.find((c) => !c.away) ?? null;
	return {
		...d,
		next,
		ready: next && next.id === d.next?.id ? d.ready : null,
		upcoming: mine.filter((c) => c !== next),
		handedBack: d.handedBack?.filter((h) => slotTeam(h.slot) === 'creative')
	};
}

export const creative: ModuleDef = {
	id: 'creative',
	build({ person, data }) {
		if (person.workspace !== 'creative' || data.live || !data.creative) return null;
		const rows = creativeRows(data.creative, !!data.next);
		return rows.length ? { kind: 'creative', rows } : null;
	}
};
