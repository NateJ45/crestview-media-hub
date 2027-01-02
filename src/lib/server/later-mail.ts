// The leaders' summary and the emails that come round on a date (docs/REFERENCE.md "Member
// emails"). Called only from the 5-minute pull, each behind its own switch, through sendToMember.
// The summary carries counts and kinds only, never a name.
import { recentHousekeeping } from './av-housekeeping.js';
import { awayBlocks, datesBlocks, leadersBlocks, yearBlocks } from './member-blocks.js';
import { dueNow, type ControlKey } from '#lib/email-controls.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { churchTime } from '#lib/push-rules.js';
import { myYear } from '#lib/my-year.js';
import type { Service } from '#lib/rota-types.js';
import { servicesOn } from '#lib/slots.js';
import { jobsOf } from '#lib/team.js';
import { addDays, servicesInRange } from './db.js';
import { type MailBlock } from './email-kit.js';
import { weekdayOf } from './mail-words.js';
import { serviceOn } from '#lib/service-words.js';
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
import { listExtra } from './mail-extra.js';
import { oneClickLink, stopKey, stopLink, stoppedFor } from './mail-optout.js';
import { sendMail } from './mail.js';
import { FROM_NAME } from './member-mail.js';

export type LaterEnv = MemberMailEnv & {
	MAIL_LEADERS?: string;
	MAIL_DATES?: string;
	MAIL_POSTER?: string;
	MAIL_AWAY?: string;
	MAIL_YEAR?: string;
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
		/** The preview line, and the line in the Monday summary. */
		line: string;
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
		digest: { title: n.subject, line: n.line, path: '/my' },
		build: async (links) =>
			memberEmail({
				subject: n.subject,
				preheader: n.line,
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

/** "Coming up this month: 9 services on the schedule." A Sunday's row holds each of its services. */
async function monthLine(db: D1Database, day: string): Promise<string> {
	const rows = await servicesInRange(db, day, `${day.slice(0, 7)}-31`);
	const count = (s: Service) => (s.special ? 1 : servicesOn(s.slots, s.date).length);
	const n = rows.reduce((sum, s) => sum + count(s), 0);
	return `Coming up this month: ${n} ${n === 1 ? 'service' : 'services'} on the schedule.`;
}

/** This Monday's report as summary lines (open jobs are already in the queue's own count). */
async function mondayChecks(db: D1Database, day: string): Promise<[string, number][]> {
	const run = (await recentHousekeeping(db, 1))[0];
	if (!run || run.mode !== 'write' || run.weekOf !== day) return [];
	const c = run.counts;
	const lines: [string, number][] = [
		['rota-names', c.names],
		['rota-jobs', c.wrongJob],
		['rota-emails', c.emails],
		['rota-no-time', c.noTime],
		['rota-specials', c.tableProblems]
	];
	return lines.filter(([, n]) => n > 0);
}

/** Every morning from 8: what is waiting, as counts; on the 1st the month ahead too. (A job
 *  someone cannot make is its own alert: leader-alerts.ts.) */
async function summary(run: Run, env: LaterEnv): Promise<number> {
	const { db, now } = run;
	const { day, hour } = churchTime(now);
	const people = await leaders(run, env);
	// On a Monday the hub's housekeeping report joins the summary (only once the hub keeps the
	// rota: until then the Sheet sends its own).
	const checks = await mondayChecks(db, day);
	const found = checks.reduce((sum, [, n]) => sum + n, 0);
	let sent = 0;
	for (const p of people) {
		if (hour < run.controls.leaders.hour || !run.controls.leaders.enabled) continue;
		const items = await needsItems({}, db, p.roles, day);
		if (!items.length && !checks.length && !day.endsWith('-01')) continue;
		const counts = new Map<string, number>();
		for (const i of items) counts.set(i.kind, (counts.get(i.kind) ?? 0) + 1);
		const month = day.endsWith('-01') ? await monthLine(db, day) : '';
		sent += await post(run, {
			kind: 'leaders',
			ref: day,
			person: p.rota,
			setting: 'leaders',
			essential: true,
			subject: items.length
				? `${items.length} waiting on you`
				: found
					? 'Schedule checks for this week'
					: 'The month ahead',
			line: items.length
				? 'What needs a leader, as counts.'
				: found
					? 'What the Monday check found on the schedule.'
					: month,
			label: 'Leaders',
			blocks: (origin) => leadersBlocks({ origin, counts: [...counts, ...checks], month }),
			why: 'You get this as a leader, on mornings when something is waiting.'
		});
	}
	sent += await extraSummary(run, day, hour);
	return sent;
}

/** On the 1st, the month ahead to the extra addresses a leader typed (counts only, no names). */
async function extraSummary(run: Run, day: string, hour: number): Promise<number> {
	const control = run.controls.leaders;
	if (!day.endsWith('-01') || hour < control.hour || !control.enabled) return 0;
	const { db, env, origin } = run;
	const [extras, stopped, month] = await Promise.all([
		listExtra(db),
		stoppedFor(db, 'leaders'),
		monthLine(db, day)
	]);
	const kind = env.MAIL_TEST_TO?.trim() ? 'leaders-extra-test' : 'leaders-extra';
	let sent = 0;
	for (const e of extras) {
		const person = `extra:${e.id}`;
		if (stopped.has(stopKey(person))) continue;
		const claim = await db
			.prepare(
				`INSERT OR IGNORE INTO member_mail (kind, ref, person, state, day, created_at)
				 VALUES (?, ?, ?, 'sending', ?, ?)`
			)
			.bind(kind, day, person, day, run.now.toISOString())
			.run();
		if (!claim.meta.changes) continue;
		const unsubscribe = await stopLink(env, origin, person, 'leaders');
		const mail = memberEmail({
			subject: 'The month ahead on the media schedule',
			preheader: month,
			label: 'Schedule',
			heading: 'The month ahead',
			blocks: leadersBlocks({
				origin,
				counts: [],
				month,
				extra: true
			}),
			why: 'You get this because a leader added your address.',
			links: { origin, unsubscribe, oneClick: oneClickLink(env, unsubscribe) }
		});
		const res = await sendMail(
			env,
			{ fromName: FROM_NAME, tag: 'leaders-extra', ...mail, to: e.address },
			run.deps
		);
		await db
			.prepare(`UPDATE member_mail SET state = ? WHERE kind = ? AND ref = ? AND person = ?`)
			.bind(res.ok ? 'sent' : 'failed', kind, day, person)
			.run();
		if (res.ok) sent++;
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
			return jobs.length
				? [
						{
							date: r.date,
							jobs: jobs
								.map((j) => `${SLOT_INFO[j.slot].job}, ${serviceOn(j.service, r)}`)
								.join(' and ')
						}
					]
				: [];
		});
		const withDates = mine && lines.length > 0;
		if (!withDates && !poster) continue;
		sent += await post(run, {
			kind: 'dates',
			ref: month,
			person: p.rota,
			setting: 'week',
			essential: true,
			subject: withDates ? 'Your next three months' : 'Next month on the schedule',
			line: withDates ? 'Where you are down to serve.' : 'The month is ready to print.',
			label: 'Schedule',
			blocks: (origin) => {
				return datesBlocks({
					origin,
					month,
					dates: withDates ? lines.slice(0, 40) : [],
					subscribe: withDates
				});
			},
			why: 'You get this because you are on the schedule.'
		});
	}
	return sent;
}

async function away(run: Run): Promise<number> {
	const { day } = churchTime(run.now);
	if (!/-(03|06|09|12)-01$/.test(day)) return 0;
	let sent = 0;
	for (const p of onRota(run))
		sent += await post(run, {
			kind: 'away-ask',
			ref: day,
			person: p.rota,
			setting: 'week',
			essential: true,
			subject: 'Any dates you will be away?',
			line: 'Press the days on the month on My Schedule.',
			label: 'Schedule',
			blocks: (origin) => awayBlocks({ origin }),
			why: 'You get this four times a year while you are on the schedule.'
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
		if (!rows.some((r) => jobsOf(r, p.rota).length)) continue;
		// The number "Your year" shows (the button's page): today is not served yet at nine.
		const served = myYear(rows, p.rota, day).days.filter((d) => d.state === 'served');
		const otherDays = served.some((d) => weekdayOf(d.date) !== 'Sunday');
		sent += await post(run, {
			kind: 'year-end',
			ref: year,
			person: p.rota,
			setting: 'week',
			essential: true,
			subject: `Thank you for ${year}`,
			line: 'Your year with the team.',
			label: 'Thank you',
			blocks: (origin) => yearBlocks({ origin, year, served: served.length, otherDays }),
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
			if (on.away) sent += await away(run);
			if (on.year) sent += await yearEnd(run);
		}
		if (sent) console.log(`[later mail] sent ${sent}`);
		return sent;
	} catch (e) {
		console.error('[later mail] stopped', (e as Error).name);
		return 0;
	}
}
