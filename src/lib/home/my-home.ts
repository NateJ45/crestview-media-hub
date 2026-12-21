// The volunteer home `/my` (calmer hub step 2, docs/CALMER-HUB-TAKE.md): one calm page for a person
// across every team they are on. This file is the whole of its logic, pure, so the page only draws:
//
//   Pending             one card per DATE that waits on the person, whichever team asked (an AV or
//                       Creative job, a band seat, the choir's "Can you sing?", a cover ask)
//                       ("Split" answers each ask on it by itself: `splitCard`)
//   Confirmed           the dates they are on, one row per date
//   Open places         jobs they are trained for that nobody holds (not built here: it is the
//                       existing OpenJob list)
//   a month calendar    filled = on, ring = waiting for an answer, struck through = away; pressing a
//                       day marks it away (`dayPlans` says what they already have on it)
//
// Nothing here writes. An answer is a `Post`: the existing form action (`/my?/confirm`,
// `/worship-team/band?/confirm`, `/worship-team?/sing`, `/my?/answer`) with its fields, and the
// person is always the signed-in one on the server, never a field. "Accept all" is the unique
// posts of every waiting card; a date before `from` (today, or tomorrow once today's services
// are over) never waits for an answer.
import { jobName, serviceName } from '#lib/catalog.js';
import { withAmPm } from '#lib/team.js';
import { serviceMinutes } from '#lib/service-status.js';
import { slotTeam } from '#lib/slots.js';
import { isDesk, type SeatTeam } from '#lib/team-pick.js';
import { TEAM_LABELS } from '#lib/teams.js';
import type { AwayMonth, DayPlan } from '#lib/away-days.js';
import type { BandSeatIn } from '#lib/coming-up.js';
import type { HandedBack, SundayCard } from '#lib/server/team-sundays.js';
import type { MyRequest } from '#lib/server/requests.js';
import { TOLD, askKey, type CantState, type WorshipAsk } from '#lib/cant-words.js';

export type Team = SeatTeam | 'worship';

/** The words a team wears beside a job (the workspace names; the band and choir are Worship). */
export const TEAM_WORDS = { av: 'AV Team', creative: 'Creative', band: 'Band', choir: 'Choir' };

/** One place a date's page lives: the service page, `/my/schedule/<date>` (calmer hub step 4). */
export const dateHref = (date: string): string => `/my/schedule/${date.slice(0, 10)}`;

/** The shoots of a date, on its own page. */
export const shootsAt = (date: string): string => `${dateHref(date)}?tab=shoots`;

/** A shoot the person has a spot on, for the card of its date. */
export interface HomeShoot {
	id: string;
	date: string;
	title: string;
	/** "2:00 pm, Sanctuary" */
	sub: string;
}

/** The music of a date's service, under its order. */
export const musicAt = (date: string): string => `${dateHref(date)}?tab=order#music`;

/** A form action and its fields. The signed-in person is never one of them. */
export interface Post {
	url: string;
	fields: Record<string, string>;
}

export interface WaitItem {
	key: string;
	kind: 'job' | 'band' | 'choir' | 'cover';
	team: Team;
	/** "Sound", "Keys". */
	name: string;
	/** "AV Team", "Band", "Asked by Pat". */
	tag: string;
	/** The colour key beside the name: a job tone, or `worship`. */
	tone: string;
	accept: Post;
	/** The service and time this ask is for ("Traditional, 11:00 am"). */
	when: string;
	/** The AV or Creative row behind it, when "I can't" opens the leaders' form. */
	av: SundayCard | null;
	/** What "Can't make it" posts for this item; an AV or Creative job opens the leaders' form instead. */
	decline: Post | null;
}

export interface AnswerCard {
	/** yyyy-MM-dd */
	date: string;
	/** "Christmas Eve, 5:00 pm": the services the waiting jobs are on. */
	when: string;
	items: WaitItem[];
	/** The AV or Creative row behind the card, when one of its jobs waits (opens "Can't make it"). */
	av: SundayCard | null;
}

export interface BandSeatWithTime extends BandSeatIn {
	/** "11:00", or null when the service has no usual time. */
	time: string | null;
	/** The rehearsal in words ("Thu 7:00 pm"), or '' when there is none. */
	rehearsal?: string;
}

