// Band rehearsals (docs/REFERENCE.md "Worship band rota", "Rehearsals"): one rehearsal a band service
// at most (date, time, place, a short note), its run order (songs of the service's setlist read live,
// plus free items) and each seated person's own "I'll be there" / "Can't make it". A sibling of
// band-setlist.ts (a spec scans for who names `band_*` tables). Leaders (`band.manage`) write the
// rehearsal and its order; a seated person writes only their OWN answer (the person is
// `bandWho(locals)`, never a form field). Archive, never delete; audit rows carry ids only; first
// names only; an unanswered rehearsal is "Not yet", never red.
import {
	cleanFreeItem,
	cleanRehearsal,
	type Rehearsal,
	type RehearsalAnswer,
	type RehearsalInput,
	type RunItem
} from '#lib/band-rehearsal.js';
import { audit } from './db.js';
import { bandFirst, guestNames } from './band-names.js';

const nowIso = (now?: Date) => (now ?? new Date()).toISOString();

export interface RehearsalView {
	rehearsal: Rehearsal;
	items: RunItem[];
}

interface RehearsalRow {
	service_key: string;
	rehearsal_date: string;
	starts: string;
	place: string;
	note: string;
}

const json = (v: unknown) => JSON.stringify(v);

/** The live rehearsal (and its run order) of each service that has one. */
export async function rehearsalsFor(
	db: D1Database,
	serviceKeys: readonly string[]
): Promise<Map<string, RehearsalView>> {
	const out = new Map<string, RehearsalView>();
	if (!serviceKeys.length) return out;
	const [rows, items] = await Promise.all([
		db
			.prepare(
				`SELECT service_key, rehearsal_date, starts, place, note FROM band_rehearsals
				 WHERE archived_at IS NULL AND service_key IN (SELECT value FROM json_each(?1))`
			)
			.bind(json(serviceKeys))
			.all<RehearsalRow>(),
		db
			.prepare(
				`SELECT i.service_key, i.id, i.kind, i.setlist_id, i.title AS free_title, s.title AS song_title
				 FROM band_rehearsal_items i
				 LEFT JOIN band_setlist s ON s.id = i.setlist_id AND s.archived_at IS NULL
				 WHERE i.archived_at IS NULL AND i.service_key IN (SELECT value FROM json_each(?1))
				 ORDER BY i.sort, i.id`
			)
			.bind(json(serviceKeys))
			.all<{
				service_key: string;
				id: number;
				kind: 'song' | 'free';
				setlist_id: number | null;
				free_title: string;
				song_title: string | null;
			}>()
	]);
	for (const r of rows.results ?? [])
		out.set(r.service_key, {
			rehearsal: { date: r.rehearsal_date, time: r.starts, place: r.place, note: r.note },
			items: []
		});
	for (const i of items.results ?? []) {
		const v = out.get(i.service_key);
		if (!v) continue;
		// A song whose setlist row was taken off drops out of the order with it.
		if (i.kind === 'song' && i.song_title === null) continue;
		v.items.push({
			id: i.id,
			kind: i.kind,
			setlistId: i.setlist_id ?? undefined,
			title: i.kind === 'song' ? i.song_title! : i.free_title
		});
	}
	return out;
}

const serviceExists = async (db: D1Database, serviceKey: string) =>
	!!(await db
		.prepare(`SELECT 1 AS x FROM band_services WHERE service_key = ? AND archived_at IS NULL`)
		.bind(serviceKey)
		.first());

export type SaveResult =
	| { ok: true; cleared: boolean }
	| { ok: false; reason: 'no-service' }
	| { ok: false; reason: 'invalid'; field: 'date' | 'time' | 'place' | 'note' };

