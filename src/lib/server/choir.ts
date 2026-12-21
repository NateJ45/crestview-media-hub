// The choir list (docs/REFERENCE.md "Choir"). The choir has no rota and no data: this is only who is
// in it, kept by worship leaders, so the choir emails (server/choir-mail.ts) know who to reach.
// This is the ONLY module that writes `choir_members` (migration 0203). One live row per person,
// keyed by a Roster rota name or `guest:<sign-in id>` (a worship person off the Roster): never an
// email address, a phone or any note. Taking someone off archives the row, adding them again
// revives it; nothing is deleted. Every write checks `choir.manage` itself (a worship lead or an
// admin) and writes one audit row that carries only the opaque person key.
import { can, type AnyRole } from '#lib/capabilities.js';
import { isGuestKey } from '#lib/worship-access.js';
import { TOLD, cleanReason } from '#lib/cant-words.js';
import { liveAway } from './away-store.js';
import { covers } from '#lib/away-dates.js';
import { audit, listPeople } from './db.js';
import { guestFirst, worshipGuests } from './event-guests.js';
import { personKeyOf, shortLabel } from './teams-screen.js';
import { withdrawWorshipAsks, worshipAskWords } from './worship-asks.js';

const norm = (s: string) => s.trim().toLowerCase();

export interface ChoirMember {
	/** A Roster rota name, or `guest:<sign-in id>`. Never shown to anyone but through `label`. */
	person: string;
	since: string;
}

export interface ChoirLine {
	/** The opaque key (`personKeyOf`) the page posts. */
	key: string;
	/** First name and last initial; a person off the Roster by first name. */
	label: string;
	since: string;
}

export interface ChoirPick {
	key: string;
	label: string;
}

export type ChoirResult =
	{ ok: true; changed: boolean } | { ok: false; reason: 'forbidden' | 'unknown' | 'stale' };

/** Live members, oldest first. */
export async function listChoir(db: D1Database): Promise<ChoirMember[]> {
	const { results } = await db
		.prepare(
			`SELECT person, since FROM choir_members WHERE archived_at IS NULL ORDER BY since, person`
		)
		.all<ChoirMember>();
	return results ?? [];
}

/** Is this person (a rota name or `guest:<id>`) on the live list? For their own settings page. */
export async function isOnChoir(db: D1Database, person: string): Promise<boolean> {
	const r = await db
		.prepare(`SELECT 1 AS x FROM choir_members WHERE person = ? AND archived_at IS NULL`)
		.bind(person)
		.first();
	return !!r;
}

