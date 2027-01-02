// The overview's "Needs you" queue, most urgent first. Work a leader can settle in place is one
// row per piece of work (a person who can't make it, an offer, a swap, an open job on the next
// service day, a fault, an enquiry: `decide` says which decision opens); everything else is one
// row per kind and a link to the page that settles it. One open job is one row: a job someone
// gave up is the "can't make it" row, one being asked in turn is that row, one with an offer is
// the offer's row. Counts come from the data the overview already loads; nothing here decides
// what an open slot or an enquiry is.
import { serviceName } from './catalog.js';
import { onTeamNames, teamNameIn } from './team-names.js';
import { SLOT_INFO } from './admin-info.js';
import { suggestedWords } from './cant-words.js';
import { SERVICE_KIND_LABELS, isServiceKind } from './band.js';

const bandKindLabel = (k: string) => (isServiceKind(k) ? SERVICE_KIND_LABELS[k] : 'Band');
import type { SlotKey } from './rota-types.js';
import { shortHandedWords } from './shoot-reminders.js';
import type { LeaderTeam } from './capabilities.js';
import { jobTeam, jobWordTeam, slotTeam } from './rota-teams.js';
import { scheduleWeek, SCHEDULE_DESK } from '#lib/schedule-link.js';
import { sinceWords } from './since.js';

export type QueueKey =
	| 'faults'
	| 'chat'
	| 'ask'
	| 'order'
	| 'guardian'
	| 'cant'
	| 'swaps'
	| 'offers'
	| 'learn'
	| 'back'
	| 'open'
	| 'inturn'
	| 'inturn-out'
	| 'events'
	| 'prep'
	| 'upkeep'
	| 'band'
	| 'requests'
	| 'enquiries'
	| 'signoffs'
	| 'interests'
	| 'creative-forms'
	| 'feedback'
	| 'flags'
	| 'clips'
	| 'posts'
	| 'reviews'
	| 'licences'
	| 'children'
	| 'shoots'
	| 'youth'
	| 'youth-ended'
	| 'milestones'
	| 'safeguarding'
	| 'mail'
	| 'misses'
	| 'gaps'
	| 'sync'
	// The Worship workspace's own Needs you (worship-queue.ts): its rows never reach a Leaders desk.
	| 'band-cant'
	| 'band-offers'
	| 'band-swaps'
	| 'band-signups';

/** When a thing needs settling: now, for the next Sunday, or later. */
export type QueueWhen = 'today' | 'sunday' | 'later';

export const QUEUE_WHEN: { when: QueueWhen; label: string }[] = [
	{ when: 'today', label: 'Today' },
	{ when: 'sunday', label: 'This Sunday' },
	{ when: 'later', label: 'Later' }
];

/** The kind chip on a row, and when each kind usually needs settling. */
const KIND: Record<QueueKey, { kind: string; when: QueueWhen }> = {
	sync: { kind: 'Rota', when: 'today' },
	faults: { kind: 'Fault', when: 'today' },
	chat: { kind: 'Report', when: 'today' },
	ask: { kind: 'Ask', when: 'today' },
	guardian: { kind: 'Under 18', when: 'today' },
	order: { kind: 'Order', when: 'sunday' },
	cant: { kind: 'Cover', when: 'sunday' },
	swaps: { kind: 'Swap', when: 'sunday' },
	offers: { kind: 'Offer', when: 'sunday' },
	learn: { kind: 'Learn', when: 'sunday' },
	back: { kind: 'Cover', when: 'sunday' },
	open: { kind: 'Gap', when: 'sunday' },
	inturn: { kind: 'In turn', when: 'sunday' },
	'inturn-out': { kind: 'Cover', when: 'sunday' },
	events: { kind: 'Event', when: 'later' },
	prep: { kind: 'Prep', when: 'sunday' },
	upkeep: { kind: 'Upkeep', when: 'later' },
	band: { kind: 'Band', when: 'sunday' },
	requests: { kind: 'Request', when: 'later' },
	enquiries: { kind: 'Sign-up', when: 'later' },
	signoffs: { kind: 'Sign-off', when: 'later' },
	interests: { kind: 'Interest', when: 'later' },
	'creative-forms': { kind: 'Answers', when: 'later' },
	feedback: { kind: 'Feedback', when: 'later' },
	flags: { kind: 'Document', when: 'later' },
	clips: { kind: 'Clip', when: 'later' },
	posts: { kind: 'Social', when: 'later' },
	reviews: { kind: 'Video', when: 'later' },
	licences: { kind: 'Licence', when: 'later' },
	children: { kind: 'Child', when: 'later' },
	shoots: { kind: 'Shoot', when: 'later' },
	youth: { kind: 'Youth post', when: 'later' },
	'youth-ended': { kind: 'Youth post', when: 'later' },
	milestones: { kind: 'Milestone', when: 'sunday' },
	safeguarding: { kind: 'Training', when: 'later' },
	mail: { kind: 'Email', when: 'later' },
	misses: { kind: 'Search', when: 'later' },
	gaps: { kind: 'Guide', when: 'later' },
	'band-cant': { kind: 'Cover', when: 'sunday' },
	'band-offers': { kind: 'Offer', when: 'sunday' },
	'band-swaps': { kind: 'Swap', when: 'sunday' },
	'band-signups': { kind: 'Sign-up', when: 'later' }
};

/**
 * The Leaders desks each kind of row belongs to (docs/CREATIVE-SPLIT-PLAN.md step 1); null = every
 * desk (hub-wide work: chat, feedback, search, requests, prep, events). Rows that mix teams by
 * nature (enquiries, events) are cut to the desk before they get here: the loads pass only the
 * desk's enquiries and events. Cover, swaps, offers and sign-offs are on both desks, each desk's
 * input cut to its own team's jobs (`queueInputFrom` `desk`, step 2): Photo and Video on Creative.
 */
export const QUEUE_DESK: Record<QueueKey, QueueTeam[] | null> = {
	sync: ['av'],
	faults: ['av'],
	chat: null,
	ask: null,
	guardian: ['av'],
	order: ['av'],
	cant: ['av', 'creative'],
	swaps: ['av', 'creative'],
	offers: ['av', 'creative'],
	learn: ['av', 'creative'],
	back: ['av', 'creative'],
	open: ['av', 'creative'],
	inturn: ['av', 'creative'],
	'inturn-out': ['av', 'creative'],
	events: null,
	prep: null,
	upkeep: ['av'],
	// The band desk is not a Leaders desk: the row reaches admins here (band.manage); a worship
	// leader sees the same words on the band Schedule itself.
	band: ['av'],
	requests: null,
	enquiries: null,
	signoffs: ['av', 'creative'],
	interests: ['av'],
	'creative-forms': ['creative'],
	feedback: null,
	flags: null,
	clips: ['creative'],
	posts: ['creative'],
	reviews: ['creative'],
	licences: ['av'],
	children: ['av'],
	shoots: ['creative'],
	youth: null,
	'youth-ended': null,
	milestones: ['av'],
	safeguarding: ['av'],
	mail: ['av'],
	misses: null,
	gaps: null,
	'band-cant': ['worship'],
	'band-offers': ['worship'],
	'band-swaps': ['worship'],
	'band-signups': ['worship']
};

