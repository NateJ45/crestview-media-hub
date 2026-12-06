// The "Try a Sunday" enquiries as a board. Reading and moving both need `enquiries.read`
// (the capability that guards the contact details); every action checks it again because layout
// loads do not guard form actions. A move writes D1 and the audit log and emails nobody.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { enquiryJobLine, listEnquiries, moveEnquiry } from '#lib/server/enquiries.js';
import { requireCan } from '#lib/server/guards.js';
import { isFake } from '#lib/server/sheet.js';
import { can } from '#lib/capabilities.js';
import { listPeople } from '#lib/server/db.js';
import { enquiryTodos, livePlans } from '#lib/server/newcomer.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'enquiries.read', url);
	// What is still to do by hand. Matching an enquiry to the Roster needs rota.read as well.
	// The three reads start together (docs/PERFORMANCE.md "Leaders area, 2026-12-05").
	const matching = can(locals.roles, 'rota.read');
	const [rows, people, plans] = await Promise.all([
		listEnquiries(env.DB, { limit: 200 }),
		matching ? listPeople(env.DB) : null,
		matching ? livePlans(env.DB) : null
	]);
	const todos = people && plans ? enquiryTodos(rows, people, plans) : null;
	return {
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
			// Did this coordinator make the last move? (The Mine choice; a card has no other owner.)
			mine: !!locals.rota && e.stageChangedBy === locals.rota,
			movedAt: e.stageChangedAt
		}))
	};
};

export const actions: Actions = {
	move: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'enquiries.read', url);
		const f = await request.formData();
		const r = await moveEnquiry(env.DB, { id: f.get('id'), stage: f.get('stage') }, rota);
		return r.ok ? { ok: true } : fail(r.status, { message: r.message });
	}
};