/** How many are on the list (the weekly and monthly emails and the page header). */
export async function choirCount(db: D1Database): Promise<number> {
	const r = await db
		.prepare(`SELECT COUNT(*) AS n FROM choir_members WHERE archived_at IS NULL`)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

interface Known {
	person: string;
	label: string;
}

/** Everyone who could be on the list: the Roster, and the worship people off it who have signed in. */
async function known(db: D1Database): Promise<Known[]> {
	const people = await listPeople(db);
	const guests = await worshipGuests(db, people);
	const labels = new Map<string, number>();
	const out: Known[] = [];
	const add = (person: string, base: string) => {
		const n = (labels.get(base) ?? 0) + 1;
		labels.set(base, n);
		out.push({ person, label: base });
	};
	for (const p of [...people].sort((a, b) => a.rota.localeCompare(b.rota)))
		add(p.rota, shortLabel(p.rota));
	// Off the Roster: the whole name, for the leaders who manage the list (Nathan, 2026-12-14).
	for (const g of guests) add(g.key, g.full ?? g.name);
	// Two people with the same label get a number, so the picker is never ambiguous.
	const seen = new Map<string, number>();
	return out.map((k) => {
		if ((labels.get(k.label) ?? 0) < 2) return k;
		const nth = (seen.get(k.label) ?? 0) + 1;
		seen.set(k.label, nth);
		return { ...k, label: `${k.label} (${nth})` };
	});
}

async function keyed(salt: string, all: Known[]) {
	return Promise.all(all.map(async (k) => ({ ...k, key: await personKeyOf(salt, k.person) })));
}

/** The list as the page draws it: first name and last initial behind opaque keys. */
export async function choirLines(db: D1Database, salt: string): Promise<ChoirLine[]> {
	const [members, all] = await Promise.all([listChoir(db), known(db)]);
	const keys = await keyed(salt, all);
	const byPerson = new Map(keys.map((k) => [norm(k.person), k]));
	const out: ChoirLine[] = [];
	for (const m of members) {
		const k = byPerson.get(norm(m.person));
		// A person who left the Roster still has their row: shown by a plain word, endable by key.
		out.push({
			key: k?.key ?? (await personKeyOf(salt, m.person)),
			label: k?.label ?? (isGuestKey(m.person) ? guestFirst(null) : 'Someone'),
			since: m.since
		});
	}
	return out;
}

/** Who a leader may add: everyone known who is not already on the list. */
export async function choirPicks(db: D1Database, salt: string): Promise<ChoirPick[]> {
	const [members, all] = await Promise.all([listChoir(db), known(db)]);
	const live = new Set(members.map((m) => norm(m.person)));
	const keys = await keyed(
		salt,
		all.filter((k) => !live.has(norm(k.person)))
	);
	return keys.map((k) => ({ key: k.key, label: k.label }));
}

/** The person behind a key the page posted, or null (not a key we made, or nobody known). */
async function resolve(db: D1Database, salt: string, key: unknown): Promise<string | null> {
	const k = String(key ?? '').trim();
	if (!/^[0-9a-f]{20}$/.test(k)) return null;
	const [members, all] = await Promise.all([listChoir(db), known(db)]);
	const candidates = [...all.map((a) => a.person), ...members.map((m) => m.person)];
	for (const person of candidates) if ((await personKeyOf(salt, person)) === k) return person;
	return null;
}

/** The choir member behind a key the page posted, or null. */
export async function choirMemberOf(
	db: D1Database,
	salt: string,
	key: unknown
): Promise<string | null> {
	const person = await resolve(db, salt, key);
	return person && (await isOnChoir(db, person)) ? person : null;
}

/** Put someone on the list, or bring them back. Idempotent: already on it is `changed: false`. */
export async function addChoirMember(
	db: D1Database,
	i: { roles: readonly AnyRole[]; key: unknown; salt: string; by: string; now?: Date }
): Promise<ChoirResult> {
	if (!can(i.roles, 'choir.manage')) return { ok: false, reason: 'forbidden' };
	const person = await resolve(db, i.salt, i.key);
	if (!person) return { ok: false, reason: 'unknown' };
	return putOnChoir(db, { person, salt: i.salt, by: i.by, now: i.now });
}

/**
 * The list write itself, for a person already resolved (a rota name or `guest:<sign-in id>`): the
 * leader's Add above, and a worship leader's "Bring them in" once the person has signed in
 * (bring-in.ts). The caller has checked `choir.manage`.
 */
export async function putOnChoir(
	db: D1Database,
	i: { person: string; salt: string; by: string; now?: Date }
): Promise<ChoirResult> {
	const person = i.person;
	const now = (i.now ?? new Date()).toISOString();
	const had = await db
		.prepare(`SELECT archived_at FROM choir_members WHERE person = ?`)
		.bind(person)
		.first<{ archived_at: string | null }>();
	if (had && had.archived_at === null) return { ok: true, changed: false };
	const res = had
		? await db
				.prepare(
					`UPDATE choir_members SET archived_at = NULL, updated_at = ?1, updated_by = ?2
					 WHERE person = ?3 AND archived_at IS NOT NULL`
				)
				.bind(now, i.by, person)
				.run()
		: await db
				.prepare(
					`INSERT OR IGNORE INTO choir_members (person, since, updated_at, updated_by)
					 VALUES (?1, ?2, ?3, ?4)`
				)
				.bind(person, now.slice(0, 10), now, i.by)
				.run();
	if (!(res.meta?.changes ?? 0)) return { ok: false, reason: 'stale' };
	await audit(db, i.by, 'choir-add', { person: await personKeyOf(i.salt, person) });
	return { ok: true, changed: true };
}

/** Take someone off the list (archived, never deleted). */
export async function endChoirMember(
	db: D1Database,
	i: { roles: readonly AnyRole[]; key: unknown; salt: string; by: string; now?: Date }
): Promise<ChoirResult> {
	if (!can(i.roles, 'choir.manage')) return { ok: false, reason: 'forbidden' };
	const person = await resolve(db, i.salt, i.key);
	if (!person) return { ok: false, reason: 'unknown' };
	const now = (i.now ?? new Date()).toISOString();
	const res = await db
		.prepare(
			`UPDATE choir_members SET archived_at = ?1, updated_at = ?1, updated_by = ?2
			 WHERE person = ?3 AND archived_at IS NULL`
		)
		.bind(now, i.by, person)
		.run();
	if (!(res.meta?.changes ?? 0)) return { ok: false, reason: 'stale' };
	await audit(db, i.by, 'choir-end', { person: await personKeyOf(i.salt, person) });
	return { ok: true, changed: true };
}

// ---------- "Can you sing?" for one Sunday (migration 0205) ----------

export interface ChoirSundayView {
	date: string;
	/** Leaders: first name and last initial per answer; people with no answer yet are only counted. */
	yes: string[];
	no: string[];
	waiting: number;
	/** Each member's answer, for writing one down for them. The reason is for `choir.manage` only. */
	people: {
		key: string;
		label: string;
		answer: 'yes' | 'no' | '';
		own: boolean;
		recordedBy?: string;
		reason?: string;
		suggested?: string;
	}[];
}

/** A member's own answers by Sunday date (a date with none is absent). */
export async function myChoirAnswers(
	db: D1Database,
	person: string,
	dates: readonly string[]
): Promise<Map<string, 'yes' | 'no'>> {
	const out = new Map<string, 'yes' | 'no'>();
	if (!dates.length) return out;
	const { results } = await db
		.prepare(
			`SELECT date, answer FROM choir_sundays WHERE person = ?1 AND archived_at IS NULL
			 AND date IN (SELECT value FROM json_each(?2))`
		)
		.bind(person, JSON.stringify(dates))
		.all<{ date: string; answer: 'yes' | 'no' }>();
	for (const r of results ?? []) out.set(r.date, r.answer);
	return out;
}

/**
 * A choir member's own answer ('yes', 'no', or null to take it back). Only for someone on the list.
 * A "no" may carry a reason for the worship leaders and somebody who could sing instead (the caller
 * has checked them with `choirCover`). `recordedBy` is a worship leader writing down what the
 * person told them. The audit row says none of it.
 */
export async function setChoirSunday(
	db: D1Database,
	i: {
		person: string;
		date: string;
		answer: 'yes' | 'no' | null;
		now?: Date;
		reason?: string;
		suggested?: string;
		/** The form said the person suggested would be asked, and who by (suggested-asks.ts). */
		told?: boolean;
		recordedBy?: string;
	}
): Promise<boolean> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || !(await isOnChoir(db, i.person))) return false;
	const at = (i.now ?? new Date()).toISOString();
	await db
		.prepare(
			// The same "no" sent twice keeps what came with the first.
			`INSERT INTO choir_sundays
			   (date, person, answer, updated_at, archived_at, reason, suggested, recorded_by, told)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
			 ON CONFLICT (date, person) DO UPDATE SET
			   reason = CASE WHEN ?3 = 'no' AND ?5 IS NULL
			     THEN COALESCE(?6, CASE WHEN answer = 'no' AND archived_at IS NULL THEN reason END) END,
			   suggested = CASE WHEN ?3 = 'no' AND ?5 IS NULL
			     THEN COALESCE(?7, CASE WHEN answer = 'no' AND archived_at IS NULL THEN suggested END) END,
			   told = CASE WHEN ?3 = 'no' AND ?5 IS NULL
			     THEN COALESCE(?9, CASE WHEN answer = 'no' AND archived_at IS NULL THEN told END) END,
			   replaced = CASE WHEN ?8 IS NULL OR archived_at IS NOT NULL THEN NULL
			     WHEN recorded_by IS NOT NULL THEN replaced
			     ELSE json_object('answer', answer, 'at', updated_at, 'reason', reason,
			       'suggested', suggested, 'told', told) END,
			   recorded_by = ?8, answer = ?3, updated_at = ?4, archived_at = ?5`
		)
		.bind(
			i.date,
			i.person,
			i.answer ?? 'no',
			at,
			i.answer ? null : at,
			(i.answer === 'no' && cleanReason(i.reason)) || null,
			(i.answer === 'no' && i.suggested) || null,
			(i.answer && i.recordedBy) || null,
			i.answer === 'no' && i.told ? TOLD : null
		)
		.run();
	// They can sing after all: nobody else is needed in their place.
	if (i.answer !== 'no') await withdrawWorshipAsks(db, 'choir', i.date, i.person, i.now);
	await audit(db, i.recordedBy ?? i.person, 'choir-sunday', {
		date: i.date,
		...(i.recordedBy ? { recorded: true } : {})
	});
	return true;
}