export interface HomeIn {
	/** The first day that can still be answered. */
	from: string;
	/**
	 * The church's today. `from` moves to tomorrow once today's services are over, but an event or a
	 * shoot later today is still ahead of them, so those two count from here. Defaults to `from`.
	 */
	today?: string;
	cards: SundayCard[];
	handed: HandedBack[];
	band: BandSeatWithTime[];
	/** A choir member's own answer for the Sunday the choir sings; null when not on the choir. */
	choir: { date: string; answer: '' | 'yes' | 'no'; when: string } | null;
	requests: MyRequest[];
	events: { id: string; title: string; date: string; roles: string[] }[];
	/** Shoots the person has a spot on. */
	shoots?: HomeShoot[];
}

const day = (d: string) => d.slice(0, 10);

function jobWhen(c: SundayCard): string {
	if (c.special && c.note) return c.note;
	const lines = c.jobs
		.map(
			(j) =>
				`${serviceName(j.service, c.special ? undefined : c.date)}${j.time ? `, ${withAmPm(j.time)}` : ''}`
		)
		.filter((v, i, a) => a.indexOf(v) === i);
	return lines.join('; ');
}

const bandWhen = (b: BandSeatWithTime) =>
	`${serviceName(b.name, b.date)}${b.time ? `, ${withAmPm(b.time)}` : ''}`;

const requestWhen = (r: MyRequest) =>
	r.special && r.note
		? r.note
		: `${serviceName(r.service, r.date)}${r.time ? `, ${r.service === 'Both services' ? 'from ' : ''}${withAmPm(r.time)}` : ''}`;

const joinWhen = (parts: string[]) => parts.filter((v, i, a) => v && a.indexOf(v) === i).join('; ');

/** One card per date that waits on the person, soonest first. Never a date before `from`. */
export function answerCards(i: HomeIn): AnswerCard[] {
	const byDate = new Map<string, AnswerCard & { parts: string[] }>();
	const card = (date: string) => {
		let c = byDate.get(date);
		if (!c) {
			c = { date, when: '', items: [], av: null, parts: [] };
			byDate.set(date, c);
		}
		return c;
	};
	for (const c of i.cards) {
		const date = day(c.date);
		if (date < i.from || c.away || !c.jobs.length || c.confirmed) continue;
		const k = card(date);
		// A team added in the hub answers for itself: its card never opens the leaders' form.
		const own = c.jobs.some((j) => !isDesk(slotTeam(j.slot)));
		if (!own) k.av = c;
		const when = jobWhen(c);
		k.parts.push(when);
		for (const j of c.jobs) {
			const team = slotTeam(j.slot);
			k.items.push({
				key: `job:${c.id}:${j.slot}`,
				kind: 'job',
				team,
				name: jobName(j.role),
				tag: isDesk(team) ? TEAM_WORDS[team] : (TEAM_LABELS[team] ?? team),
				tone: j.tone,
				accept: { url: '/my?/confirm', fields: { id: c.id } },
				decline: own ? { url: '/my?/cantPart', fields: { id: c.id } } : null,
				when,
				av: own ? null : c
			});
		}
	}
	for (const b of i.band) {
		const date = day(b.date);
		if (date < i.from || b.declined || b.confirmed) continue;
		const k = card(date);
		k.parts.push(bandWhen(b));
		k.items.push({
			key: `band:${b.serviceKey}:${b.position}`,
			kind: 'band',
			team: 'worship',
			name: b.position,
			tag: b.rehearsal ? `${TEAM_WORDS.band}, rehearsal ${b.rehearsal}` : TEAM_WORDS.band,
			tone: 'worship',
			accept: { url: '/worship-team/band?/confirm', fields: { serviceKey: b.serviceKey } },
			decline: { url: '/worship-team/band?/decline', fields: { serviceKey: b.serviceKey } },
			when: bandWhen(b),
			av: null
		});
	}
	const ch = i.choir;
	if (ch && !ch.answer && day(ch.date) >= i.from) {
		const k = card(day(ch.date));
		k.parts.push(ch.when);
		k.items.push({
			key: `choir:${ch.date}`,
			kind: 'choir',
			team: 'worship',
			name: 'Choir',
			tag: 'Can you sing?',
			tone: 'worship',
			accept: { url: '/worship-team?/sing', fields: { date: day(ch.date), answer: 'yes' } },
			decline: { url: '/worship-team?/sing', fields: { date: day(ch.date), answer: 'no' } },
			when: ch.when,
			av: null
		});
	}
	for (const r of i.requests) {
		const date = day(r.date);
		if (date < i.from) continue;
		const k = card(date);
		k.parts.push(requestWhen(r));
		k.items.push({
			key: `cover:${r.id}`,
			kind: 'cover',
			team: slotTeam(r.slot),
			name: r.job,
			tag: r.suggested ? `${r.askedBy} suggested you` : `${r.askedBy} asked you to cover`,
			tone: r.tone,
			accept: { url: '/my?/answer', fields: { request: r.id, answer: 'yes' } },
			decline: { url: '/my?/answer', fields: { request: r.id, answer: 'no' } },
			when: requestWhen(r),
			av: null
		});
	}
	return [...byDate.values()]
		.sort((a, b) => a.date.localeCompare(b.date))
		.map(({ parts, ...c }) => ({ ...c, when: joinWhen(parts) }));
}