/** The three teams a Needs you can be about: the two Leaders desks and the Worship workspace. */
export type QueueTeam = LeaderTeam | 'worship';
export const QUEUE_TEAM_LABELS: Record<QueueTeam, string> = {
	av: 'AV',
	creative: 'Creative',
	worship: 'Worship'
};
const DEFAULT_QUEUE_TEAM_LABELS = { ...QUEUE_TEAM_LABELS };
// From the `teams` table (team-names.ts); the object above is the code default.
onTeamNames((rows) => {
	for (const t of ['av', 'creative', 'worship'] as const)
		QUEUE_TEAM_LABELS[t] = teamNameIn(rows, t) ?? DEFAULT_QUEUE_TEAM_LABELS[t];
});

/** The rows for one Leaders desk. No desk (someone who leads no team): every row, as before. */
export function forDesk<T extends { key: QueueKey }>(items: T[], desk: QueueTeam | undefined): T[] {
	if (!desk) return items;
	return items.filter((i) => {
		const teams = QUEUE_DESK[i.key];
		return !teams || teams.includes(desk);
	});
}
/**
 * Needs you on a service day (flow audit round 2): what is about today (urgent rows, and rows
 * dated today, which move under Today), and everything else, which folds under one "Later"
 * line. Nothing is dropped.
 */
export function dayQueue<T extends { when: QueueWhen; date?: string }>(
	items: T[],
	day: string
): { today: T[]; later: T[] } {
	const today: T[] = [];
	const later: T[] = [];
	for (const i of items) {
		if (i.date?.slice(0, 10) === day) today.push({ ...i, when: 'today' });
		else if (i.when === 'today') today.push(i);
		else later.push(i);
	}
	return { today, later };
}

/** The decision a row opens in place (a sheet on a phone, the pane on a desktop). */
export type QueueDecide = 'gap' | 'swap' | 'fault' | 'enquiry' | 'report' | 'learn';

export interface QueueItem {
	key: QueueKey;
	/** Unique in the list: the key, plus what the row is about when a kind has several rows. */
	id: string;
	/** The chip on the row: Gap, Cover, Fault... */
	kind: string;
	/** Today, this Sunday or later (the groups in Needs you). */
	when: QueueWhen;
	/** A person is waiting on a leader (PEOPLE_WAITING): first in its group, never folded away. */
	waiting: boolean;
	/** What the decision is about: a swap id, an offer id, a fault id, an enquiry id, a report id. */
	ref?: string;
	/** A gap decision: the open job, `serviceId:slot` (the key of its `GapSlot`). */
	gap?: string;
	/** Decided in place; null = the row opens `href`. */
	decide: QueueDecide | null;
	/** A short age for the right edge of the row ("2h"), when the row has a time. */
	ago?: string;
	/** A dated row: the Sunday it is about. */
	date?: string;
	title: string;
	detail: string;
	href: string;
	icon: 'user' | 'plus' | 'calendar' | 'mail' | 'route' | 'clock' | 'alert' | 'search' | 'book';
}

/**
 * The one plain word a Needs you row ends in: what it asks of the leader (calmer hub build step 3).
 * Fill (a job is open), Answer (a person or a question waits), Approve (a swap, a sign-off or a
 * request to learn), else Open.
 */
export function rowAction(
	q: Pick<QueueItem, 'key' | 'decide'>
): 'Fill' | 'Answer' | 'Approve' | 'Open' {
	if (q.decide === 'gap') return 'Fill';
	if (q.decide === 'swap' || q.decide === 'learn') return 'Approve';
	if (q.decide === 'enquiry') return 'Answer';
	switch (q.key) {
		case 'cant':
		case 'open':
		case 'inturn':
		case 'inturn-out':
		case 'band':
		case 'band-cant':
			return 'Fill';
		case 'ask':
		case 'enquiries':
		case 'interests':
		case 'requests':
		case 'band-signups':
			return 'Answer';
		case 'swaps':
		case 'offers':
		case 'learn':
		case 'signoffs':
		case 'band-offers':
		case 'band-swaps':
		case 'clips':
			return 'Approve';
		default:
			return 'Open';
	}
}

/** An ask that is still open on a job. */
interface OpenAsk {
	asked: string;
	hoursLeft: number;
}

