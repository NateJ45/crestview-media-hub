// Read side of the coordinator area: plain functions over the D1 mirror, so every
// (admin) load stays a thin wrapper and the tests run them against node:sqlite.
import {
	LOG_KINDS,
	SLOT_COLUMNS,
	SLOT_KEYS,
	type Choices,
	type LogKind,
	type Person,
	type Service
} from '#lib/rota-types.js';
import {
	addDays,
	getMeta,
	listChecklists,
	listPeople,
	listTraining,
	servicesInRange
} from './db.js';
import { fillCandidates, type FillSlot } from './admin-fill.js';
export { SLOT_INFO, TRAINING_JOBS, type TrainingJob } from '#lib/admin-info.js';

export const ADMIN_WEEKS = 8;

/** Everyone the Schedule can name: Roster people who are On rota, in Roster order. */
export function onRota(people: Person[]): string[] {
	return people.filter((p) => p.status === 'On rota').map((p) => p.rota);
}

export interface WeekGroup {
	date: string;
	/** The open slots that Sunday, each with the people who could fill it. */
	slots: FillSlot[];
}

function byDate(slots: FillSlot[]): WeekGroup[] {
	const out: WeekGroup[] = [];
	for (const s of slots) {
		const last = out.at(-1);
		if (last && last.date === s.date) last.slots.push(s);
		else out.push({ date: s.date, slots: [s] });
	}
	return out;
}

export interface SignInRow {
	rota: string;
	lastSeen: string;
}

/** Better Auth's D1 dates can come back as ISO text or as epoch numbers. */
function toIso(v: unknown): string {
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

export async function overviewData(db: D1Database, today: string) {
	const [services, people, training, signIns, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)),
		listPeople(db),
		listTraining(db),
		recentSignIns(db),
		getMeta(db)
	]);
	const open = fillCandidates(services, people, training);
	return {
		today,
		weeks: byDate(open),
		openCount: open.length,
		onRotaCount: onRota(people).length,
		signIns,
		syncedAt: meta?.syncedAt ?? ''
	};
}

const EMPTY_CHOICES: Choices = {
	services: [],
	maxPerMonth: [],
	contact: [],
	training: [],
	slots: {}
};

export async function scheduleData(db: D1Database, today: string, weeks = ADMIN_WEEKS) {
	const [services, people, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, weeks * 7 - 1)),
		listPeople(db),
		getMeta(db)
	]);
	return {
		today,
		weeks,
		services,
		names: onRota(people),
		choices: meta?.choices ?? EMPTY_CHOICES
	};
}

export async function rosterData(db: D1Database) {
	return { people: await listPeople(db) };
}

export async function trainingData(db: D1Database) {
	const [training, meta] = await Promise.all([listTraining(db), getMeta(db)]);
	const choices = meta?.choices?.training?.length
		? meta.choices.training
		: ['Trained', 'Training', 'Not trained'];
	return { training, choices };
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
			slots: Object.fromEntries(
				SLOT_KEYS.map((k) => [k, String(r[SLOT_COLUMNS[k]] ?? '')])
			) as Service['slots'],
			away,
			standby: r.standby,
			learning: r.learning
		};
	});
}

export async function draftData(db: D1Database) {
	return { draft: await listDraft(db) };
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
