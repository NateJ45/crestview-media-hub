// My Sundays: the get-ready card for the next Sunday with a job, everything coming up,
// and the whole team for the next service day. Also "I'll be there" and its undo, which
// live in D1 only (nothing goes to the Sheet, nobody is emailed), and "Can you cover?":
// a coordinator's in-app ask, answered Yes (fills the slot through the Sheet) or No.
// Below the lead: open jobs you are trained for ("I'll do it" puts you on at once, with Undo)
// and one line for your path. Your year is on Progress and news in For
// you (ACADEMY-PLAN phase 5). Learning is on /my/learn.
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { confirm, unconfirm } from '#lib/server/confirmations.js';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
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
import { learningPaths, nextStepFrom, orderArrived } from '#lib/server/my-dashboard.js';
import { giveBack, openJobsFor, takeSlot } from '#lib/server/slot-offers.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { hereState } from '#lib/server/arrivals.js';
import { feedLinks } from '#lib/server/calendar-feed.js';
import { firstRunFor } from '#lib/server/first-run.js';
import { newcomerFor } from '#lib/server/newcomer.js';
import { teamFocusOnFor } from '#lib/server/hub-settings.js';
import { myUpcomingEvents } from '#lib/server/events.js';
import { currentRun } from '#lib/server/live.js';
import { personKey } from '#lib/server/person-key.js';
import { loadPrayNow } from '#lib/server/faith.js';
import {
	homeNext,
	homeTeams,
	loadHomeData,
	startHomeReads,
	type HomeReads
} from '#lib/server/home-data.js';
import { inCreativeWorkspace, workspaceFor } from '#lib/server/nav-team.js';
import { creativeOnly } from '#lib/home/creative.js';
import { myBandSeats } from '#lib/server/band-sundays.js';
import { loadCreativeFacts } from '#lib/server/home-creative.js';
import { modulesFor, type HomeModule } from '#lib/home/index.js';
import { previewFor } from '#lib/home/preview.js';
import { can } from '#lib/capabilities.js';
import { liveState } from '#lib/server/live-view.js';
import { homePhaseFor, loadSundayData } from '#lib/server/home-sunday.js';
import { loadShootDay } from '#lib/server/home-shoot-day.js';
import type { ShootDayData } from '#lib/home/shoot-day.js';
import type { HomePhase } from '#lib/service-day.js';
import type { MySundaysData, ThisSundayData } from '#lib/server/team-sundays.js';
import { passkeyLater, passkeyOfferFor } from '#lib/server/passkey-offer.js';
import { crewLinksFor, viewerOf } from '#lib/server/chat.js';
import { showFirstRun } from '#lib/first-run.js';
import type { FirstRunState } from '#lib/first-run.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends, url }) => {
	// The layout's guard runs beside this load, not before it: without this, a signed-out visit
	// still started every read below (docs/PERFORMANCE.md).
	requireRole(locals, 'volunteer', url);
	depends('rota:data', 'live:data');
	// "Show this home as of" (src/lib/home/preview.ts): a coordinator's `?at=` moves the clock for
	// this load only. Read only: the hook refuses every write sent from the page, and nothing
	// below writes. Anyone without rota.read gets their real home.
	// Only a `?at=` preview needs the switch before anything else (it moves the clock); without
	// one, the switch is read beside everything below (docs/PERFORMANCE.md: start every read that
	// does not need another's answer at once).
	const focusP = teamFocusOnFor(env.DB);
	const asked = url.searchParams.get('at');
	const at = asked && (await focusP) ? previewFor(locals.roles, asked) : null;
	const now = at ?? new Date();
	const today = todayIso(now);
	const rota = locals.rota!;
	// Pray now on the classic home (the home base has it as a module): the Daily Office opt-in only.
	const prayP = focusP.then((on) =>
		on ? null : loadPrayNow(env.DB, today, now, personKey(locals))
	);
	// The home base in the Creative workspace (docs/CREATIVE-SPLIT-PLAN.md step 3).
	const creativeP = focusP
		.then((on) =>
			on
				? inCreativeWorkspace(env.DB, { roles: locals.roles, person: personKey(locals) }, '/my')
				: false
		)
		.catch(() => false);
	// Once today's services are over, asks, open jobs and the team card start from tomorrow.
	const rotaP = currentTeamDay(env.DB, today, now).then((from) =>
		Promise.all([
			loadMySundays(env.DB, rota, today, now),
			loadThisSunday(env.DB, rota, from),
			myRequests(env.DB, rota, from),
			coverForPerson(env.DB, rota, from),
			openJobsFor(env.DB, rota, from)
		])
	);
	// The person's band seats beside their AV and Creative Sundays (flow audit package 5).
	const bandP = myBandSeats({ roles: locals.roles, key: personKey(locals), rota, today }, 27).catch(
		() => []
	);
	const orderInP = rotaP.then(([sundays]) => orderArrived(env.DB, sundays.next?.date ?? null));
	// The home base's own inputs, started once the switch answers (homeFor waits for them). Off,
	// none of them run; on, they still finish inside the Sunday chain below.
	const early = {
		teams: focusP
			.then((on) =>
				on
					? Promise.all([
							homeTeams(
								env.DB,
								{ rota, email: locals.user?.email ?? '', roles: locals.roles },
								today
							),
							workspaceFor(env.DB, { roles: locals.roles, person: personKey(locals) }, '/my')
						]).then(([teams, workspace]) =>
							// In one of two team workspaces (AV Team, Creative) home is that team's home: the
							// other workspace's membership is left out, so its modules and week are too.
							workspace
								? teams.filter(
										(t) => (t.team !== 'av' && t.team !== 'creative') || t.team === workspace
									)
								: teams
						)
					: null
			)
			.catch(() => null),
		run: at
			? Promise.resolve(null)
			: focusP.then((on) => (on ? currentRun(env.DB, now) : null)).catch(() => null),
		phase: null as Promise<HomePhase> | null
	};
	early.phase = url.searchParams.has('week')
		? Promise.resolve('none')
		: early.run.then((run) => homePhaseFor(env.DB, rota, now, run));
	early.phase.catch(() => {}); // a failure surfaces inside homeFor, which falls back to no home
	// The job paths do not depend on the workspace: start them now, pick the step once it is known
	// (in the Creative workspace, a Photo or Video path first, never Sound by default).
	const pathsP = learningPaths(env.DB, rota);
	pathsP.catch(() => {});
	const pathP = Promise.all([pathsP, creativeP])
		.then(([paths, c]) => nextStepFrom(paths, c ? 'creative' : undefined))
		.catch(() => null);
	// The home's own reads (news, chat, faith, invitations...) need only the teams and whether a
	// run is live, so they start the moment those answer and run beside the Sunday reads below,
	// not after them (docs/PERFORMANCE.md "Home page, 2026-12-10").
	const reads: Promise<HomeReads | null> = Promise.all([early.teams, early.run])
		.then(([teams, run]) =>
			teams
				? startHomeReads(
						env.DB,
						{
							rota,
							key: personKey(locals),
							roles: locals.roles,
							teams,
							today,
							now,
							live: run?.state === 'live'
						},
						pathP
					)
				: null
		)
		.catch(() => null);
	const [
		focus,
		[sundays, team, requests, cover, openJobs],
		orderIn,
		eventRows,
		path,
		calendar,
		firstRun,
		newcomer,
		here,
		passkeyOffer,
		crew,
		shootDay,
		creativeHome
	] = await Promise.all([
		focusP,
		rotaP,
		orderInP,
		// Your places on events off the Sunday grid (docs/REFERENCE.md "Events rota"): your own roles only.
		myUpcomingEvents(env.DB, rota, today).catch(() => []),
		// The job path you are on, for the ring beside the ticket (your own row only).
		// In the Creative workspace, a Photo or Video path first (never Sound by default).
		pathP,
		// The personal calendar feed (null while LINK_SECRET is unset): calendar-feed.ts.
		feedLinks(env, env.DB, rota, url).catch(() => null),
		// "Get set up": remembered per person in D1 (first-run.ts).
		firstRunFor(env.DB, rota).catch((): FirstRunState => ({
			done: [],
			dismissed: true
		})),
		// The newcomer path (newcomer.ts): the welcome, your first day, showing someone.
		newcomerFor(env.DB, rota, today).catch(() => ({
			welcome: null,
			plan: null,
			showing: [],
			howAsk: null
		})),
		// "I'm here" (ARRIVALS = on only): today's window and your own check-in, read only.
		arrivalsOn(env) ? hereState(env.DB, rota, now).catch(() => null) : null,
		// The calm passkey offer: no passkey yet, not a shared session, no "Not now" in the last
		// 30 days. Never in a preview (it is the leader's own device, not the day shown).
		at
			? false
			: passkeyOfferFor(
					env.DB,
					{ userId: locals.user?.id, person: personKey(locals), shared: !!locals.shared },
					now
				),
		// The ticket's "Crew chat" way (team chat step 3): empty while teamChat is off.
		at ? [] : crewLinksFor(env.DB, viewerOf(locals), now),
		// A spot on a shoot today (or tomorrow after 5pm): one query, the shoot-day lead. Only
		// people on the Roster hold spots, so a guest's typed name never matches a claim.
		can(locals.roles, 'team.enter') && can(locals.roles, 'shoots.read')
			? loadShootDay(env.DB, rota, now)
			: null,
		creativeP
	]);
	const events = eventRows.map((m) => ({
		id: m.event.id,
		title: m.event.title,
		date: m.event.date,
		start: m.event.start,
		place: m.event.place,
		roles: m.roles
	}));
	const withFirst = withFirstSunday(
		creativeHome ? creativeOnly(sundays) : sundays,
		newcomer.plan,
		today
	);
	// Home base (docs/TEAMS-PLAN.md): only while the hub setting teamFocus is on. Off, none of
	// this runs and /my is exactly what it was.
	const home = focus
		? await homeFor(locals, early, reads, {
				rota,
				today,
				now,
				preview: !!at,
				// "Back to the week" (after a service): the usual home, this load only.
				week: url.searchParams.has('week'),
				sundays: withFirst,
				team,
				shootDay,
				plan: newcomer.plan,
				welcome: !!newcomer.welcome,
				path,
				firstRun,
				calendar: !!calendar,
				creative: creativeHome,
				all: sundays
			})
		: null;
	// While a service is being called the home follows it (the same state This Sunday uses).
	// Never in a preview: it would count as following.
	const live =
		home?.phase === 'during' && !at && can(locals.roles, 'live.follow')
			? await liveState(env.DB, { rota, roles: locals.roles }, now).catch(() => null)
			: null;
	return {
		home,
		shootDay,
		live,
		crew: crew.filter((c) => c.mine && c.phase === 'open'),
		preview: at
			? {
					at: at.toISOString(),
					value: url.searchParams.get('at') ?? '',
					refused: url.searchParams.get('refused') === '1'
				}
			: null,
		here,
		newcomer,
		today,
		// A newcomer's planned first Sunday also shows in "Your next Sundays".
		sundays: withFirst,
		// Band seats join "Your next Sundays" (not in the Creative workspace, which shows its own).
		band: creativeHome ? [] : await bandP,
		team,
		requests,
		cover,
		path,
		openJobs,
		orderIn,
		calendar,
		firstRun,
		passkeyOffer,
		events,
		prayNow: await prayP.catch(() => null)
	};
};

