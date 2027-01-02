// Read side of the coordinator area: plain functions over the D1 mirror, so every
// (admin) load stays a thin wrapper and the tests run them against node:sqlite.
import { catalog, jobInUse, jobName, onSundayRota } from '#lib/catalog.js';
import { isExtraSlot, serviceSlots, trainingJobOf, isTeamSeat } from '#lib/slots.js';
import { avPickList } from './av-rota.js';
import { pickList } from './creative-rota.js';
import {
	LOG_KINDS,
	NOT_NEEDED,
	SERVICE_SLOT_KEYS,
	SLOT_COLUMNS,
	CREATIVE_SLOT_KEYS,
	isCreativeSlot,
	type Choices,
	type DraftMeta,
	type LogKind,
	type Person,
	type Service,
	type SlotKey,
	type CreativeSlotKey,
	type Training
} from '#lib/rota-types.js';
import {
	SHEET_TRAINING_JOBS,
	SLOT_INFO,
	TRAINING_INFO,
	TRAINING_JOBS,
	type TrainingJob
} from '#lib/admin-info.js';
import { finishedToday, serviceDayFor, specialOver } from '#lib/service-day.js';
import {
	addDays,
	getMeta,
	listChecklists,
	listPeople,
	listTraining,
	servicesInRange
} from './db.js';
import { fillCandidates, lastServedFrom, type CoverHistory, type FillSlot } from './admin-fill.js';
import { askedNotTo, monthMax, type FillFacts } from '#lib/slot-warnings.js';
import { cascadesFor } from './cover-cascade-view.js';
import { cascadeOn } from './hub-settings.js';
import type { CascadeView } from '#lib/cover-cascade.js';
import { progressFor, trainingProfiles } from './training-paths.js';
import {
	declinesFor,
	expireRequests,
	gapInfo,
	requestsFor,
	sundayStepCounts,
	type Decline,
	type SlotRequest
} from './requests.js';
import {
	confirmationsFor,
	dayConfirmation,
	slotStates,
	swapEntries,
	type DayConfirmation,
	type SlotState
} from './confirmations.js';
import { besideSweep } from './sweep.js';
import { sundayCover } from '#lib/sunday-cover.js';
import { creativeTeam, onAnyRota, slotTeam } from '#lib/rota-teams.js';
import { creativeRoleRows } from './creative-team.js';
import type { LeaderTeam } from '#lib/capabilities.js';
import { byDesk } from '#lib/team-pick.js';
export { SLOT_INFO, TRAINING_JOBS, type TrainingJob } from '#lib/admin-info.js';

export const ADMIN_WEEKS = 8;

/** Everyone the Schedule can name: Roster people who are On rota, in Roster order. */
export function onRota(people: Person[]): string[] {
	return people.filter((p) => p.status === 'On rota').map((p) => p.rota);
}

/** An open slot on the overview: who could fill it, and how asking for cover is going. */
export interface GapSlot extends FillSlot {
	/** Who gave it up in the hub ("Pat can't make it"), with who they say agreed. */
	decline: Decline | null;
	/** The ask now open, or the last one that closed without a yes. */
	request: SlotRequest | null;
	/** People who said no or did not answer for this slot. */
	declined: string[];
	/** The latest "Ask in turn" for this slot (running or ended), or null. rota.read pages only. */
	cascade: CascadeView | null;
}

export interface WeekGroup {
	date: string;
	/** The open slots that Sunday, each with the people who could fill it. */
	slots: GapSlot[];
}