export interface ChoirAnswer {
	answer: 'yes' | 'no';
	recordedBy: string | null;
}

/** A member's live answer for a Sunday, or null. */
export async function choirAnswer(
	db: D1Database,
	person: string,
	date: string
): Promise<ChoirAnswer | null> {
	return await db
		.prepare(
			`SELECT answer, recorded_by AS recordedBy FROM choir_sundays
			 WHERE date = ?1 AND person = ?2 AND archived_at IS NULL`
		)
		.bind(date, person)
		.first<ChoirAnswer>();
}

/**
 * Undo of an answer a leader wrote down: what the person had said before comes back as it was, or
 * nothing. False when there is none to undo (the person has answered themselves since).
 */
export async function unrecordChoir(
	db: D1Database,
	i: { person: string; date: string; by: string; now?: Date }
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE choir_sundays SET
			   archived_at = CASE WHEN replaced IS NULL THEN ?3 END,
			   answer = COALESCE(json_extract(replaced, '$.answer'), answer),
			   updated_at = COALESCE(json_extract(replaced, '$.at'), ?3),
			   reason = json_extract(replaced, '$.reason'),
			   suggested = json_extract(replaced, '$.suggested'),
			   told = json_extract(replaced, '$.told'),
			   recorded_by = NULL, replaced = NULL
			 WHERE date = ?1 AND person = ?2 AND archived_at IS NULL AND recorded_by IS NOT NULL`
		)
		.bind(i.date, i.person, (i.now ?? new Date()).toISOString())
		.run();
	if (!r.meta.changes) return false;
	await audit(db, i.by, 'choir-sunday', { date: i.date, recorded: true, undone: true });
	return true;
}

/** Who said they will sing on each of these dates (serving-then.ts). */
export async function choirYes(
	db: D1Database,
	from: string,
	to: string
): Promise<{ date: string; person: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT date, person FROM choir_sundays
			 WHERE answer = 'yes' AND archived_at IS NULL AND date >= ? AND date <= ?
			   AND person IN (SELECT person FROM choir_members WHERE archived_at IS NULL)`
		)
		.bind(from, to)
		.all<{ date: string; person: string }>();
	return results ?? [];
}

