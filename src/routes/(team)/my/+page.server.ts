// The volunteer home (calmer hub step 2, docs/CALMER-HUB-TAKE.md): one calm page for a person
// across every team they are on. Pending (one card per date, whichever team asked), Confirmed (the
// dates they are on), open places they could take, the month (where days away are pressed) and one
// quiet row for anything new. The page's logic is `src/lib/home/my-home.ts`; this file only reads.
//
// One load: the reads that need nothing from each other start together (docs/PERFORMANCE.md), and
// nothing here is a D1 call per item. Every ANSWER goes through an action that already existed:
// the ones below (confirm, answer, take, giveBack, backAfterAll), the band page's confirm and
// decline and the choir's `sing`, so the person is always the signed-in one and no new write path
// was added. Days away are `away` below (away-month.ts). The "I can't make it" form still posts to /my/cant-make-it.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { confirm, unconfirm } from '#lib/server/confirmations.js';
import { cantPart, confirmPart, isPartId, myTeamCards } from '#lib/server/team-part.js';
import { requireCan, requireRole } from '#lib/server/guards.js';
import { answerer } from '#lib/server/own-place.js';
import { placesHome } from '#lib/server/places-home.js';
import { hasPlacesHome } from '#lib/landing.js';
import { getMeta, todayIso } from '#lib/server/db.js';
import { answerRequest, coverForPerson, myRequests } from '#lib/server/requests.js';
import { backAfterAll } from '#lib/server/back-after-all.js';
import { advanceAfterAnswer } from '#lib/server/cover-cascade.js';
import { queuePush } from '#lib/server/push-run.js';
import { teamDeps } from '#lib/server/team-env.js';
import {
	currentTeamDay,
	loadMySundays,
	loadThisSunday,
	withFirstSunday
} from '#lib/server/team-sundays.js';
import { giveBack, openJobsFor, takeSlot } from '#lib/server/slot-offers.js';
import { feedLinks } from '#lib/server/calendar-feed.js';
import { firstRunFor } from '#lib/server/first-run.js';
import { newcomerFor } from '#lib/server/newcomer.js';
import { myUpcomingEvents } from '#lib/server/events.js';
import { personKey } from '#lib/server/person-key.js';
import { homeBandSeats, type BandSeat } from '#lib/server/home-band.js';
import { homeMusic } from '#lib/server/home-music.js';
import { isOnChoir, myChoirAnswers } from '#lib/server/choir.js';
import { awayDaysInput, loadAwayMonth, saveAwayDays } from '#lib/server/away-month.js';
import { loadShootDay } from '#lib/server/home-shoot-day.js';
import { homeShoots } from '#lib/server/home-shoots.js';
import { homeNextShoots } from '#lib/server/home-next-shoots.js';
import { newsCard } from '#lib/server/announcements.js';
import { loadHomeCards } from '#lib/server/home-cards.js';
import { aheadFrom } from '#lib/server/my-dashboard.js';
import { homeNeeds } from '#lib/server/rail.js';
import { can } from '#lib/capabilities.js';
import { helloFor } from '#lib/home/greeting.js';
import { serviceTime } from '#lib/team.js';
import { firstRunSteps, showFirstRun } from '#lib/first-run.js';
import type { FirstRunState } from '#lib/first-run.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends, url }) => {
	// Off the rota, in a team added in the hub: that team's dates and nothing else (place-home.ts).
	if (locals.role === 'guest' && hasPlacesHome(locals.roles)) {
		depends('rota:data');
		return placesHome(env.DB, locals);
	}
	// The layout's guard runs beside this load, not before it: without this, a signed-out visit
	// still started every read below (docs/PERFORMANCE.md).
	requireRole(locals, 'volunteer', url);
	depends('rota:data', 'live:data');
	const now = new Date();
	const today = todayIso(now);
	const rota = locals.rota!;
	const key = personKey(locals);
	// Once today's services are over, asks, open jobs and the choir's Sunday start from tomorrow.
	const fromP = currentTeamDay(env.DB, today, now);
	const rotaP = fromP.then((from) =>
		Promise.all([
			loadMySundays(env.DB, rota, today, now),
			myRequests(env.DB, rota, from),
			coverForPerson(env.DB, rota, from),
			openJobsFor(env.DB, rota, from)
		])
	);
	// Places on a team added in the hub, each a card of its own with its own answer.
	const teamP = myTeamCards(env.DB, rota, today, now).catch(() => []);
	// Read once, used by the quiet cards and the "new" row (started with the rest, not after it).
	const newsP = newsCard(env.DB, rota, locals.roles, today).catch(() => null);
	const moreP = loadHomeCards(env.DB, {
		rota,
		key,
		roles: locals.roles,
		today,
		news: newsP,
		// From the dates read above, so "Start here" costs no read of its own.
		ahead: rotaP.then(([s]) => aheadFrom([...(s.next ? [s.next] : []), ...s.upcoming]))
	}).catch(() => ({ cards: [], start: null }));
	// The person's band seats (flow audit package 5) with the service's rehearsal: dark while the band
	// rota is off or the person may not read it (the same gate as `myBandSeats`).
	const bandP = homeBandSeats(env.DB, key || rota, locals.roles, today).catch((): BandSeat[] => []);
	// The choir sings in one service: the member's own answer for that Sunday (flow audit 8).
	const choirP = can(locals.roles, 'worship.enter')
		? isOnChoir(env.DB, key)
				.then(async (on) => {
					if (!on) return null;
					const t = await fromP.then((from) => loadThisSunday(env.DB, rota, from));
					if (!t.date) return null;
					const answer: '' | 'yes' | 'no' =
						(await myChoirAnswers(env.DB, key, [t.date])).get(t.date) ?? '';
					return { date: t.date, answer, when: '' };
				})
				.catch(() => null)
		: Promise.resolve(null);
	const [
		[sundays, requests, cover, openJobs],
		band,
		choir,
		meta,
		eventRows,
		away,
		firstRun,
		newcomer,
		calendar,
		from,
		teamDates,
		more,
		needs,
		music,
		shoots,
		nextShoots,
		shootDay
	] = await Promise.all([
		rotaP,
		bandP,
		choirP,
		getMeta(env.DB),
		// Your places on events off the Sunday grid (docs/REFERENCE.md "Events rota"): your own roles only.
		myUpcomingEvents(env.DB, rota, today).catch(() => []),
		// Their own days away and what they are already on, for the month (null: the month only shows).
		loadAwayMonth(env.DB, {
			person: rota,
			onRota: true,
			band: can(locals.roles, 'band.read'),
			today,
			action: '/my?/away',
			now
		}).catch((e) => {
			console.error('away month failed', (e as Error).message);
			return null;
		}),
		// "Get set up": remembered per person in D1 (first-run.ts).
		firstRunFor(env.DB, rota).catch((): FirstRunState => ({ done: [], dismissed: true })),
		// The newcomer path: the planned first Sunday shows as a date they will watch.
		newcomerFor(env.DB, rota, today).catch(() => ({
			welcome: null,
			plan: null,
			showing: [],
			howAsk: null
		})),
		// The personal calendar feed (null while LINK_SECRET is unset): the "Get set up" steps.
		feedLinks(env, env.DB, rota, url).catch(() => null),
		fromP,
		teamP,
		moreP,
		// A leader's "Needs you" (rail.ts): its rows stream, so this only asks which teams they lead.
		homeNeeds(locals, env.DB, { key, roles: locals.roles }, today),
		homeMusic(env.DB, key, today).catch((): Record<string, number> => ({})),
		homeShoots(env.DB, key, locals.roles, today).catch(() => []),
		// "Next shoots": the next three to come, for the Creative team only (home/next-shoots.ts).
		homeNextShoots(env.DB, key, locals.roles, today, !!locals.actor).catch(() => null),
		// A spot on a shoot today (or tomorrow, from 5pm): its checklist leads the page. Never for a
		// guardian acting for a child. It never throws.
		!locals.actor && can(locals.roles, 'shoots.claim') ? loadShootDay(env.DB, key, now) : null
	]);
	const withFirst = withFirstSunday(sundays, newcomer.plan, today);
	const setup = meta?.setup ?? null;
	const left = firstRunSteps(!!calendar).filter((s) => !firstRun.done.includes(s.id)).length;
	return {
		today,
		from,
		hello: helloFor(now),
		name: rota.trim().split(/\s+/)[0] ?? rota,
		// The rows the person holds, answered or not (the page splits them): the next one and the rest.
		cards: [...(withFirst.next ? [withFirst.next] : []), ...withFirst.upcoming, ...teamDates],
		handed: withFirst.handedBack ?? [],
		// A band seat's service time, so a band-only date reads like an AV one.
		band: band.map((b) => ({
			...b,
			time: serviceTime(setup, b.name as Parameters<typeof serviceTime>[1], b.date, false)
		})),
		choir,
		requests,
		cover,
		openJobs,
		events: eventRows.map((m) => ({
			id: m.event.id,
			title: m.event.title,
			date: m.event.date,
			roles: m.roles
		})),
		coordinators: setup?.coordinators ?? '',
		awayMonth: away,
		shoots,
		...(nextShoots ? { nextShoots } : {}),
		...(shootDay ? { shootDay } : {}),
		// What a tab still on the build before 2026-12-19 reads, so a deploy under an open tab never breaks
		// it. Goes with the next change here.
		awayHref: '/my#away',
		awayItems: [] as string[],
		away: [] as never[],
		// The quiet cards under the dates (learning, news, this week, links): `src/lib/home/home-cards.ts`.
		more: more.cards,
		// "Start here: learn ProPresenter, 1 of 5 done", on the card of the date it is for.
		start: more.start,
		needs,
		// How many charts and recordings are on each date they sing or play.
		music,
		// One quiet row while "Get set up" is open; unread team news is a card now.
		fresh: showFirstRun(firstRun, !!calendar)
			? {
					href: '/my/get-set-up',
					title: 'Get set up',
					meta: left === 1 ? 'One step left' : `${left} steps left`
				}
			: null
	};
};

