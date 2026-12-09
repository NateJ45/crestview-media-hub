// The alerts the Sheet's script used to email to the leaders the moment something happens: "I can't
// make it", a check-in that needs a look, training answers, a Sunday problem (contract 1.17,
// docs/REFERENCE.md "Leader alerts"). Off unless the Worker secret MAIL_ALERTS is exactly "on" with
// the mail service. On, the hub tells the script to stay quiet (`silent`) and sends; if any send
// fails it asks the script to send instead (`leaderAlert`). In test mode the script still sends and
// the hub's copy goes to the test address. No contacts, away dates or who cannot come.
import { isBareEmail } from '#lib/contact-link.js';
import { button, monthDay, para } from './email-kit.js';
import { parseCoordinators } from './access.js';
import { getMeta, listPeople, servicesInRange, todayIso } from './db.js';
import { kindOn, FROM_NAME } from './member-mail.js';
import { sendMail, type MailDeps, type MailEnv } from './mail.js';
import { memberEmail } from './sunday-mail.js';
import { publicOrigin, type OriginEnv } from './origin.js';
import type { Action } from '#lib/rota-types.js';
import { callAction, scriptRetired } from './sheet.js';
import { jobsOf } from '#lib/team.js';

export type AlertEnv = MailEnv & OriginEnv & { MAIL_ALERTS?: string };

export const alertsOn = (env: AlertEnv): boolean => kindOn(env, env.MAIL_ALERTS);

/** Whether to tell the script to send nothing. Never in test mode: real leaders must still hear. */
export const hubTakesAlerts = (env: AlertEnv): boolean =>
	alertsOn(env) && !env.MAIL_TEST_TO?.trim();

export interface Alert {
	subject: string;
	lines: string[];
	/** Where the button goes, a hub path. */
	path: string;
}

const first = (rota: string) => rota.trim().split(/\s+/)[0] ?? '';

export function cantAlert(date: string, jobs: { role: string; service: string }[]): Alert {
	const what = jobs.map((j) => `${j.role}, ${j.service}`).join(' and ');
	return {
		subject: `A job is open on ${monthDay(date)}`,
		lines: [`${what} is open on ${monthDay(date)}. The leaders area lists who could cover.`],
		path: '/admin'
	};
}

/** The alert for a form answer, or null when the script would have sent nothing either. */
export async function formAlert(
	db: D1Database,
	rota: string,
	a: Action,
	today = todayIso()
): Promise<Alert | null> {
	if (a.action === 'reportProblem')
		return {
			subject: `A Sunday problem was reported (${a.service})`.slice(0, 150),
			lines: [a.what, `Did it affect the stream? ${a.stream}`],
			path: '/admin'
		};
	if (a.action === 'trainingUpdate')
		return {
			subject: `${first(rota)} updated what they can do`,
			lines: [`${first(rota)} answered the training form.`, ...(a.note ? [a.note] : [])],
			path: `/admin/people/${encodeURIComponent(rota)}`
		};
	if (a.action === 'checkIn') {
		const away = new Set(a.away ?? []);
		const clash =
			away.size > 0 &&
			(await servicesInRange(db, today, '9999-12-31')).some(
				(s) => away.has(s.date) && jobsOf(s, rota).length > 0
			);
		const lines = [
			...(clash ? [`Please arrange cover: ${first(rota)} is away on a day they are on.`] : []),
			...(a.note ? [`Note: ${a.note}`] : []),
			...(a.later ? [`Later dates: ${a.later}`] : [])
		];
		if (!lines.length) return null;
		return {
			subject: `${first(rota)}'s check-in needs a look`,
			lines,
			path: '/admin'
		};
	}
	return null;
}

/** The AV leaders' own addresses (Setup C10, as the script's coordinator emails). */
async function leaderAddresses(db: D1Database): Promise<string[]> {
	const [people, meta] = await Promise.all([listPeople(db), getMeta(db)]);
	const names = parseCoordinators(meta?.setup?.coordinators);
	const out = people
		.filter((p) => names.includes(p.rota.trim().toLowerCase()))
		.map((p) => p.email.trim().toLowerCase())
		.filter(isBareEmail);
	return [...new Set(out)];
}

/** Send now. Never throws, never logs who or what. */
export async function sendLeaderAlert(
	db: D1Database,
	env: AlertEnv,
	alert: Alert | null,
	deps: MailDeps = {}
): Promise<void> {
	if (!alert || !alertsOn(env)) return;
	let ok = false;
	try {
		const origin = publicOrigin(env) ?? '';
		const to = await leaderAddresses(db);
		const mail = memberEmail({
			subject: alert.subject,
			preheader: alert.lines[0] ?? alert.subject,
			label: 'Leaders',
			heading: alert.subject,
			blocks: [
				...alert.lines.map((l) => para(l)),
				button('Open the leaders area', `${origin}${alert.path}`)
			],
			why: 'You get this as a leader.',
			links: { origin }
		});
		ok = to.length > 0;
		for (const address of to) {
			const res = await sendMail(
				env,
				{ fromName: FROM_NAME, tag: 'leader-alert', ...mail, to: address },
				deps
			);
			ok = res.ok && ok;
		}
	} catch (e) {
		console.error('[leader alert] did not send', (e as Error).name);
		ok = false;
	}
	// Retired script: no second sender (scriptRetired); the failure is in the log above.
	if (ok || !hubTakesAlerts(env) || scriptRetired(env)) return;
	try {
		const res = await callAction(
			env,
			{
				action: 'leaderAlert',
				by: 'app',
				subject: alert.subject.slice(0, 150),
				lines: alert.lines.slice(0, 8).map((l) => l.slice(0, 2000))
			},
			deps.fetch
		);
		if (!res.ok) console.error(`[leader alert] script fallback: ${res.reason}`);
	} catch (e) {
		console.error('[leader alert] script fallback failed', (e as Error).name);
	}
}
