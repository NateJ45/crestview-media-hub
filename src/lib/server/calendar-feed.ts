// The personal calendar feed: a signed, per-person address (/cal/<token>.ics, also offered as
// webcal://) that a calendar app polls for the person's OWN Sundays: their job, the service,
// arrive-by to after the service, the room. Never anyone else's name. Read only: the Sheet
// stays the master. Off (404) without the Worker secret LINK_SECRET, like the /go links.
//
// token = base64url(payload) + "." + base64url(signature)
//   payload   = JSON [1, person, expiryUnixSeconds]
//   signature = HMAC-SHA256(LINK_SECRET, "cal1." + base64url(payload) + "." + salt)
// The salt is per person in D1 (calendar_feeds, migration 0028) and never in the link, so
// "Reset the link" (a new salt) turns off every older link at once. The "cal1." domain keeps
// a feed token from ever passing as a /go token and the other way round.
import { bandCalendarEvents } from './band-member.js';
import { fold, linkEvent } from './calendar-links.js';
import { bandOn, isBandMember } from './band-rota.js';
import { isGuestKey } from '#lib/worship-access.js';
import { getHubSettings } from './hub-settings.js';
import type { Checklist, Setup } from '#lib/rota-types.js';
import { calendarEvents } from '#lib/team.js';
import { addedJobTeams } from '#lib/team-reach.js';
import type { Shoot } from '#lib/shoots.js';
import { myUpcomingShoots } from './shoots.js';
import { liveMeetings, meetingsFor, personalReader, rsvpsFor, type Meeting } from './meetings.js';
import { plainNote } from '#lib/meetings.js';
import { addDays, getMeta, listChecklists, listPeople, servicesInRange, sundaysFor } from './db.js';
import { fromB64, hmacKey, toB64 } from './go-links.js';
import { planEvents } from './newcomer.js';
import { myUpcomingEvents, type MyEvent } from './events.js';
import { publicOrigin, type OriginEnv } from './origin.js';
import { rowOf, teamCards } from './team-part.js';
import { toCard } from './team-sundays.js';
import { icsText } from '#lib/ics.js';

export interface FeedEnv extends OriginEnv {
	LINK_SECRET?: string;
}

const VERSION = 1;
const DOMAIN = 'cal1.';
const MAX_TOKEN = 400;
/** A feed link works this long after it was made; opening /my makes a fresh one. */
export const FEED_LIFE_DAYS = 730;
/** How far back the feed keeps past Sundays (so last week's stays in the calendar). */
const PAST_DAYS = 28;
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- the salt ----------

function newSalt(): string {
	const b = new Uint8Array(18);
	crypto.getRandomValues(b);
	return toB64(b);
}

export async function feedSalt(db: D1Database, rota: string): Promise<string | null> {
	const r = await db
		.prepare(`SELECT salt FROM calendar_feeds WHERE rota = ?`)
		.bind(rota)
		.first<{ salt: string }>();
	return r?.salt ?? null;
}

/** The person's salt, made on first use. */
export async function ensureSalt(db: D1Database, rota: string, now = new Date()): Promise<string> {
	const have = await feedSalt(db, rota);
	if (have) return have;
	await db
		.prepare(
			`INSERT INTO calendar_feeds (rota, salt, created_at) VALUES (?, ?, ?) ON CONFLICT (rota) DO NOTHING`
		)
		.bind(rota, newSalt(), now.toISOString())
		.run();
	return (await feedSalt(db, rota))!;
}

/** Whether this person's feed reminds them the evening before (Settings; off to start). */
export async function feedReminder(db: D1Database, rota: string): Promise<boolean> {
	const r = await db
		.prepare(`SELECT remind FROM calendar_feeds WHERE rota = ?`)
		.bind(rota)
		.first<{ remind: number }>();
	return !!r?.remind;
}

export async function setFeedReminder(db: D1Database, rota: string, on: boolean): Promise<void> {
	await ensureSalt(db, rota);
	await db
		.prepare(`UPDATE calendar_feeds SET remind = ? WHERE rota = ?`)
		.bind(on ? 1 : 0, rota)
		.run();
}