export const actions: Actions = {
	// The person is always the signed-in one, never a form field.
	confirm: async ({ locals, request, url }) => {
		const id = String((await request.formData()).get('id') ?? '');
		const rota = await answerer(env.DB, locals, url, id);
		const r = isPartId(id)
			? await confirmPart(env.DB, rota, id, todayIso())
			: await confirm(env.DB, rota, id, todayIso(), 'app');
		if (!r.ok) return fail(409, { id, message: r.message });
		return { id, confirmed: true, message: r.message };
	},
	unconfirm: async ({ locals, request, url }) => {
		const id = String((await request.formData()).get('id') ?? '');
		const rota = await answerer(env.DB, locals, url, id);
		const r = await unconfirm(env.DB, rota, id);
		return { id, confirmed: false, message: r.message };
	},
	// "I can't make it" for a place on a team added in the hub: those places only (team-part.ts).
	cantPart: async ({ locals, request, url }) => {
		const id = String((await request.formData()).get('id') ?? '');
		const rota = await answerer(env.DB, locals, url, id);
		const r = await cantPart(teamDeps(), rota, id, todayIso());
		if (r.ok) queuePush(); // its leaders have a place to fill
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// Days pressed on the month: marked away or taken back. Nobody is emailed, taken off a job or
	// declined (away-month.ts).
	away: async ({ locals, request, url }) => {
		const { rota } = requireCan(locals, 'team.enter', url);
		const d = teamDeps();
		const r = await saveAwayDays(
			{ db: d.db, sheet: d.sheet, refresh: d.refresh },
			rota!,
			awayDaysInput(await request.formData()),
			{ today: todayIso() }
		);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	answer: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const request_ = String(f.get('request') ?? '');
		const answer = f.get('answer') === 'yes' ? 'yes' : 'no';
		const r = await answerRequest(teamDeps(), rota, request_, answer, todayIso());
		// "Ask in turn": a no (or a yes) moves that slot's cascade on now, not at the next pull.
		// Never throws; the next person's phone is told through the usual push run.
		if (r.ok) {
			const next = await advanceAfterAnswer(env.DB, request_);
			if (next.length) queuePush(next);
		}
		const data = { request: request_, answer, filled: !!r.filled, message: r.message };
		return r.ok ? data : fail(409, data);
	},
	// "I'll do it": on the rota at once (slot-offers.ts). The chat room and /my/open-jobs post
	// their Undo here too. Nobody is emailed.
	take: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const input = { serviceId: String(f.get('id') ?? ''), slot: String(f.get('slot') ?? '') };
		const r = await takeSlot(teamDeps(), rota, input, todayIso());
		const data = { offerKey: `${input.serviceId}:${input.slot}`, message: r.message };
		return r.ok ? data : fail(409, data);
	},
	giveBack: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const f = await request.formData();
		const input = { serviceId: String(f.get('id') ?? ''), slot: String(f.get('slot') ?? '') };
		const r = await giveBack(teamDeps(), rota, input, todayIso());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// "I can make it after all" (back-after-all.ts): takes a handed-back job back while it is still
	// open. setSlot with expected '' only; the leaders get a "Needs you" row, nobody is emailed.
	backAfterAll: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await backAfterAll(teamDeps(), rota, id, todayIso());
		const data = { back: id, message: r.message };
		return r.ok ? data : fail(409, data);
	}
};
