// Team news, Academy and meeting emails, and the Monday summary (docs/REFERENCE.md "Member
// emails"). Called only from the 5-minute pull, each behind its own switch. Everything goes through
// sendToMember, so settings, the cap, the guardian rule and once-only claims are the shared ones.
// A thing is only picked up for two days after it happens, so switching on never sends a backlog.
import { academyBlocks, digestBlocks, meetingBlocks, newsBlocks } from './member-blocks.js';
import { monthDay } from './email-kit.js';
import { dueNow, type ControlKey } from '#lib/email-controls.js';
import { fitsReader, type Reader } from '#lib/announcements.js';
import { ANNOUNCEMENT_KIND, readAnnouncementMeta } from '#lib/announcements.js';
import { can } from '#lib/capabilities.js';
import { isEmailSetting } from '#lib/email-settings.js';
import { plainNote, timeRange } from '#lib/meetings.js';
import { churchTime } from '#lib/push-rules.js';
import { signedOff, type StepKind } from '#lib/training-paths.js';
import { listDocuments } from './documents.js';
import { openAssigned } from './learning-assign.js';
import { kindOn, sendToMember, startRun, type MemberMailEnv, type Run } from './member-mail.js';
import { liveMeetings, personalReader } from './meetings.js';
import { choicesFor, stopKey } from './mail-optout.js';
import type { MailDeps } from './mail.js';
import { accessByEmail } from './sign-in-access.js';
import { memberEmail } from './sunday-mail.js';
import { meetingCalendar } from './calendar-feed.js';

export type RoundupEnv = MemberMailEnv & {
	MAIL_NEWS?: string;
	MAIL_ACADEMY?: string;
	MAIL_MEETINGS?: string;
	MAIL_DIGEST?: string;
	ADMIN_EMAILS?: string;
};

const FRESH_MS = 48 * 3600_000;
const since = (now: Date) => new Date(now.getTime() - FRESH_MS).toISOString();

/** Each Roster person who may sign in, with what is theirs to read. Never "sees everything". */
async function readers(run: Run, adminEmails: string | undefined) {
	const today = churchTime(run.now).day;
	const out: { rota: string; reader: Reader }[] = [];
	for (const p of run.people) {
		const access = p.email ? await accessByEmail(run.db, p.email, adminEmails) : null;
		if (!access) continue;
		const own = await personalReader(run.db, p.rota, access.roles, today);
		out.push({ rota: p.rota, reader: { ...own, creative: can(access.roles, 'shoots.read') } });
	}
	return out;
}

async function news(run: Run, env: RoundupEnv): Promise<number> {
	const from = since(run.now);
	const now = new Set(
		(
			await run.db
				.prepare(`SELECT slug FROM news_email_now WHERE at >= ?`)
				.bind(from)
				.all<{ slug: string }>()
		).results.map((r) => r.slug)
	);
	const items = (await listDocuments(run.db, ANNOUNCEMENT_KIND)).filter(
		(d) => d.status === 'published' && d.published && (d.published.at >= from || now.has(d.slug))
	);
	if (!items.length) return 0;
	let sent = 0;
	for (const { rota, reader } of await readers(run, env.ADMIN_EMAILS)) {
		for (const d of items) {
			const live = d.published!;
			if (!fitsReader(readAnnouncementMeta(live.meta).audience, reader)) continue;
			const urgent = now.has(d.slug);
			const path = `/my/news#${d.slug}`;
			const outcome = await sendToMember(run, {
				kind: urgent ? 'news-now' : 'news',
				ref: d.slug,
				person: rota,
				setting: 'news',
				now: urgent,
				digest: { title: live.title, line: 'Team news', path },
				build: (links) =>
					memberEmail({
						subject: live.title,
						preheader: 'Team news',
						label: 'Team news',
						heading: live.title,
						blocks: newsBlocks({
							origin: links.origin,
							path,
							words: plainNote(live.body).slice(0, 900)
						}),
						why: 'You get team news meant for you.',
						links
					})
			});
			if (outcome === 'sent') {
				sent++;
				// Already read by email: leave it out of Monday's summary.
				await run.db
					.prepare(
						`UPDATE member_mail SET state = 'sent' WHERE kind = 'news' AND ref = ? AND person = ?`
					)
					.bind(d.slug, stopKey(rota))
					.run();
			}
		}
	}
	return sent;
}