/** Everyone who could fill one open slot now (uncut), to check a coordinator's ask. */
export async function askableFor(
	db: D1Database,
	today: string,
	serviceId: string,
	slot: string,
	/** "Ask" by a leader: with nobody trained and free on a Creative job, anyone on the team who
	 *  is free may be asked. "Ask in turn" leaves it off. */
	wholeTeam = false
): Promise<string[]> {
	// A team added in the hub fills its own places (team-seats.ts): nobody is asked from here.
	if (isTeamSeat(slot)) return [];
	const creative = slotTeam(slot) === 'creative';
	const [services, people, training, progress, creativeRoles] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)),
		listPeople(db),
		listTraining(db),
		progressFor(db),
		creative ? creativeRoleRows(db) : []
	]);
	// A Photo or Video slot is open only when a cover search names it (fillCandidates `alsoOpen`),
	// and its people are the Creative team, as on the Schedule's cover list.
	const all = fillCandidates(
		services,
		people,
		training,
		99,
		sundayStepCounts(progress),
		isCreativeSlot(slot) ? new Set([`${serviceId}:${slot}`]) : undefined,
		undefined,
		creative ? new Set(creativeTeam(people, training, creativeRoles, today).rota) : undefined
	);
	const found = all.find((s) => s.id === serviceId && s.slot === slot);
	const trained = found?.candidates.map((c) => c.name) ?? [];
	return !trained.length && wholeTeam ? (found?.teamFree ?? []) : trained;
}

function byDate(slots: GapSlot[]): WeekGroup[] {
	const out: WeekGroup[] = [];
	for (const s of slots) {
		const last = out.at(-1);
		if (last && last.date === s.date) last.slots.push(s);
		else out.push({ date: s.date, slots: [s] });
	}
	return out;
}

/** How many weeks back "last served" and "offered lately" look. */
const HISTORY_DAYS = 84;

/** What the past says about each person, for the reason beside a name in a cover list. */
export async function coverHistory(db: D1Database, today: string): Promise<CoverHistory> {
	const since = addDays(today, -HISTORY_DAYS);
	const [past, offered] = await Promise.all([
		servicesInRange(db, since, addDays(today, -1)),
		db
			.prepare(
				`SELECT person, COUNT(*) AS n FROM slot_offers WHERE created_at >= ? GROUP BY person`
			)
			.bind(`${since}T00:00:00.000Z`)
			.all<{ person: string; n: number }>()
			.catch(() => ({ results: [] as { person: string; n: number }[] }))
	]);
	return {
		lastServed: lastServedFrom(past),
		offers: new Map(offered.results.map((r) => [r.person, Number(r.n)]))
	};
}

/** How asking for cover is going on these services: who said no, the asks, the asks in turn. */
async function gapReads(db: D1Database, serviceIds: string[], now: string) {
	const [declines, requests, cascades] = await Promise.all([
		declinesFor(db, serviceIds),
		besideSweep(
			() => expireRequests(db, now),
			() => requestsFor(db, serviceIds)
		),
		cascadesFor(db, serviceIds)
	]);
	return { declines, requests, cascades };
}

/** Open slots with who could fill each and how asking for cover is going (overview and Schedule). */
function gapSlots(
	all: FillSlot[],
	{ declines, requests, cascades }: Awaited<ReturnType<typeof gapReads>>
): GapSlot[] {
	const info = gapInfo(declines, requests);
	return all.map((s) => {
		const g = info.get(`${s.id}:${s.slot}`);
		const latest = g?.latest ?? null;
		return {
			...s,
			candidates: s.candidates.slice(0, 12),
			decline: g?.decline ?? null,
			request: latest && latest.status !== 'yes' ? latest : null,
			declined: g?.declined ?? [],
			cascade: cascades.get(`${s.id}:${s.slot}`) ?? null
		};
	});
}

export interface SignInRow {
	rota: string;
	lastSeen: string;
}

