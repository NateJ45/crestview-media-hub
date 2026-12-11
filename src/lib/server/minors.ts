// Under-18 records over D1 (table `minors`, migration 0055; who is in a library picture,
// `media_people`, 0056). docs/REFERENCE.md "Under 18s". The rules themselves are in #lib/minors.ts.
//
// These helpers do not check who is asking: every load and action calls requireCan first
// (`minors.read` to see a record, `minors.manage` to change one). Guardian details leave this
// module only through `getMinor`; every other function returns names, months and yes/no.
// Nothing here writes to the Sheet or sends anything. Nothing is deleted. The audit rows
// never carry a guardian's details.
import {
	CONSENT_SCOPES,
	contactLocked,
	GUARDIAN_LIMITS,
	isUnder18,
	minorKey,
	monthWords,
	namesAny,
	namesOf,
	supervisionFlags,
	validTurns18,
	type Answer,
	type ConsentScope,
	type SupervisionFlag,
	type Turns18
} from '#lib/minors.js';
import { checkPhone, oneLine } from '#lib/profiles.js';
import { dayDate } from '#lib/team.js';
import { parseCoordinators } from './access.js';
import { crewsBetween } from './events.js';
import { linkedChildNames } from './guardians.js';
import { addDays, audit, getMeta, listPeople, servicesInRange, todayIso } from './db.js';

/** How far ahead the supervision prompts look. */
const SUPERVISION_WEEKS = 8;

export interface Guardian {
	name: string;
	relationship: string;
	phone: string;
	email: string;
	/** Wants a copy of important notices: a stored preference, nothing is sent. */
	copy: boolean;
}

export interface Stamped {
	value: Answer;
	by: string;
	at: string | null;
}

export interface Minor {
	person: string;
	turns18: Turns18;
	consent: Record<ConsentScope, Stamped>;
	/** The guardian agreed to the person sharing their own email and phone with the team. */
	sharing: Stamped;
	markedBy: string;
	markedAt: string;
}

export interface MinorRecord extends Minor {
	guardian: (Guardian & { by: string; at: string | null }) | null;
}

interface Row {
	id: string;
	person: string;
	turns18: string;
	guardian_name: string;
	guardian_relationship: string;
	guardian_phone: string;
	guardian_email: string;
	guardian_copy: number;
	guardian_by: string;
	guardian_at: string | null;
	consent_team: number | null;
	consent_team_by: string;
	consent_team_at: string | null;
	consent_website: number | null;
	consent_website_by: string;
	consent_website_at: string | null;
	consent_social: number | null;
	consent_social_by: string;
	consent_social_at: string | null;
	sharing_agreed: number | null;
	sharing_by: string;
	sharing_at: string | null;
	created_by: string;
	created_at: string;
	ended_at: string | null;
	ended_reason: string | null;
}

const answer = (v: number | null): Answer => (v === null ? null : v === 1);

function toMinor(r: Row): Minor {
	const stamp = (scope: ConsentScope): Stamped => ({
		value: answer(r[`consent_${scope}`]),
		by: r[`consent_${scope}_by`],
		at: r[`consent_${scope}_at`]
	});
	return {
		person: r.person,
		turns18: r.turns18,
		consent: { team: stamp('team'), website: stamp('website'), social: stamp('social') },
		sharing: { value: answer(r.sharing_agreed), by: r.sharing_by, at: r.sharing_at },
		markedBy: r.created_by,
		markedAt: r.created_at
	};
}

/** A guardian counts as recorded once there is a name and a way to reach them. */
const hasGuardian = (r: Row) => !!r.guardian_name && !!(r.guardian_phone || r.guardian_email);

async function liveRows(db: D1Database, today: string): Promise<Row[]> {
	const { results } = await db
		.prepare(`SELECT * FROM minors WHERE ended_at IS NULL ORDER BY person`)
		.all<Row>();
	// Derived from the date, so nothing depends on the sweep having run.
	return results.filter((r) => isUnder18(r.turns18, today));
}

async function liveRow(db: D1Database, person: string, today: string): Promise<Row | null> {
	const r = await db
		.prepare(`SELECT * FROM minors WHERE person = ? AND ended_at IS NULL`)
		.bind(person.trim())
		.first<Row>();
	return r && isUnder18(r.turns18, today) ? r : null;
}

export interface MinorSummary extends Minor {
	/** Is a guardian contact on file? Never what it is. */
	guardianOnFile: boolean;
}

