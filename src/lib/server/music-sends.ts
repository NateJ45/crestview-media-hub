// "Send the music" (docs/FEATURE-RULES.md "Music files"): the one writer of `music_sends`
// (migration 0245), with the order's rules (order-sends.ts). A row is written ONLY by a leader's
// press behind the review; adding or changing a file never makes one. The pull (music-mail.ts)
// emails the people the row names. The same music is sent once (`sig`, a unique index).
import type { StopReason } from '#lib/order-send.js';
import { MUSIC_STOP_WORDS, type MusicSendView, type SentSong } from '#lib/music-send.js';
import { audit } from './db.js';
import { cleanNote } from './order-sends.js';

export interface MusicSend {
	id: string;
	serviceId: string;
	service: string;
	date: string;
	sig: string;
	songs: SentSong[];
	people: string[];
	recipients: number;
	note: string;
	test: boolean;
	mailOn: boolean;
	by: string;
	at: string;
	startedAt: string | null;
	doneAt: string | null;
	cancelledAt: string | null;
	stoppedAt: string | null;
	stopReason: string | null;
}

interface Row {
	id: string;
	service_id: string;
	service: string;
	date: string;
	sig: string;
	songs: string;
	people: string;
	recipients: number;
	note: string;
	test: number;
	mail_on: number;
	by_person: string;
	at: string;
	started_at: string | null;
	done_at: string | null;
	cancelled_at: string | null;
	stopped_at: string | null;
	stop_reason: string | null;
}

function list<T>(json: string): T[] {
	try {
		const v: unknown = JSON.parse(json);
		return Array.isArray(v) ? (v as T[]) : [];
	} catch {
		return [];
	}
}

const toSend = (r: Row): MusicSend => ({
	id: r.id,
	serviceId: r.service_id,
	service: r.service,
	date: r.date,
	sig: r.sig,
	songs: list<SentSong>(r.songs),
	people: list<string>(r.people),
	recipients: r.recipients,
	note: r.note,
	test: !!r.test,
	mailOn: r.mail_on === 1,
	by: r.by_person,
	at: r.at,
	startedAt: r.started_at,
	doneAt: r.done_at,
	cancelledAt: r.cancelled_at,
	stoppedAt: r.stopped_at,
	stopReason: r.stop_reason
});

export async function getMusicSend(db: D1Database, id: string): Promise<MusicSend | null> {
	const r = await db.prepare(`SELECT * FROM music_sends WHERE id = ?`).bind(id).first<Row>();
	return r ? toSend(r) : null;
}

/** The latest press for each service on a date that was not cancelled, by `serviceId|service`. */
export async function latestMusicSends(
	db: D1Database,
	date: string
): Promise<Map<string, MusicSend>> {
	const { results } = await db
		.prepare(`SELECT * FROM music_sends WHERE date = ? AND cancelled_at IS NULL ORDER BY at`)
		.bind(date)
		.all<Row>();
	return new Map((results ?? []).map((r) => [`${r.service_id}|${r.service}`, toSend(r)]));
}

export const musicSendView = (s: MusicSend, sig: string): MusicSendView => ({
	id: s.id,
	at: s.at,
	recipients: s.recipients,
	state: s.stoppedAt ? 'stopped' : s.doneAt ? 'sent' : s.startedAt ? 'sending' : 'waiting',
	reason: s.stoppedAt
		? (MUSIC_STOP_WORDS[s.stopReason as StopReason] ?? 'it could not go out')
		: null,
	test: s.test,
	changed: s.sig !== sig
});