/** Better Auth's D1 dates can come back as ISO text or as epoch numbers. */
export function toIso(v: unknown): string {
	if (typeof v === 'number') return new Date(v < 1e12 ? v * 1000 : v).toISOString();
	const n = Number(v);
	if (typeof v === 'string' && v !== '' && Number.isFinite(n)) return toIso(n);
	const d = new Date(String(v));
	return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** Who has used the hub lately: each account's latest session activity, newest first. */
export async function recentSignIns(db: D1Database, limit = 12): Promise<SignInRow[]> {
	const { results } = await db
		.prepare(
			`SELECT u.email AS email, MAX(s.updatedAt) AS seen
			 FROM "session" s JOIN "user" u ON u.id = s.userId
			 GROUP BY u.email ORDER BY seen DESC LIMIT ?`
		)
		.bind(limit)
		.all<{ email: string; seen: unknown }>();
	const people = await listPeople(db);
	const byEmail = new Map(people.map((p) => [p.email.toLowerCase(), p.rota]));
	return results
		.map((r) => ({ rota: byEmail.get(r.email.toLowerCase()) ?? '', lastSeen: toIso(r.seen) }))
		.filter((r) => r.rota !== '')
		.sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

/** One service day in the overview charts: jobs needed, filled and still open. */
export interface WeekStat {
	date: string;
	needed: number;
	filled: number;
	open: number;
}

/** Needed, filled and open jobs for each date (all rows that day together), in date order. */
export function weekStats(services: Service[]): WeekStat[] {
	const out: WeekStat[] = [];
	for (const s of services) {
		let w = out.at(-1);
		if (!w || w.date !== s.date) {
			w = { date: s.date, needed: 0, filled: 0, open: 0 };
			out.push(w);
		}
		// The service seats: Photo and Video are never "needed" or "open".
		for (const k of serviceSlots(s.slots)) {
			const v = s.slots[k];
			if (v === NOT_NEEDED) continue;
			w.needed++;
			if (v === '') w.open++;
			else w.filled++;
		}
	}
	return out;
}

export interface JobStat {
	job: string;
	tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	needed: number;
	filled: number;
}

const JOB_ORDER = [
	['sound', 'sound'],
	['pro', 'pp'],
	['stream', 'stream'],
	['camera', 'cam']
] as const;

/** How full each job is across the range (both services added together). */
export function jobStats(services: Service[]): JobStat[] {
	const by = new Map<string, JobStat>();
	for (const [key, tone] of JOB_ORDER)
		by.set(key, { job: jobName(key), tone, needed: 0, filled: 0 });
	for (const s of services) {
		for (const k of serviceSlots(s.slots)) {
			const v = s.slots[k];
			if (v === NOT_NEEDED) continue;
			const key = trainingJobOf(k);
			let st = by.get(key);
			if (!st) {
				const tone = SLOT_INFO[k].tone as JobStat['tone'];
				by.set(key, (st = { job: jobName(key), tone, needed: 0, filled: 0 }));
			}
			st.needed++;
			if (v !== '') st.filled++;
		}
	}
	return [...by.values()];
}

export interface TrainStat {
	job: string;
	tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	trained: number;
	learning: number;
}

/**
 * People trained (and still learning) on each job, from the Training tab. `jobs` defaults to the
 * AV desk's four; a whole-team view passes Photo and Video too (`sheetTrainingJobs`). A stopped job
 * is left out.
 */
export function trainStats(
	training: Training[],
	jobs: readonly TrainingJob[] = SHEET_TRAINING_JOBS
): TrainStat[] {
	return jobs.filter(jobInUse).map((key) => {
		const vals = training.map((t) =>
			String(t[key] ?? '')
				.trim()
				.toLowerCase()
		);
		return {
			job: TRAINING_INFO[key].job,
			tone: TRAINING_INFO[key].tone as TrainStat['tone'],
			trained: vals.filter((v) => v === 'trained').length,
			learning: vals.filter((v) => v.startsWith('training') || v.startsWith('learning')).length
		};
	});
}

/** Anyone trained on at least one of `jobs` (the AV desk's four unless a whole-team view says). */
export function trainedPeople(
	training: Training[],
	jobs: readonly TrainingJob[] = SHEET_TRAINING_JOBS
): number {
	return training.filter((t) =>
		jobs.some(
			(k) =>
				String(t[k] ?? '')
					.trim()
					.toLowerCase() === 'trained'
		)
	).length;
}

/** Who has said "I'll be there" for the next service day (all its rows), for the overview. */
export interface ConfirmCard extends DayConfirmation {
	/** The next service day, or null when the rota copy has none. */
	date: string | null;
	/** People with a job that day: confirmed plus not yet. */
	total: number;
}

/**
 * The part of the overview that is about cover: the open jobs, who could fill each, and who has
 * answered for the coming service day. The overview is this plus its charts and sign-ins; For you
 * needs only this, so it does not pay for the rest.
 */
export async function coverData(db: D1Database, today: string, now = new Date().toISOString()) {
	// One wait for nearly everything (docs/PERFORMANCE.md "The last three, 2026-12-20"): how cover is
	// going needs only the rota rows, which the Worker usually has, so it starts as soon as they are in.
	const servicesP = servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1));
	const gapsP = servicesP.then((rows) =>
		gapReads(
			db,
			rows.map((s) => s.id),
			now
		)
	);
	const swapsP = swapEntries(db);
	// Awaited below; never an unhandled rejection before that.
	for (const p of [gapsP, swapsP]) p.catch(() => {});
	const [services, people, training, meta, progress, history] = await Promise.all([
		servicesP,
		listPeople(db),
		listTraining(db),
		getMeta(db),
		progressFor(db),
		coverHistory(db, today)
	]);
	const sundaySteps = sundayStepCounts(progress);
	// Everyone who could fill each gap (uncut, so an ask can be checked), then the best few.
	// Nobody is asked to fill a service that is already over today (service-day.ts), and the
	// charts leave it out too, so every figure on the page counts the same Sundays.
	const clock = new Date(now);
	const ahead = services.filter(
		(s) => (s.date !== today || !finishedToday(clock, s, meta?.setup)) && !specialOver(clock, s)
	);
	const allOpen = fillCandidates(
		services,
		people,
		training,
		99,
		sundaySteps,
		undefined,
		history
	).filter((g) => ahead.some((s) => s.id === g.id));
	// "Who has confirmed" is about the service day that matters now (service-day.ts): today
	// until its last service ends, then the next one.
	const from = serviceDayFor(today, new Date(now), services, meta?.setup);
	const dayDate = services.find((s) => s.date.slice(0, 10) >= from)?.date ?? null;
	const day = services.filter((s) => s.date === dayDate);
	const [confs, swaps, gaps] = await Promise.all([
		confirmationsFor(
			db,
			day.map((s) => s.id)
		),
		swapsP,
		gapsP
	]);
	const open = gapSlots(allOpen, gaps);
	const dc = dayConfirmation(day, confs, swaps);
	const confirmCard: ConfirmCard = {
		date: dayDate,
		...dc,
		total: dc.confirmed.length + dc.notYet.length
	};
	// "Is Sunday covered?" for the same day, from the one function every screen uses
	// (sunday-cover.ts): Needs you's top line and the Coverage lamp both read it.
	const stillOn = day.filter((s) => !specialOver(clock, s));
	const cover =
		dayDate && stillOn.length
			? sundayCover(
					dayDate.slice(0, 10),
					stillOn,
					Object.fromEntries(stillOn.map((s) => [s.id, slotStates(s, confs, swaps)]))
				)
			: null;
	return { people, training, meta, ahead, open, weeks: byDate(open), confirmCard, cover };
}

