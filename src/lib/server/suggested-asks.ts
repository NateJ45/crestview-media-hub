// "I can't make it, but Casey could": the one message that asks the person suggested, on the AV rota,
// in the band and in the choir (docs/REFERENCE.md "Asking the person suggested"). It is a question,
// never a placement: they are only on once they say yes or a leader puts them on.
//
// AV asks ARE the hub's own cover asks (`slot_requests`, requests.ts) with `suggested_by` set. A band
// place or a choir Sunday has no such ask, so the smallest one that fits is in worship-asks.ts. Both
// send the same email, through the one sender, to the same Yes and No page (/go/ask).
// Asks go from the 5-minute pull only, when the "can't" is old enough to have been undone, and
// everything is checked again then: the place is still open, they can do it, are not away, are not
// serving at that time, and may be emailed. The reason somebody gave is never in here.
import { SLOT_INFO } from '#lib/admin-info.js';
import { SERVICE_KIND_LABELS, parseServiceKey } from '#lib/band.js';
import {
	TOLD,
	followUpWords,
	notAskedWords,
	saidSo,
	sayAll,
	willAskWords
} from '#lib/cant-words.js';
import { serviceName } from '#lib/catalog.js';
import { mayAskNow } from '#lib/cover-cascade.js';
import type { EmailSetting } from '#lib/email-settings.js';
import { churchTime } from '#lib/push-rules.js';
import { NOT_NEEDED, type Service, type SlotKey } from '#lib/rota-types.js';
import { splitNote } from '#lib/service-change.js';
import { rowState, specialOver } from '#lib/service-day.js';
import { isSlotKey, slotTeam } from '#lib/slots.js';
import { longDate, serviceTime, withAmPm, type ServiceName } from '#lib/team.js';
import { askableFor } from './admin-data.js';
import { signAskToken } from './ask-link.js';
import { coverWishes, declineStands, setBandConfirm } from './band-member.js';
import { bandFirst, guestNames } from './band-names.js';
import { bandOn, listBandServices, listPositions, setBandSlot } from './band-rota.js';
import { choirAnswer, choirWishes, isOnChoir, setChoirSunday } from './choir.js';
import { getMeta, getService, servicesInRange, todayIso } from './db.js';
import { fineprint, monthDay } from './email-kit.js';
import { getHubSettings } from './hub-settings.js';
import { suggestedAskBlocks } from './member-blocks.js';
import {
	FROM_NAME,
	WORSHIP_FROM_NAME,
	canEmail,
	kindOn,
	sendToMember,
	startRun,
	type MemberMailEnv,
	type Run
} from './member-mail.js';
import { CLOSED_WORDS, GONE_WORDS, askToCover, expireRequests } from './requests.js';
import { avPlace, bandPlace, choirPlaces, isServing, servingThen } from './serving-then.js';
import { memberEmail } from './sunday-mail.js';
import { bandCould, choirCould } from './worship-could.js';
import {
	addWorshipAsk,
	expireWorshipAsks,
	moveWorshipAsk,
	openWorshipAsks,
	wasAsked,
	worshipAsk,
	type WorshipAskRow
} from './worship-asks.js';

export type AskKind = 'av' | 'band' | 'choir';
export type AskEnv = MemberMailEnv & { MAIL_COVER?: string; BAND_EMAILS?: string };

type AskControl = 'av-cover' | 'band-cover' | 'choir-cover';

const EMAIL: Record<
	AskKind,
	{ kind: AskControl; setting: EmailSetting; label: string; why: string }
> = {
	av: {
		kind: 'av-cover',
		setting: 'rota',
		label: 'Cover',
		why: 'You get this because you can do this job and someone suggested you.'
	},
	band: {
		kind: 'band-cover',
		setting: 'band',
		label: 'Worship band',
		why: 'You get this because you play this on the worship band and someone suggested you.'
	},
	choir: {
		kind: 'choir-cover',
		setting: 'choir',
		label: 'Choir',
		why: 'You get this because you are on the choir list and someone suggested you.'
	}
};