/** Everyone under 18 today, keyed by `minorKey(rota name)`. No guardian details. */
export async function minorsNow(
	db: D1Database,
	today = todayIso()
): Promise<Map<string, MinorSummary>> {
	return new Map(
		(await liveRows(db, today)).map((r) => [
			minorKey(r.person),
			{ ...toMinor(r), guardianOnFile: hasGuardian(r) }
		])
	);
}

/**
 * Everyone the CHAT gates treat as under 18: the people under 18 today (`minorsNow`) plus every
 * person with a LIVE guardian link, even with no `minors` record yet (docs/REFERENCE.md "Linked
 * children"). The one place that says so: team chat, direct messages, `roomMayBeRead`, the AI
 * helpers and pictures all ask this or `isMinorNow`, never a list of their own. A link with no
 * record is a bare entry (consent unanswered, no detail). An ended link drops out at once.
 */
export async function chatMinorsNow(
	db: D1Database,
	today = todayIso()
): Promise<Map<string, MinorSummary>> {
	const map = await minorsNow(db, today);
	for (const child of await linkedChildNames(db)) {
		const key = minorKey(child);
		if (map.has(key)) continue;
		const none = (): Stamped => ({ value: null, by: '', at: null });
		map.set(key, {
			person: child,
			turns18: '',
			consent: { team: none(), website: none(), social: none() },
			sharing: none(),
			markedBy: '',
			markedAt: '',
			guardianOnFile: false
		});
	}
	return map;
}

/** One person's record WITH the guardian's details: `minors.read` pages only. */
export async function getMinor(
	db: D1Database,
	person: string,
	today = todayIso()
): Promise<MinorRecord | null> {
	const r = await liveRow(db, person, today);
	if (!r) return null;
	const any = r.guardian_name || r.guardian_relationship || r.guardian_phone || r.guardian_email;
	return {
		...toMinor(r),
		guardian: any
			? {
					name: r.guardian_name,
					relationship: r.guardian_relationship,
					phone: r.guardian_phone,
					email: r.guardian_email,
					copy: !!r.guardian_copy,
					by: r.guardian_by,
					at: r.guardian_at
				}
			: null
	};
}

/** What an under-18 sees about themselves: consent and yes/no, never the guardian. */
export interface OwnMinorView {
	turns18: Turns18;
	guardianOnFile: boolean;
	consent: Record<ConsentScope, Answer>;
	sharingLocked: boolean;
	coordinators: string[];
}

export async function ownMinorView(
	db: D1Database,
	person: string,
	today = todayIso()
): Promise<OwnMinorView | null> {
	const r = await liveRow(db, person, today);
	if (!r) return null;
	const [meta, people] = await Promise.all([getMeta(db), listPeople(db)]);
	const m = toMinor(r);
	return {
		turns18: m.turns18,
		guardianOnFile: hasGuardian(r),
		consent: {
			team: m.consent.team.value,
			website: m.consent.website.value,
			social: m.consent.social.value
		},
		sharingLocked: contactLocked({ sharing: m.sharing.value }),
		coordinators: parseCoordinators(meta?.setup?.coordinators).map(
			(c) =>
				people.find((p) => minorKey(p.rota) === c)?.rota ?? c.replace(/^./, (x) => x.toUpperCase())
		)
	};
}

/** May this person's contact details be shared just now? False only for a locked under-18. */
export async function sharingIsLocked(
	db: D1Database,
	person: string,
	today = todayIso()
): Promise<boolean> {
	const r = await liveRow(db, person, today);
	return !!r && r.sharing_agreed !== 1;
}

/** Under-18s with no usable guardian contact, for the "Needs you" row (`minors.read`). */
export async function withoutGuardian(db: D1Database, today = todayIso()): Promise<string[]> {
	return [...(await minorsNow(db, today)).values()]
		.filter((m) => !m.guardianOnFile)
		.map((m) => m.person);
}

// ---------- changes (minors.manage) ----------

export type MinorOutcome = { ok: true; message: string } | { ok: false; message: string };
const no = (message: string): MinorOutcome => ({ ok: false, message });

/** The switches go off with the lock, so a later agreement never silently turns them back on. */
const switchesOff = (db: D1Database, person: string) =>
	db
		.prepare(
			`UPDATE profiles SET show_email = 0, show_phone = 0 WHERE lower(trim(person)) = lower(?)`
		)
		.bind(person.trim());

