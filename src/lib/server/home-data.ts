// What the home base reads (docs/TEAMS-PLAN.md "Home base"): existing reads only, gathered once
// per request into the plain `HomeData` that `modulesFor` (src/lib/home) turns into modules.
// Every read is its own try: home must draw with whatever it could read, never fail. The privacy
// rules live here, before anything reaches a module: first names only; new people only if they
// are in the team directory and not hidden; a picture only if `isPublicReady`; a post carries no
// maker; counts only for the team's month. Nothing here writes.
import { can, isGrantRole, type AnyRole } from '#lib/capabilities.js';
import { SLOT_COLUMNS, SLOT_KEYS } from '#lib/rota-types.js';
import { longDate, timeWords } from '#lib/team.js';
import { spotsLeft } from '#lib/shoots.js';
import { weekOf } from '#lib/social.js';
import { teamRolesFromGrants, teamsFor, type Membership } from '#lib/teams.js';
import type { ClearedPicture, HomeData, NewItem } from '#lib/home/types.js';
import { readerFor, newsFor } from './announcements.js';
import { seatWhere } from './av-seats-sql.js';
import { courseVisibleTo, liveCourses, publishedCourseStamps } from './courses.js';
import { listRecaps, myRecaps } from './recap.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import { listShoots } from './shoots.js';
import { listWeek } from './social.js';
import { getMedia, isPublicReady, listMedia, mediaUrl, type Media } from './media.js';
import { loadDirectory } from './profiles.js';
import { loadPanicDeck, viewerJobs } from './panic-cards.js';
import { getMark, lastVisit } from './home-marks.js';
import { loadResume } from './home-resume.js';
import { liveNote } from './coordinator-note.js';
import { loadInviteFacts } from './invites.js';
import { loadTourState } from './tours.js';
import { chatHomeFor } from './chat-notify.js';
import { loadFaith } from './faith.js';
import { teamInputsFor } from './team-members.js';
import type { MySundaysData } from './team-sundays.js';

const DAY_MS = 86_400_000;
/** How far back "new" can reach, whatever the last visit says. */
export const NEW_WINDOW_DAYS = 30;
/** With no earlier visit, a week. */
export const FIRST_VISIT_DAYS = 7;
/** People new to the team are welcomed for this long. */
export const WELCOME_DAYS = 14;

async function safe<T>(fallback: T, run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch {
		return fallback;
	}
}

/** The cut for "New since": the last visit, never older than 30 days; a week for a first visit. */
export function sinceFor(lastAt: string | null, now: Date): string {
	const floor = now.getTime() - NEW_WINDOW_DAYS * DAY_MS;
	const t = lastAt ? Date.parse(lastAt) : now.getTime() - FIRST_VISIT_DAYS * DAY_MS;
	return new Date(Math.max(Number.isFinite(t) ? t : floor, floor)).toISOString();
}

/** The person's teams, with `derived` set, from the same inputs `accessFor` uses. */
export async function homeTeams(
	db: D1Database,
	who: { rota: string; email: string; roles: readonly AnyRole[] },
	today: string
): Promise<Membership[]> {
	const i = await teamInputsFor(db, { rota: who.rota, email: who.email }, today);
	return teamsFor({
		rota: who.rota,
		stored: [...i.stored, ...teamRolesFromGrants(who.roles.filter(isGrantRole))],
		training: i.training,
		services: i.services,
		today,
		creativeRota: i.creativeRota,
		bandRota: i.bandRota
	});
}

/** The next Sunday as home says it: a planned first Sunday counts when it comes before the rota's. */
export function homeNext(
	sundays: Pick<MySundaysData, 'next'>,
	plan: { date: string; jobLabel: string } | null,
	today: string
): HomeData['next'] {
	const n = sundays.next;
	const p = plan && plan.date.slice(0, 10) >= today ? plan : null;
	if (p && (!n || p.date.slice(0, 10) < n.date.slice(0, 10)))
		return { date: p.date.slice(0, 10), roles: [p.jobLabel], time: null, shadow: true };
	if (!n) return null;
	return {
		date: n.date.slice(0, 10),
		roles: n.jobs.map((j) => j.role),
		time: n.jobs[0]?.time ? timeWords(n.jobs[0].time) : null,
		shadow: false
	};
}