/** Long enough for an Undo to take the suggestion back before anyone is asked. */
const SETTLE_MINUTES = 5;
/** Older than this and the moment has gone: never a backlog after the switch was off. */
const LOOK_BACK_HOURS = 48;

/** The span of answers whose suggestion may be asked about now. */
export const askSpan = (now: Date) => ({
	today: churchTime(now).day,
	after: new Date(now.getTime() - LOOK_BACK_HOURS * 3_600_000).toISOString(),
	before: new Date(now.getTime() - SETTLE_MINUTES * 60_000).toISOString()
});

const firstName = (person: string) => person.trim().split(/\s+/)[0] ?? '';

/** The email's switches: the Worker secret, the hub's own setting for the band, the signing key. */
async function switchedOn(db: D1Database, env: AskEnv, kind: AskKind): Promise<boolean> {
	if (!env.LINK_SECRET) return false;
	if (kind === 'av') return kindOn(env, env.MAIL_COVER);
	return kindOn(env, env.BAND_EMAILS) && bandOn(await getHubSettings(db));
}

/** Is the email on at all, for the words before the press. Never about one person. */
export async function asksOn(db: D1Database, env: AskEnv, kind: AskKind): Promise<boolean> {
	if (!(await switchedOn(db, env, kind))) return false;
	const run = await startRun(db, env, new Date());
	return !!run?.controls[EMAIL[kind].kind].enabled;
}

const reachable = (run: Run, kind: AskKind, person: string) =>
	canEmail(run, {
		kind: EMAIL[kind].kind,
		person,
		setting: EMAIL[kind].setting,
		guardian: 'instead'
	});

/**
 * Will this person get the message? For the words after the press, which say the leaders will follow
 * it up when not, and never why.
 */
export async function willAsk(
	db: D1Database,
	env: AskEnv,
	i: { kind: AskKind; person: string; ref: string; place: string }
): Promise<boolean> {
	if (!(await switchedOn(db, env, i.kind))) return false;
	const run = await startRun(db, env, new Date());
	if (!run || !(await reachable(run, i.kind, i.person))) return false;
	if (i.kind !== 'av')
		return !(await wasAsked(db, {
			kind: i.kind,
			ref: i.ref,
			position_id: i.place,
			asked: i.person
		}));
	// Asked before, or somebody else is being asked for it now.
	return !(await db
		.prepare(
			`SELECT 1 AS x FROM slot_requests WHERE service_id = ?1 AND slot = ?2
			   AND (asked = ?3 OR status IN ('open', 'answering'))`
		)
		.bind(i.ref, i.place, i.person)
		.first());
}

/**
 * What became of the AV names picked on "I can't make it", for the words after the press. `kept` are
 * the picks still on the list. Creative's picks are not asked by the hub, so nothing is said of them.
 */
export async function avPickNote(
	db: D1Database,
	env: AskEnv,
	id: string,
	f: FormData,
	kept: Partial<Record<SlotKey, string>>
): Promise<string> {
	const will = new Set<string>();
	const wont = new Set<string>();
	let gone = false;
	for (const [field, v] of f) {
		const slot = field.startsWith('suggest_') ? field.slice('suggest_'.length) : '';
		if (!v || !isSlotKey(slot) || slotTeam(slot) !== 'av') continue;
		const person = kept[slot];
		if (!person) gone = true;
		else if (saidSo(f) && (await willAsk(db, env, { kind: 'av', person, ref: id, place: slot })))
			will.add(person);
		else wont.add(person);
	}
	return sayAll(
		willAskWords([...will]),
		followUpWords([...wont].filter((p) => !will.has(p))),
		gone ? notAskedWords() : ''
	);
}

// ---------- what the message and its page say ----------

export interface AskFacts {
	/** "Sound", "Keys", "Choir". */
	part: string;
	date: string;
	/** "Traditional", or a special service's own name. */
	service: string;
	/** "9:30 am", '' when nobody has set one. */
	time: string;
	/** Who suggested them, by first name. */
	by: string;
}

