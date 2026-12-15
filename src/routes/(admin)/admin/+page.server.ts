import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { can, mayLead } from '#lib/server/access.js';
import { enquiriesFor, eventDesk } from '#lib/server/creative-desk.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { arrivalBoard } from '#lib/server/arrivals.js';
import { openFlagCount } from '#lib/server/library-flags.js';
import { gapActions } from '#lib/server/gap-actions.js';
import { backupStatus } from '#lib/server/backup.js';
import { enquiryJobLine, listEnquiries, setEnquiryStatus } from '#lib/server/enquiries.js';
import { stoppingFaults } from '#lib/server/faults.js';
import { loadOrderAlerts } from '#lib/server/worship-watch.js';
import { addDays, getMeta, servicesInRange, todayIso } from '#lib/server/db.js';
import { dayOver, dayServices } from '#lib/day-services.js';
import { bandForQueue } from '#lib/server/band-rota.js';
import { withoutGuardian } from '#lib/server/minors.js';
import { withSupervision } from '#lib/server/cover-cascade-view.js';
import { recapDays } from '#lib/server/recap.js';
import { sundayTeam } from '#lib/server/thanks.js';
import { countNewFeedback } from '#lib/server/feedback.js';
import { requireCan } from '#lib/server/guards.js';
import { acceptOffer, offersForAdmin } from '#lib/server/slot-offers.js';
import { learnForAdmin } from '#lib/server/learn-requests.js';
import { learnActions } from '#lib/server/learn-actions.js';
import { overviewOnce } from '#lib/server/rail.js';
import { otherDesks } from '#lib/server/all-needs.js';
import { scheduleWeek } from '#lib/schedule-link.js';
import {
	approveSwap,
	refuseSwap,
	reopenSwap,
	swapTeamOf,
	swapsForAdmin
} from '#lib/server/swaps.js';
import { OTHER_DESK } from '#lib/server/admin-route.js';
import { countClipsWaiting } from '#lib/server/social-clips.js';
import { youthQueueFor } from '#lib/server/social-youth.js';
import { requestPull } from '#lib/server/sync.js';
import { repeatedMisses } from '#lib/server/search/loop.js';
import { repeatedGaps } from '#lib/server/search/ask-feedback.js';
import { signOffsWaiting } from '#lib/server/training-paths.js';
import { interestsForQueue } from '#lib/server/interests.js';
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
import { coordinatorWeek } from '#lib/server/coordinator-week.js';
import { personKey } from '#lib/server/person-key.js';
import { peopleList } from '#lib/server/people-profile.js';
import { signOffPicks } from '#lib/signoff-pick.js';
import {
	asksForQueue,
	notifyChat,
	reportsForQueue,
	settleReport,
	viewerOf
} from '#lib/server/chat.js';
import { waitUntil } from 'cloudflare:workers';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	// This is the AV desk's Today (docs/CREATIVE-SPLIT-PLAN.md step 1). Someone who leads Creative
	// and not AV has their own Today; nothing below is read for them.
	// A bounce's reason (`?shut=`, flow audit 2026-12-11) rides along to the page they land on.
	const shut = url.searchParams.get('shut');
	const on = (to: string) => (shut ? `${to}?shut=${encodeURIComponent(shut)}` : to);
	if (!mayLead(locals, 'av') && mayLead(locals, 'creative')) redirect(303, on('/admin/creative'));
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
	// These need nothing from the list below, so they start with it (docs/PERFORMANCE.md).
	// The Sunday just served (or today's), for "Thank the team" and its recap.
	const servedP = Promise.resolve(
		can(locals.roles, 'thanks.give') ? recapDays(env.DB, today, 1) : []
	).then(async ([servedDay]) =>
		servedDay ? { date: servedDay, team: await sundayTeam(env.DB, servedDay) } : null
	);
	// "Here at the booth" (ARRIVALS = on, and today a service day): names, rota.read only.
	const arrivalsP = arrivalsOn(env) ? arrivalBoard(env.DB, today).catch(() => null) : null;
	// A service day, until its last service is over: "Here at the booth" leads and Needs you
	// keeps to today (flow audit round 2).
	const dayP = Promise.all([servicesInRange(env.DB, today, today), getMeta(env.DB)])
		.then(([rows, meta]) =>
			rows.length && !dayOver(new Date(), today, dayServices(rows, meta?.setup)) ? today : null
		)
		.catch(() => null);
	// "Your first week as a coordinator" (null once done or put away).
	const weekP = coordinatorWeek(env.DB, personKey(locals), locals.rota ?? '').catch(() => null);
	// If the list below fails first, this is still awaited nowhere: keep that quiet.
	servedP.catch(() => {});
	// Serving milestones next Sunday (thanks.give) and training dates to renew
	// (safeguarding.manage): first names and counts only. Kept out of the list below so it merges alone.
	const peopleP = peopleQueueExtras(env.DB, locals.roles, today);
	// Open chat reports (chat.moderate, teamChat on; never throws): one Needs you row each.
	// "Sign someone off": who is learning a job, ready first (rota.edit: the people who may sign
	// off). It shares its reads with the queue's sign-off row; finding only, nothing is written.
	const picksP = can(locals.roles, 'rota.edit')
		? peopleList(env.DB)
				.then(signOffPicks)
				.catch(() => [])
		: Promise.resolve([]);
	const chatP = reportsForQueue(env.DB, viewerOf(locals));
	// "Ask the leaders" threads waiting on a reply (step 5; never throws).
	const asksP = asksForQueue(env.DB, viewerOf(locals));
	// "All teams" (flow audit package 5): the other desks this person leads, merged in the page.
	// Empty for someone who leads one team, so nothing extra is read for them.
	const othersP = otherDesks(env.DB, locals.roles, viewerOf(locals), today, 'av', async () => []);
	const [
		overview,
		waiting,
		offers,
		signOffs,
		feedback,
		faults,
		backup,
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
		listEnquiries(env.DB, { status: 'new', limit: 20 }),
		// "I can do this" offers from My Sundays (rota.read, checked above). Nobody was emailed.
		offersForAdmin(env.DB, today),
		// For the queue: only someone who may sign off is asked to (rota.edit).
		can(locals.roles, 'rota.edit') ? signOffsWaiting(env.DB) : [],
		// New feedback about the hub, for those who sort it.
		can(locals.roles, 'feedback.triage') ? countNewFeedback(env.DB) : 0,
		// New faults that are stopping someone (faults.manage).
		can(locals.roles, 'faults.manage') ? stoppingFaults(env.DB) : [],
		// For the "Backup" lamp (rota.read, checked above).
		backupStatus(env.DB),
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
		// Licences due for renewal within 30 days (licences.manage).
		can(locals.roles, 'licences.manage') ? licencesDue(env.DB, today).catch(() => []) : [],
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
	const picks = await picksP;
	// The AV desk's enquiries only: a booth job, or "Not sure yet" (decision 12).
	const enquiries = enquiriesFor(waiting, 'av').map((e) => ({
		id: String(e.id),
		name: e.name,
		contact: e.contact,
		job: enquiryJobLine(e),
		// Their optional question, as typed (leaders only, like the contact).
		question: e.question,
		when: e.createdAt,
		// Did the email to the three coordinators go? null = it was never tried.
		emailed: e.notify
	}));
	// "Ask in turn": the calm "Check supervision" prompt when the person being asked is under 18
	// (minors.read only; the cascade skips nobody).
	const [weeks, served, arrivals, week, others, dayOf] = await Promise.all([
		can(locals.roles, 'minors.read')
			? Promise.all(
					overview.weeks.map(async (w) => ({
						...w,
						slots: await withSupervision(env.DB, w.slots, today)
					}))
				)
			: overview.weeks,
		servedP,
		arrivalsP,
		weekP,
		othersP.catch(() => []),
		dayP
	]);
	return {
		others,
		dayOf,
		coverHref: overview.cover ? scheduleWeek(overview.cover.date) : '',
		arrivals,
		week,
		served,
		...overview,
		milestones: people.milestones,
		safeguarding: people.safeguarding,
		mailProblems: people.mailProblems,
		weeks,
		enquiries,
		offers,
		learn,
		signOffs,
		signOffPicks: picks,
		feedback,
		faults,
		chatReports,
		chatAsks,
		misses,
		gaps,
		backup,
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

const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const editDeps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

export const actions: Actions = {
	// The one action that writes a swap to the Sheet: two setSlot calls with `expected`.
	approveSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		// Photo and Video swaps are settled on the Creative desk.
		if ((await swapTeamOf(env.DB, id)) === 'creative') return fail(403, { message: OTHER_DESK });
		const r = await approveSwap(editDeps(rota), rota, id, todayIso());
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	refuseSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		// Photo and Video swaps are settled on the Creative desk.
		if ((await swapTeamOf(env.DB, id)) === 'creative') return fail(403, { message: OTHER_DESK });
		const r = await refuseSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// "Bring it back": only the leader who pressed "Keep as it is", for two minutes (one guarded
	// write in reopenSwap). Nothing reaches the Sheet.
	reopenSwap: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'swaps.approve', url);
		const id = String((await request.formData()).get('swap') ?? '');
		// Photo and Video swaps are settled on the Creative desk.
		if ((await swapTeamOf(env.DB, id)) === 'creative') return fail(403, { message: OTHER_DESK });
		const r = await reopenSwap(env.DB, rota, id);
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	// Undo for "Answered": back to New, so it is in the queue again. Kept, never deleted.
	enquiryBack: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'enquiries.read', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No enquiry given.' });
		const ok = await setEnquiryStatus(env.DB, id, 'new', rota);
		return ok ? { ok: true } : fail(404, { message: 'That enquiry is not there any more.' });
	},
	// Layout loads do not guard form actions, so check the role here too.
	enquiryDone: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'enquiries.read', url);
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0) return fail(400, { message: 'No enquiry given.' });
		// Kept, not deleted: it only leaves the "to answer" list.
		const ok = await setEnquiryStatus(env.DB, id, 'contacted', rota);
		return ok ? { ok: true } : fail(404, { message: 'That enquiry is not there any more.' });
	},
	// A chat report, settled from Needs you (team chat step 4): Hide the message (setHidden) or Keep
	// it. Either closes every open report on that message. Nothing is deleted, nobody is told.
	chatReport: async ({ request, locals, url }) => {
		requireCan(locals, 'chat.moderate', url);
		const f = await request.formData();
		const decision = f.get('decision') === 'hide' ? 'hide' : 'keep';
		const r = await settleReport(env.DB, viewerOf(locals), Number(f.get('id')), decision);
		if (!r.ok) return fail(409, { message: 'That report has already been settled.' });
		if (r.rev) waitUntil(notifyChat(env, r.roomId, r.rev));
		return {
			message:
				decision === 'hide' ? 'Hidden. Leaders can still read it.' : 'Kept. The report is closed.'
		};
	},
	// Ask, take back the ask, and put someone in: shared with the Schedule (gap-actions.ts).
	...gapActions(editDeps),
	// Approve or "Not this time" on an ask to learn an AV job (learn-actions.ts).
	...learnActions('av'),
	// A volunteer's "I can do this": the same fill (setSlot, expected ''), then the offer is
	// marked accepted. A slot filled meanwhile is refused and the offer goes stale.
	acceptOffer: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const offer = field(await request.formData(), 'offer');
		const r = await acceptOffer(editDeps(rota), rota, offer, todayIso());
		const key = `offer:${offer}`;
		return r.ok ? { key, message: r.message } : fail(r.status, { key, message: r.message });
	}
};
