// The one sender for member emails (docs/EMAIL-PLAN.md "Rules for every email", docs/REFERENCE.md
// "Member emails"). A caller says who, what and which setting; this decides whether and where:
// the person's setting, quiet hours, the daily cap shared with phone notifications, the hub-wide
// ceiling, the under-18 recipient rule, once only, and the stop and settings links. Called only from
// the 5-minute pull. Never throws, never logs a name, address, subject or body.
import { DAILY_CAP, churchTime, isQuiet } from '#lib/push-rules.js';
import { controlKeyFor, type Words } from '#lib/email-controls.js';
import type { Person } from '#lib/rota-types.js';
import type { EmailChoice, EmailSetting } from '#lib/email-settings.js';
import { isBareEmail } from '#lib/contact-link.js';
import { listPeople } from './db.js';
import { publishedShare, publishedWords, readControls, type Controls } from './email-controls.js';
import { libraryHero } from './email-hero.js';
import type { HeroPicture, ShareBlock } from './email-kit.js';
import { fridayRecipient, forGuardian } from './friday-mail.js';
import { guardianAddress, linksOfChild, childFirstName } from './guardians.js';
import { holdKeys, isHeld } from './email-holds.js';
import { choicesFor, oneClickLink, stopKey, stopLink } from './mail-optout.js';
import { hasComplaint } from './mail-events.js';
import { mailTransport, sendMail, type Mail, type MailDeps, type MailEnv } from './mail.js';
import { publicOrigin, type OriginEnv } from './origin.js';
import type { ReplyTeam } from './reply-to.js';

/** Non-essential member emails in one church day, below the mail service's own daily limit, so
 *  sign-in codes always have room. */
export const DAY_CEILING = 70;
export const MAX_TRIES = 3;
export const FROM_NAME = 'Crestview Media & Worship';
/** The sender name on worship emails (band week, Friday, alerts, welcome, monthly). */
export const WORSHIP_FROM_NAME = 'Crestview Worship';

/** Someone off the Roster is keyed `guest:<sign-in id>` (person-key.ts). */
export const isGuestKey = (person: string): boolean => /^guest:./i.test(person.trim());

export type MemberMailEnv = MailEnv & OriginEnv & { LINK_SECRET?: string; REALTIME_URL?: string };

/** A switch is on only when exactly "on", with the mail service (never the script relay). */
export const kindOn = (env: MailEnv, value: string | undefined): boolean =>
	value === 'on' && mailTransport(env) === 'api';

/**
 * For an email a leader starts by hand (Team news): on whenever the mail service is configured,
 * unless the Worker secret is exactly "off" (the master off). No secret is needed to turn it on.
 */
export const kindOnUnlessOff = (env: MailEnv, value: string | undefined): boolean =>
	value !== 'off' && mailTransport(env) === 'api';

export interface Links {
	origin: string;
	unsubscribe?: string;
	oneClick?: string;
	settings?: string;
	/** The leaders' words and picture for this kind, and the first name they may use. */
	words?: Words | null;
	hero?: HeroPicture | null;
	firstName?: string;
	/** The invite band: team emails only, never a leaders' alert. */
	share?: ShareBlock | null;
}

export interface Outgoing {
	/** member_mail's kind, also the tag in the mail service's log. */
	kind: string;
	/** What makes it once only, within the kind and person. */
	ref: string;
	/** The rota name the email is about. */
	person: string;
	/** null = cannot be turned off, ignores the daily cap and quiet hours. */
	setting: EmailSetting | null;
	/** Can be turned off, but ignores the daily cap and quiet hours (a reminder for a day). */
	essential?: boolean;
	/** Who gets it when the person has a linked guardian: both, or the guardian only. */
	guardian?: 'copy' | 'instead';
	/** Whose leaders get replies, when the kind alone cannot say (reply-to.ts `teamOfTag`). */
	team?: ReplyTeam;
	/** The sender name; worship emails say "Crestview Worship". */
	fromName?: string;
	/** A leader's "Email now": sent as it happens even for someone on weekly. */
	now?: boolean;
	/** The line it becomes in the weekly email. */
	digest: { title: string; line: string; path: string };
	build: (links: Links) => Omit<Mail, 'to'> | Promise<Omit<Mail, 'to'>>;
}

export type Outcome = 'sent' | 'digest' | 'held' | 'off' | 'once' | 'no-address' | 'failed';

