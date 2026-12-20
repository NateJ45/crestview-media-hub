// Rota health on the server: loads the mirror and runs the pure definitions in
// #lib/rota-health, plus the two small things coordinators keep here (docs/REFERENCE.md "Rota health"):
// the recruiting goal (one `documents` row, kind `rota-goal`) and the decisions list (kind
// `decision`, one row each, archived never deleted). Both live in D1, never in the repo.
import {
	aheadShare,
	awayRate,
	bench,
	heavyMonths,
	loadReport,
	onRotaFrom,
	servedByDay,
	soloTrained,
	type BenchJob,
	type HeavyMonth,
	type SoloJob,
	type LoadReport
} from '#lib/rota-health.js';
import { addDays, listPeople, listTraining, servicesInRange } from './db.js';
import { draftHelper } from './rota-draft.js';

/** How far ahead "down for a lot" and "nobody fits" look. */
export const HEALTH_DRAFT_WEEKS = 8;
import {
	archive,
	createDocument,
	getBySlug,
	getDocument,
	listDocuments,
	saveDraft,
	type Doc
} from './documents.js';

export const GOAL_KIND = 'rota-goal';
export const GOAL_SLUG = 'recruiting';
export const DECISION_KIND = 'decision';

export interface Goal {
	target: number;
	soundTarget: number;
	/** Joined enquiries count from this day (yyyy-MM-dd). */
	since: string;
	by: string;
}

export interface GoalView extends Goal {
	set: boolean;
	joined: number;
	daysLeft: number;
}

export const DECISION_STATUS = ['open', 'agreed', 'done', 'dropped'] as const;
export type DecisionStatus = (typeof DECISION_STATUS)[number];
export const DECISION_WORDS: Record<DecisionStatus, string> = {
	open: 'Open',
	agreed: 'Agreed',
	done: 'Done',
	dropped: 'Dropped'
};

