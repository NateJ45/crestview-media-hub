// Reads for the team area: a volunteer's Sundays (with the get-ready card) and the whole
// team for the next service day. Everything comes from the D1 mirror of the Sheet.
import type { Checklist, Service, Setup, SlotKey } from '#lib/rota-types.js';
import { jobRoom, roomFor, serviceName, jobArrive } from '#lib/catalog.js';
import { NOT_NEEDED } from '#lib/rota-types.js';
import {
	allSlots,
	isExtraSlot,
	serviceSlots,
	servicesOn,
	specialRoom,
	storedServices
} from '#lib/slots.js';
import { finishedToday, serviceDayFor } from '#lib/service-day.js';
import { serviceMinutes } from '#lib/service-status.js';
import {
	JOBS,
	inDays,
	jobsOf,
	minusMinutes,
	serviceTime,
	withAmPm,
	type JobService,
	type JobTone,
	type ServiceName
} from '#lib/team.js';
import {
	addDays,
	getMeta,
	listChecklists,
	servicesInRange,
	stepIdAt,
	stepKey,
	sundaysFor,
	ticksFrom
} from './db.js';
import {
	confirmationsBetween,
	confirmationsOfFrom,
	isConfirmed,
	slotStates,
	type ConfirmationRow
} from './confirmations.js';
import { sundayCover, type SundayCover } from '#lib/sunday-cover.js';

export interface MyJob {
	slot: SlotKey;
	role: string;
	service: JobService;
	tone: JobTone;
	/** "11:00", or null on a special service (its note has the time). Photo and Video: the earlier service. */
	time: string | null;
	/** Photo and Video only (whole Sunday): the later service's time, so both are shown. */
	also?: string | null;
	/** When to arrive: the checklist's minutes, else the job's; null with no time. */
	arrive: string | null;
	room: string;
}

export interface SundayCard {
	id: string;
	date: string;
	special: boolean;
	note: string;
	jobs: MyJob[];
	standby: boolean;
	learning: boolean;
	away: boolean;
	/** "In 8 days" */
	when: string;
	/** They said "I'll be there" and still hold the jobs they said it for. */
	confirmed: boolean;
	/** A stored yes that no longer counts (their jobs on the row changed): "Say it again?". */
	lapsed?: boolean;
	/** A newcomer's planned first Sunday (no rota job yet): what they will watch, and with whom. */
	shadow?: { job: string; buddy: string };
	/** First names of the others on the rota that day (never the reader), for the home lead card. */
	others?: string[];
}

function checklistFor(lists: Checklist[], service: string, role: string) {
	return lists.find((c) => c.service === service && c.role === role) ?? null;
}

/**
 * Photo and Video cover both services: arrive for the earlier one (the swap date flips which that
 * is), and `also` carries the later one so the ticket and the calendar show both.
 */
function wholeSundayJob(
	j: ReturnType<typeof jobsOf>[number],
	s: Service,
	setup: Setup | null
): MyJob {
	const on = s.special ? storedServices(s.slots) : servicesOn(s.slots, s.date);
	const times = on
		.map((n) => serviceTime(setup, n, s.date, s.special))
		.filter((t): t is string => !!t)
		.sort((a, b) => serviceMinutes(a) - serviceMinutes(b));
	const time = times[0] ?? null;
	const minutes = jobArrive(j.role);
	return {
		slot: j.slot,
		role: j.role,
		service: j.service,
		tone: j.tone,
		time,
		also: times.length > 1 ? times[times.length - 1] : null,
		arrive: time && minutes ? minusMinutes(time, minutes) : null,
		room: s.special
			? specialRoom(s)
			: on.length > 2
				? [...new Set(on.map((n) => roomFor(n, s)).filter(Boolean))].join(' and ')
				: 'Both sanctuaries'
	};
}

/** A row as one volunteer sees it. */
export function toCard(
	s: Service,
	rota: string,
	setup: Setup | null,
	lists: Checklist[],
	today: string,
	confirmed = false,
	/** A yes is stored for this row but the jobs it was for have changed. */
	lapsed = false,
	/** The jobs the card is about: the person's AV and Creative ones, unless a caller names others. */
	on = jobsOf(s, rota)
): SundayCard {
	const jobs = on.map((j): MyJob => {
		if (j.service === 'Both services') return wholeSundayJob(j, s, setup);
		const time = serviceTime(setup, j.service, s.date, s.special);
		// The checklist's own minutes when a coordinator set them, else the role guide's rule.
		const minutes = checklistFor(lists, j.service, j.role)?.minutes ?? jobArrive(j.role);
		return {
			slot: j.slot,
			role: j.role,
			service: j.service,
			tone: j.tone,
			time,
			arrive: time && minutes ? minusMinutes(time, minutes) : null,
			room: s.special ? specialRoom(s) : jobRoom(j.service, s)
		};
	});
	return {
		id: s.id,
		date: s.date,
		special: s.special,
		note: s.note,
		jobs,
		standby: s.standby === rota,
		learning: s.learning === rota,
		away: s.away.includes(rota),
		when: inDays(today, s.date),
		confirmed,
		...(lapsed && !confirmed && jobs.length ? { lapsed: true } : {}),
		...(jobs.length ? { others: othersOn(s, rota, on) } : {})
	};
}

