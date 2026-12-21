// Shoot reminders in D1 (docs/REFERENCE.md "Shoot board", docs/SHOOT-DAY-PLAN.md part 7;
// `shoot_reminders` and `shoot_reminder_prefs`, migration 0180). App-owned: nothing goes to the
// Sheet and nobody is emailed. `runShootReminders` is called from the 5-minute pull and NEVER
// throws: for each person holding a live claim it makes the steps whose window is open, once per
// person, shoot and step (the unique index and a guarded insert). They reach people through the
// For you model (kind `shoot-reminder`, `shootReminderItems`) and, with push on, `sendPush`.
// The person is always the claim's rota name; the words carry the shoot's title, time and place
// and the person's own times, never another name. Archive, never delete.
//
// Document helpers (the editable words) do not check who is asking: routes call
// requireCan(locals, 'shoots.manage').
import { can, type AnyRole } from '#lib/capabilities.js';
import { addDays, spotsLeft } from '#lib/shoots.js';
import {
	REMINDER_STEPS,
	SHORT_DAYS,
	SHOOT_REMINDER_KIND,
	SHOOT_REMINDER_SLUG,
	SHOOT_REMINDER_TITLE,
	defaultReminderItems,
	dueSteps,
	readReminderItems,
	reminderFacts,
	reminderHref,
	reminderText,
	resolveReminderWords,
	type ReminderItem,
	type ReminderStep
} from '#lib/shoot-reminders.js';
import { churchTime } from '#lib/push-rules.js';
import {
	BUILT_IN_NOTE,
	archive,
	unarchive,
	createDocument,
	getBySlug,
	publish,
	restore,
	saveDraft,
	type Doc,
	type DocProblem,
	type DocResult
} from './documents.js';
import { kitHolders } from './gear-loans.js';
import { listShoots } from './shoots.js';

// ---------- the editable words ----------

/** The words the pull uses: the PUBLISHED list over the built-in ones. Never throws. */
export async function readReminderWords(db: D1Database) {
	try {
		const row = await db
			.prepare(
				`SELECT published_meta AS meta FROM documents
				 WHERE kind = ? AND slug = ? AND status = 'published'`
			)
			.bind(SHOOT_REMINDER_KIND, SHOOT_REMINDER_SLUG)
			.first<{ meta: string | null }>();
		return resolveReminderWords(row?.meta ? JSON.parse(row.meta) : undefined);
	} catch {
		return resolveReminderWords(undefined);
	}
}

export function getReminderDoc(db: D1Database): Promise<Doc | null> {
	return getBySlug(db, SHOOT_REMINDER_KIND, SHOOT_REMINDER_SLUG);
}

/** The items the editor opens with: the working copy, else the built-in list. */
export function reminderEditorItems(doc: Doc | null): ReminderItem[] {
	return (doc && readReminderItems(doc.meta)) || defaultReminderItems();
}

/** Saves the working copy (creates the document on the first save). Does not publish. */
export async function saveReminderWords(
	db: D1Database,
	items: ReminderItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	let doc = await getReminderDoc(db);
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: SHOOT_REMINDER_KIND,
				slug: SHOOT_REMINDER_SLUG,
				title: SHOOT_REMINDER_TITLE,
				meta: { items: defaultReminderItems() }
			},
			by,
			new Date(),
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(
		db,
		doc.id,
		{ title: SHOOT_REMINDER_TITLE, meta: { items }, note, expectedUpdatedAt },
		by
	);
}

