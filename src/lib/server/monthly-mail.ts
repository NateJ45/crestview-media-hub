// The monthly update sent by the hub (docs/REFERENCE.md "Email controls"). The Sheet's script sent
// it until the Sheet retired on 2026-12-09; this is the same email /admin/emails previews, built by
// the same builder, to everyone on the rota (AV or Creative), on the day and hour a leader set
// (the 1st at 9 by default) in church time.
//
// Off unless the Worker secret MAIL_FRIDAY is exactly "on" (the hub's member-email sender, the same
// master as the Friday reminder), the mail service is configured and LINK_SECRET can sign the stop
// link; leaders switch it off on its email page. Called only from the 5-minute pull, never throws,
// once per person per month (`creative_mail`, kind 'monthly'). Never logs a name or address. A
// person who stopped "The week ahead" gets none.
import { dueNow } from '#lib/email-controls.js';
import { churchTime } from '#lib/push-rules.js';
import { claim, deliver } from './creative-mail.js';
import { addDays, listPeople, servicesInRange } from './db.js';
import { readControls } from './email-controls.js';
import { buildEmailFor, emailCopyFor } from './email-preview-data.js';
import { fridayRecipient, forGuardian } from './friday-mail.js';
import { KINDS, linksFor, type GoEnv } from './go-links.js';
import { mailTransport, type Mail, type MailDeps, type MailEnv } from './mail.js';
import { oneClickLink, stopKey, stopLink, stoppedFor } from './mail-optout.js';
import { publicOrigin } from './origin.js';

const TO_HOUR = 20;
const PER_RUN = 20;

export type MonthlyMailEnv = MailEnv & GoEnv & { MAIL_FRIDAY?: string; REALTIME_URL?: string };

export const monthlyMailOn = (env: MonthlyMailEnv): boolean =>
	env.MAIL_FRIDAY === 'on' && mailTransport(env) === 'api' && !!env.LINK_SECRET;

/** The 5-minute pull. Returns how many went. Never throws; off does nothing at all. */
export async function runMonthlyMail(
	db: D1Database,
	env: MonthlyMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	if (!monthlyMailOn(env)) return 0;
	let sent = 0;
	try {
		const t = churchTime(now);
		if (t.hour >= TO_HOUR) return 0;
		const control = (await readControls(db)).monthly;
		if (!control.enabled || !dueNow('monthly', control, t)) return 0;
		const origin = publicOrigin(env);
		if (!origin) return 0;
		// The builder wants a row; the monthly email reads the whole month, so the next one will do.
		const row = (await servicesInRange(db, t.day, addDays(t.day, 40)))[0];
		if (!row) return 0;
		const month = t.day.slice(0, 7);
		const [people, copy, stopped] = await Promise.all([
			listPeople(db),
			emailCopyFor(db, 'monthly'),
			stoppedFor(db, 'week')
		]);
		// A test send is claimed apart, so switching test mode off still reaches people.
		const kind = env.MAIL_TEST_TO?.trim() ? 'monthly-test' : 'monthly';
		let tried = 0;
		for (const person of people) {
			if (tried >= PER_RUN) break;
			if (person.status !== 'On rota' && !person.creativeRota) continue;
			if (stopped.has(stopKey(person.rota))) continue;
			const reader = fridayRecipient(person, people);
			if (!reader) continue;
			const unsubscribe = await stopLink(env, origin, person.rota, 'week');
			const oneClick = oneClickLink(env, unsubscribe);
			const links = await linksFor(env, person.rota, row.id, KINDS, now.getTime());
			const { preview } = await buildEmailFor(db, env, {
				person: person.rota,
				kind: 'monthly',
				row,
				today: t.day,
				url: new URL(origin),
				links,
				copy,
				unsubscribe,
				settings: `${origin}/my/settings#email`
			});
			if (!preview || !(await claim(db, kind, month, person.rota, now))) continue;
			tried++;
			const base: Mail = {
				to: reader.to,
				subject: preview.subject,
				text: preview.text,
				html: preview.html,
				tag: 'monthly',
				...(unsubscribe ? { unsubscribe } : {}),
				...(oneClick ? { oneClick } : {})
			};
			const mail = reader.child ? forGuardian(base, reader.child) : base;
			if (await deliver(db, env, kind, month, person.rota, mail, deps)) sent++;
		}
		// Counts only, never who: /admin/emails?view=history.
		if (tried)
			await db
				.prepare(
					`INSERT INTO email_sends (kind, purpose, people, built, subject, at) VALUES ('monthly', ?, ?, ?, ?, ?)`
				)
				.bind(kind === 'monthly' ? 'send' : 'preview', tried, sent, copy.subject, now.toISOString())
				.run();
	} catch (e) {
		console.error('[monthly mail] did not run', (e as Error).name);
	}
	return sent;
}
