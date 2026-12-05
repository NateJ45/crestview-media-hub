// Caps on what the search palette reports (a miss, a finished search, "Did this help?"), and
// the server's own word on whether a person has reported some words before today. Kept in the
// sign-in counters table (signin_limits) under hashed keys: never a name, a person key or the
// words themselves, and every row lapses within a day. docs/SEARCH.md "Misses and opens".
import { personKey } from '../person-key.js';
import { hit } from '../signin-limits.js';

/** Reports per person per day, by endpoint. Far above what a person searching ever sends. */
export const REPORT_LIMITS = { miss: 60, log: 300, feedback: 30 } as const;
export type ReportKind = keyof typeof REPORT_LIMITS;

const DAY = 24 * 60 * 60;

async function hashed(prefix: string, ...parts: string[]): Promise<string> {
	const bytes = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode([prefix, ...parts].join('\u0000'))
	);
	const hex = [...new Uint8Array(bytes).slice(0, 16)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	return `${prefix}:${hex}`;
}

/** Counts one report. True while this person is within today's cap for that kind. */
export async function reportAllowed(
	db: D1Database,
	kind: ReportKind,
	person: string,
	now = Date.now()
): Promise<boolean> {
	if (!person) return false;
	const key = await hashed(`search-${kind}`, person);
	return hit(db, key, { max: REPORT_LIMITS[kind], window: DAY }, now);
}

/**
 * True the first time today this person reports these (cleaned) words for this kind: what
 * the "people" count on a miss or a guide gap adds. No person, never first.
 */
export async function firstToday(
	db: D1Database,
	kind: 'miss' | 'feedback',
	person: string | null | undefined,
	words: string,
	now = Date.now()
): Promise<boolean> {
	if (!person || !words) return false;
	const key = await hashed(`search-${kind}-first`, person, words);
	return hit(db, key, { max: 1, window: DAY }, now);
}

/** Who is reporting, for the caps only: the person key, else the sign-in id. Never stored. */
export function reporterOf(locals: {
	role: string | null;
	rota: string | null;
	user: { id: string } | null;
}): string {
	return personKey(locals) || (locals.user ? `user:${locals.user.id}` : '');
}