async function withDoc(
	db: D1Database,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getReminderDoc(db);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

export const publishReminderWords = (db: D1Database, by: string, note: string) =>
	withDoc(db, (id) => publish(db, id, by, note));
export const restoreReminderWords = (db: D1Database, revisionId: number, by: string) =>
	withDoc(db, (id) => restore(db, id, revisionId, by));
export const archiveReminderWords = (db: D1Database, by: string) =>
	withDoc(db, (id) => archive(db, id, by));
export const unarchiveReminderWords = (db: D1Database, by: string) =>
	withDoc(db, (id) => unarchive(db, id, by));

// ---------- a person's own switch ----------

/** True unless the person has switched shoot reminders off. Never throws (on is the default). */
export async function shootRemindersOn(db: D1Database, person: string): Promise<boolean> {
	if (!person) return true;
	try {
		const r = await db
			.prepare(`SELECT off FROM shoot_reminder_prefs WHERE person = ?`)
			.bind(person)
			.first<{ off: number }>();
		return !r?.off;
	} catch {
		return true;
	}
}

/** The person's own choice, for the Notifications settings. `person` is the signed-in rota name. */
export async function setShootReminders(
	db: D1Database,
	person: string,
	on: boolean,
	now = new Date()
): Promise<void> {
	if (!person) return;
	await db
		.prepare(
			`INSERT INTO shoot_reminder_prefs (person, off, updated_at) VALUES (?, ?, ?)
			 ON CONFLICT (person) DO UPDATE SET off = excluded.off, updated_at = excluded.updated_at`
		)
		.bind(person, on ? 0 : 1, now.toISOString())
		.run();
}

async function peopleOff(db: D1Database): Promise<Set<string>> {
	const { results } = await db
		.prepare(`SELECT person FROM shoot_reminder_prefs WHERE off = 1`)
		.all<{ person: string }>();
	return new Set(results.map((r) => r.person));
}

// ---------- the pull ----------

/** Shoots within this many days either side of today are looked at (the longest lead and tail). */
const BEHIND = 2;
const AHEAD = 4;

/**
 * Makes the reminders whose moment has come. Called from the 5-minute pull, after the sync.
 * Per person, shoot and step it inserts once (the unique index; a repeat run changes nothing).
 * A person who switched them off gets none made. Returns how many were made. NEVER throws.
 */
export async function runShootReminders(db: D1Database, now = new Date()): Promise<number> {
	try {
		const today = churchTime(now).day;
		const from = addDays(today, -BEHIND);
		const to = addDays(today, AHEAD);
		const shoots = (await listShoots(db)).filter(
			(s) => s.date >= from && s.date <= to && s.claims.length > 0
		);
		if (!shoots.length) return 0;
		const [words, off] = await Promise.all([readReminderWords(db), peopleOff(db)]);
		let made = 0;
		for (const s of shoots) {
			// Kit is read only when its step could be due for someone on this shoot.
			let holders: Set<string> | null = null;
			for (const c of s.claims) {
				if (off.has(c.person)) continue;
				let steps = dueSteps(s, c, true, now);
				if (steps.includes('kit')) {
					holders ??= await kitHolders(db, s.id, s.date);
					if (!holders.has(c.person)) steps = steps.filter((x) => x !== 'kit');
				}
				for (const step of steps) {
					const text = reminderText(step, words, reminderFacts(s));
					const r = await db
						.prepare(
							`INSERT INTO shoot_reminders (id, shoot_id, person, step, date, title, detail, href, created_at)
							 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
							 ON CONFLICT (shoot_id, person, step) DO NOTHING`
						)
						.bind(
							crypto.randomUUID(),
							s.id,
							c.person,
							step,
							s.date,
							text.title,
							text.body,
							reminderHref(step, s.id, c.job),
							now.toISOString()
						)
						.run();
					made += r.meta.changes ?? 0;
				}
			}
		}
		return made;
	} catch (e) {
		console.error('shoot reminders failed', (e as Error).name);
		return 0;
	}
}

// ---------- For you ----------

export interface ReminderRow {
	id: string;
	step: ReminderStep;
	title: string;
	detail: string;
	href: string;
	at: string;
}

/**
 * The person's own reminders from the last few days, newest first. Nothing while they have
 * switched them off, so neither the hub list nor a push carries one.
 */
export async function shootReminderRows(
	db: D1Database,
	person: string,
	today: string
): Promise<ReminderRow[]> {
	if (!person) return [];
	const [on, { results }] = await Promise.all([
		shootRemindersOn(db, person),
		db
			.prepare(
				`SELECT id, step, title, detail, href, created_at AS at FROM shoot_reminders
				 WHERE person = ? AND date >= ?
					   AND EXISTS (SELECT 1 FROM shoot_claims c WHERE c.shoot_id = shoot_reminders.shoot_id
					               AND c.person = shoot_reminders.person AND c.archived_at IS NULL)
					   AND EXISTS (SELECT 1 FROM shoots s WHERE s.id = shoot_reminders.shoot_id
					               AND s.status != 'archived')
					 ORDER BY created_at DESC, id LIMIT 20`
			)
			.bind(person, addDays(today, -BEHIND))
			.all<ReminderRow>()
	]);
	if (!on) return [];
	return results.filter((r) => (REMINDER_STEPS as readonly string[]).includes(r.step));
}

// ---------- leaders: a shoot short of people ----------

/**
 * One row per shoot in the next three days that still has open spots, for people with
 * `shoots.manage`. Counts and the title only; hub only (never pushed or emailed). Never throws.
 * Rows ride on the leaders' Needs you list (`shootsForQueue`).
 */
export async function shortHandedForQueue(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string
): Promise<{ id: string; title: string; date: string; open: number }[]> {
	if (!can(roles, 'shoots.manage')) return [];
	try {
		const last = addDays(today, SHORT_DAYS);
		return (await listShoots(db))
			.filter((s) => s.status === 'open' && s.date >= today && s.date <= last && spotsLeft(s) > 0)
			.map((s) => ({ id: s.id, title: s.title, date: s.date, open: spotsLeft(s) }));
	} catch {
		return [];
	}
}