/** The home base's modules for this person (teamFocus on). Never throws: home falls back to []. */
async function homeFor(
	locals: App.Locals,
	early: {
		teams: Promise<Awaited<ReturnType<typeof homeTeams>> | null>;
		run: Promise<Awaited<ReturnType<typeof currentRun>>>;
		phase: Promise<HomePhase> | null;
	},
	reads: Promise<HomeReads | null>,
	i: {
		rota: string;
		today: string;
		now: Date;
		preview: boolean;
		week: boolean;
		sundays: MySundaysData;
		team: ThisSundayData;
		shootDay: ShootDayData | null;
		plan: Parameters<typeof homeNext>[1];
		welcome: boolean;
		path: { title: string; label: string; job: string } | null;
		firstRun: FirstRunState;
		calendar: boolean;
		creative: boolean;
		/** Every Sunday of the person's, before the Creative workspace's filter. */
		all: MySundaysData;
	}
): Promise<{ modules: HomeModule[]; installHint: boolean; phase: HomePhase } | null> {
	try {
		const now = i.now;
		// Started by the load before the rest of the page (a failed team read fails the home, as before).
		// A preview has no live run: the clock alone says what the home looks like then.
		const [teamsOrNull, run, dayPhase, started] = await Promise.all([
			early.teams,
			early.run,
			early.phase ?? Promise.resolve<HomePhase>('none'),
			reads
		]);
		if (!teamsOrNull) throw new Error('home teams not read');
		const teams = teamsOrNull;
		// Sunday mode is the booth's (station, checklist, order): the Creative home keeps its ticket.
		const phase: HomePhase = i.creative ? 'none' : dayPhase;
		const setUp = i.welcome
			? null
			: showFirstRun(i.firstRun, i.calendar)
				? 'card'
				: !i.firstRun.done.some((s) => s === 'home-screen' || s === 'install-hint')
					? 'install'
					: null;
		// The Sunday block and the week's modules need nothing from each other: read together.
		const [sunday, data] = await Promise.all([
			phase === 'none'
				? null
				: loadSundayData(env.DB, {
						rota: i.rota,
						roles: locals.roles,
						phase,
						now,
						today: i.today,
						sundays: i.sundays,
						team: i.team,
						run: run?.state === 'live' ? { service: run.service } : null,
						arrivals: arrivalsOn(env)
					}),
			loadHomeData(
				env.DB,
				{
					rota: i.rota,
					key: personKey(locals),
					roles: locals.roles,
					teams,
					today: i.today,
					now,
					live: run?.state === 'live',
					next: homeNext(i.sundays, i.plan, i.today),
					welcome: i.welcome,
					setUp,
					path: i.path
				},
				started ?? undefined
			)
		]);
		// The person's next Sunday on any rota (the unfiltered list), for the empty Creative line.
		if (i.creative) data.otherNext = homeNext(i.all, null, i.today);
		if (i.creative)
			data.creative = await loadCreativeFacts(
				env.DB,
				{ rota: i.rota, roles: locals.roles },
				i.sundays,
				i.today
			);
		const modules = modulesFor({
			person: {
				rota: i.rota,
				roles: locals.roles,
				teams,
				...(i.creative ? { workspace: 'creative' as const } : {})
			},
			now,
			data,
			phase,
			sunday,
			shootDay: i.shootDay
		});
		return { modules, installHint: setUp === 'install', phase };
	} catch (e) {
		console.error('[home] load failed', (e as Error).message);
		return null;
	}
}

export const actions: Actions = {
	// "Not now" on the passkey offer: away for 30 days, remembered per person.
	passkeyLater: async ({ locals, url }) => {
		requireRole(locals, 'volunteer', url);
		await passkeyLater(env.DB, personKey(locals));
		return { passkeyLater: true };
	},
	// The person is always the signed-in one, never a form field.
	confirm: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await confirm(env.DB, rota, id, todayIso(), 'app');
		if (!r.ok) return fail(409, { id, message: r.message });
		return { id, confirmed: true, message: r.message };
	},
	unconfirm: async ({ locals, request, url }) => {
		const { rota } = requireRole(locals, 'volunteer', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await unconfirm(env.DB, rota, id);
		return { id, confirmed: false, message: r.message };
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
