// Music on a song or a service (docs/FEATURE-RULES.md "Music files"): the one writer of
// `music_files` and `music_uses` (migration 0245), what is in each file (by its bytes, never its
// name), and who may open one. Private: a file opens only for someone with a reason (`mayOpenMusic`),
// asked on the server each time. Never on a public page, in search, or given to an AI reader.
//
// Adding, changing or taking off music writes no order, no history and no alert, and tells nobody:
// only "Send the music" does (music-mail.ts). Taking off ends the use and keeps the row and file.
import { can, type AnyRole } from '#lib/capabilities.js';
import type { OrderTarget } from '#lib/order-targets.js';
import { targetsOf } from '#lib/order-targets.js';
import type { Service } from '#lib/rota-types.js';
import type { ServiceItem } from '#lib/service-order.js';
import { editorKey } from '#lib/service-order-edit.js';
import {
	MUSIC_LABELS,
	MUSIC_MAX_BYTES,
	MUSIC_PER_ITEM,
	MUSIC_TAKES,
	TOO_BIG,
	isMusicLabel,
	musicKind,
	noMusic,
	sameSong,
	songKeysOf,
	type MusicLabel,
	type MusicOffer,
	type MusicView,
	type ServiceMusic
} from '#lib/music.js';
import { sanitiseFileName } from '#lib/library.js';
import { bandOn, bandSeatStates, listBandServices } from './band-rota.js';
import { CHOIR_SERVICE } from '#lib/band-jobs.js';
import { isOnChoir } from './choir.js';
import { audit, servicesInRange } from './db.js';
import { childrenOf } from './guardians.js';
import { getHubSettings } from './hub-settings.js';
import { DOCX_TYPE, sniffType, storedName } from './library-files.js';
import { mediaResponse } from './media-serve.js';
import { bandFor } from './order-alerts.js';
import { serviceOrdersFor, type ServiceOrderRow } from './service-orders.js';
import { mp4Tracks, stripLocation } from './strip-location.js';

// ---------- what a file is ----------

const EXT: Record<string, string> = {
	'application/pdf': 'pdf',
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	[DOCX_TYPE]: 'docx',
	'audio/mp4': 'm4a',
	'audio/mpeg': 'mp3',
	'audio/wav': 'wav',
	'audio/aac': 'aac'
};

const text4 = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));

const NOT_TAKEN = `The hub takes ${MUSIC_TAKES}.`;
const APPLE_ONLY =
	'That recording is in a format only Apple devices play. Share it as an M4A or MP3 and add it again.';

/** The sound type the bytes say it is, or why it is not taken; null when it is not sound at all. */
function sniffSound(b: Uint8Array): { type: string } | { problem: string } | null {
	if (text4(b, 4) === 'ftyp') {
		if (/^hei|^mif1|^msf1|^avif/.test(text4(b, 8)))
			return { problem: 'That picture is a HEIC. Save it as a JPG and add it again.' };
		if (text4(b, 8) === 'qt  ') return { problem: APPLE_ONLY };
		const tracks = mp4Tracks(b);
		if (tracks.includes('vide'))
			return { problem: 'That is a video. Add the sound only, or paste a link to the video.' };
		return tracks.includes('soun') ? { type: 'audio/mp4' } : { problem: NOT_TAKEN };
	}
	if (text4(b, 0) === 'RIFF' && text4(b, 8) === 'WAVE') return { type: 'audio/wav' };
	// An ID3 tag in front of either; then a frame's sync word says which it is.
	let at = 0;
	while (b[at] === 0x49 && b[at + 1] === 0x44 && b[at + 2] === 0x33)
		at +=
			10 +
			((b[at + 6] & 0x7f) << 21) +
			((b[at + 7] & 0x7f) << 14) +
			((b[at + 8] & 0x7f) << 7) +
			(b[at + 9] & 0x7f) +
			(b[at + 5] & 0x10 ? 10 : 0);
	// Some encoders leave a run of zeros after the tag.
	if (at) while (b[at] === 0 && at < b.length) at++;
	if (b[at] !== 0xff) return null;
	if ((b[at + 1] & 0xf6) === 0xf0) return { type: 'audio/aac' };
	// Any MPEG version, Layer III.
	if ((b[at + 1] & 0xe6) === 0xe2 && (b[at + 1] & 0x18) !== 0x08) return { type: 'audio/mpeg' };
	return null;
}