/**
 * First names of everyone serving beside them, once each, in seat order (at most eight): the people at
 * their own services, so the 11:00 team is never "on with you" at 9:00 (found 2027-01-01). A special
 * service is one service, and a whole-Sunday job is beside everyone.
 */
export function othersOn(s: Service, rota: string, on = jobsOf(s, rota)): string[] {
	const mine = new Set(on.map((j) => j.service));
	const everyone = s.special || mine.has('Both services');
	const names: string[] = [];
	for (const k of allSlots(s.slots)) {
		const who = String((s.slots as Record<string, unknown>)[k] ?? '').trim();
		if (!who || who === NOT_NEEDED || who === rota) continue;
		const at = JOBS[k].service;
		if (!everyone && at !== 'Both services' && !mine.has(at)) continue;
		const first = who.split(/\s+/)[0];
		if (!names.includes(first)) names.push(first);
	}
	return names.slice(0, 8);
}

/**
 * A newcomer's planned first Sunday as a row in "Your next Sundays", so the date the Getting
 * started card names is a date the list shows too (they are not on the rota for it yet, so it
 * is never the ticket: there is nothing to confirm). Skipped when the rota already has a row
 * for that day, or the day has gone.
 */
export function withFirstSunday(
	data: MySundaysData,
	plan: { date: string; jobLabel: string; buddy: string } | null,
	today: string
): MySundaysData {
	if (!plan || plan.date < today) return data;
	const all = [...(data.next ? [data.next] : []), ...data.upcoming];
	if (all.some((c) => c.date === plan.date)) return data;
	const card: SundayCard = {
		id: `first:${plan.date}`,
		date: plan.date,
		special: false,
		note: '',
		jobs: [],
		standby: false,
		learning: true,
		away: false,
		when: inDays(today, plan.date),
		confirmed: false,
		shadow: { job: plan.jobLabel, buddy: plan.buddy }
	};
	return {
		...data,
		upcoming: [...data.upcoming, card].sort((a, b) => a.date.localeCompare(b.date))
	};
}

export interface ReadyCard {
	/** Total checklist steps for the next Sunday's jobs, and how many are ticked. */
	checklistSteps: number;
	checklistDone: number;
}

export interface MySundaysData {
	/** The next row with a job for this person (not away), or null. */
	next: SundayCard | null;
	ready: ReadyCard | null;
	/** Every upcoming row they are on, standing by, learning or away for, after `next`. */
	upcoming: SundayCard[];
	coordinators: string;
	version: string;
	/** You had a job today and your services are over (packed down): today has left the lists. */
	servedToday: boolean;
	/** Jobs you told us you can't make, today or later, soonest first ("Handed back"). */
	handedBack?: HandedBack[];
}

/** A job the person gave up with "I can't make it", as their own list shows it afterwards. */
export interface HandedBack {
	/** The service row. */
	id: string;
	date: string;
	slot: SlotKey;
	role: string;
	service: JobService;
	tone: JobTone;
	/** "Traditional, 9:30 am" (the special service's note when it has one). */
	when: string;
	/** First name of whoever holds it now, or null while the leaders are finding cover. */
	coveredBy: string | null;
}

const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/**
 * The person's own declines for rows dated `today` on, joined to who holds the job now: the
 * latest per job, never one they took back ("I can make it after all") or hold again, never a
 * job that is no longer needed. Read only; first names only.
 */
