// Creative emails from the hub (docs/CREATIVE-SPLIT-PLAN.md step 6, docs/REFERENCE.md "Creative
// emails", docs/SWITCH.md "Creative emails"; `creative_mail`, migration 0185). Two things only:
//
// - The Creative week email: every Wednesday from 9 in church time, to Creative people who may
//   open the board: their own Photo and Video Sundays over the next four weeks, the open Sundays
//   (cover), and the open shoots in the seven days from that Wednesday when there are any. Nothing
//   to say, nothing sent. A linked child with no address of their own gets it at the guardian's.
// - Creative leader alerts, to the Creative leads only: a Photo or Video "I can't make it", a
//   Photo or Video holder marked away, a problem reported on photo or video gear, a check-in or
//   training answer a Creative-only person sent in the hub (creative-forms.ts). Enquiries are
//   step 4's (hub-mail.ts), never repeated here.
//
// Off unless the Worker secret CREATIVE_EMAILS is exactly "on" AND a sender is configured
// (mail.ts): off, nothing is read, written or sent. Called only from the 5-minute pull and never
// throws. Each email is claimed by one guarded insert first, so it goes once. Never logs a name,
// an address or a body. Words carry first names only.
import { jobName } from '#lib/catalog.js';
import { publishedShare } from './email-controls.js';
import type { ShareBlock } from './email-kit.js';
import { dueNow, type Words } from '#lib/email-controls.js';
import { fillTokens, paragraphs } from '#lib/email-templates.js';
import { publishedWords, readControls } from './email-controls.js';
import { can } from '#lib/capabilities.js';
import { isBareEmail } from '#lib/contact-link.js';
import { churchTime, isQuiet } from '#lib/push-rules.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { gearHref } from '#lib/gear.js';
import { OPEN_JOBS_PATH } from './hub-paths.js';
import { weekdayOf } from './mail-words.js';
import { serviceOn } from '#lib/service-words.js';
import type { Person, SlotKey, Slots } from '#lib/rota-types.js';
import { allSlots } from '#lib/slots.js';
import { slotTeam } from '#lib/rota-teams.js';
import { addDays, listPeople, servicesInRange } from './db.js';
import { creativeCover } from './email-preview-data.js';
import { creativeLine, type CreativeCover } from './email-previews.js';
import { oneEventCalendar, shootEvent } from './calendar-feed.js';
import {
	button,
	eventCard,
	eyebrow,
	fineprint,
	firstName,
	layout,
	monthDay,
	note,
	para,
	sectionTitle,
	title,
	type HeroPicture,
	type MailBlock
} from './email-kit.js';
import { childFirstName, guardianAddress, linksOfChild } from './guardians.js';
import { mailTransport, sendMail, type Mail, type MailDeps, type MailEnv } from './mail.js';
import { publicOrigin, type OriginEnv } from './origin.js';
import { emailHero, libraryHero } from './email-hero.js';
import { oneClickLink, stopKey, stopLink, stoppedFor } from './mail-optout.js';
import type { Shoot } from '#lib/shoots.js';
import { listShoots } from './shoots.js';
import { accessByEmail, accessForChild } from './sign-in-access.js';
import { SCHEDULE_DESK } from '#lib/schedule-link.js';

export const CREATIVE_FROM_NAME = 'Crestview Creative team';
export const WEEK_WEEKDAY = 3; // Wednesday, as the AV Wednesday email
export const WEEK_FROM_HOUR = 9;
export const WEEK_TO_HOUR = 20;
/** Sends per pull: the rest go with the next one. */
export const PER_RUN = 20;
const TRIES = 3;
const RETRY_GAP_MS = 15 * 60_000;
/** An alert about something older than this is never sent. */
const ALERT_WITHIN_MS = 48 * 60 * 60_000;

export interface CreativeMailEnv extends MailEnv, OriginEnv {
	REALTIME_URL?: string;
	/** Signs the "stop these emails" links (mail-optout.ts); unset = no link. */
	LINK_SECRET?: string;
	CREATIVE_EMAILS?: string;
	ADMIN_EMAILS?: string;
}

