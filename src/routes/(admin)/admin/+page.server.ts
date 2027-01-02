import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import { creativeNeeds } from '#lib/server/needs-creative.js';
import { needsActions } from '#lib/server/needs-actions.js';
import { noAvNeeds } from '#lib/server/needs-empty.js';
import { mayView } from '#lib/capabilities.js';
import { enquiriesFor, eventDesk } from '#lib/server/creative-desk.js';
import { openFlagCount } from '#lib/server/library-flags.js';
import { askedParts, enquiryJobLine, newEnquiries } from '#lib/server/enquiries.js';
import { stoppingFaults } from '#lib/server/faults.js';
import { loadOrderAlerts } from '#lib/server/worship-watch.js';
import { addDays, getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import { dayOver, dayServices } from '#lib/day-services.js';
import { bandForQueue } from '#lib/server/band-rota.js';
import { withoutGuardian } from '#lib/server/minors.js';
import { withSupervision } from '#lib/server/cover-cascade-view.js';
import { countNewFeedback } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { offersForAdmin } from '#lib/server/slot-offers.js';
import { learnForAdmin } from '#lib/server/learn-requests.js';
import { overviewOnce } from '#lib/server/rail.js';
import { otherDesks } from '#lib/server/all-needs.js';
import { scheduleWeek } from '#lib/schedule-link.js';
import { swapsForAdmin } from '#lib/server/swaps.js';
import { countClipsWaiting } from '#lib/server/social-clips.js';
import { youthQueueFor } from '#lib/server/social-youth.js';
import { repeatedMisses } from '#lib/server/search/loop.js';
import { repeatedGaps } from '#lib/server/search/ask-feedback.js';
import { signOffsWaiting } from '#lib/server/training-paths.js';
import { interestsForQueue } from '#lib/server/interests.js';
import { SHELVED_ADMIN } from '#lib/sunday-shelf.js';
import { licencesDue } from '#lib/server/licensing.js';
import { childAsksForQueue } from '#lib/server/guardians.js';
import { peopleQueueExtras } from '#lib/server/people-queue.js';
import { daysUntil } from '#lib/licensing.js';
import { backForQueue } from '#lib/server/back-after-all.js';
import { eventsForQueue } from '#lib/server/events.js';
import { needsForQueue } from '#lib/server/prep.js';
import { shootsForQueue } from '#lib/server/shoot-pipeline.js';
import { upkeepForQueue } from '#lib/server/gear-upkeep.js';
import { newRequestsForQueue } from '#lib/server/media-requests.js';
import { personKey } from '#lib/server/person-key.js';
import { asksForQueue, reportsForQueue, viewerOf } from '#lib/server/chat.js';
import { activeSnoozes } from '#lib/server/queue-snooze.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	// One list for AV and Creative (2026-12-19): each half is read only for someone who may see it, so
	// a Creative leader is given no AV row and an AV leader no Creative one.
	// A bounce's reason (`?shut=`, flow audit 2026-12-11) rides along to the page they land on.
	const shut = url.searchParams.get('shut');
	const on = (to: string) => (shut ? `${to}?shut=${encodeURIComponent(shut)}` : to);
	const creativeOnly =
		!mayView(locals.roles, 'av') &&
		mayView(locals.roles, 'creative') &&
		can(locals.roles, 'rota.read', 'creative');
	if (creativeOnly) {
		depends('rota:data');
		const today = todayIso();
		const viewer = viewerOf(locals);
		const creativeP = creativeNeeds(locals, env.DB, today);
		const [creative, overview, snoozes, others] = await Promise.all([
			creativeP,
			overviewOnce(locals, env.DB, today).catch(() => null),
			activeSnoozes(env.DB, personKey(locals), today),
			otherDesks(env.DB, locals.roles, viewer, today, 'creative', async () => []).catch(() => [])
		]);
		// The one line about the next Sunday is the same for every leader; the rest of the AV data is empty.
		return {
			...noAvNeeds(today),
			cover: overview?.cover ?? null,
			coverHref: overview?.cover ? scheduleWeek(overview.cover.date) : '',
			inTurn: overview?.inTurn ?? false,
			creative,
			others,
			snoozes
		};
	}
	if (!can(locals.roles, 'rota.read')) {
		if (can(locals.roles, 'guides.edit')) redirect(303, on('/admin/wiki'));
		if (can(locals.roles, 'staff.overview')) redirect(303, on('/admin/staff'));
		if (can(locals.roles, 'report.read')) redirect(303, on('/admin/report'));
		if (can(locals.roles, 'worship.enter')) redirect(303, on('/worship-team'));
		if (can(locals.roles, 'worship.guides')) redirect(303, on('/admin/wiki'));
	}
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const today = todayIso();
	// Rows this leader put off with "Remind me later" (queue-snooze.ts).
	const snoozesP = activeSnoozes(env.DB, personKey(locals), today);
	// A service day, until its last service is over: "Here at the booth" leads and Needs you
	// keeps to today (flow audit round 2).
	const dayP = Promise.all([servicesInRange(env.DB, today, today), getMeta(env.DB)])
		.then(([rows, meta]) =>
			rows.length && !dayOver(new Date(), today, dayServices(rows, meta?.setup)) ? today : null
		)
		.catch(() => null);
	// Serving milestones next Sunday (thanks.give) and training dates to renew
	// (safeguarding.manage): first names and counts only. Kept out of the list below so it merges alone.
	const peopleP = peopleQueueExtras(env.DB, locals.roles, today);
	// Open chat reports (chat.moderate, teamChat on; never throws): one Needs you row each.
	const chatP = reportsForQueue(env.DB, viewerOf(locals));
	// "Ask the leaders" threads waiting on a reply (step 5; never throws).
	const asksP = asksForQueue(env.DB, viewerOf(locals));
	// "All teams" (flow audit package 5): the other desks this person leads, merged in the page.
	// Empty for someone who leads one team, so nothing extra is read for them.
	// The Creative half, for an admin or a pastor, who see both; null for an AV leader.
	const creativeP = creativeNeeds(locals, env.DB, today).catch(() => null);
	const othersP = otherDesks(env.DB, locals.roles, viewerOf(locals), today, 'av', async () => [], {
		creative: () => creativeP.then((c) => c?.items ?? [])
	});
	const [
		overview,
		waiting,
		offers,
		signOffs,
		feedback,
		faults,
		misses,
		gaps,
		noGuardian,
		swaps,
		flags,
		clips,
		orderAlerts,
		interests,
		youthQ,
		events,
		requests,
		back,
		licences,
		childAsks,
		shoots,
		upkeep,
		prep,
		band,
		learn
	] = await Promise.all([
		overviewOnce(locals, env.DB, today, { fresh: true }),
		// "Try a Sunday" sign-ups nobody has answered yet (rota.read, checked above).
		newEnquiries(env.DB),
		// "I can do this" offers from My Sundays (rota.read, checked above). Nobody was emailed.
		offersForAdmin(env.DB, today),
		// For the queue: only someone who may sign off is asked to (rota.edit).
		can(locals.roles, 'rota.edit') ? signOffsWaiting(env.DB) : [],
		// New feedback about the hub, for those who sort it.
		can(locals.roles, 'feedback.triage') ? countNewFeedback(env.DB) : 0,
		// New faults that are stopping someone (faults.manage).
		can(locals.roles, 'faults.manage') ? stoppingFaults(env.DB) : [],
		// Searches several people made and found nothing for (search.manage).
		can(locals.roles, 'search.manage') ? repeatedMisses(env.DB, today) : [],
		// Questions the answer card did not help with on three or more devices (search.manage).
		can(locals.roles, 'search.manage') ? repeatedGaps(env.DB, today) : [],
		// Under-18s with no guardian contact (minors.read).
		can(locals.roles, 'minors.read') ? withoutGuardian(env.DB, today) : [],
		// Agreed swaps waiting for approval (swaps.approve).
		can(locals.roles, 'swaps.approve') ? swapsForAdmin(env.DB, today) : [],
		// Library documents flagged as out of date (library.manage).
		can(locals.roles, 'library.manage') ? openFlagCount(env.DB) : 0,
		// Sermon clips waiting for the preacher's OK (clips.approve).
		can(locals.roles, 'clips.approve') ? countClipsWaiting(env.DB) : 0,
		// The coming day's order of worship has not come in or did not read well (worship.manage).
		can(locals.roles, 'worship.manage') ? loadOrderAlerts(env.DB) : [],
		// People who pressed "I'm interested" on an invitation (rota.read, checked above).
		interestsForQueue(env.DB),
		// Youth posts waiting for an approver (social.youth.approve, youth switch on).
		youthQueueFor(env.DB, locals.roles),
		// Events in the next two weeks still short of crew, own teams only (events.manage).
		eventsForQueue(env.DB, locals.roles, today),
		// New media requests nobody has looked at (requests.manage).
		can(locals.roles, 'requests.manage') ? newRequestsForQueue(env.DB).catch(() => []) : [],
		// "I can make it after all" in the last week (rota.read, checked above): wave 2.1.
		backForQueue(env.DB, today).catch(() => []),
		// Licences due for renewal within 30 days (licences.manage). Quiet while the licences page is
		// put away, as the rail's count is (rail.ts needsItems, sunday-shelf.ts).
		can(locals.roles, 'licences.manage') && !SHELVED_ADMIN.includes('/admin/licences')
			? licencesDue(env.DB, today).catch(() => [])
			: [],
		// Guardians' asks to link a child (guardians.manage; never throws).
		can(locals.roles, 'guardians.manage') ? childAsksForQueue(env.DB) : [],
		// Shoots stuck on one pipeline step for over a week (shoots.manage; never throws).
		shootsForQueue(env.DB, locals.roles, today),
		// Gear upkeep jobs due today or past (gear.manage).
		upkeepForQueue(env.DB, locals.roles, today),
		// Sunday prep things still waiting and due within a day (prep.manage). Hub only.
		can(locals.roles, 'prep.manage') ? needsForQueue(env.DB, new Date(), today) : [],
		// Band services in the next three weeks still short (band.manage, switch on; never throws).
		bandForQueue(env.DB, can(locals.roles, 'band.manage'), today, addDays(today, 20)).catch(
			() => []
		),
		// "Learn a job" asks; the queue cuts them to the AV jobs (rota.edit).
		can(locals.roles, 'rota.edit') ? learnForAdmin(env.DB, today).catch(() => []) : []
	]);
	const people = await peopleP;
	const chatReports = await chatP;
	const chatAsks = await asksP;
	const snoozes = await snoozesP;
	const creative = await creativeP;
	// The AV desk's enquiries only: a booth job, or "Not sure yet" (decision 12).
	const enquiries = enquiriesFor(waiting, 'av')
		.slice(0, 20)
		.map((e) => ({
			id: String(e.id),
			name: e.name,
			contact: e.contact,
			job: enquiryJobLine(e),
			asked: askedParts(e),
			team: 'av' as const,
			// Their optional question, as typed (leaders only, like the contact).
			question: e.question,
			when: e.createdAt,
			// Did the email to the three coordinators go? null = it was never tried.
			emailed: e.notify
		}));
	// "Ask in turn": the calm "Check supervision" prompt when the person being asked is under 18
	// (minors.read only; the cascade skips nobody).
	const [weeks, others, dayOf] = await Promise.all([
		can(locals.roles, 'minors.read')
			? Promise.all(
					overview.weeks.map(async (w) => ({
						...w,
						slots: await withSupervision(env.DB, w.slots, today)
					}))
				)
			: overview.weeks,
		othersP.catch(() => []),
		dayP
	]);
	return {
		leadsAv: true,
		creative,
		others,
		snoozes,
		dayOf,
		coverHref: overview.cover ? scheduleWeek(overview.cover.date) : '',
		...overview,
		milestones: people.milestones,
		safeguarding: people.safeguarding,
		mailProblems: people.mailProblems,
		weeks,
		enquiries,
		offers,
		learn,
		signOffs,
		feedback,
		faults,
		chatReports,
		chatAsks,
		misses,
		gaps,
		noGuardian,
		swaps,
		flags,
		clips,
		interests,
		// Creative events are on the Creative desk.
		events: events.filter((e) => e.teams.some((t) => eventDesk(t) === 'av')),
		requests,
		back,
		licences: licences.map((l) => ({ name: l.name, days: daysUntil(l.renewsOn, today) ?? 0 })),
		childAsks,
		shoots,
		upkeep,
		prep,
		band,
		orderAlerts: orderAlerts.map((a) => ({ title: a.title, detail: a.detail })),
		// First names and counts only.
		youth: { waiting: youthQ.waiting.map((w) => w.from), endedPosted: youthQ.endedPosted },
		canEdit: can(locals.roles, 'rota.edit'),
		canApprove: can(locals.roles, 'swaps.approve')
	};
};

// Each row is settled by the desk it belongs to, decided on the server (needs-actions.ts).
export const actions: Actions = needsActions;