export interface Run {
	db: D1Database;
	env: MemberMailEnv;
	now: Date;
	origin: string;
	people: Person[];
	deps: MailDeps;
	/** What leaders switched off or retimed. */
	controls: Controls;
}

export async function startRun(
	db: D1Database,
	env: MemberMailEnv,
	now: Date,
	deps: MailDeps = {}
): Promise<Run | null> {
	const origin = publicOrigin(env);
	if (!origin || mailTransport(env) !== 'api') return null;
	const [people, controls] = await Promise.all([listPeople(db), readControls(db)]);
	return { db, env, now, origin, deps, people, controls };
}

/**
 * The addresses for one person: their own, else the Roster's guardian; a linked guardian too. The one
 * answer to who actually gets a person's copy: the order review asks it too (order-recipients.ts), so
 * the list a leader sees is the list that is emailed. `child` marks a copy that goes to a guardian.
 */
export async function recipientsFor(
	run: Pick<Run, 'db' | 'people'>,
	rota: string,
	guardian?: 'copy' | 'instead'
): Promise<{ to: string; child?: string }[]> {
	// Off the Roster (a worship person keyed guest:<id>): their own sign-in address, read from the
	// auth user row. Never one typed by anyone else, and no guardian path.
	if (isGuestKey(rota)) {
		const id = rota.trim().slice('guest:'.length).toLowerCase();
		const user = await run.db
			.prepare(`SELECT email FROM "user" WHERE lower(id) = ? LIMIT 1`)
			.bind(id)
			.first<{ email: string }>();
		const to = (user?.email ?? '').trim().toLowerCase();
		return to && isBareEmail(to) ? [{ to }] : [];
	}
	const person = run.people.find((p) => stopKey(p.rota) === stopKey(rota));
	if (!person) return [];
	const own = fridayRecipient(person, run.people);
	if (!guardian) return own ? [own] : [];
	const linked: { to: string; child: string }[] = [];
	for (const link of await linksOfChild(run.db, person.rota)) {
		const to = await guardianAddress(run.db, link);
		if (to) linked.push({ to: to.toLowerCase(), child: childFirstName(person.rota) });
	}
	if (guardian === 'instead' && linked.length) return linked;
	const all = [...(own ? [own] : []), ...linked];
	return all.filter((r, i) => all.findIndex((x) => x.to === r.to) === i);
}

/** Today's capped emails and phone notifications, for one person. */
const USED = `(SELECT COUNT(*) FROM member_mail WHERE day = ?4 AND person = ?3 AND capped = 1)
	+ (SELECT COUNT(*) FROM push_sends WHERE day = ?4 AND lower(person) = ?3)`;
const CEILING = `(SELECT COUNT(*) FROM member_mail WHERE day = ?4 AND capped = 1)`;

type Reader = Pick<Outgoing, 'kind' | 'person' | 'setting' | 'guardian'>;

/** How this person takes this email; 'off' when it is switched off, held or stopped for them. */
async function choiceFor({ db, controls }: Run, item: Reader): Promise<EmailChoice> {
	// Off in the hub: nothing written, nothing sent.
	const control = controlKeyFor(item.kind);
	if (control && !controls[control].enabled) return 'off';
	if (!item.setting) return 'instant';
	const person = stopKey(item.person);
	const choice = (await choicesFor(db, person))[item.setting];
	if (choice === 'off') return 'off';
	// A leader's hold wins over the person's own choice (email-holds.ts); a guest is checked by
	// key and by the sign-in address they were added with.
	if (await isHeld(db, await holdKeys(db, item.person), item.setting)) return 'off';
	// A spam complaint stops everything a person can turn off until a leader marks it fixed.
	if (await hasComplaint(db, person)) return 'off';
	return choice;
}

/**
 * How this email would reach somebody, as `sendToMember` decides it: at once, in their weekly one,
 * or 'off' for not at all. Reads only; never says why not.
 */
export async function emailSpeed(run: Run, item: Reader): Promise<EmailChoice> {
	const choice = await choiceFor(run, item);
	if (choice === 'off') return choice;
	return (await recipientsFor(run, item.person, item.guardian)).length ? choice : 'off';
}

/** Would this email reach anyone? */
export const canEmail = async (run: Run, item: Reader): Promise<boolean> =>
	(await emailSpeed(run, item)) !== 'off';

