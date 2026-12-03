// The newcomer's path from enquiry to a confident first Sunday (README "Newcomer path").
// Reads the rota mirror, the enquiries and the learning paths; writes only its own tables
// (newcomer_welcome, shadow_plans, migration 0038). Nothing goes to the Sheet and nothing is
// emailed. The person is always locals.rota; routes check the capability.
import { TRAINING_INFO, TRAINING_JOBS, type TrainingJob } from '#lib/admin-info.js';
import {
	HOW_ASK_DAYS,
	HOW_NOTE_MAX,
	NEW_DAYS,
	isJob,
	jobFromEnquiry,
	teamsFor,
	type PackTeam
} from '#lib/first-sunday.js';
import type { Person, Training } from '#lib/rota-types.js';
import { courseMarks, pathProgress, STEP_INFO } from '#lib/training-paths.js';
import { parseCoordinators } from './access.js';
import { passedCourses } from './courses.js';
import { addDays, audit, getMeta, listPeople, listTraining, sundaysFor } from './db.js';
import { listEnquiries, type Enquiry } from './enquiries.js';
import { livePaths, progressFor, trainingRow } from './training-paths.js';

const lower = (s: string) => s.trim().toLowerCase();
const tidy = (s: string) => lower(s.replace(/\s+/g, ' '));

// ---------- shadow plans ----------

export interface ShadowPlan {
	id: string;
	person: string;
	date: string;
	job: TrainingJob;
	/** A rota name, or '' while nobody is picked. */
	buddy: string;
	createdBy: string;
	feel: number | null;
	howNote: string;
	howAt: string | null;
}

interface PlanRow {
	id: string;
	person: string;
	date: string;
	job: string;
	buddy: string;
	created_by: string;
	feel: number | null;
	how_note: string;
	how_at: string | null;
}

const toPlan = (r: PlanRow): ShadowPlan => ({
	id: r.id,
	person: r.person,
	date: r.date,
	job: isJob(r.job) ? r.job : 'sound',
	buddy: r.buddy,
	createdBy: r.created_by,
	feel: r.feel,
	howNote: r.how_note,
	howAt: r.how_at
});

const PLAN_COLS = `id, person, date, job, buddy, created_by, feel, how_note, how_at`;

export async function planFor(db: D1Database, person: string): Promise<ShadowPlan | null> {
	const r = await db
		.prepare(`SELECT ${PLAN_COLS} FROM shadow_plans WHERE person = ? AND ended_at IS NULL`)
		.bind(person)
		.first<PlanRow>();
	return r ? toPlan(r) : null;
}

export async function livePlans(db: D1Database): Promise<ShadowPlan[]> {
	const { results } = await db
		.prepare(`SELECT ${PLAN_COLS} FROM shadow_plans WHERE ended_at IS NULL ORDER BY date`)
		.all<PlanRow>();
	return results.map(toPlan);
}

/** Days this person is showing someone the ropes, from `from` on. */
export async function showingFor(
	db: D1Database,
	buddy: string,
	from: string
): Promise<ShadowPlan[]> {
	const { results } = await db
		.prepare(
			`SELECT ${PLAN_COLS} FROM shadow_plans
			 WHERE buddy = ? AND date >= ? AND ended_at IS NULL ORDER BY date`
		)
		.bind(buddy, from)
		.all<PlanRow>();
	return results.map(toPlan);
}

export type Outcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

const no = (status: number, message: string): Outcome => ({ ok: false, status, message });

/**
 * Record a first (shadow) Sunday. Both names must be on the Roster (the buddy On rota, and
 * not the newcomer). A change ends the old plan and adds a new one; the same day, job and
 * buddy again does nothing, so an answer already given is never lost.
 */
