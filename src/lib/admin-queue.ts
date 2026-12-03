// The overview's "Needs you" queue: one line per kind of work waiting on a coordinator, most
// urgent first, each a single link to the place that settles it. Counts come from the data
// the overview already loads; nothing here decides what an open slot or an enquiry is.
import { SLOT_INFO } from './admin-info.js';
import type { SlotKey } from './rota-types.js';

export type QueueKey =
	| 'faults'
	| 'order'
	| 'guardian'
	| 'cant'
	| 'swaps'
	| 'offers'
	| 'back'
	| 'open'
	| 'inturn'
	| 'inturn-out'
	| 'events'
	| 'enquiries'
	| 'signoffs'
	| 'interests'
	| 'away'
	| 'feedback'
	| 'flags'
	| 'clips'
	| 'youth'
	| 'youth-ended'
	| 'misses'
	| 'gaps'
	| 'sync';

/** When a thing needs settling: now, for the next Sunday, or later. */
export type QueueWhen = 'today' | 'sunday' | 'later';

export const QUEUE_WHEN: { when: QueueWhen; label: string }[] = [
	{ when: 'today', label: 'Today' },
	{ when: 'sunday', label: 'This Sunday' },
	{ when: 'later', label: 'Later' }
];

/** The kind chip on a row, and when each kind usually needs settling. */
const KIND: Record<QueueKey, { kind: string; when: QueueWhen }> = {
	sync: { kind: 'Sheet', when: 'today' },
	faults: { kind: 'Fault', when: 'today' },
	guardian: { kind: 'Under 18', when: 'today' },
	order: { kind: 'Order', when: 'sunday' },
	cant: { kind: 'Cover', when: 'sunday' },
	swaps: { kind: 'Swap', when: 'sunday' },
	offers: { kind: 'Offer', when: 'sunday' },
	back: { kind: 'Cover', when: 'sunday' },
	open: { kind: 'Gap', when: 'sunday' },
	inturn: { kind: 'In turn', when: 'sunday' },
	'inturn-out': { kind: 'Cover', when: 'sunday' },
	events: { kind: 'Event', when: 'later' },
	enquiries: { kind: 'Enquiry', when: 'later' },
	signoffs: { kind: 'Sign-off', when: 'later' },
	interests: { kind: 'Interest', when: 'later' },
	away: { kind: 'Away', when: 'later' },
	feedback: { kind: 'Feedback', when: 'later' },
	flags: { kind: 'Document', when: 'later' },
	clips: { kind: 'Clip', when: 'later' },
	youth: { kind: 'Youth post', when: 'later' },
	'youth-ended': { kind: 'Youth post', when: 'later' },
	misses: { kind: 'Search', when: 'later' },
	gaps: { kind: 'Guide', when: 'later' }
};

export interface QueueItem {
	key: QueueKey;
	/** The chip on the row: Gap, Cover, Fault... */
	kind: string;
	/** Today, this Sunday or later (the groups in Needs you). */
	when: QueueWhen;
	/** A gap row: the Sunday it is about, so the cover list can open in place. */
	date?: string;
	title: string;
	detail: string;
	href: string;
	icon: 'user' | 'plus' | 'calendar' | 'mail' | 'route' | 'clock' | 'alert' | 'search' | 'book';
}

