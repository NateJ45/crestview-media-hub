// "Remind me later" on a Needs you row (migration 0233, docs/CALMER-HUB-TAKE.md decision 6): one
// leader's choice about one row, in D1 and never in the browser. The row keeps waiting for everyone
// else; this leader's page and count leave it out until the day it comes back. Nothing about the
// work itself is written, nobody is told. The pure parts (the three choices, the cap) are in
// `#lib/queue-snooze.ts`.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { snoozeUntil, isSnoozeChoice } from '#lib/queue-snooze.js';
import { requireCan } from './guards.js';
import { todayIso } from './db.js';
import { personKey } from './person-key.js';

/** This person's snoozes that have not come back yet: row id to the day it returns. */
export async function activeSnoozes(
	db: D1Database,
	person: string,
	today: string
): Promise<Record<string, string>> {
	if (!person) return {};
	try {
		const { results } = await db
			.prepare(
				`SELECT item_id AS id, until_date AS until FROM queue_snoozes WHERE person = ? AND until_date > ?`
			)
			.bind(person, today)
			.all<{ id: string; until: string }>();
		return Object.fromEntries(results.map((r) => [r.id, r.until]));
	} catch {
		return {};
	}
}

/** Put a row off for this person. Returns the day it comes back, or null when it cannot be put off. */
export async function snoozeRow(
	db: D1Database,
	person: string,
	itemId: string,
	choice: string,
	today: string,
	rowDate?: string,
	now = new Date()
): Promise<string | null> {
	if (!person || !itemId || itemId.length > 200 || !isSnoozeChoice(choice)) return null;
	const until = snoozeUntil(choice, today, rowDate);
	if (!until) return null;
	await db.batch([
		// Housekeeping: this person's snoozes that have already come back.
		db
			.prepare(`DELETE FROM queue_snoozes WHERE person = ? AND until_date <= ?`)
			.bind(person, today),
		db
			.prepare(
				`INSERT INTO queue_snoozes (person, item_id, until_date, created_at) VALUES (?1, ?2, ?3, ?4)
				 ON CONFLICT(person, item_id) DO UPDATE SET until_date = ?3, created_at = ?4`
			)
			.bind(person, itemId, until, now.toISOString())
	]);
	return until;
}

/** "Bring back": the row is in this person's list again at once. */
export async function bringBack(db: D1Database, person: string, itemId: string): Promise<void> {
	if (!person || !itemId) return;
	await db
		.prepare(`DELETE FROM queue_snoozes WHERE person = ? AND item_id = ?`)
		.bind(person, itemId)
		.run();
}

const field = (f: FormData, k: string) => String(f.get(k) ?? '');

/**
 * The two form actions every page that draws Needs you carries (`...snoozeActions()`): `?/snooze`
 * (id, choice, optional date) and `?/bringBack` (id). Leaders only (admin.enter).
 */
export function snoozeActions() {
	return {
		snooze: async ({
			request,
			locals,
			url
		}: {
			request: Request;
			locals: App.Locals;
			url: URL;
		}) => {
			requireCan(locals, 'admin.enter', url);
			const f = await request.formData();
			const until = await snoozeRow(
				env.DB,
				personKey(locals),
				field(f, 'id'),
				field(f, 'choice'),
				todayIso(),
				field(f, 'date') || undefined
			);
			return until
				? { snoozed: true, until }
				: fail(400, { message: 'That one cannot be put off any later.' });
		},
		bringBack: async ({
			request,
			locals,
			url
		}: {
			request: Request;
			locals: App.Locals;
			url: URL;
		}) => {
			requireCan(locals, 'admin.enter', url);
			await bringBack(env.DB, personKey(locals), field(await request.formData(), 'id'));
			return { snoozed: false };
		}
	};
}