export interface QueueInput {
	/**
	 * People who said they can't make it and still need cover: name and the day in words. With
	 * `gap` the job is open and its cover list can open in place; without, the person still holds
	 * the job on the rota and the row opens the Schedule.
	 */
	cant: {
		person: string;
		day: string;
		date?: string;
		gap?: string;
		job?: string;
		service?: string;
		/** When they said so. */
		at?: string;
		/** Who they suggested; `told` when the hub asks them, else they say the person agreed. */
		suggested?: string;
		told?: boolean;
		ask?: OpenAsk | null;
	}[];
	/** Asks sent from the hub that nobody has answered yet. */
	asked: number;
	/** Open "I can do this" offers, soonest Sunday first. */
	offers: {
		id: string;
		person: string;
		job: string;
		service: string;
		date: string;
		day: string;
		gap: string;
		at: string;
	}[];
	/**
	 * People asking to learn a job on a date, one row each, for leaders of the job's team who may
	 * change its rota (rota.edit).
	 */
	learn?: { id: string; person: string; job: string; date: string; day: string; at: string }[];
	/**
	 * "Ask in turn" (hub setting): open jobs with a cascade running, and those whose cascade ran
	 * out with the job still open. Soonest first; names for rota.read only.
	 */
	inTurn?: {
		running: { date: string; day: string; job: string; asking: string | null; gap?: string }[];
		ranOut: { date: string; day: string; job: string; gap?: string }[];
	};
	/**
	 * Events off the Sunday grid in the next two weeks still short of crew, soonest first, for
	 * teams this person manages (events.manage, `shortEvents`): title, the day in words, places open.
	 */
	events?: { id: string; title: string; date: string; day: string; open: number }[];
	/**
	 * Things we need for a Sunday (Sunday prep) still waiting and due within a day, soonest first
	 * (`prep.manage`). Hub only: nobody is emailed or pushed about them.
	 */
	prep?: { id: string; what: string; from: string; sunday: string; day: string }[];
	/**
	 * Gear upkeep jobs due today or past (gear.manage): what and where, soonest first. One quiet
	 * row for all of them; never red, "Overdue" is the strongest word.
	 */
	upkeep?: { what: string; where: string; overdue: boolean }[];
	/**
	 * Band services in the next three weeks that need the band and are still short of a worship
	 * leader or the minimum band (band.manage, `bandForQueue`): the day in words, the kind of
	 * service and what is "Not yet" found. Calm words, never red.
	 */
	band?: { date: string; day: string; label: string; words: string[] }[];
	/** New media requests nobody has looked at (requests.manage only), oldest first. */
	requests?: { id: string; title: string; kind: string }[];
	/** Sundays with open jobs, soonest first (every open job, whatever row stands for it). */
	weeks: { date: string; day: string; open: number }[];
	/**
	 * Open jobs on the next service day that no other row stands for: one row each. `best` is the
	 * reason line ("Best fit: Jordan, trained, free that day").
	 */
	open?: {
		gap: string;
		date: string;
		day: string;
		job: string;
		best: string;
		ask?: OpenAsk | null;
	}[];
	/** Open jobs on later Sundays that no other row stands for: one grouped row. */
	laterOpen?: number;
	/** New enquiries: one row each (a bare count gives one grouped row). */
	enquiries: number | { id: string; name: string; job: string; when: string }[];
	/** People whose next learning step is a coordinator's sign-off. */
	signOffs: { person: string; job: string }[];
	/** New feedback about the hub nobody has sorted (0 for anyone who cannot sort it). */
	feedback?: number;
	/** Library documents flagged as out of date (0 for anyone who cannot answer them). */
	flags?: number;
	/** Sermon clips waiting for the preacher's OK (0 for anyone who cannot give it). */
	clips?: number;
	/**
	 * Shoots whose pictures have sat on one pipeline step for more than seven days after the
	 * shoot (shoots.manage, `shootsForQueue`): title and what waits, as counts. One row each.
	 */
	shoots?: { id: string; title: string; waiting: string; open?: number }[];
	/** The next service day, so gap rows and cover asks on it count as "this Sunday". */
	nextDate?: string;
	/** The live link that tells screens of changes is down, the five-minute jobs are late, or there is no rota yet. */
	sync: 'ok' | 'offline' | 'empty' | 'stale';
	/**
	 * New faults that are stopping someone: the item's name ('' when none) and the words; with an
	 * `id` each is a row of its own, decided in place (`from` is the reporter's first name).
	 */
	faults?: { id?: string; title: string; what: string; from?: string; at?: string }[];
	/**
	 * Open chat reports (team chat step 4, `chat.moderate` while chat is on): one row each, decided in
	 * place (Hide, Keep, Open the room). `place` is the room's place words; the reporter's first name
	 * stays inside the decision. Never pushed or emailed.
	 */
	chatReports?: { id: string; place: string; reason: string; at: string }[];
	/**
	 * "Ask the leaders" threads waiting on a reply (team chat step 5, `chat.moderate` or
	 * `chat.oversee` while chat is on): one row per thread whose newest message is the asker's.
	 * The asker's first name only, never the words. Hub only: never pushed or emailed.
	 */
	chatAsks?: { room: string; who: string; at: string }[];
	/**
	 * Licences renewing within 30 days or past their date (licences.manage): the licence's name and
	 * the days to its renewal (negative once passed). Never a price, account or login.
	 */
	licences?: { name: string; days: number }[];
	/**
	 * Guardians' asks to link a child (guardians.manage, `asksForQueue`): one row each, with what the
	 * guardian typed for the child. Opens /admin/people/children; never an address or a guardian's name.
	 */
	/** Asks to link a child, and (adult) links whose child has turned 18. */
	childAsks?: { id: number; name: string; at: string; adult?: boolean }[];
	/**
	 * Check-in and training answers from Creative-only people, kept in the hub while it keeps the
	 * Creative rota (creative-forms.ts): first name and kind only, the answers on Creative People.
	 */
	creativeForms?: { person: string; kind: 'check-in' | 'training'; at: string }[];
	/** Searches several people made and found nothing for (search.manage). */
	misses?: { words: string; devices: number }[];
	/** Questions the answer card did not help with, on three or more devices (search.manage). */
	gaps?: { words: string; devices: number }[];
	/** Under-18s with no guardian contact on file: rota names (`minors.read` only). */
	noGuardian?: string[];
	/**
	 * Swaps two people agreed, waiting on a coordinator (swaps.approve): the sentence for each,
	 * when they agreed and the day it lapses in words. One row each.
	 */
	swaps?: { id?: string; title: string; agreedAt?: string | null; lapses?: string }[];
	/** Early warnings about the coming day's order of worship (worship-watch.ts, worship.manage). */
	orderAlerts?: { title: string; detail: string; day?: string }[];
	/**
	 * People who pressed "I'm interested" on an invitation and nobody has picked up (rota.read):
	 * first name, the Roster name for the link (null off the Roster), the job or team in words.
	 */
	interests?: { person: string; rota: string | null; job: string }[];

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
	/**
	 * Serving milestones landing on the next service day (`thanks.give` only): first name and
	 * the words ("1 year on the team"), so a leader can say thanks. Never shown to a volunteer.
	 */
	milestones?: { first: string; words: string }[];
	/**
	 * Safeguarding training dates running out soon or already run out (`safeguarding.manage`
	 * only): first names, nothing else. The hub only keeps dates; the policy is the church's.
	 */
	safeguarding?: { soon: string[]; lapsed: string[] };
	/**
	 * People whose email address the mail service says is not reaching them (`mail.problems`):
	 * rota name (for the link) and first name (for the words). Never the address.
	 */
	mailProblems?: { person: string; first: string; kind: 'bounced' | 'complained' }[];
	/** The Creative desk's social work (decision 9): counts only. */
	posts?: number;
	reviews?: number;
	/** The clock for the ages on rows (ms). Default: now. */
	now?: number;
}

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "2h" for the right edge of a row: minutes, hours, then days. '' with no time. */
export function shortAge(iso: string | null | undefined, now: number): string {
	const t = iso ? Date.parse(iso) : NaN;
	if (Number.isNaN(t)) return '';
	const min = Math.max(0, Math.round((now - t) / 60_000));
	if (min < 1) return 'now';
	if (min < 60) return `${min}m`;
	const h = Math.round(min / 60);
	return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
}

