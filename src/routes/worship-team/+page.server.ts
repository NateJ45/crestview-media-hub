// Worship home: the same calm page as /my (docs/DESIGN.md "Home, the calm page"), built from the
// same components and `src/lib/home/my-home.ts`: the band and choir dates that wait for an answer,
// the next date as a lead card, the dates coming up, the month, and the worship team's quiet cards
// (news, the course, this week's order and playlist). Never contact details, away dates, the
// Roster, enquiries or health: only what the Worship workspace's helpers (worship-view.ts) cut
// down for it. Every answer is an action that already exists (band confirm and decline, the
// choir's `sing` below). Days away are the person's own, pressed on the month (away-month.ts): someone
// on the AV or Creative rota saves them through `/my`, someone only on the band list through `away` below.
import { getHubSettings } from '#lib/server/hub-settings.js';
import { bandOn } from '#lib/server/band-rota.js';
import { bandSetlistFor } from '#lib/server/band-this-sunday.js';
import { homeMusic } from '#lib/server/home-music.js';
import { homeBandSeats } from '#lib/server/home-band.js';
import { getMeta, todayIso } from '#lib/server/db.js';
import { env } from 'cloudflare:workers';
import {
	awayDaysInput,
	bandKeepsAway,
	loadAwayMonth,
	saveAwayDays
} from '#lib/server/away-month.js';
import { homeShoots } from '#lib/server/home-shoots.js';
import { teamDeps } from '#lib/server/team-env.js';
import { can } from '#lib/capabilities.js';
import { courseTeam } from '#lib/courses.js';
import { newsFor, readerFor } from '#lib/server/announcements.js';
import { liveCourses } from '#lib/server/courses.js';
import { myUpcomingEvents } from '#lib/server/events.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { bandWho } from '#lib/server/band-route.js';
import { saidSo, sayAll } from '#lib/cant-words.js';
import { askedBefore, pickNote, pickedCover } from '#lib/server/worship-cover.js';
import { worshipSignups } from '#lib/server/bring-in.js';
import { loadWorshipSunday } from '#lib/server/worship-view.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import { orderDay } from '#lib/server/team-order.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import { worshipItems } from '#lib/server/all-needs.js';
import { isOnChoir, myChoirAnswers, setChoirSunday } from '#lib/server/choir.js';
import { helloFor } from '#lib/home/greeting.js';
import { worshipCards } from '#lib/home/home-cards.js';
import { serviceTime } from '#lib/team.js';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

