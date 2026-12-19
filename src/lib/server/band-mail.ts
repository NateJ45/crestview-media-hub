// Worship band emails and phone notices (docs/REFERENCE.md "Worship band rota" step 5 and "Band
// emails", docs/SWITCH.md "Band emails"), all dark until switched on:
//
// - `band-week`: Wednesday from 9 in church time, to each band member holding a seat in the next
//   seven days (their seat, the call, the rehearsal, the set in their own key, who is with them by
//   first name).
// - `band-friday`: Friday from 9, only for a seat in the next seven days the person has not
//   answered, and one phone notice for it (`band-seat`, For you, words that carry only the place).
// - `band-alert`: to worship leaders and admins when a band member says "I can't make it", offers
//   for an open seat, asks for a swap or sends a check-in. First names only, never a reason.
// - `band-cover`: once, to the person someone suggested when they said "I can't make it" (Nathan,
//   2026-12-19). It asks if they can do it, names nobody, gives no reason and puts nobody on.
//
// Off unless the hub setting `bandRota` is on AND the Worker secret BAND_EMAILS is exactly "on" AND
// the hub has a mail sender. Called only from the 5-minute pull; never throws. Every email goes
// through `sendToMember` (person setting, quiet hours, daily cap, once only, stop links). This
// file's own table `band_mail` (migration 0201, `claim` = "kind|ref|person") holds the switch-on
// marker, the backlog marked seen when the switch is first seen on, "all leaders told" marks and the
// once-only phone notices. Never logs a name, an address or a body; words carry first names only.
import { can } from '#lib/capabilities.js';
import { SERVICE_KIND_LABELS, parseServiceKey } from '#lib/band.js';
import { dueNow } from '#lib/email-controls.js';
import { stopKey } from './mail-optout.js';
import { churchTime } from '#lib/push-rules.js';
import { addDays } from './db.js';
import { serviceIdOf } from '#lib/catalog.js';
import { orderLines } from '#lib/service-order.js';
import { sharedOrdersBetween } from './service-orders.js';
import {
	coverPeople,
	coverWishes,
	leaderInbox,
	mySundays,
	recentBandCheckIns
} from './band-member.js';
import {
	bandMonthSummary,
	bandOn,
	listBandMembers,
	listBandServices,
	listPositions
} from './band-rota.js';
import { listSetlist, playlistsFor } from './band-setlist.js';
import { monthDay } from './email-kit.js';
import { getHubSettings } from './hub-settings.js';
import { isBareEmail } from '#lib/contact-link.js';
import {
	WORSHIP_FROM_NAME,
	sendToMember,
	startRun,
	type MemberMailEnv,
	type Outcome,
	type Outgoing,
	type Run
} from './member-mail.js';
import {
	bandAlertBlocks,
	bandCoverBlocks,
	bandFridayBlocks,
	bandMonthlyBlocks,
	bandWelcomeBlocks,
	bandWeekBlocks,
	type BandSeatMail
} from './member-blocks.js';
import { accessByEmail } from './sign-in-access.js';
import { memberEmail } from './sunday-mail.js';
import type { MailDeps } from './mail.js';

export type BandMailEnv = MemberMailEnv & { BAND_EMAILS?: string; ADMIN_EMAILS?: string };

export const bandEmailsOn = (env: { BAND_EMAILS?: string }): boolean => env.BAND_EMAILS === 'on';

export const WEEK_WEEKDAY = 3; // Wednesday
export const FRIDAY_WEEKDAY = 5;
export const SEND_TO_HOUR = 20;
/** Emails per pull: the rest go with the next one. */
export const PER_RUN = 20;
/** A phone notice is listed for this long after the pull made it. */
const NOTICE_DAYS = 4;
const BAND_PATH = '/worship-team/band';
const DESK_PATH = '/admin/worship/band';
const PEOPLE_PATH = '/admin/worship/band/people';

// ---------- the table: guarded once-only claims ----------

/** One guarded insert. True = this call made the claim. */
export async function claimBand(
	db: D1Database,
	kind: string,
	ref: string,
	person: string,
	now: Date
): Promise<boolean> {
	const r = await db
		.prepare(`INSERT OR IGNORE INTO band_mail (claim, kind, claimed_at) VALUES (?, ?, ?)`)
		.bind(`${kind}|${ref}|${person}`, kind, now.toISOString())
		.run();
	return !!r.meta.changes;
}

