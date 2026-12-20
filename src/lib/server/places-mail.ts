// Gear, shoot, event and welcome emails (docs/REFERENCE.md "Member emails"). Called only from the
// 5-minute pull, each behind its own switch, everything through sendToMember. Never another
// person's name, except a first Sunday's buddy by first name.
import { kitPath } from './hub-paths.js';
import {
	faultBlocks,
	firstSundayBlocks,
	kitBlocks,
	placeBlocks,
	shootListBlocks,
	welcomeBlocks
} from './member-blocks.js';
import { clock, monthDay, type MailBlock } from './email-kit.js';
import {
	calendarFile,
	dayCalendar,
	myEventEvent,
	oneEventCalendar,
	openEventCalendar,
	openShootCalendar,
	shootEvent
} from './calendar-feed.js';
import { coordinatorList } from '#lib/content/involved.js';
import { getMeta } from './db.js';
import { can } from '#lib/capabilities.js';
import { firstName } from './email-kit.js';
import { readableTeams, roleTeam } from '#lib/events.js';
import { dueNow } from '#lib/email-controls.js';
import { churchTime } from '#lib/push-rules.js';
import { addDays } from './db.js';
import { listEvents } from './events.js';
import {
	kindOn,
	sendToMember,
	startRun,
	type MemberMailEnv,
	type Outgoing,
	type Run
} from './member-mail.js';
import { stopKey } from './mail-optout.js';
import type { MailDeps } from './mail.js';
import { shootRemindersOn } from './shoot-reminders.js';
import { replyTeamOf, type ReplyTeam } from './reply-to.js';
import { listShoots } from './shoots.js';
import { getFieldCard } from './field-cards.js';
import { shootLearning } from './shoot-learning.js';
import { readyCard, trickyOf } from '#lib/field-cards.js';
import { accessByEmail } from './sign-in-access.js';
import { memberEmail } from './sunday-mail.js';

export type PlacesEnv = MemberMailEnv & {
	MAIL_GEAR?: string;
	MAIL_SHOOTS?: string;
	MAIL_EVENTS?: string;
	MAIL_WELCOME?: string;
	ADMIN_EMAILS?: string;
};

const since = (now: Date) => new Date(now.getTime() - 48 * 3600_000).toISOString();

interface Note {
	kind: string;
	ref: string;
	person: string;
	setting: Outgoing['setting'];
	essential?: boolean;
	now?: boolean;
	subject: string;
	line: string;
	path: string;
	label: string;
	blocks: (origin: string) => MailBlock[];
	why: string;
	ics?: string | null;
	/** Whose leaders get replies (an event's team); unset = from the kind. */
	team?: ReplyTeam;
}

async function post(run: Run, n: Note): Promise<number> {
	const outcome = await sendToMember(run, {
		kind: n.kind,
		ref: n.ref,
		person: n.person,
		team: n.team,
		setting: n.setting,
		essential: n.essential,
		now: n.now,
		guardian: 'copy',
		digest: { title: n.subject, line: n.line, path: n.path },
		build: (links) => ({
			...memberEmail({
				subject: n.subject,
				preheader: n.line,
				label: n.label,
				heading: n.subject,
				blocks: n.blocks(links.origin),
				why: n.why,
				links
			}),
			...calendarFile('event.ics', n.ics)
		})
	});
	return outcome === 'sent' ? 1 : 0;
}

