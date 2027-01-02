// "Your part" for the service page (docs/SERVICE-PAGE-PLAN.md section 2 "Header", slice 5): what
// the signed-in person holds on one date and their own answers about it. Read only. Everything
// here is about the viewer and nobody else, so nothing in it can show another person's answer.
//
// The reads start together: the rota row with the person's yes, the band seats with their
// rehearsal answers, the choir answer, and (today only) "I'm here". Setlists for the seats are
// one `IN (...)` read for all of them.
import { can } from '#lib/capabilities.js';
import { isGuestKey } from '#lib/worship-access.js';
import {
	type OwnExtras,
	type OwnJob,
	type OwnRota,
	type OwnSeat,
	type YourPart
} from '#lib/your-part.js';
import { addDays, getMeta, listChecklists, sundaysFor } from '../db.js';
import { confirmationsOfFrom, isConfirmed } from '../confirmations.js';
import { hereState } from '../arrivals.js';
import { mySundays } from '../band-member.js';
import { bandOn, listPositions } from '../band-rota.js';
import { learnedFor, listSetlistMany } from '../band-setlist.js';
import { bandServiceName } from '#lib/band.js';
import { jobName, serviceName } from '#lib/catalog.js';
import { placeOn } from '#lib/service-words.js';
import { isOnChoir, myChoirAnswers } from '../choir.js';
import { getHubSettings } from '../hub-settings.js';
import { isPartId, teamCards } from '../team-part.js';
import { loadMySundays, toCard, type SundayCard } from '../team-sundays.js';
import { helpFor } from '../help-links.js';
import { loadJobGuides } from '../job-guide.js';
import { ownRecorded } from '../recorded-answers.js';
import { coverForPerson, type CoverMap } from '../requests.js';
import { OFFER_WEEKS, openJobsFor, type OpenJob } from '../slot-offers.js';
import { listPages } from '../wiki.js';
import type { ServiceDay, ServiceViewer } from './context.js';

const oncePerJob = (card: SundayCard) =>
	card.special
		? card.jobs.filter((j, i) => card.jobs.findIndex((x) => x.role === j.role) === i)
		: card.jobs;

async function rotaPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<OwnRota[]> {
	const rota = viewer.rota;
	if (!rota || isGuestKey(rota)) return [];
	const past = day.date < day.today;
	const [meta, lists, mine, stored, cover] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		sundaysFor(db, rota, day.date, 4),
		confirmationsOfFrom(db, rota, day.date),
		// Who could cover, for "I can't make it": names only, never on a gone day or a child's hub.
		past || viewer.acting
			? ({} as CoverMap)
			: coverForPerson(db, rota, day.today).catch((): CoverMap => ({}))
	]);
	const out: OwnRota[] = [];
	const add = (card: SundayCard, rest: Pick<OwnRota, 'away' | 'cover'>) =>
		out.push({
			id: card.id,
			confirmed: card.confirmed,
			lapsed: !!card.lapsed,
			...rest,
			// On a special one job can sit on both sets of seats: to the person it is one job.
			jobs: oncePerJob(card).map((j): OwnJob => ({
				slot: j.slot,
				job: j.role,
				service: placeOn(card) ?? j.service,
				time: j.time,
				arrive: j.arrive,
				room: j.room,
				tone: j.tone
			}))
		});
	// Off the rota there is no AV or Creative answer to give: only a hub team's places, below.
	for (const m of isGuestKey(viewer.person) ? [] : mine) {
		if (m.service.date.slice(0, 10) !== day.date || (!m.jobs.length && !m.away)) continue;
		const row = stored.find((c) => c.serviceId === m.service.id);
		const counts = !m.away && isConfirmed(m.service, rota, row);
		const card = toCard(m.service, rota, meta?.setup ?? null, lists, day.today, counts, !!row);
		if (!card.jobs.length && !m.away) continue;
		add(card, { away: m.away, cover: cover[m.service.id] ?? {} });
	}
	// Places on a team added in the hub: a block of their own, answered on their own. The sheet prints
	// the job as it comes, and an added job's key is not a word.
	for (const card of await teamCards(db, day.rows, rota, day.today)) {
		const jobs = card.jobs.map((j) => ({ ...j, role: jobName(j.role) }));
		add({ ...card, jobs }, { away: false, cover: {} });
	}
	return out;
}

async function seatsPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	enabled: boolean
): Promise<OwnSeat[]> {
	if (!enabled || !viewer.person) return [];
	const [seats, positions] = await Promise.all([
		mySundays(db, viewer.person, day.date, day.date),
		listPositions(db)
	]);
	if (!seats.length) return [];
	const keys = [...new Set(seats.map((s) => s.serviceKey))];
	const [setlists, learned] = await Promise.all([
		listSetlistMany(db, keys, viewer.person),
		learnedFor(db, keys, viewer.person)
	]);
	const name = new Map(positions.map((p) => [p.id, p.name]));
	return seats.map((s): OwnSeat => ({
		serviceKey: s.serviceKey,
		// A band service with no name of its own is the service its kind stands for.
		name:
			bandServiceName(s.serviceKey, s.name) ||
			serviceName(s.kind === 'trad' ? 'Traditional' : 'Contemporary', day.date),
		position: name.get(s.positionId) ?? s.positionId,
		callTime: s.callTime,
		confirmed: s.confirmed,
		declined: s.declined,
		learned: learned.get(s.serviceKey)?.mine ?? false,
		rehearsal: s.rehearsal
			? { words: s.rehearsalAt, note: s.rehearsal.when.note, answer: s.rehearsal.answer }
			: null,
		songs: (setlists.get(s.serviceKey) ?? []).map((x) => ({
			id: x.id,
			title: x.title,
			songKey: x.songKey,
			myKey: x.myKey
		}))
	}));
}