/** "Reset the link": a new salt, so every older link answers 404 from now on. */
export async function resetSalt(db: D1Database, rota: string, now = new Date()): Promise<void> {
	await db
		.prepare(
			`INSERT INTO calendar_feeds (rota, salt, created_at) VALUES (?, ?, ?)
			 ON CONFLICT (rota) DO UPDATE SET salt = excluded.salt, created_at = excluded.created_at`
		)
		.bind(rota, newSalt(), now.toISOString())
		.run();
}

// ---------- sign and verify ----------

async function sign(secret: string, body: string, salt: string): Promise<string> {
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(`${DOMAIN}${body}.${salt}`)
	);
	return toB64(new Uint8Array(sig));
}

export async function signFeedToken(
	secret: string,
	person: string,
	salt: string,
	exp: number
): Promise<string> {
	const body = toB64(enc.encode(JSON.stringify([VERSION, person, exp])));
	return `${body}.${await sign(secret, body, salt)}`;
}

/**
 * The person a feed token is for, or null (bad shape, bad signature, reset, expired). The
 * salt is read only after the payload parses; nothing is written for any caller.
 */
export async function verifyFeedToken(
	secret: string | undefined,
	token: string,
	saltFor: (person: string) => Promise<string | null>,
	now = Date.now()
): Promise<string | null> {
	if (!secret || token.length > MAX_TOKEN) return null;
	const parts = token.split('.');
	if (parts.length !== 2) return null;
	const raw = fromB64(parts[0]);
	const sig = fromB64(parts[1]);
	if (!raw || !sig || sig.length !== 32) return null;
	let v: unknown;
	try {
		v = JSON.parse(dec.decode(raw));
	} catch {
		return null;
	}
	if (
		!Array.isArray(v) ||
		v.length !== 3 ||
		v[0] !== VERSION ||
		typeof v[1] !== 'string' ||
		!v[1] ||
		typeof v[2] !== 'number' ||
		!Number.isFinite(v[2])
	)
		return null;
	const salt = await saltFor(v[1]);
	if (!salt) return null;
	const good = await crypto.subtle.verify(
		'HMAC',
		await hmacKey(secret, 'verify'),
		sig,
		enc.encode(`${DOMAIN}${parts[0]}.${salt}`)
	);
	if (!good || v[2] * 1000 <= now) return null;
	return v[1];
}

export interface FeedLinks {
	/** https://.../cal/<token>.ics: to copy into Google Calendar or Outlook. */
	https: string;
	/** webcal://.../cal/<token>.ics: opens the phone's calendar app to subscribe. */
	webcal: string;
}

/** The person's feed addresses, or null when LINK_SECRET or the hub address is not set. */
export async function feedLinks(
	env: FeedEnv,
	db: D1Database,
	rota: string,
	requestUrl?: URL | string,
	now = Date.now()
): Promise<FeedLinks | null> {
	const origin = publicOrigin(env, requestUrl);
	if (!env.LINK_SECRET || !origin || !rota) return null;
	const salt = await ensureSalt(db, rota, new Date(now));
	// The expiry counts from the start of the (UTC) day, so the link is the same all day: a page
	// that shows it reads as unchanged between visits, and Back keeps its copy without a reload
	// (docs/PERFORMANCE.md "Back and Forward, 2026-12-10"). It still lasts at least FEED_LIFE_DAYS - 1.
	const exp = (Math.floor(now / 86_400_000) + FEED_LIFE_DAYS) * 86_400;
	const token = await signFeedToken(env.LINK_SECRET, rota, salt, exp);
	const https = `${origin}/cal/${token}.ics`;
	return { https, webcal: https.replace(/^https?:/, 'webcal:') };
}

// ---------- the calendar ----------

/** New York's rules since 2007, so the TZID in each event has its definition beside it. */
const NEW_YORK = [
	'BEGIN:VTIMEZONE',
	'TZID:America/New_York',
	'BEGIN:DAYLIGHT',
	'TZOFFSETFROM:-0500',
	'TZOFFSETTO:-0400',
	'TZNAME:EDT',
	'DTSTART:20070311T020000',
	'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
	'END:DAYLIGHT',
	'BEGIN:STANDARD',
	'TZOFFSETFROM:-0400',
	'TZOFFSETTO:-0500',
	'TZNAME:EST',
	'DTSTART:20071104T020000',
	'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
	'END:STANDARD',
	'END:VTIMEZONE'
];