async function serviceFacts(
	db: D1Database,
	row: Service | null,
	service: string
): Promise<Pick<AskFacts, 'service' | 'time'>> {
	if (!row) return { service: service && serviceName(service as ServiceName), time: '' };
	if (row.special) {
		const { name, time } = splitNote(row.note);
		return { service: name || 'Special service', time };
	}
	const setup = (await getMeta(db))?.setup ?? null;
	const of = (s: string) => serviceTime(setup, s as ServiceName, row.date.slice(0, 10)) ?? '';
	const times =
		service === 'Both services' ? [of('Contemporary'), of('Traditional')] : [of(service)];
	return {
		service: serviceName(service as ServiceName, row.date),
		time: times.filter(Boolean).map(withAmPm).join(' and ')
	};
}

const avFacts = async (
	db: D1Database,
	row: Service,
	slot: SlotKey,
	by: string
): Promise<AskFacts> => ({
	part: SLOT_INFO[slot].job,
	date: row.date.slice(0, 10),
	by: firstName(by),
	...(await serviceFacts(db, row, SLOT_INFO[slot].service))
});

/** The rota row a band place or a choir Sunday belongs to. */
async function rowOf(db: D1Database, a: Pick<WorshipAskRow, 'kind' | 'ref' | 'date'>) {
	if (a.kind === 'band') {
		const k = parseServiceKey(a.ref);
		return k ? getService(db, k.serviceId) : null;
	}
	const rows = await servicesInRange(db, a.date, a.date);
	return rows.find((r) => !r.special) ?? rows[0] ?? null;
}

async function worshipFacts(db: D1Database, a: WorshipAskRow): Promise<AskFacts> {
	const by = bandFirst(await guestNames(db, [a.suggested_by]), a.suggested_by);
	const row = await rowOf(db, a);
	if (a.kind === 'choir')
		return { part: 'Choir', date: a.date, by, ...(await serviceFacts(db, row, 'Traditional')) };
	const [positions, services, facts] = await Promise.all([
		listPositions(db),
		listBandServices(db, a.date, a.date),
		serviceFacts(db, row, bandPlace(a.ref)?.service ?? '')
	]);
	const v = services.find((s) => s.key === a.ref);
	return {
		part: positions.find((p) => p.id === a.position_id)?.name ?? 'A seat',
		date: a.date,
		by,
		time: facts.time,
		service: facts.service || v?.name || (v ? SERVICE_KIND_LABELS[v.kind] : '')
	};
}

/** The rows the email and the page both show. */
export const factRows = (f: AskFacts): [string, string][] => [
	['Part', f.part],
	['Service', f.service],
	['Day', longDate(f.date)],
	...(f.time ? ([['Time', f.time]] as [string, string][]) : []),
	['Suggested by', f.by]
];

async function send(
	run: Run,
	secret: string,
	kind: AskKind,
	ask: { id: string; asked: string },
	f: AskFacts
) {
	const e = EMAIL[kind];
	const day = monthDay(f.date);
	const heading = kind === 'choir' ? `Can you sing on ${day}?` : `Can you do ${f.part} on ${day}?`;
	return sendToMember(run, {
		kind: e.kind,
		ref: ask.id,
		person: ask.asked,
		setting: e.setting,
		// A question for one day: it goes when it happens, not in a weekly round-up.
		essential: true,
		now: true,
		guardian: 'instead',
		fromName: kind === 'av' ? FROM_NAME : WORSHIP_FROM_NAME,
		digest: { title: heading, line: '', path: '/my' },
		build: async (links) => {
			const page = `${links.origin}/go/ask/${await signAskToken(secret, ask.id)}`;
			return memberEmail({
				subject: heading,
				preheader: `${f.by} suggested you. Tap Yes or No. No sign-in needed.`,
				label: e.label,
				heading,
				blocks: [
					...suggestedAskBlocks({
						by: f.by,
						rows: factRows(f),
						yes: `${page}?a=yes`,
						no: `${page}?a=no`
					}),
					fineprint('Nothing is saved until you press the button on the page that opens.')
				],
				why: e.why,
				links
			});
		}
	});
}

// ---------- the pull: AV ----------