export const creativeEmailsOn = (env: CreativeMailEnv): boolean => env.CREATIVE_EMAILS === 'on';

const key = (s: string) => s.trim().toLowerCase();

// ---------- who ----------

export interface CreativeReader {
	/** The rota name, or the address for someone off the Roster: the once-only key. */
	person: string;
	rota: string;
	to: string;
	/** Set when the email goes to a guardian: the child's first name. */
	child?: string;
}

interface Subject {
	subject: string;
	kind: 'rota' | 'email';
}

async function subjects(db: D1Database, leadsOnly: boolean): Promise<Subject[]> {
	const [rows, grants] = await Promise.all([
		db
			.prepare(
				`SELECT subject, kind FROM team_members
				 WHERE team = 'creative' AND revoked_at IS NULL ${leadsOnly ? `AND level = 'lead'` : ''}`
			)
			.all<Subject>(),
		db
			.prepare(
				`SELECT subject, kind FROM role_grants WHERE role = 'creativeLead' AND revoked_at IS NULL`
			)
			.all<Subject>()
	]);
	return [...rows.results, ...grants.results];
}

/**
 * Who the shoot-week email may go to: the Creative rota and the stored Creative members and leads,
 * each only if the hub would let them open the shoot board. Their own address; a linked child with
 * none gets the guardian's (recipient rules of contract 1.13). Nobody twice.
 */
export async function creativeReaders(
	db: D1Database,
	env: CreativeMailEnv
): Promise<CreativeReader[]> {
	const [people, stored] = await Promise.all([listPeople(db), subjects(db, false)]);
	const byRota = new Map(people.map((p) => [key(p.rota), p]));
	const byEmail = new Map(people.filter((p) => p.email.trim()).map((p) => [key(p.email), p]));
	const found = new Map<string, Person | string>();
	for (const p of people) if (p.creativeRota) found.set(key(p.rota), p);
	for (const s of stored) {
		const p = s.kind === 'rota' ? byRota.get(key(s.subject)) : byEmail.get(key(s.subject));
		if (p) found.set(key(p.rota), p);
		else if (s.kind === 'email') found.set(key(s.subject), key(s.subject));
	}
	const out: CreativeReader[] = [];
	for (const who of found.values()) {
		const rota = typeof who === 'string' ? '' : who.rota;
		const own = key(typeof who === 'string' ? who : who.email);
		if (own) {
			if (!isBareEmail(own)) continue;
			const access = await accessByEmail(db, own, env.ADMIN_EMAILS);
			if (!access || !can(access.roles, 'shoots.read')) continue;
			out.push({ person: rota || own, rota, to: own });
			continue;
		}
		const links = await linksOfChild(db, rota);
		if (!links.length) continue;
		const access = await accessForChild(db, rota, env.ADMIN_EMAILS);
		if (!access || !can(access.roles, 'shoots.read')) continue;
		for (const link of links) {
			const to = await guardianAddress(db, link);
			if (!to || !isBareEmail(to)) continue;
			out.push({ person: rota, rota, to, child: childFirstName(rota) });
			break;
		}
	}
	return out;
}

/** The Creative leads' addresses (the Media head included when a lead), each once. */
export async function creativeLeadAddresses(db: D1Database): Promise<string[]> {
	const [people, leads] = await Promise.all([listPeople(db), subjects(db, true)]);
	const byRota = new Map(people.map((p) => [key(p.rota), p.email]));
	const out = new Set<string>();
	for (const l of leads) {
		const a = key((l.kind === 'email' ? l.subject : byRota.get(key(l.subject))) ?? '');
		if (a && isBareEmail(a)) out.add(a);
	}
	return [...out];
}

// ---------- the shoot week ----------

export interface WeekShoot {
	id: string;
	date: string;
	start: string;
	title: string;
	place: string;
	spots: number;
	people: string[];
}

export interface WeekSlot {
	date: string;
	job: SlotKey;
	person: string;
}

export interface Week {
	from: string;
	shoots: WeekShoot[];
	/** Photo and Video holders on the Sundays of the next four weeks. */
	slots: WeekSlot[];
	/** Photo and Video Sundays in the next four weeks that still need someone. */
	open?: { date: string; job: SlotKey }[];
	/** Photo and Video cover over the next eight weeks (counts only). */
	cover?: CreativeCover;
	/** The shoots as stored, for a reader's own calendar file. Absent in hand-made weeks. */
	source?: Shoot[];
}