export async function overviewData(db: D1Database, today: string, now = new Date().toISOString()) {
	const [found, signIns, changes, inTurn] = await Promise.all([
		coverData(db, today, now),
		recentSignIns(db, 500),
		listLog(db, 'changes', 6),
		cascadeOn(db)
	]);
	const { people, training, meta, ahead, open, weeks, confirmCard, cover } = found;
	// Sessions are stored in UTC; the month starts at midnight UTC on the 1st, close enough.
	const monthStart = `${today.slice(0, 7)}-01T00:00:00.000Z`;
	return {
		today,
		weeks,
		confirmCard,
		cover,
		openCount: open.length,
		onRotaCount: onRota(people).length,
		signIns: signIns.slice(0, 8),
		signedIn: signIns.length,
		signedInThisMonth: signIns.filter((s) => s.lastSeen >= monthStart).length,
		weekStats: weekStats(ahead),
		jobStats: jobStats(ahead),
		trainStats: trainStats(training),
		trainedCount: trainedPeople(training),
		changes,
		syncedAt: meta?.syncedAt ?? '',
		/** "Ask in turn" is switched on (hub setting): the cover list offers it beside Ask. */
		inTurn
	};
}

const EMPTY_CHOICES: Choices = {
	services: [],
	maxPerMonth: [],
	contact: [],
	training: [],
	slots: {}
};