/** Ask the people AV volunteers suggested. Returns how many emails went. */
export async function askSuggestedAv(run: Run, env: AskEnv): Promise<number> {
	const { db, now } = run;
	if (!run.controls['av-cover'].enabled || !mayAskNow(now)) return 0;
	if (!(await switchedOn(db, env, 'av'))) return 0;
	const iso = now.toISOString();
	const today = todayIso(now);
	const span = askSpan(now);
	await expireRequests(db, iso);
	// Only the newest answer for a place, and not a place somebody is being asked about: one open ask
	// at a time, nobody twice, and never beside "Ask in turn".
	const { results } = await db
		.prepare(
			`SELECT d.service_id, d.slot, d.person, d.suggested FROM declines d
			 JOIN services s ON s.id = d.service_id
			 WHERE d.told = ${TOLD} AND d.suggested <> '' AND d.returned_at IS NULL
			   AND d.recorded_by IS NULL AND d.at >= ?1 AND d.at <= ?2 AND s.date >= ?3
			   AND NOT EXISTS (SELECT 1 FROM declines x WHERE x.service_id = d.service_id
			     AND x.slot = d.slot AND x.at > d.at)
			   AND NOT EXISTS (SELECT 1 FROM slot_requests r WHERE r.service_id = d.service_id
			     AND r.slot = d.slot AND (r.asked = d.suggested OR r.status IN ('open', 'answering')))
			   AND NOT EXISTS (SELECT 1 FROM cover_cascades c WHERE c.service_id = d.service_id
			     AND c.slot = d.slot AND c.status = 'running')
			 ORDER BY d.at`
		)
		.bind(span.after, span.before, today)
		.all<{ service_id: string; slot: string; person: string; suggested: string }>();
	const setup = results.length ? ((await getMeta(db))?.setup ?? null) : null;
	for (const w of results) {
		if (!isSlotKey(w.slot) || slotTeam(w.slot) !== 'av') continue;
		const row = await getService(db, w.service_id);
		if (
			!row ||
			row.slots[w.slot] !== '' ||
			rowState(now, row, setup) === 'over' ||
			specialOver(now, row)
		)
			continue;
		const candidates = await askableFor(db, today, w.service_id, w.slot);
		const then = await servingThen(db, row.date.slice(0, 10), [avPlace(row, w.slot)]);
		if (!candidates.includes(w.suggested) || isServing(then, w.suggested)) continue;
		if (!(await reachable(run, 'av', w.suggested))) continue;
		await askToCover(
			db,
			w.person,
			{ serviceId: w.service_id, slot: w.slot, asked: w.suggested, candidates },
			today,
			iso,
			undefined,
			w.person
		);
	}
	let sent = 0;
	const { results: open } = await db
		.prepare(
			`SELECT id, service_id, slot, asked, suggested_by FROM slot_requests
			 WHERE suggested_by IS NOT NULL AND status = 'open' AND asked_at >= ? ORDER BY asked_at`
		)
		.bind(span.after)
		.all<{ id: string; service_id: string; slot: SlotKey; asked: string; suggested_by: string }>();
	for (const a of open) {
		const row = await getService(db, a.service_id);
		if (!row || row.date < today || row.slots[a.slot] !== '' || specialOver(new Date(iso), row))
			continue;
		const facts = await avFacts(db, row, a.slot, a.suggested_by);
		const out = await send(run, env.LINK_SECRET!, 'av', a, facts);
		if (out === 'sent') sent++;
		// Turned off between the two looks: they were not asked, so the place is the leaders' again.
		if (out === 'off' || out === 'no-address')
			await db
				.prepare(
					`UPDATE slot_requests SET status = 'withdrawn', answered_at = ?, outcome = 'Not asked'
					 WHERE id = ? AND status = 'open'`
				)
				.bind(iso, a.id)
				.run();
	}
	return sent;
}

// ---------- the pull: the band and the choir ----------

/** Is the place the person asked about still the one they were suggested for? */
async function stands(
	db: D1Database,
	a: Pick<WorshipAskRow, 'kind' | 'ref' | 'position_id' | 'suggested_by'>
): Promise<{ seat: number } | null> {
	if (a.kind === 'band') return declineStands(db, a.ref, a.position_id, a.suggested_by);
	return (await choirAnswer(db, a.suggested_by, a.ref))?.answer === 'no' ? { seat: 0 } : null;
}