/** Stores one press. Null when the same music was sent already (a double tap, two tabs). */
export async function recordMusicSend(
	db: D1Database,
	i: Pick<
		MusicSend,
		| 'serviceId'
		| 'service'
		| 'date'
		| 'sig'
		| 'songs'
		| 'people'
		| 'note'
		| 'test'
		| 'mailOn'
		| 'by'
	>,
	now = new Date()
): Promise<MusicSend | null> {
	const id = crypto.randomUUID();
	const people = [...new Set(i.people)];
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO music_sends
			   (id, service_id, service, date, sig, songs, people, recipients, note, test, mail_on, by_person, at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			i.serviceId,
			i.service,
			i.date,
			i.sig,
			JSON.stringify(i.songs),
			JSON.stringify(people),
			people.length,
			cleanNote(i.note),
			i.test ? 1 : 0,
			i.mailOn ? 1 : 0,
			i.by,
			now.toISOString()
		)
		.run();
	if (!r.meta.changes) return null;
	await audit(db, i.by, 'music.send', {
		send: id,
		serviceId: i.serviceId,
		service: i.service,
		recipients: people.length,
		test: i.test
	}).catch(() => {});
	return getMusicSend(db, id);
}

/** "Cancel": only before the pull has started it. */
export async function cancelMusicSend(
	db: D1Database,
	i: { id: string; serviceId: string; service: string; by: string },
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE music_sends SET cancelled_at = ?
			 WHERE id = ? AND service_id = ? AND service = ?
			   AND started_at IS NULL AND done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL`
		)
		.bind(now.toISOString(), i.id, i.serviceId, i.service)
		.run();
	if (!r.meta.changes) return false;
	await audit(db, i.by, 'music.send.cancel', { send: i.id }).catch(() => {});
	return true;
}

export async function pendingMusicSends(db: D1Database): Promise<MusicSend[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM music_sends
			 WHERE done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL ORDER BY at`
		)
		.all<Row>();
	return (results ?? []).map(toSend);
}

/** The pull has begun it: "Cancel" no longer works. False when it was cancelled first. */
export async function startMusicSend(db: D1Database, id: string, now: Date): Promise<boolean> {
	await db
		.prepare(
			`UPDATE music_sends SET started_at = ?
			 WHERE id = ? AND started_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL`
		)
		.bind(now.toISOString(), id)
		.run();
	const row = await getMusicSend(db, id);
	return !!row && !row.cancelledAt && !row.doneAt && !row.stoppedAt;
}

/** Stops a press for good; the leader may press again. */
export async function stopMusicSend(
	db: D1Database,
	id: string,
	reason: StopReason,
	now: Date
): Promise<void> {
	const r = await db
		.prepare(
			`UPDATE music_sends SET stopped_at = ?, stop_reason = ?
			 WHERE id = ? AND done_at IS NULL AND cancelled_at IS NULL AND stopped_at IS NULL`
		)
		.bind(now.toISOString(), reason, id)
		.run();
	if (r.meta.changes)
		await audit(db, 'hub', 'music.send.stop', { send: id, reason }).catch(() => {});
}

export async function finishMusicSend(db: D1Database, id: string, now: Date): Promise<void> {
	await db
		.prepare(`UPDATE music_sends SET done_at = ? WHERE id = ? AND done_at IS NULL`)
		.bind(now.toISOString(), id)
		.run();
}

export interface MusicNotice {
	key: string;
	at: string;
	date: string;
	serviceId: string;
	service: string;
	/** Titles of the songs that went. */
	songs: string[];
	files: number;
}

/**
 * The alert that goes with the email, for exactly the people a press named, once the pull has
 * begun it. Never for a test press. The latest for each service only, until the day has passed.
 */
export async function musicNotices(
	db: D1Database,
	person: string,
	today: string
): Promise<MusicNotice[]> {
	if (!person) return [];
	const { results } = await db
		.prepare(
			`SELECT m.* FROM music_sends m
			 WHERE m.date >= ? AND m.started_at IS NOT NULL AND m.test = 0
			   AND EXISTS (SELECT 1 FROM json_each(m.people) p WHERE lower(p.value) = lower(?))
			 ORDER BY m.started_at`
		)
		.bind(today, person)
		.all<Row>();
	const latest = new Map((results ?? []).map((r) => [`${r.service_id}|${r.service}`, toSend(r)]));
	return [...latest.values()].map((s) => ({
		key: `music-sent:${s.id}`,
		at: s.startedAt!,
		date: s.date,
		serviceId: s.serviceId,
		service: s.service,
		songs: s.songs.filter((x) => x.title).map((x) => x.title),
		files: s.songs.reduce((n, x) => n + x.files.length, 0)
	}));
}