/** Every Creative place on a date: Photo, Video, a second of either, a Creative job added. */
const creativeSeats = (s: { slots: Slots }) =>
	allSlots(s.slots).filter((k) => slotTeam(k) === 'creative');

/** The next Wednesday on or after `day` (YYYY-MM-DD). */
export function weekFrom(day: string): string {
	const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
	return addDays(day, (WEEK_WEEKDAY - weekday + 7) % 7);
}

/**
 * The seven days from `from` for open shoots (done and archived left out), and the next four weeks
 * of Photo and Video Sundays (who holds them, which are open), with cover over eight weeks.
 */
export async function loadWeek(db: D1Database, from: string): Promise<Week> {
	const to = addDays(from, 6);
	const sundaysTo = addDays(from, 27);
	const [shoots, all] = await Promise.all([
		listShoots(db),
		servicesInRange(db, from, addDays(from, 55))
	]);
	const services = all.filter((s) => s.date <= sundaysTo);
	return {
		from,
		cover: creativeCover(all),
		open: services.flatMap((s) =>
			s.special
				? []
				: creativeSeats(s).flatMap((job) => {
						const v = s.slots[job];
						return v !== undefined && !v.trim() ? [{ date: s.date, job }] : [];
					})
		),
		source: shoots.filter((s) => s.status === 'open' && s.date >= from && s.date <= to),
		shoots: shoots
			.filter((s) => s.status === 'open' && s.date >= from && s.date <= to)
			.map((s) => ({
				id: s.id,
				date: s.date,
				start: s.start,
				title: s.title,
				place: s.place,
				spots: Math.max(0, s.needs - s.claims.length),
				people: s.claims.map((c) => key(c.person))
			})),
		slots: services.flatMap((s) =>
			creativeSeats(s).flatMap((job) =>
				s.slots[job] ? [{ date: s.date, job, person: s.slots[job] as string }] : []
			)
		)
	};
}

const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();

/** "Your Sundays", or "Your dates" when one is a special on another day. */
const yoursWords = (dates: string[]) =>
	`Your ${dates.every((d) => weekdayOf(d) === 'Sunday') ? 'Sunday' : 'date'}${dates.length === 1 ? '' : 's'}`;

/** What a Creative email can also carry: a hero picture and the reader's "stop these" page. */
export interface CreativeExtras {
	hero?: HeroPicture | null;
	unsubscribe?: string;
	oneClick?: string;
	settings?: string;
	/** The logo's address for a preview inside the hub (email-kit.ts `assets`). */
	assets?: string;
	/** The leaders' own subject, opening and closing (email-controls.ts). */
	words?: Words | null;
	/** The invite band: the shoot week only, never a leader's alert. */
	share?: ShareBlock | null;
}

/** One Creative email on the hub's email design (email-kit.ts). A guardian copy says who it is for. */
function creativeMail(
	to: string,
	subject: string,
	blocks: MailBlock[],
	o: {
		origin: string;
		label: string;
		preheader: string;
		footNote: string;
		tag: string;
		child?: string;
		extras?: CreativeExtras;
		action?: { url: string; name: string };
	}
): Mail {
	const words = o.extras?.words;
	const own = words ? fillTokens(words.subject, { subject }).trim() || subject : subject;
	const extra = (field?: string) =>
		paragraphs(field ?? '').map((p) => para(fillTokens(p, { subject })));
	const s = oneLine(o.child ? `For ${o.child}: ${own}` : own).slice(0, 150);
	// The opening goes after the label and heading, the closing at the end.
	const body = [
		...blocks.slice(0, 2),
		...extra(words?.intro),
		...blocks.slice(2),
		...extra(words?.closing)
	];
	const all = o.child
		? [note(`This email is for ${o.child}. You get it as their guardian.`), ...body]
		: body;
	const { html, text } = layout({
		subject: s,
		preheader: o.preheader,
		origin: o.origin,
		label: o.label,
		blocks: all,
		hero: o.extras?.hero,
		share: o.extras?.share,
		assets: o.extras?.assets,
		footNote: o.footNote,
		unsubscribe: o.extras?.unsubscribe,
		settings: o.extras?.settings,
		action: o.origin ? o.action : undefined
	});
	return {
		to,
		fromName: CREATIVE_FROM_NAME,
		subject: s,
		text,
		html,
		tag: o.tag,
		...(o.extras?.unsubscribe ? { unsubscribe: o.extras.unsubscribe } : {}),
		...(o.extras?.oneClick ? { oneClick: o.extras.oneClick } : {})
	};
}