async function marked(db: D1Database, kind: string, ref: string): Promise<boolean> {
	const r = await db
		.prepare(`SELECT 1 AS x FROM band_mail WHERE claim = ?`)
		.bind(`${kind}|${ref}|`)
		.first();
	return !!r;
}

// ---------- alerts ----------

interface Alert {
	ref: string;
	subject: string;
	line: string;
	path: string;
	/** An ISO moment when the thing happened, when the source says; else null (judged by ref). */
	at: string | null;
}

/** What waits on a leader, as short first-name lines. Read only. */
async function collectAlerts(
	db: D1Database,
	today: string,
	since: string,
	positionName: (id: string) => string
): Promise<Alert[]> {
	const [inbox, forms] = await Promise.all([leaderInbox(db, today), recentBandCheckIns(db, since)]);
	return [
		...inbox.declines.map((d) => ({
			ref: `decline|${d.serviceKey}|${d.positionId}|${d.first.toLowerCase()}`,
			subject: `${d.first} can't make ${positionName(d.positionId)} on ${monthDay(d.date)}`,
			line: `${d.first} can't make ${positionName(d.positionId)} on ${monthDay(d.date)}. A leader decides who fills the seat.`,
			path: DESK_PATH,
			at: null
		})),
		...inbox.offers.map((o) => ({
			ref: `offer|${o.slotId}|${o.first.toLowerCase()}`,
			subject: `${o.first} can do ${positionName(o.positionId)} on ${monthDay(o.date)}`,
			line: `${o.first} offered to fill ${positionName(o.positionId)} on ${monthDay(o.date)}.`,
			path: DESK_PATH,
			at: null
		})),
		...inbox.swaps.map((s) => ({
			ref: `swap|${s.id}`,
			subject: `${s.first} asked for a swap`,
			line: `${s.first} asked to swap ${positionName(s.positionId)} on ${monthDay(s.date)} with ${s.withFirst} on ${monthDay(s.withDate)}. Nothing changes until a leader approves.`,
			path: DESK_PATH,
			at: null
		})),
		...forms.map((f) => ({
			ref: `form|${f.id}`,
			subject: `${f.first} sent a band check-in`,
			line: `${f.first} sent a check-in in the hub. Read it on Band People.`,
			path: PEOPLE_PATH,
			at: null
		}))
	];
}

/**
 * When the switch was first seen on. The first time, everything already waiting is marked seen, so
 * switching on never sends a backlog of old declines.
 */
async function switchedOnSince(
	db: D1Database,
	now: Date,
	positionName: (id: string) => string
): Promise<string> {
	const read = () =>
		db
			.prepare(`SELECT claimed_at FROM band_mail WHERE claim = 'since||'`)
			.first<{ claimed_at: string }>();
	const row = await read();
	if (row) return row.claimed_at;
	const at = now.toISOString();
	const waiting = await collectAlerts(db, churchTime(now).day, '9999-12-31', positionName);
	await db.batch([
		...waiting.map((a) =>
			db
				.prepare(`INSERT OR IGNORE INTO band_mail (claim, kind, claimed_at) VALUES (?, 'seen', ?)`)
				.bind(`seen|${a.ref}|`, at)
		),
		db
			.prepare(
				`INSERT OR IGNORE INTO band_mail (claim, kind, claimed_at) VALUES ('since||', 'since', ?)`
			)
			.bind(at)
	]);
	return (await read())?.claimed_at ?? at;
}

type Leader = { rota: string };

/**
 * Everyone the hub's own sign-in rule says may manage the band (worship leads and admins): Roster
 * people by rota name, and worship leads or admins off the Roster by `guest:<sign-in id>` (their
 * address is read from their own sign-in by `sendToMember`, never typed here). Someone who has
 * never signed in has no id yet and is left out until they do.
 */
