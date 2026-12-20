// The Creative rota, as the leaders' view of /my/team/people (step 11; it was
// /admin/creative/people, which forwards here and still exports these actions for a tab left open
// on the old build). docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md "Creative leaders' desk":
// the Creative rota with contact emails, Photo and Video marks and sign-offs. A lead of Creative or
// an admin, and the pastor to read (a plain "no desk" for anyone else, an AV-only leader included).
// Every action checks the lead again and writes only Creative cells: Roster S, services and the
// monthly limit of Creative-only people, Photo and Video marks (up only) and Photo and Video path
// sign-offs. The Sheet hears a Setup C10 name (sheet-by.ts); the audit row keeps the person.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can, mayView } from '#lib/capabilities.js';
import { isTrainingJob } from './training-paths.js';
import { jobTeam } from '#lib/rota-teams.js';
import { trainingRow } from '#lib/training-row.js';
import { listPeople, listTraining, todayIso } from './db.js';
import { callAction } from './sheet.js';
import { requestPull } from './sync.js';
import { sheetByFor } from './sheet-by.js';
import { signOff } from './training-paths.js';
import { runEdit } from './admin-actions.js';
import { NO_SHEET_BY, OTHER_DESK, requireDesk } from './admin-route.js';
import { creativePeople, rankOf, setCreativeRota, setCreativeWishes } from './creative-people.js';
import type { RosterOutcome } from './roster-setup.js';
import { lastSunday } from '#lib/training-board.js';
import { addCreativeContact } from './creative-rota.js';
import { listCreativeForms, markCreativeFormSeen } from './creative-forms.js';
import { personKey } from './person-key.js';

/**
 * The Creative rota, or null when this person has no Creative desk: the same test the old page's
 * guard made (`requireLead(..., 'creative', url, 'rota.read')`): a lead of Creative, an admin or
 * the pastor, who reads every team.
 */
export async function creativeDesk(locals: App.Locals) {
	if (!mayView(locals, 'creative') || !can(locals.roles, 'rota.read', 'creative')) return null;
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
		signOffSunday: lastSunday(today)
	};
}
export type CreativeDesk = NonNullable<Awaited<ReturnType<typeof creativeDesk>>>;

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

const answer = (r: RosterOutcome) =>
	r.ok
		? { message: r.message }
		: fail(r.status, { message: r.message, field: r.field, current: r.current });

interface Event {
	request: Request;
	locals: App.Locals;
	url: URL;
}

/** The old names, for /admin/creative/people. */
export const creativeOldActions = {
	// "Seen" on an answer a Creative-only person sent: one guarded write, nothing deleted.
	answerSeen: async ({ request, locals, url }: Event) => {
		const { rota } = requireDesk(locals, 'creative', url, 'rota.read');
		const id = Number((await request.formData()).get('id'));
		if (!Number.isInteger(id) || id <= 0)
			return fail(400, { message: 'That answer is not there.' });
		const done = await markCreativeFormSeen(env.DB, id, rota || personKey(locals));
		return { message: done ? 'Marked as seen.' : 'Someone has seen that one already.' };
	},
	// Add to or take off the Creative rota (Roster S, with `expected`).
	rota: async ({ request, locals, url }: Event) => {
		const { rota, sheetBy } = await writer(locals, url, 'roster.edit');
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		return answer(await setCreativeRota(deps(rota), rota, sheetBy, await request.formData()));
	},
	// Someone new, Creative only, with no Roster row: a hub contact record (rota name, full name,
	// email; never a phone).
	contact: async ({ request, locals, url }: Event) => {
		const { rota } = requireDesk(locals, 'creative', url, 'roster.edit');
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
	wishes: async ({ request, locals, url }: Event) => {
		const { rota, sheetBy } = await writer(locals, url, 'roster.edit');
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		return answer(await setCreativeWishes(deps(rota), rota, sheetBy, await request.formData()));
	},
	// A Photo or Video mark, up only (Training, then Trained), with `expected`.
	mark: async ({ request, locals, url }: Event) => {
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
				message: 'Marks only go up here. Ask an admin to lower one.'
			});
		if (!sheetBy) return fail(409, { message: NO_SHEET_BY });
		// The page knows people by rota name; a mark is kept under the training row's own (full) name.
		const name = String(f.get('name') ?? '');
		const [people, training] = await Promise.all([listPeople(env.DB), listTraining(env.DB)]);
		const row = trainingRow(training, people.find((p) => p.rota === name) ?? { rota: name });
		if (!row)
			return fail(409, {
				message: `Add ${name || 'them'} to the Creative rota first, then mark them.`
			});
		f.set('name', row.name);
		const r = await runEdit('training', f, rota, { ...deps(rota), sheetBy });
		return r.ok
			? { message: 'Saved to the Training tab.' }
			: fail(r.status, { message: r.message });
	},
	// A Photo or Video path step signed off (the same signOff as the AV profile, up only).
	signOff: async ({ request, locals, url }: Event) => {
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

/** The same writes under names that cannot meet the directory's or the Roster's on /my/team/people. */
export const creativePageActions = {
	creativeSeen: creativeOldActions.answerSeen,
	creativeRota: creativeOldActions.rota,
	creativeContact: creativeOldActions.contact,
	creativeWishes: creativeOldActions.wishes,
	creativeMark: creativeOldActions.mark,
	creativeSignOff: creativeOldActions.signOff
};
