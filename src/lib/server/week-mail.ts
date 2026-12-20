// The Sunday emails the script sends today (docs/EMAIL-PLAN.md, docs/SWITCH.md): the Wednesday email
// (MAIL_WEEK), the two-days-before reminder for a special service (MAIL_SPECIAL), and the Friday
// standby and learning note (with MAIL_FRIDAY). One per person, built by the same builder the
// previews use. Each switches on only after the script's own trigger is removed.
import { calendarFile, dayCalendar } from './calendar-feed.js';
import { extraBlocks } from './member-blocks.js';
import { dueNow, type ControlKey } from '#lib/email-controls.js';
import { churchTime } from '#lib/push-rules.js';
import type { Person, Service } from '#lib/rota-types.js';
import { jobsOf, longDate } from '#lib/team.js';
import { addDays, getMeta, servicesInRange } from './db.js';
import { learningLine, namesIn, traineesFor } from './friday-extras.js';
import { buildEmailFor, emailCopyFor } from './email-preview-data.js';
import { sundayPath } from './hub-paths.js';
import { KINDS, linksFor, type GoEnv } from './go-links.js';
import {
	kindOn,
	MAX_TRIES,
	sendToMember,
	startRun,
	type MemberMailEnv,
	type Run
} from './member-mail.js';
import type { MailDeps } from './mail.js';
import { memberEmail } from './sunday-mail.js';

export type WeekMailEnv = MemberMailEnv &
	GoEnv & { MAIL_WEEK?: string; MAIL_SPECIAL?: string; MAIL_FRIDAY?: string };

const FROM_HOUR = 9;
const TO_HOUR = 20;
const PER_RUN = 20;

const key = (s: string) => s.trim().toLowerCase();
const onRota = (p: Person) => p.status === 'On rota' || !!p.creativeRota;

interface Claim {
	ref: string;
	person: string;
	state: string;
	tries: number;
}

/**
 * One email can stand for several services of a day (Nathan, 2026-12-20). Each service keeps its own
 * claim, and the others take whatever state the sent one has, so a service added later still gets its
 * own reminder and none is reminded twice.
 */
const shareClaim = (run: Run, kind: string, ref: string, person: string, others: string[]) =>
	run.db.batch(
		others.map((other) =>
			run.db
				.prepare(
					`INSERT INTO member_mail (kind, ref, person, state, tries, day, created_at)
					 SELECT kind, ?4, person, CASE state WHEN 'digest' THEN 'sent' ELSE state END, tries, day, created_at
					 FROM member_mail WHERE kind = ?1 AND ref = ?2 AND person = ?3
					 ON CONFLICT (kind, ref, person) DO UPDATE SET state = excluded.state, tries = excluded.tries`
				)
				.bind(kind, ref, person, other)
		)
	);

/** The special services of one date: one reminder each person, whatever number they are on. */
async function sendSpecials(
	run: Run,
	env: WeekMailEnv,
	rows: Service[],
	today: string
): Promise<number> {
	const kind = env.MAIL_TEST_TO?.trim() ? 'special-test' : 'special';
	const { results } = await run.db
		.prepare(
			`SELECT ref, person, state, tries FROM member_mail
			 WHERE kind = ? AND ref IN (SELECT value FROM json_each(?))`
		)
		.bind(kind, JSON.stringify(rows.map((r) => r.id)))
		.all<Claim>();
	const claims = new Map(results.map((c) => [`${c.ref}|${c.person}`, c]));
	let sent = 0;
	for (const person of run.people) {
		if (sent >= PER_RUN) break;
		const on = rows.filter((row) => jobsOf(row, person.rota).length);
		const claim = (row: Service) => claims.get(`${row.id}|${key(person.rota)}`);
		// Another run is sending theirs this moment.
		if (on.some((row) => claim(row)?.state === 'sending')) continue;
		const due = on.filter((row) => {
			const c = claim(row);
			return !c || (c.state === 'failed' && c.tries < MAX_TRIES);
		});
		if (!due.length) continue;
		const [first, ...more] = due;
		const share = () =>
			more.length
				? shareClaim(
						run,
						kind,
						first.id,
						key(person.rota),
						more.map((r) => r.id)
					)
				: null;
		sent += await sendRow(run, env, first, [person], { kind: 'special', today, more, share });
		await share();
	}
	return sent;
}