/** The posts that answer yes to these cards: each distinct post once (one confirm covers a row's jobs). */
export function acceptPlan(cards: AnswerCard[]): Post[] {
	const seen = new Set<string>();
	const out: Post[] = [];
	for (const c of cards)
		for (const it of c.items) {
			const k = JSON.stringify([it.accept.url, it.accept.fields]);
			if (seen.has(k)) continue;
			seen.add(k);
			out.push(it.accept);
		}
	return out;
}

/**
 * "Split": each ask on a card as a card of its own, so one can be a yes and the next a no. Jobs that
 * one answer covers (every job on a rota row, two seats in one service) stay together, because that
 * is how they are answered. One part back means there is nothing to split.
 */
export function splitCard(card: AnswerCard): AnswerCard[] {
	const parts = new Map<string, AnswerCard>();
	for (const it of card.items) {
		const k = JSON.stringify([it.accept.url, it.accept.fields]);
		const p = parts.get(k);
		if (p) p.items.push(it);
		else parts.set(k, { date: card.date, when: it.when, items: [it], av: it.av });
	}
	return [...parts.values()];
}

/** The band seats and choir Sundays on a card: what the worship leaders' part of "I can't" asks about. */
export function worshipAsks(card: AnswerCard): { ask: WorshipAsk; what: string }[] {
	const out = new Map<string, { ask: WorshipAsk; what: string }>();
	for (const it of card.items) {
		const f = it.decline?.fields;
		if (!f) continue;
		const ask: WorshipAsk | null =
			it.kind === 'band'
				? { kind: 'band', serviceKey: f.serviceKey }
				: it.kind === 'choir'
					? { kind: 'choir', date: f.date }
					: null;
		if (!ask) continue;
		const what = it.kind === 'band' ? [it.name, it.when].filter(Boolean).join(', ') : 'the choir';
		if (!out.has(askKey(ask))) out.set(askKey(ask), { ask, what });
	}
	return [...out.values()];
}

/** The declines with what the person gave for each: a reason, and who could do it instead. */
export function declineWith(posts: Post[], given: CantState): Post[] {
	return posts.map((p) => {
		const ask: WorshipAsk | null =
			p.url === '/worship-team/band?/decline'
				? { kind: 'band', serviceKey: p.fields.serviceKey }
				: p.url === '/worship-team?/sing'
					? { kind: 'choir', date: p.fields.date }
					: null;
		if (!ask) return p;
		const suggest = given.picks[askKey(ask)] ?? '';
		const reason = given.reason.trim();
		return {
			url: p.url,
			fields: {
				...p.fields,
				told: String(TOLD),
				...(reason ? { reason } : {}),
				...(suggest ? { suggest } : {})
			}
		};
	});
}