async function isOver(
	db: D1Database,
	a: Pick<WorshipAskRow, 'kind' | 'ref' | 'date'>,
	now: Date
): Promise<boolean> {
	if (a.date < todayIso(now)) return true;
	if (a.date > todayIso(now)) return false;
	const row = await rowOf(db, a);
	return (
		!!row &&
		(specialOver(now, row) || rowState(now, row, (await getMeta(db))?.setup ?? null) === 'over')
	);
}

/** Ask the people the band, or the choir, suggested. `left` is the run's share of the day. */
export async function askSuggestedWorship(
	run: Run,
	env: AskEnv,
	kind: 'band' | 'choir',
	left: { n: number }
): Promise<number> {
	const { db, now } = run;
	if (!run.controls[EMAIL[kind].kind].enabled || !mayAskNow(now)) return 0;
	if (!(await switchedOn(db, env, kind))) return 0;
	const span = askSpan(now);
	await expireWorshipAsks(db, now);
	const wishes =
		kind === 'band'
			? (await coverWishes(db, span)).map((w) => ({
					ref: w.serviceKey,
					date: w.date,
					position_id: w.positionId,
					suggested_by: w.rota,
					asked: w.suggested
				}))
			: (await choirWishes(db, span)).map((w) => ({
					ref: w.date,
					date: w.date,
					position_id: '',
					suggested_by: w.person,
					asked: w.suggested
				}));
	for (const w of wishes) {
		const ask = { kind, ...w };
		if ((await wasAsked(db, ask)) || (await isOver(db, ask, now))) continue;
		if (!(await stands(db, ask))) continue;
		const could =
			kind === 'band'
				? await bandCould(db, w.ref, w.position_id, w.suggested_by)
				: await choirCould(db, w.date, w.suggested_by);
		if (!could.some((c) => c.person === w.asked)) continue;
		if (await reachable(run, kind, w.asked)) await addWorshipAsk(db, ask, now);
	}
	let sent = 0;
	for (const a of await openWorshipAsks(db, kind, span.today)) {
		if (left.n <= 0) break;
		if (a.asked_at < span.after || !(await stands(db, a))) continue;
		const out = await send(run, env.LINK_SECRET!, kind, a, await worshipFacts(db, a));
		if (out === 'sent') {
			sent++;
			left.n--;
		}
		if (out === 'off' || out === 'no-address')
			await moveWorshipAsk(db, a.id, 'open', 'withdrawn', 'Not asked', now);
	}
	return sent;
}

// ---------- the page behind the link ----------

interface AvRow {
	id: string;
	service_id: string;
	slot: SlotKey;
	asked: string;
	status: string;
	expires_at: string;
	suggested_by: string | null;
}

export type FoundAsk = { av: AvRow } | { worship: WorshipAskRow };

export async function findAsk(db: D1Database, id: string): Promise<FoundAsk | null> {
	const av = await db
		.prepare(
			`SELECT id, service_id, slot, asked, status, expires_at, suggested_by
			 FROM slot_requests WHERE id = ?`
		)
		.bind(id)
		.first<AvRow>();
	if (av) return { av };
	const worship = await worshipAsk(db, id);
	return worship ? { worship } : null;
}

const closedAs = (status: string): string =>
	CLOSED_WORDS[status as keyof typeof CLOSED_WORDS] ?? 'This ask has closed.';