async function gear(run: Run): Promise<number> {
	const { db, now } = run;
	const today = churchTime(now).day;
	const [fixed, due] = await Promise.all([
		db
			.prepare(
				`SELECT f.id, f.person, g.name FROM faults f LEFT JOIN gear g ON g.id = f.gear_id
				 WHERE f.state = 'fixed' AND f.archived_at IS NULL AND f.updated_at >= ?
				 AND lower(f.updated_by) != lower(f.person)`
			)
			.bind(since(now))
			.all<{ id: string; person: string; name: string | null }>(),
		db
			.prepare(
				`SELECT l.id, l.person, l.due_on, l.gear_id, g.name FROM gear_loans l JOIN gear g ON g.id = l.gear_id
				 WHERE l.returned_at IS NULL AND l.archived_at IS NULL AND l.due_on IN (?, ?)`
			)
			.bind(today, addDays(today, 1))
			.all<{ id: string; person: string; due_on: string; gear_id: string; name: string }>()
	]);
	let sent = 0;
	for (const f of fixed.results)
		sent += await post(run, {
			kind: 'fault-fixed',
			ref: f.id,
			person: f.person,
			setting: 'gear',
			subject: `Fixed: ${f.name ?? 'the problem you reported'}`,
			line: 'What you reported is marked fixed. Thank you for saying.',
			path: '/my/help',
			label: 'Gear',
			blocks: (origin) => faultBlocks({ origin }),
			why: 'You get this about things you reported.'
		});
	for (const l of due.results)
		sent += await post(run, {
			kind: 'kit-due',
			ref: `${l.id}:${l.due_on}`,
			person: l.person,
			setting: 'gear',
			essential: true,
			subject: `${l.name} is due back ${l.due_on === today ? 'today' : 'tomorrow'}`,
			line: 'When it is back, mark it returned.',
			path: kitPath(l.gear_id),
			label: 'Kit',
			blocks: (origin) => kitBlocks({ origin, item: l.name, itemId: l.gear_id, due: l.due_on }),
			why: 'You get this about kit you have out.'
		});
	return sent;
}

/** Roster people with what their sign-in opens. */
async function roles(run: Run, env: PlacesEnv) {
	const out: {
		rota: string;
		roles: NonNullable<Awaited<ReturnType<typeof accessByEmail>>>['roles'];
	}[] = [];
	for (const p of run.people) {
		const access = p.email ? await accessByEmail(run.db, p.email, env.ADMIN_EMAILS) : null;
		if (access) out.push({ rota: p.rota, roles: access.roles });
	}
	return out;
}

async function shoots(run: Run, env: PlacesEnv): Promise<number> {
	const { db, now } = run;
	const today = churchTime(now).day;
	const from = since(now);
	const ahead = (await listShoots(db)).filter((s) => s.date > today);
	const freed = new Set(
		(
			await db
				.prepare(`SELECT shoot_id || ':' || person AS k FROM shoot_claims WHERE archived_at >= ?`)
				.bind(from)
				.all<{ k: string }>()
		).results.map((r) => r.k)
	);
	let sent = 0;
	const tomorrow = addDays(today, 1);
	for (const s of ahead.filter((x) => x.date === tomorrow && x.claims.length)) {
		// One read a job, not one a person: the cheat sheet's settings as published.
		const cards = new Map(
			await Promise.all(
				[...new Set(s.claims.map((c) => c.job))].map(
					async (job) => [job, readyCard(await getFieldCard(db, job))] as const
				)
			)
		);
		for (const c of s.claims) {
			if (!(await shootRemindersOn(db, c.person))) continue;
			const learning = await shootLearning(db, {
				shoot: s.id,
				job: c.job,
				situations: s.situations,
				person: c.person
			});
			sent += await post(run, {
				kind: 'shoot-tomorrow',
				ref: `${s.id}:${s.date}`,
				person: c.person,
				setting: 'shoots',
				essential: true,
				now: true,
				subject: `Tomorrow: ${s.title}`,
				line: [clock(s.start), s.place].filter(Boolean).join(', '),
				path: `/my/shoots?open=${encodeURIComponent(s.id)}`,
				label: 'Shoot',
				blocks: (origin) =>
					shootListBlocks({
						origin,
						id: s.id,
						job: c.job,
						card: { date: s.date, start: s.start, title: s.title, place: s.place },
						end: s.endTime,
						uploadBy: s.uploadBy,
						brief: s.brief,
						settings: cards.get(c.job)?.settings ?? [],
						tricky: trickyOf(cards.get(c.job), s.situations),
						learning
					}),
				ics: oneEventCalendar((stamp) => shootEvent(s, c.person, stamp), now),
				why: 'You get this for shoots you hold a spot on.'
			});
		}
	}
	const open = ahead.filter((s) => s.claims.length < s.needs);
	const news = open.flatMap((s) => [
		...(s.createdAt >= from ? [{ s, kind: 'shoot-new', ref: s.id, word: 'New shoot' }] : []),
		...[...freed]
			.filter((k) => k.startsWith(`${s.id}:`))
			.map((k) => ({ s, kind: 'shoot-open', ref: k, word: 'A spot opened' }))
	]);
	if (!news.length) return sent;
	for (const p of await roles(run, env)) {
		if (!can(p.roles, 'shoots.read')) continue;
		for (const n of news) {
			// Not to whoever is already on it, or who gave the spot back.
			if (n.s.claims.some((c) => stopKey(c.person) === stopKey(p.rota))) continue;
			if (n.ref.toLowerCase() === `${n.s.id}:${p.rota}`.toLowerCase()) continue;
			sent += await post(run, {
				kind: n.kind,
				ref: n.ref,
				person: p.rota,
				setting: 'shoots',
				subject: `${n.word}: ${n.s.title}, ${monthDay(n.s.date)}`,
				line: [monthDay(n.s.date), clock(n.s.start), n.s.place].filter(Boolean).join(', '),
				path: '/my/shoots',
				label: 'Shoots',
				ics: openShootCalendar(n.s, now),
				blocks: (origin) =>
					placeBlocks({
						origin,
						type: 'shoot',
						mine: false,
						card: { date: n.s.date, start: n.s.start, title: n.s.title, place: n.s.place }
					}),
				why: 'You get shoots because you are on the Creative team.'
			});
		}
	}
	return sent;
}

