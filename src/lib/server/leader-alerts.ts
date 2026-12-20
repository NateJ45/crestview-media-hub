// The alerts emailed to the leaders the moment something happens: "I can't make it", a check-in
// that needs a look, training answers, a Sunday problem (docs/REFERENCE.md "Leader alerts"). Off
// unless the Worker secret MAIL_ALERTS is exactly "on" with the mail service; in test mode they go
// to the test address. No contacts, away dates or who cannot come.
import { jobName } from '#lib/catalog.js';
import { isBareEmail } from '#lib/contact-link.js';
import { button, monthDay, para } from './email-kit.js';
import { parseCoordinators } from './access.js';
import { serviceOn, type RowWords } from '#lib/service-words.js';
import { getMeta, listPeople, servicesInRange, todayIso } from './db.js';
import { kindOn, FROM_NAME } from './member-mail.js';
import { sendMail, type MailDeps, type MailEnv } from './mail.js';
import { memberEmail } from './sunday-mail.js';
import { publicOrigin, type OriginEnv } from './origin.js';
import type { Action } from '#lib/rota-types.js';
import { jobsOf } from '#lib/team.js';

export type AlertEnv = MailEnv & OriginEnv & { MAIL_ALERTS?: string };

export const alertsOn = (env: AlertEnv): boolean => kindOn(env, env.MAIL_ALERTS);

export interface Alert {
	subject: string;
	lines: string[];
	/** Where the button goes, a hub path. */
	path: string;
	/** The button's words: the page it opens. */
	button: string;
}

const NEEDS_YOU = { path: '/admin', button: 'Open Needs you' };

const first = (rota: string) => rota.trim().split(/\s+/)[0] ?? '';

/**
 * "I can't make it", with the words the person typed (shown as theirs, or as the leader's who wrote
 * it down for them). Who it was stays on the hub.
 */
export function cantAlert(
	row: RowWords,
	jobs: { role: string; service: string }[],
	note = '',
	recorded = false
): Alert {
	const day = monthDay(row.date);
	const what = jobs.map((j) => `${jobName(j.role)}, ${serviceOn(j.service, row)}`).join(' and ');
	const many = jobs.length > 1;
	const words = note.trim();
	return {
		subject: many ? `${jobs.length} jobs are open on ${day}` : `A job is open on ${day}`,
		lines: [
			`${what} ${many ? 'are' : 'is'} open on ${day}. Needs you lists who could cover.`,
			...(words ? [`${recorded ? 'The note with it' : 'Their note'}: ${words}`] : [])
		],
		...NEEDS_YOU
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
			...NEEDS_YOU
		};
	if (a.action === 'trainingUpdate')
		return {
			subject: `${first(rota)} updated what they can do`,
			lines: [`${first(rota)} answered the training form.`, ...(a.note ? [a.note] : [])],
			path: `/admin/people/${encodeURIComponent(rota)}`,
			button: 'Open their page'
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
			...NEEDS_YOU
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

/** The body of one alert: the sender and the sample share it. */
export const alertBlocks = (origin: string, alert: Alert) => [
	...alert.lines.map((l) => para(l)),
	button(alert.button, `${origin}${alert.path}`)
];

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
			blocks: alertBlocks(origin, alert),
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
	// There is no second sender: a failure is in the log above.
	if (!ok) console.error('[leader alert] not sent');
}