/**
 * The rows under the answers (docs/SERVICE-PAGE-PLAN.md section 1, "This Sunday, for the booth"):
 * checklist, field card, how the job works, more help, "Something's wrong?", "Save for no signal".
 * Only for a date with a job in the future, the same words and reads the lead card used.
 */
async function extrasPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	rota: OwnRota[]
): Promise<OwnExtras | null> {
	// Checklists, guides and cards are AV's and Creative's: a place on a team added in the hub has none.
	const held = rota.filter((r) => r.jobs.length && !r.away && !isPartId(r.id));
	if (!held.length || day.date < day.today) return null;
	const jobs = held.flatMap((r) => r.jobs);
	const guides = can(viewer.roles, 'guides.read');
	const [mine, pages] = await Promise.all([
		can(viewer.roles, 'checklists.use')
			? loadMySundays(db, viewer.rota, day.today).catch(() => null)
			: null,
		guides ? listPages(db).catch(() => null) : null
	]);
	const read = await loadJobGuides(
		db,
		jobs.map((j) => ({ tone: j.tone ?? '', role: j.job, service: j.service })),
		pages
	).catch(() => []);
	const links = viewer.acting
		? []
		: await helpFor(
				db,
				jobs.map((j) => j.tone ?? ''),
				{ pages: pages ?? undefined, exclude: read.flatMap((g) => (g.guide ? [g.guide.slug] : [])) }
			);
	const next = mine?.next;
	const own = next && next.date.slice(0, 10) === day.date ? next : null;
	const tone = jobs.find((j) => j.tone === 'photo' || j.tone === 'video')?.tone;
	return {
		checklist: can(viewer.roles, 'checklists.use')
			? {
					id: held[0].id,
					done: own && mine?.ready ? mine.ready.checklistDone : 0,
					total: own && mine?.ready ? mine.ready.checklistSteps : 0
				}
			: null,
		fieldCard: tone === 'photo' || tone === 'video' ? tone : null,
		help: !viewer.acting && (can(viewer.roles, 'gear.read') || can(viewer.roles, 'shoots.read')),
		offline: !viewer.acting && can(viewer.roles, 'team.enter') && !!own,
		guides: read,
		helpLinks: links
	};
}

/**
 * What someone with nothing on this date could take: the same open jobs as My Schedule's "Open to
 * take" (trained for, free that day, inside the weeks they are offered), for this day only.
 */
export async function openPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: Pick<ServiceDay, 'date' | 'today'>
): Promise<OpenJob[]> {
	const member = viewer.rota && !isGuestKey(viewer.person) && !viewer.acting;
	const last = addDays(day.today, OFFER_WEEKS * 7 - 1);
	if (!member || day.date < day.today || day.date > last) return [];
	const jobs = await openJobsFor(db, viewer.rota, day.date, 1).catch(() => []);
	return jobs.filter((j) => j.date.slice(0, 10) === day.date);
}

/** What the sheet shows for the viewer on one date. `arrivals` is the hub's "I'm here" switch. */
export async function loadYourPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	opts: { arrivals?: boolean; now?: Date } = {}
): Promise<YourPart> {
	const onDay = day.date === day.today;
	const [settings] = await Promise.all([getHubSettings(db)]);
	const [rota, seats, choir, here] = await Promise.all([
		rotaPart(db, viewer, day),
		seatsPart(db, viewer, day, bandOn(settings)),
		can(viewer.roles, 'worship.enter') && viewer.person
			? isOnChoir(db, viewer.person).then(async (on) =>
					on
						? {
								answer:
									(await myChoirAnswers(db, viewer.person, [day.date])).get(day.date) ??
									('' as const)
							}
						: null
				)
			: null,
		opts.arrivals && onDay && viewer.rota && !viewer.acting
			? hereState(db, viewer.rota, opts.now)
			: null
	]);
	const free = !rota.length && !seats.some((s) => !s.declined) && choir?.answer !== 'yes';
	const [recorded, extras, open] = await Promise.all([
		viewer.person ? ownRecorded(db, viewer.person, day.date) : {},
		extrasPart(db, viewer, day, rota),
		free ? openPart(db, viewer, day) : []
	]);
	return {
		recorded,
		date: day.date,
		today: onDay,
		past: day.date < day.today,
		acting: viewer.acting,
		rota,
		seats,
		choir,
		extras,
		open,
		here:
			here && here.date === day.date
				? { checkedInAt: here.checkedInAt, opensWords: here.opensWords }
				: null
	};
}
