// The Friday reminder sent by the hub (docs/CREATIVE-SPLIT-PLAN.md "Moving off the Sheet script",
// docs/REFERENCE.md "Friday reminder from the hub", docs/SWITCH.md). The Friday email /admin/emails
// previews, to everyone holding a job on the coming Sunday's row, from
// Friday 9 in church time. Standby and learning notes are week-mail.ts.
//
// Off unless the Worker secret MAIL_FRIDAY is exactly "on", the mail service is configured (never
// the relay: its caps and sender name are the Creative team's) and LINK_SECRET can sign the
// buttons. The hub cannot tell whether the script's trigger is still on, so the trigger
// `sendFridayReminders` must be deleted at switch-on. Called only from the 5-minute pull, never
// throws, once per person per date (`creative_mail`, kind 'friday'). Never logs a name or address.
import { dueNow } from '#lib/email-controls.js';
import { readControls } from './email-controls.js';
import { isBareEmail } from '#lib/contact-link.js';
import { churchTime } from '#lib/push-rules.js';
import type { Person } from '#lib/rota-types.js';
import { serviceSlots, slotTeam } from '#lib/slots.js';
import { jobsOf } from '#lib/team.js';
import { claim, deliver } from './creative-mail.js';
import { listPeople, servicesInRange, addDays } from './db.js';
import { buildEmailFor, emailCopyFor } from './email-preview-data.js';
import { emailHero } from './email-hero.js';
import { KINDS, linksFor, type GoEnv } from './go-links.js';
import { childFirstName } from './guardians.js';
import { mailTransport, type Mail, type MailDeps, type MailEnv } from './mail.js';
import { oneClickLink, stopKey, stopLink, stoppedFor } from './mail-optout.js';
import { publicOrigin } from './origin.js';

const FROM_HOUR = 9;
const TO_HOUR = 20;
const PER_RUN = 20;
export const FRIDAY_FROM_NAME = 'Crestview Media & Worship';

export type FridayMailEnv = MailEnv & GoEnv & { MAIL_FRIDAY?: string; REALTIME_URL?: string };

export const fridayMailOn = (env: FridayMailEnv): boolean =>
	env.MAIL_FRIDAY === 'on' && mailTransport(env) === 'api' && !!env.LINK_SECRET;

const key = (s: string) => s.trim().toLowerCase();

/** The script's recipient rule: their own address, else the guardian in Roster T. */
export function fridayRecipient(
	person: Person,
	people: readonly Person[]
): { to: string; child?: string } | null {
	const own = key(person.email);
	if (own) return isBareEmail(own) ? { to: own } : null;
	const guardian = (person.guardian ?? '').trim();
	const to = guardian.includes('@')
		? key(guardian)
		: key(people.find((p) => key(p.rota) === key(guardian))?.email ?? '');
	return guardian && isBareEmail(to) ? { to, child: childFirstName(person.rota) } : null;
}

/** A guardian's copy says who it is for in the subject; the email itself says it at the top. */
export function forGuardian(mail: Mail, child: string): Mail {
	return { ...mail, subject: `For ${child}: ${mail.subject}`.slice(0, 150) };
}

/** The 5-minute pull. Returns how many went. Never throws; off does nothing at all. */
export async function runFridayMail(
	db: D1Database,
	env: FridayMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	if (!fridayMailOn(env)) return 0;
	let sent = 0;
	try {
		const t = churchTime(now);
		if (t.hour < FROM_HOUR || t.hour >= TO_HOUR) return 0;
		const control = (await readControls(db)).friday;
		if (!control.enabled || !dueNow('friday', control, t)) return 0;
		const origin = publicOrigin(env);
		if (!origin) return 0;
		const sunday = addDays(t.day, (7 - t.weekday) % 7 || 7);
		// The Sunday's first row only (its id is the plain date): a later special has its own reminder.
		const row = (await servicesInRange(db, sunday, sunday)).find((s) => s.id === sunday);
		if (!row) return 0;
		const [people, copy, stopped] = await Promise.all([
			listPeople(db),
			emailCopyFor(db, 'friday'),
			stoppedFor(db, 'sunday')
		]);
		// A test send is claimed apart, so switching test mode off still reaches people.
		const kind = env.MAIL_TEST_TO?.trim() ? 'friday-test' : 'friday';
		let tried = 0;
		for (const person of people) {
			if (tried >= PER_RUN) break;
			const jobs = jobsOf(row, person.rota);
			if (!jobs.length) continue;
			// A Photo or Video only person gets no Friday email (the Creative emails are theirs).
			const mine = (k: string) => slotTeam(k) === 'av';
			if (
				!serviceSlots(row.slots).some(
					(k) => mine(k) && key(row.slots[k] ?? '') === key(person.rota)
				)
			)
				continue;
			if (stopped.has(stopKey(person.rota))) continue;
			const reader = fridayRecipient(person, people);
			if (!reader) continue;
			const unsubscribe = await stopLink(env, origin, person.rota, 'sunday');
			const oneClick = oneClickLink(env, unsubscribe);
			const links = await linksFor(env, person.rota, row.id, KINDS, now.getTime());
			const { preview, ics } = await buildEmailFor(db, env, {
				person: person.rota,
				kind: 'friday',
				row,
				today: t.day,
				url: new URL(origin),
				links,
				copy,
				unsubscribe,
				settings: `${origin}/my/settings#email`,
				child: reader.child
			});
			if (!preview || !(await claim(db, kind, sunday, person.rota, now))) continue;
			tried++;
			const base: Mail = {
				to: reader.to,
				fromName: FRIDAY_FROM_NAME,
				subject: preview.subject,
				text: preview.text,
				html: preview.html,
				tag: 'friday',
				...(unsubscribe ? { unsubscribe } : {}),
				...(oneClick ? { oneClick } : {}),
				...(ics
					? {
							attachments: [
								{ filename: 'sunday.ics', contentType: 'text/calendar' as const, content: ics }
							]
						}
					: {})
			};
			const mail = reader.child ? forGuardian(base, reader.child) : base;
			if (await deliver(db, env, kind, sunday, person.rota, mail, deps)) sent++;
		}
		// Counts only, never who: /admin/emails?view=history.
		if (tried)
			await db
				.prepare(
					`INSERT INTO email_sends (kind, purpose, people, built, subject, at) VALUES ('friday', ?, ?, ?, ?, ?)`
				)
				.bind(kind === 'friday' ? 'send' : 'preview', tried, sent, copy.subject, now.toISOString())
				.run();
	} catch (e) {
		console.error('[friday mail] did not run', (e as Error).name);
	}
	return sent;
}
