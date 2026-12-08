// The leaders' summary and the emails that come round on a date (docs/REFERENCE.md "Member
// emails"). Called only from the 5-minute pull, each behind its own switch, through sendToMember.
// The summary carries counts and kinds only, never a name.
import { dueNow, type ControlKey } from '#lib/email-controls.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { churchTime } from '#lib/push-rules.js';
import { jobsOf } from '#lib/team.js';
import { addDays, servicesInRange } from './db.js';
import { feedLinks } from './calendar-feed.js';
import { button, fineprint, para, type MailBlock } from './email-kit.js';
import {
	kindOn,
	sendToMember,
	startRun,
	type MemberMailEnv,
	type Outgoing,
	type Run
} from './member-mail.js';
import type { MailDeps } from './mail.js';
import { needsItems } from './rail.js';
import { accessByEmail } from './sign-in-access.js';
import { memberEmail } from './sunday-mail.js';

export type LaterEnv = MemberMailEnv & {
	MAIL_LEADERS?: string;
	MAIL_DATES?: string;
	MAIL_POSTER?: string;
	MAIL_AWAY?: string;
	MAIL_YEAR?: string;
	AWAY_HUB?: string;
	ADMIN_EMAILS?: string;
};

async function post(
	run: Run,
	n: {
		kind: string;
		ref: string;
		person: string;
		setting: Outgoing['setting'];
		essential?: boolean;
		subject: string;
		label: string;
		blocks: (origin: string) => MailBlock[] | Promise<MailBlock[]>;
		why: string;
	}
): Promise<number> {
	const outcome = await sendToMember(run, {
		kind: n.kind,
		ref: n.ref,
		person: n.person,
		setting: n.setting,
		essential: n.essential,
		digest: { title: n.subject, line: '', path: '/my' },
		build: async (links) =>
			memberEmail({
				subject: n.subject,
				preheader: n.subject,
				label: n.label,
				heading: n.subject,
				blocks: await n.blocks(links.origin),
				why: n.why,
				links
			})
	});
	return outcome === 'sent' ? 1 : 0;
}

/** Roster people who work the AV Leaders desk. */
async function leaders(run: Run, env: LaterEnv) {
	const out: { rota: string; roles: readonly AnyRole[] }[] = [];
	for (const p of run.people) {
		const access = p.email ? await accessByEmail(run.db, p.email, env.ADMIN_EMAILS) : null;
		if (access && can(access.roles, 'rota.read', 'av'))
			out.push({ rota: p.rota, roles: access.roles });
	}
	return out;
}

/** Every morning from 8: what is waiting, as counts. Plus, at once, a job someone cannot make. */
async function summary(run: Run, env: LaterEnv): Promise<number> {
	const { db, now } = run;
	const { day, hour } = churchTime(now);
	const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
	const open = (
		await db
			.prepare(
				`SELECT d.id, d.slot, s.date FROM declines d JOIN services s ON s.id = d.service_id
				 WHERE d.at >= ? AND d.returned_at IS NULL AND s.date >= ?`
			)
			.bind(since, day)
			.all<{ id: string; slot: string; date: string }>()
	).results;
	const people = await leaders(run, env);
	let sent = 0;
	for (const p of people) {
		for (const d of open)
			sent += await post(run, {
				kind: 'leader-cant',
				ref: d.id,
				person: p.rota,
				setting: 'leaders',
				essential: true,
				subject: `${SLOT_INFO[d.slot as keyof typeof SLOT_INFO]?.job ?? 'A job'} is open on ${d.date}`,
				label: 'Leaders',
				blocks: (origin) => [
					para('Someone cannot make it.'),
					button('Find cover', `${origin}/admin`)
				],
				why: 'You get this as a leader.'
			});
		if (hour < run.controls.leaders.hour || !run.controls.leaders.enabled) continue;
		const items = await needsItems({}, db, p.roles, day);
		if (!items.length) continue;
		const counts = new Map<string, number>();
		for (const i of items) counts.set(i.kind, (counts.get(i.kind) ?? 0) + 1);
		const month: MailBlock[] = [];
		if (day.endsWith('-01')) {
			const rows = await servicesInRange(db, day, addDays(day, 31));
			month.push(para(`Coming up this month: ${rows.length} services on the rota.`));
		}
		sent += await post(run, {
			kind: 'leaders',
			ref: day,
			person: p.rota,
			setting: 'leaders',
			essential: true,
			subject: `${items.length} waiting on you`,
			label: 'Leaders',
			blocks: (origin) => [
				...[...counts].map(([kind, n]) => para(`${kind}: ${n}`)),
				...month,
				button('Open Needs you', `${origin}/admin`)
			],
			why: 'You get this as a leader, on mornings when something is waiting.'
		});
	}
	return sent;
}