/**
 * One VEVENT for a Creative shoot the person holds a spot on: title, place and their own job.
 * Never anyone else's name. Ends at the shoot's end time, else two hours after it starts.
 */
export function shootEvent(s: Shoot, rota: string, stamp: string): string | null {
	const mine = s.claims.find((c) => c.person === rota);
	if (!mine || s.status === 'archived') return null;
	return shootVevent(s, mine.job, stamp);
}

/** A shoot as an entry, with the person's job when they hold one. One UID per shoot. */
function shootVevent(s: Shoot, job: string, stamp: string): string {
	const ymd = s.date.replaceAll('-', '');
	const hm = (t: string, add = 0) => {
		const [h, m] = t.split(':').map(Number);
		const total = Math.min(h * 60 + m + add, 23 * 60 + 59);
		return `${ymd}T${String(Math.floor(total / 60)).padStart(2, '0')}${String(total % 60).padStart(2, '0')}00`;
	};
	return [
		'BEGIN:VEVENT',
		`UID:shoot-${s.id}@crestview-media-hub`,
		`DTSTAMP:${stamp}`,
		`DTSTART;TZID=America/New_York:${hm(s.start)}`,
		`DTEND;TZID=America/New_York:${s.endTime ? hm(s.endTime) : hm(s.start, 120)}`,
		`SUMMARY:${icsText(`Crestview: Shoot${job ? ` (${job})` : ''}, ${s.title}`)}`,
		...(s.place ? [`LOCATION:${icsText(s.place)}`] : []),
		'END:VEVENT'
	].join('\r\n');
}

/**
 * One VEVENT for an event off the Sunday grid the person holds a place on (docs/REFERENCE.md "Events
 * rota"): its title, their own roles, times and room. Never anyone else's name, and never the
 * event's notes (free text a lead wrote). Ends at its end time, else two hours after it starts.
 */
export function myEventEvent(m: MyEvent, stamp: string): string {
	const e = m.event;
	const ymd = e.date.replaceAll('-', '');
	const hm = (t: string, add = 0) => {
		const [h, min] = t.split(':').map(Number);
		const total = Math.min(h * 60 + min + add, 23 * 60 + 59);
		return `${ymd}T${String(Math.floor(total / 60)).padStart(2, '0')}${String(total % 60).padStart(2, '0')}00`;
	};
	const roles = m.roles.length ? ` (${m.roles.join(', ')})` : '';
	return [
		'BEGIN:VEVENT',
		`UID:event-${e.id}@crestview-media-hub`,
		`DTSTAMP:${stamp}`,
		`DTSTART;TZID=America/New_York:${hm(e.start)}`,
		`DTEND;TZID=America/New_York:${e.endTime ? hm(e.endTime) : hm(e.start, 120)}`,
		`SUMMARY:${icsText(`Crestview: ${e.title}${roles}`)}`,
		...(e.place ? [`LOCATION:${icsText(e.place)}`] : []),
		'END:VEVENT'
	].join('\r\n');
}

/** One VEVENT for a team meeting or rehearsal: its title, times, place and note. */
export function meetingEvent(m: Meeting, stamp: string): string {
	const at = (t: string) => `${m.date.replaceAll('-', '')}T${t.replace(':', '')}00`;
	const note = plainNote(m.note);
	return [
		'BEGIN:VEVENT',
		`UID:meeting-${m.slug}@crestview-media-hub`,
		`DTSTAMP:${stamp}`,
		`DTSTART;TZID=America/New_York:${at(m.start)}`,
		`DTEND;TZID=America/New_York:${at(m.end)}`,
		`SUMMARY:${icsText(`Crestview: ${m.title}`)}`,
		...(m.place ? [`LOCATION:${icsText(m.place)}`] : []),
		...(note ? [`DESCRIPTION:${icsText(note)}`] : []),
		'END:VEVENT'
	].join('\r\n');
}

const stampOf = (now: Date) =>
	now
		.toISOString()
		.replace(/[-:]/g, '')
		.replace(/\.\d+Z$/, 'Z');

