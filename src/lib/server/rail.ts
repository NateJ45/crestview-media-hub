// What the top rail needs, read once in each signed-in layout load so the rail is drawn
// whole with the page (no layout shift). Only existing helpers: the person is always
// `locals.rota`; "I'll be there" is `isConfirmed`; the bell's list and count are `forYou`;
// "Needs you" is the overview's own queue (`queueInputFrom`). docs/DESIGN.md "Top rail".
import { liveArrival } from './arrivals.js';
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import { adminQueue, forDesk, queueInputFrom, type QueueTeam } from '#lib/admin-queue.js';
import { mergeDesks } from '#lib/team-queue.js';
import { deskItems, ledTeams } from './all-needs.js';
import { creativeDesk, enquiriesFor, eventDesk } from './creative-desk.js';
import { leadDeskLanding } from '#lib/admin-nav.js';
import { fmtDay } from '#lib/admin-format.js';
import { HOME_NEEDS, homeNeedRows, type HomeNeedsData } from '#lib/home/home-needs.js';
import { streamedLater } from './stream.js';
import { leadDeskFor } from './nav-lead.js';
import type { LeaderTeam } from '#lib/capabilities.js';
import { loadOrderAlerts } from './worship-watch.js';
import { openFlagCount } from './library-flags.js';
import { countClipsWaiting } from './social-clips.js';
import { youthQueueFor } from './social-youth.js';
import { repeatedMisses } from './search/loop.js';
import { repeatedGaps } from './search/ask-feedback.js';
import type { RailData, RailLive, RailSunday } from '#lib/top-rail.js';
import { currentRun } from './live.js';
import { bellItems } from '#lib/notices.js';
import { confirmationsOfFrom, isConfirmed } from './confirmations.js';
import { finishedToday } from '#lib/service-day.js';
import { addDays, getMeta, sundaysFor, todayIso } from './db.js';
import { bandForQueue } from './band-rota.js';
import { forYou, formLinks } from './for-you.js';
import { getHubSettings } from './hub-settings.js';
import { overviewData } from './admin-data.js';
import { swapsForAdmin } from './swaps.js';
import { enquiryJobLine, newEnquiries } from './enquiries.js';
import { countNewFeedback } from './feedback.js';
import { stoppingFaults } from './faults.js';
import { asksForQueue, reportsForQueue } from './chat.js';
import { withoutGuardian } from './minors.js';
import { offersForAdmin } from './slot-offers.js';
import { learnForAdmin } from './learn-requests.js';
import { signOffsWaiting } from './training-paths.js';
import { interestsForQueue } from './interests.js';
import { licencesDue } from './licensing.js';
import { SHELVED_ADMIN } from '#lib/sunday-shelf.js';
import { childAsksForQueue } from './guardians.js';
import { peopleQueueExtras } from './people-queue.js';
import { daysUntil } from '#lib/licensing.js';
import { backForQueue } from './back-after-all.js';
import { eventsForQueue } from './events.js';
import { needsForQueue } from './prep.js';
import { activeSnoozes } from './queue-snooze.js';
import { hiddenNow } from '#lib/queue-snooze.js';
import { shootsForQueue } from './shoot-pipeline.js';
import { upkeepForQueue } from './gear-upkeep.js';
import { newRequestsForQueue } from './media-requests.js';
import { toCard } from './team-sundays.js';
import { slotTeam } from '#lib/slots.js';
import { shortCached } from './short-cache.js';
import { planFor } from './newcomer.js';
import { TRAINING_INFO } from '#lib/admin-info.js';

interface Viewer {
	rota: string;
	/** personKey(locals): keys everything stored about the viewer. */
	key: string;
	roles: readonly AnyRole[];
}

/** The run that is live right now, cut down for the rail's clock (null when none is on). */
export async function railLive(db: D1Database, now = new Date()): Promise<RailLive | null> {
	const run = await currentRun(db, now);
	if (!run || run.state !== 'live') return null;
	const count = run.order.sections.reduce((n, sec) => n + sec.items.length, 0);
	if (!count) return null;
	return { service: run.service, name: run.name, item: Math.min(run.current + 1, count), count };
}