/** Who on the list could sing that Sunday instead: not away, and with no answer of their own yet. */
export async function choirCover(
	db: D1Database,
	date: string,
	except: string
): Promise<{ person: string; first: string; label: string }[]> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
	const [members, all, away, answered] = await Promise.all([
		listChoir(db),
		known(db),
		liveAway(db, { from: date, to: date }),
		db
			.prepare(`SELECT person FROM choir_sundays WHERE date = ? AND archived_at IS NULL`)
			.bind(date)
			.all<{ person: string }>()
	]);
	const out = new Set([
		norm(except),
		...away.filter((a) => covers(a, date)).map((a) => norm(a.person)),
		...(answered.results ?? []).map((r) => norm(r.person))
	]);
	return members
		.filter((m) => !out.has(norm(m.person)))
		.flatMap((m) => all.find((k) => norm(k.person) === norm(m.person)) ?? [])
		.map((k) => ({ person: k.person, first: k.label.split(/\s+/)[0], label: k.label }))
		.sort((a, b) => a.label.localeCompare(b.label));
}

/** Choir suggestions still worth asking about (as `coverWishes` for the band). */
export async function choirWishes(
	db: D1Database,
	i: { today: string; after: string; before: string }
): Promise<{ date: string; person: string; suggested: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT date, person, suggested FROM choir_sundays
			 WHERE suggested IS NOT NULL AND told = ${TOLD} AND answer = 'no' AND archived_at IS NULL
			   AND person IN (SELECT person FROM choir_members WHERE archived_at IS NULL)
			   AND date >= ?1 AND updated_at >= ?2 AND updated_at <= ?3 ORDER BY date, person`
		)
		.bind(i.today, i.after, i.before)
		.all<{ date: string; person: string; suggested: string }>();
	return results ?? [];
}

/** The leaders' view: who said yes or no for each Sunday, by first name and last initial. */
export async function choirSundays(
	db: D1Database,
	dates: readonly string[],
	salt = '',
	/** Who is looking (`personKey`). */
	viewer = ''
): Promise<ChoirSundayView[]> {
	if (!dates.length) return [];
	const [members, all, asked, answers] = await Promise.all([
		listChoir(db),
		known(db),
		worshipAskWords(db, 'choir', dates),
		db
			.prepare(
				`SELECT date, person, answer, reason, suggested, recorded_by AS by
				 FROM choir_sundays WHERE archived_at IS NULL AND date IN (SELECT value FROM json_each(?1))`
			)
			.bind(JSON.stringify(dates))
			.all<{
				date: string;
				person: string;
				answer: 'yes' | 'no';
				reason: string | null;
				suggested: string | null;
				by: string | null;
			}>()
	]);
	const keys = new Map(
		await Promise.all(
			members.map(async (m) => [m.person, await personKeyOf(salt, m.person)] as const)
		)
	);
	const live = new Set(members.map((m) => norm(m.person)));
	const label = (p: string) =>
		all.find((k) => norm(k.person) === norm(p))?.label ??
		(isGuestKey(p) ? guestFirst(null) : 'Someone');
	return dates.map((date) => {
		const rows = (answers.results ?? []).filter((a) => a.date === date && live.has(norm(a.person)));
		const names = (w: 'yes' | 'no') =>
			rows
				.filter((a) => a.answer === w)
				.map((a) => label(a.person))
				.sort();
		const people = members
			.map((m) => {
				const a = rows.find((r) => norm(r.person) === norm(m.person));
				return {
					key: keys.get(m.person)!,
					label: label(m.person),
					answer: a?.answer ?? ('' as const),
					own: norm(m.person) === norm(viewer),
					...(a?.by ? { recordedBy: label(a.by).split(/\s+/)[0] } : {}),
					...(a?.reason ? { reason: a.reason } : {}),
					...(a?.suggested
						? { suggested: `${label(a.suggested)} (${asked(date, '', a.suggested)})` }
						: {})
				};
			})
			.sort((a, b) => a.label.localeCompare(b.label));
		return {
			date,
			yes: names('yes'),
			no: names('no'),
			waiting: members.length - rows.length,
			people
		};
	});
}
