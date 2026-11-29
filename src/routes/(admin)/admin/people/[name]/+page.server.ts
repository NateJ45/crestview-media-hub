// One person's page for coordinators. Sign-offs of Sunday steps write the Training tab
// through setTraining (never down); taking one back keeps the history. Every action re-checks.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { listPeople, listTraining, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { callAction } from '#lib/server/sheet.js';
import { requestPull } from '#lib/server/sync.js';
import { findPerson, profileData } from '#lib/server/people-profile.js';
import { isTrainingJob, signOff, undoSignOff } from '#lib/server/training-paths.js';
import { listPages } from '#lib/server/wiki.js';
import { buildProfile, loadXpFacts } from '#lib/server/xp.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const [profile, pages] = await Promise.all([
		profileData(env.DB, params.name, todayIso()),
		listPages(env.DB)
	]);
	if (!profile) error(404, 'Nobody on the Roster has that name.');
	// Their level and badges, read-only (never a ranking: one person at a time).
	const bundle = await loadXpFacts(env.DB, {
		person: profile.person.rota,
		rota: profile.person.rota,
		roles: ['volunteer'],
		today: todayIso()
	}).catch(() => null);
	const gp = bundle && buildProfile(bundle, null, todayIso());
	const game = gp && {
		level: gp.level.def.level,
		title: gp.level.def.title,
		xp: gp.total,
		earned: gp.earned
	};
	return { ...profile, game, guides: pages.map((p) => ({ slug: p.slug, title: p.title })) };
};

async function who(db: D1Database, name: string) {
	const person = findPerson(await listPeople(db), name);
	if (!person) error(404, 'Nobody on the Roster has that name.');
	return person;
}

export const actions: Actions = {
	signOff: async ({ locals, url, params, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const person = await who(env.DB, params.name);
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		const r = await signOff(
			{
				db: env.DB,
				callAction: (a) => callAction(env, a),
				refresh: () => requestPull(env, true, rota)
			},
			{
				by: rota,
				person,
				job,
				stepId: String(f.get('step') ?? ''),
				sunday: String(f.get('sunday') ?? ''),
				note: String(f.get('note') ?? ''),
				training: await listTraining(env.DB)
			}
		);
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	},
	undo: async ({ locals, url, params, request }) => {
		const { rota } = requireCan(locals, 'rota.edit', url);
		const person = await who(env.DB, params.name);
		const f = await request.formData();
		const job = String(f.get('job') ?? '');
		if (!isTrainingJob(job)) return fail(400, { message: 'That job is not one we train for.' });
		const r = await undoSignOff(env.DB, rota, person.rota, job, String(f.get('step') ?? ''));
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	}
};