/**
 * The person's next Sunday, cut down for the chip: the next row with a job (not away), unless a
 * planned first (shadowing) Sunday comes before it, which is the same "next Sunday" the home
 * hero leads with (`shadow` in /my).
 */
export async function railSunday(
	db: D1Database,
	rota: string,
	today: string
): Promise<RailSunday | null> {
	const [meta, rows, plan, confirmations] = await Promise.all([
		getMeta(db),
		sundaysFor(db, rota, today, 8),
		planFor(db, rota).catch(() => null),
		confirmationsOfFrom(db, rota, today)
	]);
	const now = new Date();
	const row = rows.find(
		(r) => r.jobs.length > 0 && !r.away && !finishedToday(now, r.service, meta?.setup, rota)
	);
	const planDate = plan?.date.slice(0, 10);
	if (plan && planDate && planDate >= today && (!row || planDate < row.service.date.slice(0, 10))) {
		return {
			id: `first:${planDate}`,
			date: planDate,
			role: TRAINING_INFO[plan.job].job,
			more: 0,
			time: null,
			confirmed: false,
			shadow: true
		};
	}
	if (!row) return null;
	const mine = confirmations.find((c) => c.serviceId === row.service.id && c.person === rota);
	const card = toCard(
		row.service,
		rota,
		meta?.setup ?? null,
		[],
		today,
		isConfirmed(row.service, rota, mine)
	);
	const [first] = card.jobs;
	if (!first) return null;
	// "I'm here" changes the chip at once: the tap reloads the frame (flow audit round 2).
	const here = card.date.slice(0, 10) === today && !!(await liveArrival(db, rota, today));
	return {
		id: card.id,
		date: card.date,
		role: first.role,
		more: card.jobs.length - 1,
		time: first.time,
		confirmed: card.confirmed,
		...(here ? { here } : {})
	};
}

// The overview's data is read by `/admin` itself and by the rail's count in the same request:
// keep the one read per request (locals is the same object for the layout and the page).
const overviews = new WeakMap<object, { p: ReturnType<typeof overviewData>; fresh: boolean }>();
export function overviewOnce(
	owner: object,
	db: D1Database,
	today: string,
	opts: { fresh?: boolean } = {}
) {
	const have = overviews.get(owner);
	// A few seconds of memory (short-cache.ts) so the rail does not rebuild the whole overview on
	// every page; /admin itself asks for a fresh one, which replaces a remembered one.
	if (have && (have.fresh || !opts.fresh)) return have.p;
	const p = shortCached(db, `overview:${today}`, () => overviewData(db, today), opts);
	overviews.set(owner, { p, fresh: !!opts.fresh });
	return p;
}

/** The desks Needs you (/admin) settles in place; a worship-only leader's queue is their own home. */
const SETTLED_HERE: readonly QueueTeam[] = ['av', 'creative', 'worship'];

const NEEDS_CAPS: Capability[] = [
	'rota.edit',
	'feedback.triage',
	'faults.manage',
	'chat.moderate',
	'search.manage',
	'minors.read',
	'swaps.approve',
	'library.manage',
	'clips.approve',
	'worship.manage',
	'gear.manage',
	'requests.manage',
	'rota.read'
];

/** What the count needs of a row: its id (snoozes are per row) and the day it is about. */
type NeedRef = { id: string; date?: string };
const refs = (items: { id: string; date?: string }[]): NeedRef[] =>
	items.map((i) => ({ id: i.id, ...(i.date ? { date: i.date } : {}) }));

/** The rows this person has not put off with "Remind me later" (queue-snooze.ts). */
async function unsnoozed(
	db: D1Database,
	list: NeedRef[],
	person: string | undefined,
	today: string
): Promise<number> {
	if (!person || list.length === 0) return list.length;
	const snoozes = await activeSnoozes(db, person, today);
	return list.filter((r) => !hiddenNow(r, snoozes[r.id], today)).length;
}