export async function bandLeaders(
	run: Pick<Run, 'db' | 'people'>,
	env: Pick<BandMailEnv, 'ADMIN_EMAILS'>
): Promise<Leader[]> {
	const out: Leader[] = [];
	const onRoster = new Set<string>();
	for (const p of run.people) {
		const email = p.email.trim().toLowerCase();
		if (!email || !isBareEmail(email)) continue;
		onRoster.add(email);
		const access = await accessByEmail(run.db, email, env.ADMIN_EMAILS);
		if (access && can(access.roles, 'band.manage')) out.push({ rota: p.rota });
	}
	// Off the Roster: the people the Roles and Teams screens name by address (base role guest).
	const { results } = await run.db
		.prepare(
			`SELECT lower(trim(subject)) AS email FROM team_members WHERE kind = 'email' AND revoked_at IS NULL
			 UNION
			 SELECT lower(trim(subject)) FROM role_grants WHERE kind = 'email' AND revoked_at IS NULL`
		)
		.all<{ email: string }>();
	const candidates = new Set<string>();
	for (const r of results ?? []) if (r.email) candidates.add(r.email);
	const guests: string[] = [];
	for (const email of candidates) {
		if (!isBareEmail(email) || onRoster.has(email)) continue;
		const access = await accessByEmail(run.db, email, env.ADMIN_EMAILS);
		if (access && access.role === 'guest' && can(access.roles, 'band.manage')) guests.push(email);
	}
	if (guests.length) {
		const marks = guests.map(() => '?').join(',');
		const ids = await run.db
			.prepare(`SELECT id FROM "user" WHERE lower(email) IN (${marks})`)
			.bind(...guests)
			.all<{ id: string }>();
		for (const u of ids.results ?? []) out.push({ rota: `guest:${u.id}` });
	}
	return out;
}

const settled = (o: Outcome) => o === 'sent' || o === 'once' || o === 'off' || o === 'no-address';

async function runAlerts(
	run: Run,
	env: BandMailEnv,
	since: string,
	positionName: (id: string) => string,
	left: { n: number }
): Promise<number> {
	if (!run.controls['band-alert'].enabled) return 0;
	const alerts = await collectAlerts(run.db, churchTime(run.now).day, since, positionName);
	let sent = 0;
	let leaders: Leader[] | null = null;
	for (const a of alerts) {
		if ((await marked(run.db, 'seen', a.ref)) || (await marked(run.db, 'done', a.ref))) continue;
		leaders ??= await bandLeaders(run, env);
		let all = true;
		for (const l of leaders) {
			if (left.n <= 0) return sent;
			const item: Outgoing = {
				kind: 'band-alert',
				fromName: WORSHIP_FROM_NAME,
				ref: a.ref,
				person: l.rota,
				setting: 'leaders',
				digest: { title: a.subject, line: a.line, path: a.path },
				build: (links) =>
					memberEmail({
						subject: a.subject,
						preheader: a.line,
						label: 'Worship band',
						heading: a.subject,
						blocks: bandAlertBlocks({ origin: links.origin, line: a.line, path: a.path }),
						why: 'You get this as a leader of the worship band.',
						links
					})
			};
			const outcome = await sendToMember(run, item);
			if (outcome === 'sent') {
				sent++;
				left.n--;
			}
			if (!settled(outcome)) all = false;
		}
		// Everyone told (or off): stop looking at it. A held or failed one is tried again next pull.
		if (all) await claimBand(run.db, 'done', a.ref, '', run.now);
	}
	return sent;
}

// ---------- asking the person someone suggested ----------

/** Long enough for an Undo to take the suggestion back before anyone is asked. */
const COVER_SETTLE_MINUTES = 5;
/** Older than this and the moment has gone: never a backlog after the switch was off. */
const COVER_LOOK_BACK_HOURS = 48;

/** The span of answers whose suggestion may be asked about now. */
export const coverSpan = (now: Date) => ({
	today: churchTime(now).day,
	after: new Date(now.getTime() - COVER_LOOK_BACK_HOURS * 3_600_000).toISOString(),
	before: new Date(now.getTime() - COVER_SETTLE_MINUTES * 60_000).toISOString()
});

/**
 * One email to each person suggested for a band seat, once for that seat and service whoever
 * suggested them. Everything is checked again now: they still play it, are not away and are not on
 * that service (`coverPeople`).
 */