/** One row's built email to each of `people`, at most PER_RUN new ones a run. */
async function sendRow(
	run: Run,
	env: WeekMailEnv,
	row: Service,
	people: Person[],
	o: {
		kind: 'week' | 'special';
		today: string;
		/** Their other services that day, told in the same email. */
		more?: Service[];
		/** Runs once this email is claimed, before it goes. */
		share?: () => Promise<unknown> | null;
	}
): Promise<number> {
	const emailKind = o.kind === 'week' ? ('wednesday' as const) : ('friday' as const);
	const copy = await emailCopyFor(run.db, emailKind);
	let sent = 0;
	for (const person of people) {
		if (sent >= PER_RUN) break;
		const jobs = jobsOf(row, person.rota);
		const title = o.kind === 'week' ? 'The week ahead' : `Reminder for ${longDate(row.date)}`;
		const outcome = await sendToMember(run, {
			kind: o.kind,
			ref: row.id,
			person: person.rota,
			setting: o.kind === 'week' ? 'week' : 'sunday',
			essential: o.kind === 'special',
			guardian: 'copy',
			digest: { title, line: longDate(row.date), path: sundayPath(row.date) },
			build: async (links) => {
				await o.share?.();
				const goLinks = (row: Service) =>
					linksFor(env, person.rota, row.id, KINDS, run.now.getTime());
				const { preview, ics } = await buildEmailFor(run.db, env, {
					person: person.rota,
					kind: emailKind,
					row,
					today: o.today,
					url: new URL(run.origin),
					links: await goLinks(row),
					also: await Promise.all(
						(o.more ?? []).map(async (r) => ({ row: r, links: await goLinks(r) }))
					),
					copy,
					unsubscribe: links.unsubscribe,
					settings: links.settings
				});
				if (!preview) throw new Error('nothing to build');
				return {
					subject: preview.subject,
					html: preview.html,
					text: preview.text,
					...(links.unsubscribe ? { unsubscribe: links.unsubscribe } : {}),
					...(links.oneClick ? { oneClick: links.oneClick } : {}),
					...(ics && jobs.length
						? {
								attachments: [
									{ filename: 'sunday.ics', contentType: 'text/calendar' as const, content: ics }
								]
							}
						: {})
				};
			}
		});
		if (outcome === 'sent') sent++;
	}
	return sent;
}

/** Friday: a short note to those on standby or learning who have no job of their own. */
async function extras(run: Run, row: Service): Promise<number> {
	let sent = 0;
	const [trainees, meta] = await Promise.all([traineesFor(run.db), getMeta(run.db)]);
	for (const [cell, kind] of [
		[row.standby, 'standby'],
		[row.learning, 'learning']
	] as const) {
		for (const name of namesIn(cell)) {
			const person = run.people.find((p) => key(p.rota) === name);
			if (!person || jobsOf(row, person.rota).length) continue;
			const day = longDate(row.date);
			const heading = kind === 'standby' ? `On standby, ${day}` : `Come and learn, ${day}`;
			const line =
				kind === 'standby'
					? 'You are free that day and could step in if someone cannot come. Nothing to do unless asked.'
					: `${learningLine(row, person.rota, trainees, meta?.setup ?? null)}. Please arrive a little early. You are there to watch and help, not to run it on your own.`;
			const outcome = await sendToMember(run, {
				kind: 'friday-extra',
				ref: `${row.id}:${kind}`,
				person: person.rota,
				setting: 'sunday',
				essential: true,
				guardian: 'copy',
				digest: { title: heading, line, path: sundayPath(row.date) },
				build: (links) => ({
					...memberEmail({
						subject: heading,
						preheader: line,
						label: 'This Sunday',
						heading,
						blocks: extraBlocks({ origin: links.origin, date: row.date, kind, line }),
						why: 'You get this because your name is on this Sunday.',
						links
					}),
					...(kind === 'standby'
						? calendarFile('sunday.ics', dayCalendar(row.date, 'standby', 'On standby', run.now))
						: {})
				})
			});
			if (outcome === 'sent') sent++;
		}
	}
	return sent;
}

/** The 5-minute pull. Returns how many went. Never throws; all off does nothing. */
export async function runWeekMail(
	db: D1Database,
	env: WeekMailEnv,
	now = new Date(),
	deps: MailDeps = {},
	/** A leader's "Send now": only the Wednesday email, whatever the day. */
	force?: ControlKey
): Promise<number> {
	const week = kindOn(env, env.MAIL_WEEK);
	const special = !force && kindOn(env, env.MAIL_SPECIAL);
	const friday = !force && kindOn(env, env.MAIL_FRIDAY);
	if (!env.LINK_SECRET || (!week && !special && !friday)) return 0;
	try {
		const t = churchTime(now);
		if (t.hour < FROM_HOUR || t.hour >= TO_HOUR) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		const rows = await servicesInRange(db, t.day, addDays(t.day, 7));
		let sent = 0;
		const next = addDays(t.day, (7 - t.weekday) % 7 || 7);
		const due = (key: 'wednesday' | 'friday') => dueNow(key, run.controls[key], t);
		if (week && (force === 'wednesday' || due('wednesday'))) {
			const sunday = rows.find((s) => s.id === next);
			if (sunday) {
				// Roster D says who, staff readers included. Someone added in the hub since the Sheet has no Roster D answer: they get it while on a rota.
				// A Creative-only person has their own Creative week email (creative-mail.ts), never this AV one.
				// Creative-only: on the Creative rota and not on the AV one (no D1 call per person).
				const readers = run.people.filter(
					(p) => (p.getsRota ?? onRota(p)) && !(p.creativeRota && p.status !== 'On rota')
				);
				sent += await sendRow(run, env, sunday, readers, { kind: 'week', today: t.day });
			}
		}
		if (special) {
			const soon = rows.filter((s) => s.special && s.date === addDays(t.day, 2));
			if (soon.length) sent += await sendSpecials(run, env, soon, t.day);
		}
		if (friday && due('friday')) {
			const sunday = rows.find((s) => s.id === next);
			if (sunday) sent += await extras(run, sunday);
		}
		return sent;
	} catch (e) {
		console.error('[week mail] did not run', (e as Error).name);
		return 0;
	}
}