export async function handedBackFor(
	db: D1Database,
	rota: string,
	today: string
): Promise<HandedBack[]> {
	const { results } = await db
		.prepare(
			`SELECT service_id, slot, returned_at FROM declines
			 WHERE person = ? AND service_id IN (SELECT id FROM services WHERE date >= ?) ORDER BY at`
		)
		.bind(rota, today)
		.all<{ service_id: string; slot: string; returned_at: string | null }>();
	if (!results.length) return [];
	const latest = new Map<string, (typeof results)[number]>();
	for (const r of results) latest.set(`${r.service_id}:${r.slot}`, r);
	// Only someone with a decline pays for these two reads (the Setup one is shared in a request).
	const [rows, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, 366)),
		getMeta(db)
	]);
	const setup = meta?.setup ?? null;
	const out: HandedBack[] = [];
	for (const r of latest.values()) {
		const job = JOBS[r.slot as SlotKey];
		const s = rows.find((x) => x.id === r.service_id);
		if (!job || !s || r.returned_at) continue;
		const holder = s.slots[job.slot];
		if (holder === undefined || holder === NOT_NEEDED || holder === rota) continue;
		const time =
			job.service === 'Both services' ? null : serviceTime(setup, job.service, s.date, s.special);
		out.push({
			id: s.id,
			date: s.date,
			slot: job.slot,
			role: job.role,
			service: job.service,
			tone: job.tone,
			when:
				s.special && s.note
					? s.note
					: `${serviceName(job.service, s.date)}${time ? `, ${withAmPm(time)}` : ''}`,
			coveredBy: holder ? firstName(holder) : null
		});
	}
	return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The team's current service day: today, or tomorrow once every service today is over. */
export async function currentTeamDay(
	db: D1Database,
	today: string,
	now = new Date()
): Promise<string> {
	const [meta, rows] = await Promise.all([getMeta(db), servicesInRange(db, today, today)]);
	return serviceDayFor(today, now, rows, meta?.setup);
}

export async function loadMySundays(
	db: D1Database,
	rota: string,
	today: string,
	now = new Date()
): Promise<MySundaysData> {
	// The person's own confirmations and ticks from today on are read beside their Sundays,
	// not after them (docs/PERFORMANCE.md).
	const [meta, lists, rows, mine, ticks, handed] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		sundaysFor(db, rota, today, 16),
		confirmationsOfFrom(db, rota, today),
		ticksFrom(db, rota, today),
		// Never fails the page: with no answer the group is simply not drawn.
		handedBackFor(db, rota, today).catch((): HandedBack[] => [])
	]);
	const setup = meta?.setup ?? null;
	// A row whose services (yours, on it) are over today is history, not "next" or "Today".
	const done = rows.filter(
		(r) => r.service.date === today && finishedToday(now, r.service, setup, rota)
	);
	const servedToday = done.some((r) => r.jobs.length > 0 && !r.away);
	const ahead = rows.filter((r) => !done.includes(r));
	const cards = ahead.map((r) => {
		const stored = mine.find((c) => c.serviceId === r.service.id);
		const counts = !r.away && isConfirmed(r.service, rota, stored);
		// A yes was stored but the jobs it was for have changed: it no longer counts, and the
		// card says so instead of a silent "Not yet".
		return toCard(r.service, rota, setup, lists, today, counts, !r.away && !!stored && !counts);
	});
	const next = cards.find((c) => c.jobs.length > 0 && !c.away) ?? null;
	let ready: ReadyCard | null = null;
	if (next) {
		const steps = next.jobs.reduce(
			(n, j) => n + (checklistFor(lists, j.service, j.role)?.steps.length ?? 0),
			0
		);
		const ticked = new Set(ticks.get(next.id) ?? []);
		const done = next.jobs.reduce((n, j) => {
			const c = checklistFor(lists, j.service, j.role);
			return (
				n +
				(c?.steps.filter((_, i) => ticked.has(stepKey(j.service, j.role, stepIdAt(c, i)))).length ??
					0)
			);
		}, 0);
		ready = { checklistSteps: steps, checklistDone: done };
	}
	return {
		next,
		ready,
		upcoming: cards.filter((c) => c !== next),
		coordinators: setup?.coordinators ?? '',
		version: meta?.version ?? '',
		servedToday,
		// A day whose services are over has left the lists: its handed-back rows go with it.
		handedBack: handed.filter((h) => !done.some((r) => r.service.date === h.date))
	};
}

// ---------- This Sunday: the whole team ----------

export interface TeamMember {
	/** The seat: unique within a service, where two seats of a job share one `role`. */
	slot: SlotKey;
	name: string;
	role: string;
	tone: JobTone;
	/** '' (someone is needed) shows as "Needed". */
	needed: boolean;
	you: boolean;
	/** Said "I'll be there" (and still holds that job). */
	confirmed: boolean;
}

export interface TeamGroup {
	/** The service's id (`serviceName` for words), or the special service's note. */
	title: string;
	/** Which service these seats are. */
	service: ServiceName;
	kind: 'svcC' | 'svcT';
	time: string | null;
	room: string;
	members: TeamMember[];
}

export interface TeamRow {
	id: string;
	special: boolean;
	note: string;
	groups: TeamGroup[];
	standby: string;
	learning: string;
	/**
	 * Who is away, by name: only for a reader with `rota.read` (`awayNames`). For anyone else
	 * this is always empty, so the names never reach their page data; they get `awayCount`.
	 */
	away: string[];
	/** How many people are away that day: all a volunteer may know. */
	awayCount: number;
}