async function runCover(
	run: Run,
	positionName: (id: string) => string,
	left: { n: number }
): Promise<number> {
	let sent = 0;
	for (const w of await coverWishes(run.db, coverSpan(run.now))) {
		if (left.n <= 0) break;
		const could = await coverPeople(run.db, w.serviceKey, w.positionId, w.rota);
		if (!could.some((p) => p.rota === w.suggested && p.level !== 'learning')) continue;
		const service = (await listBandServices(run.db, w.date, w.date)).find(
			(s) => s.key === w.serviceKey
		);
		if (!service?.needed) continue;
		const heading = `Can you do ${positionName(w.positionId)} on ${monthDay(w.date)}?`;
		// Two services can share a date, so the line says which one.
		const line = `Someone on the band cannot make ${service.name || SERVICE_KIND_LABELS[service.kind]} and thought of you.`;
		const path = `/my/schedule/${w.date}`;
		const outcome = await sendToMember(run, {
			kind: 'band-cover',
			ref: `${w.serviceKey}|${w.positionId}`,
			person: w.suggested,
			setting: 'band',
			guardian: 'instead',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: heading, line, path },
			build: (links) =>
				memberEmail({
					subject: heading,
					preheader: line,
					label: 'Worship band',
					heading,
					blocks: bandCoverBlocks({ origin: links.origin, line, path }),
					why: 'You get this because you play this on the worship band.',
					links
				})
		});
		if (outcome === 'sent') {
			sent++;
			left.n--;
		}
	}
	return sent;
}

// ---------- the week and the Friday nudge ----------

/** A person's seats in the next seven days as the email draws them. Declined seats are left out. */
async function seatsFor(
	run: Run,
	rota: string,
	from: string,
	to: string,
	positionName: (id: string) => string,
	onlyUnanswered: boolean
): Promise<BandSeatMail[]> {
	const mine = (await mySundays(run.db, rota, from, to)).filter(
		(s) => !s.declined && !(onlyUnanswered && s.confirmed)
	);
	const out: BandSeatMail[] = [];
	// The short order (titles and keys) rides in the week's email only, from an order a leader
	// shared in the hub; no shared order, no lines.
	const shared = onlyUnanswered ? [] : await sharedOrdersBetween(run.db, from, to);
	const playlists = await playlistsFor(
		run.db,
		mine.map((s) => s.serviceKey)
	);
	for (const s of mine) {
		const songs = await listSetlist(run.db, s.serviceKey, rota);
		const key = parseServiceKey(s.serviceKey);
		const service = !key
			? ''
			: key.kind === 'cont'
				? 'Contemporary'
				: key.kind === 'trad'
					? 'Traditional'
					: serviceIdOf(key.slug);
		const order = key && shared.find((o) => o.serviceId === key.serviceId && o.service === service);
		out.push({
			date: s.date,
			service: s.name || SERVICE_KIND_LABELS[s.kind],
			position: positionName(s.positionId),
			callTime: s.callTime,
			rehearsal: s.rehearsalAt,
			songs: songs.map((x) => ({ title: x.title, key: x.myKey || x.songKey })),
			...(order ? { order: orderLines(order.items, order.setlistKeys) } : {}),
			playlist: playlists.get(s.serviceKey) ?? '',
			with: s.with.map((w) => `${w.first} (${positionName(w.positionId)})`),
			confirmed: s.confirmed
		});
	}
	return out;
}

/** Everyone who holds a seat on a needed band service in the span, by rota name. */
async function seatHolders(db: D1Database, from: string, to: string): Promise<string[]> {
	const services = await listBandServices(db, from, to);
	const seen = new Set<string>();
	for (const s of services) {
		if (!s.needed) continue;
		for (const x of s.seats) if (x.person) seen.add(x.person);
	}
	return [...seen];
}