/** What "Can't make it" does for one card: the leaders' form for the AV row (if any), then these posts. */
export function declinePlan(card: AnswerCard): { sheet: SundayCard | null; posts: Post[] } {
	const seen = new Set<string>();
	const posts: Post[] = [];
	for (const it of card.items) {
		if (!it.decline) continue;
		const k = JSON.stringify([it.decline.url, it.decline.fields]);
		if (seen.has(k)) continue;
		seen.add(k);
		posts.push(it.decline);
	}
	return { sheet: card.av, posts };
}

// ---------- Coming up ----------

export type ComingState =
	'yes' | 'standby' | 'learning' | 'watching' | 'handed' | 'event' | 'shoot';

export interface ComingRow {
	key: string;
	date: string;
	/** "ProPresenter, Keys" */
	title: string;
	/** "Contemporary, 9:00 am" */
	sub: string;
	state: ComingState;
	/** The word beside the dot: "Yes", "Handed back". Empty when the title already says it. */
	words: string;
	/** A job handed back that is still open: "I can make it" posts this. */
	back: string | null;
	/** When to be there ("8:30 am"), for the lead card; null when no job has a time. */
	arrive: string | null;
	/** First names of the others on that day, for the lead card. */
	others: string[];
	/** Where the row goes: the date's page, or the shoot list for a day with only a shoot on it. */
	href: string;
	/** The Sunday card behind a yes, so "I can't make it" can open the leaders' form; null otherwise. */
	cardId: string | null;
	/** A service they said yes to is on this date (a job, a band seat or the choir), whatever else is too. */
	service?: boolean;
}

const STATE_ORDER: ComingState[] = [
	'handed',
	'standby',
	'learning',
	'watching',
	'event',
	'shoot',
	'yes'
];
const WORDS: Record<ComingState, string> = {
	yes: 'Yes',
	standby: '',
	learning: '',
	watching: 'Watching',
	handed: 'Handed back',
	event: 'On',
	shoot: 'On'
};