/**
 * How many lines the leaders' "Needs you" queue has right now for this person: the rows nobody
 * has put off for them (`person`; left out = every row).
 */
export async function needsCount(
	owner: object,
	db: D1Database,
	roles: readonly AnyRole[],
	today: string,
	desk: LeaderTeam = 'av',
	person?: string
): Promise<number> {
	// The rows are the same for everyone with the same capabilities, so they are held for a few
	// seconds (short-cache.ts) instead of rebuilt on every page. Any write clears it (a snooze is a
	// write, so it clears it too). Each Leaders desk counts its own rows
	// (docs/CREATIVE-SPLIT-PLAN.md step 1). A person's own snoozes are taken off after.
	const sig = NEEDS_CAPS.filter((c) => can(roles, c, desk)).join(',');
	const list =
		desk !== 'av'
			? await shortCached<NeedRef[]>(db, `needs:${desk}:${today}:${sig}`, async () =>
					desk === 'creative'
						? refs(
								(await creativeDesk(db, roles, { key: 'needs-count', rota: null, roles }, today))
									.items
							)
						: []
				)
			: await shortCached<NeedRef[]>(db, `needs:${today}:${sig}`, () =>
					needsItems(owner, db, roles, today).then(refs)
				);
	return unsnoozed(db, list, person, today);
}

/**
 * The All teams count (flow audit package 5) for someone who leads two or more teams: every desk's
 * rows, each once, the same merge the page draws. Null for someone who leads one team, so the
 * caller keeps the desk's own count.
 */
export async function allNeedsCount(
	owner: object,
	db: D1Database,
	roles: readonly AnyRole[],
	today: string,
	person?: string
): Promise<number | null> {
	const teams = await ledTeams(db, roles);
	if (teams.length < 2) return null;
	const sig = NEEDS_CAPS.filter((c) => can(roles, c)).join(',');
	const list = await shortCached<NeedRef[]>(
		db,
		`needs:all:${teams.join('+')}:${today}:${sig}`,
		async () => {
			const viewer = { key: 'needs-count', rota: null, roles };
			const av = () => needsItems(owner, db, roles, today);
			const lists = await Promise.all(
				teams.map(async (t) => ({
					team: t,
					items: await deskItems(db, roles, viewer, today, t, av)
				}))
			);
			return refs(mergeDesks(SETTLED_HERE, lists));
		}
	);
	return unsnoozed(db, list, person, today);
}

/**
 * Home's "Needs you" for a leader (docs/REFERENCE.md "Home"): the first rows of every desk they lead,
 * minus the ones they put off, and the address of the full queue. Null for anyone who leads no team.
 * The rows stream: Home never waits on them, and a failed read says so in the list.
 */
/** How many rows a leader's list had last time, so its outline is the right height while the new one
 *  is read. A number per person in this worker's memory: lost with it, and then the outline is full. */
const lastRows = new Map<string, number>();
const LAST_ROWS_MAX = 200;

export async function homeNeeds(
	owner: object,
	db: D1Database,
	who: { key: string; roles: readonly AnyRole[] },
	today: string
): Promise<{ all: string; rows: number; list: Promise<HomeNeedsData> } | null> {
	const { roles } = who;
	const teams = await ledTeams(db, roles).catch((): QueueTeam[] => []);
	if (!teams.length) return null;
	const desk = teams.find((t): t is LeaderTeam => t !== 'worship');
	const all = desk ? leadDeskLanding(desk) : '/worship-team';
	const list = streamedLater<HomeNeedsData>(
		async () => {
			// The same rows for everyone with the same roles, held a few seconds; a person's own
			// "Remind me later" is taken off after (the same split as the counts above).
			const rows = await shortCached(
				db,
				`needs:home:${teams.join('+')}:${today}:${[...roles].sort().join(',')}`,
				async () => {
					const viewer = { key: 'needs-count', rota: null, roles };
					const av = () => needsItems(owner, db, roles, today, fmtDay);
					return mergeDesks(
						SETTLED_HERE,
						await Promise.all(
							teams.map(async (t) => ({
								team: t,
								items: await deskItems(db, roles, viewer, today, t, av)
							}))
						)
					);
				}
			);
			const snoozes = rows.length ? await activeSnoozes(db, who.key, today) : {};
			const got = homeNeedRows(
				rows.filter((r) => !hiddenNow(r, snoozes[r.id], today)),
				all,
				(slot) => can(roles, 'rota.edit', slotTeam(slot))
			);
			if (lastRows.size >= LAST_ROWS_MAX) lastRows.clear();
			lastRows.set(who.key, got.rows.length);
			return got;
		},
		{ rows: [], total: 0, failed: true },
		// Home's own card: its reads go out before the bell's hundred (docs/PERFORMANCE.md).
		{ first: true }
	);
	return { all, rows: Math.max(1, lastRows.get(who.key) ?? HOME_NEEDS), list };
}