async function academy(run: Run): Promise<number> {
	const { db } = run;
	const from = since(run.now);
	const courses = new Map(
		(await listDocuments(db, 'course')).map((d) => [d.slug, d.published?.title ?? d.title])
	);
	const [given, passed, steps] = await Promise.all([
		db
			.prepare(
				`SELECT id, person, title, by_person FROM learning_assigned
				 WHERE ended_at IS NULL AND created_at >= ?`
			)
			.bind(from)
			.all<{ id: string; person: string; title: string; by_person: string }>(),
		db
			.prepare(`SELECT person, course FROM course_attempts WHERE passed = 1 AND at >= ?`)
			.bind(from)
			.all<{ person: string; course: string }>(),
		db
			.prepare(
				`SELECT id, person, job, kind, done_by FROM training_progress
				 WHERE done_at >= ?`
			)
			.bind(from)
			.all<{ id: string; person: string; job: string; kind: StepKind; done_by: string }>()
	]);
	const list: { person: string; ref: string; subject: string; line: string; path: string }[] = [
		...given.results
			.filter((a) => stopKey(a.person) !== stopKey(a.by_person))
			.map((a) => ({
				person: a.person,
				ref: `given:${a.id}`,
				subject: `Something to learn: ${a.title}`,
				line: 'A leader added this to your list. Take it whenever you have time.',
				path: '/my/learn'
			})),
		...passed.results
			.filter((a) => courses.has(a.course))
			.map((a) => ({
				person: a.person,
				ref: `passed:${a.course}`,
				subject: `You passed ${courses.get(a.course)}`,
				line: 'It is on your Progress page.',
				path: '/my/learn/progress'
			})),
		...steps.results
			.filter((s) => signedOff(s.kind) && stopKey(s.person) !== stopKey(s.done_by))
			.map((s) => ({
				person: s.person,
				ref: `signed:${s.id}`,
				subject: 'A step on your learning path is signed off',
				line: 'A leader signed off a step with you.',
				path: '/my/learn/paths'
			}))
	];
	let sent = 0;
	for (const a of list) {
		const outcome = await sendToMember(run, {
			kind: 'academy',
			ref: a.ref,
			person: a.person,
			setting: 'academy',
			guardian: 'copy',
			digest: { title: a.subject, line: a.line, path: a.path },
			build: (links) =>
				memberEmail({
					subject: a.subject,
					preheader: a.line,
					label: 'Learning',
					heading: a.subject,
					blocks: academyBlocks({
						origin: links.origin,
						path: a.path,
						line: a.line,
						passed: a.ref.startsWith('passed:')
					}),
					why: 'You get this about your own learning.',
					links
				})
		});
		if (outcome === 'sent') sent++;
	}
	return sent;
}

async function meetings(run: Run, env: RoundupEnv): Promise<number> {
	const from = since(run.now);
	const today = churchTime(run.now).day;
	const items = (await liveMeetings(run.db)).filter(
		(m) => m.date >= today && m.publishedAt >= from
	);
	if (!items.length) return 0;
	let sent = 0;
	for (const { rota, reader } of await readers(run, env.ADMIN_EMAILS)) {
		for (const m of items) {
			if (!fitsReader(m.audience, reader)) continue;
			const when = `${m.date}, ${timeRange(m)}${m.place ? `, ${m.place}` : ''}`;
			const path = `/my/for-you?item=${encodeURIComponent(`meeting:${m.slug}`)}`;
			const outcome = await sendToMember(run, {
				kind: 'meeting',
				// A changed day, time or place is news again; a reworded note is not.
				ref: `${m.slug}:${m.date}:${m.start}:${m.place}`,
				person: rota,
				setting: 'meetings',
				digest: { title: m.title, line: when, path },
				build: (links) => ({
					...memberEmail({
						subject: `Meeting: ${m.title}, ${monthDay(m.date)}`,
						preheader: when,
						label: 'Meeting',
						heading: m.title,
						blocks: meetingBlocks({
							origin: links.origin,
							path,
							card: { date: m.date, start: m.start, title: m.title, place: m.place },
							note: m.note ? plainNote(m.note).slice(0, 600) : ''
						}),
						why: 'You get meetings meant for you.',
						links
					}),
					attachments: [
						{
							filename: 'meeting.ics',
							contentType: 'text/calendar' as const,
							// The time and place only: no note.
							content: meetingCalendar({ ...m, note: '' }, run.now)
						}
					]
				})
			});
			if (outcome === 'sent') sent++;
		}
	}
	return sent;
}