/** The reader's own shoots this week as one calendar file, or null when they hold no spot. */
export function shootWeekCalendar(
	week: Week,
	reader: CreativeReader,
	now = new Date()
): string | null {
	if (!reader.rota || !week.source?.length) return null;
	const mine = week.source.filter((s) => s.claims.some((c) => c.person === reader.rota));
	if (!mine.length) return null;
	return oneEventCalendar(
		(stamp) =>
			mine
				.map((s) => shootEvent(s, reader.rota, stamp))
				.filter((e): e is string => e !== null)
				.join('\r\n') || null,
		now
	);
}

/** The Creative week email for one reader, or null when there is nothing in it for the team. */
export function shootWeekMail(
	week: Week,
	reader: CreativeReader,
	origin: string,
	extras: CreativeExtras = {}
): Mail | null {
	const me = key(reader.rota);
	const mine = week.slots.filter((s) => me && key(s.person) === me);
	const open = week.open ?? [];
	if (!week.shoots.length && !mine.length && !open.length) return null;
	const hello = reader.rota ? firstName(reader.rota) : '';
	const n = week.shoots.length;
	const board = origin ? `${origin}/my/shoots` : '';
	const ics = shootWeekCalendar(week, reader);
	const blocks: MailBlock[] = [
		eyebrow('Creative week'),
		title(n === 0 ? 'Your Creative week' : n === 1 ? 'A shoot this week' : `${n} shoots this week`),
		para(
			n === 0
				? `${hello ? `Hi ${hello}. ` : ''}Here is what is coming up for ${jobName('photo')} and ${jobName('video')}.`
				: `${hello ? `Hi ${hello}. ` : ''}${n === 1 ? 'There is a shoot' : 'There are shoots'} this week. Claim a spot on the shoot board: find the shoot and pick Photo or Video.`
		),
		...week.shoots.map((s) =>
			eventCard({
				date: s.date,
				start: s.start,
				title: s.title,
				place: s.place,
				mine: !!me && s.people.includes(me),
				status:
					me && s.people.includes(me)
						? 'You have a spot on this one.'
						: s.spots === 0
							? 'All spots are taken.'
							: `${s.spots} ${s.spots === 1 ? 'spot' : 'spots'} open.`
			})
		),
		...(board && n ? [button('Open the shoot board', board, { arrow: true })] : []),
		...(ics ? [fineprint('Your shoots are in the calendar file with this email.')] : []),
		...(mine.length
			? [
					sectionTitle(yoursWords(mine.map((s) => s.date))),
					para(mine.map((s) => `${SLOT_INFO[s.job].job} on ${monthDay(s.date)}`).join(', ') + '.')
				]
			: []),
		...(open.length
			? [
					sectionTitle('Sundays that need someone'),
					para(open.map((s) => `${SLOT_INFO[s.job].job} on ${monthDay(s.date)}`).join(', ') + '.'),
					...(origin
						? [button('See open jobs', `${origin}${OPEN_JOBS_PATH}`, { arrow: true })]
						: []),
					...(creativeLine(week.cover) ? [fineprint(creativeLine(week.cover) as string)] : [])
				]
			: []),
		para('Thank you for helping people see what God is doing here.', { muted: true })
	];
	const mail = creativeMail(
		reader.to,
		n === 0
			? 'Your Creative week'
			: n === 1
				? `This week's shoot: ${week.shoots[0].title}, ${monthDay(week.shoots[0].date)}`
				: `${n} shoots this week`,
		blocks,
		{
			origin,
			label: 'Creative team',
			preheader:
				n === 0
					? `Your ${jobName('photo')} and ${jobName('video')} Sundays and what needs cover.`
					: n === 1
						? `${week.shoots[0].title}, ${monthDay(week.shoots[0].date)}. Claim a spot on the shoot board.`
						: 'Claim a spot on the shoot board.',
			footNote: "You get this because you're on the Crestview Creative team.",
			tag: 'shoot-week',
			child: reader.child,
			extras,
			action: !board
				? undefined
				: n
					? { url: board, name: 'Open the shoot board' }
					: open.length
						? { url: `${origin}${OPEN_JOBS_PATH}`, name: 'See open jobs' }
						: { url: `${origin}/my`, name: 'Open My Schedule' }
		}
	);
	return ics
		? {
				...mail,
				attachments: [{ filename: 'shoots.ics', contentType: 'text/calendar', content: ics }]
			}
		: mail;
}