const onRota = (run: Run) => run.people.filter((p) => p.status === 'On rota' || p.creativeRota);

/** The 25th, or the day a leader set: your own dates for three months. The month page link rides
 *  along. */
async function dates(run: Run, env: LaterEnv, forced: boolean): Promise<number> {
	const { db, now } = run;
	const t = churchTime(now);
	const { day } = t;
	if (!forced && !dueNow('dates', run.controls.dates, t)) return 0;
	const rows = await servicesInRange(db, addDays(day, 1), addDays(day, 100));
	const month = addDays(day, 10).slice(0, 7);
	const poster = kindOn(env, env.MAIL_POSTER);
	const mine = kindOn(env, env.MAIL_DATES);
	let sent = 0;
	for (const p of onRota(run)) {
		const lines = rows.flatMap((r) => {
			const jobs = jobsOf(r, p.rota);
			return jobs.length ? [`${r.date}: ${jobs.map((j) => SLOT_INFO[j.slot].job).join(', ')}`] : [];
		});
		const withDates = mine && lines.length > 0;
		if (!withDates && !poster) continue;
		sent += await post(run, {
			kind: 'dates',
			ref: month,
			person: p.rota,
			setting: 'week',
			essential: true,
			subject: withDates ? 'Your next three months' : 'Next month on the rota',
			label: 'Rota',
			blocks: async (origin) => {
				const feed = withDates ? await feedLinks(env, db, p.rota, undefined, now.getTime()) : null;
				return [
					...(withDates ? lines.slice(0, 40).map((l) => para(l)) : []),
					button('See the month to print', `${origin}/my/rota/month?month=${month}`),
					...(feed ? [fineprint(`Your calendar feed: ${feed.https}`)] : [])
				];
			},
			why: 'You get this because you are on the rota.'
		});
	}
	return sent;
}

async function away(run: Run, env: LaterEnv): Promise<number> {
	const { day } = churchTime(run.now);
	if (env.AWAY_HUB !== 'on' || !/-(03|06|09|12)-01$/.test(day)) return 0;
	let sent = 0;
	for (const p of onRota(run))
		sent += await post(run, {
			kind: 'away-ask',
			ref: day,
			person: p.rota,
			setting: 'week',
			essential: true,
			subject: 'Any dates you will be away?',
			label: 'Rota',
			blocks: (origin) => [
				para('Add them now and the next draft leaves them free.'),
				button('Add away dates', `${origin}/my/availability`)
			],
			why: 'You get this four times a year while you are on the rota.'
		});
	return sent;
}

async function yearEnd(run: Run): Promise<number> {
	const { day } = churchTime(run.now);
	if (!day.endsWith('-12-20')) return 0;
	const year = day.slice(0, 4);
	const rows = await servicesInRange(run.db, `${year}-01-01`, day);
	let sent = 0;
	for (const p of onRota(run)) {
		const served = new Set(rows.filter((r) => jobsOf(r, p.rota).length).map((r) => r.date)).size;
		if (!served) continue;
		sent += await post(run, {
			kind: 'year-end',
			ref: year,
			person: p.rota,
			setting: 'week',
			essential: true,
			subject: `Thank you for ${year}`,
			label: 'Thank you',
			blocks: () => [
				para(
					served === 1
						? 'You served one Sunday this year. Thank you.'
						: `You served ${served} Sundays this year. Thank you.`
				)
			],
			why: 'You get this once a year.'
		});
	}
	return sent;
}

export async function runLaterMail(
	db: D1Database,
	env: LaterEnv,
	now = new Date(),
	deps: MailDeps = {},
	/** A leader's "Send now": only the next three months, whatever the day. */
	force?: ControlKey
): Promise<number> {
	try {
		const on = {
			leaders: !force && kindOn(env, env.MAIL_LEADERS),
			dates: kindOn(env, env.MAIL_DATES) || kindOn(env, env.MAIL_POSTER),
			away: !force && kindOn(env, env.MAIL_AWAY),
			year: !force && kindOn(env, env.MAIL_YEAR)
		};
		const { hour } = churchTime(now);
		if (!Object.values(on).some(Boolean) || hour < 7 || hour >= 20) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		let sent = 0;
		if (on.leaders) sent += await summary(run, env);
		if (hour >= 9) {
			if (on.dates) sent += await dates(run, env, force === 'dates');
			if (on.away) sent += await away(run, env);
			if (on.year) sent += await yearEnd(run);
		}
		if (sent) console.log(`[later mail] sent ${sent}`);
		return sent;
	} catch (e) {
		console.error('[later mail] stopped', (e as Error).name);
		return 0;
	}
}