/** What the page shows: the question while it stands, else kind words about why not. Reads only. */
export async function askView(
	db: D1Database,
	found: FoundAsk,
	now = new Date()
): Promise<{ closed: string | null; facts: AskFacts | null }> {
	const today = todayIso(now);
	const ended = (status: string, expires: string) =>
		status !== 'open' && status !== 'answering'
			? closedAs(status)
			: expires <= now.toISOString()
				? closedAs('expired')
				: null;
	if ('av' in found) {
		const a = found.av;
		const row = await getService(db, a.service_id);
		const holder = row?.slots[a.slot];
		const closed =
			ended(a.status, a.expires_at) ??
			(!row || holder === undefined || holder === NOT_NEEDED
				? GONE_WORDS
				: row.date < today || specialOver(now, row)
					? closedAs('expired')
					: holder !== ''
						? closedAs('taken')
						: null);
		// A place taken off the rota since has no facts to show: the page says the ask has closed.
		const there = row && holder !== undefined;
		return { closed, facts: there ? await avFacts(db, row, a.slot, a.suggested_by ?? '') : null };
	}
	const a = found.worship;
	const closed =
		ended(a.status, a.expires_at) ??
		((await isOver(db, a, now)) ? closedAs('expired') : (await stands(db, a)) ? null : GONE_WORDS);
	return { closed, facts: await worshipFacts(db, a) };
}

export const BUSY_WORDS =
	'You are already serving at that time, so the leaders will find someone else.';
const CALL_WORDS = 'Thank you. The worship leaders will be in touch.';

/** The answer to a band or choir ask. The person is the one the link was made for. */
export async function answerWorshipAsk(
	db: D1Database,
	id: string,
	answer: 'yes' | 'no',
	now = new Date()
): Promise<{ ok: boolean; message: string }> {
	await expireWorshipAsks(db, now);
	const a = await worshipAsk(db, id);
	if (!a) return { ok: false, message: 'That ask is not there any more.' };
	const { closed, facts } = await askView(db, { worship: a }, now);
	if (closed) return { ok: false, message: closed };
	const busy = { ok: false, message: 'Your answer is being saved. Give it a moment.' };
	if (a.status === 'answering') return busy;
	if (answer === 'no')
		return (await moveWorshipAsk(db, id, 'open', 'no', 'Said no', now))
			? { ok: true, message: 'Thanks. The worship leaders will find someone else.' }
			: { ok: false, message: closedAs('no') };

	const [then, seat, own] = await Promise.all([
		servingThen(db, a.date, (rows) => {
			const place = a.kind === 'band' ? bandPlace(a.ref) : null;
			return place ? [place] : choirPlaces(rows);
		}),
		stands(db, a),
		a.kind === 'choir' ? choirAnswer(db, a.asked, a.ref) : null
	]);
	// For the choir, their own yes is the same answer, not a clash.
	if (isServing(then, a.asked) && own?.answer !== 'yes') {
		await moveWorshipAsk(db, id, 'open', 'failed', 'Already serving at that time', now);
		return { ok: false, message: BUSY_WORDS };
	}
	if (!seat) return { ok: false, message: GONE_WORDS };
	if (!(await moveWorshipAsk(db, id, 'open', 'answering', '', now))) return busy;
	const settle = (to: string, outcome: string) =>
		moveWorshipAsk(db, id, 'answering', to, outcome, now);
	if (a.kind === 'choir') {
		const ok =
			(await isOnChoir(db, a.asked)) &&
			(await setChoirSunday(db, { person: a.asked, date: a.ref, answer: 'yes', now }));
		await settle(ok ? 'yes' : 'failed', ok ? 'Said yes' : 'Not on the list');
		return ok
			? { ok: true, message: `Thank you! You're down to sing on ${longDate(a.date)}.` }
			: { ok: false, message: CALL_WORDS };
	}
	// Only over the person who can't make it: a leader who filled it meanwhile is never overwritten.
	const r = await setBandSlot(db, {
		serviceKey: a.ref,
		positionId: a.position_id,
		seat: seat.seat,
		person: a.asked,
		expected: a.suggested_by,
		by: a.asked
	});
	if (!r.ok) {
		const gone = r.reason === 'stale';
		await settle(gone ? 'taken' : 'failed', r.reason);
		return { ok: false, message: gone ? closedAs('taken') : CALL_WORDS };
	}
	await setBandConfirm(db, { rota: a.asked, serviceKey: a.ref, on: true, now });
	await settle('yes', 'Said yes');
	return {
		ok: true,
		message: `Thank you! You're on ${facts?.part}, ${facts?.service}, on ${longDate(a.date)}.`
	};
}