/** The AV desk's "Needs you" rows. Also the leaders' summary email's counts (later-mail.ts). */
export async function needsItems(
	owner: object,
	db: D1Database,
	roles: readonly AnyRole[],
	today: string,
	/** How a row says its day: the count and the email keep the iso date, Home says it in words. */
	day: (iso: string) => string = (iso) => iso
) {
	// Serving milestones next Sunday (thanks.give) and training dates to renew
	// (safeguarding.manage): first names and counts only. Kept out of the list below so it merges alone.
	const peoplePromise = peopleQueueExtras(db, roles, today);
	// Open chat reports (chat.moderate, teamChat on). Counted with the same viewer as the page.
	// The rows depend only on capabilities (leaders read every room), like the rest of this count,
	// so a stand-in key is enough to pass chat's door; the page itself uses the real person.
	const chatPromise = can(roles, 'chat.moderate')
		? reportsForQueue(db, { key: 'needs-count', rota: null, roles })
		: Promise.resolve([]);
	// "Ask the leaders" threads waiting on a reply (step 5): the same stand-in viewer, since every
	// chat leader reads every ask. `asksForQueue` checks the capabilities itself and never throws.
	const asksPromise = asksForQueue(db, { key: 'needs-count', rota: null, roles });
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
		shoots,
		upkeep,
		prep,
		childAsks,
		band,
		learn
	] = await Promise.all([
		overviewOnce(owner, db, today),
		newEnquiries(db),
		offersForAdmin(db, today),
		can(roles, 'rota.edit') ? signOffsWaiting(db) : [],
		can(roles, 'feedback.triage') ? countNewFeedback(db) : 0,
		can(roles, 'faults.manage') ? stoppingFaults(db) : [],
		can(roles, 'search.manage') ? repeatedMisses(db, today) : [],
		can(roles, 'search.manage') ? repeatedGaps(db, today) : [],
		can(roles, 'minors.read') ? withoutGuardian(db, today) : [],
		can(roles, 'swaps.approve') ? swapsForAdmin(db, today) : [],
		can(roles, 'library.manage') ? openFlagCount(db) : 0,
		can(roles, 'clips.approve') ? countClipsWaiting(db) : 0,
		can(roles, 'worship.manage') ? loadOrderAlerts(db) : [],
		can(roles, 'rota.read') ? interestsForQueue(db) : [],
		youthQueueFor(db, roles),
		eventsForQueue(db, roles, today),
		can(roles, 'requests.manage') ? newRequestsForQueue(db).catch(() => []) : [],
		can(roles, 'rota.read') ? backForQueue(db, today).catch(() => []) : [],
		// Quiet while the licences page is put away (sunday-shelf.ts).
		can(roles, 'licences.manage') && !SHELVED_ADMIN.includes('/admin/licences')
			? licencesDue(db, today).catch(() => [])
			: [],
		shootsForQueue(db, roles, today),
		upkeepForQueue(db, roles, today),
		can(roles, 'prep.manage') ? needsForQueue(db, new Date(), today) : [],
		can(roles, 'guardians.manage') ? childAsksForQueue(db) : [],
		bandForQueue(db, can(roles, 'band.manage'), today, addDays(today, 20)).catch(() => []),
		can(roles, 'rota.edit') ? learnForAdmin(db, today).catch(() => []) : []
	]);
	const people = await peoplePromise;
	const chatReports = await chatPromise;
	const chatAsks = await asksPromise;
	return forDesk(
		adminQueue(
			queueInputFrom(
				{
					...overview,
					milestones: people.milestones,
					safeguarding: people.safeguarding,
					mailProblems: people.mailProblems,
					offers,
					signOffs,
					learn,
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
					orderAlerts,
					interests,
					events: events.filter((e) => e.teams.some((t) => eventDesk(t) === 'av')),
					requests,
					back,
					licences: licences.map((l) => ({
						name: l.name,
						days: daysUntil(l.renewsOn, today) ?? 0
					})),
					shoots,
					upkeep,
					prep,
					childAsks,
					band,
					youth: { waiting: youthQ.waiting.map((w) => w.from), endedPosted: youthQ.endedPosted }
				},
				// The sync line is left out of the count: the rail shows the sync state itself.
				// One row an enquiry, as on the page, so the two counts agree.
				{
					enquiries: enquiriesFor(waiting, 'av')
						.slice(0, 20)
						.map((e) => ({
							id: String(e.id),
							name: e.name,
							job: enquiryJobLine(e),
							when: e.createdAt
						})),
					day,
					sync: 'ok'
				}
			)
		),
		'av'
	);
}

