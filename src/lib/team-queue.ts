// Needs you across teams (flow audit 2026-12-11, package 5). Two pure pieces:
// - `worshipQueue`: the Worship workspace's own Needs you (band services still short, people who
//   can't make it, offers and swaps to answer, new band sign-ups), in the same row shape as the
//   Leaders desks' queue, so `NeedsYou` draws it unchanged.
// - `mergeDesks`: the "All teams" view for someone who leads two or more teams. Each row wears the
//   team (or teams) it came from, a row both desks carry (a request, a prep need, a chat report:
//   QUEUE_DESK null) is shown once, and a row from a desk other than the page's opens that desk's
//   page (its own link) instead of a decision here: the decision needs that desk's data.
import {
	FRESH_ENQUIRY_DAYS,
	PEOPLE_WAITING,
	QUEUE_TEAM_LABELS,
	agoWords,
	rankWaiting,
	shortAge,
	type QueueItem,
	type QueueTeam
} from './admin-queue.js';

export interface WorshipQueueInput {
	/** The next service day (yyyy-MM-dd): a dated row up to it is This Sunday's, later waits. */
	nextDate: string | null;
	/** Band services still short (`bandForQueue`), with the day already in words. */
	short: { date: string; day: string; label: string; needs: string[]; words: string[] }[];
	/** People who can't make a band Sunday (`leaderInbox`): first names. */
	declines: { date: string; day: string; first: string; position: string }[];
	offers: { date: string; day: string; first: string; position: string }[];
	swaps: { id: number; day: string; first: string; withFirst: string; withDay: string }[];
	/** New band sign-ups nobody has answered (`bandEnquiries`, status new). */
	signups: { id: string; name: string; job: string; when: string }[];
	now?: number;
}

/** A band seat is filled on its own service; with no one date, in Many weeks. */
const seatHref = (date: string) => `/my/schedule/${date}?tab=people`;
const SWAPS_HREF = '/worship-team/band';
const SIGNUPS_HREF = '/admin/worship/band/enquiries';

/** The Worship workspace's Needs you, most urgent first, people waiting before checks. */
export function worshipQueue(q: WorshipQueueInput): QueueItem[] {
	const now = q.now ?? Date.now();
	const when = (date: string) =>
		q.nextDate && date <= q.nextDate ? ('sunday' as const) : ('later' as const);
	const out: QueueItem[] = [];
	for (const d of q.declines) {
		out.push({
			key: 'band-cant',
			id: `band-cant:${d.date}:${d.first}:${d.position}`,
			kind: 'Cover',
			when: when(d.date),
			waiting: true,
			decide: null,
			date: d.date,
			title: `${d.first} can't make ${d.day}`,
			detail: `${d.position}. Their seat counts as open until someone takes it.`,
			href: seatHref(d.date),
			icon: 'user'
		});
	}
	for (const o of q.offers) {
		out.push({
			key: 'band-offers',
			id: `band-offers:${o.date}:${o.first}:${o.position}`,
			kind: 'Offer',
			when: when(o.date),
			waiting: true,
			decide: null,
			date: o.date,
			title: `${o.first} offered to play ${o.day}`,
			detail: `${o.position}, an open seat. Say yes on the service.`,
			href: seatHref(o.date),
			icon: 'plus'
		});
	}
	for (const w of q.swaps) {
		out.push({
			key: 'band-swaps',
			id: `band-swaps:${w.id}`,
			ref: String(w.id),
			kind: 'Swap',
			when: 'sunday',
			waiting: true,
			decide: null,
			title: `${w.first} and ${w.withFirst} want to swap`,
			detail: `${w.day} for ${w.withDay}.`,
			href: SWAPS_HREF,
			icon: 'route'
		});
	}
	for (const e of q.signups) {
		const age = agoWords(e.when, now);
		const t = Date.parse(e.when);
		out.push({
			key: 'band-signups',
			id: `band-signups:${e.id}`,
			ref: e.id,
			kind: 'Enquiry',
			// A new sign-up sits in the top group for its first days, as on the Leaders desks.
			when: Number.isFinite(t) && now - t < FRESH_ENQUIRY_DAYS * 86_400_000 ? 'today' : 'later',
			waiting: true,
			decide: null,
			ago: shortAge(e.when, now),
			title: `${e.name} asked to join the band`,
			detail: [e.job, age ? age.charAt(0).toUpperCase() + age.slice(1) : '']
				.filter(Boolean)
				.join('. ')
				.concat('.'),
			href: SIGNUPS_HREF,
			icon: 'mail'
		});
	}
	for (const r of q.short) {
		out.push({
			key: 'band',
			id: `band:${r.date}:${r.label}`,
			kind: 'Band',
			when: when(r.date),
			waiting: false,
			decide: null,
			date: r.date,
			title: `The ${r.label} band for ${r.day} is not complete`,
			detail: r.needs.length ? `Needs ${r.needs.join(', ')}.` : r.words.join('. '),
			href: seatHref(r.date),
			icon: 'calendar'
		});
	}
	return rankWaiting(out);
}

/** A row in the All teams view: the teams it is about, in desk order. */
export type TeamQueueItem = QueueItem & { teams: QueueTeam[] };

/** "AV", "AV and Creative": the words a row wears in the All teams view. */
export function teamWords(teams: readonly QueueTeam[]): string {
	const names = teams.map((t) => QUEUE_TEAM_LABELS[t]);
	return names.length <= 1
		? (names[0] ?? '')
		: `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The All teams view: every desk's rows, each once. `here` is the desk, or desks, the page can settle
 * (Needs you holds both AV and Creative): their rows keep their in-place decisions; other desks' rows
 * open their page. A row id both desks carry (shared
 * work) is kept from the first desk that has it (the page's own, listed first) and wears every team
 * that carries it. Then the usual order: groups, people waiting before checks.
 */
export function mergeDesks(
	here: QueueTeam | readonly QueueTeam[],
	desks: { team: QueueTeam; items: QueueItem[] }[]
): TeamQueueItem[] {
	const own = typeof here === 'string' ? [here] : here;
	const place = (t: QueueTeam) => (own.includes(t) ? own.indexOf(t) : own.length);
	const ordered = [...desks].sort((a, b) => place(a.team) - place(b.team));
	const byId = new Map<string, TeamQueueItem>();
	// With the Worship desk in the list, its own band rows (one a service) stand in for the AV
	// desk's single "band services are not complete" summary row, so the band is not said twice.
	const worship = desks.some((d) => d.team === 'worship');
	for (const d of ordered) {
		for (const i of d.items) {
			if (worship && d.team !== 'worship' && i.key === 'band') continue;
			const had = byId.get(i.id);
			if (had) {
				if (!had.teams.includes(d.team)) had.teams.push(d.team);
				continue;
			}
			byId.set(
				i.id,
				own.includes(d.team) ? { ...i, teams: [d.team] } : { ...i, teams: [d.team], decide: null }
			);
		}
	}
	const order: QueueTeam[] = ['av', 'creative', 'worship'];
	const rows = [...byId.values()].map((r) => ({
		...r,
		teams: r.teams.sort((a, b) => order.indexOf(a) - order.indexOf(b)),
		waiting: r.waiting ?? PEOPLE_WAITING.has(r.key)
	}));
	return rankWaiting(rows);
}
