// The "Try a Sunday" board for one Leaders desk (docs/CREATIVE-SPLIT-PLAN.md decision 12, step 2):
// AV's board shows enquiries that picked a booth job or "Not sure yet", Creative's those that picked
// Photo or Video or "Not sure yet" (`enquiriesFor`). A move is checked against the desk too, so a
// lead of one team never moves the other team's card. D1 and the audit log only; nobody is emailed.
import { env } from 'cloudflare:workers';
import { can, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import {
	bandEnquiries,
	enquiryIsBand,
	contactKind,
	enquiryJobLine,
	enquiryTrainingJob,
	getEnquiry,
	listEnquiries,
	moveEnquiry
} from './enquiries.js';
import { bringStates, placeOf, settleAllBringIns } from './bring-in.js';
import { enquiriesFor } from './creative-desk.js';
import { hubSends } from './mail.js';
import { listPeople, todayIso } from './db.js';
import { enquiryTodos, livePlans, planDays } from './newcomer.js';

/**
 * The board's data for this desk. The caller has checked `enquiries.read` for the desk, or
 * `band.enquiries` for `band` (the worship leaders' board: band sign-ups only, step 6 of the
 * worship band rota; AV and Creative never list them and it never lists theirs).
 */
export async function enquiryBoard(locals: App.Locals, desk: LeaderTeam | 'band') {
	// What is still to do by hand. Matching an enquiry to the Roster needs rota.read as well.
	// The three reads start together (docs/PERFORMANCE.md "Leaders area, 2026-12-05").
	const matching = desk !== 'band' && can(locals.roles, 'rota.read', desk);
	// The first Sunday's day, job and buddy pickers sit on the card itself (package 6 of the flow
	// audit) for a leader who may plan one; they post to the person page's own `?/plan`.
	const planning = matching && can(locals.roles, 'newcomers.manage');
	// The worship board: catch up any waiting band or choir place first (someone brought in has
	// signed in since), then read what "Bring them in" has done for each card.
	const brings =
		desk === 'band'
			? settleAllBringIns(env.DB, env.BETTER_AUTH_SECRET ?? '').then(() => bringStates(env.DB))
			: null;
	const [all, people, plans, days, brought] = await Promise.all([
		listEnquiries(env.DB, { limit: 200 }),
		matching ? listPeople(env.DB) : null,
		matching ? livePlans(env.DB) : null,
		planning ? planDays(env.DB, todayIso()) : null,
		brings
	]);
	const rows = desk === 'band' ? bandEnquiries(all) : enquiriesFor(all, desk);
	const todos = people && plans ? enquiryTodos(rows, people, plans) : null;
	const onRota = (people ?? [])
		.filter((p) => p.status === 'On rota')
		.map((p) => p.rota)
		.sort((x, y) => x.localeCompare(y));
	return {
		desk,
		firstSunday: days ? { days, onRota } : null,
		// The email to the leaders needs the hub's sender (mail.ts).
		emailOn: hubSends(env),
		enquiries: rows.map((e) => ({
			todo: todos?.get(e.id) ?? null,
			plan: plans?.find((p) => p.person === todos?.get(e.id)?.rota) ?? null,
			suggested: enquiryTrainingJob(e),
			// The worship board's "Bring them in": where they asked to go, what is done, and whether
			// the leader must add an address (a phone sign-up). Null on the AV and Creative boards.
			bring: brought
				? {
						place: placeOf(e),
						done: brought.get(e.id) ?? null,
						needsEmail: contactKind(e.contact) !== 'email'
					}
				: null,
			id: String(e.id),
			stage: e.stage,
			name: e.name,
			// Shown only inside the detail panel.
			contact: e.contact,
			// Their optional question, as typed: also only inside the detail panel.
			question: e.question,
			job: enquiryJobLine(e),
			when: e.createdAt,
			// Did the email to the three coordinators go? null = it was never tried.
			emailed: e.notify,
			movedBy: e.stageChangedBy,
			// Did this leader make the last move? (The Mine choice; a card has no other owner.)
			mine: !!locals.rota && e.stageChangedBy === locals.rota,
			movedAt: e.stageChangedAt
		}))
	};
}

/** The desks whose sign-ups this person reads: `enquiries.read` asked for each team by name. */
export const enquiryDesks = (roles: readonly AnyRole[]): LeaderTeam[] =>
	(['av', 'creative'] as const).filter((t) => can(roles, 'enquiries.read', t));

/**
 * Which desk the one board (`/admin/enquiries`, docs/LEADER-PAGES-PLAN.md step 3) shows: the one an
 * old address or a leaders' email asked for (`?team=`) when this person may read it, else the
 * workspace they are in, else the first desk they may read. Null: no desk at all.
 */
export function boardDesk(
	roles: readonly AnyRole[],
	asked: string | null,
	workspace: LeaderTeam | undefined
): LeaderTeam | null {
	const may = enquiryDesks(roles);
	const pick = [asked, workspace].find((t): t is LeaderTeam => may.includes(t as LeaderTeam));
	return pick ?? may[0] ?? null;
}

/**
 * Move a card on whichever of these desks holds it. The board posts to `?/move` (no `?team=`), so
 * the move is checked against every desk the person may read, never a desk they may not.
 */
export async function moveOnDesks(
	desks: readonly LeaderTeam[],
	f: FormData,
	by: string
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
	const id = Number(f.get('id'));
	const e = Number.isInteger(id) && id > 0 ? await getEnquiry(env.DB, id) : null;
	if (!e || !desks.some((d) => enquiriesFor([e], d).length > 0))
		return { ok: false, status: 404, message: 'That enquiry is not there any more.' };
	return moveEnquiry(env.DB, { id: f.get('id'), stage: f.get('stage') }, by);
}

/** Move a card across this desk's board: refused (404, like a missing card) for another desk's. */
export async function moveOnDesk(
	desk: LeaderTeam | 'band',
	f: FormData,
	by: string
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
	const id = Number(f.get('id'));
	const e = Number.isInteger(id) && id > 0 ? await getEnquiry(env.DB, id) : null;
	const onDesk = e && (desk === 'band' ? enquiryIsBand(e) : enquiriesFor([e], desk).length > 0);
	if (!e || !onDesk)
		return { ok: false, status: 404, message: 'That enquiry is not there any more.' };
	return moveEnquiry(env.DB, { id: f.get('id'), stage: f.get('stage') }, by);
}