export interface Decision {
	id: string;
	title: string;
	owner: string;
	by: string;
	status: DecisionStatus;
	note: string;
	updatedAt: string;
}

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const int = (v: unknown, lo: number, hi: number) => {
	const n = Math.round(Number(v));
	return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

function toGoal(meta: Record<string, unknown>): Goal | null {
	const target = int(meta.target, 1, 50);
	const soundTarget = int(meta.soundTarget, 0, 50);
	if (target === null || soundTarget === null || !isDay(meta.since) || !isDay(meta.by)) return null;
	return { target, soundTarget, since: meta.since, by: meta.by };
}

/** Check a goal from a form; a problem names the field. */
export function parseGoal(f: FormData): { goal: Goal } | { problem: string; field: string } {
	const target = int(f.get('target'), 1, 50);
	if (target === null) return { problem: 'Give a number of people from 1 to 50.', field: 'target' };
	const soundTarget = int(f.get('soundTarget'), 0, 50);
	if (soundTarget === null || soundTarget > target)
		return { problem: 'Sound should be a number no bigger than the total.', field: 'soundTarget' };
	const since = String(f.get('since') ?? '');
	if (!isDay(since)) return { problem: 'Pick the day counting starts.', field: 'since' };
	const by = String(f.get('by') ?? '');
	if (!isDay(by) || by <= since)
		return { problem: 'Pick a deadline after the start.', field: 'by' };
	return { goal: { target, soundTarget, since, by } };
}

export async function saveGoal(db: D1Database, goal: Goal, by: string) {
	const doc = await getBySlug(db, GOAL_KIND, GOAL_SLUG);
	const content = { title: 'Recruiting goal', meta: { ...goal } };
	if (!doc) return createDocument(db, { kind: GOAL_KIND, slug: GOAL_SLUG, ...content }, by);
	return saveDraft(db, doc.id, content, by);
}

async function joinedSince(db: D1Database, since: string): Promise<number> {
	const r = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM enquiries WHERE stage = 'joined' AND COALESCE(stage_changed_at, created_at) >= ?`
		)
		.bind(since)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

const dayDiff = (from: string, to: string) =>
	Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export async function goalView(db: D1Database, today: string): Promise<GoalView | null> {
	const doc = await getBySlug(db, GOAL_KIND, GOAL_SLUG);
	const goal = doc && doc.status !== 'archived' ? toGoal(doc.meta) : null;
	if (!goal) return null;
	return {
		...goal,
		set: true,
		joined: await joinedSince(db, goal.since),
		daysLeft: Math.max(0, dayDiff(today, goal.by))
	};
}

function toDecision(d: Doc): Decision {
	const m = d.meta as Record<string, unknown>;
	const status = DECISION_STATUS.includes(m.status as DecisionStatus)
		? (m.status as DecisionStatus)
		: 'open';
	return {
		id: d.id,
		title: d.title,
		owner: typeof m.owner === 'string' ? m.owner : '',
		by: isDay(m.by) ? m.by : '',
		status,
		note: typeof m.note === 'string' ? m.note : '',
		updatedAt: d.updatedAt
	};
}

/** Open and agreed first, then by date. */
export async function listDecisions(db: D1Database): Promise<Decision[]> {
	const rank: Record<DecisionStatus, number> = { open: 0, agreed: 1, done: 2, dropped: 3 };
	return (await listDocuments(db, DECISION_KIND))
		.map(toDecision)
		.sort(
			(a, b) =>
				rank[a.status] - rank[b.status] ||
				(a.by || '9999').localeCompare(b.by || '9999') ||
				a.title.localeCompare(b.title)
		);
}

export function parseDecision(
	f: FormData
):
	| { title: string; meta: Omit<Decision, 'id' | 'title' | 'updatedAt'> }
	| { problem: string; field: string } {
	const title = String(f.get('title') ?? '').trim();
	if (!title) return { problem: 'Say what is being decided.', field: 'title' };
	if (title.length > 160) return { problem: 'Keep it under 160 characters.', field: 'title' };
	const owner = String(f.get('owner') ?? '')
		.trim()
		.slice(0, 80);
	const by = String(f.get('by') ?? '');
	if (by && !isDay(by)) return { problem: 'Pick a date, or leave it empty.', field: 'by' };
	const status = String(f.get('status') ?? 'open') as DecisionStatus;
	if (!DECISION_STATUS.includes(status)) return { problem: 'Pick a status.', field: 'status' };
	const note = String(f.get('note') ?? '')
		.trim()
		.slice(0, 600);
	return { title, meta: { owner, by, status, note } };
}

export async function addDecision(
	db: D1Database,
	d: { title: string; meta: Record<string, unknown> },
	by: string
) {
	return createDocument(
		db,
		{
			kind: DECISION_KIND,
			slug: `d-${crypto.randomUUID().slice(0, 8)}`,
			title: d.title,
			meta: d.meta
		},
		by
	);
}

export async function updateDecision(
	db: D1Database,
	id: string,
	d: { title: string; meta: Record<string, unknown> },
	by: string
) {
	const doc = await getDocument(db, id);
	if (!doc || doc.kind !== DECISION_KIND) return { ok: false as const, problem: 'not-found' };
	return saveDraft(db, id, { title: d.title, meta: d.meta }, by);
}

export async function archiveDecision(db: D1Database, id: string, by: string) {
	const doc = await getDocument(db, id);
	if (!doc || doc.kind !== DECISION_KIND) return { ok: false as const, problem: 'not-found' };
	return archive(db, id, by);
}

export interface HealthData {
	/** Per job, who can do it alone; months with a lot on; what the draft could not fill. */
	solo: SoloJob[];
	heavy: HeavyMonth[];
	/** `id`: the row and its place, as one date can hold two services with the same job. */
	unfilled: { id: string; date: string; job: string; service: string; why: string }[];
	today: string;
	report: LoadReport;
	bench: BenchJob[];
	awayRate: number;
	teamSize: number;
	goal: GoalView | null;
}

/** Everything the page shows except decisions (they load separately, staff see them too). */
export async function healthData(
	db: D1Database,
	today: string,
	year?: number
): Promise<HealthData> {
	const [services, people, training, goal] = await Promise.all([
		servicesInRange(db, '0000-01-01', '9999-12-31'),
		listPeople(db),
		listTraining(db),
		goalView(db, today)
	]);
	const report = loadReport(services, people, today, year);
	const { days } = servedByDay(services);
	// Who counts for the chosen year: on the rota from today, or from Jan 1 of a later year.
	const from = [today, `${report.year}-01-01`].sort().at(-1)!;
	const teamSize = people.filter((p) => onRotaFrom(p, from)).length;
	const past = days.filter((d) => d < today && d >= addDays(today, -364));
	const q = awayRate(services, past, teamSize);
	const yearDays = days.filter((d) => d.startsWith(String(report.year)));
	const draft = await draftHelper(db, today, HEALTH_DRAFT_WEEKS);
	return {
		today,
		solo: soloTrained(training, people, today),
		heavy: heavyMonths(
			services.filter((s) => s.date <= addDays(today, HEALTH_DRAFT_WEEKS * 7)),
			people,
			today
		),
		/** Open jobs in the next weeks with nobody the draft helper could suggest, and why. */
		unfilled: draft.days.flatMap((d) =>
			d.slots
				.filter((x) => !x.pick)
				.map((x) => ({
					id: `${x.serviceId}:${x.slot}`,
					date: d.date,
					job: x.job,
					service: x.place ?? x.service,
					why: x.gap
				}))
		),
		report,
		bench: bench(services, training, people, yearDays, q, from),
		awayRate: q,
		teamSize,
		goal
	};
}

/** The no-names numbers for church staff and the daily stats. */
export async function teamHealth(db: D1Database, today: string) {
	const { report, bench: b, goal, solo, heavy, unfilled } = await healthData(db, today);
	const sound = b.find((j) => j.job === 'sound');
	return {
		year: report.year,
		avgShare: report.team.avgShare,
		above2: report.team.above2,
		everySunday: report.team.everySunday,
		serviceDays: report.team.serviceDays,
		soundTrained: sound?.trained ?? 0,
		soundNeeded: sound?.needed ?? 0,
		// Counts only: church staff never see a name here.
		jobsUnderThree: solo.filter((j) => j.under).length,
		peopleOverAsked: new Set(heavy.map((h) => h.name)).size,
		cannotFill: unfilled.length,
		goal
	};
}

/** For DailyStats: the average share of the next 52 weeks. */
export async function aheadShareFor(db: D1Database, today: string): Promise<number | null> {
	const to = addDays(today, 364);
	return aheadShare(await servicesInRange(db, today, to), today, to);
}
