// "Your part" for the service page (docs/SERVICE-PAGE-PLAN.md section 2 "Header", slice 5): what
// the signed-in person holds on one date and their own answers about it. Read only. Everything
// here is about the viewer and nobody else, so nothing in it can show another person's answer.
//
// The reads start together: the rota row with the person's yes, the band seats with their
// rehearsal answers, the choir answer, and (today only) "I'm here". Setlists for the seats are
// one `IN (...)` read for all of them.
import { can } from '#lib/capabilities.js';
import { isGuestKey } from '#lib/worship-access.js';
import { type OwnJob, type OwnRota, type OwnSeat, type YourPart } from '#lib/your-part.js';
import { getMeta, listChecklists, sundaysFor } from '../db.js';
import { confirmationsOfFrom, isConfirmed } from '../confirmations.js';
import { hereState } from '../arrivals.js';
import { mySundays } from '../band-member.js';
import { bandOn, listPositions } from '../band-rota.js';
import { learnedFor, listSetlistMany } from '../band-setlist.js';
import { isOnChoir, myChoirAnswers } from '../choir.js';
import { getHubSettings } from '../hub-settings.js';
import { toCard } from '../team-sundays.js';
import type { ServiceDay, ServiceViewer } from './context.js';

async function rotaPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay
): Promise<OwnRota[]> {
	const rota = viewer.rota;
	if (!rota || isGuestKey(rota)) return [];
	const [meta, lists, mine, stored] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		sundaysFor(db, rota, day.date, 4),
		confirmationsOfFrom(db, rota, day.date)
	]);
	const out: OwnRota[] = [];
	for (const m of mine) {
		if (m.service.date.slice(0, 10) !== day.date || (!m.jobs.length && !m.away)) continue;
		const row = stored.find((c) => c.serviceId === m.service.id);
		const counts = !m.away && isConfirmed(m.service, rota, row);
		const card = toCard(m.service, rota, meta?.setup ?? null, lists, day.today, counts, !!row);
		if (!card.jobs.length && !m.away) continue;
		out.push({
			id: m.service.id,
			confirmed: counts,
			lapsed: !!card.lapsed,
			away: m.away,
			jobs: card.jobs.map((j): OwnJob => ({
				job: j.role,
				service: j.service,
				time: j.time,
				arrive: j.arrive,
				room: j.room,
				tone: j.tone
			}))
		});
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
		name: s.name,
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
	return {
		date: day.date,
		today: onDay,
		past: day.date < day.today,
		acting: viewer.acting,
		rota,
		seats,
		choir,
		here:
			here && here.date === day.date
				? { checkedInAt: here.checkedInAt, opensWords: here.opensWords }
				: null
	};
}