export async function musicType(b: Uint8Array): Promise<{ type: string } | { problem: string }> {
	if (!b.length) return { problem: 'That file is empty.' };
	if (b.length > MUSIC_MAX_BYTES) return { problem: TOO_BIG };
	const doc = await sniffType(b, '');
	if (doc) return EXT[doc] ? { type: doc } : { problem: NOT_TAKEN };
	return sniffSound(b) ?? { problem: NOT_TAKEN };
}

// ---------- rows ----------

interface FileRow {
	id: string;
	songs: string;
	song: string;
	label: string;
	part: string;
	song_key: string;
	url: string;
	r2_key: string;
	name: string;
	type: string;
	size: number;
	added_at: string;
	retired_at: string | null;
}
interface UseRow extends FileRow {
	use_id: number;
	service_id: string;
	service: string;
	item_id: string;
}

const songsOf = (json: string): string[] => {
	try {
		const v: unknown = JSON.parse(json);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
};
const labelOf = (v: string): MusicLabel => (isMusicLabel(v) ? v : 'other');

const viewOf = (r: UseRow, title: string | null): MusicView => ({
	id: r.id,
	useId: r.use_id,
	kind: musicKind(r.type, r.url),
	label: labelOf(r.label),
	part: r.part,
	songKey: r.song_key,
	name: r.name,
	url: r.url,
	size: r.size,
	forSong: title !== null && r.song && !sameSong(songsOf(r.songs), songKeysOf(title)) ? r.song : ''
});

const USE_COLS = `f.id, f.songs, f.song, f.label, f.part, f.song_key, f.url, f.r2_key, f.name,
	f.type, f.size, f.added_at, f.retired_at, u.id AS use_id, u.service_id, u.service, u.item_id`;

async function usesOn(db: D1Database, serviceIds: readonly string[]): Promise<UseRow[]> {
	if (!serviceIds.length) return [];
	const { results } = await db
		.prepare(
			`SELECT ${USE_COLS} FROM music_uses u JOIN music_files f ON f.id = u.file_id
			 WHERE u.service_id IN (SELECT value FROM json_each(?)) AND u.ended_at IS NULL
			 ORDER BY u.id`
		)
		.bind(JSON.stringify([...new Set(serviceIds)]))
		.all<UseRow>();
	return results ?? [];
}

// ---------- reading a day ----------

/** Each order on these rows and the music that belongs to it, worked out once for every reader. */
function place(
	targets: readonly OrderTarget[],
	orders: readonly ServiceOrderRow[],
	uses: readonly UseRow[],
	draft: boolean
): Map<string, ServiceMusic> {
	const live = new Map(
		orders.filter((o) => !o.archivedAt).map((o) => [editorKey(o.serviceId, o.service), o])
	);
	const out = new Map<string, ServiceMusic>();
	for (const t of targets) {
		const key = editorKey(t.serviceId, t.service);
		const m = noMusic();
		m.whole = uses
			.filter((u) => !u.item_id && editorKey(u.service_id, u.service) === key)
			.map((u) => viewOf(u, null));
		const o = live.get(key);
		// The same item in the day's other services (`twin`) carries the same music.
		const twins = new Map<string, Set<string>>();
		for (const t2 of targets) {
			if (t2.date !== t.date) continue;
			const k2 = editorKey(t2.serviceId, t2.service);
			for (const i of live.get(k2)?.items ?? [])
				if (i.twin) twins.set(i.twin, (twins.get(i.twin) ?? new Set()).add(`${k2}|${i.id}`));
		}
		for (const item of (draft ? o?.items : o?.shared) ?? []) {
			if (item.archived) continue;
			const at = new Set(item.twin ? twins.get(item.twin) : []).add(`${key}|${item.id}`);
			const seen = new Set<string>();
			const list = uses.filter(
				(u) =>
					u.item_id &&
					at.has(`${editorKey(u.service_id, u.service)}|${u.item_id}`) &&
					!seen.has(u.id) &&
					seen.add(u.id)
			);
			if (list.length) m.items[item.id] = list.map((u) => viewOf(u, item.title));
		}
		out.set(key, m);
	}
	return out;
}

/**
 * The music of every order on these rows, by `editorKey`. A leader reads the working copy
 * (`draft`); everyone else only what is on an order shown on the page, and the whole service's.
 */
export async function musicOn(
	db: D1Database,
	rows: readonly Service[],
	draft: boolean
): Promise<Map<string, ServiceMusic>> {
	const ids = rows.map((r) => r.id);
	const uses = await usesOn(db, ids);
	const targets = targetsOf(rows);
	if (!uses.length)
		return new Map(targets.map((t) => [editorKey(t.serviceId, t.service), noMusic()]));
	return place(targets, await serviceOrdersFor(db, ids), uses, draft);
}

// ---------- who may read ----------

export interface MusicReader {
	roles: readonly AnyRole[];
	/** The person key (a rota name or guest:<sign-in id>); the child's while a guardian looks on. */
	person: string;
	/** A guardian looking at a child's hub. */
	acting: boolean;
	/** The signed-in person's own address and name, for the children they are the guardian of. */
	email?: string;
	rota?: string;
}

const low = (s: string) => s.trim().toLowerCase();

/** The services (by `editorKey`) these people sing or play at: a band seat they have not said no to, or the choir. */
export async function servesAt(
	db: D1Database,
	people: readonly string[],
	targets: readonly OrderTarget[]
): Promise<Set<string>> {
	const out = new Set<string>();
	const who = new Set(people.map(low).filter(Boolean));
	if (!who.size || !targets.length) return out;
	const dates = targets.map((t) => t.date).sort();
	const [choir, bands] = await Promise.all([
		Promise.all(people.map((p) => isOnChoir(db, p))).then((l) => l.some(Boolean)),
		getHubSettings(db).then((s) =>
			bandOn(s) ? listBandServices(db, dates[0], dates[dates.length - 1]) : []
		)
	]);
	const states = bands.length ? await bandSeatStates(db, bands) : {};
	for (const t of targets) {
		const band = bandFor(t, bands);
		const seat = band?.seats.some(
			(s) =>
				s.person &&
				who.has(low(s.person)) &&
				states[`${band.key}|${s.positionId}|${s.seat}`] !== 'cant'
		);
		if (seat || (choir && t.service === CHOIR_SERVICE)) out.add(editorKey(t.serviceId, t.service));
	}
	return out;
}

/** The services on these rows whose music this person may read: all for the worship team, else their own. */
export async function readableOn(
	db: D1Database,
	who: MusicReader,
	targets: readonly OrderTarget[]
): Promise<Set<string>> {
	if (can(who.roles as AnyRole[], 'music.read'))
		return new Set(targets.map((t) => editorKey(t.serviceId, t.service)));
	return servesAt(db, [who.person], targets);
}

export interface StoredMusic {
	id: string;
	key: string;
	type: string;
	fileName: string;
}

/** "Song One, Chord chart, G.pdf": made from what was typed, never a recording's own file name. */
function downloadName(r: FileRow): string {
	if (r.name) return r.name;
	const words = [r.song, r.part, MUSIC_LABELS[labelOf(r.label)], r.song_key].filter(Boolean);
	return `${sanitiseFileName(words.join(', ').replace(/#/g, ' sharp')) || 'music'}.${EXT[r.type] ?? 'bin'}`;
}

/**
 * The file behind an address, only for someone with a reason to open it: a leader who plans the
 * services; the worship team, when it is on an order that has been shown or on a whole service;
 * and anyone who sings or plays at that service, or is the guardian of a child who does. Everyone
 * else gets null, exactly as for a file that is not there.
 */
export async function mayOpenMusic(
	db: D1Database,
	who: MusicReader,
	id: string
): Promise<StoredMusic | null> {
	const row = await db
		.prepare(`SELECT * FROM music_files WHERE id = ? AND r2_key != ''`)
		.bind(id)
		.first<FileRow>();
	if (!row) return null;
	const file = { id: row.id, key: row.r2_key, type: row.type, fileName: downloadName(row) };
	if (can(who.roles as AnyRole[], 'worship.manage')) return file;
	const { results } = await db
		.prepare(
			`SELECT DISTINCT substr(s.date, 1, 10) AS day FROM music_uses u
			 JOIN services s ON s.id = u.service_id WHERE u.file_id = ? AND u.ended_at IS NULL`
		)
		.bind(id)
		.all<{ day: string }>();
	const days = (results ?? []).map((r) => r.day);
	if (!days.length) return null;
	const people = [who.person];
	if (!who.acting && (who.email || who.rota))
		people.push(...(await childrenOf(db, { email: who.email ?? '', rota: who.rota ?? '' })));
	const team = can(who.roles as AnyRole[], 'music.read');
	// The same song on many dates: read side by side, newest first, and stop at the first reason.
	for (const day of days.sort().reverse()) {
		const rows = await servicesInRange(db, day, day);
		const on = [...(await musicOn(db, rows, false))].filter(([, m]) =>
			[...m.whole, ...Object.values(m.items).flat()].some((f) => f.id === id)
		);
		if (!on.length) continue;
		if (team) return file;
		const serves = await servesAt(db, people, targetsOf(rows));
		if (on.some(([key]) => serves.has(key))) return file;
	}
	return null;
}

/** Sends a file the caller has already checked. Kept nowhere: each opening asks again. */
export async function musicResponse(
	bucket: R2Bucket,
	file: StoredMusic,
	o: { range: string | null; ifNoneMatch?: string | null; download: boolean }
): Promise<Response | null> {
	const res = await mediaResponse(bucket, file.key, {
		range: o.range,
		ifNoneMatch: o.ifNoneMatch,
		type: file.type,
		cache: 'private, no-cache',
		ranged: true
	});
	if (!res) return null;
	const inline = !o.download && file.type !== DOCX_TYPE;
	if (res.status !== 304) res.headers.set('content-type', file.type);
	res.headers.set(
		'content-disposition',
		`${inline ? 'inline' : 'attachment'}; filename="${file.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`
	);
	res.headers.set('x-robots-tag', 'noindex');
	res.headers.set('vary', 'cookie');
	return res;
}

// ---------- writing (callers have checked `worship.manage`) ----------

/** The order a leader names, with its item when there is one. The item is a live one of the working copy. */
export interface MusicPlace {
	t: OrderTarget;
	item: ServiceItem | null;
}

export async function musicPlace(
	db: D1Database,
	i: { date: string; serviceId: string; service: string; itemId: string }
): Promise<MusicPlace | null> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) return null;
	const t = targetsOf(await servicesInRange(db, i.date, i.date)).find(
		(x) => x.serviceId === i.serviceId && x.service === i.service
	);
	if (!t) return null;
	if (!i.itemId) return { t, item: null };
	const order = (await serviceOrdersFor(db, [t.serviceId])).find(
		(o) => o.service === t.service && !o.archivedAt
	);
	const item = order?.items.find((x) => x.id === i.itemId && !x.archived);
	return item && item.title.trim() ? { t, item } : null;
}