export async function setPlan(
	db: D1Database,
	input: { person: string; date: string; job: string; buddy: string },
	by: string,
	today: string,
	now = new Date()
): Promise<Outcome> {
	const people = await listPeople(db);
	const person = people.find((p) => p.rota === input.person);
	if (!person) return no(404, 'Nobody on the Roster has that name.');
	if (!isJob(input.job)) return no(400, 'Pick the job they will be watching.');
	const date = input.date;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)))
		return no(400, 'Pick the day.');
	const buddy = input.buddy;
	if (buddy) {
		if (buddy === person.rota) return no(400, 'Pick someone else to sit with them.');
		const b = people.find((p) => p.rota === buddy);
		if (!b || lower(b.status) !== 'on rota') return no(400, 'Pick a buddy who is on the rota.');
	}
	const cur = await planFor(db, person.rota);
	if (cur && cur.date === date && cur.job === input.job && cur.buddy === buddy)
		return { ok: true, message: 'Saved.' };
	// A past day can only be one already recorded (changing its buddy), never a new one.
	if (date !== cur?.date && (date < today || date > addDays(today, 366)))
		return no(400, 'Pick a day from today onwards.');
	if (cur) await endPlan(db, person.rota, by, now);
	// Same day, only the buddy or job changed: what they said about that day stays.
	const kept = cur && cur.date === date ? cur : null;
	await db
		.prepare(
			`INSERT INTO shadow_plans (id, person, date, job, buddy, created_at, created_by, feel, how_note, how_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			crypto.randomUUID(),
			person.rota,
			date,
			input.job,
			buddy,
			now.toISOString(),
			by,
			kept?.feel ?? null,
			kept?.howNote ?? '',
			kept?.howAt ?? null
		)
		.run();
	await audit(db, by, 'shadowPlan', { person: person.rota, date, job: input.job, buddy });
	return { ok: true, message: 'Saved. They and their buddy see it on My Sundays.' };
}

async function endPlan(db: D1Database, person: string, by: string, now: Date): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE shadow_plans SET ended_at = ?, ended_by = ? WHERE person = ? AND ended_at IS NULL`
		)
		.bind(now.toISOString(), by, person)
		.run();
	return (r.meta?.changes ?? 0) > 0;
}

/** Call a planned day off. The row is kept. */
export async function cancelPlan(
	db: D1Database,
	person: string,
	by: string,
	now = new Date()
): Promise<Outcome> {
	if (!(await endPlan(db, person, by, now))) return no(404, 'There is no day to take off.');
	await audit(db, by, 'shadowPlanCancel', { person });
	return { ok: true, message: 'Taken off. Nobody was told.' };
}

/** Is "How was it?" waiting for this plan today? The day has passed, and not long ago. */
export const howAsked = (plan: ShadowPlan | null, today: string): boolean =>
	!!plan && !plan.howAt && plan.date < today && plan.date >= addDays(today, -HOW_ASK_DAYS);

/** The newcomer's own answer, once, after their day. */
export async function answerHow(
	db: D1Database,
	person: string,
	input: { feel: unknown; note: string },
	today: string,
	now = new Date()
): Promise<Outcome> {
	const feel = Number(input.feel);
	if (!Number.isInteger(feel) || feel < 1 || feel > 5) return no(400, 'Pick how it felt.');
	const r = await db
		.prepare(
			`UPDATE shadow_plans SET feel = ?, how_note = ?, how_at = ?
			 WHERE person = ? AND ended_at IS NULL AND how_at IS NULL AND date < ? AND date >= ?`
		)
		.bind(
			feel,
			input.note.trim().slice(0, HOW_NOTE_MAX),
			now.toISOString(),
			person,
			today,
			addDays(today, -HOW_ASK_DAYS)
		)
		.run();
	if (!(r.meta?.changes ?? 0)) return no(409, 'There is nothing to answer just now.');
	return { ok: true, message: 'Thank you. Only the coordinators see your answer.' };
}

// ---------- who is new ----------

/** The days before today this person served: on a job or learning, and not away. */
export async function servedDates(db: D1Database, rota: string, today: string): Promise<string[]> {
	const rows = await sundaysFor(db, rota, '0000-01-01', 2000);
	return [
		...new Set(
			rows
				.filter((r) => r.service.date < today && !r.away && (r.jobs.length > 0 || r.learning))
				.map((r) => r.service.date)
		)
	].sort();
}

const trainedAnywhere = (row: Training | undefined) =>
	TRAINING_JOBS.some((j) => (row?.[j] ?? '').trim() === 'Trained');

/** The newest enquiry made with this address, if any. Compared here, never shown. */
const enquiryByEmail = (enquiries: Enquiry[], email: string) =>
	email.trim()
		? enquiries.find((e) => e.stage !== 'closed' && lower(e.contact) === lower(email))
		: undefined;

export interface Welcome {
	firstSeen: string;
	dismissed: boolean;
}

export async function welcomeRow(db: D1Database, person: string): Promise<Welcome | null> {
	const r = await db
		.prepare(`SELECT first_seen, dismissed_at FROM newcomer_welcome WHERE person = ?`)
		.bind(person)
		.first<{ first_seen: string; dismissed_at: string | null }>();
	return r ? { firstSeen: r.first_seen, dismissed: !!r.dismissed_at } : null;
}