/** One VEVENT as a whole calendar file (a download). `build` gets the stamp; null stays null. */
export function oneEventCalendar(
	build: (stamp: string) => string | null,
	now = new Date()
): string | null {
	const event = build(stampOf(now));
	if (!event) return null;
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Crestview Media Team//Hub//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		...NEW_YORK,
		...event.split('\r\n'),
		'END:VCALENDAR',
		''
	]
		.map(fold)
		.join('\r\n');
}

/** Marks an entry as not taken yet (an ask, an open spot): a later file with its UID settles it. */
const tentative = (event: string) => event.replace('END:VEVENT', 'STATUS:TENTATIVE\r\nEND:VEVENT');

/** A shoot with a spot still open, for the email that offers it. */
export function openShootCalendar(s: Shoot, now = new Date()): string | null {
	return oneEventCalendar((stamp) => tentative(shootVevent(s, '', stamp)), now);
}

/** An event with a place still open: no role, no notes. */
export function openEventCalendar(event: MyEvent['event'], now = new Date()): string | null {
	return oneEventCalendar((stamp) => tentative(myEventEvent({ event, roles: [] }, stamp)), now);
}

/** A whole-day entry of the person's own (standby, a first Sunday): the words and nothing else. */
export function dayCalendar(
	date: string,
	kind: 'standby' | 'first',
	summary: string,
	now = new Date()
): string | null {
	const ymd = (d: string) => d.replaceAll('-', '');
	return oneEventCalendar(
		(stamp) =>
			[
				'BEGIN:VEVENT',
				`UID:${kind}-${date}@crestview-media-hub`,
				`DTSTAMP:${stamp}`,
				`DTSTART;VALUE=DATE:${ymd(date)}`,
				`DTEND;VALUE=DATE:${ymd(addDays(date, 1))}`,
				`SUMMARY:${icsText(`Crestview: ${summary}`)}`,
				'END:VEVENT'
			].join('\r\n'),
		now
	);
}

/** One meeting as a download ("Add to my calendar"). */
export function meetingCalendar(m: Meeting, now = new Date()): string {
	return oneEventCalendar((stamp) => meetingEvent(m, stamp), now) ?? '';
}

/** The meetings a person's feed carries: the ones meant for them, less any they declined,
 *  plus any they said yes to. */
async function feedMeetings(db: D1Database, rota: string, today: string): Promise<Meeting[]> {
	const [mine, all, answers] = await Promise.all([
		personalReader(db, rota, ['volunteer'], today).then((r) => meetingsFor(db, r, today)),
		liveMeetings(db),
		rsvpsFor(db, rota)
	]);
	const forMe = new Set(mine.map((m) => m.slug));
	return all.filter((m) => {
		const answer = answers.get(m.slug);
		return m.date >= today && answer !== 'no' && (forMe.has(m.slug) || answer === 'yes');
	});
}

/** The whole feed from already-loaded rows: pure, for tests. Away rows are left out. */
export function feedCalendar(
	rows: Awaited<ReturnType<typeof sundaysFor>>,
	rota: string,
	setup: Setup | null,
	lists: Checklist[],
	today: string,
	now = new Date(),
	shoots: Shoot[] = [],
	meetings: Meeting[] = [],
	/** Ready-made VEVENTs from other parts of the hub (a planned first Sunday: newcomer.ts). */
	extra: string[] = [],
	/** The hub's address and their reminder choice: every entry's link (calendar-links.ts). */
	link: { origin: string; remind?: boolean } = { origin: '' }
): string {
	const stamp = stampOf(now);
	const events = rows
		.map((r) => toCard(r.service, rota, setup, lists, today))
		.filter((c) => c.jobs.length && !c.away)
		.flatMap((c) => calendarEvents(c, stamp));
	const shootEvents = shoots
		.map((s) => shootEvent(s, rota, stamp))
		.filter((e): e is string => e !== null);
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Crestview Media Team//Hub//EN',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		'X-WR-CALNAME:Crestview: my Sundays',
		'X-WR-TIMEZONE:America/New_York',
		'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
		'X-PUBLISHED-TTL:PT6H',
		...NEW_YORK,
		...[
			...events,
			...shootEvents,
			...meetings.map((m) => meetingEvent(m, stamp)),
			...extra
		].flatMap((e) => linkEvent(e, link).split('\r\n')),
		'END:VCALENDAR',
		''
	]
		.map(fold)
		.join('\r\n');
}