/** Set the rehearsal for a service; a blank date means no rehearsal and puts it away. */
export async function saveRehearsal(
	db: D1Database,
	i: { serviceKey: string; input: RehearsalInput; by: string; now?: Date }
): Promise<SaveResult> {
	if (!(await serviceExists(db, i.serviceKey))) return { ok: false, reason: 'no-service' };
	const c = cleanRehearsal(i.input);
	if (!c.ok) return { ok: false, reason: 'invalid', field: c.field };
	const at = nowIso(i.now);
	if (!c.value) {
		await db
			.prepare(
				`UPDATE band_rehearsals SET archived_at = ?1, updated_at = ?1, updated_by = ?2
				 WHERE service_key = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.by, i.serviceKey)
			.run();
		await audit(db, i.by, 'band-rehearsal-off', { service: i.serviceKey });
		return { ok: true, cleared: true };
	}
	await db
		.prepare(
			`INSERT INTO band_rehearsals (service_key, rehearsal_date, starts, place, note, updated_at, updated_by)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
			 ON CONFLICT (service_key) DO UPDATE SET rehearsal_date = ?2, starts = ?3, place = ?4,
				note = ?5, archived_at = NULL, updated_at = ?6, updated_by = ?7`
		)
		.bind(i.serviceKey, c.value.date, c.value.time, c.value.place, c.value.note, at, i.by)
		.run();
	await audit(db, i.by, 'band-rehearsal-save', { service: i.serviceKey });
	return { ok: true, cleared: false };
}

const hasRehearsal = async (db: D1Database, serviceKey: string) =>
	!!(await db
		.prepare(`SELECT 1 AS x FROM band_rehearsals WHERE service_key = ? AND archived_at IS NULL`)
		.bind(serviceKey)
		.first());

async function nextSort(db: D1Database, serviceKey: string): Promise<number> {
	const r = await db
		.prepare(
			`SELECT COALESCE(MAX(sort), 0) AS m FROM band_rehearsal_items WHERE service_key = ? AND archived_at IS NULL`
		)
		.bind(serviceKey)
		.first<{ m: number }>();
	return (r?.m ?? 0) + 10;
}

export type ItemResult =
	{ ok: true; added: number } | { ok: false; reason: 'no-rehearsal' | 'invalid' | 'gone' };

/** Add a free item ("Sound check") or one song of the setlist, at the end of the run order. */
export async function addRunItem(
	db: D1Database,
	i: {
		serviceKey: string;
		kind: 'song' | 'free';
		setlistId?: number;
		title?: string;
		by: string;
		now?: Date;
	}
): Promise<ItemResult> {
	if (!(await hasRehearsal(db, i.serviceKey))) return { ok: false, reason: 'no-rehearsal' };
	const at = nowIso(i.now);
	if (i.kind === 'free') {
		const t = cleanFreeItem(i.title ?? '');
		if (!t) return { ok: false, reason: 'invalid' };
		await db
			.prepare(
				`INSERT INTO band_rehearsal_items (service_key, sort, kind, title, updated_at, updated_by)
				 VALUES (?1, ?2, 'free', ?3, ?4, ?5)`
			)
			.bind(i.serviceKey, await nextSort(db, i.serviceKey), t, at, i.by)
			.run();
		await audit(db, i.by, 'band-rehearsal-item', { service: i.serviceKey, kind: 'free' });
		return { ok: true, added: 1 };
	}
	// A song: live on this service's setlist and not already in the order.
	const songs = i.setlistId
		? [{ id: i.setlistId }]
		: ((
				await db
					.prepare(
						`SELECT id FROM band_setlist WHERE service_key = ? AND archived_at IS NULL ORDER BY sort, id`
					)
					.bind(i.serviceKey)
					.all<{ id: number }>()
			).results ?? []);
	let added = 0;
	let sort = await nextSort(db, i.serviceKey);
	for (const s of songs) {
		const ok = await db
			.prepare(
				`SELECT 1 AS x FROM band_setlist s WHERE s.id = ?1 AND s.service_key = ?2 AND s.archived_at IS NULL
				 AND NOT EXISTS (SELECT 1 FROM band_rehearsal_items r WHERE r.service_key = ?2
					AND r.setlist_id = ?1 AND r.archived_at IS NULL)`
			)
			.bind(s.id, i.serviceKey)
			.first();
		if (!ok) continue;
		await db
			.prepare(
				`INSERT INTO band_rehearsal_items (service_key, sort, kind, setlist_id, updated_at, updated_by)
				 VALUES (?1, ?2, 'song', ?3, ?4, ?5)`
			)
			.bind(i.serviceKey, sort, s.id, at, i.by)
			.run();
		sort += 10;
		added++;
	}
	if (i.setlistId && !added) return { ok: false, reason: 'gone' };
	await audit(db, i.by, 'band-rehearsal-item', { service: i.serviceKey, kind: 'song', added });
	return { ok: true, added };
}

export async function moveRunItem(
	db: D1Database,
	i: { serviceKey: string; id: number; dir: 'up' | 'down'; by: string; now?: Date }
): Promise<boolean> {
	const rows =
		(
			await db
				.prepare(
					`SELECT id FROM band_rehearsal_items WHERE service_key = ? AND archived_at IS NULL ORDER BY sort, id`
				)
				.bind(i.serviceKey)
				.all<{ id: number }>()
		).results ?? [];
	const at = rows.findIndex((r) => r.id === i.id);
	const to = i.dir === 'up' ? at - 1 : at + 1;
	if (at < 0 || to < 0 || to >= rows.length) return false;
	const order = rows.map((r) => r.id);
	[order[at], order[to]] = [order[to], order[at]];
	const when = nowIso(i.now);
	await db.batch(
		order.map((id, n) =>
			db
				.prepare(
					`UPDATE band_rehearsal_items SET sort = ?1, updated_at = ?2, updated_by = ?3 WHERE id = ?4`
				)
				.bind((n + 1) * 10, when, i.by, id)
		)
	);
	await audit(db, i.by, 'band-rehearsal-move', { service: i.serviceKey, row: i.id });
	return true;
}

export async function removeRunItem(
	db: D1Database,
	i: { serviceKey: string; id: number; by: string; now?: Date }
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE band_rehearsal_items SET archived_at = ?1, updated_at = ?1, updated_by = ?2
			 WHERE id = ?3 AND service_key = ?4 AND archived_at IS NULL`
		)
		.bind(nowIso(i.now), i.by, i.id, i.serviceKey)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, i.by, 'band-rehearsal-item-off', { service: i.serviceKey, row: i.id });
	return true;
}

