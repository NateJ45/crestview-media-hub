// Choir emails (docs/REFERENCE.md "Choir", docs/SWITCH.md "Band emails"). The choir has no rota, so
// these say what is true for everyone on the choir list (server/choir.ts) and nothing else:
//
// - `choir-welcome`: once, when someone is put on the list. Whoever is on it the first time this
//   runs is noted as welcomed and never emailed, so switching on greets nobody twice.
// - `choir-week`: the coming Sunday's date and service times, and the order of worship as item
//   TITLES only, only where the planner's file has been read (a Planning Center plan, an AI read
//   or no file at all draws no order section). Thursday from 9 unless a leader moves it.
// - `choir-monthly`: the month's Sundays with their times and how many team news posts the choir can
//   read from the last month. The 1st from 9 unless a leader moves it. Generic: no one's name.
//
// - `choir-cover`: once, to the person a choir member suggested when they said they can't sing that
//   Sunday (Nathan, 2026-12-19). It asks if they can, names nobody and gives no reason.
//
// Gated exactly like the band's emails: the hub setting `bandRota` AND the Worker secret
// BAND_EMAILS exactly "on" AND a hub mail sender (no new secret). Called only from the 5-minute
// pull; never throws; off does nothing. Every email goes through `sendToMember` (person setting
// `choir`, quiet hours, daily cap, once only, stop links) as "Crestview Worship". None of them is a
// phone notice: they are for reading, never for pushing. Never logs a name, address or body.
import { serviceName } from '#lib/catalog.js';
import { dueNow } from '#lib/email-controls.js';
import { churchTime } from '#lib/push-rules.js';
import { serviceTime, timeMinutes, withAmPm, type ServiceName } from '#lib/team.js';
import { addDays, getMeta, servicesInRange } from './db.js';
import { servicesOn } from '#lib/slots.js';
import type { Slots } from '#lib/rota-types.js';
import { bandEmailsOn, coverSpan, PER_RUN, SEND_TO_HOUR, type BandMailEnv } from './band-mail.js';
import { monthDay } from './email-kit.js';
import { bandOn } from './band-rota.js';
import { choirCover, choirWishes, listChoir } from './choir.js';
import { getHubSettings } from './hub-settings.js';
import { newsFor, readerFor } from './announcements.js';
import { stopKey } from './mail-optout.js';
import { WORSHIP_FROM_NAME, sendToMember, startRun, type Run } from './member-mail.js';
import {
	bandCoverBlocks,
	choirMonthlyBlocks,
	choirWeekBlocks,
	choirWelcomeBlocks
} from './member-blocks.js';
import type { ChoirService } from './member-blocks.js';
import { memberEmail } from './sunday-mail.js';
import { loadOrder } from './team-order.js';
import type { MailDeps } from './mail.js';

const CHOIR_PATH = '/worship-team';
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

const isSunday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 0;

/** The usual services on a date as the choir email draws them, the earlier one first. */
function timesFor(
	setup: Parameters<typeof serviceTime>[0],
	date: string,
	slots: Slots
): (ChoirService & { key: ServiceName })[] {
	const out: (ChoirService & { key: ServiceName; at: number })[] = [];
	for (const key of servicesOn(slots)) {
		const time = serviceTime(setup, key, date);
		if (time)
			out.push({ key, name: serviceName(key), time: withAmPm(time), at: timeMinutes(time) ?? 0 });
	}
	return out.sort((a, b) => a.at - b.at).map(({ at: _at, ...s }) => s);
}

/**
 * Welcome for someone newly on the list, once ever. The first time this runs, everyone already on
 * the list is noted as welcomed (line 'seed'), as the band's welcome does. A test send is claimed
 * apart (member-mail.ts), so seed that kind when testing.
 */
