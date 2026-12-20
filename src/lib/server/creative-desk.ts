// The Creative Leaders desk's Today (docs/CREATIVE-SPLIT-PLAN.md steps 1 and 2): the Needs you rows
// that are Creative work (Photo and Video cover and "can't make it", Photo and Video sign-offs,
// Creative swaps, shoots stuck on a step, sermon clips waiting for the preacher's OK, enquiries
// that picked Photo or Video or "Not sure yet") plus the hub-wide rows (requests, prep, chat,
// feedback). The Schedule is read for its Photo and Video cells only (`scheduleData` desk
// creative); never the AV jobs, under-18 detail or anyone's contacts but an enquiry's.
import { placeOn } from '#lib/service-words.js';
import {
	adminQueue,
	forDesk,
	queueInputFrom,
	type QueueInput,
	type QueueItem
} from '#lib/admin-queue.js';
import { learnForAdmin } from './learn-requests.js';
import { slotTeam, jobTeam } from '#lib/rota-teams.js';
import { deskOf } from '#lib/team-pick.js';
import { isBuiltInTeam, isTeamId } from '#lib/teams.js';
import {
	ADMIN_WEEKS,
	nextDayStates,
	scheduleData,
	type GapSlot,
	type WeekGroup
} from './admin-data.js';
import { swapsForAdmin, type AdminSwap } from './swaps.js';
import { signOffsWaiting } from './training-paths.js';
import { can, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import { asksForQueue, reportsForQueue, type ChatViewer } from './chat.js';
import { enquiryJobLine, enquiryTeams, listEnquiries, type Enquiry } from './enquiries.js';
import { eventsForQueue } from './events.js';
import { countNewFeedback } from './feedback.js';
import { newRequestsForQueue } from './media-requests.js';
import { needsForQueue } from './prep.js';
import { shootsForQueue } from './shoot-pipeline.js';
import { listShoots } from './shoots.js';
import { coveredByShoot } from '#lib/shoots.js';
import { timeIn } from '#lib/special-services.js';
import { countClipsWaiting, oldestClipWeek } from './social-clips.js';
import { postsDue, reviewsWaiting } from './home-creative.js';
import { youthQueueFor } from './social-youth.js';
import { creativeFormsForQueue } from './creative-forms.js';

/**
 * An event's desk: Creative events are Creative's; every other team's events stay on the AV desk
 * (Worship and Youth social have none of their own). A team added in the hub has no desk: null. A key
 * that is no team is refused.
 */
export const eventDesk = (team: string): LeaderTeam | null =>
	isTeamId(team) && !isBuiltInTeam(team) ? null : deskOf(team);

/** Only the enquiries for this desk (decision 12: by the jobs picked, "Not sure yet" to both). */
export function enquiriesFor<T extends Pick<Enquiry, 'job' | 'jobs'>>(
	list: T[],
	desk: LeaderTeam
): T[] {
	return list.filter((e) => enquiryTeams(e).includes(desk));
}

export interface CreativeDesk {
	items: QueueItem[];
	/** Photo and Video jobs still open, by Sunday, each with its Creative rota cover list. */
	weeks: WeekGroup[];
	/** Agreed Photo and Video swaps waiting for a Creative leader. */
	swaps: AdminSwap[];
	/** The enquiries behind the rows, for the decision sheet (contact included: leaders only). */
	enquiries: {
		id: string;
		name: string;
		contact: string;
		job: string;
		question: string | null;
		when: string;
		emailed: Enquiry['notify'];
	}[];
}

type Sched = Awaited<ReturnType<typeof scheduleData>>;

/** "Can't make it" on a Photo or Video job the next service day (the Swap Log, as on AV). */
export function creativeCantsOf(
	sched: Pick<Sched, 'services' | 'states'> | null
): { person: string; slot: string; place?: string }[] {
	if (!sched) return [];
	const next = sched.services[0]?.date ?? null;
	return sched.services
		.filter((s) => s.date === next)
		.flatMap((s) =>
			Object.entries(sched.states[s.id] ?? {})
				.filter(([k, st]) => slotTeam(k) === 'creative' && st?.status === 'cant')
				.map(([k, st]) => ({ person: st!.who, slot: k, place: placeOn(s) }))
		);
}

/** The service day and person of each Photo or Video "can't make it" (the For you item and push). */
export async function creativeCants(
	db: D1Database,
	today: string
): Promise<{ day: string; person: string }[]> {
	const sched = await nextDayStates(db, today).catch(() => null);
	const day = sched?.services[0]?.date;
	return day ? creativeCantsOf(sched).map((c) => ({ day, person: c.person })) : [];
}

/** The Creative Today's rows. `roles` must lead Creative (the page checks `requireLead`). */
export async function creativeDesk(
	db: D1Database,
	roles: readonly AnyRole[],
	viewer: ChatViewer,
	today: string,
	day: (iso: string) => string = (iso) => iso
): Promise<CreativeDesk> {
	const quiet = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
	const rota = can(roles, 'rota.read', 'creative');
	// Nothing here needs anything else here, so it is all one wait, not three (2026-12-20).
	const coverP = Promise.all([
		rota ? quiet(scheduleData(db, today, ADMIN_WEEKS, new Date(), 'creative'), null) : null,
		can(roles, 'rota.edit', 'creative')
			? quiet(
					signOffsWaiting(db).then((l) => l.filter((x) => jobTeam(x.key) === 'creative')),
					[]
				)
			: [],
		can(roles, 'swaps.approve', 'creative')
			? quiet(swapsForAdmin(db, today, new Date(), 'creative'), [])
			: [],
		can(roles, 'rota.edit', 'creative') ? quiet(learnForAdmin(db, today), []) : []
	]);
	const restP = Promise.all([
		can(roles, 'enquiries.read', 'creative')
			? quiet(listEnquiries(db, { status: 'new', limit: 50 }), [])
			: [],
		can(roles, 'clips.approve') ? quiet(countClipsWaiting(db), 0) : 0,
		quiet(shootsForQueue(db, roles, today), []),
		can(roles, 'requests.manage') ? quiet(newRequestsForQueue(db), []) : [],
		quiet(eventsForQueue(db, roles, today), []),
		can(roles, 'prep.manage') ? quiet(needsForQueue(db, new Date(), today), []) : [],
		can(roles, 'feedback.triage') ? quiet(countNewFeedback(db), 0) : 0,
		quiet(reportsForQueue(db, viewer), []),
		quiet(asksForQueue(db, viewer), []),
		quiet(youthQueueFor(db, roles), { waiting: [], endedPosted: 0 })
	]);
	const lastP = Promise.all([
		can(roles, 'social.manage') ? quiet(postsDue(db, today), 0) : 0,
		can(roles, 'reviews.approve') ? quiet(reviewsWaiting(db), 0) : 0,
		// Answers from Creative-only people the Sheet no longer takes (creative-forms.ts).
		can(roles, 'rota.read', 'creative') ? quiet(creativeFormsForQueue(db), []) : [],
		// The same read `shootsForQueue` makes, so it costs nothing more (timing.ts shares it).
		rota ? quiet(listShoots(db), []) : []
	]);
	const [
		[sched, signOffs, swaps, learn],
		[waiting, clips, shoots, requests, events, prep, feedback, chatReports, chatAsks, youthQ],
		[posts, reviews, forms, board]
	] = await Promise.all([coverP, restP, lastP]);
	const weeks = sched ? creativeWeeks(notOnShoot(Object.values(sched.gaps), sched, board)) : [];
	const next = sched?.services[0]?.date ?? null;
	// "Can't make it" on a Photo or Video job the next service day (the Swap Log, as on AV).
	const cant = creativeCantsOf(sched);
	// The cover, swap and sign-off rows through the AV desk's own rules, cut to Creative jobs.
	const cover = queueInputFrom(
		{ confirmCard: { date: next, cant }, weeks, offers: [], signOffs, swaps, learn },
		{ enquiries: 0, day, sync: 'ok', desk: 'creative' }
	);
	// Who may open Church overview sees every clip there; a Creative leader works the Social desk's
	// week, so their row opens the oldest week with a clip still waiting.
	const clipWeek =
		clips && !can(roles, 'staff.overview') ? await quiet(oldestClipWeek(db), null) : null;
	const hrefOf = (i: QueueItem) =>
		i.key === 'clips' && !can(roles, 'staff.overview')
			? `/my/social${clipWeek ? `?week=${clipWeek}` : ''}`
			: creativeHref(i);
	const mine = enquiriesFor(waiting, 'creative').slice(0, 20);
	const input: QueueInput = {
		cant: cover.cant,
		asked: cover.asked,
		inTurn: cover.inTurn,
		offers: [],
		weeks: cover.weeks,
		open: cover.open,
		laterOpen: cover.laterOpen,
		nextDate: cover.nextDate,
		signOffs: cover.signOffs,
		swaps: cover.swaps,
		learn: cover.learn,
		sync: 'ok',
		enquiries: mine.map((e) => ({
			id: String(e.id),
			name: e.name,
			job: enquiryJobLine(e),
			when: e.createdAt
		})),
		clips,
		posts,
		reviews,
		shoots,
		requests,
		events: events
			.filter((e) => e.teams.some((t) => eventDesk(t) === 'creative'))
			.map((e) => ({ ...e, day: day(e.date) })),
		prep: prep.map((p) => ({ ...p, day: day(p.sunday) })),
		feedback,
		chatReports,
		chatAsks,
		creativeForms: forms.map((f) => ({ person: f.person, kind: f.kind, at: f.at })),
		youth: { waiting: youthQ.waiting.map((w) => w.from), endedPosted: youthQ.endedPosted }
	};
	return {
		items: forDesk(adminQueue(input), 'creative').map((i) => ({ ...i, href: hrefOf(i) })),
		weeks,
		swaps,
		enquiries: mine.map((e) => ({
			id: String(e.id),
			name: e.name,
			contact: e.contact,
			job: enquiryJobLine(e),
			question: e.question,
			when: e.createdAt,
			emailed: e.notify
		}))
	};
}

/** "17:00" from a special service's own words ("one service at 5:00 pm"), or null. */
function startIn(note: string): string | null {
	const m = /^(\d+):(\d+) (am|pm)$/.exec(timeIn(note));
	if (!m) return null;
	return `${String((Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0)).padStart(2, '0')}:${m[2]}`;
}

/** The open jobs nobody holds on that service's shoot either. */
function notOnShoot(
	gaps: GapSlot[],
	sched: { services: { id: string; note?: string }[] },
	shoots: Awaited<ReturnType<typeof listShoots>>
): GapSlot[] {
	const note = new Map(sched.services.map((s) => [s.id, s.note ?? '']));
	return gaps.filter(
		(g) => !coveredByShoot(shoots, { ...g, at: startIn(note.get(g.id) ?? '') }, g.slot)
	);
}

/** Open Photo and Video jobs grouped by Sunday, soonest first (the shape NeedsYou reads). */
function creativeWeeks(gaps: GapSlot[]): WeekGroup[] {
	const out: WeekGroup[] = [];
	for (const g of gaps.toSorted((a, b) => a.date.localeCompare(b.date))) {
		const last = out.at(-1);
		if (last && last.date === g.date) last.slots.push(g);
		else out.push({ date: g.date, slots: [g] });
	}
	return out;
}

/**
 * The queue's links point at the AV desk's pages; on the Creative desk the same rows open the
 * Creative ones (Schedule, People, Enquiries), never an AV page a Creative-only lead cannot open.
 */
export function creativeHref(i: Pick<QueueItem, 'key' | 'href'>): string {
	if (i.href.startsWith('/admin/enquiries')) return '/admin/enquiries?team=creative';
	if (i.key === 'signoffs') {
		const m = /^\/admin\/people\/([^/#?]+)/.exec(i.href);
		return m
			? `/my/team/people?team=creative&view=roster#person-${m[1]}`
			: '/my/team/people?team=creative&view=roster';
	}
	return i.href;
}
