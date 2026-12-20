// Licensing (docs/REFERENCE.md "Licensing", migration 0147). App-owned: nothing goes to the Sheet, nobody is
// emailed, nothing is deleted (archived_at). Routes check `songs.manage` / `licences.manage` and
// pass the rota name as `by`. No lyrics, prices, account numbers, logins or keys are held, and
// no CCLI or SongSelect service is ever called. Audit rows carry ids and flags, never words.
import { byDayThenService } from '#lib/service-sort.js';
import {
	cleanLicenceInput,
	cleanSongInput,
	cleanUseInput,
	dueLicences,
	titleKey,
	type Covered,
	type Licence,
	type LicenceInput,
	type LicenceProblems,
	type Song,
	type SongInput,
	type SongProblems,
	type SongSource,
	type SongUse,
	type UseInput
} from '#lib/licensing.js';
import type { ServiceName } from '#lib/team.js';
import { sharedOrdersBetween } from './service-orders.js';
import { audit } from './db.js';
import { docsSince } from './worship-docs.js';

const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALPHABET[b % ALPHABET.length]).join(
		''
	);

// ---------------------------------------------------------------------------------------------
// Songs

interface SongRow {
	id: string;
	title: string;
	writers: string;
	ccli_number: string;
	covered: string;
	archived_at: string | null;
}

const toSong = (r: SongRow): Song => ({
	id: r.id,
	title: r.title,
	writers: r.writers,
	ccli: r.ccli_number,
	covered: r.covered as Covered,
	archivedAt: r.archived_at
});

const SONG_COLS = 'id, title, writers, ccli_number, covered, archived_at';

/** Every song, archived ones too (the report still counts what was sung), A to Z. */
export async function listSongs(db: D1Database): Promise<Song[]> {
	const { results } = await db
		.prepare(`SELECT ${SONG_COLS} FROM songs ORDER BY title COLLATE NOCASE, id`)
		.all<SongRow>();
	return results.map(toSong);
}

interface UseRow {
	id: string;
	song_id: string;
	service_date: string;
	service: string;
	streamed: number;
	recorded: number;
	source: string;
}

const toUse = (r: UseRow): SongUse => ({
	id: r.id,
	songId: r.song_id,
	date: r.service_date,
	service: r.service as ServiceName,
	streamed: !!r.streamed,
	recorded: !!r.recorded,
	source: r.source as SongSource
});

/** Live uses between two days (inclusive), oldest first. */
export async function usesBetween(db: D1Database, from: string, to: string): Promise<SongUse[]> {
	const { results } = await db
		.prepare(
			`SELECT id, song_id, service_date, service, streamed, recorded, source FROM song_uses
			 WHERE archived_at IS NULL AND service_date >= ? AND service_date <= ?
			 ORDER BY service_date, service, id`
		)
		.bind(from, to)
		.all<UseRow>();
	return byDayThenService(results.map(toUse), (u) => u);
}

export type SongWrite =
	{ ok: true; id: string } | { ok: false; problems: SongProblems } | { ok: false; missing: true };

export type UseWrite =
	| { ok: true; id: string; songId: string }
	| { ok: false; problems: SongProblems }
	| { ok: false; message: string };

export interface LogUseInput extends SongInput, UseInput {
	source?: SongSource;
}

/**
 * Log that a song was sung. The song is found by its title (case and punctuation ignored) or made;
 * a blank writers or CCLI number on an existing song is filled from what is typed, never
 * overwritten. The same song at the same service on the same day is one use: the flags update.
 */