/** "Hide this": the welcome stays away. The row is made if it is not there. */
export async function dismissWelcome(
	db: D1Database,
	person: string,
	now = new Date()
): Promise<void> {
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO newcomer_welcome (person, first_seen, dismissed_at) VALUES (?, ?, ?)
			 ON CONFLICT (person) DO UPDATE SET dismissed_at = COALESCE(newcomer_welcome.dismissed_at, excluded.dismissed_at)`
		)
		.bind(person, at, at)
		.run();
}

export interface WelcomeJob {
	job: TrainingJob;
	label: string;
	tone: string;
	done: number;
	total: number;
	steps: { id: string; title: string; kind: string; done: boolean }[];
}

async function welcomeJobs(
	db: D1Database,
	rota: string,
	jobs: TrainingJob[]
): Promise<WelcomeJob[]> {
	if (!jobs.length) return [];
	const [paths, marks, passed] = await Promise.all([
		livePaths(db),
		progressFor(db, rota),
		passedCourses(db, rota)
	]);
	return jobs.map((job) => {
		const steps = paths.find((p) => p.job === job)?.steps ?? [];
		const mine = [...marks.filter((m) => m.job === job), ...courseMarks(steps, passed)];
		const progress = pathProgress(steps, mine);
		return {
			job,
			label: TRAINING_INFO[job].job,
			tone: TRAINING_INFO[job].tone,
			done: progress.done,
			total: progress.total,
			steps: steps.slice(0, 3).map((s) => ({
				id: s.id,
				title: s.title,
				kind: STEP_INFO[s.kind].label,
				done: mine.some((m) => m.stepId === s.id)
			}))
		};
	});
}

/** Coordinators as Setup C10 names them, first names, in the Roster's spelling. */
export function coordinatorNames(text: string | null | undefined, people: Person[]): string[] {
	return parseCoordinators(text).map((name) => {
		const p = people.find((x) => lower(x.rota) === name);
		return p ? p.rota : name.charAt(0).toUpperCase() + name.slice(1);
	});
}

export interface NewcomerView {
	/** The welcome panel, or null once they have served, hidden it, or were never new. */
	welcome: {
		coordinators: string[];
		jobs: WelcomeJob[];
		teams: PackTeam[];
	} | null;
	/** Their own planned first Sunday, today or later. */
	plan: { date: string; job: string; jobLabel: string; tone: string; buddy: string } | null;
	/** Days they are showing someone the ropes. */
	showing: { date: string; person: string; jobLabel: string; tone: string }[];
	/** The day "How was it?" is about, or null. */
	howAsk: string | null;
}

/**
 * Everything My Sundays needs about being new or helping someone new. The first time a person
 * looks new (never served, no learning ticked, Trained on nothing; or a first day is planned,
 * or an enquiry used their address) the hub remembers it, so ticking a first step does not
 * make the welcome vanish.
 */
export async function newcomerFor(
	db: D1Database,
	rota: string,
	today: string,
	now = new Date()
): Promise<NewcomerView> {
	const [served, plan, showing, row, people, training, marks, enquiries, meta] = await Promise.all([
		servedDates(db, rota, today),
		planFor(db, rota),
		showingFor(db, rota, today),
		welcomeRow(db, rota),
		listPeople(db),
		listTraining(db),
		progressFor(db, rota),
		listEnquiries(db, { limit: 200 }),
		getMeta(db)
	]);
	const me = people.find((p) => p.rota === rota);
	const levels = me ? trainingRow(training, me) : undefined;
	const enquiry = me ? enquiryByEmail(enquiries, me.email) : undefined;
	const servedYet = served.length > 0 || (!!plan && plan.date < today);

	let welcome = row;
	if (!welcome && !servedYet && me) {
		// A coordinator with no past rows is not a newcomer.
		const leads = parseCoordinators(meta?.setup?.coordinators).includes(lower(rota));
		const looksNew =
			!!plan || !!enquiry || (!leads && marks.length === 0 && !trainedAnywhere(levels));
		if (looksNew) {
			await db
				.prepare(
					`INSERT INTO newcomer_welcome (person, first_seen) VALUES (?, ?) ON CONFLICT (person) DO NOTHING`
				)
				.bind(rota, now.toISOString())
				.run();
			welcome = { firstSeen: now.toISOString(), dismissed: false };
		}
	}

	let panel: NewcomerView['welcome'] = null;
	if (welcome && !welcome.dismissed && !servedYet) {
		const curious = enquiry ? jobFromEnquiry(enquiry.job) : null;
		const learning = TRAINING_JOBS.filter((j) => (levels?.[j] ?? '').trim() === 'Training');
		const jobs = [
			...new Set([
				...(plan ? [plan.job] : []),
				...(curious ? [curious] : []),
				...(!plan && !curious ? learning : [])
			])
		].slice(0, 2);
		const all = coordinatorNames(meta?.setup?.coordinators, people).filter((c) => c !== rota);
		// The one who planned their day is "their" coordinator; otherwise every coordinator.
		const own = plan ? all.filter((c) => c === plan.createdBy) : [];
		panel = {
			coordinators: own.length ? own : all,
			jobs: await welcomeJobs(db, rota, jobs),
			teams: teamsFor(jobs)
		};
	}

	return {
		welcome: panel,
		// "Your first Sunday" is only for someone who has not served yet: a stray plan on a
		// person with Sundays behind them is not their first.
		plan:
			plan && plan.date >= today && !servedYet
				? {
						date: plan.date,
						job: plan.job,
						jobLabel: TRAINING_INFO[plan.job].job,
						tone: TRAINING_INFO[plan.job].tone,
						buddy: plan.buddy
					}
				: null,
		showing: showing.map((s) => ({
			date: s.date,
			person: s.person,
			jobLabel: TRAINING_INFO[s.job].job,
			tone: TRAINING_INFO[s.job].tone
		})),
		howAsk: howAsked(plan, today) ? plan!.date : null
	};
}

/** The pack(s) that fit this person, for /my/first-sunday. */
export async function myTeams(db: D1Database, rota: string): Promise<PackTeam[]> {
	const [plan, people, enquiries] = await Promise.all([
		planFor(db, rota),
		listPeople(db),
		listEnquiries(db, { limit: 200 })
	]);
	const me = people.find((p) => p.rota === rota);
	const enquiry = me ? enquiryByEmail(enquiries, me.email) : undefined;
	const curious = enquiry ? jobFromEnquiry(enquiry.job) : null;
	return teamsFor([...(plan ? [plan.job] : []), ...(curious ? [curious] : [])]);
}

// ---------- the coordinators' side ----------

/** Days a coordinator can pick: the Sheet's upcoming service days, else the next Sundays. */
export async function planDays(db: D1Database, today: string): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT DISTINCT date FROM services WHERE date >= ? ORDER BY date LIMIT 12`)
		.bind(today)
		.all<{ date: string }>();
	if (results.length) return results.map((r) => r.date);
	const toSunday = (7 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7;
	return Array.from({ length: 8 }, (_, i) => addDays(today, toSunday + i * 7));
}