/**
 * The person's own places in a team added in the hub (team-part.ts), and nobody else's. With no
 * such team nothing is read, and with no such place the feed is the same file, byte for byte. The
 * entry is named by the row and the job's key, so a renamed job changes it and never adds another.
 */
async function teamPlaceEvents(
	db: D1Database,
	rota: string,
	today: string,
	stamp: string
): Promise<string[]> {
	if (!addedJobTeams().length) return [];
	const rows = await servicesInRange(db, addDays(today, -PAST_DAYS), addDays(today, 366));
	const cards = await teamCards(db, rows, rota, today);
	return cards.flatMap((c) => calendarEvents({ ...c, id: rowOf(c.id) }, stamp));
}

/** The feed for a person still on the Roster, else null (404). */
export async function buildFeed(
	db: D1Database,
	rota: string,
	today: string,
	now = new Date(),
	origin = ''
): Promise<string | null> {
	const link = { origin, remind: await feedReminder(db, rota) };
	// Someone off the Roster (`guest:<sign-in id>`, flow audit 2026-12-11): their band seats only,
	// and only while they are a live band member and the band rota is on. Nothing from the rota.
	if (isGuestKey(rota)) return guestFeed(db, rota, today, now, link);
	const people = await listPeople(db);
	if (!people.some((p) => p.rota === rota)) return null;
	const [meta, lists, rows, shoots, meetings] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		sundaysFor(db, rota, addDays(today, -PAST_DAYS), 80),
		myUpcomingShoots(db, rota, today, PAST_DAYS),
		feedMeetings(db, rota, today)
	]);
	const stamp = now
		.toISOString()
		.replace(/[-:]/g, '')
		.replace(/\.\d+Z$/, 'Z');
	const first = await planEvents(db, rota, addDays(today, -PAST_DAYS), stamp);
	// Events off the Sunday grid: only the person's own places (myUpcomingEvents).
	const mine = (await myUpcomingEvents(db, rota, addDays(today, -PAST_DAYS)).catch(() => [])).map(
		(m) => myEventEvent(m, stamp)
	);
	// The person's own worship band seats (step 3 of the band rota), only while bandRota is on.
	const band = bandOn(await getHubSettings(db))
		? await bandCalendarEvents(db, rota, today, addDays(today, 8 * 7 - 1), stamp).catch(() => [])
		: [];
	const places = await teamPlaceEvents(db, rota, today, stamp).catch(() => []);
	return feedCalendar(
		rows,
		rota,
		meta?.setup ?? null,
		lists,
		today,
		now,
		shoots,
		meetings,
		[...first, ...mine, ...band, ...places],
		link
	);
}

/** A band member off the Roster: their own band seats, else null (404). */
async function guestFeed(
	db: D1Database,
	key: string,
	today: string,
	now: Date,
	link: { origin: string; remind?: boolean }
): Promise<string | null> {
	if (!bandOn(await getHubSettings(db))) return null;
	if (!(await isBandMember(db, key))) return null;
	const stamp = stampOf(now);
	const band = await bandCalendarEvents(db, key, today, addDays(today, 8 * 7 - 1), stamp).catch(
		() => []
	);
	return feedCalendar([], key, null, [], today, now, [], [], band, link);
}

type CalendarCard = Parameters<typeof calendarEvents>[0];

/** One person's jobs on one Sunday as a calendar file (the Friday reminder's attachment), or
 *  null with no job. The same events as their feed carries for that day. */
export function cardCalendar(
	/** More than one when the date has a special beside its Sunday. */
	card: CalendarCard | readonly CalendarCard[],
	now = new Date(),
	/** A cover ask: not theirs yet. */
	asked = false
): string | null {
	const cards = [card].flat().filter((c) => c.jobs.length);
	if (!cards.length) return null;
	return oneEventCalendar((stamp) => {
		const events = cards.flatMap((c) => calendarEvents(c, stamp));
		return (asked ? events.map(tentative) : events).join('\r\n') || null;
	}, now);
}

/** The attachment part of an email, or nothing. */
export const calendarFile = (filename: string, content: string | null | undefined) =>
	content ? { attachments: [{ filename, contentType: 'text/calendar' as const, content }] } : {};