/** A picture a team page may show: ready for public use, or nothing. */
async function clearedPicture(db: D1Database, id: string): Promise<ClearedPicture | null> {
	const m = await getMedia(db, id);
	return m && m.kind === 'image' && isPublicReady(m) ? asPicture(m) : null;
}

function asPicture(m: Media): ClearedPicture {
	return { id: m.id, src: mediaUrl(m.id, m.sizes[0] ?? m.width), alt: m.alt };
}

export interface HomeCtx {
	rota: string;
	/** `personKey(locals)`. */
	key: string;
	roles: readonly AnyRole[];
	teams: readonly Membership[];
	today: string;
	now: Date;
	live: boolean;
	next: HomeData['next'];
	welcome: boolean;
	setUp: HomeData['setUp'];
	/** The job path step the page already read (`nextLearningStep`), or null. */
	path?: { title: string; label: string; job: string } | null;
}

/** What the home's reads need to start: nothing from the Sunday, the path or the first-run card. */
export type HomeEarlyCtx = Pick<
	HomeCtx,
	'rota' | 'key' | 'roles' | 'teams' | 'today' | 'now' | 'live'
>;

/** The reads `startHomeReads` began, handed to `loadHomeData` so the page can start them early. */
export type HomeReads = ReturnType<typeof startHomeReads>;

/**
 * Starts every home read that needs only who the person is and which teams they are on, so the
 * page can run them beside its own Sunday reads instead of after them (docs/PERFORMANCE.md "Home
 * page, 2026-12-10"). Nothing here throws; a promise nobody awaits is marked handled.
 */