export async function sendToMember(run: Run, item: Outgoing): Promise<Outcome> {
	const { db, env, now } = run;
	try {
		const choice = await choiceFor(run, item);
		if (choice === 'off') return 'off';
		const control = controlKeyFor(item.kind);
		const person = stopKey(item.person);
		// A test send is claimed apart, so switching test mode off still reaches people.
		const kind = env.MAIL_TEST_TO?.trim() ? `${item.kind}-test` : item.kind;
		const day = churchTime(now).day;
		const seen = await db
			.prepare(`SELECT state, tries FROM member_mail WHERE kind = ? AND ref = ? AND person = ?`)
			.bind(kind, item.ref, person)
			.first<{ state: string; tries: number }>();
		if (seen && !(seen.state === 'failed' && seen.tries < MAX_TRIES)) return 'once';
		const readers = await recipientsFor(run, item.person, item.guardian);
		if (!readers.length) return 'no-address';
		if (choice === 'weekly' && !item.now) return await toDigest(run, kind, item, person, day);
		const capped = item.setting && !item.essential ? 1 : 0;
		if (capped && isQuiet(now)) return 'held';

		const claim = await db
			.prepare(
				`INSERT INTO member_mail (kind, ref, person, state, capped, day, created_at)
				 SELECT ?1, ?2, ?3, 'sending', ?5, ?4, ?6
				 WHERE ?5 = 0 OR (${USED} < ?7 AND ${CEILING} < ?8)
				 ON CONFLICT (kind, ref, person) DO UPDATE SET state = 'sending', tries = tries + 1, day = ?4
				 WHERE member_mail.state = 'failed' AND member_mail.tries < ?9`
			)
			.bind(
				kind,
				item.ref,
				person,
				day,
				capped,
				now.toISOString(),
				DAILY_CAP,
				DAY_CEILING,
				MAX_TRIES
			)
			.run();
		if (!claim.meta.changes) return await toDigest(run, kind, item, person, day);

		const unsubscribe = item.setting
			? await stopLink(env, run.origin, person, item.setting)
			: undefined;
		const words = control ? await publishedWords(db, control) : null;
		const mail = await item.build({
			words,
			share: item.setting === 'leaders' ? null : await publishedShare(db),
			hero: words?.hero ? await libraryHero(db, run.origin, words.hero) : null,
			firstName: isGuestKey(item.person) ? '' : childFirstName(item.person),
			origin: run.origin,
			unsubscribe,
			oneClick: oneClickLink(env, unsubscribe),
			// A worship person off the Roster has no settings page: the stop link is their control.
			settings:
				item.setting && !isGuestKey(item.person) ? `${run.origin}/my/settings#email` : undefined
		});
		let ok = false;
		let limited = 0;
		for (const reader of readers) {
			const base: Mail = {
				fromName: item.fromName ?? FROM_NAME,
				tag: item.kind,
				...(item.team ? { team: item.team } : {}),
				...mail,
				to: reader.to
			};
			const result = await sendMail(
				// The database the reply-to's team leaders are read from (reply-to.ts).
				env.DB ? env : { ...env, DB: db },
				reader.child ? forGuardian(base, reader.child) : base,
				run.deps
			);
			ok = result.ok || ok;
			if (!result.ok && result.reason === 'limited') limited++;
		}
		// The day's sends are used up (mail.ts reserveSend): wait for tomorrow without spending a try.
		if (!ok && limited === readers.length) {
			await db
				.prepare(
					`UPDATE member_mail SET state = 'failed', tries = MAX(tries - 1, 0) WHERE kind = ? AND ref = ? AND person = ?`
				)
				.bind(kind, item.ref, person)
				.run();
			return 'failed';
		}
		await db
			.prepare(`UPDATE member_mail SET state = ? WHERE kind = ? AND ref = ? AND person = ?`)
			.bind(ok ? 'sent' : 'failed', kind, item.ref, person)
			.run();
		return ok ? 'sent' : 'failed';
	} catch (e) {
		console.error(`[member mail] ${item.kind} did not send`, (e as Error).name);
		return 'failed';
	}
}

async function toDigest(
	run: Run,
	kind: string,
	item: Outgoing,
	person: string,
	day: string
): Promise<Outcome> {
	const r = await run.db
		.prepare(
			`INSERT OR IGNORE INTO member_mail (kind, ref, person, state, day, created_at, title, line, path, setting)
			 VALUES (?, ?, ?, 'digest', ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			kind,
			item.ref,
			person,
			day,
			run.now.toISOString(),
			item.digest.title,
			item.digest.line,
			item.digest.path,
			item.setting ?? ''
		)
		.run();
	return r.meta.changes ? 'digest' : 'once';
}
