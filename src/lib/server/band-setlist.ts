// The band's setlists (step 4 of the worship band rota): songs in order with key, tempo and chart and
// recording links, a key per singer, and "I've learned the set". A sibling of band-rota.ts and
// band-member.ts (a spec scans for who names `band_*` tables). Leaders (`band.manage`) write the list;
// a band member writes only their OWN key and their own tick (the person is `locals.rota`). Links are
// https only (`safeHref` plus a shape check), never a login or a file. Archive, never delete; audit
// rows carry ids only. Saving a row also logs the song for licensing (`logUse`) so the leaders'
// Songs page needs no second typing; that never blocks the save.
import { safeHref } from '#lib/blocks/inline.js';
import { audit } from './db.js';
import { logUse } from './licensing.js';
import { parseServiceKey } from '#lib/band.js';
import { bandFirst, guestNames } from './band-names.js';

const nowIso = (now?: Date) => (now ?? new Date()).toISOString();

/** A musical key as people write it: C, F#, Bb, Am, C#m. Empty is allowed (not set yet). */
export const KEY_PATTERN = /^[A-G][#b]?m?$/;
export const cleanKey = (v: string): string | null => {
	const k = v.trim();
	return k === '' || KEY_PATTERN.test(k) ? k : null;
};

/** An https link with nothing sneaky in it, or '' (blank), or null when it is not acceptable. */
export function cleanLink(v: string): string | null {
	const t = v.trim();
	if (!t) return '';
	if (t.length > 300 || !safeHref(t) || !/^https:\/\//i.test(t)) return null;
	try {
		const u = new URL(t);
		return u.protocol === 'https:' && !u.username && !u.password ? t : null;
	} catch {
		return null;
	}
}

export interface SetlistRow {
	id: number;
	sort: number;
	title: string;
	songKey: string;
	bpm: number | null;
	chartUrl: string;
	recordingUrl: string;
	/** The key the recording is in ('' = not given); a flag shows when the band key differs. */
	origKey: string;
	/** Plain arrangement notes (a song map of section labels), never lyrics or chords. */
	notes: string;
	/** Each singer's own key, first name only. */
	keys: { first: string; songKey: string; mine: boolean }[];
	/** The viewer's own key for this song ('' = none given). */
	myKey: string;
}

interface Row {
	id: number;
	sort: number;
	title: string;
	song_key: string;
	bpm: number | null;
	chart_url: string;
	recording_url: string;
	orig_key: string;
	notes: string;
}

/**
 * Several services' setlists in order, with the singers' keys, in two reads whatever the number of
 * services (never one pair of reads each). `viewer` marks and returns the viewer's own key.
 * Every asked key is in the map, an empty list when it has no songs.
 */
export async function listSetlistMany(
	db: D1Database,
	serviceKeys: readonly string[],
	viewer = ''
): Promise<Map<string, SetlistRow[]>> {
	const out = new Map<string, SetlistRow[]>(serviceKeys.map((k) => [k, []]));
	if (!serviceKeys.length) return out;
	const asked = JSON.stringify([...new Set(serviceKeys)]);
	const [rows, keys] = await Promise.all([
		db
			.prepare(
				`SELECT id, service_key, sort, title, song_key, bpm, chart_url, recording_url, orig_key, notes FROM band_setlist
				 WHERE service_key IN (SELECT value FROM json_each(?1)) AND archived_at IS NULL ORDER BY sort, id`
			)
			.bind(asked)
			.all<Row & { service_key: string }>(),
		db
			.prepare(
				`SELECT k.setlist_id, k.rota, k.song_key FROM band_singer_keys k
				 JOIN band_setlist s ON s.id = k.setlist_id
				 WHERE s.service_key IN (SELECT value FROM json_each(?1)) AND s.archived_at IS NULL AND k.archived_at IS NULL`
			)
			.bind(asked)
			.all<{ setlist_id: number; rota: string; song_key: string }>()
	]);
	const names = await guestNames(
		db,
		(keys.results ?? []).map((k) => k.rota)
	);
	const by = new Map<number, { first: string; songKey: string; mine: boolean }[]>();
	for (const k of keys.results ?? []) {
		if (!k.song_key) continue;
		const list = by.get(k.setlist_id) ?? [];
		list.push({ first: bandFirst(names, k.rota), songKey: k.song_key, mine: k.rota === viewer });
		by.set(k.setlist_id, list);
	}
	const mineOf = new Map(
		(keys.results ?? [])
			.filter((k) => k.rota === viewer && k.song_key)
			.map((k) => [k.setlist_id, k.song_key])
	);
	for (const r of rows.results ?? []) {
		const list = out.get(r.service_key) ?? [];
		list.push({
			id: r.id,
			sort: r.sort,
			title: r.title,
			songKey: r.song_key,
			bpm: r.bpm,
			chartUrl: r.chart_url,
			recordingUrl: r.recording_url,
			origKey: r.orig_key,
			notes: r.notes,
			keys: (by.get(r.id) ?? []).sort((a, b) => a.first.localeCompare(b.first)),
			myKey: mineOf.get(r.id) ?? ''
		});
		out.set(r.service_key, list);
	}
	return out;
}

/**
 * The band's key for each of these setlist rows that is still on a setlist (id to key), one query.
 * A hub-planned order's songs read their key from here (service-orders.ts), so there is one truth.
 */
export async function setlistKeys(
	db: D1Database,
	ids: readonly number[]
): Promise<Map<number, string>> {
	if (!ids.length) return new Map();
	const { results } = await db
		.prepare(
			`SELECT id, song_key FROM band_setlist
			 WHERE id IN (SELECT value FROM json_each(?)) AND archived_at IS NULL`
		)
		.bind(JSON.stringify([...new Set(ids)]))
		.all<{ id: number; song_key: string }>();
	return new Map((results ?? []).map((r) => [r.id, r.song_key]));
}

/** A service's setlist in order, with the singers' keys. `viewer` marks and returns the viewer's own. */
export async function listSetlist(
	db: D1Database,
	serviceKey: string,
	viewer = ''
): Promise<SetlistRow[]> {
	return (await listSetlistMany(db, [serviceKey], viewer)).get(serviceKey) ?? [];
}

export type SetlistResult =
	| { ok: true; id: number }
	| {
			ok: false;
			reason: 'invalid' | 'gone';
			field?: 'title' | 'key' | 'origKey' | 'bpm' | 'chart' | 'recording';
	  };

/** Add a song (no `id`) or change one (`id`). Leaders only; the caller checks `band.manage`. */
export async function saveSetlistRow(
	db: D1Database,
	i: {
		serviceKey: string;
		id?: number;
		title: string;
		songKey: string;
		bpm: string;
		chartUrl: string;
		recordingUrl: string;
		origKey?: string;
		notes?: string;
		by: string;
		now?: Date;
	}
): Promise<SetlistResult> {
	const parsed = parseServiceKey(i.serviceKey);
	if (!parsed) return { ok: false, reason: 'invalid' };
	const title = i.title.replace(/\s+/g, ' ').trim().slice(0, 120);
	if (!title) return { ok: false, reason: 'invalid', field: 'title' };
	const key = cleanKey(i.songKey);
	if (key === null) return { ok: false, reason: 'invalid', field: 'key' };
	const origKey = cleanKey(i.origKey ?? '');
	if (origKey === null) return { ok: false, reason: 'invalid', field: 'origKey' };
	const notes = (i.notes ?? '')
		.replace(/\r/g, '')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean)
		.join('\n')
		.slice(0, 600);
	const bpmText = i.bpm.trim();
	const bpm = bpmText === '' ? null : Number.parseInt(bpmText, 10);
	if (bpm !== null && !(bpm >= 30 && bpm <= 260))
		return { ok: false, reason: 'invalid', field: 'bpm' };
	const chart = cleanLink(i.chartUrl);
	if (chart === null) return { ok: false, reason: 'invalid', field: 'chart' };
	const rec = cleanLink(i.recordingUrl);
	if (rec === null) return { ok: false, reason: 'invalid', field: 'recording' };
	const at = nowIso(i.now);
	let id = i.id ?? 0;
	if (id) {
		const r = await db
			.prepare(
				`UPDATE band_setlist SET title = ?1, song_key = ?2, bpm = ?3, chart_url = ?4, recording_url = ?5,
				 orig_key = ?10, notes = ?11, updated_at = ?6, updated_by = ?7
				 WHERE id = ?8 AND service_key = ?9 AND archived_at IS NULL`
			)
			.bind(title, key, bpm, chart, rec, at, i.by, id, i.serviceKey, origKey, notes)
			.run();
		if (!(r.meta?.changes ?? 0)) return { ok: false, reason: 'gone' };
	} else {
		const next = await db
			.prepare(
				`SELECT ifnull(max(sort), 0) + 10 AS n FROM band_setlist WHERE service_key = ? AND archived_at IS NULL`
			)
			.bind(i.serviceKey)
			.first<{ n: number }>();
		const r = await db
			.prepare(
				`INSERT INTO band_setlist (service_key, sort, title, song_key, bpm, chart_url, recording_url, updated_at, updated_by, orig_key, notes)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
			)
			.bind(i.serviceKey, next?.n ?? 10, title, key, bpm, chart, rec, at, i.by, origKey, notes)
			.run();
		id = Number(r.meta?.last_row_id ?? 0);
	}
	await audit(db, i.by, i.id ? 'band-setlist-edit' : 'band-setlist-add', {
		service: i.serviceKey,
		row: id
	});
	// Licensing: one use for the song on the service's day (Contemporary or Traditional only).
	if (parsed.kind === 'cont' || parsed.kind === 'trad') {
		const date = await db
			.prepare(`SELECT date FROM band_services WHERE service_key = ?`)
			.bind(i.serviceKey)
			.first<{ date: string }>();
		if (date)
			await logUse(
				db,
				i.by,
				{
					title,
					writers: '',
					ccli: '',
					covered: 'unchecked',
					date: date.date,
					service: parsed.kind === 'cont' ? 'Contemporary' : 'Traditional',
					streamed: false,
					recorded: false,
					source: 'leader'
				},
				i.now
			).catch(() => undefined);
	}
	return { ok: true, id };
}

/** Take a song off the list (archived, never deleted), with its singers' keys. */
export async function removeSetlistRow(
	db: D1Database,
	i: { serviceKey: string; id: number; by: string; now?: Date }
): Promise<boolean> {
	const at = nowIso(i.now);
	const r = await db
		.prepare(
			`UPDATE band_setlist SET archived_at = ?1, updated_at = ?1, updated_by = ?2
			 WHERE id = ?3 AND service_key = ?4 AND archived_at IS NULL`
		)
		.bind(at, i.by, i.id, i.serviceKey)
		.run();
	if (!(r.meta?.changes ?? 0)) return false;
	await db
		.prepare(
			`UPDATE band_singer_keys SET archived_at = ?1 WHERE setlist_id = ?2 AND archived_at IS NULL`
		)
		.bind(at, i.id)
		.run();
	await audit(db, i.by, 'band-setlist-remove', { service: i.serviceKey, row: i.id });
	return true;
}

/** Move a song one place up or down by swapping its sort with its neighbour. */
export async function moveSetlistRow(
	db: D1Database,
	i: { serviceKey: string; id: number; dir: 'up' | 'down'; by: string; now?: Date }
): Promise<boolean> {
	const rows =
		(
			await db
				.prepare(
					`SELECT id, sort FROM band_setlist WHERE service_key = ? AND archived_at IS NULL ORDER BY sort, id`
				)
				.bind(i.serviceKey)
				.all<{ id: number; sort: number }>()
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
					`UPDATE band_setlist SET sort = ?1, updated_at = ?2, updated_by = ?3 WHERE id = ?4`
				)
				.bind((n + 1) * 10, when, i.by, id)
		)
	);
	await audit(db, i.by, 'band-setlist-move', { service: i.serviceKey, row: i.id });
	return true;
}

/** A singer's own key for one song ('' takes it off). A live band member only; the song must be live. */
export async function setSingerKey(
	db: D1Database,
	i: { setlistId: number; rota: string; songKey: string; by: string; now?: Date }
): Promise<{ ok: true } | { ok: false; reason: 'invalid' | 'gone' | 'not-member' }> {
	const key = cleanKey(i.songKey);
	if (key === null) return { ok: false, reason: 'invalid' };
	const [song, member] = await Promise.all([
		db
			.prepare(`SELECT id FROM band_setlist WHERE id = ? AND archived_at IS NULL`)
			.bind(i.setlistId)
			.first(),
		db
			.prepare(`SELECT 1 AS x FROM band_members WHERE rota = ? AND archived_at IS NULL`)
			.bind(i.rota)
			.first()
	]);
	if (!song) return { ok: false, reason: 'gone' };
	if (!member) return { ok: false, reason: 'not-member' };
	const at = nowIso(i.now);
	await db
		.prepare(
			`INSERT INTO band_singer_keys (setlist_id, rota, song_key, updated_at, updated_by)
			 VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (setlist_id, rota) DO UPDATE SET song_key = ?3, archived_at = ?6, updated_at = ?4, updated_by = ?5`
		)
		.bind(i.setlistId, i.rota, key, at, i.by, key === '' ? at : null)
		.run();
	await audit(db, i.by, 'band-singer-key', { row: i.setlistId });
	return { ok: true };
}

/** "I've learned the set": on, or taken back (archived). Only for a service the person holds a seat on. */
export async function setLearned(
	db: D1Database,
	i: { rota: string; serviceKey: string; on: boolean; now?: Date }
): Promise<boolean> {
	const seat = await db
		.prepare(
			`SELECT 1 AS x FROM band_slots WHERE service_key = ? AND person = ? AND archived_at IS NULL LIMIT 1`
		)
		.bind(i.serviceKey, i.rota)
		.first();
	if (!seat) return false;
	const at = nowIso(i.now);
	if (i.on)
		await db
			.prepare(
				`INSERT INTO band_prep (service_key, rota, learned_at) VALUES (?1, ?2, ?3)
				 ON CONFLICT (service_key, rota) DO UPDATE SET learned_at = ?3, archived_at = NULL`
			)
			.bind(i.serviceKey, i.rota, at)
			.run();
	else
		await db
			.prepare(
				`UPDATE band_prep SET archived_at = ?1 WHERE service_key = ?2 AND rota = ?3 AND archived_at IS NULL`
			)
			.bind(at, i.serviceKey, i.rota)
			.run();
	await audit(db, i.rota, i.on ? 'band-learned' : 'band-learned-off', { service: i.serviceKey });
	return true;
}

/** Who has ticked "I've learned the set" for each service, by first name (a count for leaders). */
export async function learnedFor(
	db: D1Database,
	serviceKeys: readonly string[],
	viewer: string
): Promise<Map<string, { mine: boolean; names: string[] }>> {
	const out = new Map<string, { mine: boolean; names: string[] }>();
	if (!serviceKeys.length) return out;
	const { results } = await db
		.prepare(
			`SELECT service_key, rota FROM band_prep WHERE archived_at IS NULL
			 AND service_key IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(serviceKeys))
		.all<{ service_key: string; rota: string }>();
	const names = await guestNames(
		db,
		(results ?? []).map((r) => r.rota)
	);
	for (const r of results ?? []) {
		const e = out.get(r.service_key) ?? { mine: false, names: [] };
		e.names.push(bandFirst(names, r.rota));
		if (r.rota === viewer) e.mine = true;
		out.set(r.service_key, e);
	}
	return out;
}

// ---------- the weekly Spotify playlist (one link per service) ----------

/** A Spotify playlist or album page on open.spotify.com, https only, no login, no odd port. */
export function cleanSpotifyLink(v: string): string | null {
	const t = cleanLink(v);
	if (t === null) return null;
	if (t === '') return '';
	try {
		const u = new URL(t);
		return u.hostname === 'open.spotify.com' &&
			!u.port &&
			/^\/(intl-[a-z-]+\/)?(playlist|album)\/[A-Za-z0-9]+\/?$/.test(u.pathname)
			? t
			: null;
	} catch {
		return null;
	}
}

/** The playlist links for some services, as a map from service key to link. */
export async function playlistsFor(
	db: D1Database,
	serviceKeys: readonly string[]
): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	if (!serviceKeys.length) return out;
	const { results } = await db
		.prepare(
			`SELECT service_key, url FROM band_playlists WHERE archived_at IS NULL
			 AND service_key IN (SELECT value FROM json_each(?1))`
		)
		.bind(JSON.stringify(serviceKeys))
		.all<{ service_key: string; url: string }>();
	for (const r of results ?? []) out.set(r.service_key, r.url);
	return out;
}

/** Set (or, with a blank link, clear) a service's playlist. Leaders only; the caller checks `band.manage`. */
export async function setPlaylist(
	db: D1Database,
	i: { serviceKey: string; url: string; by: string; now?: Date }
): Promise<{ ok: true } | { ok: false; reason: 'invalid' }> {
	if (!parseServiceKey(i.serviceKey)) return { ok: false, reason: 'invalid' };
	const url = cleanSpotifyLink(i.url);
	if (url === null) return { ok: false, reason: 'invalid' };
	const at = nowIso(i.now);
	await db
		.prepare(
			`INSERT INTO band_playlists (service_key, url, updated_at, updated_by, archived_at)
			 VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (service_key) DO UPDATE SET url = ?2, updated_at = ?3, updated_by = ?4, archived_at = ?5`
		)
		.bind(i.serviceKey, url, at, i.by, url === '' ? at : null)
		.run();
	await audit(db, i.by, url === '' ? 'band-playlist-clear' : 'band-playlist-set', {
		service: i.serviceKey
	});
	return { ok: true };
}

/** The service a live setlist song belongs to, or null when the song is gone. */
export async function setlistServiceKey(db: D1Database, id: number): Promise<string | null> {
	const row = await db
		.prepare(`SELECT service_key FROM band_setlist WHERE id = ? AND archived_at IS NULL`)
		.bind(id)
		.first<{ service_key: string }>();
	return row?.service_key ?? null;
}
