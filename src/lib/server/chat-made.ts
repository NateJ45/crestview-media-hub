// Facts for the rooms that make themselves (chat build C, docs/CHAT-NEXT-PLAN.md section 2), read
// from what the hub already knows: the Training tab (job sub-rooms), the newcomer plans (First
// Sunday rooms) and the events list (one room per published event). Like chat-crew.ts it reads no
// chat table and writes nothing; server/chat.ts turns these facts into a door in `accessForRoom`.
//
// Never: a newcomer's name in a room id (the id is a hash), drafts, away dates or contacts.
import { FIRST_OPEN_DAYS, FIRST_READ_DAYS, JOB_ROOMS, type JobRoomKey } from '#lib/chat-hub.js';

/** This person's Training tab words per job, from their own row only. Empty when none. */
export async function jobWordsOf(
	db: D1Database,
	rota: string | null
): Promise<Partial<Record<JobRoomKey, string>>> {
	if (!rota?.trim()) return {};
	// Fixed column names only (JOB_ROOMS), never typed text. photo and video arrived later.
	const r = await db
		.prepare(
			`SELECT camera, sound, pro, stream, photo, video FROM training WHERE lower(trim(name)) = ?`
		)
		.bind(rota.trim().toLowerCase())
		.first<Record<JobRoomKey, string | null>>()
		.catch(() => null);
	if (!r) return {};
	const out: Partial<Record<JobRoomKey, string>> = {};
	for (const j of JOB_ROOMS) out[j.key] = (r[j.key] ?? '').trim();
	return out;
}

/** Rota names Trained or Training in one job (for group mentions). Read at send time. */
export async function peopleInJob(db: D1Database, job: JobRoomKey): Promise<string[]> {
	if (!JOB_ROOMS.some((j) => j.key === job)) return [];
	const { results } = await db
		.prepare(
			`SELECT name FROM training WHERE lower(trim(${job})) IN ('trained', 'training') LIMIT 200`
		)
		.all<{ name: string }>()
		.catch(() => ({ results: [] as { name: string }[] }));
	return results.map((r) => r.name);
}

async function sha12(s: string): Promise<string> {
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
	return [...new Uint8Array(d)]
		.slice(0, 6)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

/** A newcomer's room id: a hash of their rota name, so the id never shows who it is for. */
export const firstRoomIdOf = async (person: string) =>
	`first:${await sha12(`first:${person.trim().toLowerCase()}`)}`;

export interface FirstFacts {
	roomId: string;
	/** SERVER SIDE ONLY: the newcomer and their buddy (rota names). */
	person: string;
	buddy: string;
	date: string;
	/** open: writable; over: read only for them; gone: leaders only. */
	phase: 'open' | 'over' | 'gone';
}

const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Every live First Sunday plan as a room. Plans end when changed; a new live row keeps the room. */
export async function firstRooms(db: D1Database, today: string): Promise<FirstFacts[]> {
	const { results } = await db
		.prepare(`SELECT person, buddy, date FROM shadow_plans WHERE ended_at IS NULL LIMIT 100`)
		.all<{ person: string; buddy: string; date: string }>()
		.catch(() => ({ results: [] as { person: string; buddy: string; date: string }[] }));
	const out: FirstFacts[] = [];
	for (const r of results) {
		const d = r.date.slice(0, 10);
		const phase =
			today <= addDays(d, FIRST_OPEN_DAYS)
				? 'open'
				: today <= addDays(d, FIRST_READ_DAYS)
					? 'over'
					: 'gone';
		out.push({
			roomId: await firstRoomIdOf(r.person),
			person: r.person,
			buddy: r.buddy,
			date: d,
			phase
		});
	}
	return out;
}

export interface EventRoomRow {
	id: string;
	team: string;
	title: string;
	date: string;
}

/** Published (never draft), open events from today on, for one room each in the rail. */
export async function upcomingEvents(db: D1Database, today: string): Promise<EventRoomRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, team, title, date FROM events
			 WHERE draft = 0 AND status = 'open' AND date >= ? ORDER BY date LIMIT 20`
		)
		.bind(today)
		.all<EventRoomRow>()
		.catch(() => ({ results: [] as EventRoomRow[] }));
	return results;
}