/** The jobs somebody's own "never" names, by job key. */
const neverJobs = (said: string): string[] =>
	said
		? catalog()
				.jobs.filter((j) => askedNotTo(said, TRAINING_INFO[j.key as TrainingJob]?.word ?? j.key))
				.map((j) => j.key)
		: [];

/** Each on-rota person's monthly maximum, Training levels and "never" jobs, keyed by rota name. */
export function fillFacts(people: Person[], training: Training[]): Record<string, FillFacts> {
	const out: Record<string, FillFacts> = {};
	for (const p of people) {
		// Either rota (rota-teams.ts): a Creative-only person gets warnings on Photo and Video too.
		if (!onAnyRota(p)) continue;
		const t = training.find((x) => x.name === p.full) ?? training.find((x) => x.name === p.rota);
		const levels: FillFacts['levels'] = {};
		// No Training row at all reads as not trained on the four service jobs.
		for (const j of ['camera', 'sound', 'pro', 'stream'] as const) levels[j] = t?.[j] ?? '';
		for (const j of ['photo', 'video'] as const) if (t?.[j] !== undefined) levels[j] = t[j];
		// Jobs added in the hub keep their marks in `job_marks`; none reads as not trained.
		for (const j of catalog().jobs)
			if (!onSundayRota(j.key)) levels[j.key as TrainingJob] = t?.[j.key] ?? '';
		const never = neverJobs(p.prefs.never);
		out[p.rota] = { max: monthMax(p.maxPerMonth), levels, ...(never.length ? { never } : {}) };
	}
	return out;
}

/** The Sheet's pick lists, plus one for each extra seat the dates in hand have. */
function withSeatChoices(
	choices: typeof EMPTY_CHOICES,
	rows: readonly Service[],
	people: readonly Person[],
	training: readonly Training[],
	today: string
): typeof EMPTY_CHOICES {
	const extra = new Set(rows.flatMap((s) => Object.keys(s.slots).filter(isExtraSlot)));
	if (!extra.size) return choices;
	const slots = { ...choices.slots };
	for (const k of extra as Set<SlotKey>) {
		const job = trainingJobOf(k);
		slots[k] =
			slotTeam(k) === 'creative'
				? pickList([...people], [...training], job as CreativeSlotKey)
				: avPickList(people, training, job as Parameters<typeof avPickList>[2], today);
	}
	return { ...choices, slots };
}

/** How far back "Show earlier Sundays" reaches. */
export const SCHEDULE_BACK_DAYS = 35;

/** The next service day's rows and each job's state on them, by the Schedule's own rules. */
export async function nextDayStates(db: D1Database, today: string, now = new Date()) {
	const [rows, meta, swaps] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)),
		getMeta(db),
		swapEntries(db)
	]);
	const ahead = rows.filter((s) => s.date !== today || !finishedToday(now, s, meta?.setup));
	// A special that is over leaves the list, but the next day is not brought forward by it.
	const services = ahead.filter((s) => s.date === ahead[0].date && !specialOver(now, s));
	const confs = await confirmationsFor(
		db,
		services.map((s) => s.id)
	);
	return {
		services,
		states: Object.fromEntries(services.map((s) => [s.id, slotStates(s, confs, swaps)]))
	};
}