/** "20 minutes ago", for the middle of a sentence. '' with no time. */
export function agoWords(iso: string | null | undefined, now: number): string {
	const t = iso ? Date.parse(iso) : NaN;
	if (Number.isNaN(t)) return '';
	const min = Math.max(0, Math.round((now - t) / 60_000));
	if (min < 2) return 'just now';
	if (min < 60) return `${min} minutes ago`;
	const h = Math.round(min / 60);
	if (h < 24) return n(h, 'hour') + ' ago';
	const d = Math.round(h / 24);
	return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** "Camera. Waiting since Sunday.": a sign-up's row, on every team's list. */
export const signupDetail = (e: { job: string; when: string }, now: number): string =>
	[e.job, `Waiting ${sinceWords(e.when, now)}`.trim()].filter(Boolean).join('. ').concat('.');

const askLine = (a?: OpenAsk | null) =>
	a ? ` ${a.asked} asked, ${n(a.hoursLeft, 'hour')} left.` : '';

type Pushed = Omit<QueueItem, 'kind' | 'when' | 'id' | 'decide' | 'waiting'> & {
	decide?: QueueDecide | null;
	when?: QueueWhen;
};

export function adminQueue(q: QueueInput): QueueItem[] {
	const out: Pushed[] = [];
	const now = q.now ?? Date.now();
	if (q.sync !== 'ok') {
		out.push({
			key: 'sync',
			title:
				q.sync === 'empty'
					? 'The hub has no rota yet'
					: q.sync === 'stale'
						? 'The five-minute jobs have not run lately'
						: 'Screens are not hearing about changes',
			detail:
				q.sync === 'empty'
					? 'Add the services on Rota setup; the hub adds Sundays from there.'
					: q.sync === 'stale'
						? 'Planned publishes and cover asks wait until they run. Logs shows when they last ran.'
						: 'Changes still save. Reload to see the latest; it keeps trying.',
			href: q.sync === 'stale' ? '/admin/feedback?show=logs' : '/admin/setup',
			icon: 'clock'
		});
	}
	const faultRows = (q.faults ?? []).filter((f) => f.id);
	for (const f of faultRows) {
		const from = [f.from ? `From ${f.from}` : '', agoWords(f.at, now)].filter(Boolean).join(', ');
		out.push({
			key: 'faults',
			ref: f.id,
			decide: 'fault',
			ago: shortAge(f.at, now),
			title: `${f.title || 'A fault'} is stopping someone`,
			detail: from ? `${f.what} ${from}.` : f.what,
			href: '/my/gear/faults',
			icon: 'alert'
		});
	}
	for (const r of q.chatReports ?? []) {
		out.push({
			key: 'chat',
			ref: r.id,
			decide: 'report',
			ago: shortAge(r.at, now),
			title: `A message ${r.place} was reported`,
			detail: r.reason ? `Reason given: ${r.reason}` : 'No reason given. Read it and decide.',
			href: '/admin/feedback?show=chat',
			icon: 'alert'
		});
	}
	for (const a of q.chatAsks ?? []) {
		out.push({
			key: 'ask',
			ref: a.room,
			ago: a.at ? shortAge(a.at, now) : undefined,
			title: `${a.who || 'Someone'} asked the leaders`,
			detail: 'Waiting for a reply. Only the leaders can read it.',
			href: `/my/chat/r/${encodeURIComponent(a.room)}`,
			icon: 'mail'
		});
	}
	// Faults with no id (an older caller): one row for the kind.
	const bareFaults = (q.faults ?? []).filter((f) => !f.id);
	if (bareFaults.length) {
		const [first] = bareFaults;
		const one = bareFaults.length === 1;
		out.push({
			key: 'faults',
			title: one
				? `${first.title || 'A fault'} is stopping someone`
				: `${bareFaults.length} faults are stopping people`,
			detail: one ? first.what : 'New reports. Open the fault list.',
			href: '/my/gear/faults',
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
			href: one
				? `/admin/people/${encodeURIComponent(first)}#under-18`
				: '/admin/people/safeguarding?view=under-18',
			icon: 'user'
		});
	}
	if (q.milestones?.length) {
		const [first] = q.milestones;
		const one = q.milestones.length === 1;
		out.push({
			key: 'milestones',
			title: one
				? `${first.first}: ${first.words} next Sunday`
				: `${q.milestones.length} serving milestones next Sunday`,
			detail: one
				? 'A good moment to say thanks, from their page under People.'
				: q.milestones
						.slice(0, 3)
						.map((m) => `${m.first}: ${m.words}`)
						.join('. ') + (q.milestones.length > 3 ? ' and others.' : '.'),
			// Thanks are given from a person's page; /admin/thanks only takes the form's POST.
			href: '/my/team/people?team=av&view=roster',
			icon: 'calendar'
		});
	}
	for (const m of q.mailProblems ?? []) {
		out.push({
			key: 'mail',
			title: `${m.first}'s email address isn't reaching them`,
			detail:
				m.kind === 'complained'
					? 'They marked an email as spam, so the hub has stopped emailing them. Check the address, then mark it fixed.'
					: 'The last email bounced. Check the address on their page, then mark it fixed.',
			href: `/admin/people/${encodeURIComponent(m.person)}#email`,
			icon: 'mail'
		});
	}
	const sg = q.safeguarding;
	if (sg && (sg.soon.length || sg.lapsed.length)) {
		const all = [...new Set([...sg.lapsed, ...sg.soon])];
		const one = all.length === 1;
		out.push({
			key: 'safeguarding',
			title: one
				? `${all[0]} has a training date to renew`
				: `${all.length} people have a training date to renew`,
			detail: sg.lapsed.length
				? `${n(sg.lapsed.length, 'date has', 'dates have')} run out, ${sg.soon.length} running out soon.`
				: `${n(sg.soon.length, 'date runs', 'dates run')} out in the next 60 days.`,
			href: '/admin/people/safeguarding',
			icon: 'clock'
		});
	}
	if (q.orderAlerts?.length) {
		const [first] = q.orderAlerts;
		const one = q.orderAlerts.length === 1;
		out.push({
			key: 'order',
			title: one ? first.title : `${q.orderAlerts.length} things to check on the order of worship`,
			detail: one ? first.detail : `Starting with: ${first.title}.`,
			// The day's own Files, where it is read and fixed.
			href: `/my/schedule/${one && first.day ? first.day : 'next'}?tab=files`,
			icon: 'book'
		});
	}
	for (const c of q.cant) {
		const where = [c.job, c.service && serviceName(c.service)].filter(Boolean).join(', ');
		const agreed = c.suggested ? ` ${suggestedWords(c)}.` : '';
		out.push({
			key: 'cant',
			ref: c.gap ?? `${c.date ?? c.day}:${c.person}`,
			gap: c.gap,
			decide: c.gap ? 'gap' : null,
			ago: shortAge(c.at, now),
			title: `${c.person} can't make ${c.day}`,
			detail: c.gap
				? `${where ? `${where}. ` : ''}Find cover.${agreed}${askLine(c.ask)}`
				: `${where ? `${where}. ` : ''}Find cover in the Schedule.`,
			href: c.date ? scheduleWeek(c.date) : SCHEDULE_DESK,
			date: c.date ?? q.nextDate ?? q.weeks[0]?.date,
			icon: 'user'
		});
	}
	for (const s of q.swaps ?? []) {
		const agreed = agoWords(s.agreedAt, now);
		out.push({
			key: 'swaps',
			ref: s.id,
			decide: s.id ? 'swap' : null,
			ago: shortAge(s.agreedAt, now),
			title: s.title,
			detail:
				[agreed ? `Agreed ${agreed}.` : '', s.lapses ? `Lapses ${s.lapses}.` : '']
					.filter(Boolean)
					.join(' ') || 'Approve it to change the rota.',
			href: '/admin#queue',
			icon: 'user'
		});
	}
	for (const o of q.offers) {
		out.push({
			key: 'offers',
			ref: o.id,
			gap: o.gap,
			decide: 'gap',
			ago: shortAge(o.at, now),
			title: `${o.person} offered to do ${o.job}`,
			detail: `${o.day}, ${serviceName(o.service)}. Offered ${agoWords(o.at, now)}.`,
			href: scheduleWeek(o.date),
			date: o.date,
			icon: 'plus'
		});
	}
	for (const l of q.learn ?? []) {
		out.push({
			key: 'learn',
			ref: l.id,
			decide: 'learn',
			ago: shortAge(l.at, now),
			title: `${l.person} asked to learn ${l.job}`,
			detail: `${l.day}. Asked ${agoWords(l.at, now)}.`,
			href: '/admin#queue',
			date: l.date,
			icon: 'book'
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
			href: scheduleWeek(first.date),
			date: first.date,
			icon: 'user'
		});
	}
	for (const t of q.inTurn?.ranOut ?? []) {
		out.push({
			key: 'inturn-out',
			ref: t.gap ?? `${t.date}:${t.job}`,
			gap: t.gap,
			decide: t.gap ? 'gap' : null,
			title: `Nobody said yes to ${t.job} on ${t.day}`,
			detail: 'Everyone who could cover was asked. Find someone by hand.',
			href: scheduleWeek(t.date),
			date: t.date,
			icon: 'user'
		});
	}
	for (const t of q.inTurn?.running ?? []) {
		out.push({
			key: 'inturn',
			ref: t.gap ?? `${t.date}:${t.job}`,
			gap: t.gap,
			decide: t.gap ? 'gap' : null,
			title: `Asking in turn for ${t.job} on ${t.day}`,
			detail: t.asking
				? `${t.asking} is being asked now. Open it to see who else, or stop.`
				: 'The next person is asked in the morning. Open it to see who, or stop.',
			href: scheduleWeek(t.date),
			date: t.date,
			icon: 'clock'
		});
	}
	if (q.open || q.laterOpen !== undefined) {
		for (const g of q.open ?? []) {
			out.push({
				key: 'open',
				ref: g.gap,
				gap: g.gap,
				decide: 'gap',
				title: `${g.job} is open on ${g.day}`,
				detail: `${g.best}.${askLine(g.ask)}`,
				href: scheduleWeek(g.date),
				date: g.date,
				icon: 'calendar'
			});
		}
		if (q.laterOpen) {
			out.push({
				key: 'open',
				ref: 'later',
				when: 'later',
				title: `${q.laterOpen}${q.open?.length ? ' more' : ''} open ${q.laterOpen === 1 ? 'job' : 'jobs'} on later Sundays`,
				detail: 'Each one is listed under Later Sundays.',
				href: '/admin#later',
				icon: 'calendar'
			});
		}
	} else if (q.weeks.length) {
		// A caller with only the counts (no per-job rows): one row for the soonest Sunday.
		const [soonest] = q.weeks;
		const later = q.weeks.slice(1).reduce((sum, w) => sum + w.open, 0);
		out.push({
			key: 'open',
			title: `${n(soonest.open, 'open job')} on ${soonest.day}`,
			detail: later
				? `${later} more on later Sundays. Open the schedule.`
				: 'Open the schedule to fill it.',
			href: scheduleWeek(soonest.date),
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
			href: one
				? `/my/events?tab=manage&crew=${encodeURIComponent(first.id)}`
				: '/my/events?tab=manage',
			date: first.date,
			icon: 'calendar'
		});
	}
	if (q.prep?.length) {
		const [first] = q.prep;
		const one = q.prep.length === 1;
		out.push({
			key: 'prep',
			title: one
				? `${first.what} for ${first.day} is still waiting`
				: `${q.prep.length} things for Sunday are still waiting`,
			detail: one
				? `${first.from ? `From ${first.from}. ` : ''}Due within a day. Tick it when it is in.`
				: `Soonest: ${first.what}, ${first.day}. Each is due within a day.`,
			href: `/my/schedule/${first.sunday}?tab=files`,
			date: first.sunday,
			icon: 'clock'
		});
	}
	if (q.upkeep?.length) {
		const [first] = q.upkeep;
		const one = q.upkeep.length === 1;
		const late = q.upkeep.filter((u) => u.overdue).length;
		out.push({
			key: 'upkeep',
			title: one ? `${first.what} is due` : `${q.upkeep.length} gear jobs are due`,
			detail: one
				? `${first.where}. Anyone on the team can mark it done.`
				: `Soonest: ${first.what}, ${first.where}.${late ? ` ${late} overdue.` : ''}`,
			href: '/my/gear/upkeep',
			icon: 'clock'
		});
	}
	if (q.band?.length) {
		const [first] = q.band;
		const one = q.band.length === 1;
		out.push({
			key: 'band',
			title: one
				? `The ${first.label} band for ${first.day} is not complete`
				: `${q.band.length} band services are not complete`,
			detail: one ? first.words.join('. ') : `Soonest: ${first.label}, ${first.day}.`,
			date: first.date,
			href: `/my/schedule/${first.date}?tab=people`,
			icon: 'calendar'
		});
	}
	if (q.requests?.length) {
		const [first] = q.requests;
		const one = q.requests.length === 1;
		out.push({
			key: 'requests',
			title: one ? `New request: ${first.title}` : `${q.requests.length} new media requests`,
			detail: one
				? 'Someone has asked the Media Team for help. Accept it, or say why not.'
				: `Oldest: ${first.title}. Accept each one, or say why not.`,
			href: '/my/requests?view=board',
			icon: 'mail'
		});
	}
	if (typeof q.enquiries === 'number') {
		if (q.enquiries)
			out.push({
				key: 'enquiries',
				title: n(q.enquiries, 'new sign-up', 'new sign-ups'),
				detail: 'Waiting for an answer.',
				href: '/admin/enquiries',
				icon: 'mail'
			});
	} else {
		for (const e of q.enquiries) {
			out.push({
				key: 'enquiries',
				ref: e.id,
				decide: 'enquiry',
				ago: shortAge(e.when, now),
				// A stranger's interest cools fast: a new sign-up sits in the top group for its
				// first days (flow audit package 5), then waits under Later.
				when: freshEnquiry(e.when, now) ? 'today' : undefined,
				title: `${e.name} signed up`,
				// What for and how long only: contact details stay off the row.
				detail: signupDetail(e, now),
				href: `/admin/enquiries?open=${encodeURIComponent(e.id)}`,
				icon: 'mail'
			});
		}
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
			href: one ? `/admin/people/${encodeURIComponent(first.person)}` : '/my/learn/team?view=board',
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
					: '/my/team/people?team=av&view=roster',
			icon: 'plus'
		});
	}
	if (q.creativeForms?.length) {
		const [first] = q.creativeForms;
		const one = q.creativeForms.length === 1;
		const what = (k: string) => (k === 'training' ? 'what they can do' : 'a check-in');
		out.push({
			key: 'creative-forms',
			ago: shortAge(first.at, now),
			title: one
				? `${first.person.split(' ')[0]} sent ${what(first.kind)}`
				: `${q.creativeForms.length} answers from the Creative rota`,
			detail: one
				? 'Read it on Creative People.'
				: `Starting with ${first.person.split(' ')[0]}. Read them on Creative People.`,
			href: '/my/team/people?team=creative&view=roster#answers',
			icon: 'mail'
		});
	}
	if (q.licences?.length) {
		const [first] = [...q.licences].sort((a, b) => a.days - b.days);
		const one = q.licences.length === 1;
		const when =
			first.days < 0
				? 'is past its renewal date'
				: first.days === 0
					? 'renews today'
					: first.days === 1
						? 'renews tomorrow'
						: `renews in ${first.days} days`;
		out.push({
			key: 'licences',
			title: one ? `${first.name} ${when}` : `${q.licences.length} licences are due for renewal`,
			detail: one
				? 'Whoever looks after it can renew it, then change the date on the list.'
				: `Starting with ${first.name}, which ${when}. Open the list.`,
			href: '/admin/licences',
			icon: 'clock'
		});
	}
	for (const c of q.childAsks ?? []) {
		if (c.adult) {
			out.push({
				key: 'children',
				ref: `adult:${c.id}`,
				ago: shortAge(c.at, now),
				title: `${c.name.split(' ')[0]} has turned 18`,
				detail: 'Do they have their own email now? Nothing changes until you keep or end the link.',
				href: '/admin/people/safeguarding?view=children',
				icon: 'user'
			});
			continue;
		}
		out.push({
			key: 'children',
			ref: String(c.id),
			ago: shortAge(c.at, now),
			title: `A guardian asked to link ${c.name.split(' ')[0]}`,
			detail: "Pick the child's row on the Roster, then say yes. Nobody is emailed.",
			href: '/admin/people/safeguarding?view=children',
			icon: 'user'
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
			href: '/admin/wiki?kind=documents',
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
			href: '/admin/staff#clips',
			icon: 'clock'
		});
	}
	if (q.reviews) {
		out.push({
			key: 'reviews',
			title: n(q.reviews, 'video waiting for review', 'videos waiting for review'),
			detail: 'The newest version has no answer yet.',
			href: '/my/social/reviews',
			icon: 'clock'
		});
	}
	if (q.posts) {
		out.push({
			key: 'posts',
			title: n(q.posts, 'post due this week', 'posts due this week'),
			detail: "On this week's social desk, not posted yet.",
			href: '/my/social',
			icon: 'clock'
		});
	}
	for (const s of q.shoots ?? []) {
		// A shoot within three days with open spots (shoot-reminders.ts): one row, hub only, never pushed.
		if (s.open) {
			const w = shortHandedWords(s.title, s.open);
			out.push({
				key: 'shoots',
				ref: `short:${s.id}`,
				title: w.title,
				detail: w.detail,
				href: '/my/shoots',
				icon: 'clock'
			});
			continue;
		}
		out.push({
			key: 'shoots',
			ref: s.id,
			title: `${s.title} pictures: ${s.waiting}`,
			detail: 'Nothing has moved for over a week. See where it is on the Pipeline.',
			href: `/my/shoots?tab=pipeline#pipe-${encodeURIComponent(s.id)}`,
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
			href: '/admin/feedback?show=search',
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
			href: '/admin/feedback?show=search#gaps',
			icon: 'book'
		});
	}
	// A dated row is this Sunday's up to the next service day, and waits after it.
	const DATED: QueueKey[] = [
		'cant',
		'offers',
		'learn',
		'open',
		'inturn',
		'inturn-out',
		'events',
		'prep'
	];
	const seen = new Map<string, number>();
	const rows = out.map((i) => {
		const base = KIND[i.key];
		const when =
			i.when ??
			(DATED.includes(i.key) && q.nextDate && i.date
				? i.date <= q.nextDate
					? 'sunday'
					: 'later'
				: base.when);
		// Unique ids, even if two rows are about the same thing.
		const raw = i.ref ? `${i.key}:${i.ref}` : i.key;
		const dup = seen.get(raw) ?? 0;
		seen.set(raw, dup + 1);
		return {
			...i,
			id: dup ? `${raw}#${dup}` : raw,
			decide: i.decide ?? null,
			kind: base.kind,
			when,
			waiting: PEOPLE_WAITING.has(i.key)
		};
	});
	return rankWaiting(rows);
}

