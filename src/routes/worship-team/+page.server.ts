// Worship overview: this Sunday for both services (first names only), the order and this
// week's worship documents, the latest worship news, and the Band and booth guides and course.
// Never contact details, away dates, the Roster, enquiries or health: only what the Worship
// workspace's helpers (worship-view.ts) cut down for it.
import { getHubSettings } from '#lib/server/hub-settings.js';
import { bandForQueue, bandOn, listBandServices, listPositions } from '#lib/server/band-rota.js';
import { needsShort, SERVICE_KIND_LABELS } from '#lib/band.js';
import { bandSetlistFor } from '#lib/server/band-this-sunday.js';
import { leaderInbox, mySundays } from '#lib/server/band-member.js';
import { listSetlist } from '#lib/server/band-setlist.js';
import { addDays } from '#lib/server/db.js';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { courseTeam } from '#lib/courses.js';
import { newsFor, readerFor } from '#lib/server/announcements.js';
import { liveCourses } from '#lib/server/courses.js';
import { todayIso } from '#lib/server/db.js';
import { myUpcomingEvents } from '#lib/server/events.js';
import { eventTimeWords } from '#lib/events.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { bandWho } from '#lib/server/band-route.js';
import { worshipSignups } from '#lib/server/bring-in.js';
import { buildTree, listPages } from '#lib/server/wiki.js';
import { firstName, loadWorshipSunday } from '#lib/server/worship-view.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import { orderDay } from '#lib/server/team-order.js';
import { flattenTree } from '#lib/wiki/reader.js';
import { WORSHIP_AREA } from '#lib/worship-access.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'worship.enter', url);
	depends('rota:data');
	const today = todayIso();
	// Every read starts at once; each waits only for what it needs (docs/PERFORMANCE.md).
	const sundayP = loadWorshipSunday(env.DB, today);
	const [sunday, worship, news, pages, courses, mine] = await Promise.all([
		sundayP,
		// The documents are Sunday's even while a special service (a concert) comes first.
		Promise.all([sundayP, orderDay(env.DB, today)]).then(([s, day]) =>
			s.date ? worshipWeek(env.DB, day === today ? s.date : day) : null
		),
		readerFor(env.DB, locals.rota, locals.roles, today).then((reader) =>
			newsFor(env.DB, reader, personKey(locals), today)
		),
		listPages(env.DB),
		liveCourses(env.DB),
		// The person's own places on events (personKey: a band member off the rota is guest:<id>).
		myUpcomingEvents(env.DB, personKey(locals), today)
	]);
	// A worship lead has no /admin Needs you page, so the band's open work shows here instead:
	// services short of a leader or the minimum band, and what the band has asked of them.
	const canBand = can(locals.roles, 'band.manage') && bandOn(await getHubSettings(env.DB));
	// New band and choir sign-ups (always public, so never behind `bandRota`): a count and their
	// jobs only, for the leaders who answer them (flow audit package 6).
	const signups = can(locals.roles, 'band.enquiries')
		? (await worshipSignups(env.DB)).map((r) => ({ id: r.id, jobs: r.jobs }))
		: [];
	const bandLead = canBand
		? await Promise.all([
				bandForQueue(env.DB, true, today, addDays(today, 21)),
				leaderInbox(env.DB, today)
			]).then(([short, inbox]) => ({
				short: short.map((r) => ({
					date: r.date,
					kind: r.kind,
					name: r.name,
					words: r.words,
					needs: needsShort(r.words)
				})),
				declines: inbox.declines.length,
				offers: inbox.offers.length,
				swaps: inbox.swaps.length
			}))
		: null;
	// The week's Spotify playlist, for worship and AV people alike (empty while the band rota is off).
	const playlists = (await bandSetlistFor(env.DB, sunday.date))
		.filter((d) => d.playlistUrl)
		.map((d) => ({ label: d.label, url: d.playlistUrl }));
	// The person's own band Sundays and the first one's songs (titles and keys only), while the band
	// rota is on. The key is `bandWho`: the rota name, or `guest:<sign-in id>` for someone off the
	// Roster, never their display name (flow audit 2026-12-11, Worship 1).
	const bandKey = bandWho(locals);
	const mineBand =
		can(locals.roles, 'band.read') && bandKey && bandOn(await getHubSettings(env.DB))
			? await mySundays(env.DB, bandKey, today, addDays(today, 27)).then(async (seats) => {
					const next = seats.find((s) => !s.declined);
					const songs = next ? await listSetlist(env.DB, next.serviceKey, bandKey) : [];
					return {
						seats: seats.slice(0, 3).map((s) => ({
							serviceKey: s.serviceKey,
							date: s.date,
							name: s.name,
							positionId: s.positionId,
							callTime: s.callTime,
							rehearsalAt: s.rehearsalAt,
							confirmed: s.confirmed,
							declined: s.declined
						})),
						songs: songs.map((r) => ({ id: r.id, title: r.title, songKey: r.myKey || r.songKey }))
					};
				})
			: null;
	// This Sunday's band for everyone who may read the band rota: who holds each seat by FIRST NAME
	// and the position, filled seats only (an open seat is the leaders' row, not a gap shown here).
	const bandWeek =
		can(locals.roles, 'band.read') && sunday.date && bandOn(await getHubSettings(env.DB))
			? await Promise.all([
					listBandServices(env.DB, sunday.date, sunday.date),
					listPositions(env.DB)
				]).then(([svcs, positions]) => {
					const posName = new Map(positions.map((p) => [p.id, p.name]));
					return svcs
						.filter((s) => s.needed)
						.map((s) => ({
							label: s.kind === 'special' && s.name ? s.name : SERVICE_KIND_LABELS[s.kind],
							seats: s.seats
								.filter((x) => x.person.trim() !== '')
								.map((x) => ({
									position: posName.get(x.positionId) ?? x.positionId,
									first: firstName(x.person)
								}))
						}))
						.filter((s) => s.seats.length);
				})
			: [];
	const guides = flattenTree(buildTree(pages.filter((p) => p.area === WORSHIP_AREA)));
	return {
		// Not `sunday`: the root layout already carries that name (the public Sunday card).
		bandLead,
		signups,
		bandWeek,
		playlists,
		mineBand,
		week: sunday,
		worship,
		hasOrder: !!worship?.ordered.length,
		news: {
			// Worship items first-hand; "everyone" items stay on the News page.
			items: news
				.filter((n) => n.audience === 'worship')
				.slice(0, 3)
				.map(({ slug, title, pinned, unread, publishedAt }) => ({
					slug,
					title,
					pinned,
					unread,
					publishedAt
				})),
			total: news.length,
			// The card counts only what it lists (worship items); new items for everyone are named
			// apart, so "2 new" never sits over an empty list (2026-12-05 polish).
			unread: news.filter((n) => n.unread && n.audience === 'worship').length,
			unreadElsewhere: news.filter((n) => n.unread && n.audience !== 'worship').length
		},
		guides: guides.map((g) => ({ id: g.id, slug: g.slug, title: g.title, summary: g.summary })),
		courses: courses
			.filter((c) => courseTeam(c.slug, c.meta.job, c.meta.team) === 'worship')
			.map((c) => ({
				slug: c.slug,
				title: c.title,
				summary: c.meta.summary,
				lessons: c.meta.lessons.length
			})),
		// Own events only: title, day, time, room and the role names, never who else is on.
		myEvents: mine.slice(0, 4).map(({ event, roles }) => ({
			id: event.id,
			title: event.title,
			date: event.date,
			time: eventTimeWords(event),
			place: event.place,
			roles
		})),
		// Off the rota there is no /my/events to open, so the rows do not link.
		eventsLink: can(locals.roles, 'events.read'),
		canWriteNews: can(locals.roles, 'worship.news'),
		canEditGuides: can(locals.roles, 'worship.guides')
	};
};