export interface QueueInput {
	/** People who said they can't make it and still need cover: name and the day in words. */
	cant: { person: string; day: string }[];
	/** Asks sent from the hub that nobody has answered yet. */
	asked: number;
	/** Open "I can do this" offers. */
	offers: number;
	/** The Sunday the soonest open offer is for: the row opens that day, not the next Sunday. */
	offerDate?: string;
	/**
	 * "Ask in turn" (hub setting): open jobs with a cascade running, and those whose cascade ran
	 * out with the job still open. Soonest first; names for rota.read only.
	 */
	inTurn?: {
		running: { date: string; day: string; job: string; asking: string | null }[];
		ranOut: { date: string; day: string; job: string }[];
	};
	/**
	 * Events off the Sunday grid in the next two weeks still short of crew, soonest first, for
	 * teams this person manages (events.manage, `shortEvents`): title, the day in words, places open.
	 */
	events?: { id: string; title: string; date: string; day: string; open: number }[];
	/** Sundays with open jobs, soonest first. */
	weeks: { date: string; day: string; open: number }[];
	enquiries: number;
	/** People whose next learning step is a coordinator's sign-off. */
	signOffs: { person: string; job: string }[];
	/** New feedback about the hub nobody has sorted (0 for anyone who cannot sort it). */
	feedback?: number;
	/** Library documents flagged as out of date (0 for anyone who cannot answer them). */
	flags?: number;
	/** Sermon clips waiting for the preacher's OK (0 for anyone who cannot give it). */
	clips?: number;
	/** The next service day, so gap rows and cover asks on it count as "this Sunday". */
	nextDate?: string;
	/** The live connection to the Sheet's copy is down, or there is no copy yet. */
	sync: 'ok' | 'offline' | 'empty' | 'stale';
	/** New faults that are stopping someone: the item's name ('' when none) and the words. */
	faults?: { title: string; what: string }[];
	/** Searches several people made and found nothing for (search.manage). */
	misses?: { words: string; devices: number }[];
	/** Questions the answer card did not help with, on three or more devices (search.manage). */
	gaps?: { words: string; devices: number }[];
	/** Under-18s with no guardian contact on file: rota names (`minors.read` only). */
	noGuardian?: string[];
	/** Swaps two people agreed, waiting on a coordinator (swaps.approve): the sentence for each. */
	swaps?: { title: string }[];
	/** Early warnings about the coming day's order of worship (worship-watch.ts, worship.manage). */
	orderAlerts?: { title: string; detail: string }[];
	/**
	 * People who pressed "I'm interested" on an invitation and nobody has picked up (rota.read):
	 * first name, the Roster name for the link (null off the Roster), the job or team in words.
	 */
	interests?: { person: string; rota: string | null; job: string }[];
	/** Away dates the hub and the Sheet disagree on (AWAY_HUB on, rota.read): a count, no names. */
	away?: number;
	/**
	 * People who sent "I can't make it" and then took the job back while it was open ("I can make
	 * it after all", rota.read): nothing to do unless a leader had lined someone else up.
	 */
	back?: { person: string; date: string; day: string; job: string }[];
	/**
	 * Youth posts waiting on an approver (social.youth.approve, youth switch on): the maker's
	 * first name per waiting post, and how many posted ones pick someone who left the OK list.
	 */
	youth?: { waiting: string[]; endedPosted: number };
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

type Pushed = Omit<QueueItem, 'kind' | 'when'>;

export function adminQueue(q: QueueInput): QueueItem[] {
	const out: Pushed[] = [];
	if (q.sync !== 'ok') {
		out.push({
			key: 'sync',
			title:
				q.sync === 'empty'
					? 'No rota copy from the Sheet yet'
					: q.sync === 'stale'
						? 'The Sheet has not been checked lately'
						: 'Not hearing from the rota copy',
			detail:
				q.sync === 'empty'
					? 'Nothing below is real until the first sync.'
					: 'Changes in the Sheet may be missing. It keeps trying.',
			href: '/admin/setup',
			icon: 'clock'
		});
	}
	if (q.faults?.length) {
		const [first] = q.faults;
		const one = q.faults.length === 1;
		out.push({
			key: 'faults',
			title: one
				? `${first.title || 'A fault'} is stopping someone`
				: `${q.faults.length} faults are stopping people`,
			detail: one ? first.what : 'New reports. Open the fault list.',
			href: '/admin/faults',
			icon: 'alert'
		});
	}
	if (q.noGuardian?.length) {
		const [first] = q.noGuardian;
		const one = q.noGuardian.length === 1;
		out.push({
			key: 'guardian',
			title: one
				? `${first} has no guardian contact`
				: `${q.noGuardian.length} under-18s have no guardian contact`,
			detail: one ? 'Marked under 18. Add who to call.' : 'Add who to call for each.',
			href: one ? `/admin/people/${encodeURIComponent(first)}#under-18` : '/admin/people/under-18',
			icon: 'user'
		});
	}
	if (q.orderAlerts?.length) {
		const [first] = q.orderAlerts;
		const one = q.orderAlerts.length === 1;
		out.push({
			key: 'order',
			title: one ? first.title : `${q.orderAlerts.length} things to check on the order of worship`,
			detail: one ? first.detail : `Starting with: ${first.title}.`,
			href: '/admin/worship',
			icon: 'book'
		});
	}
	if (q.cant.length) {
		const [first] = q.cant;
		out.push({
			key: 'cant',
			title:
				q.cant.length === 1
					? `${first.person} can't make ${first.day}`
					: `${q.cant.length} people can't make it`,
			detail: q.asked ? `Find cover. ${n(q.asked, 'ask')} waiting for an answer.` : 'Find cover.',
			href: '#cover',
			// The Sunday whose cover list opens in place (NeedsYou).
			date: q.nextDate ?? q.weeks[0]?.date,
			icon: 'user'
		});
	}
	if (q.swaps?.length) {
		const [first] = q.swaps;
		const one = q.swaps.length === 1;
		out.push({
			key: 'swaps',
			title: one ? first.title : `${q.swaps.length} swaps to approve`,
			detail: one
				? 'Approve it to change the rota.'
				: 'People have agreed. Approve to change the rota.',
			href: '#swaps',
			icon: 'user'
		});
	}
	if (q.offers) {
		out.push({
			key: 'offers',
			title: n(q.offers, 'offer to cover', 'offers to cover'),
			detail: 'Someone says they can do it. Put them in.',
			href: '#cover',
			date: q.offerDate ?? q.nextDate ?? q.weeks[0]?.date,
			icon: 'plus'
		});
	}
	if (q.back?.length) {
		const [first] = q.back;
		const one = q.back.length === 1;
		out.push({
			key: 'back',
			title: one
				? `${first.person} can make ${first.day} after all`
				: `${q.back.length} people can make it after all`,
			detail: one
				? `Back on ${first.job}. Nobody was emailed. Tell anyone you had asked to cover.`
				: `Starting with ${first.person}, ${first.day}. Nobody was emailed.`,
			href: `/admin/schedule#week-${first.date}`,
			date: first.date,
			icon: 'user'
		});
	}
	if (q.inTurn?.ranOut.length) {
		const [first] = q.inTurn.ranOut;
		const one = q.inTurn.ranOut.length === 1;
		out.push({
			key: 'inturn-out',
			title: one
				? `Nobody said yes to ${first.job} on ${first.day}`
				: `${q.inTurn.ranOut.length} jobs still need someone after asking in turn`,
			detail: 'Everyone who could cover was asked. Find someone by hand.',
			href: '#cover',
			date: first.date,
			icon: 'user'
		});
	}
	if (q.inTurn?.running.length) {
		const [first] = q.inTurn.running;
		const one = q.inTurn.running.length === 1;
		out.push({
			key: 'inturn',
			title: one
				? `Asking in turn for ${first.job} on ${first.day}`
				: `Asking in turn for ${q.inTurn.running.length} jobs`,
			detail: first.asking
				? `${first.asking} is being asked now. Open it to see who else, or stop.`
				: 'The next person is asked in the morning. Open it to see who, or stop.',
			href: '#cover',
			date: first.date,
			icon: 'clock'
		});
	}
	if (q.weeks.length) {
		const [soonest] = q.weeks;
		const later = q.weeks.slice(1).reduce((sum, w) => sum + w.open, 0);
		out.push({
			key: 'open',
			title: `${n(soonest.open, 'open job')} on ${soonest.day}`,
			detail: later
				? `${later} more on later Sundays. Open the schedule.`
				: 'Open the schedule to fill it.',
			href: `/admin/schedule#week-${soonest.date}`,
			date: soonest.date,
			icon: 'calendar'
		});
	}
	if (q.events?.length) {
		const [first] = q.events;
		const one = q.events.length === 1;
		out.push({
			key: 'events',
			title: one
				? `${first.title} needs ${n(first.open, 'more person', 'more people')}`
				: `${q.events.length} events still need crew`,
			detail: one
				? `${first.day}. Put someone in, or ask the team.`
				: `Soonest: ${first.title}, ${first.day}.`,
			href: one ? `/admin/events?crew=${encodeURIComponent(first.id)}` : '/admin/events',
			date: first.date,
			icon: 'calendar'
		});
	}
	if (q.enquiries) {
		out.push({
			key: 'enquiries',
			title: n(q.enquiries, 'new enquiry', 'new enquiries'),
			detail: 'People asking to try a Sunday.',
			href: '/admin/enquiries',
			icon: 'mail'
		});
	}
	if (q.signOffs.length) {
		const [first] = q.signOffs;
		const one = q.signOffs.length === 1;
		out.push({
			key: 'signoffs',
			title: one
				? `${first.person} is ready for a sign-off`
				: `${q.signOffs.length} sign-offs coming up`,
			detail: one ? `${first.job}. Their next step is yours.` : 'Their next step is yours to tick.',
			href: one
				? `/admin/people/${encodeURIComponent(first.person)}`
				: '/admin/training?view=board',
			icon: 'route'
		});
	}
	if (q.interests?.length) {
		const [first] = q.interests;
		const one = q.interests.length === 1;
		out.push({
			key: 'interests',
			title: one
				? `${first.person} would like to try ${first.job}`
				: `${q.interests.length} people would like to try something new`,
			detail: one
				? 'They pressed "I\'m interested". Get in touch.'
				: `Starting with ${first.person}, ${first.job}. Get in touch with each.`,
			href:
				one && first.rota
					? `/admin/people/${encodeURIComponent(first.rota)}#interests`
					: '/admin/people',
			icon: 'plus'
		});
	}
	if (q.away) {
		out.push({
			key: 'away',
			title: `${n(q.away, 'away date differs', 'away dates differ')} between the hub and the Sheet`,
			detail: 'Nothing changes on its own. Settle each one on the Away check.',
			href: '/admin/away',
			icon: 'calendar'
		});
	}
	if (q.feedback) {
		out.push({
			key: 'feedback',
			title: n(q.feedback, 'new piece of feedback', 'new pieces of feedback'),
			detail: 'About the hub, from the team.',
			href: '/admin/feedback',
			icon: 'mail'
		});
	}
	if (q.flags) {
		out.push({
			key: 'flags',
			title: n(q.flags, 'document flagged as out of date', 'documents flagged as out of date'),
			detail: 'Someone says it looks wrong or old. Check it.',
			href: '/admin/wiki/library',
			icon: 'book'
		});
	}
	if (q.clips) {
		out.push({
			key: 'clips',
			title: n(
				q.clips,
				"sermon clip waiting for the preacher's OK",
				"sermon clips waiting for the preacher's OK"
			),
			detail: 'The Creative team marked them. A post from a clip cannot be ready without the OK.',
			href: '/admin/content/social/clips',
			icon: 'clock'
		});
	}
	if (q.youth?.waiting.length) {
		const names = [...new Set(q.youth.waiting)];
		const shown = names.slice(0, 3).join(', ');
		out.push({
			key: 'youth',
			title: n(
				q.youth.waiting.length,
				'youth post waiting for a check',
				'youth posts waiting for a check'
			),
			detail: `From ${shown}${names.length > 3 ? ' and others' : ''}. Check it on the Youth board.`,
			href: '/my/social?account=youth',
			icon: 'clock'
		});
	}
	if (q.youth?.endedPosted) {
		out.push({
			key: 'youth-ended',
			title:
				q.youth.endedPosted === 1
					? 'A posted youth post shows someone no longer on the OK to post list'
					: `${q.youth.endedPosted} posted youth posts show someone no longer on the OK to post list`,
			detail: 'Look at it, and take it down in the app if it should come down.',
			href: '/my/social?account=youth',
			icon: 'user'
		});
	}
	if (q.misses?.length) {
		const [first] = q.misses;
		out.push({
			key: 'misses',
			title:
				q.misses.length === 1
					? `People keep searching for "${first.words}"`
					: `${q.misses.length} searches keep finding nothing`,
			detail:
				q.misses.length === 1
					? `Searched on ${first.devices} devices in two weeks, with nothing found.`
					: `Starting with "${first.words}".`,
			href: '/admin/search',
			icon: 'search'
		});
	}
	if (q.gaps?.length) {
		const [first] = q.gaps;
		out.push({
			key: 'gaps',
			title:
				q.gaps.length === 1
					? `The answer keeps missing for "${first.words}"`
					: `${q.gaps.length} questions the guides do not answer well`,
			detail:
				q.gaps.length === 1
					? `Asked on ${first.devices} devices in two weeks without a helpful answer.`
					: `Starting with "${first.words}".`,
			href: '/admin/search#gaps',
			icon: 'book'
		});
	}
	return out.map((i) => {
		const base = KIND[i.key];
		// A gap on a later Sunday waits; one on the next service day is this Sunday's.
		const dated = i.key === 'open' || i.key === 'inturn' || i.key === 'inturn-out';
		const when =
			i.key === 'events'
				? q.nextDate && i.date && i.date <= q.nextDate
					? 'sunday'
					: 'later'
				: dated && q.nextDate && i.date !== q.nextDate
					? 'later'
					: base.when;
		return { ...i, kind: base.kind, when };
	});
}

/** "Sound" for a slot key (the opened row shows the service). */
const jobWords = (slot: string): string => {
	const i = SLOT_INFO[slot as SlotKey];
	return i ? i.job : slot;
};

/**
 * "Ask in turn" rows from the open jobs: running ones (who is asked now: the last step while it
 * is still open), and ended ones that ran out while the job is still open and nobody is asked.
 */
function inTurnFrom(
	gaps: (QueueSource['weeks'][number]['slots'][number] & { date: string })[],
	day: (iso: string) => string
): NonNullable<QueueInput['inTurn']> {
	const running: NonNullable<QueueInput['inTurn']>['running'] = [];
	const ranOut: NonNullable<QueueInput['inTurn']>['ranOut'] = [];
	for (const g of gaps) {
		const c = g.cascade;
		if (!c) continue;
		const words = { date: g.date, day: day(g.date), job: jobWords(g.slot) };
		if (c.status === 'running') {
			const last = c.steps.at(-1);
			const asking =
				last && (last.status === 'open' || last.status === 'answering') ? last.name : null;
			running.push({ ...words, asking });
		} else if (
			(c.status === 'exhausted' || c.status === 'stuck') &&
			g.request?.status !== 'open' &&
			g.request?.status !== 'answering'
		)
			ranOut.push(words);
	}
	return { running, ranOut };
}

/** The overview data the queue is built from (a subset of what `/admin` loads). */
export interface QueueSource {
	confirmCard: { date: string | null; cant: { person: string; slot: string }[] };
	weeks: {
		date: string;
		slots: {
			slot: string;
			decline?: { person: string } | null;
			request?: { status: string } | null;
			/** "Ask in turn" for this open job (rota.read pages only). */
			cascade?: { status: string; steps: { name: string; status: string }[] } | null;
		}[];
	}[];
	offers: { status: string; date?: string }[];
	signOffs: { person: string; job: string }[];
	/** New feedback to sort. */
	feedback?: number;
	/** Only read for people with `library.manage`. */
	flags?: number;
	/** Only read for people with `clips.approve`. */
	clips?: number;
	/** Only read for people with `faults.manage`. */
	faults?: { title: string; what: string }[];
	/** Only read for people with `search.manage`. */
	misses?: { words: string; devices: number }[];
	/** Answers that did not help on three or more devices (search.manage). */
	gaps?: { words: string; devices: number }[];
	/** Only read for people with `minors.read`. */
	noGuardian?: string[];
	/** Only read for people with `swaps.approve`. */
	swaps?: { title: string }[];
	/** Only read for people with `worship.manage`. */
	orderAlerts?: { title: string; detail: string }[];
	/** Only read for people with `events.manage`: their teams' events still short of crew. */
	events?: { id: string; title: string; date: string; open: number }[];
	/** Only read for people with `rota.read`. */
	interests?: { person: string; rota: string | null; job: string }[];
	/** Away dates the hub and the Sheet disagree on (AWAY_HUB on, rota.read): a count, no names. */
	away?: number;
	/** Only read for people with `rota.read`: "I can make it after all" in the last week. */
	back?: { person: string; date: string; job: string }[];
	/** Only read for people with `social.youth.approve` while the youth switch is on. */
	youth?: { waiting: string[]; endedPosted: number };
}

/**
 * The queue's input from the overview data: the one rule, used by the overview page and by the
 * top rail's "Needs you" count so the two can never disagree. `day` writes a date in words
 * (the page's `fmtDay`; the count does not use the words).
 */
export function queueInputFrom(
	d: QueueSource,
	o: {
		/** New enquiries still unanswered (the page subtracts the ones answered this visit). */
		enquiries: number;
		day: (iso: string) => string;
		sync: QueueInput['sync'];
	}
): QueueInput {
	const gaps = d.weeks.flatMap((w) => w.slots.map((s) => ({ ...s, date: w.date })));
	// People who said they can't make it, unless the gap list already says so.
	const cants = d.confirmCard.cant.filter(
		(p) =>
			!d.weeks.some(
				(w) =>
					w.date === d.confirmCard.date &&
					w.slots.some((s) => s.slot === p.slot && s.decline?.person === p.person)
			)
	);
	const open = d.offers.filter((x) => x.status === 'open');
	return {
		cant: [
			...gaps
				.filter((s) => s.decline)
				.map((s) => ({ person: s.decline!.person, day: o.day(s.date) })),
			...cants.map((p) => ({ person: p.person, day: o.day(d.confirmCard.date ?? '') }))
		],
		asked: gaps.filter((s) => s.request?.status === 'open').length,
		inTurn: inTurnFrom(gaps, o.day),
		offers: open.length,
		offerDate: open
			.map((x) => x.date)
			.filter((x): x is string => !!x)
			.sort()[0],
		weeks: d.weeks.map((w) => ({ date: w.date, day: o.day(w.date), open: w.slots.length })),
		events: (d.events ?? []).map((e) => ({ ...e, day: o.day(e.date) })),
		enquiries: o.enquiries,
		signOffs: d.signOffs,
		feedback: d.feedback ?? 0,
		flags: d.flags ?? 0,
		clips: d.clips ?? 0,
		nextDate: d.confirmCard.date ?? undefined,
		sync: o.sync,
		faults: d.faults ?? [],
		misses: d.misses ?? [],
		gaps: d.gaps ?? [],
		noGuardian: d.noGuardian ?? [],
		swaps: d.swaps ?? [],
		orderAlerts: d.orderAlerts ?? [],
		interests: d.interests ?? [],
		away: d.away ?? 0,
		back: (d.back ?? []).map((b) => ({ ...b, day: o.day(b.date) })),
		youth: d.youth ?? { waiting: [], endedPosted: 0 }
	};
}