async function events(run: Run, env: PlacesEnv): Promise<number> {
	const { db, now } = run;
	const today = churchTime(now).day;
	const from = since(now);
	const ahead = (await listEvents(db, { from: addDays(today, 1) })).filter((e) => !e.draft);
	let sent = 0;
	const tomorrow = addDays(today, 1);
	for (const e of ahead.filter((x) => x.date === tomorrow))
		for (const role of e.roles)
			for (const place of role.places)
				sent += await post(run, {
					kind: 'event-tomorrow',
					ref: `${e.id}:${role.id}:${e.date}`,
					person: place.person,
					team: replyTeamOf(e.team),
					setting: 'events',
					essential: true,
					now: true,
					subject: `Tomorrow: ${role.name} at ${e.title}`,
					line: [clock(e.start), e.place].filter(Boolean).join(', '),
					path: '/my/events',
					label: 'Event',
					ics: oneEventCalendar(
						(stamp) => myEventEvent({ event: e, roles: [role.name] }, stamp),
						now
					),
					blocks: (origin) =>
						placeBlocks({
							origin,
							type: 'event',
							mine: true,
							card: { date: e.date, start: e.start, title: e.title, place: e.place }
						}),
					why: 'You get this for events you have a place on.'
				});
	const freed = (
		await db
			.prepare(`SELECT id, event_id, person FROM event_assignments WHERE archived_at >= ?`)
			.bind(from)
			.all<{ id: string; event_id: string; person: string }>()
	).results;
	const open = ahead.filter((e) => e.roles.some((r) => r.places.length < r.needs));
	const news = open.flatMap((e) => [
		...(e.createdAt >= from
			? [{ e, kind: 'event-new', ref: e.id, word: 'New event', by: '' }]
			: []),
		...freed
			.filter((f) => f.event_id === e.id)
			.map((f) => ({ e, kind: 'event-open', ref: f.id, word: 'A place opened', by: f.person }))
	]);
	if (!news.length) return sent;
	for (const p of await roles(run, env)) {
		const teams = readableTeams(p.roles, false);
		for (const n of news) {
			// An open place on one of their own teams' roles (a shared event has several teams).
			const open = n.e.roles.some(
				(r) => r.places.length < r.needs && teams.includes(roleTeam(n.e.team, r.jobKey))
			);
			if (!open) continue;
			if (stopKey(n.by) === stopKey(p.rota)) continue;
			if (n.e.roles.some((r) => r.places.some((x) => stopKey(x.person) === stopKey(p.rota))))
				continue;
			sent += await post(run, {
				kind: n.kind,
				ref: n.ref,
				person: p.rota,
				team: replyTeamOf(n.e.team),
				setting: 'events',
				subject: `${n.word}: ${n.e.title}, ${monthDay(n.e.date)}`,
				line: [monthDay(n.e.date), clock(n.e.start), n.e.place].filter(Boolean).join(', '),
				path: '/my/events',
				label: 'Events',
				ics: openEventCalendar(n.e, now),
				blocks: (origin) =>
					placeBlocks({
						origin,
						type: 'event',
						mine: false,
						card: { date: n.e.date, start: n.e.start, title: n.e.title, place: n.e.place }
					}),
				why: 'You get events for your team.'
			});
		}
	}
	return sent;
}