/**
 * Rows where a person is waiting on a leader: someone who can't make it, a swap, an offer or an
 * ask to learn to answer, someone back after all, a cover ask that ran out, a new enquiry, an Ask the leaders
 * thread, someone who said they are interested, a parent's ask. Everything else is a check
 * (the order of worship, upkeep, training dates, a licence...).
 */
export const PEOPLE_WAITING: ReadonlySet<QueueKey> = new Set<QueueKey>([
	'cant',
	'swaps',
	'offers',
	'learn',
	'back',
	'inturn-out',
	'enquiries',
	'ask',
	'interests',
	'children',
	'band-cant',
	'band-offers',
	'band-swaps',
	'band-signups'
]);

/** How long a new enquiry sits in the top group (flow audit package 5: decided overnight). */
export const FRESH_ENQUIRY_DAYS = 3;

export function freshEnquiry(iso: string | null | undefined, now: number): boolean {
	const t = iso ? Date.parse(iso) : NaN;
	return Number.isFinite(t) && now - t < FRESH_ENQUIRY_DAYS * 86_400_000;
}

/**
 * Inside each group, people who are waiting come before checks; otherwise the order is kept
 * (most urgent first). Stable, so two waiting rows keep their order.
 */
export function rankWaiting<T extends { when: QueueWhen; waiting: boolean }>(rows: T[]): T[] {
	const order = (w: QueueWhen) => QUEUE_WHEN.findIndex((g) => g.when === w);
	return rows
		.map((r, i) => ({ r, i }))
		.sort(
			(a, b) =>
				order(a.r.when) - order(b.r.when) || Number(b.r.waiting) - Number(a.r.waiting) || a.i - b.i
		)
		.map((x) => x.r);
}