/** Mark someone on the Roster as under 18, or change the month. */
export async function markMinor(
	db: D1Database,
	person: string,
	turns18: unknown,
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	const today = todayIso(now);
	// The hub knows people by rota name; two that differ only by case cannot be told apart.
	const same = (await listPeople(db)).filter((p) => minorKey(p.rota) === minorKey(person));
	if (!same.length) return no('Nobody on the Roster has that name.');
	if (same.length > 1)
		return no('Two people on the Roster have that name. Give them different rota names first.');
	if (!validTurns18(turns18, today)) return no('Pick the month they turn 18: this month or later.');
	const rota = same[0].rota;
	const at = now.toISOString();
	await sweepAdults(db, now);
	if (await liveRow(db, rota, today)) {
		await db
			.prepare(
				`UPDATE minors SET turns18 = ?, updated_by = ?, updated_at = ?
				 WHERE person = ? AND ended_at IS NULL`
			)
			.bind(turns18, by, at, rota)
			.run();
		await audit(db, by, 'minor.month', { person: rota });
		return { ok: true, message: `Saved. ${rota} turns 18 in ${monthWords(turns18)}.` };
	}
	await db.batch([
		db
			.prepare(
				`INSERT INTO minors (id, person, turns18, created_by, created_at, updated_by, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(crypto.randomUUID(), rota, turns18, by, at, by, at),
		switchesOff(db, rota)
	]);
	await audit(db, by, 'minor.mark', { person: rota });
	return {
		ok: true,
		message: `${rota} is marked under 18. Their contact sharing is off and locked.`
	};
}

export async function saveGuardian(
	db: D1Database,
	person: string,
	input: { name: unknown; relationship: unknown; phone: unknown; email: unknown; copy: boolean },
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	if (!(await liveRow(db, person, todayIso(now)))) return no('Mark them as under 18 first.');
	const name = oneLine(input.name);
	const relationship = oneLine(input.relationship);
	const email = oneLine(input.email);
	const phone = checkPhone(input.phone);
	if (!phone.ok) return no(phone.message);
	if (name.length > GUARDIAN_LIMITS.name || relationship.length > GUARDIAN_LIMITS.relationship)
		return no('The name or the relationship is too long.');
	if (email && (email.length > GUARDIAN_LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
		return no('That email address does not look right.');
	const any = name || relationship || email || phone.value;
	if (any && !name) return no("Add the guardian's name.");
	if (any && !phone.value && !email) return no('Add a phone number or an email address.');
	const at = now.toISOString();
	await db
		.prepare(
			`UPDATE minors SET guardian_name = ?, guardian_relationship = ?, guardian_phone = ?,
			 guardian_email = ?, guardian_copy = ?, guardian_by = ?, guardian_at = ?, updated_by = ?,
			 updated_at = ? WHERE person = ? AND ended_at IS NULL`
		)
		.bind(
			name,
			relationship,
			phone.value,
			email,
			input.copy && !!any,
			by,
			at,
			by,
			at,
			person.trim()
		)
		.run();
	await audit(db, by, 'minor.guardian', { person: person.trim() });
	return { ok: true, message: any ? 'Guardian contact saved.' : 'Guardian contact cleared.' };
}

const readAnswer = (v: unknown): Answer => (v === 'yes' ? true : v === 'no' ? false : null);

/** Photo consent by use, and the guardian's agreement to contact sharing. */
export async function saveConsent(
	db: D1Database,
	person: string,
	input: Record<ConsentScope | 'sharing', unknown>,
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	const r = await liveRow(db, person, todayIso(now));
	if (!r) return no('Mark them as under 18 first.');
	const at = now.toISOString();
	const fields = [
		...CONSENT_SCOPES.map((s) => ({
			key: s,
			col: `consent_${s}`,
			stamp: `consent_${s}`,
			was: r[`consent_${s}`]
		})),
		{ key: 'sharing' as const, col: 'sharing_agreed', stamp: 'sharing', was: r.sharing_agreed }
	];
	const statements: D1PreparedStatement[] = [];
	const changed: Record<string, Answer> = {};
	for (const f of fields) {
		const next = readAnswer(input[f.key]);
		if (next === answer(f.was)) continue;
		changed[f.key] = next;
		// Column names come from the fixed list above, never from the form.
		statements.push(
			db
				.prepare(
					`UPDATE minors SET ${f.col} = ?, ${f.stamp}_by = ?, ${f.stamp}_at = ?, updated_by = ?,
					 updated_at = ? WHERE id = ?`
				)
				.bind(next === null ? null : Number(next), by, at, by, at, r.id)
		);
	}
	if (!statements.length) return { ok: true, message: 'Nothing changed.' };
	if ('sharing' in changed && changed.sharing !== true) statements.push(switchesOff(db, r.person));
	await db.batch(statements);
	await audit(db, by, 'minor.consent', { person: r.person, changed });
	return { ok: true, message: 'Consent saved.' };
}

/** "Marked by mistake": the row is kept, ended. Pictures are no longer held for them. */
export async function removeMark(
	db: D1Database,
	person: string,
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	const r = await db
		.prepare(
			`UPDATE minors SET ended_at = ?, ended_by = ?, ended_reason = 'removed'
			 WHERE person = ? AND ended_at IS NULL`
		)
		.bind(now.toISOString(), by, person.trim())
		.run();
	if (!r.meta.changes) return no('There is no under-18 marker to take off.');
	await audit(db, by, 'minor.remove', { person: person.trim() });
	return { ok: true, message: 'The marker is off. The record is kept in the archive.' };
}

/**
 * End the markers of everyone who turned 18 before this month: the record, guardian contact
 * included, stays as an archive. Called by the 5-minute pull (verified) and before a mark.
 */
export async function sweepAdults(db: D1Database, now = new Date()): Promise<number> {
	const month = todayIso(now).slice(0, 7);
	const { results } = await db
		.prepare(`SELECT id, person FROM minors WHERE ended_at IS NULL AND turns18 < ?`)
		.bind(month)
		.all<{ id: string; person: string }>();
	for (const r of results) {
		const done = await db
			.prepare(
				`UPDATE minors SET ended_at = ?, ended_by = 'Hub', ended_reason = 'turned18'
				 WHERE id = ? AND ended_at IS NULL`
			)
			.bind(now.toISOString(), r.id)
			.run();
		if (done.meta.changes) await audit(db, 'Hub', 'minor.turned18', { person: r.person });
	}
	return results.length;
}

/**
 * Rota names whose under-18 marker has run out (their month has passed) and who have no marker
 * that still holds. Names only, derived from the date so it never waits on the sweep. For the
 * linked-children row (guardians.ts): a calm question, never an action.
 */
export async function turnedAdults(db: D1Database, now = new Date()): Promise<Set<string>> {
	const month = todayIso(now).slice(0, 7);
	const { results } = await db
		.prepare(
			`SELECT DISTINCT person FROM minors WHERE turns18 < ?1
			 AND person NOT IN (SELECT person FROM minors WHERE ended_at IS NULL AND turns18 >= ?1)`
		)
		.bind(month)
		.all<{ person: string }>();
	return new Set(results.map((r) => r.person));
}

/** The same, for the pull: never throws. */
export async function maybeSweepAdults(db: D1Database): Promise<void> {
	try {
		await sweepAdults(db);
	} catch (e) {
		console.error('under-18 sweep failed', e);
	}
}

// ---------- supervision ----------

/**
 * The prompts for the coming weeks (`minors.read` only). A person counts as under 18 on a day
 * if their marker covers that day's month.
 */
export async function supervisionFor(
	db: D1Database,
	today = todayIso()
): Promise<SupervisionFlag[]> {
	const minors = await minorsNow(db, today);
	if (!minors.size) return [];
	const to = addDays(today, SUPERVISION_WEEKS * 7);
	const [services, events, plans] = await Promise.all([
		servicesInRange(db, today, to),
		crewsBetween(db, today, to),
		db
			.prepare(
				`SELECT date, person, buddy FROM shadow_plans
				 WHERE ended_at IS NULL AND buddy <> '' AND date >= ? ORDER BY date`
			)
			.bind(today)
			.all<{ date: string; person: string; buddy: string }>()
	]);
	return supervisionFlags({
		isMinor: (name, date) => {
			const m = minors.get(minorKey(name));
			return !!m && isUnder18(m.turns18, date);
		},
		services,
		plans: plans.results,
		events,
		day: dayDate
	});
}

// ---------- pictures ----------

export interface MediaPerson {
	person: string;
	/** Under 18 when the picture was added (their latest marker covers that month). */
	minorThen: boolean;
	minorNow: boolean;
	website: Answer;
	social: Answer;
	/** Said by a coordinator once they were 18: they agreed themselves. */
	adultOk: boolean;
}

/** Why a picture may not go on a public page, beyond its photo release. */
export interface MediaHold {
	person: string;
	why: 'consent' | 'named';
}

interface LinkRow {
	media_id: string;
	person: string;
	adult_ok_at: string | null;
}

interface MediaWords {
	id: string;
	createdAt: string;
	alt: string;
	caption: string;
	credit: string;
}

/** The latest marker of each person, leaving out the ones made by mistake. */
async function latestMarkers(db: D1Database): Promise<Map<string, Row>> {
	const { results } = await db
		.prepare(
			`SELECT * FROM minors WHERE ended_reason IS NULL OR ended_reason <> 'removed'
			 ORDER BY created_at, rowid`
		)
		.all<Row>();
	return new Map(results.map((r) => [minorKey(r.person), r]));
}

async function links(db: D1Database, mediaId?: string): Promise<LinkRow[]> {
	const where = mediaId ? ` AND media_id = ?` : '';
	const q = db.prepare(
		`SELECT media_id, person, adult_ok_at FROM media_people WHERE removed_at IS NULL${where}
		 ORDER BY person`
	);
	return (await (mediaId ? q.bind(mediaId) : q).all<LinkRow>()).results;
}

/** Every name each of these people goes by (rota, full, display). */
async function namesByPerson(db: D1Database): Promise<(rota: string) => string[]> {
	const [people, profiles] = await Promise.all([
		listPeople(db),
		db
			.prepare(`SELECT person, display_name FROM profiles WHERE display_name <> ''`)
			.all<{ person: string; display_name: string }>()
	]);
	return (rota) =>
		namesOf(
			rota,
			people.find((p) => minorKey(p.rota) === minorKey(rota))?.full ?? '',
			profiles.results.find((p) => minorKey(p.person) === minorKey(rota))?.display_name ?? ''
		);
}

const wordsOf = (m: { alt: string; caption: string; credit: string }) =>
	[m.alt, m.caption, m.credit].join('\n');

/**
 * The holds on these pictures, by id. A linked person who was under 18 when the picture was
 * added holds it unless their website consent is yes or (grown up since) they agreed
 * themselves; and a picture whose words name such a person is held whatever the consent says.
 * Pictures with no links are never held, so this costs one query when nobody is linked.
 * `scope` 'social' asks the social media consent instead (the social desk's safe-to-post check).
 */
export async function mediaHolds(
	db: D1Database,
	media: readonly MediaWords[],
	scope: 'website' | 'social' = 'website'
): Promise<Map<string, MediaHold[]>> {
	const out = new Map<string, MediaHold[]>();
	const rows = await links(db, media.length === 1 ? media[0].id : undefined);
	if (!rows.length) return out;
	const [markers, names] = await Promise.all([latestMarkers(db), namesByPerson(db)]);
	for (const m of media) {
		for (const link of rows.filter((l) => l.media_id === m.id)) {
			const marker = markers.get(minorKey(link.person));
			if (!marker || m.createdAt.slice(0, 7) > marker.turns18) continue;
			const holds = out.get(m.id) ?? [];
			const consent = scope === 'social' ? marker.consent_social : marker.consent_website;
			if (consent !== 1 && !link.adult_ok_at) holds.push({ person: link.person, why: 'consent' });
			if (namesAny(wordsOf(m), names(link.person), true))
				holds.push({ person: link.person, why: 'named' });
			if (holds.length) out.set(m.id, holds);
		}
	}
	return out;
}

/** Who is linked to one picture, with what coordinators need to know (`minors.read`). */
export async function mediaPeople(
	db: D1Database,
	media: { id: string; createdAt: string },
	today = todayIso()
): Promise<MediaPerson[]> {
	const [rows, markers] = await Promise.all([links(db, media.id), latestMarkers(db)]);
	return rows.map((l) => {
		const r = markers.get(minorKey(l.person));
		const minorThen = !!r && media.createdAt.slice(0, 7) <= r.turns18;
		return {
			person: l.person,
			minorThen,
			minorNow: !!r && !r.ended_at && isUnder18(r.turns18, today),
			website: minorThen ? answer(r!.consent_website) : null,
			social: minorThen ? answer(r!.consent_social) : null,
			adultOk: !!l.adult_ok_at
		};
	});
}

export async function linkPerson(
	db: D1Database,
	mediaId: string,
	person: string,
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	const found = (await listPeople(db)).find((p) => minorKey(p.rota) === minorKey(person));
	if (!found) return no('Pick someone from the Roster.');
	const there = await db.prepare(`SELECT 1 FROM media WHERE id = ?`).bind(mediaId).first();
	if (!there) return no('That picture is not in the library.');
	const r = await db
		.prepare(
			`INSERT INTO media_people (media_id, person, added_by, added_at) VALUES (?, ?, ?, ?)
			 ON CONFLICT DO NOTHING`
		)
		.bind(mediaId, found.rota, by, now.toISOString())
		.run();
	if (r.meta.changes)
		await audit(db, by, 'media.person.add', { media: mediaId, person: found.rota });
	return { ok: true, message: `${found.rota} is noted as being in it.` };
}

export async function unlinkPerson(
	db: D1Database,
	mediaId: string,
	person: string,
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	const r = await db
		.prepare(
			`UPDATE media_people SET removed_by = ?, removed_at = ?
			 WHERE media_id = ? AND person = ? AND removed_at IS NULL`
		)
		.bind(by, now.toISOString(), mediaId, person.trim())
		.run();
	if (!r.meta.changes) return no('They are not on this picture.');
	await audit(db, by, 'media.person.remove', { media: mediaId, person: person.trim() });
	return { ok: true, message: `${person.trim()} is taken off this picture.` };
}

/** For a picture from when they were under 18: now grown up, they agreed themselves. */
export async function adultAgreed(
	db: D1Database,
	mediaId: string,
	person: string,
	by: string,
	now = new Date()
): Promise<MinorOutcome> {
	if (await liveRow(db, person, todayIso(now)))
		return no('They are still under 18: record consent on their page instead.');
	const r = await db
		.prepare(
			`UPDATE media_people SET adult_ok_by = ?, adult_ok_at = ?
			 WHERE media_id = ? AND person = ? AND removed_at IS NULL`
		)
		.bind(by, now.toISOString(), mediaId, person.trim())
		.run();
	if (!r.meta.changes) return no('They are not on this picture.');
	await audit(db, by, 'media.person.adultOk', { media: mediaId, person: person.trim() });
	return { ok: true, message: 'Recorded.' };
}

/**
 * Would these words name someone they must not? Someone linked to the picture is matched in any
 * case; anyone else currently under 18 only when written as a name.
 */
/**
 * The naming check for someone who may not know who is under 18 (no `minors.read`): any
 * person on the Roster named in the words refuses, so the answer is the same for an adult and
 * an under-18 and says nothing about either. Leaders get `wordsNameMinor` instead.
 */
export async function wordsNameAnyone(
	db: D1Database,
	mediaId: string | null,
	words: { alt: string; caption: string; credit: string },
	today = todayIso()
): Promise<boolean> {
	const [people, names] = await Promise.all([listPeople(db), namesByPerson(db)]);
	const text = wordsOf(words);
	if (people.some((p) => namesAny(text, names(p.rota)))) return true;
	return wordsNameMinor(db, mediaId, words, today);
}

export async function wordsNameMinor(
	db: D1Database,
	mediaId: string | null,
	words: { alt: string; caption: string; credit: string },
	today = todayIso()
): Promise<boolean> {
	const [minors, rows] = await Promise.all([
		minorsNow(db, today),
		mediaId ? links(db, mediaId) : Promise.resolve([] as LinkRow[])
	]);
	if (!minors.size && !rows.length) return false;
	const [names, markers] = await Promise.all([namesByPerson(db), latestMarkers(db)]);
	const text = wordsOf(words);
	if (rows.some((l) => markers.has(minorKey(l.person)) && namesAny(text, names(l.person), true)))
		return true;
	return [...minors.values()].some((m) => namesAny(text, names(m.person)));
}

/**
 * Is this person under 18 today? A yes/no for the one place that has to keep young people out
 * (team chat while the hub setting chatMinors is off): never any detail, never shown to a person.
 */
export async function isMinorNow(
	db: D1Database,
	person: string,
	today = todayIso()
): Promise<boolean> {
	if (!person.trim()) return false;
	// The record and the linked children are independent reads: one round, not two.
	const [row, linked] = await Promise.all([liveRow(db, person, today), linkedChildNames(db)]);
	if (row !== null) return true;
	// A live guardian link counts as under 18 for chat even with no record yet (chatMinorsNow).
	return linked.some((c) => minorKey(c) === minorKey(person));
}