// ---------- leader alerts ----------

export interface Alert {
	kind: 'cant' | 'away' | 'fault' | 'form';
	ref: string;
	subject: string;
	text: string;
	path: string;
	/** The button's words: the page it opens. */
	button: string;
}

// The Schedule desk (the full rota's Edit switch; the old Creative Schedule page answers 308 there).
const SCHEDULE = SCHEDULE_DESK;

/** Photo or Video holders marked away: a state, not an event. */
async function awayClashes(db: D1Database, today: string): Promise<Alert[]> {
	const services = await servicesInRange(db, today, addDays(today, 56));
	return services.flatMap((s) =>
		creativeSeats(s).flatMap((job) => {
			const person = s.slots[job];
			if (!person || !s.away.some((a) => key(a) === key(person))) return [];
			const text = `${firstName(person)} is down for ${SLOT_INFO[job].job} on ${monthDay(s.date)} and is marked away.`;
			return [
				{
					kind: 'away' as const,
					ref: `${s.id}|${job}|${key(person)}`,
					subject: `Away clash: ${SLOT_INFO[job].job}, ${monthDay(s.date)}`,
					text,
					path: SCHEDULE,
					button: 'Open the Schedule'
				}
			];
		})
	);
}

/** What the leads should hear about, made since `since`. Read only. */
export async function creativeAlerts(
	db: D1Database,
	since: string,
	today: string
): Promise<Alert[]> {
	const [cant, faults, away, forms] = await Promise.all([
		db
			.prepare(
				`SELECT d.id, d.person, d.slot, s.date, s.special, s.note FROM declines d JOIN services s ON s.id = d.service_id
				 WHERE d.returned_at IS NULL AND d.at >= ? AND s.date >= ?
				 ORDER BY d.at`
			)
			.bind(since, today)
			.all<{
				id: string;
				person: string;
				slot: SlotKey;
				date: string;
				special: number;
				note: string;
			}>(),
		db
			.prepare(
				`SELECT f.id, f.gear_id, g.name FROM faults f JOIN gear g ON g.id = f.gear_id
				 WHERE g.job IN ('photo','video') AND f.state != 'fixed' AND f.archived_at IS NULL
				   AND f.created_at >= ? ORDER BY f.created_at`
			)
			.bind(since)
			.all<{ id: string; gear_id: string; name: string }>(),
		awayClashes(db, today),
		// Check-in and training answers a Creative-only person sent in the hub (creative-forms.ts).
		db
			.prepare(
				`SELECT id, person, kind FROM creative_forms WHERE seen_at IS NULL AND created_at >= ?
				 ORDER BY created_at`
			)
			.bind(since)
			.all<{ id: number; person: string; kind: string }>()
	]);
	return [
		...cant.results
			// Creative's own jobs only: an AV one is the AV leaders' alert (team-actions.ts).
			.filter((d) => slotTeam(d.slot) === 'creative')
			.map((d) => {
				const { job: name, service } = SLOT_INFO[d.slot];
				const special = !!d.special;
				// Photo and Video are for the whole day, so only a special or one service is named.
				const job =
					special || service !== 'Both services'
						? `${name}, ${serviceOn(service, { date: d.date, special, note: d.note })}`
						: name;
				return {
					kind: 'cant' as const,
					ref: d.id,
					subject: `Cover needed: ${job}, ${monthDay(d.date)}`,
					text: `${firstName(d.person)} can't make ${job} on ${monthDay(d.date)}.`,
					path: SCHEDULE,
					button: 'Open the Schedule'
				};
			}),
		...faults.results.map((f) => ({
			kind: 'fault' as const,
			ref: f.id,
			subject: `Problem reported: ${f.name}`,
			text: `A problem was reported with ${f.name}.`,
			// The item's own page shows the fault; the kit bag's address went to the shoot board.
			path: gearHref(f.gear_id),
			button: 'See the problem'
		})),
		...away,
		...forms.results.map((f) => ({
			kind: 'form' as const,
			ref: String(f.id),
			subject: `${firstName(f.person)} sent ${f.kind === 'training' ? 'what they can do' : 'a check-in'}`,
			text: `${firstName(f.person)} sent ${f.kind === 'training' ? `their ${jobName('photo')} and ${jobName('video')} training` : 'a check-in'} in the hub. It is with the Creative team on the People page.`,
			path: '/my/team/people?team=creative&view=roster',
			button: 'Open People'
		}))
	];
}