/** The dates the person is on (answered yes, standing by, learning, handed back), one row per date. */
export function comingUp(i: HomeIn): ComingRow[] {
	const rows = new Map<
		string,
		{
			titles: string[];
			subs: string[];
			states: ComingState[];
			back: string | null;
			arrive: string | null;
			others: string[];
			cardId: string | null;
			href: string | null;
		}
	>();
	// A job handed back is its own row, so a date that is half yes and half handed back says both.
	const at = (date: string, handed: boolean) => {
		const k = `${date}|${handed ? 1 : 0}`;
		let r = rows.get(k);
		if (!r)
			rows.set(
				k,
				(r = {
					titles: [],
					subs: [],
					states: [],
					back: null,
					arrive: null,
					others: [],
					cardId: null,
					href: null
				})
			);
		return r;
	};
	const add = (date: string, title: string, sub: string, state: ComingState) => {
		const r = at(date, state === 'handed');
		if (title && !r.titles.includes(title)) r.titles.push(title);
		if (sub && !r.subs.includes(sub)) r.subs.push(sub);
		r.states.push(state);
		return r;
	};
	const arrives = new Map<string, string>();
	for (const c of i.cards) {
		const date = day(c.date);
		if (date < i.from) continue;
		if (c.shadow) {
			add(
				date,
				c.shadow.job,
				c.shadow.buddy ? `With ${c.shadow.buddy}` : 'Your first Sunday',
				'watching'
			);
		} else if (c.jobs.length && !c.away) {
			if (c.confirmed) {
				const r = add(
					date,
					[...new Set(c.jobs.map((j) => jobName(j.role)))].join(', '),
					jobWhen(c),
					'yes'
				);
				// Times are a 12-hour clock without am/pm: "10:15" is not before "8:15" as text. Two rows on
				// one date (a Sunday and a special service) give the earliest of all of them.
				const times = c.jobs.map((j) => j.arrive).filter((t): t is string => !!t);
				const was = arrives.get(date);
				if (was) times.push(was);
				if (times.length) {
					const first = times.sort((x, y) => serviceMinutes(x) - serviceMinutes(y))[0];
					arrives.set(date, first);
					r.arrive = withAmPm(first);
				}
				r.others = c.others ?? [];
				r.cardId = c.id;
			}
		} else if (!c.away && (c.standby || c.learning)) {
			add(
				date,
				c.learning ? 'Learning' : 'On standby',
				c.when,
				c.learning ? 'learning' : 'standby'
			);
		}
	}
	const bandByDate = new Map<string, BandSeatWithTime[]>();
	for (const b of i.band)
		if (day(b.date) >= i.from && !b.declined && b.confirmed)
			bandByDate.set(day(b.date), [...(bandByDate.get(day(b.date)) ?? []), b]);
	for (const [date, seats] of bandByDate)
		add(
			date,
			[...new Set(seats.map((b) => b.position))].join(', '),
			joinWhen(seats.map(bandWhen)),
			'yes'
		);
	if (i.choir?.answer === 'yes' && day(i.choir.date) >= i.from)
		add(day(i.choir.date), 'Choir', i.choir.when, 'yes');
	for (const h of i.handed) {
		if (day(h.date) < i.from) continue;
		const r = add(day(h.date), jobName(h.role), h.when, 'handed');
		if (h.coveredBy === null) r.back = h.id;
	}
	const keep = i.today ?? i.from;
	for (const e of i.events) {
		if (day(e.date) < keep) continue;
		add(day(e.date), e.title, e.roles.join(', '), 'event');
	}
	// A shoot on a date they already have a row for is a line on that row (`shootsOn`); on any other day
	// it is a date of its own.
	for (const s of i.shoots ?? []) {
		const date = day(s.date);
		const row = rows.get(`${date}|0`);
		if (date < keep || (row && !row.href)) continue;
		if (i.cards.some((c) => day(c.date) === date && c.jobs.length && !c.away)) continue;
		add(date, s.title, s.sub, 'shoot').href ??= `/my/shoots?open=${encodeURIComponent(s.id)}`;
	}
	return [...rows.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([k, r]) => {
			const date = k.slice(0, 10);
			const state = STATE_ORDER.find((s) => r.states.includes(s)) ?? 'yes';
			return {
				key: `coming:${k}`,
				date,
				title: r.titles.join(', '),
				sub: r.subs.join('; '),
				state,
				words: WORDS[state],
				back: r.back,
				arrive: r.arrive,
				others: r.others,
				href: r.href ?? dateHref(date),
				cardId: r.cardId,
				service: r.states.includes('yes')
			};
		});
}

/**
 * The date "You are next on" is about: the soonest service they said yes to, whichever team it is
 * (a band seat or the choir counts, and so does a date that also has an event or a shoot on it).
 * Never a request, a handed-back job or a shoot with no service.
 */
export const leadOf = (rows: readonly ComingRow[]): ComingRow | null =>
	rows.find((r) => r.state === 'yes' || r.service) ?? null;

/** Shoots by date, for the card and row of that date. */
export function shootsOn(shoots: readonly HomeShoot[]): Map<string, HomeShoot[]> {
	const by = new Map<string, HomeShoot[]>();
	for (const s of shoots) by.set(day(s.date), [...(by.get(day(s.date)) ?? []), s]);
	return by;
}

// ---------- The month ----------

export type Mark = 'on' | 'wait' | 'away';

/**
 * The marks for the calendar: waiting beats on; away (struck through) beats both. `held` are the days
 * they hold an AV or Creative job on: a stretch never takes those (the job stays theirs), so they keep
 * their own mark inside one.
 */
export function marks(
	cards: AnswerCard[],
	coming: ComingRow[],
	away: Iterable<string>,
	held: ReadonlySet<string> = new Set()
): Map<string, Mark> {
	const m = new Map<string, Mark>();
	for (const c of coming) if (c.state !== 'handed') m.set(c.date, 'on');
	for (const c of cards) m.set(c.date, 'wait');
	for (const d of held) if (!m.has(d)) m.set(d, 'on');
	for (const d of away) if (!held.has(d)) m.set(d, 'away');
	return m;
}

/**
 * What the person already has on each day, for the month's words and for the clash it names before a
 * day is marked away. The server's `busy` covers a year of jobs and band seats; the rest is what this
 * page already shows (an ask to cover, the choir, an event, a shoot, a team's own place).
 */