/**
 * Welcome, once ever. Everyone already on a rota the first time this runs is noted as welcomed
 * (line 'seed') and never emailed, so switching on does not greet the whole team.
 */
async function welcome(run: Run): Promise<number> {
	const { db, now } = run;
	const today = churchTime(now).day;
	const active = run.people.filter((p) => p.status === 'On rota' || p.creativeRota);
	const seeded = await db
		.prepare(`SELECT 1 FROM member_mail WHERE kind = 'welcome' AND person = '*'`)
		.first();
	if (!seeded) {
		const insert = db.prepare(
			`INSERT OR IGNORE INTO member_mail (kind, ref, person, state, day, created_at, line)
			 VALUES ('welcome', 'ever', ?, 'sent', ?, ?, 'seed')`
		);
		await db.batch(
			['*', ...active.map((p) => stopKey(p.rota))].map((p) =>
				insert.bind(p, today, now.toISOString())
			)
		);
		return 0;
	}
	const done = new Set(
		(
			await db
				.prepare(`SELECT person FROM member_mail WHERE kind = 'welcome' AND line = 'seed'`)
				.all<{ person: string }>()
		).results.map((r) => r.person)
	);
	// By first name, from Setup C10.
	const leaders = coordinatorList(
		((await getMeta(db))?.setup?.coordinators ?? '')
			.split(/[,&]| and /)
			.map((n) => firstName(n.trim()))
			.filter(Boolean)
	);
	let sent = 0;
	for (const p of active.filter((x) => !done.has(stopKey(x.rota))))
		sent += await post(run, {
			kind: 'welcome',
			ref: 'ever',
			person: p.rota,
			setting: null,
			subject: 'Welcome to the team',
			line: 'Sign in with this email address to see your Sundays and your first steps.',
			path: '/my',
			label: 'Welcome',
			blocks: (origin) => welcomeBlocks({ origin, leaders }),
			why: 'You get this once, because you joined the team.'
		});
	// On the day set for this email (Wednesday unless a leader moved it): whoever has a planned
	// first Sunday coming up, up to and including the next Sunday.
	const t = churchTime(now);
	if (!dueNow('first-sunday', run.controls['first-sunday'], t)) return sent;
	const plans = await db
		.prepare(
			`SELECT person, date, buddy FROM shadow_plans
			 WHERE ended_at IS NULL AND date > ? AND date <= ?`
		)
		.bind(today, addDays(today, 7 - t.weekday))
		.all<{ person: string; date: string; buddy: string }>();
	for (const plan of plans.results)
		sent += await post(run, {
			kind: 'first-sunday',
			ref: 'ever',
			person: plan.person,
			setting: null,
			subject: 'Your first Sunday',
			line: plan.buddy
				? `${monthDay(plan.date)}. ${firstName(plan.buddy)} is with you. The page says when to arrive.`
				: `${monthDay(plan.date)}. The page says when to arrive and who to find.`,
			path: '/my/first-sunday',
			label: 'First Sunday',
			// No buddy in the file: no other names.
			ics: dayCalendar(plan.date, 'first', 'your first Sunday', now),
			blocks: (origin) =>
				firstSundayBlocks({
					origin,
					date: plan.date,
					buddy: plan.buddy ? firstName(plan.buddy) : ''
				}),
			why: 'You get this once, before your first Sunday.'
		});
	return sent;
}

export async function runPlacesMail(
	db: D1Database,
	env: PlacesEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	try {
		const on = {
			gear: kindOn(env, env.MAIL_GEAR),
			shoots: kindOn(env, env.MAIL_SHOOTS),
			events: kindOn(env, env.MAIL_EVENTS),
			welcome: kindOn(env, env.MAIL_WELCOME)
		};
		const hour = churchTime(now).hour;
		if (!Object.values(on).some(Boolean) || hour < 9 || hour >= 20) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		let sent = 0;
		if (on.gear) sent += await gear(run);
		if (on.shoots) sent += await shoots(run, env);
		if (on.events) sent += await events(run, env);
		if (on.welcome) sent += await welcome(run);
		if (sent) console.log(`[places mail] sent ${sent}`);
		return sent;
	} catch (e) {
		console.error('[places mail] stopped', (e as Error).name);
		return 0;
	}
}
