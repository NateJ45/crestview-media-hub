// What the palette and the results page draw: the server's groups, with the destinations and
// actions the browser matched instantly merged in; or, with no signal, the local list alone.
// Pure (view.spec.ts).
import { liveJobNames } from '#lib/job-names.js';
import { sem } from '#lib/semantics.js';
import type { Hit, HitGroup, UnitKind } from './kinds.js';
import type { Group } from './palette.js';
import { queryWords } from './rank.js';
import type { PaletteRun, SearchResult } from './types.js';

export interface ViewHit extends Hit {
	/** An action done in the browser (appearance, text size). */
	run?: PaletteRun;
	/** The small line under the title for rows from the local list. */
	where?: string;
}

export interface ViewGroup {
	kind: UnitKind | 'wrong';
	label: string;
	count: number;
	hits: ViewHit[];
}

export const groupLabel = (kind: UnitKind | 'wrong') => sem(`find-${kind}`).label;

/** The kinds the browser matches itself: they show at once, before the server answers. */
const LOCAL: readonly string[] = ['action', 'screen'];

export function fromLocal(r: SearchResult): ViewHit {
	return {
		uid: '',
		ref: r.key,
		kind: r.kind as UnitKind,
		title: r.heading ?? r.title,
		heading: '',
		href: r.href,
		snippet: { text: r.snippet, marks: r.marks },
		titleMarks: [],
		room: '',
		jobs: [],
		status: '',
		date: r.date ?? '',
		page: null,
		note: '',
		score: r.score,
		run: r.run,
		where: r.where
	};
}

const localGroup = (g: Group): ViewGroup => ({
	kind: g.kind as UnitKind,
	label: groupLabel(g.kind as UnitKind),
	count: g.hits.length,
	hits: g.hits.slice(0, 5).map(fromLocal)
});

/** Does this row's title, with the line that says what or where it is, hold every word typed? */
const named = (h: ViewHit, query: string) => {
	const words = queryWords(`${h.title} ${h.where || h.note}`);
	return queryWords(query).every((q) => words.some((w) => w.startsWith(q)));
};

/** A link without its #part: two rows going to the same page and place are one thing. */
const samePlace = (href: string) => href.replace(/#.*$/, '').replace(/\/$/, '');

/**
 * A "Pages" row that another group already shows (the same page as an action, a gear item as
 * Gear) is left out, so nothing is listed twice (flow audit 2026-12-11). Only the Pages group
 * gives way: the other group says more about what the thing is.
 */
export function withoutRepeats(groups: ViewGroup[]): ViewGroup[] {
	const elsewhere = new Set(
		groups.filter((g) => g.kind !== 'screen').flatMap((g) => g.hits.map((h) => samePlace(h.href)))
	);
	return groups
		.map((g) => {
			if (g.kind !== 'screen') return g;
			const hits = g.hits.filter((h) => !elsewhere.has(samePlace(h.href)));
			return hits.length === g.hits.length
				? g
				: { ...g, hits, count: Math.max(0, g.count - (g.hits.length - hits.length)) };
		})
		.filter((g) => g.hits.length);
}

export function viewGroups(server: HitGroup[] | null, local: Group[], query: string): ViewGroup[] {
	return withoutRepeats(mergedGroups(server, local, query));
}

function mergedGroups(server: HitGroup[] | null, local: Group[], query: string): ViewGroup[] {
	// No server answer: everything the saved list has.
	if (!server) return local.map(localGroup);
	const out: ViewGroup[] = server
		.filter((g) => !LOCAL.includes(g.kind))
		.map((g) => ({ ...g, label: groupLabel(g.kind) }));
	const quick = local.filter((g) => LOCAL.includes(g.kind)).map(localGroup);
	// Screens only the index knows (found by their description) join the local ones.
	for (const g of server.filter((x) => LOCAL.includes(x.kind))) {
		let into = quick.find((q) => q.kind === g.kind);
		if (!into) {
			into = { kind: g.kind, label: groupLabel(g.kind), count: 0, hits: [] };
			quick.push(into);
		}
		for (const h of g.hits)
			if (into.hits.length < 5 && !into.hits.some((x) => x.href === h.href)) into.hits.push(h);
		into.count = Math.max(into.count, into.hits.length);
	}
	// Someone typing the name of a place, a job ("camera job") or an action wants it first, unless
	// something is wrong.
	const wrong = out.some((g) => g.kind === 'wrong');
	const first = quick.filter((g) => !wrong && g.hits[0] && named(g.hits[0], query));
	return [...first, ...out, ...quick.filter((g) => !first.includes(g))].filter(
		(g) => g.hits.length
	);
}

/** The words shown for a job key on a chip. */
export const JOB_LABEL: Record<string, string> = liveJobNames({
	sound: 'Sound',
	pp: 'ProPresenter',
	cam: 'Camera',
	stream: 'Stream',
	photo: 'Photo',
	video: 'Video'
});

export const STATUS_LABEL: Record<string, string> = {
	current: 'Current',
	superseded: 'Superseded',
	historical: 'Historical'
};