/** "Sound" for a slot key (the opened row shows the service), with a special service's own name. */
const jobWords = (slot: string, place?: string): string => {
	const i = SLOT_INFO[slot as SlotKey];
	return i ? (place ? `${i.job}, ${place}` : i.job) : slot;
};

/** One open job as the overview loads it (a subset of `GapSlot`). */
type SourceSlot = QueueSource['weeks'][number]['slots'][number] & { date: string };

const gapKey = (g: { id?: string; slot: string; date: string }) => `${g.id ?? g.date}:${g.slot}`;

const openAsk = (g: SourceSlot, now: number): OpenAsk | null =>
	g.request && (g.request.status === 'open' || g.request.status === 'answering') && g.request.asked
		? {
				asked: g.request.asked,
				hoursLeft: Math.max(
					0,
					Math.round((Date.parse(g.request.expiresAt ?? '') - now) / 3_600_000) || 0
				)
			}
		: null;

/**
 * "Ask in turn" rows from the open jobs: running ones (who is asked now: the last step while it
 * is still open), and ended ones that ran out while the job is still open and nobody is asked.
 */
function inTurnFrom(
	gaps: SourceSlot[],
	day: (iso: string) => string
): NonNullable<QueueInput['inTurn']> {
	const running: NonNullable<QueueInput['inTurn']>['running'] = [];
	const ranOut: NonNullable<QueueInput['inTurn']>['ranOut'] = [];
	for (const g of gaps) {
		const c = g.cascade;
		if (!c) continue;
		const words = {
			date: g.date,
			day: day(g.date),
			job: jobWords(g.slot, g.place),
			gap: gapKey(g)
		};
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

/** "Best fit: Jordan, trained, free that day", or that nobody is. */
function bestWords(g: SourceSlot): string {
	const c = g.candidates?.[0];
	if (!c) return 'Nobody free and trained yet';
	return `Best fit: ${c.name}, ${c.beside ? 'still learning it' : 'trained'}, ${
		c.standby ? 'standby that day' : 'free that day'
	}`;
}

/** The overview data the queue is built from (a subset of what `/admin` loads). */
export interface QueueSource {
	/** `place`: a special service's own name, said in place of the service its seats sit on. */
	confirmCard: { date: string | null; cant: { person: string; slot: string; place?: string }[] };
	weeks: {
		date: string;
		slots: {
			/** The service row's id (`GapSlot.id`). */
			id?: string;
			slot: string;
			place?: string;
			decline?: { person: string; at?: string; suggested?: string; told?: boolean } | null;
			request?: { status: string; asked?: string; expiresAt?: string } | null;
			/** "Ask in turn" for this open job (rota.read pages only). */
			cascade?: { status: string; steps: { name: string; status: string }[] } | null;
			/** Who could cover, best first. */
			candidates?: { name: string; beside?: boolean; standby?: boolean }[];
		}[];
	}[];
	offers: {
		status: string;
		date?: string;
		id?: string;
		serviceId?: string;
		slot?: string;
		person?: string;
		job?: string;
		service?: string;
		createdAt?: string;
	}[];
	signOffs: { person: string; job: string }[];
	/** Only read for people with `rota.edit`: open asks to learn a job (`learnForAdmin`). */
	learn?: {
		id: string;
		person: string;
		job: string;
		jobName: string;
		date: string;
		createdAt: string;
	}[];
	/** New feedback to sort. */
	feedback?: number;
	/** Only read for people with `library.manage`. */
	flags?: number;
	/** Only read for people with `clips.approve`. */
	clips?: number;
	/** Only read for people with `licences.manage`. */
	licences?: { name: string; days: number }[];
	/** Only read for people with `guardians.manage`. */
	childAsks?: { id: number; name: string; at: string; adult?: boolean }[];
	/** Only read for people with `shoots.manage`: shoots stuck on one pipeline step. */
	shoots?: { id: string; title: string; waiting: string; open?: number }[];
	/** Only read for people with `faults.manage`. */
	faults?: { id?: string; title: string; what: string; from?: string; at?: string }[];
	/** Only read for people with `chat.moderate` while chat is on: open chat reports. */
	chatReports?: { id: string; place: string; reason: string; at: string }[];
	/** Only read for chat leaders while chat is on: "Ask the leaders" threads waiting on a reply. */
	chatAsks?: { room: string; who: string; at: string }[];
	/** Only read for people with `search.manage`. */
	misses?: { words: string; devices: number }[];
	/** Answers that did not help on three or more devices (search.manage). */
	gaps?: { words: string; devices: number }[];
	/** Only read for people with `minors.read`. */
	noGuardian?: string[];
	/** Only read for people with `swaps.approve`. */
	swaps?: { id?: string; title: string; agreedAt?: string | null; expiresAt?: string }[];
	/** Only read for people with `worship.manage`. */
	orderAlerts?: { title: string; detail: string; day?: string }[];
	/** Only read for people with `events.manage`: their teams' events still short of crew. */
	events?: { id: string; title: string; date: string; open: number }[];
	/** Only read for people with `prep.manage`: Sunday prep things waiting and due within a day. */
	prep?: { id: string; what: string; from: string; sunday: string }[];
	/** Only read for people with `gear.manage`: upkeep jobs due today or past. */
	upkeep?: { what: string; where: string; overdue: boolean }[];
	/** Only read for people with `band.manage` while the band rota is on: services still short. */
	band?: { date: string; kind: string; name: string; words: string[] }[];
	/** Only read for people with `requests.manage`: new media requests. */
	requests?: { id: string; title: string; kind: string }[];
	/** Only read for people with `rota.read`. */
	interests?: { person: string; rota: string | null; job: string }[];

	/** Only read for people with `rota.read`: "I can make it after all" in the last week. */
	back?: { person: string; date: string; job: string }[];
	/** Only read for people with `social.youth.approve` while the youth switch is on. */
	youth?: { waiting: string[]; endedPosted: number };
	/** Only read for people with `thanks.give`. */
	milestones?: { first: string; words: string }[];
	/** Only read for people with `safeguarding.manage`. */
	safeguarding?: { soon: string[]; lapsed: string[] };
	/** Only read for people with `mail.problems`. */
	mailProblems?: { person: string; first: string; kind: 'bounced' | 'complained' }[];
}

/**
 * The queue's input from the overview data: the one rule, used by the overview page and by the
 * top rail's "Needs you" count so the two can never disagree. `day` writes a date in words
 * (the page's `fmtDay`; the count does not use the words).
 */
export function queueInputFrom(
	d: QueueSource,
	o: {
		/**
		 * New enquiries still unanswered (the page leaves out the ones answered this visit): the
		 * list gives a row each, a bare count one row for the kind.
		 */
		enquiries: number | { id: string; name: string; job: string; when: string }[];
		day: (iso: string) => string;
		sync: QueueInput['sync'];
		/** The clock for ages and hours left (ms). Default: now. */
		now?: number;
		/**
		 * The Leaders desk the rows are for (default AV): "can't make it", sign-off and "I can make
		 * it after all" rows are cut to that team's jobs (rota-teams.ts). The open jobs come in
		 * already cut (`scheduleData`/`overviewData` read one desk's slots).
		 */
		desk?: LeaderTeam;
	}
): QueueInput {
	const now = o.now ?? Date.now();
	const desk = o.desk ?? 'av';
	const gaps: SourceSlot[] = d.weeks.flatMap((w) => w.slots.map((s) => ({ ...s, date: w.date })));
	const next = d.confirmCard.date ?? d.weeks[0]?.date;
	// People who said they can't make it, unless the gap list already says so. One desk's jobs:
	// Photo and Video "can't make it" rows are on the Creative desk (creative-desk.ts).
	const cants = d.confirmCard.cant.filter(
		(p) =>
			slotTeam(p.slot) === desk &&
			!d.weeks.some(
				(w) =>
					w.date === d.confirmCard.date &&
					w.slots.some((s) => s.slot === p.slot && s.decline?.person === p.person)
			)
	);
	const where = (slot: string, place?: string) => {
		const i = SLOT_INFO[slot as SlotKey];
		return i ? { job: i.job, service: place ?? i.service } : { job: slot, service: place ?? '' };
	};
	const placeAt = new Map(gaps.map((g) => [gapKey(g), g.place]));
	const inTurn = inTurnFrom(gaps, o.day);
	// One open job, one row: these already have theirs.
	const taken = new Set<string>([
		...gaps.filter((g) => g.decline).map(gapKey),
		...inTurn.running.map((t) => t.gap ?? ''),
		...inTurn.ranOut.map((t) => t.gap ?? '')
	]);
	const offers = d.offers
		.filter((x) => x.status === 'open' && x.id && x.date)
		.map((x) => ({
			id: x.id!,
			person: x.person ?? '',
			job: x.job ?? where(x.slot ?? '').job,
			service:
				placeAt.get(`${x.serviceId ?? x.date}:${x.slot ?? ''}`) ??
				x.service ??
				where(x.slot ?? '').service,
			date: x.date!,
			day: o.day(x.date!),
			gap: `${x.serviceId ?? x.date}:${x.slot ?? ''}`,
			at: x.createdAt ?? ''
		}))
		// A job someone gave up or that is being asked in turn keeps that row; its offers show
		// inside the decision.
		.filter((x) => !taken.has(x.gap))
		.sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
	for (const x of offers) taken.add(x.gap);
	const plain = gaps.filter((g) => !taken.has(gapKey(g)));
	return {
		cant: [
			...gaps
				.filter((s) => s.decline)
				.map((s) => ({
					person: s.decline!.person,
					day: o.day(s.date),
					date: s.date,
					gap: gapKey(s),
					...where(s.slot, s.place),
					at: s.decline!.at,
					suggested: s.decline!.suggested || undefined,
					told: s.decline!.told || undefined,
					ask: openAsk(s, now)
				})),
			...cants.map((p) => ({
				person: p.person,
				day: o.day(d.confirmCard.date ?? ''),
				date: d.confirmCard.date ?? undefined,
				...where(p.slot, p.place)
			}))
		],
		asked: gaps.filter((s) => s.request?.status === 'open').length,
		inTurn,
		offers,
		weeks: d.weeks.map((w) => ({ date: w.date, day: o.day(w.date), open: w.slots.length })),
		open: plain
			.filter((g) => g.date === next)
			.map((g) => ({
				gap: gapKey(g),
				date: g.date,
				day: o.day(g.date),
				job: jobWords(g.slot, g.place),
				best: bestWords(g),
				ask: openAsk(g, now)
			})),
		laterOpen: plain.filter((g) => g.date !== next).length,
		events: (d.events ?? []).map((e) => ({ ...e, day: o.day(e.date) })),
		prep: (d.prep ?? []).map((p) => ({ ...p, day: o.day(p.sunday) })),
		upkeep: d.upkeep ?? [],
		band: (d.band ?? []).map((b) => ({
			date: b.date,
			day: o.day(b.date),
			label: b.name || bandKindLabel(b.kind),
			words: b.words
		})),
		enquiries: o.enquiries,
		// One desk's asks to learn: by the job's team.
		learn: (d.learn ?? [])
			.filter((l) => jobTeam(l.job) === desk)
			.map((l) => ({
				id: l.id,
				person: l.person,
				job: l.jobName,
				date: l.date,
				day: o.day(l.date),
				at: l.createdAt
			})),
		// One desk's sign-offs: Photo and Video on the Creative desk.
		signOffs: d.signOffs.filter((x) => jobWordTeam(x.job) === desk),
		requests: d.requests ?? [],
		feedback: d.feedback ?? 0,
		flags: d.flags ?? 0,
		clips: d.clips ?? 0,
		licences: d.licences ?? [],
		childAsks: d.childAsks ?? [],
		shoots: d.shoots ?? [],
		nextDate: d.confirmCard.date ?? undefined,
		sync: o.sync,
		faults: d.faults ?? [],
		chatReports: d.chatReports ?? [],
		chatAsks: d.chatAsks ?? [],
		misses: d.misses ?? [],
		gaps: d.gaps ?? [],
		noGuardian: d.noGuardian ?? [],
		swaps: (d.swaps ?? []).map((s) => ({
			id: s.id,
			title: s.title,
			agreedAt: s.agreedAt,
			lapses: s.expiresAt ? o.day(s.expiresAt.slice(0, 10)) : undefined
		})),
		orderAlerts: d.orderAlerts ?? [],
		interests: d.interests ?? [],
		back: (d.back ?? [])
			.filter((b) => jobWordTeam(b.job) === desk)
			.map((b) => ({ ...b, day: o.day(b.date) })),
		youth: d.youth ?? { waiting: [], endedPosted: 0 },
		milestones: d.milestones ?? [],
		safeguarding: d.safeguarding ?? { soon: [], lapsed: [] },
		mailProblems: d.mailProblems ?? [],
		now
	};
}

/**
 * The rows the open pane counts ("3 of 16"), the same rows the page's own "16 things" counts: every
 * row that is not put off, in the order of its groups, folded checks and a folded "Later" included.
 * Only a filter (`only`, the Show menu) narrows it, and then the figure is the filtered list's own.
 */
export function countedRows<T extends { when: QueueWhen }>(
	items: readonly T[],
	only: QueueWhen | null
): T[] {
	return QUEUE_WHEN.filter((g) => !only || g.when === only).flatMap((g) =>
		items.filter((i) => i.when === g.when)
	);
}