export interface EnquiryTodo {
	/** The Roster person this enquiry turned into, once the hub can see one. */
	rota: string | null;
	/** Matched by full name, not email: worth a second look. */
	byName: boolean;
	roster: boolean;
	date: boolean;
	buddy: boolean;
}

/**
 * What a coordinator still has to do by hand for each enquiry that has tried or joined,
 * ticked from what the hub can see. For coordinator pages only: it compares real contact
 * details with the Roster, and returns only the Roster name.
 */
export function enquiryTodos(
	enquiries: Pick<Enquiry, 'id' | 'name' | 'contact'>[],
	people: Person[],
	plans: ShadowPlan[]
): Map<number, EnquiryTodo> {
	return new Map(
		enquiries.map((e) => {
			const byEmail = people.find((p) => p.email && lower(p.email) === lower(e.contact));
			// A phone enquiry has no address to match: a whole name (two words or more) will do.
			const byName =
				!byEmail && !e.contact.includes('@') && tidy(e.name).includes(' ')
					? people.filter((p) => tidy(p.full) === tidy(e.name))
					: [];
			const p = byEmail ?? (byName.length === 1 ? byName[0] : undefined);
			const plan = p ? plans.find((x) => x.person === p.rota) : undefined;
			return [
				e.id,
				{
					rota: p?.rota ?? null,
					byName: !!p && !byEmail,
					// "So they can sign in": On rota with an email.
					roster: !!p && lower(p.status) === 'on rota' && !!p.email.trim(),
					date: !!plan,
					buddy: !!plan?.buddy
				}
			];
		})
	);
}

export type NewStage = 'no-date' | 'no-buddy' | 'planned' | 'served';

export interface NewPerson {
	rota: string;
	stage: NewStage;
	/** The first day the hub knows about: seen, planned or served. '' when none. */
	since: string;
	plan: { date: string; jobLabel: string; tone: string; buddy: string } | null;
	jobs: { label: string; tone: string; done: number; total: number }[];
	served: number;
	how: { feel: number; note: string } | null;
	/** They have opened My Sundays while new (so they can sign in). */
	seen: boolean;
}