/**
 * A seated person's own answer for a service's rehearsal ('yes', 'no', or null to take it back).
 * Only for a service they hold a seat on and that has a rehearsal.
 */
export async function answerRehearsal(
	db: D1Database,
	i: { rota: string; serviceKey: string; answer: RehearsalAnswer | null; now?: Date }
): Promise<boolean> {
	const seat = await db
		.prepare(
			`SELECT 1 AS x FROM band_slots WHERE service_key = ? AND person = ? AND archived_at IS NULL LIMIT 1`
		)
		.bind(i.serviceKey, i.rota)
		.first();
	if (!seat || !(await hasRehearsal(db, i.serviceKey))) return false;
	const at = nowIso(i.now);
	if (i.answer)
		await db
			.prepare(
				`INSERT INTO band_rehearsal_answers (service_key, rota, answer, updated_at)
				 VALUES (?1, ?2, ?3, ?4)
				 ON CONFLICT (service_key, rota) DO UPDATE SET answer = ?3, updated_at = ?4, archived_at = NULL`
			)
			.bind(i.serviceKey, i.rota, i.answer, at)
			.run();
	else
		await db
			.prepare(
				`UPDATE band_rehearsal_answers SET archived_at = ?1 WHERE service_key = ?2 AND rota = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.serviceKey, i.rota)
			.run();
	await audit(db, i.rota, 'band-rehearsal-answer', { service: i.serviceKey, answer: i.answer });
	return true;
}

export interface RehearsalResponses {
	/** The viewer's own answer ('' = not yet). */
	mine: '' | RehearsalAnswer;
	/** Leaders only: first names, in name order. Everyone else gets empty lists. */
	yes: string[];
	no: string[];
	notYet: string[];
}

/**
 * Answers for services with a rehearsal. `leader` adds the first names of who said yes, no and
 * has not answered (seated people only); otherwise only the viewer's own answer is returned.
 */
export async function rehearsalResponses(
	db: D1Database,
	serviceKeys: readonly string[],
	viewer: string,
	leader: boolean
): Promise<Map<string, RehearsalResponses>> {
	const out = new Map<string, RehearsalResponses>();
	if (!serviceKeys.length) return out;
	const [answers, seated] = await Promise.all([
		db
			.prepare(
				`SELECT service_key, rota, answer FROM band_rehearsal_answers
				 WHERE archived_at IS NULL AND service_key IN (SELECT value FROM json_each(?1))`
			)
			.bind(json(serviceKeys))
			.all<{ service_key: string; rota: string; answer: RehearsalAnswer }>(),
		leader
			? db
					.prepare(
						`SELECT DISTINCT service_key, person FROM band_slots
						 WHERE archived_at IS NULL AND person <> '' AND service_key IN (SELECT value FROM json_each(?1))`
					)
					.bind(json(serviceKeys))
					.all<{ service_key: string; person: string }>()
			: Promise.resolve({ results: [] as { service_key: string; person: string }[] })
	]);
	const names = leader
		? await guestNames(db, [
				...(answers.results ?? []).map((r) => r.rota),
				...(seated.results ?? []).map((r) => r.person)
			])
		: new Map<string, string>();
	for (const key of serviceKeys) out.set(key, { mine: '', yes: [], no: [], notYet: [] });
	const answered = new Set<string>();
	const onIt = new Set((seated.results ?? []).map((r) => `${r.service_key}|${r.person}`));
	for (const r of answers.results ?? []) {
		const e = out.get(r.service_key);
		if (!e) continue;
		if (r.rota === viewer) e.mine = r.answer;
		// Seated people only: an answer from someone since taken off the service is not counted.
		if (!leader || !onIt.has(`${r.service_key}|${r.rota}`)) continue;
		answered.add(`${r.service_key}|${r.rota}`);
		(r.answer === 'yes' ? e.yes : e.no).push(bandFirst(names, r.rota));
	}
	for (const r of seated.results ?? []) {
		if (answered.has(`${r.service_key}|${r.person}`)) continue;
		out.get(r.service_key)?.notYet.push(bandFirst(names, r.person));
	}
	for (const e of out.values()) {
		e.yes.sort();
		e.no.sort();
		e.notYet.sort();
	}
	return out;
}