export function startHomeReads(
	db: D1Database,
	c: HomeEarlyCtx,
	/** The job path step, once the page knows it (it is read beside these, not before them). */
	path: Promise<HomeCtx['path']> = Promise.resolve(null)
) {
	const { rota, roles, today, now } = c;
	// Module 3 (the unfinished thing and the offers) needs the job path, so it starts when that
	// answers (never throws; hidden during a live run).
	const pickP = c.live
		? Promise.resolve({ resume: null, nexts: [] })
		: path.then((p) => loadResume(db, { person: c.key, roles, path: p ?? null }));
	// The last visit sets the "since" cut; only four tasks need it, each after its own read, so
	// it is read beside them instead of before them (docs/PERFORMANCE.md).
	const visitP = lastVisit(db, c.key);
	const sinceP = visitP.then((v) => sinceFor(v.at, now));
	// Module 11: what is waiting in Chat. Null when chat is closed to them, during a live run, or
	// when there is nothing to say (counts and one announcement; never throws).
	const chatP: Promise<HomeData['chat']> =
		can(roles, 'chat.read') && !c.live
			? chatHomeFor(db, { key: c.key, rota: rota || null, roles }).catch(() => null)
			: Promise.resolve(null);
	// The day's faith (public-domain texts and the person's opt-ins): never throws, hidden during a run.
	const faithP = c.live
		? Promise.resolve(null)
		: loadFaith(db, today, now, c.key).catch(() => null);
	const creative = c.teams.some((t) => t.team === 'creative') || can(roles, 'rota.read');
	const av = c.teams.some((t) => t.team === 'av') || can(roles, 'rota.read');
	const monthStart = `${today.slice(0, 8)}01`;
	const photoSince = new Date(now.getTime() - WELCOME_DAYS * DAY_MS).toISOString();

	const restP = Promise.all([
		// News: the reader's own audience, published after the cut.
		safe<NewItem[]>([], async () => {
			if (!rota) return [];
			const all = await newsFor(db, await readerFor(db, rota, roles, today), rota, today);
			const since = await sinceP;
			return all
				.filter((n) => n.publishedAt > since)
				.map((n) => ({
					kind: 'news' as const,
					sem: 'news',
					text: n.title,
					href: `/my/news/${n.slug}`,
					at: n.publishedAt
				}));
		}),
		// The latest recap, and the reader's own part of it.
		safe<{
			recap: HomeData['recap'];
			recapNew: NewItem | null;
		}>({ recap: null, recapNew: null }, async () => {
			if (sundayShelved('recap') || !can(roles, 'recap.own'))
				return { recap: null, recapNew: null };
			const [[latest], mine, since] = await Promise.all([
				listRecaps(db, 1),
				rota ? myRecaps(db, rota, 1) : [],
				sinceP
			]);
			const own = mine[0] && latest && mine[0].row.date === latest.date ? mine[0] : null;
			const fresh = mine[0] && (mine[0].row.publishedAt || mine[0].row.generatedAt) > since;
			return {
				recap: latest ? { date: latest.date, served: latest.data.served.length, own: !!own } : null,
				recapNew:
					mine[0] && fresh
						? {
								kind: 'recap' as const,
								sem: 'recap',
								text: `Your Sunday, ${longDate(mine[0].row.date)}`,
								href: `/my/recap/${mine[0].row.date}`,
								at: mine[0].row.publishedAt || mine[0].row.generatedAt
							}
						: null
			};
		}),
		// Guides added or changed (course lessons are guides in the `course` area: left out).
		safe<NewItem[]>([], async () => {
			if (!can(roles, 'guides.read')) return [];
			const since = await sinceP;
			const { results } = await db
				.prepare(
					`SELECT slug, title, updated_at FROM wiki_pages
						 WHERE archived_at IS NULL AND unpublished = 0 AND area != 'course' AND updated_at > ?
						 ORDER BY updated_at DESC LIMIT 3`
				)
				.bind(since)
				.all<{ slug: string; title: string; updated_at: string }>();
			return results.map((r) => ({
				kind: 'guide' as const,
				sem: 'guides',
				text: `Guide: ${r.title}`,
				href: `/wiki/${r.slug}`,
				at: r.updated_at
			}));
		}),
		// Courses published after the cut that this person may open.
		safe<NewItem[]>([], async () => {
			if (!can(roles, 'team.enter')) return [];
			const [stamps, live, since] = await Promise.all([
				publishedCourseStamps(db),
				liveCourses(db),
				sinceP
			]);
			const open = new Set(live.filter((c2) => courseVisibleTo(roles, c2)).map((c2) => c2.slug));
			return stamps
				.filter((d) => d.at > since && open.has(d.slug))
				.sort((a, b) => b.at.localeCompare(a.at))
				.slice(0, 3)
				.map((d) => ({
					kind: 'course' as const,
					sem: 'courses',
					text: `Course: ${d.title}`,
					href: `/my/learn/c/${d.slug}`,
					at: d.at
				}));
		}),
		// New people: first seen lately, in the directory and not hidden, never the viewer.
		safe<HomeData['welcomed']>([], async () => {
			if (!can(roles, 'team.directory')) return [];
			const cut = new Date(now.getTime() - WELCOME_DAYS * DAY_MS).toISOString();
			const { results } = await db
				.prepare(
					`SELECT person, first_seen FROM newcomer_welcome WHERE first_seen > ? ORDER BY first_seen DESC LIMIT 12`
				)
				.bind(cut)
				.all<{ person: string; first_seen: string }>();
			if (!results.length) return [];
			const dir = await loadDirectory(db, { person: rota, moderate: true }, today);
			const open = new Map(
				dir.filter((p) => !p.you && !p.hidden?.picture && !p.hidden?.text).map((p) => [p.rota, p])
			);
			return results.flatMap((r) => {
				const p = open.get(r.person);
				const name = p?.name.trim().split(/\s+/)[0];
				return p && name ? [{ name, at: r.first_seen }] : [];
			});
		}),
		// Shoots still to come and open.
		safe<HomeData['shoots']>([], async () => {
			if (!can(roles, 'shoots.read')) return [];
			return (await listShoots(db))
				.filter((s) => s.status === 'open' && s.date >= today)
				.slice(0, 4)
				.map((s) => ({
					id: s.id,
					title: s.title,
					date: s.date,
					spots: spotsLeft(s),
					createdAt: s.createdAt
				}));
		}),
		// This week's desk (main account): the count, and what went out with a cleared picture.
		safe<{ desk: number; out: HomeData['posts'] }>({ desk: 0, out: [] }, async () => {
			if (!can(roles, 'social.read')) return { desk: 0, out: [] };
			const week = await listWeek(db, weekOf(today), 'main');
			const posted = week.filter((p) => p.state === 'posted' && p.postedAt).slice(0, 3);
			// No maker, no caption: a title, when, and a cleared picture or none (read together).
			const out: HomeData['posts'] = await Promise.all(
				posted.map(async (p) => ({
					id: p.id,
					title: p.title,
					postedAt: p.postedAt!,
					picture: p.media[0] ? await clearedPicture(db, p.media[0]) : null
				}))
			);
			return { desk: week.length, out };
		}),
		// Pictures cleared for public use, newest first (Creative and coordinators).
		safe<ClearedPicture[]>([], async () => {
			if (!creative) return [];
			return (await listMedia(db, { filter: 'ready', kind: 'image' }))
				.filter((m) => m.updatedAt > photoSince && isPublicReady(m))
				.slice(0, 3)
				.map(asPicture);
		}),
		// The team's month, counts only.
		safe<HomeData['together']>({ sundays: 0, posts: 0, lessons: 0, shoots: 0 }, async () => {
			const filled = [
				...SLOT_KEYS.map((k) => `trim(${SLOT_COLUMNS[k]}) <> ''`),
				// Seats past the old columns (src/lib/slots.ts).
				seatWhere(`trim(value) <> ''`)
			].join(' OR ');
			const one = async (sql: string, ...bind: string[]) =>
				(
					await db
						.prepare(sql)
						.bind(...bind)
						.first<{ n: number }>()
				)?.n ?? 0;
			const [sundays, postsOut, lessons, shootsDone] = await Promise.all([
				one(
					`SELECT COUNT(DISTINCT substr(date, 1, 10)) AS n FROM services
						 WHERE substr(date, 1, 10) >= ? AND substr(date, 1, 10) < ? AND (${filled})`,
					monthStart,
					today
				),
				one(
					`SELECT COUNT(*) AS n FROM social_posts
						 WHERE state = 'posted' AND account = 'main' AND archived_at IS NULL AND posted_at >= ?`,
					monthStart
				),
				one(
					`SELECT COUNT(*) AS n FROM course_progress WHERE undone_at IS NULL AND done_at >= ?`,
					monthStart
				),
				one(
					`SELECT COUNT(*) AS n FROM shoots WHERE status = 'done' AND date >= ? AND date <= ?`,
					monthStart,
					today
				)
			]);
			return { sundays, posts: postsOut, lessons, shoots: shootsDone };
		}),
		// Quick help cards for the person's job (AV and coordinators).
		safe(0, async () => {
			if (!av || !can(roles, 'gear.read')) return 0;
			const jobs = await viewerJobs(db, rota || null, today);
			return (await loadPanicDeck(db, { jobs })).cards.length;
		}),
		// Module 4 (the note), module 8 (invitations) and the tours switch both read.
		safe<Pick<HomeData, 'note' | 'invite' | 'toursOff'>>({}, async () => {
			const [n, readMark, tours, facts] = await Promise.all([
				liveNote(db),
				getMark(db, c.key, 'note'),
				loadTourState(db, c.key),
				loadInviteFacts(db, { rota, key: c.key, teams: c.teams, today })
			]);
			return {
				note: n ? { ...n, read: readMark?.value === n.version } : null,
				invite: facts,
				toursOff: tours.off
			};
		})
	]);
	// Never an unhandled rejection if the page stops before it asks for them.
	for (const p of [visitP, sinceP, chatP, faithP, restP, pickP]) p.catch(() => {});
	return { visitP, sinceP, chatP, faithP, restP, pickP };
}

export async function loadHomeData(
	db: D1Database,
	c: HomeCtx,
	reads: HomeReads = startHomeReads(db, c, Promise.resolve(c.path ?? null))
): Promise<HomeData> {
	const pickP = reads.pickP;
	const [
		[news, recaps, guides, courses, welcomed, shoots, posts, photos, together, helpCards, extras],
		pick,
		visit,
		since,
		chat,
		faith
	] = await Promise.all([
		reads.restP,
		pickP,
		reads.visitP,
		reads.sinceP,
		reads.chatP,
		reads.faithP
	]);

	return {
		today: c.today,
		live: c.live,
		next: c.next,
		welcome: c.welcome,
		deskPosts: posts.desk,
		since,
		quietBefore: visit.quiet,
		news,
		recapNew: recaps.recapNew,
		guides,
		courses,
		welcomed,
		shoots,
		posts: posts.out,
		photos,
		recap: recaps.recap,
		together,
		helpCards,
		setUp: c.setUp,
		faith,
		...extras,
		resume: pick.resume,
		nexts: pick.nexts,
		chat
	};
}
