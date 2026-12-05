// Safeguarding training dates over D1 (tables `safeguarding_trainings` and `safeguarding_dates`,
// migration 0156). docs/REFERENCE.md "Safeguarding training dates". Per person only a training name, the
// date done and the date it runs out.
//
// These helpers do not check who is asking: every load and action calls
// requireCan(locals, 'safeguarding.manage') first, and this is the ONLY module that reads these
// tables (safeguarding.spec.ts checks no other source file does). Nothing here goes to the
// Sheet, to search, a notice, the directory or an export, and nothing is emailed. Ended, never
// deleted. Audit rows carry ids and no name.
import {
	DEFAULT_TRAININGS,
	cleanName,
	summarise,
	validDay,
	type DueSummary,
	type SafeguardingDate
} from '#lib/safeguarding.js';
import { audit, listPeople, todayIso } from './db.js';

export interface Training {
	id: string;
	name: string;
}

export type Outcome = { ok: true; message: string } | { ok: false; message: string };
const no = (message: string): Outcome => ({ ok: false, message });

/** The first time, the church's list starts with the defaults; leaders edit it from there. */
async function seedTrainings(db: D1Database, by: string, now: Date): Promise<void> {
	const { n } = (await db
		.prepare(`SELECT COUNT(*) AS n FROM safeguarding_trainings`)
		.first<{ n: number }>()) ?? { n: 0 };
	if (n > 0) return;
	await db.batch(
		DEFAULT_TRAININGS.map((name) =>
			db
				.prepare(
					`INSERT INTO safeguarding_trainings (id, name, created_by, created_at) VALUES (?, ?, ?, ?)`
				)
				.bind(crypto.randomUUID(), name, by, now.toISOString())
		)
	);
}

export async function listTrainings(db: D1Database, by = 'system'): Promise<Training[]> {
	await seedTrainings(db, by, new Date());
	const { results } = await db
		.prepare(
			`SELECT id, name FROM safeguarding_trainings WHERE ended_at IS NULL ORDER BY created_at, rowid`
		)
		.all<Training>();
	return results;
}

export async function addTraining(
	db: D1Database,
	name: string,
	by: string,
	now = new Date()
): Promise<Outcome> {
	const clean = cleanName(name);
	if (!clean) return no('Give the training a short name.');
	await seedTrainings(db, by, now);
	const have = await listTrainings(db, by);
	if (have.some((t) => t.name.toLowerCase() === clean.toLowerCase()))
		return no('That training is already on the list.');
	const id = crypto.randomUUID();
	await db
		.prepare(
			`INSERT INTO safeguarding_trainings (id, name, created_by, created_at) VALUES (?, ?, ?, ?)`
		)
		.bind(id, clean, by, now.toISOString())
		.run();
	await audit(db, by, 'safeguarding.training.add', { id });
	return { ok: true, message: `Added ${clean}.` };
}

/** A training leaves the list; the dates already kept for it stay and still show. */
export async function endTraining(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<Outcome> {
	const r = await db
		.prepare(
			`UPDATE safeguarding_trainings SET ended_at = ?, ended_by = ? WHERE id = ? AND ended_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (!r.meta.changes) return no('That training is not on the list.');
	await audit(db, by, 'safeguarding.training.end', { id });
	return { ok: true, message: 'Taken off the list. The dates already kept stay.' };
}

interface Row {
	id: string;
	person: string;
	training_id: string;
	training: string;
	done_on: string;
	expires_on: string;
}

/** Live dates, soonest to run out first. */
export async function listDates(db: D1Database): Promise<SafeguardingDate[]> {
	const { results } = await db
		.prepare(
			`SELECT d.id, d.person, d.training_id, t.name AS training, d.done_on, d.expires_on
			 FROM safeguarding_dates d JOIN safeguarding_trainings t ON t.id = d.training_id
			 WHERE d.ended_at IS NULL ORDER BY d.expires_on, d.person`
		)
		.all<Row>();
	return results.map((r) => ({
		id: r.id,
		person: r.person,
		trainingId: r.training_id,
		training: r.training,
		doneOn: r.done_on,
		expiresOn: r.expires_on
	}));
}

/** Record that a person did a training and when it runs out. The person must be on the Roster. */
export async function addDate(
	db: D1Database,
	input: { person: string; trainingId: string; doneOn: string; expiresOn: string },
	by: string,
	now = new Date()
): Promise<Outcome> {
	const person = (await listPeople(db)).find((p) => p.rota === input.person.trim());
	if (!person) return no('Nobody on the Roster has that name.');
	const training = (await listTrainings(db, by)).find((t) => t.id === input.trainingId);
	if (!training) return no('Pick a training from the list.');
	if (!validDay(input.doneOn)) return no('Give the date it was done.');
	if (!validDay(input.expiresOn)) return no('Give the date it runs out.');
	if (input.expiresOn < input.doneOn) return no('It cannot run out before it was done.');
	const id = crypto.randomUUID();
	await db
		.prepare(
			`INSERT INTO safeguarding_dates (id, person, training_id, done_on, expires_on, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, person.rota, training.id, input.doneOn, input.expiresOn, by, now.toISOString())
		.run();
	await audit(db, by, 'safeguarding.date.add', { id });
	return { ok: true, message: `Saved ${training.name} for ${person.rota}.` };
}

export async function endDate(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<Outcome> {
	const r = await db
		.prepare(
			`UPDATE safeguarding_dates SET ended_at = ?, ended_by = ? WHERE id = ? AND ended_at IS NULL`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (!r.meta.changes) return no('That date is already gone.');
	await audit(db, by, 'safeguarding.date.end', { id });
	return { ok: true, message: 'Taken off. Nothing is deleted.' };
}

/** For the "Needs you" row. Callers must hold safeguarding.manage. */
export async function dueSummary(db: D1Database, today = todayIso()): Promise<DueSummary> {
	return summarise(await listDates(db), today);
}