/**
 * The chip's Sunday for the rail, or null for someone without Sundays. The layouts await this one
 * part (it decides whether the chip and "I can't make it" are drawn, so streaming it would move the
 * bar) and pass it to `loadRail`, which streams the rest. Never throws.
 */
export function railSundayFor(db: D1Database, who: Viewer): Promise<RailSunday | null> {
	if (!who.rota || !can(who.roles, 'team.enter')) return Promise.resolve(null);
	return railSunday(db, who.rota, todayIso()).catch(() => null);
}

/** The rail's data for one request, the bell's list included. */
export async function loadRail(
	owner: object,
	db: D1Database,
	who: Viewer,
	opts: {
		formsInApp?: boolean;
		/** The chip's Sunday when the caller has read it already (railSundayFor). */
		sunday?: Promise<RailSunday | null>;
	} = {}
): Promise<RailData> {
	const today = todayIso();
	const sundays = !!who.rota && can(who.roles, 'team.enter');
	// The Needs you count of the Leaders desk this person works at (nav-lead.ts): AV's, Creative's.
	const desk = await leadDeskFor(db, { roles: who.roles, person: who.key }).catch(() => undefined);
	const wantsNeeds = !!desk && can(who.roles, 'rota.read', desk);
	const [sunday, list, needs, live] = await Promise.all([
		opts.sunday ?? (sundays ? railSunday(db, who.rota, today).catch(() => null) : null),
		can(who.roles, 'notices.read')
			? shortCached(
					db,
					`for-you:${who.key}:${who.rota}:${who.roles.join(',')}:${today}`,
					async () =>
						forYou(db, {
							rota: who.rota,
							key: who.key,
							roles: who.roles,
							today,
							now: new Date().toISOString(),
							forms: formLinks(!!opts.formsInApp),
							overview: () => overviewOnce(owner, db, today),
							owner
						})
				).catch(() => null)
			: null,
		// Someone who leads two or more teams sees the All teams count, as Needs you opens on it.
		wantsNeeds
			? allNeedsCount(owner, db, who.roles, today, who.key)
					.then((all) => all ?? needsCount(owner, db, who.roles, today, desk, who.key))
					.catch(() => null)
			: null,
		// Only people the clock shows for (the same rule as the rail's lamp), so a page load for
		// anyone else never touches the run table.
		sundays || wantsNeeds || can(who.roles, 'worship.enter') ? railLive(db).catch(() => null) : null
	]);
	return {
		hasSundays: sundays,
		sunday,
		forYou: list?.badge ?? 0,
		notices: bellItems(list?.items ?? []),
		needs,
		live
	};
}
