// The "Try a Sunday" board for one Leaders desk (docs/CREATIVE-SPLIT-PLAN.md decision 12, step 2):
// AV's board shows enquiries that picked a booth job or "Not sure yet", Creative's those that picked
// Photo or Video or "Not sure yet" (`enquiriesFor`). A move is checked against the desk too, so a
// lead of one team never moves the other team's card. D1 and the audit log only; nobody is emailed.
import { env } from 'cloudflare:workers';
import { can, type LeaderTeam } from '#lib/capabilities.js';
import { enquiryJobLine, getEnquiry, listEnquiries, moveEnquiry } from './enquiries.js';
import { enquiriesFor } from './creative-desk.js';
import { isFake } from './sheet.js';
import { listPeople } from './db.js';
import { enquiryTodos, livePlans } from './newcomer.js';

/** The board's data for this desk. The caller has checked `enquiries.read` for the desk. */
export async function enquiryBoard(locals: App.Locals, desk: LeaderTeam) {
	// What is still to do by hand. Matching an enquiry to the Roster needs rota.read as well.
	// The three reads start together (docs/PERFORMANCE.md "Leaders area, 2026-12-05").
	const matching = can(locals.roles, 'rota.read', desk);
	const [all, people, plans] = await Promise.all([
		listEnquiries(env.DB, { limit: 200 }),
		matching ? listPeople(env.DB) : null,
		matching ? livePlans(env.DB) : null
	]);
	const rows = enquiriesFor(all, desk);
	const todos = people && plans ? enquiryTodos(rows, people, plans) : null;
	return {
		desk,
		// The email to the coordinators is sent by the Sheet's script: no Sheet, no email.
		emailOn: !isFake(env),
		enquiries: rows.map((e) => ({
			todo: todos?.get(e.id) ?? null,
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

/** Move a card across this desk's board: refused (404, like a missing card) for another desk's. */
export async function moveOnDesk(
	desk: LeaderTeam,
	f: FormData,
	by: string
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
	const id = Number(f.get('id'));
	const e = Number.isInteger(id) && id > 0 ? await getEnquiry(env.DB, id) : null;
	if (!e || !enquiriesFor([e], desk).length)
		return { ok: false, status: 404, message: 'That enquiry is not there any more.' };
	return moveEnquiry(env.DB, { id: f.get('id'), stage: f.get('stage') }, by);
}