const ALERT_WORDS: Record<Alert['kind'], string> = {
	cant: 'Cover needed',
	away: 'Away clash',
	fault: 'Problem reported',
	form: 'New answer'
};

export const alertMail = (
	a: Alert,
	to: string,
	origin: string,
	extras: CreativeExtras = {}
): Mail =>
	creativeMail(
		to,
		a.subject,
		[
			eyebrow(ALERT_WORDS[a.kind]),
			title(a.subject),
			para(a.text),
			...(origin ? [button(a.button, `${origin}${a.path}`, { arrow: true })] : [])
		],
		{
			origin,
			label: 'Creative leaders',
			preheader: a.text,
			footNote: 'You get this as a leader of the Crestview Creative team.',
			tag: 'creative-alert',
			extras,
			action: { url: `${origin}${a.path}`, name: a.button }
		}
	);

// ---------- once each ----------

/** The one guarded insert (or a retry of a failed one). True = this run sends it. The table
 *  is shared with the hub's Friday reminder (friday-mail.ts, kind 'friday'). */
export async function claim(
	db: D1Database,
	kind: string,
	ref: string,
	person: string,
	now: Date
): Promise<boolean> {
	const at = now.toISOString();
	const r = await db
		.prepare(
			`INSERT INTO creative_mail (kind, ref, person, state, tries, tried_at, created_at)
			 VALUES (?1, ?2, ?3, 'sending', 1, ?4, ?4)
			 ON CONFLICT (kind, ref, person) DO UPDATE
			 SET state = 'sending', tries = tries + 1, tried_at = ?4
			 WHERE creative_mail.state = 'failed' AND creative_mail.tries < ?5
			   AND creative_mail.tried_at <= ?6`
		)
		.bind(kind, ref, person, at, TRIES, new Date(now.getTime() - RETRY_GAP_MS).toISOString())
		.run();
	return !!r.meta.changes;
}

export async function deliver(
	db: D1Database,
	env: MailEnv,
	kind: string,
	ref: string,
	person: string,
	mail: Mail,
	deps: MailDeps
): Promise<boolean> {
	const res = await sendMail(env, mail, deps);
	await db
		.prepare(`UPDATE creative_mail SET state = ? WHERE kind = ? AND ref = ? AND person = ?`)
		.bind(res.ok ? 'sent' : 'failed', kind, ref, person)
		.run();
	return res.ok;
}

/**
 * When the switch was first seen on. The first time, the away clashes that already exist are
 * marked seen, so switching on never sends a backlog.
 */