async function runSeatEmails(
	run: Run,
	kind: 'band-week' | 'band-friday',
	positionName: (id: string) => string,
	left: { n: number }
): Promise<{ sent: number; unanswered: { serviceKey: string; rota: string }[] }> {
	const t = churchTime(run.now);
	const weekday = kind === 'band-week' ? WEEK_WEEKDAY : FRIDAY_WEEKDAY;
	// Once a week even if a leader moves the day: the ref is the week's Wednesday or Friday.
	const ref = addDays(t.day, -((t.weekday - weekday + 7) % 7));
	const to = addDays(t.day, 6);
	const unanswered: { serviceKey: string; rota: string }[] = [];
	let sent = 0;
	for (const rota of await seatHolders(run.db, t.day, to)) {
		const seats = await seatsFor(run, rota, t.day, to, positionName, kind === 'band-friday');
		if (!seats.length) continue;
		if (kind === 'band-friday')
			for (const s of await mySundays(run.db, rota, t.day, to))
				if (!s.confirmed && !s.declined) unanswered.push({ serviceKey: s.serviceKey, rota });
		if (left.n <= 0) continue;
		const subject =
			kind === 'band-week'
				? `Your band seat this week: ${monthDay(seats[0].date)}`
				: `Will you be there on ${monthDay(seats[0].date)}?`;
		const line =
			kind === 'band-week'
				? 'Your seat, the call, the rehearsal and the set.'
				: 'A quick answer helps the leaders plan.';
		const outcome = await sendToMember(run, {
			kind,
			ref,
			person: rota,
			setting: 'band',
			guardian: 'copy',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: subject, line, path: BAND_PATH },
			build: (links) =>
				memberEmail({
					subject,
					preheader: line,
					label: 'Worship band',
					heading: subject,
					blocks: (kind === 'band-week' ? bandWeekBlocks : bandFridayBlocks)({
						origin: links.origin,
						seats
					}),
					why: 'You get this because you have a seat on the worship band.',
					links
				})
		});
		if (outcome === 'sent') {
			sent++;
			left.n--;
		}
	}
	return { sent, unanswered };
}

// ---------- the welcome and the month ----------

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];

/**
 * Welcome for a new band member, once ever. Whoever is already on the band the first time this
 * runs is noted as welcomed (line 'seed') and never emailed, so switching on greets nobody twice.
 * No setting (it cannot be turned off, like the team welcome); the once-only claim is
 * `sendToMember`'s own.
 */
async function runWelcome(run: Run, left: { n: number }): Promise<number> {
	const { db, now } = run;
	const members = await listBandMembers(db);
	// A test send is claimed apart (member-mail.ts), so seed that kind when testing.
	const kind = run.env.MAIL_TEST_TO?.trim() ? 'band-welcome-test' : 'band-welcome';
	const today = churchTime(now).day;
	const seeded = await db
		.prepare(`SELECT 1 FROM member_mail WHERE kind = ? AND person = '*'`)
		.bind(kind)
		.first();
	if (!seeded) {
		const insert = db.prepare(
			`INSERT OR IGNORE INTO member_mail (kind, ref, person, state, day, created_at, line)
			 VALUES (?, 'ever', ?, 'sent', ?, ?, 'seed')`
		);
		await db.batch(
			['*', ...members.map((m) => stopKey(m.rota))].map((p) =>
				insert.bind(kind, p, today, now.toISOString())
			)
		);
		return 0;
	}
	let sent = 0;
	for (const m of members) {
		if (left.n <= 0) break;
		const outcome = await sendToMember(run, {
			kind: 'band-welcome',
			ref: 'ever',
			person: m.rota,
			setting: null,
			guardian: 'copy',
			fromName: WORSHIP_FROM_NAME,
			digest: {
				title: 'Welcome to the band',
				line: 'How the band side of the hub works.',
				path: BAND_PATH
			},
			build: (links) =>
				memberEmail({
					subject: 'Welcome to the band',
					preheader: 'How the band side of the hub works.',
					label: 'Worship band',
					heading: 'Welcome to the band',
					blocks: bandWelcomeBlocks({ origin: links.origin }),
					why: 'You get this once, because you joined the worship band.',
					links
				})
		});
		if (outcome === 'sent') {
			sent++;
			left.n--;
		}
	}
	return sent;
}

/**
 * The band's month, on the day and hour a leader set (the 1st at 9): each member's own seats that
 * month plus counts for the band (open seats, seats that needed cover, those now covered), no
 * other person's name. Only people with a seat in the month get one. Once a month per person.
 * A person on AV and the band also gets the AV monthly update; this is the band's own email.
 */
async function runMonthly(run: Run, left: { n: number }): Promise<number> {
	const t = churchTime(run.now);
	const month = t.day.slice(0, 7);
	const from = `${month}-01`;
	const summary = await bandMonthSummary(run.db, from, `${month}-31`);
	const monthName = MONTHS[Number(month.slice(5)) - 1] ?? '';
	let sent = 0;
	for (const [rota, seats] of summary.seats) {
		if (left.n <= 0) break;
		const subject = `Your band month: ${monthName}`;
		const line = 'Your seats and how the band looks.';
		const outcome = await sendToMember(run, {
			kind: 'band-monthly',
			ref: month,
			person: rota,
			setting: 'band',
			guardian: 'copy',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: subject, line, path: BAND_PATH },
			build: (links) =>
				memberEmail({
					subject,
					preheader: line,
					label: 'Worship band',
					heading: subject,
					blocks: bandMonthlyBlocks({
						origin: links.origin,
						monthName,
						seats,
						open: summary.open,
						declined: summary.declined,
						covered: summary.covered
					}),
					why: 'You get this because you have a seat on the worship band this month.',
					links
				})
		});
		if (outcome === 'sent') {
			sent++;
			left.n--;
		}
	}
	return sent;
}