export interface ThisSundayData {
	date: string | null;
	rows: TeamRow[];
	/** Everyone serving that day (jobs, standby, learning), first appearance order. */
	people: { name: string; tone: JobTone | 'none'; you: boolean }[];
	/** "Is Sunday covered?" for the day, in the words every screen uses (sunday-cover.ts). */
	cover: SundayCover | null;
	version: string;
}

function group(
	s: Service,
	confirms: ConfirmationRow[],
	service: ServiceName,
	rota: string,
	setup: Setup | null,
	title: string = service
): TeamGroup {
	const members: TeamMember[] = [];
	for (const k of serviceSlots(s.slots)) {
		const j = JOBS[k];
		// A whole-day seat added to the date works at both services, so it shows with both.
		if (j.service !== service && !(j.service === 'Both services' && isExtraSlot(k))) continue;
		const v = s.slots[j.slot] ?? '';
		if (v === NOT_NEEDED) continue;
		members.push({
			slot: j.slot,
			name: v,
			role: j.role,
			tone: j.tone,
			needed: v === '',
			you: v === rota,
			confirmed:
				v !== '' &&
				isConfirmed(
					s,
					v,
					confirms.find((c) => c.person === v)
				)
		});
	}
	return {
		title,
		service,
		kind: service === 'Contemporary' ? 'svcC' : 'svcT',
		time: serviceTime(setup, service, s.date, s.special),
		room: s.special ? specialRoom(s) : roomFor(service, s),
		members
	};
}

/** Earliest service first, for the shown date (the order swaps on Setup's swap date);
 *  a group without a time keeps its place after the timed ones. */
export function byStart(a: TeamGroup, b: TeamGroup): number {
	if (!a.time || !b.time) return a.time ? -1 : b.time ? 1 : 0;
	return serviceMinutes(a.time) - serviceMinutes(b.time);
}

/**
 * The team for the next service day on or after `today` (every row that day). Away NAMES are
 * left out unless `awayNames` is set, which only a page whose reader has `rota.read` may do:
 * a volunteer never sees who else is away, only how many.
 */
export async function loadThisSunday(
	db: D1Database,
	rota: string,
	today: string,
	o: { awayNames?: boolean; exact?: boolean } = {}
): Promise<ThisSundayData> {
	// Read together (docs/PERFORMANCE.md): the confirmations come for the whole window, then
	// only the shown day's are used.
	// `exact`: the service page wants one date and no later one, so it reads only that day.
	const to = o.exact ? today : addDays(today, 62);
	const [meta, soon, around] = await Promise.all([
		getMeta(db),
		servicesInRange(db, today, to),
		confirmationsBetween(db, today, to)
	]);
	const setup = meta?.setup ?? null;
	const date = soon[0]?.date ?? null;
	const day = soon.filter((s) => s.date === date);
	const dayIds = new Set(day.map((s) => s.id));
	const confirms = around.filter((c) => dayIds.has(c.serviceId));
	const mine = (s: Service) => confirms.filter((c) => c.serviceId === s.id);
	const rows: TeamRow[] = day.map((s) => {
		const added = storedServices(s.slots).slice(2);
		const of = (service: ServiceName, title?: string) =>
			group(s, mine(s), service, rota, setup, title);
		const groups = s.special
			? [
					of('Traditional', s.note || 'Special service'),
					...['Contemporary', ...added].map((x) => of(x, s.note || 'Special service'))
				]
			: ['Contemporary', 'Traditional', ...added].map((x) => of(x)).sort(byStart);
		return {
			id: s.id,
			special: s.special,
			note: s.note,
			groups: groups.filter((g) => g.members.length > 0),
			standby: s.standby,
			learning: s.learning,
			away: o.awayNames ? s.away : [],
			awayCount: s.away.length
		};
	});
	const seen = new Map<string, { name: string; tone: JobTone | 'none'; you: boolean }>();
	for (const r of rows) {
		for (const g of r.groups) {
			for (const m of g.members) {
				if (!m.needed && !seen.has(m.name))
					seen.set(m.name, { name: m.name, tone: m.tone, you: m.you });
			}
		}
		for (const n of [r.learning, r.standby]) {
			if (n && !seen.has(n)) seen.set(n, { name: n, tone: 'none', you: n === rota });
		}
	}
	// Filled jobs only need the confirmations (a swap only explains an open one), so no swaps here.
	const cover = date
		? sundayCover(
				date.slice(0, 10),
				day,
				Object.fromEntries(day.map((s) => [s.id, slotStates(s, mine(s), [])]))
			)
		: null;
	return { date, rows, people: [...seen.values()], cover, version: meta?.version ?? '' };
}