/**
 * People in their first eight weeks (newcomers.manage): anyone On rota whom the hub first saw
 * as new, or with a first day planned, in that time; and anyone it has no record of yet who
 * has never served and is Trained on nothing (added to the Sheet, not started).
 */
export async function newPeople(db: D1Database, today: string): Promise<NewPerson[]> {
	const [people, training, plans, enquiries, welcomes, meta] = await Promise.all([
		listPeople(db),
		listTraining(db),
		livePlans(db),
		listEnquiries(db, { limit: 200 }),
		db
			.prepare(`SELECT person, first_seen FROM newcomer_welcome`)
			.all<{ person: string; first_seen: string }>(),
		getMeta(db)
	]);
	const leads = parseCoordinators(meta?.setup?.coordinators);
	const cutoff = addDays(today, -NEW_DAYS);
	const onRota = people.filter((x) => lower(x.status) === 'on rota');
	// Everyone's served dates together, not one person after another (docs/PERFORMANCE.md).
	const servedAll = await Promise.all(onRota.map((p) => servedDates(db, p.rota, today)));
	const out: (Omit<NewPerson, 'jobs'> & { jobs: Promise<NewPerson['jobs']> })[] = [];
	for (const [i, p] of onRota.entries()) {
		const plan = plans.find((x) => x.person === p.rota) ?? null;
		const first = welcomes.results.find((s) => s.person === p.rota)?.first_seen.slice(0, 10);
		const served = servedAll[i];
		const starts = [first, plan?.date, served[0]].filter((d): d is string => !!d).sort();
		const isNew =
			first || plan
				? starts[0] >= cutoff
				: served.length === 0 &&
					!leads.includes(lower(p.rota)) &&
					!trainedAnywhere(trainingRow(training, p));
		if (!isNew) continue;
		const enquiry = enquiryByEmail(enquiries, p.email);
		const curious = enquiry ? jobFromEnquiry(enquiry.job) : null;
		const jobs = [...new Set([...(plan ? [plan.job] : []), ...(curious ? [curious] : [])])];
		const done = served.length > 0 || (!!plan && plan.date < today);
		out.push({
			rota: p.rota,
			stage: done ? 'served' : !plan ? 'no-date' : !plan.buddy ? 'no-buddy' : 'planned',
			since: starts[0] ?? '',
			plan: plan
				? {
						date: plan.date,
						jobLabel: TRAINING_INFO[plan.job].job,
						tone: TRAINING_INFO[plan.job].tone,
						buddy: plan.buddy
					}
				: null,
			// Started now, awaited together below.
			jobs: welcomeJobs(db, p.rota, jobs).then((list) =>
				list.map(({ label, tone, done, total }) => ({ label, tone, done, total }))
			),
			served: served.length,
			how: plan?.howAt && plan.feel ? { feel: plan.feel, note: plan.howNote } : null,
			seen: !!first
		});
	}
	const ready: NewPerson[] = await Promise.all(
		out.map(async (x) => ({ ...x, jobs: await x.jobs }))
	);
	const order: NewStage[] = ['no-date', 'no-buddy', 'planned', 'served'];
	return ready.sort(
		(a, b) => order.indexOf(a.stage) - order.indexOf(b.stage) || a.rota.localeCompare(b.rota)
	);
}

// ---------- calendar ----------

/**
 * All-day events for the personal feed: the person's own first Sunday, and the days they are
 * showing someone. Names are rota first names only.
 */
export async function planEvents(
	db: D1Database,
	rota: string,
	from: string,
	stamp: string
): Promise<string[]> {
	const [own, showing] = await Promise.all([planFor(db, rota), showingFor(db, rota, from)]);
	const esc = (v: string) => v.replace(/([,;\\])/g, '\\$1');
	const event = (id: string, date: string, summary: string) =>
		[
			'BEGIN:VEVENT',
			`UID:first-${id}@crestview-media-hub`,
			`DTSTAMP:${stamp}`,
			`DTSTART;VALUE=DATE:${date.replaceAll('-', '')}`,
			`DTEND;VALUE=DATE:${addDays(date, 1).replaceAll('-', '')}`,
			`SUMMARY:${esc(summary)}`,
			'END:VEVENT'
		].join('\r\n');
	const mine =
		own && own.date >= from
			? [
					event(
						own.id,
						own.date,
						`Crestview Media: your first Sunday (${TRAINING_INFO[own.job].job})${own.buddy ? `, with ${own.buddy}` : ''}`
					)
				]
			: [];
	return [
		...mine,
		...showing.map((s) =>
			event(
				s.id,
				s.date,
				`Crestview Media: showing ${s.person} the ropes (${TRAINING_INFO[s.job].job})`
			)
		)
	];
}