export async function scheduleData(
	db: D1Database,
	today: string,
	weeks = ADMIN_WEEKS,
	now = new Date(),
	/**
	 * The Leaders desk (docs/CREATIVE-SPLIT-PLAN.md step 2): AV's Schedule is the six service jobs,
	 * Creative's is Photo and Video, where an empty one is open and has a cover list.
	 */
	desk: LeaderTeam = 'av'
) {
	// Two rounds of reads, not three (docs/PERFORMANCE.md "Leaders area, 2026-12-05"): swaps need
	// nothing from the services, and the cover lists need only the first round.
	const [rows, people, meta, training, progress, history, swaps, creativeRoles] = await Promise.all(
		[
			servicesInRange(db, addDays(today, -SCHEDULE_BACK_DAYS), addDays(today, weeks * 7 - 1)),
			listPeople(db),
			getMeta(db),
			listTraining(db),
			progressFor(db),
			coverHistory(db, today),
			swapEntries(db),
			creativeRoleRows(db)
		]
	);
	// Who is on the Creative team: the one list the picker, the cover list, People, Rota health and
	// Roles all read (flow audit package 6).
	const team = creativeTeam(people, training, creativeRoles, today);
	// The grid leads with what is still to come: a Sunday whose services are over goes to
	// "earlier" (service-day.ts).
	const past = (s: (typeof rows)[number]) =>
		s.date < today ||
		(s.date === today && finishedToday(now, s, meta?.setup)) ||
		specialOver(now, s);
	const services = rows.filter((s) => !past(s));
	const earlier = rows.filter(past);
	// Who could fill each open job, so the week editor can show a cover list at the gap. On the
	// Creative desk every empty Photo or Video cell is open (`alsoOpen`); the AV desk keeps the six.
	const creativeOpen =
		desk === 'creative'
			? new Set(
					services.flatMap((s) =>
						CREATIVE_SLOT_KEYS.filter((k) => s.slots[k] === '').map((k) => `${s.id}:${k}`)
					)
				)
			: undefined;
	const open = fillCandidates(
		services,
		people,
		training,
		99,
		sundayStepCounts(progress),
		creativeOpen,
		history,
		new Set(team.rota)
	).filter((g) => slotTeam(g.slot) === desk);
	const [confs, gapList] = await Promise.all([
		confirmationsFor(
			db,
			rows.map((s) => s.id)
		),
		// Not started any earlier: the Schedule's own count of reads before its answer has a limit
		// (scripts/page-queries.json), and these would land inside it.
		gapReads(
			db,
			services.map((s) => s.id),
			now.toISOString()
		).then((found) => gapSlots(open, found))
	]);
	const states: Record<string, Partial<Record<SlotKey, SlotState>>> = {};
	for (const s of rows) states[s.id] = slotStates(s, confs, swaps);
	const gaps: Record<string, GapSlot> = Object.fromEntries(
		gapList.map((g) => [`${g.id}:${g.slot}`, g])
	);
	return {
		today,
		weeks,
		services,
		earlier,
		states,
		gaps,
		desk,
		/** The names a pick list falls back to: this desk's rota (rota-teams.ts). */
		names: byDesk(desk, { av: onRota(people), creative: team.rota }),
		/** The Creative team (rota names): their Photo and Video picker lists them first. */
		creativeTeam: team.rota,
		/** What the Schedule's warnings need per person (slot-warnings.ts): maximum and Training. */
		facts: fillFacts(people, training),
		choices: withSeatChoices(meta?.choices ?? EMPTY_CHOICES, rows, people, training, today),
		/** The whole-Sunday slots the Sheet has columns for (contract 1.7): the grid shows only these. */
		creativeSlots: meta?.creativeSlots ?? []
	};
}