/** The person's own month of days away, or null when no rota they are on keeps them. */
async function ownAway(locals: App.Locals, today: string, now: Date) {
	if (can(locals.roles, 'team.enter') && locals.rota)
		return loadAwayMonth(env.DB, {
			person: locals.rota,
			onRota: true,
			band: can(locals.roles, 'band.read'),
			today,
			action: '/my?/away',
			now
		});
	const who = bandWho(locals);
	if (!can(locals.roles, 'band.read') || !(await bandKeepsAway(env.DB, who))) return null;
	return loadAwayMonth(env.DB, {
		person: who,
		onRota: false,
		band: true,
		today,
		action: '/worship-team?/away',
		now
	});
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'worship.enter', url);
	depends('rota:data');
	const now = new Date();
	const today = todayIso(now);
	const me = personKey(locals);
	// Every read starts at once; each waits only for what it needs (docs/PERFORMANCE.md).
	const fromP = currentTeamDay(env.DB, today, now);
	const sundayP = loadWorshipSunday(env.DB, today);
	// The choir sings in one service: the member's own answer for that Sunday.
	const choirP = isOnChoir(env.DB, me)
		.then((on) =>
			on
				? sundayP.then(async (s) =>
						s.date
							? {
									date: s.date,
									answer: ((await myChoirAnswers(env.DB, me, [s.date])).get(s.date) ?? '') as
										'' | 'yes' | 'no',
									when: ''
								}
							: null
					)
				: null
		)
		.catch(() => null);
	const bandP = homeBandSeats(env.DB, bandWho(locals) || me, locals.roles, today).catch(() => []);
	const settingsP = getHubSettings(env.DB);
	// The Worship workspace's Needs you: band services still short, people who can't make a Sunday,
	// offers and swaps to answer, new band sign-ups; the worship leader's first block.
	const needsP = settingsP.then((st) =>
		can(locals.roles, 'band.manage') && bandOn(st)
			? worshipItems(env.DB, locals.roles, today)
			: null
	);
	const signupsP = needsP.then(async (n) =>
		!n && can(locals.roles, 'band.enquiries')
			? (await worshipSignups(env.DB)).map((r) => ({ id: r.id, jobs: r.jobs }))
			: []
	);
	const [
		from,
		sunday,
		choir,
		band,
		needs,
		signups,
		meta,
		worship,
		news,
		courses,
		mine,
		playlists,
		music,
		away,
		shoots
	] = await Promise.all([
		fromP,
		sundayP,
		choirP,
		bandP,
		needsP,
		signupsP,
		getMeta(env.DB),
		// The documents are Sunday's even while a special service (a concert) comes first.
		Promise.all([sundayP, orderDay(env.DB, today)]).then(([s, day]) =>
			s.date ? worshipWeek(env.DB, day === today ? s.date : day) : null
		),
		readerFor(env.DB, locals.rota, locals.roles, today).then((reader) =>
			newsFor(env.DB, reader, me, today)
		),
		liveCourses(env.DB),
		// The person's own places on events (a band member off the rota is guest:<id>).
		myUpcomingEvents(env.DB, me, today).catch(() => []),
		// The week's Spotify playlist (empty while the band rota is off).
		sundayP.then((s) => bandSetlistFor(env.DB, s.date).catch(() => [])),
		homeMusic(env.DB, me, today).catch((): Record<string, number> => ({})),
		ownAway(locals, today, now).catch(() => null),
		homeShoots(env.DB, me, locals.roles, today).catch(() => [])
	]);
	const setup = meta?.setup ?? null;
	const course = courses.find((c) => courseTeam(c.slug, c.meta.job, c.meta.team) === 'worship');
	const firstNews = news.find((n) => n.audience === 'worship' && n.unread);
	const links = [
		...(can(locals.roles, 'guides.read')
			? [{ label: 'Band and booth guides', href: '/wiki' }]
			: []),
		...(can(locals.roles, 'worship.guides')
			? [{ label: 'Edit the guides', href: '/admin/wiki' }]
			: []),
		{ label: 'All worship news', href: '/worship-team/news' }
	];
	const orderHref = '/my/schedule/next?tab=order';
	return {
		today,
		from,
		hello: helloFor(now),
		name: (locals.rota ?? '').trim().split(/\s+/)[0] || 'there',
		// Their own days away; null for someone on no rota that keeps them (a choir member).
		awayMonth: away,
		shoots,
		// What a tab still on the build before 2026-12-19 reads, so a deploy under an open tab never breaks
		// it. Goes with the next change here.
		awayHref: '/worship-team#away',
		awayItems: [] as string[],
		away: [] as never[],
		week: { date: sunday.date },
		hasOrder: !!worship?.ordered.length,
		orderHref,
		band: band.map((b) => ({
			...b,
			time: serviceTime(setup, b.name as Parameters<typeof serviceTime>[1], b.date, false)
		})),
		choir,
		// How many charts and recordings are on each date they sing or play.
		music,
		events: mine.map(({ event, roles }) => ({
			id: event.id,
			title: event.title,
			date: event.date,
			roles
		})),
		needs,
		signups,
		canWriteNews: can(locals.roles, 'team.news', 'worship'),
		more: worshipCards({
			news: firstNews
				? {
						slug: firstNews.slug,
						title: firstNews.title,
						by: firstNews.by,
						publishedAt: firstNews.publishedAt
					}
				: null,
			course: course
				? { slug: course.slug, title: course.title, lessons: course.meta.lessons.length }
				: null,
			playlists: playlists
				.filter((d) => d.playlistUrl)
				.map((d) => ({ label: d.label, url: d.playlistUrl })),
			orderHref,
			hasOrder: !!worship?.ordered.length,
			links
		})
	};
};

export const actions: Actions = {
	// Days pressed on the month by someone only on the band list: kept in `away_dates` where the worship
	// leader already sees them, never sent to the AV rota (as the band's Me page did).
	away: async ({ request, locals, url }) => {
		requireCan(locals, 'band.read', url);
		const who = bandWho(locals);
		if (!(await bandKeepsAway(env.DB, who)))
			return fail(403, { message: 'You are not on the band rota.' });
		const r = await saveAwayDays(
			{ db: teamDeps().db, sheet: null },
			who,
			awayDaysInput(await request.formData()),
			{ today: todayIso() }
		);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// The choir member's own answer for one Sunday ('clear' takes it back); the person is
	// `personKey(locals)`, never a form field, and only someone on the choir list may answer.
	sing: async ({ request, locals, url }) => {
		requireCan(locals, 'worship.enter', url);
		const f = await request.formData();
		const a = String(f.get('answer') ?? '');
		const date = String(f.get('date') ?? '');
		const who = personKey(locals);
		const ask = { kind: 'choir', date } as const;
		const picked =
			a === 'no' ? await pickedCover(env.DB, who, ask, String(f.get('suggest') ?? '')) : null;
		const asked = a === 'no' ? '' : await askedBefore(env.DB, who, ask);
		const ok = await setChoirSunday(env.DB, {
			person: who,
			date,
			answer: a === 'yes' || a === 'no' ? a : null,
			reason: String(f.get('reason') ?? ''),
			suggested: picked && picked !== 'gone' ? picked.person : undefined,
			told: saidSo(f)
		});
		if (!ok) return fail(409, { message: 'You are not on the choir list.' });
		const picks = sayAll(asked, await pickNote(env.DB, who, ask, picked, saidSo(f)));
		return {
			message: sayAll(
				a === 'yes' ? 'Thanks, see you there.' : a === 'no' ? 'Noted.' : 'Taken back.',
				picks
			),
			picks
		};
	}
} satisfies Actions;