export function dayPlans(
	busy: AwayMonth['busy'],
	cards: AnswerCard[],
	coming: ComingRow[],
	shoots: readonly HomeShoot[] = []
): Map<string, DayPlan> {
	const by = new Map<string, { words: string[]; rowId: string | null; href: string }>();
	const add = (date: string, words: string, rowId: string | null = null, href = dateHref(date)) => {
		const p = by.get(date) ?? { words: [], rowId: null, href };
		if (words && !p.words.includes(words)) p.words.push(words);
		p.rowId ??= rowId;
		by.set(date, p);
	};
	for (const b of busy) add(b.date, b.words, b.rowId);
	const known = new Set(busy.map((b) => b.date));
	for (const c of cards)
		for (const it of c.items)
			if (it.kind === 'cover') add(c.date, `${it.name}, ${it.tag}`);
			else if (it.kind === 'choir' || !known.has(c.date)) add(c.date, it.name);
	for (const r of coming)
		if (r.state !== 'handed' && (r.state !== 'yes' || !known.has(r.date)))
			add(r.date, r.title, null, r.href);
	for (const s of shoots) add(day(s.date), s.title);
	return new Map([...by].map(([d, p]) => [d, { ...p, words: p.words.join(', ') }]));
}

export interface MonthCell {
	/** yyyy-MM-dd, or null for a blank before the 1st. */
	date: string | null;
	day: number;
	mark: Mark | null;
	today: boolean;
}

/** One month as Sunday-first rows of seven; `ym` is "2026-12". */
export function monthGrid(ym: string, marked: Map<string, Mark>, today: string): MonthCell[][] {
	const [y, mo] = ym.split('-').map(Number);
	const first = new Date(Date.UTC(y, mo - 1, 1, 12));
	const lead = first.getUTCDay();
	const days = new Date(Date.UTC(y, mo, 0, 12)).getUTCDate();
	const cells: MonthCell[] = [];
	for (let n = 0; n < lead; n++) cells.push({ date: null, day: 0, mark: null, today: false });
	for (let d = 1; d <= days; d++) {
		const iso = `${ym}-${String(d).padStart(2, '0')}`;
		cells.push({ date: iso, day: d, mark: marked.get(iso) ?? null, today: iso === today });
	}
	while (cells.length % 7) cells.push({ date: null, day: 0, mark: null, today: false });
	const rows: MonthCell[][] = [];
	for (let n = 0; n < cells.length; n += 7) rows.push(cells.slice(n, n + 7));
	return rows;
}

/** "2026-12" shifted by `by` months. */
export function shiftMonth(ym: string, by: number): string {
	const [y, m] = ym.split('-').map(Number);
	const d = new Date(Date.UTC(y, m - 1 + by, 1, 12));
	return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "December 2026" */
export function monthWords(ym: string): string {
	return new Date(`${ym}-01T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

// ---------- Words ----------

/** The one true line under the greeting. */
export function homeLine(waiting: number, onSoon: number): string {
	if (waiting === 1) return 'One date is waiting for your answer.';
	if (waiting > 1) return `${waiting === 2 ? 'Two' : waiting} dates are waiting for your answer.`;
	return onSoon ? '' : 'Nothing is waiting for you.';
}

/** "Thu, Dec 24": the date as a card heads it, in the order the rest of the hub writes dates. */
export function cardDate(iso: string): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	}).formatToParts(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
	const get = (t: string) => parts.find((x) => x.type === t)?.value ?? '';
	return `${get('weekday')}, ${get('month')} ${get('day')}`;
}

/**
 * The post that takes an answer back, or null when it cannot be taken back from here (a cover ask
 * that filled the slot). The same existing actions say the other thing.
 */
export function undoPost(p: Post): Post | null {
	switch (p.url) {
		case '/my?/confirm':
			return { url: '/my?/unconfirm', fields: p.fields };
		case '/worship-team/band?/confirm':
		case '/worship-team/band?/decline':
			return { url: p.url, fields: { serviceKey: p.fields.serviceKey, on: 'no' } };
		case '/worship-team?/sing':
			return { url: p.url, fields: { date: p.fields.date, answer: 'clear' } };
		default:
			return null;
	}
}