// ---------- the pull ----------

/**
 * The 5-minute pull. Returns how many emails went plus phone notices made (so the pull can queue a
 * push). Never throws; off does nothing at all.
 */
export async function runBandMail(
	db: D1Database,
	env: BandMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	if (!bandEmailsOn(env)) return 0;
	let total = 0;
	try {
		if (!bandOn(await getHubSettings(db))) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		const t = churchTime(now);
		const names = new Map((await listPositions(db)).map((p) => [p.id, p.name]));
		const positionName = (id: string) => names.get(id) ?? 'a seat';
		const since = await switchedOnSince(db, now, positionName);
		const left = { n: PER_RUN };

		total += await runAlerts(run, env, since, positionName, left);

		if (run.controls['band-cover'].enabled) total += await runCover(run, positionName, left);

		const week = run.controls['band-week'];
		if (week.enabled && dueNow('band-week', week, t) && t.hour < SEND_TO_HOUR)
			total += (await runSeatEmails(run, 'band-week', positionName, left)).sent;

		if (run.controls['band-welcome'].enabled && t.hour < SEND_TO_HOUR)
			total += await runWelcome(run, left);

		const monthly = run.controls['band-monthly'];
		if (monthly.enabled && dueNow('band-monthly', monthly, t) && t.hour < SEND_TO_HOUR)
			total += await runMonthly(run, left);

		const friday = run.controls['band-friday'];
		if (friday.enabled && dueNow('band-friday', friday, t) && t.hour < SEND_TO_HOUR) {
			const r = await runSeatEmails(run, 'band-friday', positionName, left);
			total += r.sent;
			// One phone notice per person and service, once: the For you list shows it while the
			// seat is still unanswered (bandSeatNotices).
			for (const u of r.unanswered)
				if (await claimBand(db, 'push', u.serviceKey, u.rota, now)) total++;
		}
	} catch (e) {
		console.error('[band mail] did not run', (e as Error).name);
	}
	return total;
}

// ---------- the phone notice (a For you item) ----------

export interface BandSeatNotice {
	key: string;
	at: string;
	date: string;
	position: string;
	callTime: string;
}

/**
 * The person's own "will you be there?" notices from the last few days: made once by the Friday
 * pull, listed only while the seat is still unanswered and the service is ahead. Their own words
 * stay in the hub; the phone carries only the place (push-rules.ts).
 */
export async function bandSeatNotices(
	db: D1Database,
	rota: string,
	today: string,
	now: Date
): Promise<BandSeatNotice[]> {
	const from = new Date(now.getTime() - NOTICE_DAYS * 86_400_000).toISOString();
	const { results } = await db
		.prepare(`SELECT claim, claimed_at FROM band_mail WHERE kind = 'push' AND claimed_at >= ?`)
		.bind(from)
		.all<{ claim: string; claimed_at: string }>();
	const mine = (results ?? [])
		.map((r) => ({ parts: r.claim.split('|'), at: r.claimed_at }))
		.filter((r) => r.parts.length === 3 && r.parts[2] === rota);
	if (!mine.length) return [];
	const [seats, positions] = await Promise.all([
		mySundays(db, rota, today, addDays(today, 8)),
		listPositions(db)
	]);
	const names = new Map(positions.map((p) => [p.id, p.name]));
	const out: BandSeatNotice[] = [];
	for (const m of mine) {
		const s = seats.find((x) => x.serviceKey === m.parts[1]);
		if (!s || s.confirmed || s.declined) continue;
		out.push({
			key: `band-seat:${s.serviceKey}`,
			at: m.at,
			date: s.date,
			position: names.get(s.positionId) ?? 'a seat',
			callTime: s.callTime
		});
	}
	return out;
}