async function switchedOnSince(db: D1Database, now: Date): Promise<string> {
	const read = () =>
		db
			.prepare(`SELECT created_at FROM creative_mail WHERE kind = 'since'`)
			.first<{ created_at: string }>();
	const row = await read();
	if (row) return row.created_at;
	const at = now.toISOString();
	const seen = await awayClashes(db, churchTime(now).day);
	await db.batch([
		...seen.map((a) =>
			db
				.prepare(
					`INSERT OR IGNORE INTO creative_mail (kind, ref, person, state, tried_at, created_at)
					 VALUES ('away', ?1, '', 'seen', ?2, ?2)`
				)
				.bind(a.ref, at)
		),
		db
			.prepare(
				`INSERT OR IGNORE INTO creative_mail (kind, ref, person, state, tried_at, created_at)
				 VALUES ('since', '', '', 'seen', ?1, ?1)`
			)
			.bind(at)
	]);
	return (await read())?.created_at ?? at;
}

/** The 5-minute pull. Returns how many went. Never throws; off does nothing at all. */
export async function runCreativeMail(
	db: D1Database,
	env: CreativeMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	if (!creativeEmailsOn(env) || !mailTransport(env)) return 0;
	let sent = 0;
	try {
		const t = churchTime(now);
		const since = await switchedOnSince(db, now);
		const origin = publicOrigin(env);
		let left = PER_RUN;

		const controls = await readControls(db);
		if (!isQuiet(now) && controls['creative-alert'].enabled) {
			const recent = new Date(now.getTime() - ALERT_WITHIN_MS).toISOString();
			const alerts = await creativeAlerts(db, since > recent ? since : recent, t.day);
			const leads = alerts.length ? await creativeLeadAddresses(db) : [];
			const { results } = alerts.length
				? await db
						.prepare(`SELECT kind, ref FROM creative_mail WHERE state = 'seen'`)
						.all<{ kind: string; ref: string }>()
				: { results: [] };
			const seen = new Set(results.map((r) => `${r.kind} ${r.ref}`));
			const stopped = alerts.length ? await stoppedFor(db, 'leaders') : new Set<string>();
			const alertWords = alerts.length ? await publishedWords(db, 'creative-alert') : null;
			const alertHero = await libraryHero(db, origin, alertWords?.hero ?? '');
			for (const a of alerts) {
				if (seen.has(`${a.kind} ${a.ref}`)) continue;
				for (const to of leads) {
					if (left <= 0) return sent;
					if (stopped.has(stopKey(to))) continue;
					if (!(await claim(db, a.kind, a.ref, to, now))) continue;
					left--;
					const unsubscribe = await stopLink(env, origin, to, 'leaders');
					if (
						await deliver(
							db,
							env,
							a.kind,
							a.ref,
							to,
							alertMail(a, to, origin, {
								words: alertWords,
								hero: alertHero,
								unsubscribe,
								oneClick: oneClickLink(env, unsubscribe),
								settings: `${origin}/my/settings#email`
							}),
							deps
						)
					)
						sent++;
				}
			}
		}

		const weekly = controls['shoot-week'];
		if (weekly.enabled && dueNow('shoot-week', weekly, t) && t.hour < WEEK_TO_HOUR) {
			// Once a week even if a leader moves the day: the ref is the week's Wednesday.
			const ref = addDays(t.day, -((t.weekday - WEEK_WEEKDAY + 7) % 7));
			const words = await publishedWords(db, 'shoot-week');
			const week = await loadWeek(db, t.day);
			const [readers, stopped, hero] = await Promise.all([
				creativeReaders(db, env),
				stoppedFor(db, 'week'),
				libraryHero(db, origin, words?.hero ?? '').then(
					(chosen) => chosen ?? emailHero(db, origin, 'shoot-week')
				)
			]);
			for (const reader of readers) {
				if (left <= 0) break;
				if (stopped.has(stopKey(reader.person))) continue;
				const unsubscribe = await stopLink(env, origin, reader.person, 'week');
				const mail = shootWeekMail(week, reader, origin, {
					share: await publishedShare(db),
					words,
					hero,
					unsubscribe,
					oneClick: oneClickLink(env, unsubscribe),
					settings: `${origin}/my/settings#email`
				});
				if (!mail || !(await claim(db, 'week', ref, reader.person, now))) continue;
				left--;
				if (await deliver(db, env, 'week', ref, reader.person, mail, deps)) sent++;
			}
		}
	} catch (e) {
		console.error('[creative mail] did not run', (e as Error).name);
	}
	return sent;
}