/** Monday from 9, or the day a leader set: everything waiting in one email. Nothing waiting, no
 *  email. Once a week: the ref is that week's Monday. */
async function digest(run: Run, env: RoundupEnv, forced: boolean): Promise<number> {
	const { db, now } = run;
	const church = churchTime(now);
	if (!forced && !dueNow('digest', run.controls.digest, church)) return 0;
	const monday = new Date(
		Date.parse(`${church.day}T12:00:00Z`) - ((church.weekday + 6) % 7) * 86_400_000
	)
		.toISOString()
		.slice(0, 10);
	const test = env.MAIL_TEST_TO?.trim() ? 1 : 0;
	const from = new Date(now.getTime() - 14 * 24 * 3600_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT person, setting, title, line, path FROM member_mail
			 WHERE state = 'digest' AND created_at >= ?1 AND (kind LIKE '%-test') = ?2
			 ORDER BY created_at`
		)
		.bind(from, test)
		.all<{ person: string; setting: string; title: string; line: string; path: string }>();
	let sent = 0;
	for (const person of new Set(results.map((r) => r.person))) {
		const choices = await choicesFor(db, person);
		const rows = results.filter(
			(r) => r.person === person && !(isEmailSetting(r.setting) && choices[r.setting] === 'off')
		);
		if (!rows.length) continue;
		const rota = run.people.find((p) => stopKey(p.rota) === person)?.rota;
		if (!rota) continue;
		// Things given and still open ride along, but never make an email on their own.
		const waiting =
			kindOn(env, env.MAIL_ACADEMY) && choices.academy !== 'off'
				? (await openAssigned(db, rota, church.day)).filter(
						(a) => !rows.some((r) => r.title.includes(a.title))
					)
				: [];
		const outcome = await sendToMember(run, {
			kind: 'digest',
			ref: monday,
			person: rota,
			setting: 'digest',
			essential: true,
			guardian: 'copy',
			digest: { title: 'Monday summary', line: '', path: '/my' },
			build: (links) =>
				memberEmail({
					subject: 'Your Monday summary',
					preheader: rows[0].title,
					label: 'Monday summary',
					heading: 'Since last week',
					blocks: digestBlocks({
						origin: links.origin,
						rows: rows.slice(0, 20),
						waiting: waiting.slice(0, 5).map((a) => a.title)
					}),
					why: 'You get what you set to weekly, once on Monday.',
					links
				})
		});
		if (outcome !== 'sent') continue;
		sent++;
		await db
			.prepare(
				`UPDATE member_mail SET state = 'sent'
				 WHERE person = ?1 AND state = 'digest' AND (kind LIKE '%-test') = ?2`
			)
			.bind(person, test)
			.run();
	}
	return sent;
}

export async function runRoundupMail(
	db: D1Database,
	env: RoundupEnv,
	now = new Date(),
	deps: MailDeps = {},
	/** A leader's "Send now": only the summary, whatever the day. */
	force?: ControlKey
): Promise<number> {
	try {
		const on = {
			news: !force && kindOn(env, env.MAIL_NEWS),
			academy: !force && kindOn(env, env.MAIL_ACADEMY),
			meetings: !force && kindOn(env, env.MAIL_MEETINGS),
			digest: kindOn(env, env.MAIL_DIGEST)
		};
		const hour = churchTime(now).hour;
		if (!Object.values(on).some(Boolean) || hour < 9 || hour >= 20) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		let sent = 0;
		if (on.news) sent += await news(run, env);
		if (on.academy) sent += await academy(run);
		if (on.meetings) sent += await meetings(run, env);
		if (on.digest) sent += await digest(run, env, force === 'digest');
		if (sent) console.log(`[roundup mail] sent ${sent}`);
		return sent;
	} catch (e) {
		console.error('[roundup mail] stopped', (e as Error).name);
		return 0;
	}
}