const nowIso = (now?: Date) => (now ?? new Date()).toISOString();

export type MusicWrite = { ok: true; id: string } | { ok: false; message: string };
const FULL = `That is ${MUSIC_PER_ITEM} already. Take one off first.`;

async function roomFor(db: D1Database, p: MusicPlace): Promise<boolean> {
	const r = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM music_uses
			 WHERE service_id = ? AND service = ? AND item_id = ? AND ended_at IS NULL`
		)
		.bind(p.t.serviceId, p.t.service, p.item?.id ?? '')
		.first<{ n: number }>();
	return (r?.n ?? 0) < MUSIC_PER_ITEM;
}

const useStatement = (db: D1Database, fileId: string, p: MusicPlace, by: string, at: string) =>
	db
		.prepare(
			`INSERT OR IGNORE INTO music_uses (file_id, service_id, service, item_id, added_by, added_at)
			 VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(fileId, p.t.serviceId, p.t.service, p.item?.id ?? '', by, at);

async function add(
	db: D1Database,
	p: MusicPlace,
	f: {
		id: string;
		label: MusicLabel;
		part: string;
		songKey: string;
		url?: string;
		r2Key?: string;
		name?: string;
		type?: string;
		size?: number;
	},
	by: string,
	now?: Date
): Promise<MusicWrite> {
	const at = nowIso(now);
	const song = p.item?.title.trim() ?? '';
	await db.batch([
		db
			.prepare(
				`INSERT INTO music_files (id, songs, song, label, part, song_key, url, r2_key, name, type, size, added_by, added_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				f.id,
				JSON.stringify(songKeysOf(song)),
				song,
				f.label,
				f.part,
				f.songKey,
				f.url ?? '',
				f.r2Key ?? '',
				f.name ?? '',
				f.type ?? '',
				f.size ?? 0,
				by,
				at
			),
		useStatement(db, f.id, p, by, at)
	]);
	await audit(db, by, 'music.add', {
		file: f.id,
		serviceId: p.t.serviceId,
		service: p.t.service
	}).catch(() => {});
	return { ok: true, id: f.id };
}

interface Details {
	label: MusicLabel;
	part: string;
	songKey: string;
}

/**
 * Checks a file by its bytes, takes its location and tags out, and stores it. The bytes are
 * changed in place. A picture's or recording's own name is not kept: a phone names a voice memo
 * after the place it was made.
 */
export async function addMusicFile(
	db: D1Database,
	bucket: R2Bucket,
	p: MusicPlace,
	f: Details & { bytes: Uint8Array; name: string },
	by: string,
	now?: Date
): Promise<MusicWrite> {
	if (!(await roomFor(db, p))) return { ok: false, message: FULL };
	const t = await musicType(f.bytes);
	if ('problem' in t) return { ok: false, message: t.problem };
	const bytes = stripLocation(t.type, f.bytes).bytes;
	const id = crypto.randomUUID();
	const r2Key = `music/${id}.${EXT[t.type]}`;
	await bucket.put(r2Key, bytes, { httpMetadata: { contentType: t.type } });
	const named = t.type === 'application/pdf' || t.type === DOCX_TYPE;
	return add(
		db,
		p,
		{
			...f,
			id,
			r2Key,
			type: t.type,
			size: bytes.length,
			name: named ? storedName(f.name || 'music', t.type) : ''
		},
		by,
		now
	);
}

export async function addMusicLink(
	db: D1Database,
	p: MusicPlace,
	f: Details & { url: string },
	by: string,
	now?: Date
): Promise<MusicWrite> {
	if (!(await roomFor(db, p))) return { ok: false, message: FULL };
	return add(db, p, { ...f, id: crypto.randomUUID() }, by, now);
}

/** Put files this song had before on it here. Only ones that are really this song's. Returns how many. */
export async function useMusicAgain(
	db: D1Database,
	p: MusicPlace,
	ids: readonly string[],
	by: string,
	now?: Date
): Promise<number> {
	if (!p.item) return 0;
	const offers = (await musicOffers(db, p)).filter((o) => ids.includes(o.id));
	const at = nowIso(now);
	if (!offers.length || !(await roomFor(db, p))) return 0;
	await db.batch(offers.slice(0, MUSIC_PER_ITEM).map((o) => useStatement(db, o.id, p, by, at)));
	await audit(db, by, 'music.use', {
		files: offers.length,
		serviceId: p.t.serviceId,
		service: p.t.service
	}).catch(() => {});
	return offers.length;
}

/** Take one off this song or service. The file stays with the song and is offered again. */
export async function takeMusicOff(
	db: D1Database,
	serviceIds: readonly string[],
	useId: number,
	by: string,
	now?: Date
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE music_uses SET ended_at = ? WHERE id = ? AND ended_at IS NULL
			   AND service_id IN (SELECT value FROM json_each(?))`
		)
		.bind(nowIso(now), useId, JSON.stringify(serviceIds))
		.run();
	if (!r.meta.changes) return false;
	await audit(db, by, 'music.off', { use: useId }).catch(() => {});
	return true;
}

/** Put it back (Undo). */
export async function putMusicBack(
	db: D1Database,
	serviceIds: readonly string[],
	useId: number
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE OR IGNORE music_uses SET ended_at = NULL WHERE id = ?
			   AND service_id IN (SELECT value FROM json_each(?))`
		)
		.bind(useId, JSON.stringify(serviceIds))
		.run();
	return !!r.meta.changes;
}

/** Never offer it again. Where it is already used it stays. */
export async function retireMusic(
	db: D1Database,
	id: string,
	by: string,
	now?: Date
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE music_files SET retired_at = ? WHERE id = ? AND retired_at IS NULL`)
		.bind(nowIso(now), id)
		.run();
	if (r.meta.changes) await audit(db, by, 'music.retire', { file: id }).catch(() => {});
	return !!r.meta.changes;
}

/** What it is, the part and the key, changed after it was added. */
export async function changeMusic(
	db: D1Database,
	id: string,
	d: Details,
	by: string
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE music_files SET label = ?, part = ?, song_key = ? WHERE id = ?`)
		.bind(d.label, d.part, d.songKey, id)
		.run();
	if (r.meta.changes) await audit(db, by, 'music.change', { file: id }).catch(() => {});
	return !!r.meta.changes;
}

/** The item's name changed: the file is this song's too ("It is for this song"). */
export async function keepMusicWith(
	db: D1Database,
	id: string,
	title: string,
	by: string
): Promise<boolean> {
	const row = await db
		.prepare(`SELECT songs FROM music_files WHERE id = ?`)
		.bind(id)
		.first<{ songs: string }>();
	if (!row) return false;
	const songs = [...new Set([...songsOf(row.songs), ...songKeysOf(title)])];
	await db
		.prepare(`UPDATE music_files SET songs = ?, song = ? WHERE id = ?`)
		.bind(JSON.stringify(songs), title.trim(), id)
		.run();
	await audit(db, by, 'music.song', { file: id }).catch(() => {});
	return true;
}

/** Files this item's song had before, newest use first, without the ones it has already. */
export async function musicOffers(db: D1Database, p: MusicPlace): Promise<MusicOffer[]> {
	const keys = p.item ? songKeysOf(p.item.title) : [];
	if (!keys.length) return [];
	const { results } = await db
		.prepare(
			`SELECT f.*, (SELECT MAX(substr(s.date, 1, 10)) FROM music_uses u JOIN services s ON s.id = u.service_id
			     WHERE u.file_id = f.id) AS last
			 FROM music_files f
			 WHERE f.retired_at IS NULL
			   AND EXISTS (SELECT 1 FROM json_each(f.songs) k WHERE k.value IN (SELECT value FROM json_each(?)))
			 ORDER BY last DESC, f.added_at DESC LIMIT 60`
		)
		.bind(JSON.stringify(keys))
		.all<FileRow & { last: string | null }>();
	if (!results?.length) return [];
	const here = (await musicOn(db, await servicesInRange(db, p.t.date, p.t.date), true)).get(
		editorKey(p.t.serviceId, p.t.service)
	);
	const has = new Set((here?.items[p.item!.id] ?? []).map((m) => m.id));
	return results
		.filter((r) => !has.has(r.id))
		.map((r) => ({
			id: r.id,
			kind: musicKind(r.type, r.url),
			label: labelOf(r.label),
			part: r.part,
			songKey: r.song_key,
			name: r.name,
			url: r.url,
			size: r.size,
			last: r.last ?? ''
		}));
}

/**
 * An order is being started again: its items go, and the usual order gives the next ones the same
 * ids, so the music comes off them first. What it shares with another service of the day moves there.
 */
export async function clearItemMusic(
	db: D1Database,
	t: OrderTarget,
	items: readonly ServiceItem[],
	others: readonly OrderTarget[],
	now?: Date
): Promise<void> {
	const twins = new Map(items.filter((i) => i.twin).map((i) => [i.id, i.twin!]));
	const rows = twins.size
		? await serviceOrdersFor(db, [...new Set(others.map((o) => o.serviceId))])
		: [];
	const moves: D1PreparedStatement[] = [];
	for (const [itemId, twin] of twins)
		for (const o of rows) {
			if (
				o.archivedAt ||
				!others.some((x) => x.serviceId === o.serviceId && x.service === o.service)
			)
				continue;
			const there = o.items.find((i) => i.twin === twin && !i.archived);
			if (there)
				moves.push(
					db
						.prepare(
							`INSERT OR IGNORE INTO music_uses (file_id, service_id, service, item_id, added_by, added_at)
							 SELECT file_id, ?, ?, ?, added_by, added_at FROM music_uses
							 WHERE service_id = ? AND service = ? AND item_id = ? AND ended_at IS NULL`
						)
						.bind(o.serviceId, o.service, there.id, t.serviceId, t.service, itemId)
				);
		}
	await db.batch([
		...moves,
		db
			.prepare(
				`UPDATE music_uses SET ended_at = ?
				 WHERE service_id = ? AND service = ? AND item_id != '' AND ended_at IS NULL`
			)
			.bind(nowIso(now), t.serviceId, t.service)
	]);
}
