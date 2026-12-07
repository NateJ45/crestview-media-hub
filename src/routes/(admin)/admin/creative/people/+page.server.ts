// The Creative desk's People (docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md "Creative
// leaders' desk"): the Creative rota with contact emails, Photo and Video marks and sign-offs. A
// lead of Creative or an admin only (a plain 404 for anyone else, an AV-only leader included).
// Every action checks the lead again and writes only Creative cells: Roster S, services and the
// monthly limit of Creative-only people, Photo and Video marks (up only) and Photo and Video path
// sign-offs. The Sheet hears a Setup C10 name (sheet-by.ts); the audit row keeps the person.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { isTrainingJob } from '#lib/server/training-paths.js';
import { jobTeam } from '#lib/rota-teams.js';
import { listPeople, listTraining, todayIso } from '#lib/server/db.js';
import { requireLead } from '#lib/server/guards.js';
import { callAction } from '#lib/server/sheet.js';
import { requestPull } from '#lib/server/sync.js';
import { sheetByFor } from '#lib/server/sheet-by.js';
import { signOff } from '#lib/server/training-paths.js';
import { runEdit } from '#lib/server/admin-actions.js';
import { NO_SHEET_BY, OTHER_DESK, requireDesk } from '#lib/server/admin-route.js';
import {
	creativePeople,
	rankOf,
	setCreativeRota,
	setCreativeWishes
} from '#lib/server/creative-people.js';
import { lastSunday } from '#lib/training-board.js';
import { addCreativeContact, creativeInHub } from '#lib/server/creative-rota.js';
import { listCreativeForms, markCreativeFormSeen } from '#lib/server/creative-forms.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	depends('rota:data');
	const today = todayIso();
	const [people, answers] = await Promise.all([
		creativePeople(env.DB, today),
		// Check-in and training answers the Sheet no longer takes (creative-forms.ts).
		listCreativeForms(env.DB).catch(() => [])
	]);
	return {
		...people,
		answers,
		canEdit: can(locals.roles, 'rota.edit', 'creative'),
		canRoster: can(locals.roles, 'roster.edit', 'creative'),
		// CREATIVE_IN_HUB (creative-rota.ts): a Creative-only person can be added here, with no Roster row.
		hubRota: creativeInHub(env),
		signOffSunday: lastSunday(today)
	};
};

const deps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

/** A lead of Creative with this capability, and the Setup C10 name the Sheet will hear. */
async function writer(locals: App.Locals, url: URL, cap: 'rota.edit' | 'roster.edit') {
	const { rota } = requireDesk(locals, 'creative', url, cap);
	return { rota, sheetBy: await sheetByFor(env.DB, rota) };
}

const answer = (r: { ok: boolean; message: string; status?: number }) =>
	r.ok ? { message: r.message } : fail(r.status ?? 409, { message: r.message });

export const actions: Actions = {
	// "Seen" on an answer a Creative-only person sent: one guarded write, nothing deleted.
	answerSeen: async ({ request, locals, url }) => {
		const { rota } = requireDesk(locals, 'creative', url, 'rota.read');
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0)
			return fail(400, { message: 'That answer is not there.' });
		const done = await markCreativeFormSeen(env.DB, id, rota || personKey(locals));
		return { message: done ? 'Marked as seen.' : 'Someone has seen that one already.' };
	},
	// Add to or take off the Creative rota (Roster S, with `expected`).
	rota: async ({ request, locals, url }) => {
		const { rota, sheetBy } = await writer(locals, url, 'roster.edit');
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		return answer(await setCreativeRota(deps(rota), rota, sheetBy, await request.formData()));
	},
	// Someone new, Creative only, with no Roster row: a hub contact record (rota name, full name,
	// email; never a phone). Only while the Creative rota lives in the hub.
	contact: async ({ request, locals, url }) => {
		const { rota } = requireDesk(locals, 'creative', url, 'roster.edit');
		if (!creativeInHub(env)) return fail(404, { message: 'Not switched on.' });
		const f = await request.formData();
		const r = await addCreativeContact(env.DB, rota, {
			full: String(f.get('full') ?? ''),
			email: String(f.get('email') ?? ''),
			rota: String(f.get('rota') ?? '')
		});
		if (!r.ok) return fail(400, { message: r.message, field: r.field });
		await requestPull(env, true, rota).catch(() => false);
		return { message: `${r.rota} is on the Creative rota now. They can sign in with that email.` };
	},
	// Services and the monthly limit of someone on the Creative rota only.
	wishes: async ({ request, locals, url }) => {
		const { rota, sheetBy } = await writer(locals, url, 'roster.edit');
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		return answer(await setCreativeWishes(deps(rota), rota, sheetBy, await request.formData()));
	},
	// A Photo or Video mark, up only (Training, then Trained), with `expected`.
	mark: async ({ request, locals, url }) => {
		const { rota, sheetBy } = await writer(locals, url, 'rota.edit');
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		const value = String(f.get('value') ?? '');
		const expected = String(f.get('expected') ?? '');
		if (jobTeam(job) !== 'creative') return fail(403, { message: OTHER_DESK });
		if (value !== 'Training' && value !== 'Trained')
			return fail(400, { message: 'A mark here is Training or Trained.' });
		if (rankOf(value) <= rankOf(expected))
			return fail(400, {
				message: 'Marks only go up here. Ask an admin to lower one in the Sheet.'
			});
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		const r = await runEdit('training', f, rota, { ...deps(rota), sheetBy });
		return r.ok
			? { message: 'Saved to the Training tab.' }
			: fail(r.status, { message: r.message });
	},
	// A Photo or Video path step signed off (the same signOff as the AV profile, up only).
	signOff: async ({ request, locals, url }) => {
		const { rota, sheetBy } = await writer(locals, url, 'rota.edit');
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		if (jobTeam(job) !== 'creative') return fail(403, { message: OTHER_DESK });
		const name = String(f.get('name') ?? '');
		const person = (await listPeople(env.DB)).find((p) => p.rota === name && p.creativeRota);
		if (!person) return fail(404, { message: 'That person is not on the Creative rota.' });
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		const r = await signOff(
			{
				db: env.DB,
				callAction: (a) => callAction(env, a),
				refresh: () => requestPull(env, true, rota)
			},
			{
				by: rota,
				sheetBy,
				person,
				job,
				stepId: String(f.get('step') ?? ''),
				sunday: String(f.get('sunday') ?? ''),
				note: String(f.get('note') ?? ''),
				training: await listTraining(env.DB)
			}
		);
		return r.ok ? { message: r.message } : fail(r.status, { message: r.message });
	}
};