export async function logUse(
	db: D1Database,
	by: string,
	input: LogUseInput,
	now = new Date()
): Promise<UseWrite> {
	const s = cleanSongInput(input);
	if (!s.ok) return { ok: false, problems: s.problems };
	const u = cleanUseInput(input);
	if (!u.ok) return { ok: false, message: u.message };
	const at = now.toISOString();
	const key = titleKey(s.value.title);
	let song = await db
		.prepare(`SELECT ${SONG_COLS} FROM songs WHERE title_key = ? AND archived_at IS NULL`)
		.bind(key)
		.first<SongRow>();
	if (!song) {
		const id = newId();
		await db
			.prepare(
				`INSERT INTO songs (id, title, title_key, writers, ccli_number, covered, created_at,
				 created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(id, s.value.title, key, s.value.writers, s.value.ccli, s.value.covered, at, by, at, by)
			.run();
		await audit(db, by, 'songs.add', { id });
		song = {
			id,
			title: s.value.title,
			writers: s.value.writers,
			ccli_number: s.value.ccli,
			covered: s.value.covered,
			archived_at: null
		};
	} else if ((!song.writers && s.value.writers) || (!song.ccli_number && s.value.ccli)) {
		await db
			.prepare(
				`UPDATE songs SET writers = CASE WHEN writers = '' THEN ? ELSE writers END,
				 ccli_number = CASE WHEN ccli_number = '' THEN ? ELSE ccli_number END,
				 updated_at = ?, updated_by = ? WHERE id = ?`
			)
			.bind(s.value.writers, s.value.ccli, at, by, song.id)
			.run();
	}
	const live = await db
		.prepare(
			`SELECT id FROM song_uses WHERE song_id = ? AND service_date = ? AND service = ?
			 AND archived_at IS NULL`
		)
		.bind(song.id, u.value.date, u.value.service)
		.first<{ id: string }>();
	if (live) {
		await db
			.prepare(
				`UPDATE song_uses SET streamed = ?, recorded = ?, updated_at = ?, updated_by = ? WHERE id = ?`
			)
			.bind(u.value.streamed ? 1 : 0, u.value.recorded ? 1 : 0, at, by, live.id)
			.run();
		await audit(db, by, 'songs.use-change', { id: live.id });
		return { ok: true, id: live.id, songId: song.id };
	}
	const id = newId();
	await db
		.prepare(
			`INSERT INTO song_uses (id, song_id, service_date, service, streamed, recorded, source,
			 created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			song.id,
			u.value.date,
			u.value.service,
			u.value.streamed ? 1 : 0,
			u.value.recorded ? 1 : 0,
			input.source ?? 'leader',
			at,
			by,
			at,
			by
		)
		.run();
	await audit(db, by, 'songs.use', { id, song: song.id });
	return { ok: true, id, songId: song.id };
}

/** Change a song's details. Two live songs never share a title. */
export async function updateSong(
	db: D1Database,
	by: string,
	id: string,
	input: SongInput,
	now = new Date()
): Promise<SongWrite> {
	const s = cleanSongInput(input);
	if (!s.ok) return { ok: false, problems: s.problems };
	const key = titleKey(s.value.title);
	const clash = await db
		.prepare(`SELECT id FROM songs WHERE title_key = ? AND archived_at IS NULL AND id <> ?`)
		.bind(key, id)
		.first();
	if (clash) return { ok: false, problems: { title: 'Another song already has that title.' } };
	const done = await db
		.prepare(
			`UPDATE songs SET title = ?, title_key = ?, writers = ?, ccli_number = ?, covered = ?,
			 updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(
			s.value.title,
			key,
			s.value.writers,
			s.value.ccli,
			s.value.covered,
			now.toISOString(),
			by,
			id
		)
		.run();
	if (!done.meta?.changes) return { ok: false, missing: true };
	await audit(db, by, 'songs.change', { id, covered: s.value.covered });
	return { ok: true, id };
}

/** Archive or bring back a song (its uses stay and still count). Coming back fails if its title
 *  has been taken by another live song. */
export async function setSongArchived(
	db: D1Database,
	by: string,
	id: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const done = await db
		.prepare(
			archived
				? `UPDATE songs SET archived_at = ?, updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
				: `UPDATE songs SET archived_at = NULL, updated_at = ?, updated_by = ? WHERE id = ?
				   AND archived_at IS NOT NULL
				   AND NOT EXISTS (SELECT 1 FROM songs o WHERE o.title_key = songs.title_key
				                   AND o.archived_at IS NULL)`
		)
		.bind(...(archived ? [at, at, by, id] : [at, by, id]))
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, archived ? 'songs.archive' : 'songs.unarchive', { id });
	return true;
}

/** Archive one use (a mistake): the song stays. */
export async function archiveUse(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const done = await db
		.prepare(
			`UPDATE song_uses SET archived_at = ?, updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(at, at, by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'songs.use-archive', { id });
	return true;
}

/** Undo for Remove. False when it is not removed, or the same song has been logged again since. */
export async function restoreUse(
	db: D1Database,
	by: string,
	id: string,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE song_uses SET archived_at = NULL, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS NOT NULL
			 AND NOT EXISTS (SELECT 1 FROM song_uses o WHERE o.song_id = song_uses.song_id
			                 AND o.service_date = song_uses.service_date
			                 AND o.service = song_uses.service AND o.archived_at IS NULL)`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'songs.use-restore', { id });
	return true;
}

/** Streamed or recorded, changed on a live use. */
export async function setUseFlags(
	db: D1Database,
	by: string,
	id: string,
	flags: { streamed: boolean; recorded: boolean },
	now = new Date()
): Promise<boolean> {
	const done = await db
		.prepare(
			`UPDATE song_uses SET streamed = ?, recorded = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND archived_at IS NULL`
		)
		.bind(flags.streamed ? 1 : 0, flags.recorded ? 1 : 0, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, 'songs.use-change', { id });
	return true;
}

// ---------------------------------------------------------------------------------------------
// Where songs come from

/** A song somebody else wrote down that a leader may add to the log with one press. */
export interface SongSuggestion {
	title: string;
	date: string;
	service: ServiceName;
	source: SongSource;
	/** The printed heading it sat under, in capitals ("SONG OF PRAISE"). */
	heading: string;
}

export interface SuggestionSource {
	name: SongSource;
	read(db: D1Database, from: string, to: string): Promise<SongSuggestion[]>;
}

/** Headings that are read or preached, not sung, even though the order reader files them with songs. */
const NOT_SUNG = /\bSERMON\b|\bREADING\b|\bSCRIPTURE\b/i;

/**
 * Songs named in the stored orders of worship (`worship_docs`, read by `parseOrder`). Only an item
 * the reader called a song AND that printed a title is offered: nothing is guessed from words,
 * and the leader confirms each one (streamed or recorded is theirs to say).
 */
export const orderSource: SuggestionSource = {
	name: 'order',
	async read(db, from, to) {
		const docs = await docsSince(db, from);
		const out: SongSuggestion[] = [];
		for (const d of docs) {
			if (d.status !== 'active' || d.kind !== 'order' || d.sunday > to) continue;
			if (d.parsed?.type !== 'order') continue;
			for (const item of d.parsed.items) {
				const title = item.title.trim();
				if (item.kind !== 'song' || !title || NOT_SUNG.test(item.heading)) continue;
				out.push({
					title,
					date: d.sunday,
					service: d.service,
					source: 'order',
					heading: item.heading
				});
			}
		}
		// Songs in an order a leader shared in the hub: the title is the song, so it is as sure as a
		// picked one. Removed items are left out.
		for (const o of await sharedOrdersBetween(db, from, to)) {
			for (const item of o.items) {
				const title = item.title.trim();
				if (item.archived || item.kind !== 'song' || !title) continue;
				out.push({
					title,
					date: o.date,
					service: o.service as ServiceName,
					source: 'order',
					heading: item.section.toUpperCase()
				});
			}
		}
		return out;
	}
};

/**
 * The Planning Center read (another session, branch `claude/dreamy-heyrovsky-8c0294`) belongs
 * here. It had not merged when licensing was built, so this is the seam: when it lands, add a
 * `SuggestionSource` named 'planning-center' that returns its songs (title, date, service) and
 * list it below. Nothing else changes: the page, the one-press add and the dedupe are shared.
 */
export const suggestionSources: SuggestionSource[] = [orderSource];

/** Suggestions from every source for a range, minus what is already logged. */
export async function songSuggestions(
	db: D1Database,
	from: string,
	to: string,
	sources: readonly SuggestionSource[] = suggestionSources
): Promise<SongSuggestion[]> {
	const [all, songs, uses] = await Promise.all([
		Promise.all(sources.map((s) => s.read(db, from, to))),
		listSongs(db),
		usesBetween(db, from, to)
	]);
	const keyOf = new Map(songs.map((s) => [s.id, titleKey(s.title)]));
	const logged = new Set(uses.map((u) => `${keyOf.get(u.songId)}|${u.date}|${u.service}`));
	const seen = new Set<string>();
	const out: SongSuggestion[] = [];
	for (const s of all.flat()) {
		const k = `${titleKey(s.title)}|${s.date}|${s.service}`;
		if (!titleKey(s.title) || logged.has(k) || seen.has(k)) continue;
		seen.add(k);
		out.push(s);
	}
	return out.sort(
		(a, b) => b.date.localeCompare(a.date) || a.service.localeCompare(b.service) || 0
	);
}

// ---------------------------------------------------------------------------------------------
// Licences

interface LicenceRow {
	id: string;
	name: string;
	covers: string;
	renews_on: string;
	kept_by: string;
	link: string;
	archived_at: string | null;
}

const toLicence = (r: LicenceRow): Licence => ({
	id: r.id,
	name: r.name,
	covers: r.covers,
	renewsOn: r.renews_on,
	keptBy: r.kept_by,
	link: r.link,
	archivedAt: r.archived_at
});

const LICENCE_COLS = 'id, name, covers, renews_on, kept_by, link, archived_at';

export async function listLicences(
	db: D1Database,
	opts: { archived?: boolean } = {}
): Promise<Licence[]> {
	const { results } = await db
		.prepare(
			`SELECT ${LICENCE_COLS} FROM licences WHERE archived_at IS ${opts.archived ? 'NOT NULL' : 'NULL'}
			 ORDER BY renews_on = '', renews_on, name COLLATE NOCASE, id`
		)
		.all<LicenceRow>();
	return results.map(toLicence);
}

export type LicenceWrite =
	| { ok: true; id: string }
	| { ok: false; problems: LicenceProblems }
	| { ok: false; missing: true };

export async function createLicence(
	db: D1Database,
	by: string,
	input: LicenceInput,
	now = new Date()
): Promise<LicenceWrite> {
	const r = cleanLicenceInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	const id = newId();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO licences (id, name, covers, renews_on, kept_by, link, created_at, created_by,
			 updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, v.name, v.covers, v.renewsOn, v.keptBy, v.link, at, by, at, by)
		.run();
	await audit(db, by, 'licences.add', { id });
	return { ok: true, id };
}

export async function updateLicence(
	db: D1Database,
	by: string,
	id: string,
	input: LicenceInput,
	now = new Date()
): Promise<LicenceWrite> {
	const r = cleanLicenceInput(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const v = r.value;
	const done = await db
		.prepare(
			`UPDATE licences SET name = ?, covers = ?, renews_on = ?, kept_by = ?, link = ?,
			 updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
		)
		.bind(v.name, v.covers, v.renewsOn, v.keptBy, v.link, now.toISOString(), by, id)
		.run();
	if (!done.meta?.changes) return { ok: false, missing: true };
	await audit(db, by, 'licences.change', { id });
	return { ok: true, id };
}

export async function setLicenceArchived(
	db: D1Database,
	by: string,
	id: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const done = await db
		.prepare(
			archived
				? `UPDATE licences SET archived_at = ?, updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NULL`
				: `UPDATE licences SET archived_at = NULL, updated_at = ?, updated_by = ? WHERE id = ? AND archived_at IS NOT NULL`
		)
		.bind(...(archived ? [at, at, by, id] : [at, by, id]))
		.run();
	if (!done.meta?.changes) return false;
	await audit(db, by, archived ? 'licences.archive' : 'licences.unarchive', { id });
	return true;
}

/** For "Needs you": licences renewing within 30 days or already past their date. */
export async function licencesDue(db: D1Database, today: string): Promise<Licence[]> {
	return dueLicences(await listLicences(db), today);
}