export async function rosterData(db: D1Database) {
	return { people: await listPeople(db) };
}

export async function trainingData(db: D1Database) {
	const [training, meta, people] = await Promise.all([
		listTraining(db),
		getMeta(db),
		listPeople(db)
	]);
	const choices = meta?.choices?.training?.length
		? meta.choices.training
		: ['Trained', 'Training', 'Not trained'];
	/** Training tab name -> rota name, so each name links to the person's profile. */
	return {
		training,
		choices,
		profiles: trainingProfiles(training, people),
		/** Photo / Video, when the Training tab has those columns (contract 1.7). */
		trainingJobs: meta?.trainingJobs ?? []
	};
}

export async function checklistsData(db: D1Database) {
	return { checklists: await listChecklists(db) };
}

export async function setupData(db: D1Database) {
	const meta = await getMeta(db);
	return { setup: meta?.setup ?? null, syncedAt: meta?.syncedAt ?? '' };
}

interface DraftRow {
	id: string;
	date: string;
	special: number;
	note: string;
	standby: string;
	learning: string;
	away: string;
	[col: string]: unknown;
}

/** The Draft Rota tab (read-only in the app), in Sheet order. */
export async function listDraft(db: D1Database): Promise<Service[]> {
	const { results } = await db.prepare(`SELECT * FROM draft ORDER BY sort`).all<DraftRow>();
	return results.map((r) => {
		let away: string[] = [];
		try {
			away = JSON.parse(r.away) as string[];
		} catch {
			away = [];
		}
		return {
			id: r.id,
			date: r.date,
			special: !!r.special,
			note: r.note,
			// The Draft Rota tab has the six service jobs only.
			slots: Object.fromEntries(
				SERVICE_SLOT_KEYS.map((k) => [k, String(r[SLOT_COLUMNS[k]] ?? '')])
			) as Service['slots'],
			away,
			standby: r.standby,
			learning: r.learning
		};
	});
}

/** Contract 1.9: the Draft Rota's side facts, or null when the Sheet has not sent them. */
export async function getDraftMeta(db: D1Database): Promise<DraftMeta | null> {
	const row = await db
		.prepare(`SELECT value FROM meta WHERE key = 'draftMeta'`)
		.first<{ value: string }>();
	if (!row?.value) return null;
	try {
		const m = JSON.parse(row.value) as DraftMeta | null;
		if (!m || typeof m !== 'object') return null;
		return {
			filledAt: typeof m.filledAt === 'string' ? m.filledAt : null,
			until: typeof m.until === 'string' ? m.until : null,
			open: Array.isArray(m.open) ? m.open : []
		};
	} catch {
		return null;
	}
}

export async function draftData(db: D1Database) {
	const [draft, meta, draftMeta, people] = await Promise.all([
		listDraft(db),
		getMeta(db),
		getDraftMeta(db),
		listPeople(db)
	]);
	return {
		draft,
		draftMeta,
		// The same pick lists as the Schedule (the Sheet checks them again on save).
		choices: meta?.choices ?? EMPTY_CHOICES,
		names: onRota(people)
	};
}

/** One log, newest first, at most `limit` entries. */
export async function listLog(
	db: D1Database,
	kind: LogKind,
	limit = 50
): Promise<Record<string, string>[]> {
	const { results } = await db
		.prepare(`SELECT data FROM logs WHERE kind = ? ORDER BY pos LIMIT ?`)
		.bind(kind, limit)
		.all<{ data: string }>();
	return results.map((r) => JSON.parse(r.data) as Record<string, string>);
}

export async function logsData(db: D1Database) {
	const entries = await Promise.all(LOG_KINDS.map((k) => listLog(db, k)));
	return {
		logs: Object.fromEntries(LOG_KINDS.map((k, i) => [k, entries[i]])) as Record<
			LogKind,
			Record<string, string>[]
		>
	};
}
