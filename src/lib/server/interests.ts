// "I'm interested" (table interests, migrations/0123; docs/TEAMS-PLAN.md "Try something new").
// App-owned. One LIVE row per person and key (a unique index): pressing twice is a no-op,
// taking it back sets `withdrawn_at` (the row stays), a coordinator being in touch sets
// `handled_at`. Nothing is deleted, emailed or sent to the Sheet. The person is always
// `personKey(locals)`, never a form field. Reads never throw (home must draw without it).
import { isInviteKey, type InviteKey } from '#lib/invites.js';
import { jobName } from '#lib/job-wording.js';

export interface Interest {
	id: number;
	/** personKey: a Roster name, or `guest:<id>` off the Roster. */
	person: string;
	key: InviteKey;
	at: string;
	handledAt: string | null;
}

interface Row {
	id: number;
	person: string;
	key: string;
	at: string;
	handled_at: string | null;
}

const toInterest = (r: Row): Interest | null =>
	isInviteKey(r.key)
		? { id: r.id, person: r.person, key: r.key, at: r.at, handledAt: r.handled_at }
		: null;

/** Say "I'm interested". False when the key is not an invitation or one is already live. */
export async function expressInterest(
	db: D1Database,
	person: string,
	key: string,
	now = new Date()
): Promise<{ ok: boolean; already?: boolean }> {
	if (!person || !isInviteKey(key)) return { ok: false };
	const r = await db
		.prepare(
			`INSERT INTO interests (person, key, at) VALUES (?, ?, ?)
			 ON CONFLICT (person, key) WHERE withdrawn_at IS NULL DO NOTHING`
		)
		.bind(person, key, now.toISOString())
		.run();
	return { ok: true, already: !r.meta.changes };
}

/** Take it back. The row is kept with `withdrawn_at`. True when there was a live one. */
export async function withdrawInterest(
	db: D1Database,
	person: string,
	key: string,
	now = new Date()
): Promise<boolean> {
	if (!person || !isInviteKey(key)) return false;
	const r = await db
		.prepare(
			`UPDATE interests SET withdrawn_at = ? WHERE person = ? AND key = ? AND withdrawn_at IS NULL`
		)
		.bind(now.toISOString(), person, key)
		.run();
	return !!r.meta.changes;
}

/**
 * A coordinator has been in touch: the "Needs you" row goes. Only a live, not yet handled row
 * changes; the person can still take it back.
 */
export async function markInterestHandled(
	db: D1Database,
	id: number,
	by: string,
	now = new Date()
): Promise<boolean> {
	if (!Number.isInteger(id) || !by) return false;
	const r = await db
		.prepare(
			`UPDATE interests SET handled_at = ?, handled_by = ?
			 WHERE id = ? AND withdrawn_at IS NULL AND handled_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	return !!r.meta.changes;
}

/** The person's live interests (home draws their "Thanks" state from it). Never throws. */
export async function myInterests(db: D1Database, person: string): Promise<Interest[]> {
	if (!person) return [];
	try {
		const { results } = await db
			.prepare(
				`SELECT id, person, key, at, handled_at FROM interests
				 WHERE person = ? AND withdrawn_at IS NULL ORDER BY at`
			)
			.bind(person)
			.all<Row>();
		return results.flatMap((r) => toInterest(r) ?? []);
	} catch {
		return [];
	}
}

/**
 * The small read step 4b's "Pick up where you left off" uses to suggest a course for a job the
 * person said they are interested in: the live keys that are jobs (never `social`), oldest
 * first. Never throws.
 */
export async function interestedJobs(db: D1Database, person: string): Promise<InviteKey[]> {
	return (await myInterests(db, person)).map((i) => i.key).filter((k) => k !== 'social');
}

/** Live interests no coordinator has picked up yet, oldest first, for "Needs you". Never throws. */
export async function interestsWaiting(db: D1Database): Promise<Interest[]> {
	try {
		const { results } = await db
			.prepare(
				`SELECT id, person, key, at, handled_at FROM interests
				 WHERE withdrawn_at IS NULL AND handled_at IS NULL ORDER BY at LIMIT 50`
			)
			.all<Row>();
		return results.flatMap((r) => toInterest(r) ?? []);
	} catch {
		return [];
	}
}

/** One Roster person's live interests, handled or not, for their page. Never throws. */
export async function interestsOf(db: D1Database, rota: string): Promise<Interest[]> {
	return myInterests(db, rota);
}

/** The plain name of an invitation job or team. */
export const interestName = (key: InviteKey): string =>
	key === 'social' ? 'Social' : jobName(key);

/**
 * The queue rows: first name (never more), the Roster name for the link (null for someone
 * signed in only by a grant), and what they would like to try. Never throws.
 */
export async function interestsForQueue(
	db: D1Database
): Promise<{ person: string; rota: string | null; job: string }[]> {
	return (await interestsWaiting(db)).map((i) => {
		const guest = i.person.startsWith('guest:');
		return {
			person: guest ? 'Someone' : i.person.trim().split(/\s+/)[0] || 'Someone',
			rota: guest ? null : i.person,
			job: interestName(i.key)
		};
	});
}