async function runWelcome(run: Run, people: string[], left: { n: number }): Promise<number> {
	const { db, now } = run;
	const kind = run.env.MAIL_TEST_TO?.trim() ? 'choir-welcome-test' : 'choir-welcome';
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
			['*', ...people.map((p) => stopKey(p))].map((p) =>
				insert.bind(kind, p, today, now.toISOString())
			)
		);
		return 0;
	}
	let sent = 0;
	for (const person of people) {
		if (left.n <= 0) break;
		const outcome = await sendToMember(run, {
			kind: 'choir-welcome',
			ref: 'ever',
			person,
			setting: 'choir',
			guardian: 'copy',
			fromName: WORSHIP_FROM_NAME,
			digest: {
				title: 'Welcome to the choir list',
				line: 'What the choir emails are.',
				path: CHOIR_PATH
			},
			build: (links) =>
				memberEmail({
					subject: 'Welcome to the choir list',
					preheader: 'What the choir emails are.',
					label: 'Choir',
					heading: 'Welcome to the choir list',
					blocks: choirWelcomeBlocks({ origin: links.origin }),
					why: 'You get this once, because a leader put you on the choir list.',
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

/** One email to each person suggested for a choir Sunday, checked again now (`choirCover`). */
async function runCover(run: Run, left: { n: number }): Promise<number> {
	let sent = 0;
	for (const w of await choirWishes(run.db, coverSpan(run.now))) {
		if (left.n <= 0) break;
		const could = await choirCover(run.db, w.date, w.person);
		if (!could.some((p) => p.person === w.suggested)) continue;
		const heading = `Can you sing on ${monthDay(w.date)}?`;
		const line = 'Someone in the choir cannot make it and thought of you.';
		const path = `/my/schedule/${w.date}`;
		const outcome = await sendToMember(run, {
			kind: 'choir-cover',
			ref: w.date,
			person: w.suggested,
			setting: 'choir',
			guardian: 'instead',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: heading, line, path },
			build: (links) =>
				memberEmail({
					subject: heading,
					preheader: line,
					label: 'Choir',
					heading,
					blocks: bandCoverBlocks({ origin: links.origin, line, path, choir: true }),
					why: 'You get this because you are on the choir list.',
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

/** The coming Sunday for everyone on the list: date, times, and titles from a read order file. */
async function runWeek(run: Run, people: string[], left: { n: number }): Promise<number> {
	const { db, now } = run;
	const today = churchTime(now).day;
	const [rows, meta] = await Promise.all([
		servicesInRange(db, today, addDays(today, 6)),
		getMeta(db)
	]);
	const row = rows.find((r) => !r.special && isSunday(r.date));
	const sunday = row?.date;
	// No Sunday known, or no service times set up: there is nothing true to say, so nothing goes.
	if (!row || !sunday || !meta?.setup) return 0;
	const services = timesFor(meta.setup, sunday, row.slots);
	if (!services.length) return 0;
	const order = await loadOrder(db, '', sunday);
	const orders: { service: string; titles: string[] }[] = [];
	if (order.date === sunday)
		for (const s of services) {
			const w = order.week[s.key];
			// Only a planner's file that was read by the code reader, or an order a leader shared in
			// the hub: never a plan, an AI read or the usual order, and only titles.
			if (!w || (w.from !== 'document' && w.from !== 'hub') || w.byAi) continue;
			const titles = w.order.sections
				.flatMap((x) => x.items.map((i) => i.title.trim()))
				.filter(Boolean);
			if (titles.length) orders.push({ service: s.name, titles });
		}
	const shown = services.map(({ name, time }) => ({ name, time }));
	const subject = `The choir this Sunday: ${new Date(`${sunday}T12:00:00Z`).toLocaleDateString(
		'en-US',
		{ month: 'long', day: 'numeric', timeZone: 'UTC' }
	)}`;
	const line = 'The date, the times and the order.';
	let sent = 0;
	for (const person of people) {
		if (left.n <= 0) break;
		const outcome = await sendToMember(run, {
			kind: 'choir-week',
			ref: sunday,
			person,
			setting: 'choir',
			guardian: 'copy',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: subject, line, path: CHOIR_PATH },
			build: (links) =>
				memberEmail({
					subject,
					preheader: line,
					label: 'Choir',
					heading: subject,
					blocks: choirWeekBlocks({ origin: links.origin, date: sunday, services: shown, orders }),
					why: 'You get this because a leader put you on the choir list.',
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

/** The month's Sundays and times, and how many news posts the choir has had this month. */
async function runMonthly(run: Run, people: string[], left: { n: number }): Promise<number> {
	const { db, now } = run;
	const t = churchTime(now);
	const month = t.day.slice(0, 7);
	const [rows, meta, reader] = await Promise.all([
		servicesInRange(db, `${month}-01`, `${month}-31`),
		getMeta(db),
		// Someone off the rota reads worship news only: the same reader a worship guest gets.
		readerFor(db, null, ['guest', 'worship:member'], t.day)
	]);
	if (!meta?.setup) return 0;
	const dates = [...new Set(rows.filter((r) => !r.special && isSunday(r.date)).map((r) => r.date))];
	const sundays = dates
		.map((date) => ({
			date,
			services: timesFor(
				meta.setup,
				date,
				rows.find((r) => !r.special && r.date === date)!.slots
			).map(({ name, time }) => ({ name, time }))
		}))
		.filter((s) => s.services.length);
	if (!sundays.length) return 0;
	const since = new Date(now.getTime() - 31 * 86_400_000).toISOString();
	const news = (await newsFor(db, reader, null, t.day)).filter(
		(n) => n.publishedAt >= since
	).length;
	const monthName = MONTHS[Number(month.slice(5)) - 1] ?? '';
	const subject = `The choir in ${monthName}`;
	const line = "The month's Sundays and times.";
	let sent = 0;
	for (const person of people) {
		if (left.n <= 0) break;
		const outcome = await sendToMember(run, {
			kind: 'choir-monthly',
			ref: month,
			person,
			setting: 'choir',
			guardian: 'copy',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: subject, line, path: CHOIR_PATH },
			build: (links) =>
				memberEmail({
					subject,
					preheader: line,
					label: 'Choir',
					heading: subject,
					blocks: choirMonthlyBlocks({ origin: links.origin, monthName, sundays, news }),
					why: 'You get this because a leader put you on the choir list.',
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
 * The 5-minute pull. Returns how many emails went. Never throws; off (the hub setting or the secret)
 * does nothing at all, and nobody on the list means nothing to do.
 */
export async function runChoirMail(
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
		const people = (await listChoir(db)).map((m) => m.person);
		const left = { n: PER_RUN };
		if (run.controls['choir-welcome'].enabled && t.hour < SEND_TO_HOUR)
			total += await runWelcome(run, people, left);
		if (!people.length) return total;
		if (run.controls['choir-cover'].enabled) total += await runCover(run, left);
		const week = run.controls['choir-week'];
		if (week.enabled && dueNow('choir-week', week, t) && t.hour < SEND_TO_HOUR)
			total += await runWeek(run, people, left);
		const monthly = run.controls['choir-monthly'];
		if (monthly.enabled && dueNow('choir-monthly', monthly, t) && t.hour < SEND_TO_HOUR)
			total += await runMonthly(run, people, left);
	} catch (e) {
		console.error('[choir mail] did not run', (e as Error).name);
	}
	return total;
}
